import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore } from "../support/fakeFirestore.mjs";
import { reserveRefundAgainstCollection } from "../../lib/refundReservation.js";
import { applyRefundEscrowEffect } from "../../lib/refundEscrowEffect.js";
const validPayment = { jobId: "job", clientUid: "owner", provider: "MTN_MOMO", providerExternalId: "job",
  jobReferenceEvidenceVersion: 1, amount: 50000, currency: "UGX", providerReferenceId: "provider-ref",
  status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1234 };
async function reserve({ payment = {}, job = {} } = {}) {
  const store = new FakeFirestore({
    jobs: { job: { postedByUid: "owner", activeCollectionId: "payment", escrowLockedByTransactionId: "payment",
      escrowLockedAt: 1234, ...job } },
    momo_transactions: { payment: { ...validPayment, ...payment } },
  });
  const result = await reserveRefundAgainstCollection(store, "job", "payment",
    { amount: 10000, reason: "reviewed", actor: "admin" }, () => 1234);
  return { result, rows: await store.collection("refunds").get(), lock: await store.collection("refund_reservation_locks").doc("job").get() };
}

test("FULL-010: reservation and refund-effect transactions share the verified per-job lock", async () => {
  const { result, rows, lock } = await reserve();
  assert.equal(result.ok, true);
  assert.equal(rows.size, 1);
  assert.equal(rows.docs[0].get("status"), "RESERVED", "no provider transfer or refund success is fabricated");
  assert.equal(rows.docs[0].get("payerUid"), "owner");
  assert.equal(rows.docs[0].get("collectionTransactionId"), "payment");
  assert.equal(result.payerUid, "owner");
  assert.equal(result.collectionTransactionId, "payment");
  assert.equal(lock.exists, true);

  // A query result cannot reveal a newly inserted history row to an already-running transaction.
  // Pause the actual effect transaction after its bounded history read, commit a real reservation
  // through the production writer, then let the effect proceed. The shared deterministic lock must
  // force the effect to retry and include the new RESERVED amount rather than understate refunds.
  const store = new FakeFirestore({
    jobs: { job: { postedByUid: "owner", activeCollectionId: "payment", escrowLockedByTransactionId: "payment",
      escrowLockedAt: 1234, escrowStatus: "FUNDS_LOCKED_IN_ESCROW" } },
    momo_transactions: { payment: { ...validPayment, amount: 150000, transactionId: "payment" } },
    refunds: {
      earlier: { jobId: "job", amount: 20000, status: "SUCCESS" },
      "confirmed-current": { jobId: "job", amount: 30000, status: "SUCCESS" },
    },
  });
  const runTransaction = store.runTransaction.bind(store);
  let transactionNumber = 0;
  let effectAttempts = 0;
  let historyReadResolve;
  let resumeEffectResolve;
  let historyPaused = false;
  const historyRead = new Promise(resolve => { historyReadResolve = resolve; });
  const effectMayContinue = new Promise(resolve => { resumeEffectResolve = resolve; });
  store.runTransaction = (callback, maxAttempts) => {
    const thisTransaction = ++transactionNumber;
    return runTransaction(async tx => {
      if (thisTransaction === 1) effectAttempts += 1;
      const interceptedTx = {
        ...tx,
        get: async ref => {
          const snapshot = await tx.get(ref);
          if (thisTransaction === 1 && !historyPaused && ref?.collectionPath === "refunds") {
            historyPaused = true;
            historyReadResolve();
            await effectMayContinue;
          }
          return snapshot;
        },
      };
      return callback(interceptedTx);
    }, maxAttempts);
  };

  const effectPromise = applyRefundEscrowEffect(
    store,
    "confirmed-current",
    { jobId: "job", amount: 30000 },
    () => 1235,
    (code, message, details) => Object.assign(new Error(message), { code, details }),
  );
  await Promise.race([
    historyRead,
    effectPromise.then(
      () => { throw new Error("refund effect completed without reading transaction history"); },
      error => { throw error; },
    ),
  ]);

  let concurrentReservation;
  try {
    concurrentReservation = await reserveRefundAgainstCollection(store, "job", "payment",
      { amount: 60000, reason: "concurrent reviewed request", actor: "admin" }, () => 1236);
  } finally {
    resumeEffectResolve();
  }
  await effectPromise;

  assert.equal(concurrentReservation.ok, true);
  assert.equal(effectAttempts, 2, "the lock-version change must retry the stale history calculation");
  const updatedJob = await store.collection("jobs").doc("job").get();
  assert.equal(updatedJob.get("refundedUgx"), 110000,
    "20,000 earlier + 60,000 newly reserved + 30,000 current provider-confirmed refund are accounted");
  assert.equal(updatedJob.get("remainingEscrowUgx"), 40000);
  const sharedLock = await store.collection("refund_reservation_locks").doc("job").get();
  assert.equal(sharedLock.get("version"), 1, "reservation wrote the lock path read by the effect transaction");

  const assertHistoryBlocksBalance = async (historyRows, reason, label) => {
    const blockedStore = new FakeFirestore({
      jobs: { job: { remainingEscrowUgx: 150000 } },
      refunds: historyRows,
    });
    await assert.rejects(
      applyRefundEscrowEffect(
        blockedStore,
        "confirmed-current",
        { jobId: "job", amount: 30000 },
        () => 1237,
        (code, message, details) => Object.assign(new Error(message), { code, details }),
      ),
      error => {
        assert.equal(error.code, "failed-precondition", label);
        if (reason) assert.equal(error.details?.reason, reason, label);
        return true;
      },
    );
    const blockedJob = await blockedStore.collection("jobs").doc("job").get();
    assert.equal(blockedJob.get("remainingEscrowUgx"), null, `${label}: payout balance must be invalidated`);
    assert.equal(blockedJob.get("refundEscrowReconciliationRequired"), true,
      `${label}: unresolved history must leave an explicit reconciliation marker`);
  };
  await assertHistoryBlocksBalance({
    failed: { jobId: "job", amount: 1000, status: "FAILED" },
  }, "failed_history_requires_reconciliation", "positive FAILED history");
  await assertHistoryBlocksBalance({
    malformed: { jobId: "job", amount: "1000", status: "PENDING" },
  }, "invalid_history", "malformed unresolved history");
  await assertHistoryBlocksBalance(Object.fromEntries(Array.from({ length: 500 }, (_, index) => [
    `refund-${index}`,
    { jobId: "job", amount: 1, status: "PENDING" },
  ])), undefined, "history at the 500-row cap");
});

test("FULL-010: malformed current refund amounts park the escrow instead of being coerced", async t => {
  const assertMalformedAmountParksBalance = async amount => {
    const store = new FakeFirestore({
      jobs: { job: { postedByUid: "owner", activeCollectionId: "payment", escrowLockedByTransactionId: "payment",
        escrowLockedAt: 1234, escrowStatus: "FUNDS_LOCKED_IN_ESCROW", remainingEscrowUgx: 120000 } },
      momo_transactions: { payment: { ...validPayment, amount: 150000, transactionId: "payment" } },
      refunds: { "confirmed-current": { jobId: "job", amount, status: "SUCCESS" } },
    });

    await assert.rejects(
      applyRefundEscrowEffect(
        store,
        "confirmed-current",
        { jobId: "job", amount },
        () => 1238,
        (code, message, details) => Object.assign(new Error(message), { code, details }),
      ),
      error => {
        assert.equal(error.code, "failed-precondition");
        assert.equal(error.details?.reason, "invalid_current_refund_amount");
        return true;
      },
    );

    const job = await store.collection("jobs").doc("job").get();
    assert.equal(job.get("remainingEscrowUgx"), null, "an uncertain confirmed-refund amount must block payout");
    assert.equal(job.get("refundEscrowReconciliationRequired"), true);
    assert.equal(job.get("lastRefundRef"), "confirmed-current");
    assert.equal(job.get("refundedUgx"), undefined, "invalid money must not enter escrow arithmetic");
  };

  await t.test("decimal string", () => assertMalformedAmountParksBalance("30000"));
  await t.test("empty string", () => assertMalformedAmountParksBalance(""));
  await t.test("null", () => assertMalformedAmountParksBalance(null));
  await t.test("boolean", () => assertMalformedAmountParksBalance(true));
  await t.test("fractional number", () => assertMalformedAmountParksBalance(30000.5));
  await t.test("zero", () => assertMalformedAmountParksBalance(0));
  await t.test("negative", () => assertMalformedAmountParksBalance(-1));
  await t.test("unsafe integer", () => assertMalformedAmountParksBalance(Number.MAX_SAFE_INTEGER + 1));
  await t.test("NaN", () => assertMalformedAmountParksBalance(Number.NaN));
  await t.test("infinity", () => assertMalformedAmountParksBalance(Number.POSITIVE_INFINITY));
  await t.test("missing", () => assertMalformedAmountParksBalance(undefined));
});

test("FULL-010: malformed refund job ids are refused without coercing another job path", async () => {
  const invalidJobIds = [undefined, null, false, 0, true, "", " ", " job ", "job/other"];
  for (const jobId of invalidJobIds) {
    const store = new FakeFirestore({
      jobs: {
        job: { remainingEscrowUgx: 120000, escrowStatus: "FUNDS_LOCKED_IN_ESCROW" },
        true: { remainingEscrowUgx: 77777, escrowStatus: "FUNDS_LOCKED_IN_ESCROW" },
      },
      refunds: { "confirmed-current": { jobId, amount: 30000, status: "SUCCESS" } },
    });
    await assert.rejects(
      applyRefundEscrowEffect(
        store,
        "confirmed-current",
        { jobId, amount: 30000 },
        () => 1238,
        (code, message, details) => Object.assign(new Error(message), { code, details }),
      ),
      error => {
        assert.equal(error.code, "failed-precondition");
        assert.equal(error.details?.reason, "invalid_refund_job_id");
        return true;
      },
      `invalid refund job id ${String(jobId)}`
    );

    const actualJob = await store.collection("jobs").doc("job").get();
    const coercedJob = await store.collection("jobs").doc("true").get();
    assert.equal(actualJob.get("remainingEscrowUgx"), 120000, "unknown binding cannot mutate an unrelated job");
    assert.equal(coercedJob.get("remainingEscrowUgx"), 77777, "boolean true cannot be coerced into jobs/true");
  }
});

test("FULL-010: historical and unapplied success cannot reserve money", async () => {
  for (const payment of [{ status: "SUCCESS" }, { successEvidenceVersion: null }, { escrowLockedAt: null }, { currency: "USD" }]) {
    const { result, rows, lock } = await reserve({ payment });
    assert.equal(result.ok, false);
    assert.equal(rows.size, 0);
    assert.equal(lock.exists, false);
  }
});

test("FULL-010: job, payer and exact collection binding are rechecked without mutation", async () => {
  for (const options of [
    { job: { activeCollectionId: "other" } },
    { job: { escrowLockedByTransactionId: "other" } },
    { job: { postedByUid: "other" } },
    { payment: { jobId: "other" } },
    { payment: { clientUid: "other" } },
    { payment: { clientUid: null } },
  ]) {
    const { result, rows, lock } = await reserve(options);
    assert.equal(result.ok, false);
    assert.equal(rows.size, 0);
    assert.equal(lock.exists, false);
  }
});

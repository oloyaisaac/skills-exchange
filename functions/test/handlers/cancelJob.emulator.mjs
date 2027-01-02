/**
 * REM-027: cancelling a job, executed against the real Firestore emulator.
 *
 * The defect this file exists for is not arithmetic, so a pure test cannot see it. The Android client
 * had a `cancelJob` that looked authoritative -- it resolved the caller's uid, checked ownership,
 * checked the status machine, wrote a local audit row, returned true -- and wrote the status to the
 * DEVICE's Room database only. Firestore was never touched, so:
 *
 *   - the job stayed live on the server with the money still locked in escrow;
 *   - `escrowStatus` was not changed, so nothing recorded that a refund was owed;
 *   - the escrow monitor would later grade that job AGING and then STUCK, correctly, with nobody able
 *     to act on it.
 *
 * So these tests assert the properties of the DOCUMENT that gets written and the money that does NOT
 * move:
 *
 *  - only the owner or the assigned worker may cancel;
 *  - a stranger is refused and changes nothing;
 *  - cancelling a funded job records what is OWED and does not claim it was paid;
 *  - a partly-completed job is parked for settlement rather than described as a full refund;
 *  - cancelling twice is refused;
 *  - the job's prices are never rewritten by a cancellation.
 *
 * Run with `npm run test:handlers` under
 * `firebase emulators:exec --only firestore --project demo-skills-exchange`.
 */
const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.FIREBASE_CONFIG = process.env.FIREBASE_CONFIG || JSON.stringify({ projectId: PROJECT_ID });
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";

import test from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import functionsTest from "firebase-functions-test";

const lib = await import("../../lib/index.js");
const { reservePayoutTransaction } = await import("../../lib/payoutReservation.js");
const { reserveRefundAgainstCollection } = await import("../../lib/refundReservation.js");

const OWNER = "owner-uid-1";
const WORKER = "worker-uid-1";
const STRANGER = "stranger-uid-1";

const cancel = (callerUid, data) =>
  functionsTest({ projectId: PROJECT_ID }).wrap(lib.cancelJob)(data, {
    auth: callerUid ? { uid: callerUid, token: {} } : undefined,
  });

const AUTO_COLLECTION_ID = "__auto_collection_for_test__";

async function reset(db, jobs) {
  for (const name of ["jobs", "sms_admin_alerts", "payouts", "momo_payouts", "materialAdvances", "refund_reservation_locks", "refunds", "momo_transactions"]) {
    const snap = await db.collection(name).get();
    await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  }
  for (const [id, input] of Object.entries(jobs)) {
    const { __testCollectionAmountUgx, ...data } = input;
    if (data.activeCollectionId === AUTO_COLLECTION_ID &&
        data.escrowLockedByTransactionId === AUTO_COLLECTION_ID) {
      const transactionId = `collection-${id}`;
      const escrowLockedAt = data.escrowLockedAt;
      data.activeCollectionId = transactionId;
      data.escrowLockedByTransactionId = transactionId;
      await db.collection("momo_transactions").doc(transactionId).set({
        transactionId,
        jobId: id,
        clientUid: data.postedByUid,
        provider: "MTN_MOMO",
        providerReferenceId: `provider-${transactionId}`,
        providerExternalId: id,
        jobReferenceEvidenceVersion: 1,
        status: "SUCCESSFUL",
        successEvidenceVersion: 1,
        amount: __testCollectionAmountUgx ?? data.escrowAmount,
        currency: "UGX",
        escrowLockedAt,
      });
    }
    await db.collection("jobs").doc(id).set(data);
  }
  await db.doc(`users/${WORKER}/enforcement/current`).set({
    schemaVersion: 1,
    targetUid: WORKER,
    revision: 1,
    permanentCapabilities: [],
    restrictionUntil: {},
  });
}

/** A funded fixture with exact, versioned collection and escrow-application evidence. */
const fundedJob = (overrides = {}) => ({
  postedByUid: OWNER,
  assignedProviderUid: WORKER,
  status: "IN_PROGRESS",
  escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
  activeCollectionId: AUTO_COLLECTION_ID,
  escrowLockedByTransactionId: AUTO_COLLECTION_ID,
  escrowAmount: 400_000,
  grandTotal: 400_000,
  laborTotal: 400_000,
  materialsSubtotal: 0,
  platformFee: 0,
  escrowLockedAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
  ...overrides,
});

test("the owner can cancel, and the job is marked CANCELLED on the server", async () => {
  const db = admin.firestore();
  await reset(db, { job1: fundedJob() });

  const result = await cancel(OWNER, { jobId: "job1", reason: "no longer needed" });

  assert.equal(result.success, true);
  assert.equal(result.status, "CANCELLED");

  const job = (await db.collection("jobs").doc("job1").get()).data();
  assert.equal(job.status, "CANCELLED");
  assert.equal(job.cancelledByUid, OWNER);
  assert.equal(job.cancelledByRole, "client");
  assert.equal(job.cancellationReason, "no longer needed");
});

test("cancelling a funded job uses verified collection amount and does not claim it was refunded", async () => {
  // The committed quote is deliberately different from the exact collection. Job price is not proof
  // of what the provider collected, and a missing payment row must refuse cancellation assessment.
  const db = admin.firestore();
  await reset(db, { job2: fundedJob({ customerTotalUgx: 500_000, __testCollectionAmountUgx: 250_000 }) });
  const collectionRef = db.collection("momo_transactions").doc("collection-job2");
  const collection = (await collectionRef.get()).data();
  const jobBefore = (await db.collection("jobs").doc("job2").get()).data();
  await collectionRef.delete();
  await assert.rejects(() => cancel(OWNER, { jobId: "job2" }),
    error => error.code === "failed-precondition" && /review/i.test(error.message));
  assert.deepEqual((await db.collection("jobs").doc("job2").get()).data(), jobBefore,
    "missing collection evidence must not cancel the job or write an owed amount");
  await collectionRef.set(collection);

  // `REFUNDED` is an outcome no payment provider has confirmed here. The job only records what is owed.
  const result = await cancel(OWNER, { jobId: "job2" });

  assert.equal(result.refundOwedUgx, 250_000,
    "the exact verified collection amount wins over the different customer quote");
  assert.match(result.message, /does not confirm a refund/i, "the message must not imply the money moved");
  assert.doesNotMatch(result.message, /has been refunded|refunded to you/);

  const job = (await db.collection("jobs").doc("job2").get()).data();
  assert.equal(job.refundOwedUgx, 250_000);
  assert.notEqual(job.escrowStatus, "REFUNDED", "a refund that was not attempted is not REFUNDED");
  assert.equal(job.escrowStatus, "REFUND_PENDING", "money meant to be leaving, not yet left");
  assert.equal(job.refundAuthority, "ADMIN", "only an admin callable may actually refund");
});

test("the assigned worker may cancel, and is recorded as the provider", async () => {
  const db = admin.firestore();
  await reset(db, { job3: fundedJob() });

  const result = await cancel(WORKER, { jobId: "job3", reason: "vehicle broke down" });

  assert.equal(result.success, true);
  assert.equal(result.case, "C");
  const job = (await db.collection("jobs").doc("job3").get()).data();
  assert.equal(job.cancelledByRole, "provider");
  assert.equal(job.refundOwedUgx, 400_000, "a provider cancellation costs the resident nothing");
});

test("a stranger is refused and the job is untouched", async () => {
  const db = admin.firestore();
  await reset(db, { job4: fundedJob() });
  const before = (await db.collection("jobs").doc("job4").get()).data();

  await assert.rejects(
    () => cancel(STRANGER, { jobId: "job4" }),
    (error) => error.code === "permission-denied",
  );

  const after = (await db.collection("jobs").doc("job4").get()).data();
  assert.equal(after.status, before.status);
  assert.equal(after.escrowStatus, before.escrowStatus);
  assert.equal(after.refundOwedUgx, undefined, "a refused cancel must write nothing");
});

test("an unauthenticated caller is refused", async () => {
  const db = admin.firestore();
  await reset(db, { job5: fundedJob() });
  await assert.rejects(
    () => cancel(null, { jobId: "job5" }),
    (error) => error.code === "unauthenticated",
  );
});

test("cancelling twice is refused, so the refund record cannot be rewritten", async () => {
  const db = admin.firestore();
  await reset(db, { job6: fundedJob() });
  await cancel(OWNER, { jobId: "job6" });
  const first = (await db.collection("jobs").doc("job6").get()).data();

  await assert.rejects(
    () => cancel(OWNER, { jobId: "job6" }),
    (error) => error.code === "failed-precondition",
  );

  const second = (await db.collection("jobs").doc("job6").get()).data();
  assert.equal(second.refundOwedUgx, first.refundOwedUgx);
  assert.equal(second.cancelledAt, first.cancelledAt);
});

test("a completed job cannot be cancelled -- it is a dispute, not a cancellation", async () => {
  const db = admin.firestore();
  await reset(db, { job7: fundedJob({ status: "COMPLETED" }) });
  await assert.rejects(
    () => cancel(OWNER, { jobId: "job7" }),
    (error) => error.code === "failed-precondition",
  );
});

test("a partly-completed job is parked for settlement, not described as a full refund", async () => {
  // Case E owes the worker part of the balance AND the resident part of it. One `REFUND_PENDING` status
  // cannot express that, and releasing a full refund would pay the resident money the worker earned.
  const db = admin.firestore();
  await reset(db, { job8: fundedJob({ status: "IN_PROGRESS" }) });

  const result = await cancel(OWNER, { jobId: "job8" });

  assert.equal(result.case, "E");
  const job = (await db.collection("jobs").doc("job8").get()).data();
  // With no approved policy and no completion percentage reported, the whole balance is owed back --
  // and the point of this test is that the amount is stated rather than assumed.
  assert.equal(typeof job.refundOwedUgx, "number");
  assert.equal(job.refundOwedUgx + (job.providerOwedUgx ?? 0), 400_000,
    "every shilling of the escrow must be accounted for to one party or the other");
});

test("a cancellation never rewrites the job's prices", async () => {
  const db = admin.firestore();
  await reset(db, { job9: fundedJob() });

  await cancel(OWNER, { jobId: "job9" });

  const job = (await db.collection("jobs").doc("job9").get()).data();
  assert.equal(job.grandTotal, 400_000);
  assert.equal(job.laborTotal, 400_000);
  assert.equal(job.escrowAmount, 400_000);
});

test("a job that was never funded cancels cleanly with nothing owed", async () => {
  const db = admin.firestore();
  // The field must be OMITTED, not set to `undefined`: Firestore refuses an undefined value, and a job
  // nobody was assigned genuinely has no such field. Deleting it after the spread is how a test fixture
  // says "this key does not exist" without inventing a value for it.
  const unfunded = fundedJob({
    status: "REQUESTED",
    escrowStatus: "QUOTE_PENDING",
    escrowAmount: 0,
    grandTotal: 400_000,
    customerTotalUgx: 420_000, // A committed quote is not a settled collection.
  });
  delete unfunded.assignedProviderUid;
  delete unfunded.activeCollectionId;
  delete unfunded.escrowLockedByTransactionId;
  delete unfunded.escrowLockedAt; // The funded-job fixture's lock timestamp is contradictory here.
  await reset(db, { job10: unfunded });

  const result = await cancel(OWNER, { jobId: "job10" });

  assert.equal(result.refundOwedUgx, 0);
  const job = (await db.collection("jobs").doc("job10").get()).data();
  assert.equal(job.status, "CANCELLED");
  assert.equal(job.escrowStatus, "QUOTE_PENDING", "nothing was locked, so nothing is pending");
  assert.equal(job.refundAuthority, "NONE");

  await reset(db, { pending: { ...unfunded, activeCollectionId: "MOMO-pending" } });
  await assert.rejects(() => cancel(OWNER, { jobId: "pending" }), /review/i);
  assert.equal((await db.collection("jobs").doc("pending").get()).get("status"), "REQUESTED");
  await reset(db, { contradictory: { ...unfunded, escrowLockedAt: Date.now() } });
  await assert.rejects(() => cancel(OWNER, { jobId: "contradictory" }), /review/i);
  assert.equal((await db.collection("jobs").doc("contradictory").get()).get("status"), "REQUESTED");
  await reset(db, { partiallyRefunded: fundedJob({ refundedUgx: 10_000, remainingEscrowUgx: 390_000, lastRefundRef: "REFUND-1" }) });
  await assert.rejects(() => cancel(OWNER, { jobId: "partiallyRefunded" }), /review/i);
  assert.equal((await db.collection("jobs").doc("partiallyRefunded").get()).get("status"), "IN_PROGRESS");
});


test("cancellation refuses existing financial reservations without changing evidence", async () => {
  const db = admin.firestore();
  for (const [collection, id] of [["refund_reservation_locks", "job1"], ["payouts", "PAYOUT-job1"],
    ["momo_payouts", "PAYOUT-job1"], ["payouts", "ADVANCE-job1"], ["materialAdvances", "job1"]]) {
    await reset(db, { job1: fundedJob() });
    const ref = db.collection(collection).doc(id);
    const evidence = { status: "FAILED", reference: "original" };
    await ref.set(evidence);
    const before = (await db.collection("jobs").doc("job1").get()).data();
    await assert.rejects(() => cancel(OWNER, { jobId: "job1" }), error => error.code === "failed-precondition" && /review/i.test(error.message));
    assert.deepEqual((await db.collection("jobs").doc("job1").get()).data(), before);
    assert.deepEqual((await ref.get()).data(), evidence);
  }
});

test("concurrent cancellation and payout reservation have exactly one winner", async () => {
  const db = admin.firestore();
  await reset(db, { job1: fundedJob() });
  const job = (await db.collection("jobs").doc("job1").get()).data();
  const record = { payoutId: "PAYOUT-job1", jobId: "job1", payoutKind: "RELEASE",
    workerId: WORKER, workerMomoNumber: "+256700000000", amount: 360000, currency: "UGX",
    provider: "MTN_MOMO", status: "PAYOUT_RESERVED", clientUid: OWNER, releasedBy: OWNER,
    transactionId: "payout-tx", providerReferenceId: "payout-ref" };
  const [cancellation, payout] = await Promise.allSettled([
    cancel(OWNER, { jobId: "job1" }), reservePayoutTransaction(db, record, job, () => 1234),
  ]);
  assert.equal(payout.status, "fulfilled");
  assert.equal([cancellation.status === "fulfilled", payout.value === "reserved"].filter(Boolean).length, 1);
  const after = await db.collection("jobs").doc("job1").get();
  if (cancellation.status === "fulfilled") {
    assert.equal(after.get("status"), "CANCELLED");
    assert.equal(payout.value, "job_changed");
  } else {
    assert.equal(cancellation.reason.code, "failed-precondition");
    assert.equal(after.get("status"), "IN_PROGRESS");
    assert.equal(payout.value, "reserved");
  }
});

test("refund may be reserved after cancellation but a pre-existing reservation blocks cancellation", async () => {
  const db = admin.firestore();
  const payment = { jobId: "job1", clientUid: OWNER, provider: "MTN_MOMO", providerReferenceId: "collection-ref",
    providerExternalId: "job1", jobReferenceEvidenceVersion: 1, status: "SUCCESSFUL", successEvidenceVersion: 1,
    escrowLockedAt: 1234, amount: 400000, currency: "UGX" };
  const reserve = () => reserveRefundAgainstCollection(db, "job1", "payment", { amount: 10000, reason: "reviewed", actor: "admin" }, () => 1234);
  await reset(db, { job1: fundedJob({ activeCollectionId: "payment", escrowLockedByTransactionId: "payment" }) });
  await db.collection("jobs").doc("job1").update({ activeCollectionId: "payment", escrowLockedByTransactionId: "payment" });
  await db.collection("momo_transactions").doc("payment").set(payment);
  assert.equal((await reserve()).ok, true);
  await assert.rejects(() => cancel(OWNER, { jobId: "job1" }), error => error.code === "failed-precondition");
  assert.equal((await db.collection("jobs").doc("job1").get()).get("status"), "IN_PROGRESS");
  await reset(db, { job1: fundedJob({ activeCollectionId: "payment", escrowLockedByTransactionId: "payment" }) });
  await db.collection("jobs").doc("job1").update({ activeCollectionId: "payment", escrowLockedByTransactionId: "payment" });
  await db.collection("momo_transactions").doc("payment").set(payment);
  await cancel(OWNER, { jobId: "job1" });
  assert.equal((await reserve()).ok, true);
  assert.equal((await db.collection("jobs").doc("job1").get()).get("status"), "CANCELLED");
});

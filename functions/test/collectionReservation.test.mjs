/**
 * GAP-026: the collection reservation is the ONE place where a price must not change under a
 * collection in progress.
 *
 * ## Why this needs its own test
 *
 * `reserveCollectionTransaction` re-validates the collection INSIDE a transaction and then compares a
 * pinned field list between the freshly-read job and the job the caller validated against. Until now
 * that function was exercised only by the Firestore emulator suite, so on a machine without an
 * emulator it was an untested function that money depends on.
 *
 * The pinned list is not decoration. `escrowRelease` pays `workerNetEarningsUgx` and bounds the payout
 * by `customerTotalUgx`; if either could be rewritten between the validation and the commit, a
 * collection would be taken against one price and the payout reconciled against another. The tests
 * below drive the REAL function against the repo's optimistic-concurrency double, which models read
 * sets, conflict detection and retry (see `fakeFirestoreConcurrency.test.mjs` for what that double does
 * and does not model).
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { reserveCollectionTransaction } from "../lib/collectionReservation.js";
import { validateCollectionInput } from "../lib/momoCollection.js";
import { buildPricingSnapshot, pricingSnapshotJobFields } from "../lib/pricingSnapshot.js";

const OWNER = "uid_owner";
const PHONE = "+256772000111";

/** A job that is eligible for collection and carries the full server-written committed snapshot. */
function job(overrides = {}) {
  const snapshot = buildPricingSnapshot({
    servicePrice: 50_000,
    materialsCost: 10_000,
    additionalCharges: 0,
  });
  return {
    ...pricingSnapshotJobFields(snapshot),
    postedByUid: OWNER,
    status: "QUOTE_ACCEPTED",
    escrowStatus: "QUOTE_PENDING",
    grandTotal: snapshot.customerTotalUgx,
    budget: snapshot.customerTotalUgx,
    momoPhoneNumber: PHONE,
    currency: "UGX",
    platformFee: 0,
    pricingSnapshotSource: "job-quote-accepted",
    ...overrides,
  };
}

const input = { jobId: "job_1", callerUid: OWNER, clientPhone: PHONE };

/** Run the real reservation against a fresh fake holding `stored`, validating against `expected`. */
async function reserve({ stored, expected = stored, requestedAmountUgx }) {
  const fake = new FakeFirestore({ jobs: { job_1: stored }, momo_transactions: {} });
  const result = await reserveCollectionTransaction(
    fake,
    { ...input, requestedAmountUgx },
    "TXN-1",
    "REF-1",
    1000,
    expected
  );
  const after = fake.collections.get("jobs").get("job_1");
  const txns = [...(fake.collections.get("momo_transactions") || new Map()).values()];
  return { result, after, txns, fake };
}

test("a consistent snapshot reserves exactly once and writes the agreed amount", async () => {
  const { result, after, txns } = await reserve({ stored: job() });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.amountUgx, 60000);
  assert.equal(txns.length, 1);
  assert.equal(txns[0].amount, 60000, "the transaction must record the price the server committed");
  assert.deepEqual(txns[0].receiptContext, {
    version: 1,
    payerUid: OWNER,
    jobId: "job_1",
    amountUgx: 60_000,
    workerUid: null,
    pricingSnapshot: {
      version: "worker-deducted-v1",
      source: "job-quote-accepted",
      policyVersion: "worker-deducted-v1",
      laborUgx: 50_000,
      materialsUgx: 10_000,
      additionalChargesUgx: 0,
      customerTotalUgx: 60_000,
      commissionUgx: 2_500,
      maintenanceUgx: 2_500,
      platformFeeUgx: 5_000,
      workerNetEarningsUgx: 55_000,
      commissionBps: 500,
      maintenanceBps: 500,
    },
    pricingStatus: "VERIFIED",
  }, "reservation must carry the exact server-written pricing context into confirmation");
  assert.equal(after.activeCollectionId, "TXN-1", "the job must be marked as reserved");
});

/**
 * A full internally consistent snapshot used to isolate changes to its non-amount provenance.
 * Changing between the two recognized server sources leaves the price valid, so only the reservation
 * pin can catch that the source changed after the caller's initial validation.
 */
function committedSnapshotJob(overrides = {}) {
  return job(overrides);
}

test("a snapshot provenance source changed between validation and commit is refused", async () => {
  const expected = committedSnapshotJob();
  const stored = committedSnapshotJob({ pricingSnapshotSource: "job-agreement-bound" });
  assert.equal(expected.pricingSnapshotSource, "job-quote-accepted");
  assert.equal(stored.pricingSnapshotSource, "job-agreement-bound");

  // Both sources are recognized and every monetary figure remains consistent, so revalidation alone
  // accepts the stored job. The snapshot source must still be pinned to the initial decision.
  const { result, txns } = await reserve({ stored, expected });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "amount_mismatch");
  assert.equal(txns.length, 0, "a reservation against a changed snapshot source must not create a money record");
});

test("agreement version and content hash cannot change after initial collection validation", async () => {
  const hashA = "a".repeat(64);
  const hashB = "b".repeat(64);
  const expected = committedSnapshotJob({ agreementBindingVersion: 1, agreementContentHash: hashA });
  const changed = [
    ["binding version", committedSnapshotJob({ agreementBindingVersion: 2, agreementContentHash: hashA })],
    ["content hash", committedSnapshotJob({ agreementBindingVersion: 1, agreementContentHash: hashB })],
  ];

  // Both jobs independently pass collection validation with the same amount and pricing snapshot.
  // Only the bound agreement identity differs; reservation must not proceed against the newer or
  // replaced agreement after the caller validated the original job state.
  assert.equal(validateCollectionInput({ job: expected, callerUid: OWNER, clientPhone: PHONE }).ok, true);
  for (const [label, stored] of changed) {
    assert.equal(validateCollectionInput({ job: stored, callerUid: OWNER, clientPhone: PHONE }).ok, true,
      `${label}: the transactional job remains otherwise collectible`);
    const { result, txns } = await reserve({ stored, expected });
    assert.equal(result.ok, false, `${label} must be pinned to the initial read`);
    assert.equal(result.error.code, "amount_mismatch", label);
    assert.equal(txns.length, 0, `${label} change cannot create a collection reservation`);
  }
});

test("a stored net inconsistent with committed deductions is refused before reservation", async () => {
  // The collected customer total remains the same but the recorded payout is changed without matching
  // fee components. Shared snapshot reconciliation refuses this corrupt record before a reservation.
  const { result, txns } = await reserve({
    stored: committedSnapshotJob({ workerNetEarningsUgx: 60000 }),
    expected: committedSnapshotJob(),
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "amount_mismatch");
  assert.equal(txns.length, 0);
});

test("a duplicate reservation cannot create a second money record", async () => {
  const fake = new FakeFirestore({ jobs: { job_1: job() }, momo_transactions: {} });
  const first = await reserveCollectionTransaction(fake, input, "TXN-1", "REF-1", 1000, job());
  assert.equal(first.ok, true);

  // Second attempt, same job. The marker written by the first must block it outright.
  const second = await reserveCollectionTransaction(fake, input, "TXN-2", "REF-2", 2000, job());
  assert.equal(second.ok, false);
  assert.equal(second.error.code, "duplicate_request");
  assert.equal(second.error.transactionId, "TXN-1", "the refusal must name the record to reconcile");

  const txns = [...fake.collections.get("momo_transactions").values()];
  assert.equal(txns.length, 1, "two attempts must never leave two money records");
});

test("an existing transaction record blocks a new attempt even with no marker", async () => {
  // A job written by an older build may carry a prior transaction but no `activeCollectionId`. The
  // lookaside query is what stops a second collection in that case; without it a crash between the
  // two writes would permit a double charge.
  const fake = new FakeFirestore({
    jobs: { job_1: job() },
    momo_transactions: { "TXN-OLD": { jobId: "job_1", status: "PENDING" } },
  });
  const result = await reserveCollectionTransaction(fake, input, "TXN-2", "REF-2", 2000, job());
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "duplicate_request");
  assert.equal([...fake.collections.get("momo_transactions").values()].length, 1);
});

test("a malformed reservation marker demands reconciliation instead of guessing", async () => {
  // A marker containing `/` would be usable as a document path. Treating it as "no marker" would allow
  // a second collection; treating it as valid would let a crafted id address another document.
  for (const marker of ["a/b", "", 42]) {
    const { result, txns } = await reserve({ stored: job({ activeCollectionId: marker }) });
    assert.equal(result.ok, false, `marker=${JSON.stringify(marker)}`);
    assert.equal(result.error.code, "invalid_job_state");
    assert.equal(txns.length, 0);
  }
});

test("an ineligible job is refused before any record exists", async () => {
  // Failure handling at the other end from the snapshot: the reservation must not create a money
  // record for a job nobody may collect (not the owner, already funded, wrong status).
  for (const [label, stored, caller] of [
    ["not the owner", job(), "uid_stranger"],
    ["already funded", job({ escrowStatus: "FUNDS_LOCKED_IN_ESCROW" }), OWNER],
    ["wrong status", job({ status: "POSTED" }), OWNER],
  ]) {
    const fake = new FakeFirestore({ jobs: { job_1: stored }, momo_transactions: {} });
    const result = await reserveCollectionTransaction(
      fake, { ...input, callerUid: caller }, "TXN-1", "REF-1", 1000, stored
    );
    assert.equal(result.ok, false, label);
    assert.equal([...fake.collections.get("momo_transactions").values()].length, 0, label);
    assert.equal(fake.collections.get("jobs").get("job_1").activeCollectionId, undefined, label);
  }
});

test("the client cannot talk the reserved amount up or down", async () => {
  for (const wrong of [1, 59999, 65000]) {
    const { result, txns } = await reserve({ stored: job(), requestedAmountUgx: wrong });
    assert.equal(result.ok, false, `requested=${wrong}`);
    assert.equal(result.error.code, "amount_mismatch");
    assert.equal(txns.length, 0);
  }
});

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

const OWNER = "uid_owner";
const PHONE = "+256772000111";

/** A job that is eligible for collection and carries a committed snapshot. */
function job(overrides = {}) {
  return {
    postedByUid: OWNER,
    status: "QUOTE_ACCEPTED",
    escrowStatus: "QUOTE_PENDING",
    grandTotal: 60000,
    budget: 60000,
    momoPhoneNumber: PHONE,
    currency: "UGX",
    laborTotal: 50000,
    materialsSubtotal: 10000,
    platformFee: 0,
    pricingSnapshotVersion: "worker-deducted-v1",
    customerTotalUgx: 60000,
    workerNetEarningsUgx: 54000,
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
  assert.equal(after.activeCollectionId, "TXN-1", "the job must be marked as reserved");
});

/**
 * Cases where the snapshot changes but `validateCollectionInput` would still say yes.
 *
 * This distinction matters and my first attempt at these tests got it wrong: with a labour line
 * present, changing `customerTotalUgx` also breaks the labour+materials guard, so validation alone
 * refuses and the pinned list is never exercised -- the test would have passed with the pinning
 * removed. A job with NO labour line is the case where the two snapshot fields are the ONLY check, so
 * these are the tests that actually prove the pinning works.
 */
function snapshotOnlyJob(overrides = {}) {
  return {
    postedByUid: OWNER,
    status: "QUOTE_ACCEPTED",
    escrowStatus: "QUOTE_PENDING",
    grandTotal: 60000,
    budget: 60000,
    momoPhoneNumber: PHONE,
    currency: "UGX",
    pricingSnapshotVersion: "worker-deducted-v1",
    customerTotalUgx: 60000,
    workerNetEarningsUgx: 54000,
    ...overrides,
  };
}

test("a snapshot RE-STAMPED between validation and commit is refused", async () => {
  // The isolating case, and the one that proves the pin is load-bearing rather than decorative.
  //
  // Every amount is identical -- grandTotal 60000, customerTotalUgx 60000, net 54000 -- so
  // `validateCollectionInput` accepts it and the amount checks all pass. Only the policy STAMP changed:
  // the job was re-priced under a different snapshot version while the collection waited. An amount
  // guard cannot see that; the pinned `pricingSnapshotVersion` is the only thing that can.
  //
  // Without this test, removing the pin from `pinnedFields` left the whole suite green -- I checked,
  // and that is why this case exists rather than a second amount-based one.
  const { result, txns } = await reserve({
    stored: snapshotOnlyJob({ pricingSnapshotVersion: "worker-deducted-v2" }),
    expected: snapshotOnlyJob(),
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "amount_mismatch");
  assert.equal(txns.length, 0, "a reservation made against a stale price must not create a money record");
});

test("a worker net lowered between validation and commit is refused", async () => {
  // The customer pays the same figure, so an amount-only check passes -- but the payout would differ
  // from the one the collection was validated against.
  const { result, txns } = await reserve({
    stored: snapshotOnlyJob({ workerNetEarningsUgx: 60000 }),
    expected: snapshotOnlyJob(),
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

/** Local decision coverage for receive_payout checks at both money reservation boundaries. */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { reservePayoutTransaction } from "../lib/payoutReservation.js";
import { reserveMaterialAdvanceSlot } from "../lib/advanceReservation.js";

const WORKER = "worker_1";
const OWNER = "owner_1";

const job = {
  postedByUid: OWNER,
  status: "COMPLETED",
  escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
  assignedProviderUid: WORKER,
  assignedProviderId: WORKER,
  assignedWorkerId: WORKER,
  laborTotal: 45000,
  materialsSubtotal: 5000,
  remainingEscrowUgx: 50000,
  currency: "UGX",
};

const state = (overrides = {}) => ({
  schemaVersion: 1,
  targetUid: WORKER,
  revision: 1,
  permanentCapabilities: [],
  restrictionUntil: {},
  ...overrides,
});

function storeWith(stateOverride = {}) {
  return new FakeFirestore({
    jobs: { job_1: job },
    "users/worker_1/enforcement": { current: state(stateOverride) },
  });
}

const payout = {
  payoutId: "PAYOUT-job_1",
  jobId: "job_1",
  payoutKind: "RELEASE",
  workerId: WORKER,
  workerMomoNumber: "+256700000000",
  amount: 45000,
  currency: "UGX",
  provider: "MTN_MOMO",
  status: "PAYOUT_RESERVED",
  clientUid: OWNER,
  releasedBy: OWNER,
  transactionId: "PAYOUT-job_1",
  providerReferenceId: "ref-1",
};

const advanceInput = {
  jobId: "job_1",
  callerUid: OWNER,
  provider: "MTN_MOMO",
  maskedWorkerNumber: "***0000",
  expected: { kind: "ALLOW", amountUgx: 2500, materialsSubtotal: 5000, workerUid: WORKER },
};

async function assertRestrictedReservations(label, overrides) {
  const store = storeWith(overrides);
  assert.equal(await reservePayoutTransaction(store, payout, job, () => 1234), "recipient_restricted", label);
  assert.equal(store.rows("payouts").has(payout.payoutId), false, "a refusal leaves no payout reservation");
  assert.equal(await reserveMaterialAdvanceSlot(store, advanceInput, () => 1234), "recipient_restricted", label);
  assert.equal(store.rows("materialAdvances").has("job_1"), false, "a refusal leaves no advance slot");
}

test("payout and advance reservations refuse an active deadline", async () => {
  await assertRestrictedReservations("active deadline", { restrictionUntil: { receive_payout: Date.now() + 60_000 } });
});

test("payout and advance reservations refuse a permanent capability", async () => {
  await assertRestrictedReservations("permanent capability", { permanentCapabilities: ["receive_payout"] });
});

test("payout and advance reservations refuse a malformed deadline", async () => {
  await assertRestrictedReservations("malformed deadline", { restrictionUntil: { receive_payout: "not-a-timestamp" } });
});

test("an expired receive_payout deadline allows a new payout and advance reservation", async () => {
  const store = storeWith({ restrictionUntil: { receive_payout: Date.now() - 60_000 } });
  assert.equal(await reservePayoutTransaction(store, payout, job, () => 1234), "reserved");
  assert.equal(store.rows("payouts").has(payout.payoutId), true);

  const advanceStore = storeWith({ restrictionUntil: { receive_payout: Date.now() - 60_000 } });
  assert.equal(await reserveMaterialAdvanceSlot(advanceStore, advanceInput, () => 1234), "reserved");
  assert.equal(advanceStore.rows("materialAdvances").has("job_1"), true);

  // The transaction repeats the pure decision against fresh job data. A malformed present canonical
  // UID must therefore refuse before creating an advance slot, even when legacy aliases name the
  // expected worker.
  for (const malformedCanonicalUid of [false, 0, " "]) {
    const malformedStore = storeWith();
    await malformedStore.collection("jobs").doc("job_1").update({
      assignedProviderUid: malformedCanonicalUid,
    });
    assert.equal(await reserveMaterialAdvanceSlot(malformedStore, advanceInput, () => 1234), "job_changed");
    assert.equal(malformedStore.rows("materialAdvances").has("job_1"), false);
  }
});

test("missing, stale-schema, and UID-mismatched aggregate documents fail closed", async () => {
  for (const invalid of [
    undefined,
    { ...state(), schemaVersion: 2 },
    { ...state(), targetUid: "another_worker" },
  ]) {
    const store = storeWith();
    if (invalid === undefined) {
      await store.doc("users/worker_1/enforcement/current").delete();
    } else {
      await store.doc("users/worker_1/enforcement/current").set(invalid);
    }
    assert.equal(await reservePayoutTransaction(store, payout, job, () => 1234), "recipient_restricted");
    assert.equal(store.rows("payouts").has(payout.payoutId), false);
    assert.equal(await reserveMaterialAdvanceSlot(store, advanceInput, () => 1234), "recipient_restricted");
    assert.equal(store.rows("materialAdvances").has("job_1"), false);
  }
});

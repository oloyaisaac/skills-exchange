/** REM-026: escrow release policy. */
import test from "node:test";
import assert from "node:assert/strict";
import { decideEscrowRelease } from "../lib/escrowRelease.js";

const job = (overrides = {}) => ({
  status: "COMPLETED",
  escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
  assignedProvider: "worker_1",
  escrowAmount: 50000,
  ...overrides,
});

test("a funded, completed job releases the server-side amount", () => {
  const decision = decideEscrowRelease(job(), "worker_1", "+256700000001");
  assert.equal(decision.kind, "RELEASE");
  assert.equal(decision.amount, 50000);
});

test("a repeated release returns the existing payout instead of paying twice", () => {
  const decision = decideEscrowRelease(
    job({ escrowStatus: "RELEASED_TO_WORKER", releasePayoutRef: "PAYOUT-job_1" }),
    "worker_1",
    "+256700000001"
  );
  assert.deepEqual(decision, { kind: "ALREADY_RELEASED", payoutRef: "PAYOUT-job_1" });
});

test("unfunded escrow, wrong worker, bad wallet and zero amount are rejected", () => {
  const unfunded = decideEscrowRelease(job({ escrowStatus: "QUOTE_PENDING" }), "worker_1", "+256700000001");
  assert.equal(unfunded.kind, "REJECT");
  assert.match(unfunded.message, /not funded/i);

  const wrongWorker = decideEscrowRelease(job(), "worker_2", "+256700000001");
  assert.equal(wrongWorker.kind, "REJECT");

  const badWallet = decideEscrowRelease(job(), "worker_1", "not-a-phone");
  assert.equal(badWallet.kind, "REJECT");
  assert.match(badWallet.message, /mobile-money/i);

  const zero = decideEscrowRelease(job({ escrowAmount: 0, budget: 0 }), "worker_1", "+256700000001");
  assert.equal(zero.kind, "REJECT");
});

test("the client field name assignedProviderId authorizes the assigned worker", () => {
  const job = {
    status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    assignedProviderId: "worker_1",
    escrowAmount: 50_000,
  };
  const decision = decideEscrowRelease(job, "worker_1", "+256700000000");
  assert.equal(decision.kind, "RELEASE");
  assert.equal(decision.amount, 50_000);
});


// AUDIT-R17/R18: `assignedProviderUid` is the canonical worker identity. Before the client mirrored
// it, only the catalogue id (`assignedProviderId`, e.g. "prov_1") reached Firestore -- and that id has
// no `users/{id}` document, so the payee lookup found no mobile-money number.
test("the canonical assignedProviderUid authorizes the worker even when the catalogue id is a seed id", () => {
  const seedJob = {
    status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    assignedProviderId: "prov_1",
    assignedProviderUid: "worker_1",
    escrowAmount: 50_000,
  };
  assert.equal(decideEscrowRelease(seedJob, "worker_1", "+256700000000").kind, "RELEASE");
  // A stranger must still be refused, even when the job only carries a seed catalogue id.
  const stranger = decideEscrowRelease(seedJob, "worker_2", "+256700000009");
  assert.equal(stranger.kind, "REJECT");
  assert.match(stranger.message, /does not match assigned worker/);
});

test("a seed catalogue id alone never authorizes a worker when a uid is present", () => {
  const seedJob = {
    status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    assignedProviderId: "prov_1",
    assignedProviderUid: "worker_1",
    escrowAmount: 50_000,
  };
  // "prov_1" is not the assigned worker, so it must not release the money.
  assert.equal(decideEscrowRelease(seedJob, "prov_1", "+256700000000").kind, "REJECT");
});

test("release refuses fractional and unsafe legacy money amounts", () => {
  for (const amount of [1.125, Number.MAX_SAFE_INTEGER + 1, Infinity, -1, 0]) {
    const decision = decideEscrowRelease(job({ laborTotal: amount }), "worker_1", "+256700000001");
    assert.equal(decision.kind, "REJECT", String(amount));
  }
  assert.equal(decideEscrowRelease(job({ laborTotal: 25005 }), "worker_1", "+256700000001").amount, 25005);
});

// AUDIT-R19: the real client writes `users/{uid}.phoneNumber` (FirebaseService.saveUserIdentity).
// Nothing writes a top-level `momoNumber`/`phone`. The payout lookup read only those two names, so it
// returned "" and every release was rejected -- while the emulator tests stayed green because they
// seeded the fields the client never writes.
import { readWorkerMsisdn } from "../lib/workerMsisdn.js";

const fakeDoc = (fields) => ({ get: (k) => fields[k] });

test("readWorkerMsisdn finds the field the client actually writes (phoneNumber)", () => {
  assert.equal(readWorkerMsisdn(fakeDoc({ phoneNumber: "+256700000000" })), "+256700000000");
});

test("readWorkerMsisdn trims and prefers phoneNumber over a stale legacy phone", () => {
  assert.equal(
    readWorkerMsisdn(fakeDoc({ phoneNumber: " +256700000001 ", phone: "+256799999999" })),
    "+256700000001"
  );
});

test("readWorkerMsisdn still accepts legacy momoNumber/phone documents", () => {
  assert.equal(readWorkerMsisdn(fakeDoc({ momoNumber: "+256700000002" })), "+256700000002");
  assert.equal(readWorkerMsisdn(fakeDoc({ phone: "+256700000003" })), "+256700000003");
});

test("readWorkerMsisdn returns empty for an account with no number on file", () => {
  assert.equal(readWorkerMsisdn(fakeDoc({})), "");
  assert.equal(readWorkerMsisdn(fakeDoc({ phoneNumber: "   " })), "");
});

test("a phoneNumber-only account passes the release policy (the production shape)", () => {
  const scheduled = {
    status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    assignedProviderUid: "worker_1",
    laborTotal: 60_000,
  };
  const msisdn = readWorkerMsisdn(fakeDoc({ phoneNumber: "+256700000000" }));
  const decision = decideEscrowRelease(scheduled, "worker_1", msisdn);
  assert.equal(decision.kind, "RELEASE");
  assert.equal(decision.amount, 60_000);
});

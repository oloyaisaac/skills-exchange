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

  // Explicitly empty still denotes a legacy row. Falsy values of another type do not: the old
  // truthiness fallback let false/0 discard malformed canonical identity and release via this alias.
  assert.equal(decideEscrowRelease({ ...job, assignedProviderUid: "" }, "worker_1", "+256700000000").kind, "RELEASE");
  for (const malformedCanonicalUid of [false, 0]) {
    assert.equal(
      decideEscrowRelease({ ...job, assignedProviderUid: malformedCanonicalUid }, "worker_1", "+256700000000").kind,
      "REJECT",
      `malformed canonical UID ${String(malformedCanonicalUid)} must not authorize a legacy alias`,
    );
  }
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
  // D-2026-11-24-48: a job with a labour component is now paid its NET, not its gross. 25,005 labour
  // attracts a 2,501 fee (10% = 2,500.5, half-up), so the worker receives 22,504. The old assertion
  // expected the full 25,005, which is the payout the approved policy exists to change.
  assert.equal(decideEscrowRelease(job({ laborTotal: 25005 }), "worker_1", "+256700000001").amount, 22504);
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
  // 60,000 labour -> 6,000 total deduction (3,000 + 3,000) -> 54,000 net under the approved policy.
  assert.equal(decision.amount, 54_000);
});

// AUDIT-R19: the cashout gate requires a VERIFIED destination, and the flag it reads must actually be
// written by the verification flow. Before the fix nothing wrote `phoneVerified`, so
// `decideCashoutDestination` refused every withdrawal with "Verify your phone number" no matter how
// many times the user completed OTP.
import { verifyOtpDestinationFields } from "../lib/workerMsisdn.js";
import { decideCashoutDestination } from "../lib/wallet.js";

test("verifyOtp records the flags the cashout gate reads", () => {
  const fields = verifyOtpDestinationFields("+256700000000", 1_700_000_000_000);
  assert.equal(fields.phoneVerified, true);
  assert.equal(fields.momoNumberVerified, true);
  assert.equal(fields.phoneNumber, "+256700000000");
  // The cool-off reads this timestamp; if it is never stamped the cool-off is dead code.
  assert.equal(fields.momoNumberUpdatedAt, 1_700_000_000_000);
});

test("the document produced by verifyOtp passes the cashout gate end to end", () => {
  const now = 1_700_000_000_000;
  const fields = verifyOtpDestinationFields("+256700000000", now);
  // `readWorkerMsisdn` + the `verified` expression are exactly what index.ts feeds the policy.
  const doc = { get: (k) => fields[k] };
  const destination = decideCashoutDestination({
    storedMsisdn: readWorkerMsisdn(doc),
    verified: fields.phoneVerified === true || fields.momoNumberVerified === true,
    lastChangedAt: fields.momoNumberUpdatedAt,
    now: now + 48 * 60 * 60 * 1000,
    allowList: [],
  });
  assert.equal(destination.ok, true);
});

test("an unverified account is still refused (the gate is not weakened)", () => {
  const destination = decideCashoutDestination({
    storedMsisdn: "+256700000000",
    verified: false,
    now: 1_700_000_000_000,
  });
  assert.equal(destination.ok, false);
  assert.equal(destination.code, "unverified_destination");
});

// ------------------------------------------------------------------------------------------------
// REM-111: the server must not be MORE permissive about money than the client is.
// ------------------------------------------------------------------------------------------------

test("REM-111: escrow cannot be released while the job is still IN_PROGRESS", () => {
  // The JOB OWNER calls `releaseEscrowToWorker`. With "IN_PROGRESS" in RELEASABLE_STATUSES an owner
  // could pay a worker while the work was still underway -- before any completion was claimed and
  // without the worker asking. The client already refuses this: `isJobTransitionAuthorized` only allows
  // PAYMENT_RELEASED from COMPLETED. The server was the weaker half, which is the wrong way round,
  // because the client is the part an attacker controls.
  const inProgress = job({ status: "IN_PROGRESS" });
  const decision = decideEscrowRelease(inProgress, "worker_1", "+256700000001");

  assert.equal(decision.kind, "REJECT", "escrow was released for work that is not finished");
  assert.equal(decision.code, "failed-precondition");
  assert.match(decision.message, /IN_PROGRESS/, "the refusal must name the status it refused");
});

test("REM-111: a finished job still releases, and the legacy spelling still releases", () => {
  // The fix must not break the ordinary path, nor the older spelling of "the work is done".
  for (const finished of ["COMPLETED", "WORK_COMPLETED"]) {
    const decision = decideEscrowRelease(job({ status: finished }), "worker_1", "+256700000001");
    assert.equal(decision.kind, "RELEASE", `${finished} could no longer release`);
  }
});

test("REM-111: a job that has not started cannot release either", () => {
  // The other half of the same guard: every pre-completion status is refused, not just IN_PROGRESS.
  for (const early of ["REQUESTED", "QUOTED", "ACCEPTED_FUNDED", "POSTED", "QUOTING", "ACCEPTED", "ARRIVED"]) {
    const decision = decideEscrowRelease(job({ status: early }), "worker_1", "+256700000001");
    assert.equal(decision.kind, "REJECT", `escrow released for a ${early} job`);
  }
});

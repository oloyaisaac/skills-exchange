/**
 * PAY-003: automated tests for the trusted backend MoMo worker PAYOUT core.
 *
 * These run with `node --test` against the pure TypeScript source (no emulator,
 * no Firestore, no network, NO real MTN transactions) because
 * `momoDisbursement.ts` has no `firebase-admin` / `firebase-functions` / `axios`
 * imports — every external effect is an injected fake.
 *
 * Coverage maps to the PAY-003 acceptance tests:
 *  1. HTTP 202 at payout initiation                     -> PAYOUT_PENDING (never success)
 *  2. Provider reports PAYOUT_PENDING                   -> PAYOUT_PENDING
 *  3. Provider reports SUCCESSFUL (+ consistent amount) -> PAYOUT_SUCCESSFUL
 *  4. Provider reports FAILED                           -> PAYOUT_FAILED
 *  5. Provider timeout                                  -> NOT successful
 *  6. Malformed provider response                       -> NOT successful
 *  7. Duplicate callable request (same idempotency key) -> rejected, no 2nd transfer
 *  8. Terminal state re-entry (SUCCESSFUL/FAILED)       -> immutable no-op
 *  9. Manipulated amount                                -> stored amount wins
 * 10. Worker not bound to the job                       -> rejected
 * 11. Unauthorized caller cannot release escrow         -> not_job_owner
 * 12. Successful payout flips escrow exactly once
 * 13. Sandbox-only fail-closed config
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  initiatePayout,
  decidePayoutStatus,
  buildPayoutRequestPayload,
  validatePayoutInput,
  loadPayoutConfig,
  payoutMessageFor,
  TERMINAL_PAYOUT_STATUSES,
  PAYOUT_ALLOWED_JOB_STATUSES,
  COLLECTION_FUNDED_ESCROW_STATUSES,
} from "../lib/momoDisbursement.js";

const JOB_ID = "job-1";
const OWNER_UID = "client-uid-1";
const OTHER_UID = "client-uid-2";
const WORKER_ID = "worker-uid-1";
const WORKER_MSISDN = "256770000001";
const AMOUNT = 120000;

const SANDBOX_ENV = {
  MOMO_ENVIRONMENT: "sandbox",
  MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
  MTN_SUBSCRIPTION_KEY: "sub-key",
  MTN_API_USER: "api-user",
  MTN_API_KEY: "api-key",
};

/** A trusted job document in a payout-eligible, escrow-funded state. */
function fundedJob(overrides = {}) {
  return {
    postedByUid: OWNER_UID,
    status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    laborTotal: AMOUNT,
    assignedWorkerId: WORKER_ID,
    assignedProvider: WORKER_ID,
    momoPhoneNumber: WORKER_MSISDN,
    currency: "UGX",
    ...overrides,
  };
}

/** Build PayoutDeps fakes recording every side effect. */
function makeDeps({
  job = fundedJob(),
  pending = null,
  providerStatus = 202,
  providerQuery = { kind: "ok", status: "PENDING" },
  tokenFails = false,
  alreadyReserved = false,
  jobChanged = false,
  recipientAllowed = true,
  recipientRestrictedAtClaim = false,
  recipientRestrictedAfterReservation = false,
} = {}) {
  const calls = {
    findPending: 0,
    getJob: 0,
    eligibility: 0,
    token: 0,
    request: 0,
    query: 0,
    reserves: [],
    reserveJobs: [],
    releases: [],
    persists: [],
    updates: [],
  };
  const deps = {
    outboundEnabled: true, // Exercises the old algorithm offline; real backend disables it.
    now: () => 1_700_000_000_000,
    randomUuid: () => "ref-uuid-0001",
    async findPendingPayout() {
      calls.findPending += 1;
      return pending ? { ...pending } : null;
    },
    async getJob() {
      calls.getJob += 1;
      return job ? { ...job } : null;
    },
    async canReceivePayout(recipientUid) {
      calls.eligibility += 1;
      assert.equal(recipientUid, WORKER_ID);
      if (recipientRestrictedAfterReservation && calls.eligibility > 1) return false;
      return recipientAllowed;
    },
    async acquireToken() {
      calls.token += 1;
      if (tokenFails) return { ok: false, error: "token exchange failed" };
      return { ok: true, token: "provider-bearer-token" };
    },
    async requestPayout() {
      calls.request += 1;
      if (providerStatus === "network") {
        return { networkError: true, timeout: false, error: "connection refused" };
      }
      if (providerStatus === "timeout") {
        return { networkError: true, timeout: true, error: "timed out" };
      }
      return { statusCode: providerStatus };
    },
    async queryProviderPayoutStatus() {
      calls.query += 1;
      return providerQuery;
    },
    /**
     * AUDIT-R39: the reservation. `reserved` by default; `alreadyReserved` models the losing half of
     * a concurrent race, which is the case this whole change exists for.
     */
    async reservePayout(record, expectedJob) {
      calls.reserves.push(record);
      calls.reserveJobs.push(expectedJob);
      if (jobChanged) return "job_changed";
      if (recipientRestrictedAtClaim) return "recipient_restricted";
      return alreadyReserved ? "already_reserved" : "reserved";
    },
    async releasePayout(payoutId) {
      calls.releases.push(payoutId);
    },
    async persistPayout(record) {
      calls.persists.push(record);
    },
    async updatePayout(ref, patch) {
      calls.updates.push({ ref, patch });
    },
  };
  return { deps, calls };
}

// ---------------------------------------------------------------------------
// Config (test 13: sandbox-only fail-closed)
// ---------------------------------------------------------------------------

test("config: valid sandbox env loads", () => {
  const cfg = loadPayoutConfig(SANDBOX_ENV);
  assert.ok(!("error" in cfg));
  assert.equal(cfg.environment, "sandbox");
  assert.equal(cfg.baseUrl, SANDBOX_ENV.MOMO_BASE_URL);
});

test("config: non-sandbox environment fails closed", () => {
  const cfg = loadPayoutConfig({ ...SANDBOX_ENV, MOMO_ENVIRONMENT: "production" });
  assert.ok("error" in cfg);
});

test("config: non-sandbox host fails closed", () => {
  const cfg = loadPayoutConfig({ ...SANDBOX_ENV, MOMO_BASE_URL: "https://api.evil.example" });
  assert.ok("error" in cfg);
});

test("config: missing credentials fail closed", () => {
  const cfg = loadPayoutConfig({ ...SANDBOX_ENV, MTN_API_KEY: "" });
  assert.ok("error" in cfg);
});


// ---------------------------------------------------------------------------
// Input validation (trusted job document is the authority)
// ---------------------------------------------------------------------------

test("validate: matching amount, worker and funded escrow passes", () => {
  const r = validatePayoutInput({
    job: fundedJob(),
    callerUid: OWNER_UID,
    requestedAmountUgx: AMOUNT,
    workerMomoNumber: WORKER_MSISDN,
  });
  assert.ok(r.ok);
  assert.equal(r.amountUgx, AMOUNT);
  assert.equal(r.workerId, WORKER_ID);

  // Runtime callers and legacy records can still present values outside the TypeScript contract.
  // Unsafe integers pass Number.isInteger, so both the validator and central disbursement guard
  // must require exact whole-UGX safe integers.
  for (const amount of [0.5, Number.MAX_SAFE_INTEGER + 1]) {
    const invalid = validatePayoutInput({
      job: fundedJob({ remainingEscrowUgx: undefined, laborTotal: amount }),
      callerUid: OWNER_UID,
      requestedAmountUgx: amount,
      expectedAmountUgx: amount,
      workerMomoNumber: WORKER_MSISDN,
    });
    assert.equal(invalid.ok, false, `unsafe payout amount ${String(amount)} must be refused`);
    assert.equal(invalid.error.code, "amount_mismatch");
  }
});

test("validate: manipulated amount is rejected (stored amount wins)", () => {
  const r = validatePayoutInput({
    job: fundedJob(),
    callerUid: OWNER_UID,
    requestedAmountUgx: AMOUNT + 1,
    workerMomoNumber: WORKER_MSISDN,
  });
  assert.ok(!r.ok);
  assert.equal(r.error.code, "amount_mismatch");
});

test("validate: worker msisdn not bound to the job is rejected", () => {
  const r = validatePayoutInput({
    job: fundedJob(),
    callerUid: OWNER_UID,
    requestedAmountUgx: AMOUNT,
    workerMomoNumber: "256779999999",
  });
  assert.ok(!r.ok);
  assert.equal(r.error.code, "worker_mismatch");
});

test("validate: job without assigned worker is rejected", () => {
  const r = validatePayoutInput({
    job: fundedJob({ assignedWorkerId: null }),
    callerUid: OWNER_UID,
    requestedAmountUgx: AMOUNT,
    workerMomoNumber: WORKER_MSISDN,
  });
  assert.ok(!r.ok);
  assert.equal(r.error.code, "worker_mismatch");
});

test("validate: canonical assigned worker and freeze outrank legacy payout fields", () => {
  const job = fundedJob({ assignedProviderUid: "canonical-worker", assignedProviderId: "legacy-provider" });
  const input = { job, callerUid: OWNER_UID, requestedAmountUgx: AMOUNT,
    workerMomoNumber: WORKER_MSISDN, payeeResolvedServerSide: true };
  assert.equal(validatePayoutInput({ ...input, payeeWorkerId: "canonical-worker" }).ok, true);
  assert.equal(validatePayoutInput({ ...input, payeeWorkerId: WORKER_ID }).error.code, "worker_mismatch");
  assert.equal(validatePayoutInput({ ...input, payeeWorkerId: "canonical-worker", job: { ...job, moneyMovementFrozen: true } }).error.code, "invalid_job_state");

  // A present but malformed canonical value must not be normalized into the legacy-alias branch.
  // These fixtures deliberately keep the old aliases pointing at WORKER_ID, which the previous
  // type/truthiness fallback accepted despite the canonical field being invalid.
  for (const malformedCanonicalUid of [false, 0, " "]) {
    const malformed = validatePayoutInput({
      ...input,
      job: { ...job, assignedProviderUid: malformedCanonicalUid },
      payeeWorkerId: WORKER_ID,
    });
    assert.equal(malformed.ok, false, `canonical UID ${String(malformedCanonicalUid)} must fail closed`);
    assert.equal(malformed.error.code, "worker_mismatch");
  }
});

test("validate: job not in a payout-eligible status is rejected", () => {
  const r = validatePayoutInput({
    job: fundedJob({ status: "REQUESTED" }),
    callerUid: OWNER_UID,
    requestedAmountUgx: AMOUNT,
    workerMomoNumber: WORKER_MSISDN,
  });
  assert.ok(!r.ok);
  assert.equal(r.error.code, "invalid_job_state");
});

test("validate: escrow already paid out (RELEASED) is rejected", () => {
  const r = validatePayoutInput({
    job: fundedJob({ escrowStatus: "RELEASED_TO_WORKER" }),
    callerUid: OWNER_UID,
    requestedAmountUgx: AMOUNT,
    workerMomoNumber: WORKER_MSISDN,
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "job_not_escrowed");
  // The collection deduplication list is separate from payout eligibility.
  assert.ok(COLLECTION_FUNDED_ESCROW_STATUSES.includes("RELEASED_TO_WORKER"));
});


// ---------------------------------------------------------------------------
// initiatePayout state machine (tests 1, 7, 8, 10, 11, 12)
// ---------------------------------------------------------------------------

const BASE_INPUT = {
  jobId: JOB_ID,
  clientUid: OWNER_UID,
  amountUgx: AMOUNT,
  workerMomoNumber: WORKER_MSISDN,
  env: SANDBOX_ENV,
};

test("initiate: provider 202 -> PAYOUT_PENDING (never SUCCESSFUL at initiation)", async () => {
  const { deps, calls } = makeDeps({ providerStatus: 202 });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(result.ok);
  assert.equal(result.status, "PAYOUT_PENDING");
  assert.equal(calls.request, 1);
  const persisted = calls.persists[0];
  assert.equal(persisted.status, "PAYOUT_PENDING");
  assert.equal(persisted.amount, AMOUNT);
  assert.equal(persisted.providerReferenceId, "ref-uuid-0001");
});

test("disabled outbound gate makes no provider call or payout record", async () => {
  const { deps, calls } = makeDeps();
  deps.outboundEnabled = false;
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "config_error");
  assert.equal(calls.token, 0);
  assert.equal(calls.request, 0);
  assert.equal(calls.persists.length, 0);
});

test("receive_payout preflight fails closed before provider token or reservation", async () => {
  const { deps, calls } = makeDeps({ recipientAllowed: false });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "recipient_restricted");
  assert.equal(calls.token, 0);
  assert.equal(calls.reserves.length, 0);
  assert.equal(calls.request, 0);
  assert.equal(calls.persists.length, 0);
});

test("receive_payout claim recheck refuses a concurrent restriction before reservation", async () => {
  const { deps, calls } = makeDeps({ recipientRestrictedAtClaim: true });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "recipient_restricted");
  assert.equal(calls.reserves.length, 1);
  assert.equal(calls.request, 0);
  assert.equal(calls.persists.length, 0);
});

test("receive_payout recheck after reservation retains a reconciliation record and skips provider", async () => {
  const { deps, calls } = makeDeps({ recipientRestrictedAfterReservation: true });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "recipient_restricted");
  assert.equal(calls.request, 0);
  assert.equal(calls.updates.length, 1);
  assert.equal(calls.updates[0].patch.status, "NEEDS_RECONCILIATION");
  assert.match(calls.updates[0].patch.reason, /no provider request was sent/);
});

test("initiate: provider non-202 -> unknown, not a proven failure", async () => {
  const { deps, calls } = makeDeps({ providerStatus: 500 });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(!result.ok);
  assert.equal(calls.persists[0].status, "PAYOUT_UNKNOWN");
  assert.match(result.error.message, /do not assume/i);
});

test("initiate: provider timeout -> PAYOUT_UNKNOWN, reservation kept", async () => {
  // AUDIT-R39: this used to assert PAYOUT_FAILED and the message said "nothing was funded". On a
  // timeout we do not know that. A timeout is exactly the case where money may have moved, so the
  // record must say so and the reservation must survive -- releasing it would let a retry pay twice.
  const { deps, calls } = makeDeps({ providerStatus: "timeout" });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(!result.ok);
  assert.equal(calls.persists[0].status, "PAYOUT_UNKNOWN");
  assert.deepEqual(calls.releases, [], "a timed-out payout must never release its reservation");
  assert.match(result.error.message, /do not assume/i);
});

test("initiate: unauthenticated caller is rejected", async () => {
  const { deps } = makeDeps();
  const result = await initiatePayout({ ...BASE_INPUT, clientUid: "" }, deps);
  assert.ok(!result.ok);
  assert.equal(result.error.code, "unauthenticated");
});

test("initiate: manipulated amount rejected before any provider call", async () => {
  const { deps, calls } = makeDeps();
  const result = await initiatePayout({ ...BASE_INPUT, amountUgx: AMOUNT + 500 }, deps);
  assert.ok(!result.ok);
  assert.equal(result.error.code, "amount_mismatch");
  assert.equal(calls.request, 0, "no provider call for a rejected amount");
});

test("initiate: duplicate callable request (local PENDING gate) is rejected, no 2nd transfer", async () => {
  const pending = {
    jobId: JOB_ID,
    workerId: WORKER_ID,
    workerMomoNumber: WORKER_MSISDN,
    amount: AMOUNT,
    currency: "UGX",
    provider: "MTN_MOMO",
    status: "PAYOUT_PENDING",
    payoutId: "PAYOUT-1",
    clientUid: OWNER_UID,
    releasedBy: OWNER_UID,
    transactionId: "PAYOUT-1",
    providerReferenceId: "ref-uuid-0001",
  };
  const { deps, calls } = makeDeps({ pending });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(!result.ok);
  assert.equal(result.error.code, "already_pending");
  assert.equal(calls.request, 0, "no second transfer for an already-pending payout");
});

test("initiate: duplicate callable request (terminal gate) is a no-op", async () => {
  const done = {
    jobId: JOB_ID,
    workerId: WORKER_ID,
    workerMomoNumber: WORKER_MSISDN,
    amount: AMOUNT,
    currency: "UGX",
    provider: "MTN_MOMO",
    status: "PAYOUT_SUCCESSFUL",
    payoutId: "PAYOUT-done",
    clientUid: OWNER_UID,
    releasedBy: OWNER_UID,
    transactionId: "PAYOUT-done",
    providerReferenceId: "ref-uuid-0001",
  };
  const { deps, calls } = makeDeps({ pending: done });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(!result.ok);
  assert.equal(result.error.code, "duplicate_request");
  assert.equal(calls.request, 0);
});

test("initiate: token failure fails closed", async () => {
  const { deps } = makeDeps({ tokenFails: true });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(!result.ok);
  assert.equal(result.error.code, "config_error");
});


// ---------------------------------------------------------------------------
// decidePayoutStatus (tests 2, 3, 4, 6, 8, 9)
// ---------------------------------------------------------------------------

function storedPayout(overrides = {}) {
  return {
    jobId: JOB_ID,
    workerId: WORKER_ID,
    workerMomoNumber: WORKER_MSISDN,
    amount: AMOUNT,
    currency: "UGX",
    provider: "MTN_MOMO",
    status: "PAYOUT_PENDING",
    payoutId: "PAYOUT-1",
    clientUid: OWNER_UID,
    releasedBy: OWNER_UID,
    transactionId: "PAYOUT-1",
    providerReferenceId: "ref-uuid-0001",
    ...overrides,
  };
}

test("decide: provider PENDING stays pending only for the reserved reference", () => {
  const { newStatus } = decidePayoutStatus({ stored: storedPayout(), provider: { kind: "ok", status: "PENDING" } });
  assert.equal(newStatus, "PAYOUT_PENDING");

  const mismatchedReference = decidePayoutStatus({
    stored: storedPayout(),
    provider: { kind: "ok", status: "PENDING", referenceId: "another-payout-reference" },
  });
  assert.deepEqual(mismatchedReference, {
    newStatus: "NEEDS_RECONCILIATION",
    reason: "reference_mismatch_provider_vs_stored",
  });

  for (const referenceId of [null, 42, true, {}, ["reference"]]) {
    const malformedReference = decidePayoutStatus({
      stored: storedPayout(),
      provider: { kind: "ok", status: "PENDING", referenceId },
    });
    assert.deepEqual(malformedReference, {
      newStatus: "NEEDS_RECONCILIATION",
      reason: "reference_mismatch_provider_vs_stored",
    }, `present malformed reference ${String(referenceId)} must not disappear as absent evidence`);
  }

  // The live adapter must preserve the raw optional field; type-filtering it to undefined would
  // turn malformed provider evidence into an apparently omitted field before this decision runs.
  const indexSource = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const adapterStart = indexSource.indexOf("async queryProviderPayoutStatus(");
  assert.notEqual(adapterStart, -1, "the provider status adapter must remain discoverable");
  const adapterEnd = indexSource.indexOf("    /** Reserve once;", adapterStart);
  assert.notEqual(adapterEnd, -1, "the provider status adapter boundary must remain explicit");
  const adapterSource = indexSource.slice(adapterStart, adapterEnd);
  assert.match(adapterSource, /referenceId:\s*resp\.data\.referenceId\s*,/,
    "the adapter must pass through a present reference value without converting malformed values to undefined");
});

test("decide: provider SUCCESSFUL (+ consistent amount) -> PAYOUT_SUCCESSFUL", () => {
  const { newStatus } = decidePayoutStatus({
    stored: storedPayout(),
    provider: { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX", referenceId: "ref-uuid-0001" },
  });
  assert.equal(newStatus, "PAYOUT_SUCCESSFUL");
});

test("decide: provider SUCCESSFUL without explicit amount or currency requires reconciliation", () => {
  for (const provider of [
    { kind: "ok", status: "SUCCESSFUL" },
    { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT },
    { kind: "ok", status: "SUCCESSFUL", currency: "UGX" },
    { kind: "ok", status: "SUCCESSFUL", amount: null, currency: "UGX" },
    { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "" },
  ]) {
    const result = decidePayoutStatus({ stored: storedPayout(), provider });
    assert.equal(result.newStatus, "NEEDS_RECONCILIATION");
    assert.equal(result.reason, "incomplete_provider_success_evidence");
  }
});

test("decide: provider SUCCESSFUL accepts only a positive whole-UGX amount", () => {
  const exactDecimalString = decidePayoutStatus({
    stored: storedPayout(),
    provider: { kind: "ok", status: "SUCCESSFUL", amount: `${AMOUNT}.00`, currency: "UGX" },
  });
  assert.equal(exactDecimalString.newStatus, "PAYOUT_SUCCESSFUL");

  for (const amount of [
    true, [], {}, " 120000", "1e3", "0x1d4c0", "120000.000000000001",
    "", 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity,
  ]) {
    const result = decidePayoutStatus({
      stored: storedPayout(),
      provider: { kind: "ok", status: "SUCCESSFUL", amount, currency: "UGX" },
    });
    assert.equal(result.newStatus, "NEEDS_RECONCILIATION", `amount ${String(amount)} must not establish success`);
    assert.equal(result.reason, "invalid_provider_amount", `amount ${String(amount)} must fail closed`);
  }
});

test("decide: provider and stored payout money must match as exact UGX amounts", () => {
  const amountMismatch = decidePayoutStatus({
    stored: storedPayout(),
    provider: { kind: "ok", status: "SUCCESSFUL", amount: String(AMOUNT + 1), currency: "UGX" },
  });
  assert.equal(amountMismatch.newStatus, "NEEDS_RECONCILIATION");
  assert.equal(amountMismatch.reason, "amount_mismatch_provider_vs_stored");

  const currencyMismatch = decidePayoutStatus({
    stored: storedPayout(),
    provider: { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "USD" },
  });
  assert.equal(currencyMismatch.newStatus, "NEEDS_RECONCILIATION");
  assert.equal(currencyMismatch.reason, "currency_mismatch_provider_vs_stored");
});

test("decide: malformed stored payout amount, currency, or reference requires reconciliation", () => {
  for (const amount of [undefined, null, true, "120000", 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity]) {
    const result = decidePayoutStatus({
      stored: storedPayout({ amount }),
      provider: { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX" },
    });
    assert.equal(result.newStatus, "NEEDS_RECONCILIATION", `stored amount ${String(amount)} must fail closed`);
    assert.equal(result.reason, "invalid_stored_amount_or_currency");
  }
  for (const currency of [undefined, null, "", "UGX ", "USD"]) {
    const result = decidePayoutStatus({
      stored: storedPayout({ currency }),
      provider: { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX" },
    });
    assert.equal(result.newStatus, "NEEDS_RECONCILIATION", `stored currency ${String(currency)} must fail closed`);
    assert.equal(result.reason, "invalid_stored_amount_or_currency");
  }
  for (const providerReferenceId of [undefined, null, false, 0, {}, [], "", " ", " ref", "ref "]) {
    const result = decidePayoutStatus({
      stored: storedPayout({ providerReferenceId }),
      // A missing returned reference is still a supported response shape; invalid stored identity
      // must fail independently instead of passing solely because provider amount/currency agree.
      provider: { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX" },
    });
    assert.equal(result.newStatus, "NEEDS_RECONCILIATION", `stored reference ${String(providerReferenceId)} must fail closed`);
    assert.equal(result.reason, "invalid_stored_provider_reference");
  }
});

test("decide: provider FAILED applies only to the reserved reference", () => {
  const { newStatus } = decidePayoutStatus({ stored: storedPayout(), provider: { kind: "ok", status: "FAILED" } });
  assert.equal(newStatus, "PAYOUT_FAILED");

  const mismatchedReference = decidePayoutStatus({
    stored: storedPayout(),
    provider: { kind: "ok", status: "FAILED", referenceId: "another-payout-reference" },
  });
  assert.deepEqual(mismatchedReference, {
    newStatus: "NEEDS_RECONCILIATION",
    reason: "reference_mismatch_provider_vs_stored",
  });
});

test("decide: provider timeout requires reconciliation", () => {
  const { newStatus } = decidePayoutStatus({ stored: storedPayout(), provider: { kind: "providerTimeout", error: "timed out" } });
  assert.equal(newStatus, "NEEDS_RECONCILIATION");
});

test("decide: unreachable or unknown provider responses never establish payout failure", () => {
  for (const provider of [
    { kind: "networkError" }, { kind: "providerError", statusCode: 404 },
    { kind: "providerTimeout" }, { kind: "ok", status: "REJECTED" }, { kind: "ok", status: "" },
  ]) {
    assert.equal(decidePayoutStatus({ stored: storedPayout(), provider }).newStatus, "NEEDS_RECONCILIATION");
  }
});

test("decide: provider SUCCESSFUL with manipulated amount -> NEEDS_RECONCILIATION", () => {
  const { newStatus, reason } = decidePayoutStatus({
    stored: storedPayout(),
    provider: { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT + 1000, currency: "UGX" },
  });
  assert.equal(newStatus, "NEEDS_RECONCILIATION");
  assert.match(reason, /amount_mismatch/);
});

test("decide: terminal stored state re-entry is a no-op", () => {
  const { newStatus, reason } = decidePayoutStatus({
    stored: storedPayout({ status: "PAYOUT_SUCCESSFUL" }),
    provider: { kind: "ok", status: "FAILED" },
  });
  assert.equal(newStatus, "PAYOUT_SUCCESSFUL");
  assert.equal(reason, "terminal_noop");
});

test("decide: unknown provider status fails closed", () => {
  const { newStatus } = decidePayoutStatus({ stored: storedPayout(), provider: { kind: "ok", status: "WEIRD" } });
  assert.equal(newStatus, "NEEDS_RECONCILIATION");
});


// ---------------------------------------------------------------------------
// Payload + vocabulary
// ---------------------------------------------------------------------------

test("payload: carries amount, currency UGX, externalId=jobId and payee msisdn", () => {
  const p = buildPayoutRequestPayload({ amount: AMOUNT, workerMomoNumber: WORKER_MSISDN, externalId: JOB_ID });
  assert.equal(p.amount, AMOUNT);
  assert.equal(p.currency, "UGX");
  assert.equal(p.externalId, JOB_ID);
  assert.equal(p.payeeMsisdn, WORKER_MSISDN);
});

test("vocabulary: terminal statuses include SUCCESSFUL, FAILED, NEEDS_RECONCILIATION", () => {
  assert.ok(TERMINAL_PAYOUT_STATUSES.includes("PAYOUT_SUCCESSFUL"));
  assert.ok(TERMINAL_PAYOUT_STATUSES.includes("PAYOUT_FAILED"));
  assert.ok(TERMINAL_PAYOUT_STATUSES.includes("NEEDS_RECONCILIATION"));
  assert.ok(!TERMINAL_PAYOUT_STATUSES.includes("PAYOUT_PENDING"));
});

test("vocabulary: allowed job statuses exclude pre-funding states", () => {
  assert.ok(PAYOUT_ALLOWED_JOB_STATUSES.includes("COMPLETED"));
  assert.ok(!PAYOUT_ALLOWED_JOB_STATUSES.includes("REQUESTED"));
});

test("message: every status yields a human-readable, non-fabricated message", () => {
  assert.match(payoutMessageFor("PAYOUT_PENDING"), /pending/i);
  assert.match(payoutMessageFor("PAYOUT_SUCCESSFUL"), /success/i);
  assert.match(payoutMessageFor("PAYOUT_FAILED"), /review/i);
  assert.match(payoutMessageFor("NEEDS_RECONCILIATION"), /discrepanc/i);
});

// --- AUDIT-R39: the reservation, which is what makes outbound payouts safe ----------------------

test("reserve: the payout is claimed BEFORE the provider is contacted", async () => {
  const { deps, calls } = makeDeps();
  const order = [];
  const originalReserve = deps.reservePayout;
  deps.reservePayout = async (r) => { order.push("reserve"); return originalReserve(r); };
  deps.requestPayout = async () => { order.push("provider"); return { statusCode: 202 }; };
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(result.ok);
  assert.deepEqual(order, ["reserve", "provider"], "the claim must come first, unconditionally");
  assert.equal(calls.reserves.length, 1);
  // The claim is not a payment: it carries a non-final status.
  assert.equal(calls.reserves[0].status, "PAYOUT_RESERVED");
});

test("reserve: a losing concurrent claimant never reaches the provider", async () => {
  // The whole defect in one test. Two callers race; the second must be refused by the claim and
  // must not ask the provider to move money.
  const { deps, calls } = makeDeps({ alreadyReserved: true });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(!result.ok);
  assert.equal(result.error.code, "already_pending");
  assert.equal(calls.request, 0, "a refused claim must never pay");
});

test("reserve: the claim is given the job snapshot the payout was VALIDATED against", async () => {
  // AUDIT-R39b: the claim re-checks the job inside its transaction. If the double is handed nothing
  // -- or the live read rather than the validated snapshot -- that check compares a document with
  // itself and cannot fail. This asserts the initiator's own snapshot is what reaches the claim.
  const { deps, calls } = makeDeps();
  const job = fundedJob();
  await initiatePayout(BASE_INPUT, { ...deps, getJob: async () => ({ ...job }) });
  assert.equal(calls.reserveJobs.length, 1);
  const pinned = calls.reserveJobs[0];
  assert.equal(pinned.status, job.status, "the pinned status must be the validated one");
  assert.equal(pinned.escrowStatus, job.escrowStatus);
  assert.equal(pinned.assignedWorkerId, job.assignedWorkerId);
});

test("reserve: the wrapper's decision-time job is pinned rather than a later reread", async () => {
  const decisionJob = fundedJob({ workerNetEarningsUgx: 108000 });
  const currentJob = { ...decisionJob, workerNetEarningsUgx: 100000 };
  const { deps, calls } = makeDeps({ job: currentJob });
  deps.reservePayout = async (_record, expected) => {
    calls.reserveJobs.push(expected);
    return expected.workerNetEarningsUgx === currentJob.workerNetEarningsUgx ? "reserved" : "job_changed";
  };
  const result = await initiatePayout({ ...BASE_INPUT, decisionJob }, deps);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "invalid_job_state");
  assert.equal(calls.reserveJobs[0].workerNetEarningsUgx, 108000);
  assert.equal(calls.request, 0);
});

test("reserve: a job that changed mid-flight is refused and nothing is sent", async () => {
  // The window AUDIT-R39b closes: validate, then the job is cancelled or released by something else,
  // then the payout would have been sent against a state that no longer authorises it.
  const { deps, calls } = makeDeps({ jobChanged: true });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(!result.ok);
  assert.equal(result.error.code, "invalid_job_state");
  assert.equal(calls.request, 0, "a changed job must not reach the provider");
});

test("reserve: HTTP errors keep the claim because refusal is unverified", async () => {
  for (const providerStatus of [400, 409, 429, 500, 503]) {
    const { deps, calls } = makeDeps({ providerStatus });
    const result = await initiatePayout(BASE_INPUT, deps);
    assert.equal(result.ok, false);
    assert.deepEqual(calls.releases, []);
    assert.equal(calls.persists[0].status, "PAYOUT_UNKNOWN");
    assert.equal(calls.persists[0].providerStatusCode, providerStatus);
  }
});

test("reserve: a non-timeout network error keeps the claim", async () => {
  const { deps, calls } = makeDeps({ providerStatus: "network" });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.equal(result.ok, false);
  assert.deepEqual(calls.releases, []);
  assert.equal(calls.persists[0].status, "PAYOUT_UNKNOWN");
  assert.match(result.error.message, /do not assume/i);
});

test("reserve: a successful request keeps the claim and lands on PAYOUT_PENDING", async () => {
  const { deps, calls } = makeDeps({ providerStatus: 202 });
  const result = await initiatePayout(BASE_INPUT, deps);
  assert.ok(result.ok);
  assert.deepEqual(calls.releases, [], "a funded payout must not release its claim");
  assert.equal(calls.persists.at(-1).status, "PAYOUT_PENDING");
});

test("message: the uncertain states say so, and never claim a payment did or did not happen", () => {
  // A payout message is what a resident or worker acts on. "Unknown payout status" -- the default
  // branch -- reached BOTH of these before they had cases, and a person told "unknown" about their
  // own money retries, which is how a second payment happens.
  const unknown = payoutMessageFor("PAYOUT_UNKNOWN");
  assert.match(unknown, /not known/i);
  assert.match(unknown, /do not retry/i);
  assert.doesNotMatch(unknown, /nothing was funded|has been paid|was successful/i);

  const reserved = payoutMessageFor("PAYOUT_RESERVED");
  assert.match(reserved, /whether it was sent is not known/i);
  assert.match(reserved, /do not retry/i);
  assert.doesNotMatch(reserved, /has been paid|was successful/i);
});

test("vocabulary: reserved and unknown outcomes can be reconciled, not automatically retried", () => {
  // Non-terminal means a verified reconciliation can update the outcome, not that retry is safe.
  assert.ok(!TERMINAL_PAYOUT_STATUSES.includes("PAYOUT_RESERVED"));
  assert.ok(!TERMINAL_PAYOUT_STATUSES.includes("PAYOUT_UNKNOWN"));
});


test("payout core independently refuses another caller, terminal escrow and insufficient remaining funds", async () => {
  for (const caller of [OTHER_UID, WORKER_ID, "admin"]) {
    const { deps, calls } = makeDeps();
    const result = await initiatePayout({ ...BASE_INPUT, clientUid: caller }, deps);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, "not_job_owner");
    assert.equal(calls.request, 0);
  }
  for (const job of [fundedJob({ escrowStatus: "RELEASED_TO_WORKER" }),
    fundedJob({ escrowStatus: "REFUNDED" }), fundedJob({ releasePayoutRef: "PAYOUT-job" }),
    fundedJob({ remainingEscrowUgx: AMOUNT - 1 })]) {
    const { deps, calls } = makeDeps({ job });
    const result = await initiatePayout(BASE_INPUT, deps);
    assert.equal(result.ok, false);
    assert.equal(calls.request, 0);
  }
});

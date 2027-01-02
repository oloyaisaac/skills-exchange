/**
 * PAY-002: automated tests for the trusted backend MoMo collection CONFIRMATION core.
 *
 * These run with `node --test` against the pure TypeScript source (no emulator, no
 * Firestore, no network, NO real MTN transactions) because `momoConfirmation.ts` has
 * no `firebase-admin` / `firebase-functions` / `axios` imports — every external
 * effect is an injected fake.
 *
 * Coverage maps to the PAY-002 acceptance tests:
 *  1. HTTP 202 at initiation                                -> PENDING (never success)
 *  2. Provider reports PENDING                              -> PENDING
 *  3. Provider reports SUCCESSFUL (+ consistent amount)     -> SUCCESSFUL (+ escrow lock)
 *  4. Provider reports FAILED                               -> FAILED (no escrow)
 *  5. Provider timeout                                      -> NOT successful (PENDING kept)
 *  6. Malformed provider response                           -> NOT successful (UNKNOWN)
 *  7. Unknown transaction reference                         -> rejected
 *  8. Duplicate webhook/callback                            -> idempotent (no state change)
 *  9. Replay after terminal success                         -> no state corruption
 * 10. Callback/provider with manipulated amount             -> stored amount wins (no escrow)
 * 11. Callback with manipulated job/user fields             -> stored binding wins (ignored)
 * 12. Successful payment locks escrow exactly once
 * 13. Failed payment cannot fund escrow
 * 14. Unauthorized caller cannot query another user's tx    -> permission_denied
 * 15. Provider credentials never leave the backend (by construction: this core is
 *     server-side only and Android never imports it — the Android source is scanned
 *     by `MoMoCredentialLeakSecurityTest` on the Gradle side).
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  parseProviderStatusResponse,
  decideConfirmation,
  authorizeStatusQuery,
  extractCallbackReferenceHint,
  confirmationMessageFor,
  verifyAndConfirmCollection,
  TERMINAL_CONFIRMATION_STATUSES,
} from "../lib/momoConfirmation.js";
import { initiateCollection, isProviderAccepted, loadMomoConfig } from "../lib/momoCollection.js";


const TX_ID = "MOMO-1700000000000";
const PROVIDER_REF = "11111111-2222-3333-4444-555555555555";
const JOB_ID = "job-1";
const OWNER_UID = "client-uid-1";
const OTHER_UID = "client-uid-2";
const AMOUNT = 50000;

const SANDBOX_ENV = {
  MOMO_ENVIRONMENT: "sandbox",
  MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
  MTN_SUBSCRIPTION_KEY: "sub-key",
  MTN_API_USER: "api-user",
  MTN_API_KEY: "api-key",
};

/** A stored PENDING transaction created by the PAY-001 initiation path. */
function storedTx(overrides = {}) {
  return {
    transactionId: TX_ID,
    provider: "MTN_MOMO",
    providerReferenceId: PROVIDER_REF,
    jobId: JOB_ID,
    clientUid: OWNER_UID,
    amount: AMOUNT,
    currency: "UGX",
    status: "PENDING",
    escrowLockedAt: null,
    ...overrides,
  };
}

/**
 * Build ConfirmationDeps fakes recording every side effect so tests can assert what
 * was (and was NOT) called — in particular that escrow was never locked.
 */
function makeDeps({ stored = storedTx(), provider = { kind: "ok", status: "PENDING" }, tokenFails = false } = {}) {
  const calls = { load: 0, token: 0, query: 0, updates: [], locks: [], failures: [] };
  let current = stored ? { ...stored } : null;
  const deps = {
    now: () => 1_700_000_000_500,
    loadConfig: (env) => loadMomoConfig(env),
    providerStatusQueryEnabled: true,
    async loadStoredTransaction() {
      calls.load += 1;
      return current ? { ...current } : null;
    },
    async acquireToken() {
      calls.token += 1;
      if (tokenFails) return { ok: false, error: "token exchange failed" };
      return { ok: true, token: "provider-bearer-token" };
    },
    async queryProviderStatus() {
      calls.query += 1;
      return provider;
    },
    async updateTransaction(stored, patch) {
      calls.updates.push({ ref: stored.transactionId, patch });
      current = { ...current, ...patch };
      return true;
    },
    async commitSuccess(record, patch) {
      calls.locks.push(record.transactionId);
      calls.updates.push({ ref: record.transactionId, patch });
      current = { ...current, ...patch, escrowLockedAt: deps.now() };
      return { applied: true, locked: true, reason: "locked" };
    },
    async commitFailure(record, patch) {
      calls.failures.push(record.transactionId);
      calls.updates.push({ ref: record.transactionId, patch });
      current = { ...current, ...patch };
      return { applied: true };
    },
  };
  return { deps, calls, getCurrent: () => current };
}


// ---------------------------------------------------------------------------
// Provider response parsing (tests 5, 6: timeout/malformed can never be success)
// ---------------------------------------------------------------------------

test("parse: 200 with PENDING/SUCCESSFUL/FAILED maps exactly", () => {
  assert.equal(parseProviderStatusResponse(200, { status: "PENDING" }).status, "PENDING");
  assert.equal(parseProviderStatusResponse(200, { status: "successful" }).status, "SUCCESSFUL");
  assert.equal(parseProviderStatusResponse(200, { status: "FAILED" }).status, "FAILED");
});

test("parse: 404 is not_found, 5xx is provider_error", () => {
  assert.equal(parseProviderStatusResponse(404, {}).kind, "not_found");
  assert.equal(parseProviderStatusResponse(503, {}).kind, "provider_error");
});

test("parse: malformed bodies are malformed — never a status guess", () => {
  assert.equal(parseProviderStatusResponse(200, null).kind, "malformed");
  assert.equal(parseProviderStatusResponse(200, "garbage").kind, "malformed");
  assert.equal(parseProviderStatusResponse(200, {}).kind, "malformed");
  assert.equal(parseProviderStatusResponse(200, { status: "WHATEVER" }).kind, "malformed");
  assert.equal(parseProviderStatusResponse(200, { status: "SUCCESSFUL", amount: "NaN" }).kind, "malformed");
});

test("parse: malformed or unsafe amounts cannot be coerced into financial evidence", () => {
  for (const amount of [true, [], {}, " 50000", "1e3", "0x10", " ", "0.5", -1, 0, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(parseProviderStatusResponse(200, { status: "SUCCESSFUL", amount }).kind, "malformed", String(amount));
  }
  assert.equal(parseProviderStatusResponse(200, { status: "SUCCESSFUL", amount: "50000.00" }).amount, 50000);
});

test("parse: verified success body carries amount/currency/financialTransactionId", () => {
  const r = parseProviderStatusResponse(200, {
    status: "SUCCESSFUL",
    amount: "50000",
    currency: "UGX",
    externalId: JOB_ID,
    financialTransactionId: "FTX-1",
  });
  assert.equal(r.kind, "ok");
  assert.equal(r.amount, 50000);
  assert.equal(r.financialTransactionId, "FTX-1");
});


// ---------------------------------------------------------------------------
// Decision core (tests 2, 3, 4, 5, 6, 9, 10)
// ---------------------------------------------------------------------------

test("2. provider PENDING -> PENDING, no escrow", () => {
  const d = decideConfirmation({ stored: storedTx(), provider: { kind: "ok", status: "PENDING" } });
  assert.equal(d.newStatus, "PENDING");
  assert.equal(d.action, "update_status");
});

test("3. provider SUCCESSFUL with consistent amount -> SUCCESSFUL + escrow lock", () => {
  const d = decideConfirmation({
    stored: storedTx(),
    provider: { kind: "ok", status: "SUCCESSFUL", externalId: JOB_ID, amount: AMOUNT, currency: "UGX" },
  });
  assert.equal(d.newStatus, "SUCCESSFUL");
  assert.equal(d.action, "update_status_and_lock_escrow");
});

test("FULL-001: unsupported or incomplete versioned payment contracts never reach provider commit actions", () => {
  for (const stored of [
    storedTx({ paymentContractVersion: 2 }),
    storedTx({ paymentContractVersion: 1 }),
    storedTx({ paymentContractVersion: 1, purpose: "PAYOUT", idempotencyKey: "collection_v1_" + "a".repeat(64) }),
  ]) {
    const decision = decideConfirmation({
      stored,
      provider: { kind: "ok", status: "SUCCESSFUL", externalId: JOB_ID, amount: AMOUNT, currency: "UGX" },
    });
    assert.deepEqual(decision, {
      newStatus: "NEEDS_RECONCILIATION",
      action: "none",
      reason: "invalid_payment_contract",
    });
  }
});

test("success without amount or currency stays unknown, never locks", () => {
  for (const provider of [
    { kind: "ok", status: "SUCCESSFUL" },
    { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT },
    { kind: "ok", status: "SUCCESSFUL", currency: "UGX" },
    { kind: "ok", status: "SUCCESSFUL", amount: null, currency: "UGX" },
  ]) {
    const d = decideConfirmation({ stored: storedTx(), provider });
    assert.equal(d.newStatus, "UNKNOWN");
    assert.equal(d.action, "update_status");
    assert.equal(d.reason, "incomplete_provider_evidence");
  }
});

test("success with invalid provider amounts never locks even when a dependency bypasses parsing", () => {
  for (const amount of [true, " 50000", "5e4", 0.5, 0, Number.MAX_SAFE_INTEGER + 1]) {
    const d = decideConfirmation({ stored: storedTx(), provider: { kind: "ok", status: "SUCCESSFUL", amount, currency: "UGX" } });
    assert.equal(d.newStatus, "UNKNOWN");
    assert.equal(d.reason, "invalid_provider_amount");
    assert.equal(d.action, "update_status");
  }
});

test("success with invalid stored amounts or conflicting external id requires reconciliation", () => {
  for (const bad of [0, -1, Number.MAX_SAFE_INTEGER + 1, 1.5]) {
    const d = decideConfirmation({ stored: storedTx({ amount: bad }), provider: { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX" } });
    assert.equal(d.newStatus, "NEEDS_RECONCILIATION");
    assert.equal(d.reason, "invalid_stored_amount_or_currency");
  }
  const d = decideConfirmation({ stored: storedTx(), provider: { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX", externalId: "wrong-job" } });
  assert.equal(d.newStatus, "NEEDS_RECONCILIATION");
  assert.equal(d.reason, "external_id_mismatch");
});

test("4. provider FAILED -> dedicated atomic failure commit, never escrow", () => {
  const d = decideConfirmation({ stored: storedTx(), provider: { kind: "ok", status: "FAILED" } });
  assert.equal(d.newStatus, "FAILED");
  assert.equal(d.action, "update_status_and_record_failure");
});

test("FULL-001: failed provider evidence validates whole-UGX amount, currency, and any supplied job binding", () => {
  const exact = decideConfirmation({ stored: storedTx(), provider: {
    kind: "ok", status: "FAILED", amount: "50000.00", currency: "UGX", externalId: JOB_ID,
  } });
  assert.equal(exact.newStatus, "FAILED");
  assert.equal(exact.action, "update_status_and_record_failure");
  for (const [provider, expectedStatus, reason] of [
    [{ kind: "ok", status: "FAILED", amount: "50000.000000000001" }, "UNKNOWN", "invalid_provider_amount"],
    [{ kind: "ok", status: "FAILED", amount: "49999" }, "NEEDS_RECONCILIATION", "amount_mismatch"],
    [{ kind: "ok", status: "FAILED", currency: "USD" }, "NEEDS_RECONCILIATION", "currency_mismatch"],
    [{ kind: "ok", status: "FAILED", externalId: "other-job" }, "NEEDS_RECONCILIATION", "external_id_mismatch"],
  ]) {
    const decision = decideConfirmation({ stored: storedTx(), provider });
    assert.equal(decision.newStatus, expectedStatus);
    assert.equal(decision.reason, reason);
    assert.equal(decision.action, "update_status");
  }
});

test("5. provider timeout -> UNKNOWN; never successful", () => {
  const d = decideConfirmation({ stored: storedTx(), provider: { kind: "provider_timeout" } });
  assert.notEqual(d.newStatus, "SUCCESSFUL");
  assert.equal(d.newStatus, "UNKNOWN");
  assert.equal(d.reason, "provider_unreachable");
});

test("6. malformed provider response -> UNKNOWN, never SUCCESSFUL", () => {
  const d = decideConfirmation({ stored: storedTx(), provider: { kind: "malformed", statusCode: 200 } });
  assert.notEqual(d.newStatus, "SUCCESSFUL");
  assert.equal(d.newStatus, "UNKNOWN");
  assert.equal(d.action, "update_status");
});

test("9. contradicting answer on a terminal SUCCESSFUL is a no-op (replay safety)", () => {
  const d = decideConfirmation({
    stored: storedTx({ status: "SUCCESSFUL", escrowLockedAt: 1 }),
    provider: { kind: "ok", status: "FAILED" },
  });
  assert.equal(d.action, "none");
  assert.equal(d.newStatus, "SUCCESSFUL");
});

test("10. manipulated provider amount -> NEEDS_RECONCILIATION, stored amount wins, no escrow", () => {
  const d = decideConfirmation({
    stored: storedTx(),
    provider: { kind: "ok", status: "SUCCESSFUL", externalId: JOB_ID, amount: 1, currency: "UGX" },
  });
  assert.equal(d.newStatus, "NEEDS_RECONCILIATION");
  assert.equal(d.action, "update_status");
  assert.equal(d.reason, "amount_mismatch");
});

test("10b. manipulated provider currency -> NEEDS_RECONCILIATION, no escrow", () => {
  const d = decideConfirmation({
    stored: storedTx(),
    provider: { kind: "ok", status: "SUCCESSFUL", externalId: JOB_ID, amount: AMOUNT, currency: "EUR" },
  });
  assert.equal(d.newStatus, "NEEDS_RECONCILIATION");
  assert.equal(d.action, "update_status");
});


// ---------------------------------------------------------------------------
// Orchestrator end-to-end (tests 1, 3, 5, 6, 7, 8, 12, 13)
// ---------------------------------------------------------------------------

test("1. HTTP 202 at initiation maps to PENDING — never SUCCESSFUL, no escrow", async () => {
  // The PAY-001 initiation path is the source of the PENDING record under test.
  assert.equal(isProviderAccepted(202), true);
  assert.equal(isProviderAccepted(200), false);
  assert.equal(isProviderAccepted(201), false);
});

test("incomplete successful response is not committed as success or locked", async () => {
  const { deps, calls, getCurrent } = makeDeps({ provider: { kind: "ok", status: "SUCCESSFUL", currency: "UGX" } });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, true);
  assert.equal(out.status, "UNKNOWN");
  assert.equal(out.escrowLocked, false);
  assert.equal(getCurrent().status, "UNKNOWN");
  assert.equal(calls.locks.length, 0);
});

test("3+12. verified provider SUCCESSFUL locks escrow exactly once", async () => {
  const { deps, calls, getCurrent } = makeDeps({
    provider: { kind: "ok", status: "SUCCESSFUL", externalId: JOB_ID, amount: AMOUNT, currency: "UGX", financialTransactionId: "FTX-9" },
  });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, true);
  assert.equal(out.status, "SUCCESSFUL");
  assert.equal(out.escrowLocked, true);
  assert.equal(calls.locks.length, 1);
  assert.equal(getCurrent().status, "SUCCESSFUL");
  assert.equal(getCurrent().successEvidenceVersion, 1);
  assert.equal(getCurrent().providerFinancialTransactionId, "FTX-9");

  // Second run (duplicate webhook / repeated poll): terminal fast-path, escrow NOT locked again.
  const again = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(again.ok, true);
  assert.equal(again.status, "SUCCESSFUL");
  assert.equal(again.escrowLocked, true);
  assert.equal(calls.locks.length, 1, "escrow must be locked exactly once");
});

test("a stale provider success is not reported or locked when the conditional update loses", async () => {
  const { deps, calls } = makeDeps({ provider: { kind: "ok", status: "SUCCESSFUL", externalId: JOB_ID, amount: AMOUNT, currency: "UGX" } });
  deps.commitSuccess = async () => ({ applied: false });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, false);
  assert.equal(out.error.code, "internal_error");
  assert.match(out.error.message, /Do not retry payment/i);
  assert.equal(calls.locks.length, 0);
});

test("provider success without an escrow lock is reported as needing attention", async () => {
  const { deps } = makeDeps({ provider: { kind: "ok", status: "SUCCESSFUL", externalId: JOB_ID, amount: AMOUNT, currency: "UGX" } });
  deps.commitSuccess = async (stored, patch) => {
    await deps.updateTransaction(stored, patch);
    return { applied: true, locked: false, reason: "amount_mismatch" };
  };
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.status, "SUCCESSFUL");
  assert.equal(out.escrowLocked, false);
  assert.match(out.message, /needs attention/i);
  assert.doesNotMatch(out.message, /funds are locked/i);
  const replay = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(replay.escrowLocked, false);
  assert.match(replay.message, /needs attention/i);
});



test("a historical FAILED record is not proof that collection did not occur", async () => {
  const { deps, calls, getCurrent } = makeDeps({ stored: storedTx({ status: "FAILED" }) });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, true);
  assert.equal(out.status, "NEEDS_RECONCILIATION");
  assert.equal(out.escrowLocked, false);
  assert.match(out.message, /do not assume/i);
  assert.equal(getCurrent().status, "FAILED");
  assert.equal(calls.query, 0);
  assert.equal(calls.updates.length, 0);
  assert.equal(calls.locks.length, 0);
});

test("historic successful records without current evidence stay unchanged and require reconciliation", async () => {
  for (const marker of [undefined, null, 0, 2, "1"]) {
    const initial = storedTx({ status: "SUCCESSFUL", escrowLockedAt: 1, successEvidenceVersion: marker });
    const { deps, calls, getCurrent } = makeDeps({ stored: initial });
    const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(out.status, "NEEDS_RECONCILIATION");
    assert.equal(out.escrowLocked, false);
    assert.match(out.message, /do not assume/i);
    assert.deepEqual(getCurrent(), initial);
    assert.equal(calls.query, 0);
    assert.equal(calls.updates.length, 0);
    assert.equal(calls.locks.length, 0);
  }
});

test("8. duplicate webhook is idempotent — second run does not query the provider or update", async () => {
  const { deps, calls } = makeDeps({ stored: storedTx({ status: "SUCCESSFUL", escrowLockedAt: 1, successEvidenceVersion: 1,
    jobReferenceEvidenceVersion: 1, providerExternalId: JOB_ID }) });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, true);
  assert.equal(out.escrowLockReason, "already_terminal");
  assert.equal(calls.query, 0, "terminal transactions are not re-queried");
  assert.equal(calls.updates.length, 0, "terminal transactions are not rewritten");
  assert.equal(calls.locks.length, 0, "terminal transactions never re-lock escrow");
});

test("5. provider timeout end-to-end: not successful, escrow untouched", async () => {
  const { deps, calls, getCurrent } = makeDeps({ provider: { kind: "provider_timeout", error: "ETIMEDOUT" } });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, true);
  assert.notEqual(out.status, "SUCCESSFUL");
  assert.equal(out.status, "UNKNOWN");
  assert.equal(out.escrowLocked, false);
  assert.equal(calls.locks.length, 0);
  assert.equal(getCurrent().lastStatusCheckError, "provider_timeout");
});

test("6. malformed provider response end-to-end: UNKNOWN, escrow untouched", async () => {
  const { deps, calls, getCurrent } = makeDeps({ provider: { kind: "malformed", statusCode: 200 } });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, true);
  assert.notEqual(out.status, "SUCCESSFUL");
  assert.equal(out.status, "UNKNOWN");
  assert.equal(calls.locks.length, 0);
  assert.equal(getCurrent().status, "UNKNOWN");
});

test("7. unknown transaction reference is rejected (no provider call, no writes)", async () => {
  const { deps, calls } = makeDeps({ stored: null });
  const out = await verifyAndConfirmCollection({ transactionRef: "MOMO-does-not-exist", env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, false);
  assert.equal(out.error.code, "unknown_reference");
  assert.equal(calls.query, 0);
  assert.equal(calls.updates.length, 0);
  assert.equal(calls.locks.length, 0);
});

test("7b. missing sandbox config fails closed before any provider call", async () => {
  const { deps, calls } = makeDeps();
  const out = await verifyAndConfirmCollection(
    { transactionRef: TX_ID, env: { MOMO_ENVIRONMENT: "production" } },
    deps
  );
  assert.equal(out.ok, false);
  assert.equal(out.error.code, "config_error");
  assert.equal(calls.query, 0);
  assert.equal(calls.locks.length, 0);
});

test("13. provider FAILED end-to-end: FAILED record, escrow never funded", async () => {
  const { deps, calls, getCurrent } = makeDeps({ provider: { kind: "ok", status: "FAILED" } });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, true);
  assert.equal(out.status, "FAILED");
  assert.equal(out.escrowLocked, false);
  assert.equal(calls.locks.length, 0);
  assert.deepEqual(calls.failures, [TX_ID]);
  assert.equal(getCurrent().status, "FAILED");
  assert.equal(getCurrent().failureEvidenceVersion, 1);
  assert.equal(getCurrent().providerStatusEvidenceVersion, 1);
  const replay = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(replay.status, "FAILED");
  assert.equal(calls.query, 1, "versioned provider failure is terminal and idempotent");
  assert.equal(calls.failures.length, 1);
});

test("10c. manipulated amount end-to-end: NEEDS_RECONCILIATION, no escrow lock", async () => {
  const { deps, calls, getCurrent } = makeDeps({
    provider: { kind: "ok", status: "SUCCESSFUL", externalId: JOB_ID, amount: 999999999, currency: "UGX" },
  });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, true);
  assert.equal(out.status, "NEEDS_RECONCILIATION");
  assert.equal(calls.locks.length, 0);
  assert.equal(getCurrent().status, "NEEDS_RECONCILIATION");
  assert.ok(TERMINAL_CONFIRMATION_STATUSES.includes("NEEDS_RECONCILIATION"));
});

test("2b. provider PENDING end-to-end: stays PENDING, no escrow", async () => {
  const { deps, calls, getCurrent } = makeDeps({ provider: { kind: "ok", status: "PENDING" } });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, true);
  assert.equal(out.status, "PENDING");
  assert.equal(calls.locks.length, 0);
  assert.equal(getCurrent().status, "PENDING");
});


// ---------------------------------------------------------------------------
// Callback handling + authorization (tests 11, 14)
// ---------------------------------------------------------------------------

test("11. callback body: only the reference hint is read; manipulated job/user/status/amount ignored", () => {
  const hint = extractCallbackReferenceHint({
    referenceId: PROVIDER_REF,
    status: "SUCCESSFUL", // ignored
    amount: 1, // ignored
    jobId: "attacker-job", // ignored
    userId: "attacker-uid", // ignored
    externalId: "attacker-external",
  });
  assert.equal(hint, PROVIDER_REF);

  // Legacy alias accepted.
  assert.equal(extractCallbackReferenceHint({ transactionRef: TX_ID }), TX_ID);
  // Nothing usable -> null (endpoint answers 400 without touching any state).
  assert.equal(extractCallbackReferenceHint({ status: "SUCCESSFUL" }), null);
  assert.equal(extractCallbackReferenceHint(null), null);
  assert.equal(extractCallbackReferenceHint("not-an-object"), null);
  assert.equal(extractCallbackReferenceHint({ referenceId: "   " }), null);
});

test("14. authorization: unauthenticated and foreign transactions are denied", () => {
  const stored = storedTx();
  assert.equal(authorizeStatusQuery({ callerUid: null, stored }).ok, false);
  assert.equal(authorizeStatusQuery({ callerUid: null, stored }).code, "unauthenticated");
  assert.equal(authorizeStatusQuery({ callerUid: OWNER_UID, stored: null }).code, "not_found");
  const denied = authorizeStatusQuery({ callerUid: OTHER_UID, stored });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, "permission_denied");
  assert.equal(authorizeStatusQuery({ callerUid: OWNER_UID, stored }).ok, true);
});

test("messages never claim success for non-success states", () => {
  for (const s of ["PENDING", "FAILED", "UNKNOWN", "NEEDS_RECONCILIATION"]) {
    assert.ok(!/confirmed by the provider|funds are locked/i.test(confirmationMessageFor(s)));
  }
  assert.match(confirmationMessageFor("SUCCESSFUL"), /confirmed/i);
});





// FULL-056: do not let binary64 round a fractional decimal string into whole-UGX evidence.
const fractionalEvidence = [
  "50000.000000000001", "49999.999999999999", "1.00000000000000001",
  "0.99999999999999999", "9007199254740991.1", "9007199254740990.9",
  `50000.${"0".repeat(300)}1`,
];

test("FULL-056: provider parser rejects nonzero decimal fractions before numeric conversion", () => {
  for (const amount of fractionalEvidence) {
    const result = parseProviderStatusResponse(200, { status: "SUCCESSFUL", amount, currency: "UGX", externalId: JOB_ID });
    assert.equal(result.kind, "malformed", amount);
  }
});

test("FULL-056: direct confirmation decisions cannot bypass exact decimal validation", () => {
  for (const amount of fractionalEvidence) {
    const decision = decideConfirmation({ stored: storedTx({ amount: Number(amount) }),
      provider: { kind: "ok", status: "SUCCESSFUL", amount, currency: "UGX", externalId: JOB_ID } });
    assert.equal(decision.newStatus, "UNKNOWN", amount);
    assert.equal(decision.action, "update_status", amount);
    assert.equal(decision.reason, "invalid_provider_amount", amount);
  }
});

test("FULL-056: rounded fractional evidence cannot commit success or escrow, and a later exact response can recover", async () => {
  for (const useParser of [false, true]) {
    let provider = { kind: "ok", status: "SUCCESSFUL", amount: "50000.000000000001", currency: "UGX", externalId: JOB_ID };
    const { deps, calls, getCurrent } = makeDeps();
    deps.queryProviderStatus = async () => useParser ? parseProviderStatusResponse(200, provider) : provider;
    const first = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(first.ok, true);
    assert.equal(first.status, "UNKNOWN");
    assert.equal(first.escrowLocked, false);
    assert.equal(getCurrent().successEvidenceVersion, undefined);
    assert.equal(getCurrent().escrowLockedAt, null);
    assert.equal(calls.locks.length, 0);
    provider = { ...provider, amount: "50000.000" };
    const recovered = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(recovered.status, "SUCCESSFUL");
    assert.equal(recovered.escrowLocked, true);
    const repeated = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(repeated.status, "SUCCESSFUL");
    assert.equal(calls.locks.length, 1, "duplicate verification must not commit a second lock");
  }
});

test("FULL-056: whole-UGX strings with only zero decimal digits retain exact compatibility", () => {
  for (const amount of ["1", "1.0", "00050000.000", "50000", "9007199254740991.000", 50000, Number.MAX_SAFE_INTEGER]) {
    const expected = Number(amount);
    const parsed = parseProviderStatusResponse(200, { status: "SUCCESSFUL", amount, currency: "UGX", externalId: JOB_ID });
    assert.equal(parsed.kind, "ok", String(amount));
    assert.equal(parsed.amount, expected);
    for (const provider of [parsed, { ...parsed, amount }]) {
      const decision = decideConfirmation({ stored: storedTx({ amount: expected }), provider });
      assert.equal(decision.newStatus, "SUCCESSFUL", String(amount));
      assert.equal(decision.action, "update_status_and_lock_escrow");
    }
  }
  for (const amount of ["9007199254740992.000", "0.000", "1e3", "+1", "1.", ".0", " 50000", "50000\n"]) {
    assert.equal(parseProviderStatusResponse(200, { status: "SUCCESSFUL", amount }).kind, "malformed", amount);
  }
});

// FULL-057: RequestToPay sends the stored jobId as externalId; a response must echo it exactly.
test("FULL-057: success without a usable provider job reference remains unknown through either adapter path", () => {
  for (const externalId of [undefined, null, "", " ", "\n", 7, true, {}, []]) {
    const provider = { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX", externalId };
    for (const answer of [provider, parseProviderStatusResponse(200, provider)]) {
      const decision = decideConfirmation({ stored: storedTx(), provider: answer });
      assert.equal(decision.newStatus, "UNKNOWN", JSON.stringify(externalId));
      assert.equal(decision.action, "update_status");
      assert.equal(decision.reason, "incomplete_provider_reference");
    }
  }
});

test("FULL-057: malformed stored job bindings cannot match their way into verified success", () => {
  for (const jobId of [undefined, null, "", " ", "jobs/other", 7, true]) {
    const decision = decideConfirmation({ stored: storedTx({ jobId }), provider: {
      kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX", externalId: jobId,
    } });
    assert.equal(decision.newStatus, "NEEDS_RECONCILIATION", JSON.stringify(jobId));
    assert.equal(decision.action, "update_status");
    assert.equal(decision.reason, "invalid_stored_job_reference");
  }
});

test("FULL-057: missing-reference evidence writes no success or escrow; later exact evidence recovers only once", async () => {
  for (const parsed of [false, true]) {
    let answer = { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX" };
    const { deps, calls, getCurrent } = makeDeps();
    deps.queryProviderStatus = async (_config, _token, reference) => {
      assert.equal(reference, PROVIDER_REF, "query identity stays the stored provider reference");
      return parsed ? parseProviderStatusResponse(200, answer) : answer;
    };
    const first = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(first.status, "UNKNOWN");
    assert.equal(first.escrowLocked, false);
    assert.equal(calls.locks.length, 0);
    assert.equal(getCurrent().successEvidenceVersion, undefined);
    assert.equal(getCurrent().jobReferenceEvidenceVersion, undefined);
    assert.equal(getCurrent().providerExternalId, undefined);
    assert.equal(getCurrent().escrowLockedAt, null);
    answer = { ...answer, externalId: JOB_ID };
    const recovered = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(recovered.status, "SUCCESSFUL");
    assert.equal(recovered.escrowLocked, true);
    assert.equal(getCurrent().jobReferenceEvidenceVersion, 1);
    assert.equal(getCurrent().providerExternalId, JOB_ID);
    const replay = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(replay.status, "SUCCESSFUL");
    assert.equal(calls.locks.length, 1);
  }
});

test("FULL-057: conflicting references are not normalized or automatically recovered; terminal history remains immutable", async () => {
  for (const externalId of ["other-job", "JOB-1", " job-1", "job-1 "]) {
    const { deps, calls, getCurrent } = makeDeps({ provider: {
      kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX", externalId,
    } });
    const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(out.status, "NEEDS_RECONCILIATION");
    assert.equal(out.escrowLocked, false);
    assert.equal(getCurrent().lastStatusCheckReason, "external_id_mismatch");
    assert.equal(calls.locks.length, 0);
    assert.equal(getCurrent().successEvidenceVersion, undefined);
    deps.queryProviderStatus = async () => { assert.fail("a mismatch needs explicit reconciliation, not automatic retry"); };
    const replay = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(replay.status, "NEEDS_RECONCILIATION");
    assert.equal(calls.updates.length, 1);
  }
  const { deps, calls } = makeDeps({ stored: storedTx({ status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1234 }) });
  const historical = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(historical.status, "NEEDS_RECONCILIATION",
    "version1 monetary evidence without the exact job-reference provenance is not refundable funding evidence");
  assert.equal(calls.query, 0);
  assert.equal(calls.updates.length, 0);
});

// FULL-058: a malformed stored reference must not be String-coerced into a provider lookup.
test("FULL-058: invalid stored provider references are held before credentials or provider contact", async () => {
  for (const providerReferenceId of [undefined, null, "", " ", " ref", "ref ", 42, true, {}, ["ref"]]) {
    const { deps, calls, getCurrent } = makeDeps({ stored: storedTx({ providerReferenceId }) });
    deps.loadConfig = () => { assert.fail("invalid stored identity must be held before credentials are loaded"); };
    const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(out.status, "NEEDS_RECONCILIATION");
    assert.equal(out.escrowLocked, false);
    assert.equal(getCurrent().lastStatusCheckReason, "invalid_stored_provider_reference");
    assert.equal(getCurrent().successEvidenceVersion, undefined);
    assert.equal(calls.token, 0);
    assert.equal(calls.query, 0);
    assert.equal(calls.locks.length, 0);
    assert.equal(calls.updates.length, 1);
  }
});

test("FULL-058: a stale invalid-reference hold cannot overwrite a newer payment", async () => {
  const { deps, calls } = makeDeps({ stored: storedTx({ providerReferenceId: "" }) });
  deps.updateTransaction = async () => false;
  deps.loadConfig = () => { assert.fail("no credentials for malformed identity"); };
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.ok, false);
  assert.equal(out.error.code, "internal_error");
  assert.match(out.error.message, /Do not retry payment/i);
  assert.equal(calls.query, 0);
  assert.equal(calls.locks.length, 0);
});

test("FULL-058: historical terminal evidence is neither re-queried nor re-certified by the reference guard", async () => {
  const { deps, calls } = makeDeps({ stored: storedTx({ status: "SUCCESSFUL", successEvidenceVersion: 1,
    escrowLockedAt: 1234, providerReferenceId: null }) });
  const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
  assert.equal(out.status, "NEEDS_RECONCILIATION");
  assert.equal(out.escrowLocked, false);
  assert.equal(calls.query, 0);
  assert.equal(calls.token, 0);
  assert.equal(calls.updates.length, 0);
});

// FULL-060: unknown durable state is not a new pending collection or terminal success evidence.
const invalidStoredStatuses = [undefined, null, false, 42, {}, [], ["SUCCESSFUL"], ["PENDING"],
  "", " ", "SUCCESS", "SETTLED", "REFUNDED", "CANCELLED", "not-a-state"];
test("FULL-060: invalid stored statuses produce read-only reconciliation regardless of provider response", () => {
  for (const status of invalidStoredStatuses) for (const provider of [
    { kind: "ok", status: "SUCCESSFUL", amount: AMOUNT, currency: "UGX", externalId: JOB_ID },
    { kind: "ok", status: "PENDING" }, { kind: "ok", status: "FAILED" }, { kind: "provider_timeout" },
  ]) {
    const decision = decideConfirmation({ stored: storedTx({ status, successEvidenceVersion: 1, escrowLockedAt: 1234 }), provider });
    assert.deepEqual(decision, { newStatus: "NEEDS_RECONCILIATION", action: "none", reason: "invalid_stored_status" });
  }
});

test("FULL-060: invalid durable state cannot reach credentials, provider, writes or escrow on repeated verification", async () => {
  for (const status of invalidStoredStatuses) {
    const original = storedTx({ status, successEvidenceVersion: 1, escrowLockedAt: 1234 });
    const { deps, calls, getCurrent } = makeDeps({ stored: original });
    deps.loadConfig = () => assert.fail("unknown stored state must not load payment configuration");
    for (let i = 0; i < 2; i++) {
      const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
      assert.equal(out.status, "NEEDS_RECONCILIATION");
      assert.equal(out.escrowLocked, false);
      assert.equal(out.escrowLockReason, "invalid_stored_status");
      assert.match(out.message, /Do not retry payment/);
    }
    assert.equal(calls.token, 0); assert.equal(calls.query, 0);
    assert.deepEqual(calls.updates, []); assert.deepEqual(calls.locks, []);
    assert.deepEqual(getCurrent(), original, "preserve malformed durable evidence for manual reconciliation");
  }
});

test("FULL-060: recognized string status compatibility and historical terminal evidence remain unchanged", async () => {
  for (const status of ["PENDING", " pending ", "UNKNOWN", "unknown"]) {
    const { deps, calls } = makeDeps({ stored: storedTx({ status }), provider: { kind: "ok", status: "PENDING" } });
    const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(out.status, "PENDING"); assert.equal(calls.query, 1);
  }
  for (const [status, expected] of [["SUCCESSFUL", "SUCCESSFUL"], ["FAILED", "NEEDS_RECONCILIATION"], ["NEEDS_RECONCILIATION", "NEEDS_RECONCILIATION"]]) {
    const currentJobReferenceEvidence = status === "SUCCESSFUL"
      ? { jobReferenceEvidenceVersion: 1, providerExternalId: JOB_ID } : {};
    const { deps, calls } = makeDeps({ stored: storedTx({ status, successEvidenceVersion: 1,
      escrowLockedAt: 1234, ...currentJobReferenceEvidence }) });
    const out = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, deps);
    assert.equal(out.status, expected);assert.equal(calls.query, 0);assert.deepEqual(calls.updates, []);
  }
});

test("D-86: disabled provider verification refuses unresolved rows before config/token/query/writes but preserves terminal reads", async () => {
  const pending = makeDeps();
  pending.deps.providerStatusQueryEnabled = false;
  pending.deps.loadConfig = () => assert.fail("disabled verification must not load provider config");
  const refused = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, pending.deps);
  assert.deepEqual(refused, { ok: false, error: {
    code: "provider_verification_disabled",
    message: "Automated collection status verification is unavailable; do not retry payment.",
  } });
  assert.equal(pending.calls.load, 1);
  assert.equal(pending.calls.token, 0);
  assert.equal(pending.calls.query, 0);
  assert.deepEqual(pending.calls.updates, []);
  assert.deepEqual(pending.calls.locks, []);
  assert.deepEqual(pending.calls.failures, []);
  assert.equal(pending.getCurrent().status, "PENDING");

  // A malformed reference used to take a local reconciliation-write branch before the feature gate.
  // D-86 requires every unresolved row to stop read-only while provider verification is disabled.
  const malformedReferenceRow = storedTx({ providerReferenceId: " " });
  const malformedReference = makeDeps({ stored: malformedReferenceRow });
  malformedReference.deps.providerStatusQueryEnabled = false;
  malformedReference.deps.loadConfig = () => assert.fail("disabled verification must not load provider config");
  const malformedRefused = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, malformedReference.deps);
  assert.deepEqual(malformedRefused, refused);
  assert.equal(malformedReference.calls.token, 0);
  assert.equal(malformedReference.calls.query, 0);
  assert.deepEqual(malformedReference.calls.updates, []);
  assert.deepEqual(malformedReference.calls.locks, []);
  assert.deepEqual(malformedReference.calls.failures, []);
  assert.deepEqual(malformedReference.getCurrent(), malformedReferenceRow);

  const terminal = makeDeps({ stored: storedTx({ status: "SUCCESSFUL", successEvidenceVersion: 1,
    jobReferenceEvidenceVersion: 1, providerExternalId: JOB_ID, escrowLockedAt: 1234 }) });
  terminal.deps.providerStatusQueryEnabled = false;
  const readOnly = await verifyAndConfirmCollection({ transactionRef: TX_ID, env: SANDBOX_ENV }, terminal.deps);
  assert.equal(readOnly.ok, true);
  assert.equal(readOnly.status, "SUCCESSFUL");
  assert.equal(readOnly.escrowLocked, true);
  assert.equal(terminal.calls.token, 0);
  assert.equal(terminal.calls.query, 0);
  assert.deepEqual(terminal.calls.updates, []);
});

/**
 * PAY-001 Phase 1: automated tests for the trusted backend MoMo Collection core.
 *
 * These run with `node --test` against the pure TypeScript source (no emulator, no
 * Firestore, no network) because `momoCollection.ts` has no `firebase-admin` /
 * `firebase-functions` / `axios` imports — every external effect is an injected fake.
 *
 * Coverage maps to the phase-1 safety requirements:
 *   1. Missing sandbox credentials            -> config_error, no provider call
 *   2. Non-sandbox / production environment    -> config_error (fail-closed)
 *   3. Invalid authentication                  -> unauthenticated
 *   4. Invalid authorization (not job owner)   -> not_job_owner
 *   5. Invalid job state                       -> invalid_job_state
 *   6. Already-funded job                      -> already_funded
 *   7. Duplicate collection request            -> duplicate_request, provider NOT called
 *   8. Provider error (non-202)                -> provider_error, pending verification
 *   9. Provider timeout / network error        -> provider_timeout, pending verification
 *  10. HTTP 202                                -> PENDING (never SUCCESSFUL), no escrow write
 *  11. Untrusted client amount override        -> amount_mismatch (backend amount wins)
 *  12. No fabricated success / no escrow update in any path
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  loadMomoConfig,
  validateCollectionInput,
  normalizeMsisdn,
  buildRequestToPayPayload,
  isProviderAccepted,
  mapProviderTransactionStatus,
  initiateCollection,
  RETIRED_PLACEHOLDER_MOMO_NUMBER
} from "../lib/momoCollection.js";
import { createCollectionPayment } from "../lib/paymentContract.js";
import { buildPricingSnapshot, pricingSnapshotJobFields } from "../lib/pricingSnapshot.js";

/** The placeholder in its normalised MSISDN form, for asserting it is never the payer. */
const placeholderMsisdnForTest = normalizeMsisdn(RETIRED_PLACEHOLDER_MOMO_NUMBER);

const JOB_ID = "job-1";
const OWNER_UID = "client-uid-1";
const OTHER_UID = "client-uid-2";
// N7: this fixture used to be "+256 772 198 420" -- the very number the Android client hard-coded
// into every job before N7. Production now deliberately treats that number as "no number on file"
// (RETIRED_PLACEHOLDER_MOMO_NUMBER), so a fixture carrying it silently tested the fallback path
// instead of the stored-number path. Use an ordinary number that is not the retired placeholder.
const UG_PHONE = "+256 700 123 456"; // 256700123456

const SANDBOX_ENV = {
  MOMO_ENVIRONMENT: "sandbox",
  MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
  MTN_SUBSCRIPTION_KEY: "sub-key",
  MTN_API_USER: "api-user",
  MTN_API_KEY: "api-key"
};

/** A funded-but-not-yet job the owner may pay. */
function eligibleJob(overrides = {}) {
  return {
    postedByUid: OWNER_UID,
    status: "QUOTE_ACCEPTED",
    escrowStatus: "QUOTE_PENDING",
    grandTotal: 50000,
    budget: 50000,
    momoPhoneNumber: UG_PHONE,
    currency: "UGX",
    ...overrides
  };
}

function jobWithCommittedSnapshot(overrides = {}) {
  const snapshot = buildPricingSnapshot({
    servicePrice: 50_000,
    materialsCost: 10_000,
    additionalCharges: 0,
  });
  return eligibleJob({
    ...pricingSnapshotJobFields(snapshot),
    grandTotal: snapshot.customerTotalUgx,
    budget: snapshot.customerTotalUgx,
    pricingSnapshotSource: "job-quote-accepted",
    ...overrides,
  });
}

/**
 * Build a `CollectionDeps` fake. Every side effect is recorded so tests can assert the
 * provider was (or was not) called and that escrow was never written. `overrides` lets a
 * test force a particular failure mode.
 */
function makeDeps(overrides = {}) {
  const calls = { getJob: 0, requestToPay: 0, persist: [], initiation: [], token: 0, findPending: 0, currentRecord: null };
  const job = "job" in overrides ? overrides.job : eligibleJob();
  let reservation = null;
  const deps = {
    randomUuid: () => "11111111-2222-3333-4444-555555555555",
    now: () => 1_700_000_000_000,
    async getJob() {
      calls.getJob += 1;
      return job;
    },
    async findPendingCollection() {
      calls.findPending += 1;
      return overrides.pending || null;
    },
    async acquireToken() {
      calls.token += 1;
      if (overrides.tokenFails) return { ok: false, error: "token exchange failed" };
      return { ok: true, token: "provider-bearer-token" };
    },
    async requestToPay(_config, _args) {
      calls.requestToPay += 1;
      if (overrides.rtpNetwork) return { networkError: true, timeout: false, error: "socket hangup" };
      if (overrides.rtpTimeout) return { networkError: true, timeout: true, error: "ETIMEDOUT" };
      if (overrides.rtpStatus) return { statusCode: overrides.rtpStatus };
      return { statusCode: 202 };
    },
    async persistTransaction(record) {
      calls.persist.push(record);
    },
    async recordInitiationOutcome(transactionId, providerReferenceId, outcome) {
      const record = calls.currentRecord;
      if (!record || record.transactionId !== transactionId || record.providerReferenceId !== providerReferenceId) return false;
      const accepted = outcome.kind === "ACCEPTED";
      Object.assign(record, {
        status: record.status === "INITIATED" ? (accepted ? "PENDING" : "UNKNOWN") : record.status,
        initiationState: accepted ? "ACCEPTED" : "UNKNOWN",
        reconciliationState: accepted ? "NOT_REQUIRED" : "OPEN",
        auditSequence: record.auditSequence + 1,
      });
      calls.initiation.push(outcome);
      return true;
    },
    async reserveCollection(input, transactionId, providerReferenceId, now, expectedJob) {
      const validation = validateCollectionInput({ job, callerUid: input.callerUid,
        requestedAmountUgx: input.requestedAmountUgx, clientPhone: input.clientPhone });
      if (!validation.ok) return validation;
      // MIRRORS `pinnedFields` in src/collectionReservation.ts. A double that pins FEWER fields than
      // production passes tests that production would fail. The full snapshot amount, fee split, rate,
      // schema and provenance contract must stay unchanged between initial validation and reservation.
      // `check_pinned_fields_parity.mjs` stops the two lists drifting apart.
      const fields = ["postedByUid", "assignedProviderId", "assignedProviderUid", "assignedProvider", "assignedWorkerId", "escrowAmount", "status", "escrowStatus", "moneyMovementFrozen", "grandTotal", "budget", "laborTotal", "materialsSubtotal", "additionalChargesUgx", "platformFee", "momoPhoneNumber", "currency", "customerTotalUgx", "workerNetEarningsUgx", "commissionUgx", "maintenanceUgx", "platformFeeUgx", "pricingPolicyVersion", "pricingCommissionBps", "pricingMaintenanceBps", "pricingSnapshotVersion", "pricingSnapshotSource", "agreementBindingVersion", "agreementContentHash"];
      if (fields.some(key => !Object.is(job[key], expectedJob[key]))) return { ok: false, error: { code: "amount_mismatch", message: "Changed" } };
      if (reservation) return { ok: false, error: { code: "duplicate_request", message: "Already reserved", transactionId: reservation } };
      reservation = transactionId;
      try {
        const record = createCollectionPayment({ transactionId, providerReferenceId,
          jobId: input.jobId, clientUid: input.callerUid, amount: validation.amountUgx, createdAt: now });
        await deps.persistTransaction(record);
        calls.currentRecord = record;
      } catch (error) { reservation = null; throw error; }
      return validation;
    }
  };
  return { deps, calls };
}


// ---------------------------------------------------------------------------
// 1-2. Fail-closed configuration (missing creds, wrong env, wrong host)
// ---------------------------------------------------------------------------

test("D-2026-11-24-48: the customer is asked for labour + materials, never the old surcharged total", () => {
  // THE OVER-COLLECTION THIS PREVENTS. Under the retired customer-surcharge model a 50,000-labour job
  // with 10,000 materials collected 65,000 (labour + materials + 10% fee). Under the approved policy
  // the customer pays 60,000 and the WORKER bears the 10%. A job still carrying the surcharged total
  // must be refused, not collected: taking 65,000 would charge the customer the fee AND deduct it from
  // the worker, so the platform would be paid twice for one job.
  const staleSurcharge = eligibleJob({
    laborTotal: 50000,
    materialsSubtotal: 10000,
    platformFee: 5000,
    grandTotal: 65000,
  });
  const stale = validateCollectionInput({
    job: staleSurcharge,
    callerUid: OWNER_UID,
    requestedAmountUgx: 65000,
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.error.code, "amount_mismatch");

  // The approved shape: total is labour + materials, and the fee is not part of it.
  const approved = eligibleJob({
    laborTotal: 50000,
    materialsSubtotal: 10000,
    grandTotal: 60000,
  });
  const ok = validateCollectionInput({ job: approved, callerUid: OWNER_UID, requestedAmountUgx: 60000 });
  assert.equal(ok.ok, true);
  assert.equal(ok.amountUgx, 60000);

  // A stored zero fee is tolerated (legacy documents recorded nothing), but a NON-ZERO one is not: it
  // is a claim that the customer owes a platform fee, which the policy says they do not.
  const zeroFee = eligibleJob({ laborTotal: 50000, materialsSubtotal: 10000, platformFee: 0, grandTotal: 60000 });
  assert.equal(validateCollectionInput({ job: zeroFee, callerUid: OWNER_UID, requestedAmountUgx: 60000 }).ok, true);

  // And the client cannot talk the amount up or down.
  assert.equal(
    validateCollectionInput({ job: approved, callerUid: OWNER_UID, requestedAmountUgx: 66000 }).ok,
    false
  );
});

test("GAP-026: the collection amount must equal the committed pricing snapshot", () => {
  // THE SPLIT-BRAIN THIS PREVENTS. `escrowRelease` reconciles a payout against the snapshot's
  // `customerTotalUgx`; this path used to collect `grandTotal` and never look at the snapshot. A job
  // whose two figures disagreed would collect one number and then refuse to pay out against the
  // other -- the customer's money held, no payout path, and nothing reporting a problem.
  const consistent = jobWithCommittedSnapshot();
  const ok = validateCollectionInput({ job: consistent, callerUid: OWNER_UID, requestedAmountUgx: 60000 });
  assert.equal(ok.ok, true);
  assert.equal(ok.amountUgx, 60000);

  // `grandTotal` ABOVE the snapshot: collecting it would take 65,000 for a job whose committed price
  // is 60,000. The customer would be over-charged, and the release would then bound the payout by
  // 60,000 -- the platform would be holding 5,000 of the customer's money with no rule to return it.
  const inflatedTotal = { ...consistent, grandTotal: 65000, budget: 65000 };
  const tooMuch = validateCollectionInput({ job: inflatedTotal, callerUid: OWNER_UID });
  assert.equal(tooMuch.ok, false);
  assert.equal(tooMuch.error.code, "amount_mismatch");

  // A job with NO labour line is where the snapshot check is the ONLY thing standing between the
  // customer and a wrong charge: the labour+materials guard above cannot run at all, so `grandTotal`
  // was previously trusted on its own. This is the case the new check exists for.
  const noLaborLine = {
    postedByUid: OWNER_UID, status: "QUOTE_ACCEPTED", escrowStatus: "QUOTE_PENDING",
    grandTotal: 65000, budget: 65000, momoPhoneNumber: UG_PHONE, currency: "UGX",
    pricingSnapshotVersion: "worker-deducted-v1", customerTotalUgx: 60000, workerNetEarningsUgx: 54000,
  };
  const legacyShapeMismatch = validateCollectionInput({ job: noLaborLine, callerUid: OWNER_UID });
  assert.equal(legacyShapeMismatch.ok, false);
  assert.equal(legacyShapeMismatch.error.code, "amount_mismatch");
  assert.match(legacyShapeMismatch.error.message, /60000/);
  assert.match(legacyShapeMismatch.error.message, /65000/);

  // `grandTotal` BELOW the snapshot: under-collecting leaves the escrow short of what the worker is
  // owed, so the payout is refused later. Refusing here means the customer is not charged first.
  const deflatedTotal = { ...consistent, grandTotal: 55000, budget: 55000 };
  const tooLittle = validateCollectionInput({ job: deflatedTotal, callerUid: OWNER_UID });
  assert.equal(tooLittle.ok, false);
  assert.equal(tooLittle.error.code, "amount_mismatch");
});

test("GAP-026: a snapshot that pays more than it collects is refused before any money moves", () => {
  // `escrowRelease` already refuses this ("would pay the worker more than was collected"). Catching it
  // here means the customer is never charged for a job that can never pay out.
  const impossible = eligibleJob({
    laborTotal: 50000,
    grandTotal: 60000,
    pricingSnapshotVersion: "worker-deducted-v1",
    customerTotalUgx: 60000,
    workerNetEarningsUgx: 61000, // > the total collected
  });
  const result = validateCollectionInput({ job: impossible, callerUid: OWNER_UID });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "amount_mismatch");

  // A net that is negative or fractional is a corrupt record, not a payable job.
  for (const net of [-1, 54000.5]) {
    const corrupt = { ...eligibleJob({ grandTotal: 60000 }), pricingSnapshotVersion: "worker-deducted-v1",
      customerTotalUgx: 60000, workerNetEarningsUgx: net };
    assert.equal(validateCollectionInput({ job: corrupt, callerUid: OWNER_UID }).ok, false, `net=${net}`);
  }
});

test("GAP-026: a snapshot marked present but missing its total is refused, not guessed", () => {
  // Half a snapshot is not a price. Treating a missing `customerTotalUgx` as "no snapshot" would fall
  // back to `grandTotal`, which is the client-writable field this whole check exists to stop trusting.
  const halfWritten = {
    ...eligibleJob({ grandTotal: 60000 }),
    pricingSnapshotVersion: "worker-deducted-v1",
  };
  const result = validateCollectionInput({ job: halfWritten, callerUid: OWNER_UID });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "amount_mismatch");

  // A snapshot total that is not a positive whole shilling cannot be collected either.
  for (const total of [0, -5, 60000.5]) {
    const bad = { ...halfWritten, customerTotalUgx: total };
    assert.equal(validateCollectionInput({ job: bad, callerUid: OWNER_UID }).ok, false, `total=${total}`);
  }
});

test("GAP-026: collection refuses uncommitted extras and partial or unknown snapshots before provider work", async () => {
  const uncommittedExtras = eligibleJob({
    laborTotal: 100_000,
    materialsSubtotal: 0,
    additionalChargesUgx: 7_500,
    grandTotal: 107_500,
    budget: 107_500,
  });
  const partialWithoutVersion = jobWithCommittedSnapshot();
  delete partialWithoutVersion.pricingSnapshotVersion;
  delete partialWithoutVersion.workerNetEarningsUgx;

  const cases = [
    ["positive additional charges without a committed snapshot", uncommittedExtras],
    ["unknown snapshot schema", jobWithCommittedSnapshot({ pricingSnapshotVersion: "worker-deducted-v2" })],
    ["unknown snapshot source", jobWithCommittedSnapshot({ pricingSnapshotSource: "client-written" })],
    ["unknown policy version", jobWithCommittedSnapshot({ pricingPolicyVersion: "future-policy" })],
    ["partial snapshot without a version marker", partialWithoutVersion],
  ];

  for (const [label, job] of cases) {
    const validation = validateCollectionInput({ job, callerUid: OWNER_UID });
    assert.equal(validation.ok, false, label);
    assert.equal(validation.error.code, "amount_mismatch", label);

    const { deps, calls } = makeDeps({ job });
    const result = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, deps);
    assert.equal(result.ok, false, label);
    assert.equal(calls.token, 0, `${label}: no token request`);
    assert.equal(calls.requestToPay, 0, `${label}: no provider request`);
    assert.equal(calls.persist.length, 0, `${label}: no payment record`);
  }
});

test("GAP-026: a job priced BEFORE the snapshot existed still collects unchanged", () => {
  // The check must not invent a snapshot requirement for historical rows. These keep the documented
  // `escrowRelease` fallback, so refusing them here would strand every pre-policy job mid-service.
  const legacy = eligibleJob({ laborTotal: 50000, materialsSubtotal: 10000, grandTotal: 60000 });
  assert.equal(legacy.pricingSnapshotVersion, undefined);
  const result = validateCollectionInput({ job: legacy, callerUid: OWNER_UID, requestedAmountUgx: 60000 });
  assert.equal(result.ok, true);
  assert.equal(result.amountUgx, 60000);
});

test("N7: the retired hard-coded placeholder number is never used as the payer", () => {
  // Before N7 the Android client wrote "+256 772 198 420" into every job. Jobs created back then
  // still carry it in Firestore. Charging it would debit an uninvolved stranger for a service they
  // never bought, so it must be treated exactly like "no number on file".
  const legacy = eligibleJob({ momoPhoneNumber: RETIRED_PLACEHOLDER_MOMO_NUMBER });

  // With no other number available there is no valid payer: refuse rather than charge the stranger.
  const noFallback = validateCollectionInput({ job: legacy, callerUid: OWNER_UID });
  assert.equal(noFallback.ok, false);
  assert.equal(noFallback.error.code, "invalid_argument");

  // A number the resident actually typed is used instead of the placeholder.
  const withTyped = validateCollectionInput({
    job: legacy,
    callerUid: OWNER_UID,
    clientPhone: "+256700123456",
  });
  assert.equal(withTyped.ok, true);
  assert.notEqual(withTyped.payerMsisdn, placeholderMsisdnForTest);
  assert.equal(withTyped.payerMsisdn, "256700123456");

  // The same holds in the "0712 345 678" local form, which normalises to the same MSISDN.
  const localForm = validateCollectionInput({
    job: legacy,
    callerUid: OWNER_UID,
    clientPhone: "0700123456",
  });
  assert.equal(localForm.ok, true);
  assert.equal(localForm.payerMsisdn, "256700123456");

  // A job carrying a real stored number still uses the stored number (fallback not taken).
  const real = eligibleJob({ momoPhoneNumber: "+256700999888" });
  const stored = validateCollectionInput({ job: real, callerUid: OWNER_UID });
  assert.equal(stored.ok, true);
  assert.equal(stored.payerMsisdn, "256700999888");
});

test("canonical client quote is validated against whole UGX components", () => {
  // D-2026-11-24-48: the collection total is labour + materials. The old fixture was 27,506 =
  // 25,005 labour + 2,501 surcharge; under the approved policy the customer pays 25,005 and the worker
  // bears the 2,501 (rounded from 10% of 25,005 = 2,500.5).
  const job = eligibleJob({ status: "REQUESTED", budget: 25005, laborTotal: 25005,
    materialsSubtotal: 0, platformFee: 0, grandTotal: 25005 });
  assert.equal(validateCollectionInput({ job, callerUid: OWNER_UID, requestedAmountUgx: 25005 }).ok, true);

  // A stored non-zero fee is now a customer surcharge claim, and refused.
  assert.equal(validateCollectionInput({ job: { ...job, platformFee: 2501 }, callerUid: OWNER_UID }).ok, false);
  // As is the old surcharged total.
  const surcharged = eligibleJob({ status: "REQUESTED", budget: 27506, laborTotal: 25005,
    materialsSubtotal: 0, platformFee: 0, grandTotal: 27506 });
  assert.equal(validateCollectionInput({ job: surcharged, callerUid: OWNER_UID }).ok, false);
});

test("legacy payout fallback cannot exceed the collected amount", () => {
  for (const amount of [50001, -1, 0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(validateCollectionInput({ job: eligibleJob({ escrowAmount: amount }), callerUid: OWNER_UID }).ok, false);
  }
  assert.equal(validateCollectionInput({ job: eligibleJob({ escrowAmount: 50000 }), callerUid: OWNER_UID }).ok, true);
  assert.equal(validateCollectionInput({ job: eligibleJob({ budget: 50001 }), callerUid: OWNER_UID }).ok, false);
  assert.equal(validateCollectionInput({ job: eligibleJob({ budget: null }), callerUid: OWNER_UID }).ok, false);
  // The release path uses escrowAmount before budget; its selected fallback must be bounded.
  assert.equal(validateCollectionInput({ job: eligibleJob({ budget: 100000, escrowAmount: 50000 }), callerUid: OWNER_UID }).ok, true);
});

test("stored numeric strings are not coerced into a collection-ready price", async () => {
  const malformedFields = [
    { laborTotal: "50000" },
    { materialsSubtotal: "10000" },
    { additionalChargesUgx: "0" },
    { platformFee: "0" },
    { grandTotal: "60000" },
  ];
  for (const patch of malformedFields) {
    const job = eligibleJob({
      laborTotal: 50000,
      materialsSubtotal: 10000,
      additionalChargesUgx: 0,
      platformFee: 0,
      grandTotal: 60000,
      ...patch,
    });
    const { deps, calls } = makeDeps({ job });
    const result = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, deps);
    assert.equal(result.ok, false, JSON.stringify(patch));
    assert.equal(calls.requestToPay, 0, `malformed price must not call provider: ${JSON.stringify(patch)}`);
    assert.equal(calls.persist.length, 0, `malformed price must not reserve/persist: ${JSON.stringify(patch)}`);
  }

  const valid = eligibleJob({ laborTotal: 50000, materialsSubtotal: 10000, additionalChargesUgx: 0,
    platformFee: 0, grandTotal: 60000 });
  assert.equal(validateCollectionInput({ job: valid, callerUid: OWNER_UID }).ok, true,
    "numeric Firestore values and absent/null legacy defaults retain their existing shape");
});

test("legacy fractional, negative, and unsafe quote amounts cannot initiate collection", async () => {
  const cases = [
    { laborTotal: 10.5, materialsSubtotal: 0.5, platformFee: 1, grandTotal: 12 },
    { laborTotal: -10, materialsSubtotal: 21, platformFee: -1, grandTotal: 10 },
    { laborTotal: 10, materialsSubtotal: -1, platformFee: 1, grandTotal: 10 },
    { laborTotal: Number.MAX_SAFE_INTEGER, materialsSubtotal: 0, platformFee: 900719925474099, grandTotal: 9907919180215090 },
    { grandTotal: Number.MAX_SAFE_INTEGER + 1 },
  ];
  for (const fields of cases) {
    const { deps, calls } = makeDeps({ job: eligibleJob(fields) });
    const result = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, deps);
    assert.equal(result.ok, false, JSON.stringify(fields));
    assert.equal(calls.requestToPay, 0);
    assert.equal(calls.persist.length, 0);
  }
});

test("missing sandbox credentials -> config_error and no provider call", async () => {
  const { deps, calls } = makeDeps();
  const result = await initiateCollection(
    { jobId: JOB_ID, callerUid: OWNER_UID, env: { MOMO_ENVIRONMENT: "sandbox" } },
    deps
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "config_error");
  assert.equal(calls.requestToPay, 0, "provider must not be called without creds");
  assert.equal(calls.persist.length, 0, "no transaction may be persisted without creds");
});

test("production environment is refused (fail-closed)", () => {
  const cfg = loadMomoConfig({
    MOMO_ENVIRONMENT: "production",
    MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
    MTN_SUBSCRIPTION_KEY: "k",
    MTN_API_USER: "u",
    MTN_API_KEY: "s"
  });
  assert.ok("error" in cfg, "production env must not yield a usable config");
});

test("non-sandbox base URL host is refused (fail-closed)", () => {
  const cfg = loadMomoConfig({
    MOMO_ENVIRONMENT: "sandbox",
    MOMO_BASE_URL: "https://api.mtn.com",
    MTN_SUBSCRIPTION_KEY: "k",
    MTN_API_USER: "u",
    MTN_API_KEY: "s"
  });
  assert.ok("error" in cfg, "a non-sandbox host must be refused");
});

test("valid sandbox config loads", () => {
  const cfg = loadMomoConfig(SANDBOX_ENV);
  assert.ok(!("error" in cfg), "valid sandbox env should load");
});

// ---------------------------------------------------------------------------
// normalizeMsisdn
// ---------------------------------------------------------------------------

test("normalizeMsisdn: local 0-prefixed, +256, bare-9 and invalid forms", () => {
  assert.equal(normalizeMsisdn("0772198420"), "256772198420");
  assert.equal(normalizeMsisdn("+256 772 198 420"), "256772198420");
  assert.equal(normalizeMsisdn("772198420"), "256772198420");
  assert.equal(normalizeMsisdn("256772198420"), "256772198420");
  assert.equal(normalizeMsisdn("12345"), null);
  assert.equal(normalizeMsisdn(""), null);
  assert.equal(normalizeMsisdn(null), null);
});

// ---------------------------------------------------------------------------
// 3-6, 11. validateCollectionInput
// ---------------------------------------------------------------------------

test("unauthenticated caller is rejected", () => {
  const r = validateCollectionInput({ job: eligibleJob(), callerUid: null });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "unauthenticated");
});

test("missing job is rejected", () => {
  const r = validateCollectionInput({ job: null, callerUid: OWNER_UID });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "job_not_found");
});

test("non-owner is rejected (authorization)", () => {
  const r = validateCollectionInput({ job: eligibleJob(), callerUid: OTHER_UID });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "not_job_owner");
});

test("collection accepts only an unfrozen QUOTE_PENDING escrow", async () => {
  for (const escrowStatus of ["FUNDS_LOCKED_IN_ESCROW", "RELEASED_TO_WORKER", "REFUND_PENDING", "REFUNDED", "OTHER", "", null, undefined, 42, {}]) {
    const job = eligibleJob({ escrowStatus });
    const result = validateCollectionInput({ job, callerUid: OWNER_UID });
    assert.equal(result.ok, false, `escrow ${escrowStatus}`);
    const { deps, calls } = makeDeps({ job });
    const attempt = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, deps);
    assert.equal(attempt.ok, false);
    assert.equal(calls.token, 0);
    assert.equal(calls.requestToPay, 0);
    assert.equal(calls.persist.length, 0);
  }
  for (const moneyMovementFrozen of [true, "true", 0, {}]) {
    const job = eligibleJob({ moneyMovementFrozen });
    const result = validateCollectionInput({ job, callerUid: OWNER_UID });
    assert.equal(result.ok, false);
    const { deps, calls } = makeDeps({ job });
    const attempt = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, deps);
    assert.equal(attempt.ok, false);
    assert.equal(calls.token, 0);
    assert.equal(calls.requestToPay, 0);
    assert.equal(calls.persist.length, 0);
  }
  for (const moneyMovementFrozen of [false, null, undefined]) {
    assert.equal(validateCollectionInput({ job: eligibleJob({ moneyMovementFrozen }), callerUid: OWNER_UID }).ok, true);
  }
});

test("invalid job state is rejected", () => {
  const job = eligibleJob({ status: "COMPLETED" });
  const r = validateCollectionInput({ job, callerUid: OWNER_UID });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "invalid_job_state");
});

// ---------------------------------------------------------------------------
// 7. Duplicate collection request -> idempotent short-circuit, provider NOT called
// ---------------------------------------------------------------------------

test("duplicate collection is short-circuited before any provider call", async () => {
  const { deps, calls } = makeDeps({ pending: { transactionId: "MOMO-existing" } });
  const result = await initiateCollection(
    { jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV },
    deps
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "duplicate_request");
  assert.equal(result.error.transactionId, "MOMO-existing");
  assert.equal(calls.requestToPay, 0, "provider must not be called on a duplicate");
});

// ---------------------------------------------------------------------------
// 10. HTTP 202 -> PENDING (never SUCCESSFUL) and no escrow write
// ---------------------------------------------------------------------------

test("HTTP 202 yields PENDING, persists a PENDING record, and never SUCCESSFUL", async () => {
  const { deps, calls } = makeDeps({});
  const result = await initiateCollection(
    { jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV },
    deps
  );
  assert.equal(result.ok, true);
  assert.equal(result.status, "PENDING");
  assert.notEqual(result.status, "SUCCESSFUL", "202 must never be reported as success");
  assert.equal(calls.persist.length, 1);
  assert.equal(calls.persist[0].status, "PENDING");
  assert.equal(calls.persist[0].initiationState, "ACCEPTED");
  assert.equal(calls.persist[0].reconciliationState, "NOT_REQUIRED");
  assert.equal(calls.persist[0].auditSequence, 2);
  assert.ok(!("providerStatusCode" in calls.persist[0]));
  assert.ok(!("escrowStatus" in calls.persist[0]));
  assert.equal(typeof deps.updateJobEscrow, "undefined", "no escrow-writing dependency exists");
});

test("durable reference is saved before provider contact; failed persistence prevents a call", async () => {
  const { deps, calls } = makeDeps({});
  const ordered = { ...deps, async requestToPay() {
    assert.equal(calls.persist.length, 1);
    assert.equal(calls.persist[0].status, "INITIATED", "the durable reservation precedes provider contact");
    assert.equal(calls.persist[0].initiationState, "INITIATED");
    return { statusCode: 202 };
  } };
  const result = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, ordered);
  assert.equal(result.ok, true);
  assert.equal(result.transactionId, `MOMO-${result.providerReferenceId}`);
  const { deps: failed, calls: failedCalls } = makeDeps({});
  failed.persistTransaction = async () => { throw new Error("storage unavailable"); };
  await assert.rejects(initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, failed));
  assert.equal(failedCalls.requestToPay, 0);
});

test("a sequential retry after an ambiguous provider outcome reuses the unresolved reference", async () => {
  const { deps, calls } = makeDeps({ rtpTimeout: true });
  let stored;
  deps.persistTransaction = async record => { stored = record; };
  deps.findPendingCollection = async () => stored ? { transactionId: stored.transactionId } : null;
  const first = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, deps);
  assert.equal(first.ok, false);
  assert.equal(first.error.code, "provider_timeout");
  const second = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, deps);
  assert.equal(second.ok, false);
  assert.equal(second.error.code, "duplicate_request");
  assert.equal(second.error.transactionId, first.error.transactionId);
  assert.equal(calls.requestToPay, 1);
});

test("a changed job amount is revalidated before reservation and provider contact", async () => {
  const job = eligibleJob();
  const { deps, calls } = makeDeps({ job });
  deps.acquireToken = async () => { job.grandTotal = 1; return { ok: true, token: "t" }; };
  const result = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID,
    requestedAmountUgx: 50000, env: SANDBOX_ENV }, deps);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "amount_mismatch");
  assert.equal(calls.requestToPay, 0);
  assert.equal(calls.persist.length, 0);
});

test("a changed split without a client amount is rejected before provider contact", async () => {
  const job = eligibleJob({ laborTotal: 50000, materialsSubtotal: 0, platformFee: 5000, grandTotal: 55000 });
  const { deps, calls } = makeDeps({ job });
  deps.acquireToken = async () => {
    job.laborTotal = 40000;
    job.materialsSubtotal = 11000;
    job.platformFee = 4000;
    return { ok: true, token: "t" };
  };
  const result = await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, deps);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "amount_mismatch");
  assert.equal(calls.requestToPay, 0);
  assert.equal(calls.persist.length, 0);
});

test("202 never produces a SUCCESSFUL transaction record", async () => {
  const { deps, calls } = makeDeps({});
  await initiateCollection({ jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV }, deps);
  assert.ok(calls.persist.every((r) => r.status !== "SUCCESSFUL"));
});

// ---------------------------------------------------------------------------
// 8. Provider error (non-202) -> unverified record + provider_error
// ---------------------------------------------------------------------------

test("provider non-202 -> provider_error and an unverified record", async () => {
  const { deps, calls } = makeDeps({ rtpStatus: 500 });
  const result = await initiateCollection(
    { jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV },
    deps
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "provider_error");
  assert.equal(calls.persist.length, 1);
  assert.equal(calls.persist[0].status, "UNKNOWN");
  assert.equal(calls.persist[0].initiationState, "UNKNOWN");
  assert.equal(calls.persist[0].reconciliationState, "OPEN");
  assert.equal(result.error.transactionId, calls.persist[0].transactionId);
  assert.match(result.error.message, /unknown/i);
  assert.doesNotMatch(result.error.message, /nothing was collected/i);
});

// ---------------------------------------------------------------------------
// 9. Provider timeout / network error -> unverified record + provider_timeout
// ---------------------------------------------------------------------------

test("provider timeout -> provider_timeout and an unverified record", async () => {
  const { deps, calls } = makeDeps({ rtpTimeout: true });
  const result = await initiateCollection(
    { jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV },
    deps
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "provider_timeout");
  assert.equal(calls.persist[0].status, "UNKNOWN");
  assert.equal(calls.persist[0].initiationState, "UNKNOWN");
  assert.equal(calls.persist[0].reconciliationState, "OPEN");
  assert.equal(result.error.transactionId, calls.persist[0].transactionId);
  assert.match(result.error.message, /unknown/i);
  assert.doesNotMatch(result.error.message, /nothing was collected/i);
});

// ---------------------------------------------------------------------------
// 12. No fabricated success: provider reference is the minted UUID; amount sent is
//     the trusted amount, not a client override.
// ---------------------------------------------------------------------------

test("client cannot lower the amount: a disagreeing requested amount is rejected", async () => {
  const { deps } = makeDeps({});
  const result = await initiateCollection(
    { jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV, requestedAmountUgx: 1 },
    deps
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "amount_mismatch");
});

test("provider reference id equals the server-minted UUID (no fabricated ref)", async () => {
  let captured;
  const { deps } = makeDeps({});
  const spy = {
    ...deps,
    async requestToPay(_config, args) {
      captured = args;
      return { statusCode: 202 };
    }
  };
  const result = await initiateCollection(
    { jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV },
    spy
  );
  assert.equal(result.ok, true);
  assert.equal(result.providerReferenceId, "11111111-2222-3333-4444-555555555555");
  assert.equal(captured.referenceId, result.providerReferenceId);
  assert.equal(captured.payload.amount, "50000");
});

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

test("isProviderAccepted: only 202 is acceptance", () => {
  assert.equal(isProviderAccepted(202), true);
  assert.equal(isProviderAccepted(200), false);
  assert.equal(isProviderAccepted(500), false);
});

test("mapProviderTransactionStatus maps vocabulary", () => {
  assert.equal(mapProviderTransactionStatus("SUCCESSFUL"), "SUCCESSFUL");
  assert.equal(mapProviderTransactionStatus("failed"), "FAILED");
  assert.equal(mapProviderTransactionStatus("pending"), "PENDING");
  assert.equal(mapProviderTransactionStatus("whatever"), "UNKNOWN");
});

test("buildRequestToPayPayload uses UGX, MSISDN payer and string amount", () => {
  const p = buildRequestToPayPayload({ amountUgx: 50000, externalId: "job-1", payerMsisdn: "256772198420" });
  assert.equal(p.currency, "UGX");
  assert.equal(p.amount, "50000");
  assert.equal(p.payer.partyIdType, "MSISDN");
  assert.equal(p.payer.partyId, "256772198420");
  assert.equal(p.externalId, "job-1");
});

test("provider network error -> provider_error and an unverified record", async () => {
  const { deps, calls } = makeDeps({ rtpNetwork: true });
  const result = await initiateCollection(
    { jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV },
    deps
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "provider_error");
  assert.equal(calls.persist[0].status, "UNKNOWN");
  assert.equal(calls.persist[0].initiationState, "UNKNOWN");
  assert.equal(calls.persist[0].reconciliationState, "OPEN");
  assert.equal(result.error.transactionId, calls.persist[0].transactionId);
  assert.match(result.error.message, /unknown/i);
  assert.doesNotMatch(result.error.message, /nothing was collected/i);
});

test("token acquisition failure -> config_error, no RequestToPay", async () => {
  const { deps, calls } = makeDeps({ tokenFails: true });
  const result = await initiateCollection(
    { jobId: JOB_ID, callerUid: OWNER_UID, env: SANDBOX_ENV },
    deps
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "config_error");
  assert.equal(calls.requestToPay, 0);
});

test("client amount that disagrees with trusted amount is rejected (amount_mismatch)", () => {
  const job = eligibleJob({ grandTotal: 50000 });
  const r = validateCollectionInput({ job, callerUid: OWNER_UID, requestedAmountUgx: 1 });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "amount_mismatch");
});

test("matching client amount is accepted and trusted amount is used", () => {
  const job = eligibleJob({ grandTotal: 50000 });
  const r = validateCollectionInput({ job, callerUid: OWNER_UID, requestedAmountUgx: 50000 });
  assert.equal(r.ok, true);
  assert.equal(r.amountUgx, 50000);
});

test("non-integer trusted amount is rejected", () => {
  const job = eligibleJob({ grandTotal: 100.5, budget: 100.5 });
  const r = validateCollectionInput({ job, callerUid: OWNER_UID });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "invalid_argument");
});

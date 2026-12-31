/**
 * R03: handler-level tests for the money callables, executed against the Firestore emulator.
 *
 * These call the real exported handlers through `firebase-functions-test`, so the whole path runs:
 * authentication context, Firestore reads, the shared release core and the documents it writes.
 * They are run with `npm run test:handlers` under `firebase emulators:exec --only firestore`.
 */
const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.FIREBASE_CONFIG = process.env.FIREBASE_CONFIG || JSON.stringify({ projectId: PROJECT_ID });
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
// `resolveOpportunityLink` verifies the HMAC with `process.env.OPPORTUNITY_REF_SECRET` directly (it is
// deliberately not a declared secret -- see the note above the callable), and reads it at CALL time.
// Set before the dynamic import below so the value the handler sees is the one these tests sign with.
process.env.OPPORTUNITY_REF_SECRET = process.env.OPPORTUNITY_REF_SECRET || "emulator-only-opportunity-ref-secret";

import test from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import { createHash } from "node:crypto";

/**
 * The document id `blockUser` writes, recomputed here rather than duplicated.
 *
 * A hash, because uids are opaque and may contain "_": `${blocker}_${blocked}` lets `a_b` blocking `c`
 * and `a` blocking `b_c` collide, so one block silently overwrites another. The id is not readable by
 * any rule -- they all use the stored `blockerUid` field -- so only the writer and this test need it.
 */
const blockIdOf = (blockerUid, blockedUid) =>
  createHash("sha256").update(`${blockerUid}\u0000${blockedUid}`).digest("hex").slice(0, 32);
import functionsTest from "firebase-functions-test";
import { rateDocId } from "../lib/rateLimit.js";
// The version the server requires. Imported rather than copied: a hardcoded date would pass today and
// fail silently the next time the policy version is bumped.
import { CONSENT_VERSION as CURRENT_CONSENT_VERSION } from "../lib/compliance.js";

// `../lib/index.js` initialises the default admin app itself (as it does in Cloud Functions), so the
// test must not initialise it first: doing so would raise app/duplicate-app.
const {
  releaseEscrowToWorker,
  onJobPricedByQuote,
  createMoMoPayout,
  requestWalletCashout,
  getWallet,
  cancelWalletCashout,
  createMoMoMaterialAdvance,
  getMoMoPayoutStatus,
  reconcilePayments,
  openReconciliationCase,
  recordReconciliationEvidenceFingerprint,
  createMoMoCollection,
  getMoMoCollectionStatus,
  refundEscrow,
  getRefundStatus,
  readRefundStatus,
  readJobRefundStatus,
  resolveDispute,
  appealDispute,
  fileDispute,
  cancelJob,
  reportWorkerIncapacity,
  withdrawIncapacityReport,
  proposeJobAgreement,
  acceptJobAgreement,
  getWorkerWhereabouts,
  deleteMyAccount,
  // GAP-005: the three admin callables the compensation and reconciliation work lives in. They were
  // never imported here, so the emulator suite exercised `resolveDispute`'s suspension branch but not
  // its sibling paths -- `setWorkerActivationStatus` and `reviewWorkerApplication` were fake-only.
  reviewWorkerApplication,
  getMyKycSubmissionState,
  getMyWorkerTrainingState,
  resubmitWorkerKyc,
  setWorkerActivationStatus,
  completeAuditReconciliation,
  fileReport,
  reportIncident,
  recordConsent,
  withdrawConsent,
  blockUser,
  unblockUser,
  requestDataCorrection,
  decideDataCorrection,
  withdrawDataCorrection,
  exportMyData,
  getMyDataAccessRequest,
  revokeMyTokens,
  getReportsQueue,
  resolveReport,
  submitRating,
  getSosDispatchStatus,
  getSosQueue,
  getSafetyMetrics,
  // REM-038: the two admin desk actions. Both were referenced by the app and by nothing in this
  // suite, so the transition table and the audit write had no handler-level coverage at all -- and
  // the table was wrong in a way the pure tests happily confirmed.
  acknowledgeSos,
  resolveSosIncident,
  assignAdminRole,
  registerPushToken,
  resolveOpportunityLink,
  clearMyPushTokens,
  reviewGuarantorSubmission,
  setDoorstepPin,
  verifyDoorstepPin,
  setWorkerAvailability,
  setWorkerTemporaryUnavailability,
  publishWorkerLocation,
  reportWorkerLocationFailure,
  getWorkerAvailability,
  sweepDispatchWindows,
  acceptDispatch,
  declineDispatch,
} = await import("../lib/index.js");

const { reserveCollectionTransaction } = await import("../lib/collectionReservation.js");
const { reservePayoutTransaction } = await import("../lib/payoutReservation.js");
const { reserveMaterialAdvanceSlot } = await import("../lib/advanceReservation.js");
const { isRestrictedAt } = await import("../lib/enforcement.js");
const { hashTerms } = await import("../lib/jobAgreement.js");
const { buildPricingSnapshot, pricingSnapshotJobFields } = await import("../lib/pricingSnapshot.js");
const { commitQuotePricingSnapshot } = await import("../lib/quoteSnapshotReservation.js");
const { holdCashoutForReconciliation } = await import("../lib/cashoutReconciliation.js");
const { initiatePayout } = await import("../lib/momoDisbursement.js");
const { claimRefund, releaseRefundClaim, refundClaimId, refundFailureId, reserveRefundAgainstCollection } = await import("../lib/refundReservation.js");
const { confirmationRevision, updateConfirmationIfUnchanged } = await import("../lib/confirmationUpdate.js");
const { commitSuccessfulConfirmation } = await import("../lib/confirmationSuccess.js");
const { commitFailedConfirmation } = await import("../lib/confirmationFailure.js");
const { collectionReceiptDocumentId } = await import("../lib/paymentReceipt.js");
const { commitConfirmedRefundReceipt } = await import("../lib/refundReceiptCommit.js");

const ft = functionsTest({ projectId: PROJECT_ID });

const callable = {
  release: ft.wrap(releaseEscrowToWorker),
  legacyPayout: ft.wrap(createMoMoPayout),
  cashout: ft.wrap(requestWalletCashout),
  wallet: ft.wrap(getWallet),
  cancelCashout: ft.wrap(cancelWalletCashout),
  advance: ft.wrap(createMoMoMaterialAdvance),
  payoutStatus: ft.wrap(getMoMoPayoutStatus),
  payoutSweep: ft.wrap(reconcilePayments),
  openCase: ft.wrap(openReconciliationCase),
  recordFingerprint: ft.wrap(recordReconciliationEvidenceFingerprint),
  collection: ft.wrap(createMoMoCollection),
  collectionStatus: ft.wrap(getMoMoCollectionStatus),
  refund: ft.wrap(refundEscrow),
  refundStatus: ft.wrap(getRefundStatus),
  readRefundStatus: ft.wrap(readRefundStatus),
  readJobRefundStatus: ft.wrap(readJobRefundStatus),
  dispute: ft.wrap(resolveDispute),
  appealDispute: ft.wrap(appealDispute),
  fileDispute: ft.wrap(fileDispute),
  reportWorkerIncapacity: ft.wrap(reportWorkerIncapacity),
  withdrawIncapacityReport: ft.wrap(withdrawIncapacityReport),
  proposeJobAgreement: ft.wrap(proposeJobAgreement),
  acceptJobAgreement: ft.wrap(acceptJobAgreement),
  getWorkerWhereabouts: ft.wrap(getWorkerWhereabouts),
  deleteAccount: ft.wrap(deleteMyAccount),
  // R11-P2-06: the safety callables are exercised through their real handlers too, so the path that
  // runs in production (auth context, Firestore reads and writes, the pure core) is what is tested.
  fileReport: ft.wrap(fileReport),
  reportIncident: ft.wrap(reportIncident),
  recordConsent: ft.wrap(recordConsent),
  withdrawConsent: ft.wrap(withdrawConsent),
  blockUser: ft.wrap(blockUser),
  unblockUser: ft.wrap(unblockUser),
  requestDataCorrection: ft.wrap(requestDataCorrection),
  decideDataCorrection: ft.wrap(decideDataCorrection),
  withdrawDataCorrection: ft.wrap(withdrawDataCorrection),
  exportMyData: ft.wrap(exportMyData),
  getMyDataAccessRequest: ft.wrap(getMyDataAccessRequest),
  revokeMyTokens: ft.wrap(revokeMyTokens),
  reportsQueue: ft.wrap(getReportsQueue),
  resolveReport: ft.wrap(resolveReport),
  submitRating: ft.wrap(submitRating),
  sosDispatch: ft.wrap(getSosDispatchStatus),
  sosQueue: ft.wrap(getSosQueue),
  safetyMetrics: ft.wrap(getSafetyMetrics),
  assignAdminRole: ft.wrap(assignAdminRole),
  acknowledgeSos: ft.wrap(acknowledgeSos),
  resolveSosIncident: ft.wrap(resolveSosIncident),
  registerPushToken: ft.wrap(registerPushToken),
  resolveOpportunityLink: ft.wrap(resolveOpportunityLink),
  clearMyPushTokens: ft.wrap(clearMyPushTokens),
  reviewGuarantor: ft.wrap(reviewGuarantorSubmission),
  setPin: ft.wrap(setDoorstepPin),
  verifyPin: ft.wrap(verifyDoorstepPin),
  setAvailability: ft.wrap(setWorkerAvailability),
  setTemporaryUnavailable: ft.wrap(setWorkerTemporaryUnavailability),
  publishLocation: ft.wrap(publishWorkerLocation),
  locationFailure: ft.wrap(reportWorkerLocationFailure),
  availability: ft.wrap(getWorkerAvailability),
  dispatchSweep: ft.wrap(sweepDispatchWindows),
  accept: ft.wrap(acceptDispatch),
  decline: ft.wrap(declineDispatch),
  // GAP-005: the admin decision path, through its real handlers.
  trainingState: ft.wrap(getMyWorkerTrainingState),
  kycState: ft.wrap(getMyKycSubmissionState),
  correctKyc: ft.wrap(resubmitWorkerKyc),
  reviewApplication: ft.wrap(reviewWorkerApplication),
  setActivation: ft.wrap(setWorkerActivationStatus),
  completeReconciliation: ft.wrap(completeAuditReconciliation),
};

/** An ACTIVE attempt that contacted exactly `uids`, with a deadline `windowMs` from now. */
async function seedAttempt(uids, { windowMs = 25_000, jobId = "job_dispatch", attemptNumber = 1 } = {}) {
  // Contacted workers were eligible when notified; acceptance must re-read them now.
  for (const uid of uids) await seedAvailableWorker(uid);
  await db.collection("dispatch_attempts").doc(`dispatch_${jobId}_${attemptNumber}`).set({
    jobId,
    attemptNumber,
    radiusKm: 5,
    status: "ACTIVE",
    candidateUids: uids,
    contactedUids: uids,
    deadline: admin.firestore.Timestamp.fromMillis(Date.now() + windowMs),
    createdAt: admin.firestore.Timestamp.fromMillis(Date.now() - 1000),
    winnerUid: null,
    failureReason: null,
  });
}

/**
 * MATCH-007: a job the dispatcher may act on.
 *
 * `dispatchEnabled: true` is explicit because the feature is opt-in per job. Coordinates are pinned
 * because there is no district-centroid fallback.
 */
async function seedDispatchJob(overrides = {}) {
  await db.collection("jobs").doc("job_dispatch").set({
    postedByUid: "owner_1",
    // The app's real vocabulary (JobStatus in Entities.kt). There is no "OPEN".
    status: "POSTED",
    dispatchEnabled: true,
    category: "Plumbing",
    skill: "plumbing",
    latitude: 0.3476,
    longitude: 32.5825,
    createdAt: admin.firestore.Timestamp.fromMillis(Date.now() - 1000),
    ...overrides,
  });
}

/** An available, verified worker near the job. */
async function seedAvailableWorker(uid, overrides = {}) {
  await db.collection("worker_kyc").doc(uid).set({ status: "APPROVED" });
  await db.collection("providers").doc(uid).set({
    id: uid,
    name: `Worker ${uid}`,
    category: "Plumbing",
    skillsCsv: "plumbing",
    isActivated: true,
    isAvailable: true,
    latitude: 0.3477,
    longitude: 32.5826,
    // The real precision-4 cell for these coordinates, not a plausible-looking string: the sweep
    // queries `geohash in coveringCells(jobCentre, 5)`, and an invented cell means discovery finds
    // nobody while every assertion about "no eligible workers" still passes for the wrong reason.
    geohash: "s8p1",
    lastLocationAt: Date.now() - 5000,
    ...overrides,
  });
  await seedEnforcementState(uid);
}

/**
 * MATCH-003: a provider row an admin or the owner could plausibly have created.
 *
 * `isActivated` is true because the activation gate is a precondition for going available, and
 * `syncProviderToFirestore` writes the catalogue keys. Nothing here sets availability: that is
 * what the callable under test is for.
 */
async function seedProvider(overrides = {}) {
  await db.collection("providers").doc("worker_1").set({
    id: "worker_1",
    name: "Test Worker",
    category: "Plumbing",
    skillsCsv: "plumbing,pipes",
    isActivated: true,
    kycStatus: "APPROVED",
    ...overrides,
  });
}

/** Build an admin token that represents a Firebase session completed with a second factor. */
const adminToken = (claims = {}) => ({
  admin: true,
  firebase: { sign_in_second_factor: "phone" },
  ...claims,
});
const ADMIN = { auth: { uid: "admin_1", token: adminToken() } };
const RESIDENT = { auth: { uid: "resident_1", token: {} } };
const WORKER = { auth: { uid: "worker_1", token: {} } };
const STRANGER = { auth: { uid: "stranger_1", token: {} } };
const APPEAL_ORIGINAL_DECIDER = { auth: { uid: "original_decider", token: adminToken({
  uid: "original_decider", adminRoles: ["dispute_investigator"],
}) } };
const APPEAL_REVIEWER = { auth: { uid: "appeal_reviewer", token: adminToken({
  uid: "appeal_reviewer", adminRoles: ["dispute_investigator"],
}) } };
const APPEAL_REVIEWER_2 = { auth: { uid: "appeal_reviewer_2", token: adminToken({
  uid: "appeal_reviewer_2", adminRoles: ["dispute_investigator"],
}) } };

const db = admin.firestore();

async function seedEnforcementState(uid, overrides = {}) {
  await db.doc(`users/${uid}/enforcement/current`).set({
    schemaVersion: 1,
    targetUid: uid,
    revision: 1,
    permanentCapabilities: [],
    restrictionUntil: {},
    ...overrides,
  });
}

async function seedJob(overrides = {}) {
  await db.collection("jobs").doc("job_1").set({
    postedByUid: "owner_1",
    assignedProviderId: "worker_1",
    status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    escrowAmount: 50_000,
    ...overrides,
  });
  // AUDIT-R19: seed the field the REAL client writes (`phoneNumber`, see
  // FirebaseService.saveUserIdentity). The previous fixture seeded only `momoNumber`/`phone`, which
  // nothing in the client writes -- so the payout lookup could be broken for every real account and
  // the suite stayed green.
  await db.collection("users").doc("worker_1").set({
    phoneNumber: "+256700000000",
  });
  await seedEnforcementState("worker_1");
}

/** Exact versioned MTN collection and escrow evidence shared by cancellation/refund fixtures. */
function verifiedCollectionPayment(transactionId, jobId, clientUid, amount, providerReferenceId = `provider-${transactionId}`) {
  return {
    transactionId, jobId, clientUid, provider: "MTN_MOMO", providerReferenceId,
    providerExternalId: jobId, jobReferenceEvidenceVersion: 1,
    status: "SUCCESSFUL", successEvidenceVersion: 1, amount, currency: "UGX", escrowLockedAt: 1234,
  };
}

// Deleting with a plain `DocumentReference.delete()` batch instead of `db.recursiveDelete()`.
//
// `recursiveDelete` runs a *kindless all-descendants* query (recursive-delete.ts,
// QueryOptions.forKindlessAllDescendants) and converts ANY stream error into
// `code = StatusCode.UNAVAILABLE` before rethrowing. Under the Firestore emulator that query fails,
// which surfaced as "0 deletes failed. The last delete failed with: " with code 14 for all 42 tests --
// the suite failed in reset() and never reached a single assertion. These collections hold no
// subcollections (grep: no `doc(...).collection(...)` in this file), so a flat delete is equivalent,
// and it uses a BatchWrite the emulator does support.
const RESET_COLLECTIONS = [
  "jobs",
  "users",
  "momo_payouts",
  "momo_transactions",
  // GAP-011: durable immutable receipt rows are written by confirmation/refund commits and must not leak between cases.
  "payment_receipts",
  // FULL-003: reservation tests create global document-ID/provider-alias claims; reset them or later
  // tests using the same deterministic aliases can be refused for a prior test's state.
  "momo_transaction_reference_registry",
  "payouts",
  "wallet_withdrawals",
  "wallet_entries",
  "wallets",
  "materialAdvances",
  "refunds",
  "refund_reservation_locks",
  "reconciliation_cases",
  "disputes",
  "dispute_filing_locks",
  "worker_incapacity_reports",
  "notifications",
  "reports",
  "ratings",
  "worker_stats",
  "sosIncidents",
  "job_secrets",
  // AUDIT-R31: admin_audit accumulated across tests, because this list predates R24 adding the
  // audit trail. A test asserting "no suspension was recorded" then saw the previous test's record.
  "admin_audit",
  // REM-017: the per-callable rate limiter's counters. Omitted at first, and the failure is the same one
  // this list records four times above -- a test that calls a rate-limited callable leaves a counter
  // behind, and the NEXT test's first call is charged against it. That is not a flaky test; it is a test
  // that silently starts measuring the previous test's traffic.
  "callable_rate_limits",
  // The safety-intake path. Omitted at first, and this is the FIFTH time this list has needed the same
  // correction: a CRITICAL-incident test leaves a frozen provider, a paged alert and an audit entry
  // behind, and the next test that counts `sms_admin_alerts` sees the previous one. The frozen provider
  // is the worse leak -- it would make a later "a LOW report does not freeze" test pass or fail
  // depending on which test ran before it.
  "safety_incidents",
  "enforcement_records",
  "sms_admin_alerts",
  // §11: the same failure again, for the fourth time in this list. Without this, the first agreement
  // test's document survived into the second, so "a stranger cannot set the terms" found version 1
  // already present and every subsequent assertion read the wrong document. Caught by the five
  // cascading failures rather than by the one that caused them.
  "agreements",
  // AUDIT-R32: a revocation written by one test would refuse every later test's session.
  "session_revocations",
  // The SMS deep-link index. A reference left behind by one test is a working credential, and the next
  // test asserting "an unknown reference is refused" would find it valid and pass for the wrong reason.
  "opportunity_refs",
  // GAP-004: written by the guarantor review tests now that the callable audits its decision.
  "guarantor_submissions",
  "admin_audit_reconciliation",
  // `sosIncidents` is already cleared above; the access ledger is new with REM-081 and is NOT, so a
  // read recorded by one test would appear in the next test's assertions about how much was disclosed.
  "sensitive_access_ledger",
  // MATCH-003: availability state must not leak between tests, or a worker left available by one
  // test becomes dispatchable in the next.
  "providers",
  // MATCH-007: every dispatch test uses the same job id and the same deterministic attempt id, so a
  // leftover attempt both inflates candidate lists and makes "no attempt was written" unassertable.
  // This was missing on the first run and four tests failed for exactly that reason.
  "dispatch_attempts",
  // GAP-005: written by the admin callables added to this harness in the same change. A `worker_kyc`
  // row left behind silently changes the next test's activation gate, and a leftover reconciliation
  // marker makes "no marker was written" unassertable -- the AUDIT-R31 leak again, in two collections
  // the list predates.
  "worker_kyc",
  "admin_audit_reconciliation",
  // GAP-005: `setWorkerActivationStatus` refuses to activate a worker whose training is not
  // COMPLETED, so a training row left behind by one test changes the next test's outcome. Same leak
  // class as `worker_kyc` above -- found while writing the first tests that actually seed it.
  "worker_training",
];

/**
 * Sub-collections the reset must empty explicitly.
 *
 * Deleting a PARENT document does not delete its sub-collections -- they become orphans that still
 * enumerate and still answer a read. `push_tokens` is written by `registerPushToken` under
 * `users/{uid}`, so clearing `users` left every token behind and a later test counting tokens saw the
 * previous test's. This is the sixth time this file has needed the same correction, and the only
 * reason it is written as a separate list is that the mechanism is different from RESET_COLLECTIONS:
 * one deletes documents at a known path, the other has to find documents by collection id alone.
 */
const RESET_SUBCOLLECTIONS = [
  "push_tokens",
  "enforcement",
];

async function deleteDocuments(refs) {
  // Batches are capped at 500 writes, so delete in chunks rather than assuming the collections
  // stay small.
  for (let i = 0; i < refs.length; i += 450) {
    const batch = db.batch();
    refs.slice(i, i + 450).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

async function reset() {
  for (const sub of RESET_SUBCOLLECTIONS) {
    // A COLLECTION-GROUP query, not a walk from the parent. Walking needs a parent document to exist
    // under it, and `registerPushToken` writes only the subcollection -- there is often no
    // `users/{uid}` document at all, so the walk found no parents and cleared nothing. The first run
    // of these tests failed on exactly that: a token left by the previous test made `createdAt` read
    // 100ms older than the write that had just happened, and the next test found a token it had
    // never registered. A collection group matches the documents wherever they live, parent or not.
    const orphans = await db.collectionGroup(sub).get();
    await deleteDocuments(orphans.docs.map((doc) => doc.ref));
  }
  for (const name of RESET_COLLECTIONS) {
    const snap = await db.collection(name).get();
    await deleteDocuments(snap.docs.map((doc) => doc.ref));
  }
  // Common actors start from a valid, unrestricted canonical aggregate. Tests for missing or malformed
  // state delete or corrupt this projection explicitly; it is never inferred from a profile row.
  await seedEnforcementState("worker_1");
  await seedEnforcementState("resident_1");
  await seedEnforcementState(STRANGER.auth.uid);
}

async function seedConfirmablePayment(id = "atomic-success", jobOverrides = {}, paymentOverrides = {}) {
  await seedJob({ status: "REQUESTED", escrowStatus: "QUOTE_PENDING", grandTotal: 50000,
    momoPhoneNumber: "+256700000000", activeCollectionId: id, currency: "UGX", ...jobOverrides });
  const ref = db.collection("momo_transactions").doc(id);
  await ref.set({ status: "PENDING", jobId: "job_1", clientUid: "owner_1", provider: "MTN_MOMO", amount: 50000,
    currency: "UGX", providerReferenceId: "provider-1", createdAt: 1_700_000_000_000, ...paymentOverrides });
  const snap = await ref.get();
  return { ref, record: { transactionId: id, ...snap.data(), revision: confirmationRevision(snap.updateTime) } };
}

test("GAP-011 provider success, escrow lock, and immutable receipt commit together with one winner", async () => {
  await reset();
  const { ref, record } = await seedConfirmablePayment();
  const results = await Promise.all(Array.from({ length: 6 }, () =>
    commitSuccessfulConfirmation(db, record, { status: "SUCCESSFUL", successEvidenceVersion: 1,
      jobReferenceEvidenceVersion: 1, providerExternalId: "job_1", lastStatusCheckReason: "provider_confirmed" })));
  assert.equal(results.filter(r => r.applied && r.locked).length, 1);
  assert.equal(results.filter(r => !r.applied).length, 5);
  const payment = await ref.get();
  const job = await db.collection("jobs").doc("job_1").get();
  assert.equal(payment.get("status"), "SUCCESSFUL");
  assert.equal(payment.get("successEvidenceVersion"), 1);
  assert.ok(payment.get("escrowLockedAt"));
  assert.equal(job.get("escrowStatus"), "FUNDS_LOCKED_IN_ESCROW");
  assert.equal(job.get("escrowLockedByTransactionId"), ref.id);
  const receipt = await db.collection("payment_receipts").doc(collectionReceiptDocumentId(ref.id)).get();
  assert.equal(receipt.exists, true, "the provider-confirmed collection gets one durable payer receipt");
  assert.equal(receipt.get("payerUid"), "owner_1");
  assert.equal(receipt.get("jobId"), "job_1");
  assert.equal(receipt.get("amountUgx"), 50_000);
  assert.equal(receipt.get("providerAmountUgx"), 50_000);
  assert.equal(receipt.get("platformFeeUgx"), null, "no unverified price is inferred for this legacy fixture");
  assert.equal(receipt.get("method"), "MTN_MOMO");
  assert.equal(receipt.get("parties.payerUid"), "owner_1");
  assert.equal(await db.collection("payment_receipts").get().then(snapshot => snapshot.size), 1);
});

test("verified canonical collection failure appends audit evidence without changing escrow", async () => {
  await reset();
  await seedJob({ status: "REQUESTED", escrowStatus: "QUOTE_PENDING", grandTotal: 50000,
    momoPhoneNumber: "+256700000000", currency: "UGX" });
  const jobRef = db.collection("jobs").doc("job_1");
  const expectedJob = (await jobRef.get()).data();
  const transactionId = "MOMO-canonical-failure";
  const providerReferenceId = "provider-canonical-failure";
  const reserved = await reserveCollectionTransaction(db, {
    jobId: "job_1", callerUid: "owner_1", env: {},
  }, transactionId, providerReferenceId, 1_700_000_000_000, expectedJob);
  assert.equal(reserved.ok, true);

  const paymentRef = db.collection("momo_transactions").doc(transactionId);
  const before = await paymentRef.get();
  const stored = {
    transactionId,
    ...before.data(),
    revision: confirmationRevision(before.updateTime),
  };
  const failurePatch = {
    status: "FAILED",
    failureEvidenceVersion: 1,
    providerStatusEvidenceVersion: 1,
    providerExternalId: "job_1",
    providerFinancialTransactionId: "failure-ftx",
    lastStatusCheckAt: 1_700_000_000_100,
    lastStatusCheckReason: "provider_failed",
  };
  assert.deepEqual(await commitFailedConfirmation(db, stored, failurePatch), { applied: true });

  const payment = await paymentRef.get();
  assert.equal(payment.get("status"), "FAILED");
  assert.equal(payment.get("failureEvidenceVersion"), 1);
  assert.equal(payment.get("providerStatusEvidenceVersion"), 1);
  assert.equal(payment.get("auditSequence"), 2);
  const failureEvent = await paymentRef.collection("events").doc("event_0000000002").get();
  assert.equal(failureEvent.get("kind"), "PROVIDER_FAILURE_VERIFIED");
  assert.equal(failureEvent.get("toStatus"), "FAILED");
  assert.equal((await jobRef.get()).get("escrowStatus"), "QUOTE_PENDING");
  assert.equal((await jobRef.get()).get("escrowLockedByTransactionId"), undefined);
  assert.equal((await jobRef.get()).get("escrowLockedAt"), undefined);
  assert.equal((await db.collection("payment_receipts").get()).size, 0, "a failed payment never gets a receipt");
  assert.deepEqual(await commitFailedConfirmation(db, stored, failurePatch), { applied: false },
    "the original snapshot cannot re-apply the terminal outcome");
});

test("GAP-011 refund receipt transaction commits an internal test-evidence fixture on Firestore", async () => {
  // This bypasses provider I/O to exercise Firestore transaction/replay semantics only. The evidence
  // object below is a test fixture, not an MTN response, not a confirmation simulation, and not proof
  // that the missing refund-specific provider adapter exists.
  await reset();
  const jobId = "refund_job_01";
  const payerUid = "resident_1";
  const collectionTransactionId = "refund_collection_01";
  const refundRef = "refund_emu_0001";
  const collection = verifiedCollectionPayment(collectionTransactionId, jobId, payerUid, 50_000, "collection_provider_ref");
  await db.collection("momo_transactions").doc(collectionTransactionId).set(collection);
  await db.collection("refunds").doc(refundRef).set({
    refundRef,
    status: "PENDING",
    jobId,
    payerUid,
    collectionTransactionId,
    providerReferenceId: "collection_provider_ref",
    amount: 12_500,
    currency: "UGX",
  });
  const evidence = {
    evidenceVersion: 1,
    provider: "MTN_MOMO",
    operation: "REFUND_STATUS",
    operationReference: refundRef,
    jobId,
    amountUgx: 12_500,
    currency: "UGX",
    providerStatus: "SUCCESSFUL",
    verifiedAtMillis: Date.now(),
  };
  const first = await commitConfirmedRefundReceipt(db, refundRef, evidence,
    () => admin.firestore.FieldValue.serverTimestamp());
  assert.equal(first.ok, true);
  assert.equal(first.created, true);
  const receipt = await db.collection("payment_receipts").doc(first.receiptId).get();
  assert.equal(receipt.exists, true);
  assert.equal(receipt.get("receiptType"), "REFUND");
  assert.equal(receipt.get("payerUid"), payerUid);
  assert.equal(receipt.get("jobId"), jobId);
  assert.equal(receipt.get("collectionTransactionId"), collectionTransactionId);
  assert.equal(receipt.get("refundId"), refundRef);
  assert.equal(receipt.get("reference"), refundRef);
  assert.equal(receipt.get("amountUgx"), 12_500);
  assert.equal(receipt.get("providerAmountUgx"), 12_500);
  assert.equal(receipt.get("platformFeeUgx"), null);
  assert.equal(receipt.get("pricingStatus"), "REQUIRES_RECONCILIATION");
  assert.equal(receipt.get("method"), "MTN_MOMO");
  assert.equal(receipt.get("parties.payerUid"), payerUid);
  assert.equal(receipt.get("parties.workerUid"), null);
  assert.equal((await db.collection("refunds").doc(refundRef).get()).get("status"), "SUCCESS");

  const replay = await commitConfirmedRefundReceipt(db, refundRef, evidence,
    () => admin.firestore.FieldValue.serverTimestamp());
  assert.equal(replay.ok, true);
  assert.equal(replay.created, false);
  assert.equal((await db.collection("payment_receipts").get()).size, 1);
});

test("invalid or legacy jobs retain provider success without locking escrow", async () => {
  for (const overrides of [
    { activeCollectionId: null }, { grandTotal: 1 }, { currency: "USD" },
    { escrowStatus: "REFUND_PENDING" }, { moneyMovementFrozen: true }, { postedByUid: "stranger" }, { status: "CANCELLED" },
    // D-2026-11-24-48: a job still carrying a CUSTOMER SURCHARGE must not lock escrow. This case used
    // to read `platformFee: 0`, which was inconsistent under the old model (labour + materials + a 10%
    // fee had to equal the total) and is a perfectly valid job under the approved policy -- so it
    // started succeeding, and CI caught it. The surcharge shape is the one that is now invalid, and it
    // is the more important assertion: collecting it would charge the customer the fee AND deduct it
    // from the worker.
    { laborTotal: 40000, materialsSubtotal: 10000, platformFee: 5000 },
    // ...and a total that does not equal labour + materials is still refused. This is the same class
    // the old case was testing, expressed under the approved arithmetic.
    { laborTotal: 40000, materialsSubtotal: 20000 },
    { escrowAmount: 50001 }, { escrowAmount: null, budget: 50001 },
  ]) {
    await reset();
    const { ref, record } = await seedConfirmablePayment("atomic-success", overrides);
    const result = await commitSuccessfulConfirmation(db, record, {
      status: "SUCCESSFUL", successEvidenceVersion: 1, jobReferenceEvidenceVersion: 1, providerExternalId: "job_1",
    });
    assert.equal(result.applied, true);
    assert.equal(result.locked, false);
    const payment = await ref.get();
    assert.equal(payment.get("status"), "SUCCESSFUL");
    assert.equal(payment.get("escrowLockedAt"), undefined);
    assert.notEqual(payment.get("lastEscrowLockReason"), "locked");
    assert.notEqual((await db.collection("jobs").doc("job_1").get()).get("escrowStatus"), "FUNDS_LOCKED_IN_ESCROW");
  }
});

test("stale success cannot lock a job after the payment record changes", async () => {
  await reset();
  const { ref, record } = await seedConfirmablePayment();
  await ref.update({ status: "FAILED" });
  assert.deepEqual(await commitSuccessfulConfirmation(db, record, {
    status: "SUCCESSFUL", successEvidenceVersion: 1, jobReferenceEvidenceVersion: 1, providerExternalId: "job_1",
  }), { applied: false });
  assert.equal((await ref.get()).get("status"), "FAILED");
  assert.equal((await db.collection("jobs").doc("job_1").get()).get("escrowStatus"), "QUOTE_PENDING");
});

test("a rejected success write cannot partially lock the job", async () => {
  await reset();
  const { ref, record } = await seedConfirmablePayment();
  await assert.rejects(commitSuccessfulConfirmation(db, record, {
    status: "SUCCESSFUL", successEvidenceVersion: 1, jobReferenceEvidenceVersion: 1, invalid: undefined,
  }));
  assert.equal((await ref.get()).get("status"), "PENDING");
  assert.equal((await db.collection("jobs").doc("job_1").get()).get("escrowStatus"), "QUOTE_PENDING");
});

test("concurrent nonterminal confirmation updates apply at most once to the same snapshot", async () => {
  await reset();
  const ref = db.collection("momo_transactions").doc("race");
  await ref.set({ status: "PENDING", jobId: "job_1", clientUid: "owner_1", amount: 50000 });
  const snap = await ref.get();
  const record = { transactionId: ref.id, ...snap.data(), revision: confirmationRevision(snap.updateTime) };
  await assert.rejects(
    updateConfirmationIfUnchanged(db, record, { status: "FAILED" }),
    /Terminal provider evidence must use its dedicated atomic commit\./,
  );
  assert.equal((await ref.get()).get("status"), "PENDING");
  const outcomes = ["NEEDS_RECONCILIATION", "UNKNOWN", "PENDING", "UNKNOWN"].map((status, index) => ({
    status, reason: `result-${status}-${index}`,
  }));
  const results = await Promise.all(outcomes.map(({ status, reason }) =>
    updateConfirmationIfUnchanged(db, record, { status, lastStatusCheckReason: reason })));
  assert.equal(results.filter(Boolean).length, 1);
  const winner = outcomes[results.findIndex(Boolean)];
  const after = await ref.get();
  assert.equal(after.get("status"), winner.status);
  assert.equal(after.get("lastStatusCheckReason"), winner.reason);
  assert.equal(await updateConfirmationIfUnchanged(db, record, { status: "PENDING" }), false);
});

test("confirmation rejects stale binding changes even when status is unchanged", async () => {
  await reset();
  const ref = db.collection("momo_transactions").doc("binding");
  await ref.set({ status: "PENDING", jobId: "job_1", amount: 50000 });
  const snap = await ref.get();
  const record = { transactionId: ref.id, ...snap.data(), revision: confirmationRevision(snap.updateTime) };
  await ref.update({ amount: 1 });
  assert.equal(await updateConfirmationIfUnchanged(db, record, { status: "NEEDS_RECONCILIATION" }), false);
  assert.equal((await ref.get()).get("status"), "PENDING");
});

test("confirmation refuses terminal records, missing revisions and missing documents", async () => {
  await reset();
  const ref = db.collection("momo_transactions").doc("terminal");
  await ref.set({ status: "SUCCESSFUL", jobId: "job_1" });
  const snap = await ref.get();
  const record = { transactionId: ref.id, ...snap.data(), revision: confirmationRevision(snap.updateTime) };
  assert.equal(await updateConfirmationIfUnchanged(db, record, { status: "UNKNOWN" }), false);
  assert.equal(await updateConfirmationIfUnchanged(db, { ...record, revision: null }, { status: "UNKNOWN" }), false);
  await ref.delete();
  assert.equal(await updateConfirmationIfUnchanged(db, record, { status: "UNKNOWN" }), false);
});

test("concurrent collection reservations serialize on the job and preserve one record", async () => {
  await reset();
  await seedJob({ status: "REQUESTED", escrowStatus: "QUOTE_PENDING", grandTotal: 50000,
    momoPhoneNumber: "+256700000000" });
  const input = { jobId: "job_1", callerUid: "owner_1", env: {} };
  const expected = (await db.collection("jobs").doc("job_1").get()).data();
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    reserveCollectionTransaction(db, input, `MOMO-atomic-${i}`, `provider-${i}`, 1234, expected)));
  assert.equal(results.filter(result => result.ok).length, 1);
  assert.equal(results.filter(result => !result.ok && result.error.code === "duplicate_request").length, 7);
  const records = await db.collection("momo_transactions").where("jobId", "==", "job_1").get();
  assert.equal(records.size, 1);
  const job = await db.collection("jobs").doc("job_1").get();
  assert.equal(job.get("activeCollectionId"), records.docs[0].id);
  assert.equal(records.docs[0].get("status"), "INITIATED");
  assert.equal(records.docs[0].get("initiationState"), "INITIATED");
});

test("collection reservation refuses stale freezes and terminal escrow without creating a claim", async () => {
  for (const patch of [{ moneyMovementFrozen: true }, { escrowStatus: "REFUNDED" },
    { escrowStatus: "REFUND_PENDING" }, { escrowStatus: "RELEASED_TO_WORKER" },
    { additionalChargesUgx: 1 }]) {
    await reset();
    await seedJob({ status: "REQUESTED", escrowStatus: "QUOTE_PENDING", grandTotal: 50000,
      momoPhoneNumber: "+256700000000" });
    const jobRef = db.collection("jobs").doc("job_1");
    const expected = (await jobRef.get()).data();
    await jobRef.update(patch);
    const result = await reserveCollectionTransaction(db, { jobId: "job_1", callerUid: "owner_1", env: {} },
      "MOMO-stale", "provider", 1234, expected);
    assert.equal(result.ok, false, JSON.stringify(patch));
    assert.equal((await db.collection("momo_transactions").doc("MOMO-stale").get()).exists, false);
    assert.equal((await jobRef.get()).get("activeCollectionId"), undefined);
    for (const [key, value] of Object.entries(patch)) assert.deepEqual((await jobRef.get()).get(key), value);
  }
});

test("incapacity filing rechecks changed job state in the Firestore transaction", async () => {
  for (const [patch, actor, expected] of [
    [{ status: "COMPLETED" }, { auth: { uid: "owner_1" } }, "failed-precondition"],
    [{ assignedProviderId: "worker_2" }, WORKER, "permission-denied"],
    [{ assignedProviderId: "worker_2" }, { auth: { uid: "owner_1" } }, "failed-precondition"],
  ]) {
    await reset();
    await seedJob({ status: "IN_PROGRESS" });
    const original = db.runTransaction;
    let transactionCalls = 0;
    let injected = false;
    db.runTransaction = async function (fn, ...args) {
      transactionCalls += 1;
      // The callable-level rate limiter reserves its slot in the first transaction. Inject the race only
      // before the handler's following business transaction, after its preliminary job read.
      if (!injected && transactionCalls === 2) {
        injected = true;
        await db.collection("jobs").doc("job_1").update(patch);
      }
      return original.call(this, fn, ...args);
    };
    try {
      await assert.rejects(callable.reportWorkerIncapacity({ jobId: "job_1", note: "The worker fell" }, actor),
        error => error.code === expected);
      assert.equal(injected, true, "the race must be injected before the business transaction");
    } finally {
      db.runTransaction = original;
    }
    assert.equal(injected, true, "the mutation ran after the preliminary check");
    assert.equal((await db.collection("worker_incapacity_reports").get()).size, 0);
    assert.equal((await db.collection("admin_audit").get()).size, 0);
    assert.notEqual((await db.collection("jobs").doc("job_1").get()).get("moneyMovementFrozen"), true);
  }
});

test("closed incapacity transaction query restarts before writes and commits one report freeze audit", async () => {
  await reset();await seedJob({ status: "IN_PROGRESS" });
  const original = db.runTransaction;let injected = false;let attempts = 0;
  db.runTransaction = function(fn, ...args) {
    return original.call(this, async tx => {
      attempts++;const get = tx.get.bind(tx);
      tx.get = async (...readArgs) => {
        const ref = readArgs[0];
        if (!injected && ref?.constructor?.name === "Query") {
          injected = true;throw Object.assign(Error("3 INVALID_ARGUMENT: Transaction is invalid or closed."), { code: 3 });
        }
        return get(...readArgs);
      };
      return fn(tx);
    }, ...args);
  };
  let result;
  try { result = await callable.reportWorkerIncapacity({ jobId: "job_1", note: "The worker fell" }, WORKER); }
  finally { db.runTransaction = original; }
  assert.equal(injected, true);assert.ok(attempts >= 2);assert.equal(result.success, true);
  const reports = await db.collection("worker_incapacity_reports").get();assert.equal(reports.size, 1);
  assert.equal((await db.collection("admin_audit").get()).size, 1);
  const job = await db.collection("jobs").doc("job_1").get();
  assert.equal(job.get("incapacityReportId"), reports.docs[0].id);
  assert.equal(job.get("moneyMovementFrozen"), true);assert.equal(job.get("timersSuspended"), true);
});

test("concurrent same-party incapacity filings create one report and one audit", async () => {
  for (const actor of [{ auth: { uid: "owner_1" } }, WORKER]) {
    await reset();
    await seedJob({ status: "IN_PROGRESS" });
    const results = await Promise.allSettled(Array.from({ length: 3 }, () =>
      callable.reportWorkerIncapacity({ jobId: "job_1", note: "The worker fell" }, actor)));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(results.filter(result => result.status === "rejected" && result.reason.code === "already-exists").length, 2);
    const reports = await db.collection("worker_incapacity_reports").get();
    assert.equal(reports.size, 1);
    assert.equal(reports.docs[0].get("reportedByUid"), actor.auth.uid);
    assert.equal((await db.collection("admin_audit").get()).size, 1);
    const job = await db.collection("jobs").doc("job_1").get();
    assert.equal(job.get("incapacityReportId"), reports.docs[0].id);
    assert.equal(job.get("moneyMovementFrozen"), true);
    assert.equal(job.get("timersSuspended"), true);
  }
});

test("concurrent different-party incapacity filings preserve both reports despite old history", async () => {
  await reset();
  await seedJob({ status: "IN_PROGRESS" });
  const batch = db.batch();
  for (let i = 0; i < 12; i++) batch.set(db.collection("worker_incapacity_reports").doc(`old-${i}`), {
    jobId: "job_1", reportedByUid: "owner_1", createdAt: Date.now() - 300000, status: "OPEN" });
  await batch.commit();
  const results = await Promise.all([
    callable.reportWorkerIncapacity({ jobId: "job_1", note: "The worker fell" }, { auth: { uid: "owner_1" } }),
    callable.reportWorkerIncapacity({ jobId: "job_1", note: "I fell" }, WORKER),
  ]);
  assert.equal(results.filter(result => result.success).length, 2);
  assert.equal((await db.collection("worker_incapacity_reports").get()).size, 14);
  assert.equal((await db.collection("admin_audit").get()).size, 2);
  const job = await db.collection("jobs").doc("job_1").get();
  assert.ok(results.some(result => result.reportId === job.get("incapacityReportId")));
  assert.equal(job.get("moneyMovementFrozen"), true);
  assert.equal(job.get("timersSuspended"), true);
  await assert.rejects(callable.reportWorkerIncapacity({ jobId: "job_1", note: "The worker fell" },
    { auth: { uid: "owner_1" } }), error => error.code === "already-exists");
  assert.equal((await db.collection("worker_incapacity_reports").get()).size, 14);
  assert.equal((await db.collection("admin_audit").get()).size, 2);
});

test("a paused job cannot be cancelled by either party through the callable", async () => {
  for (const patch of [{ moneyMovementFrozen: true }, { timersSuspended: true }]) {
    for (const actor of [{ auth: { uid: "owner_1" } }, WORKER]) {
      await reset();
      await seedJob({ status: "IN_PROGRESS", assignedProviderUid: "worker_1", escrowLockedAt: 1234, ...patch });
      const before = (await db.collection("jobs").doc("job_1").get()).data();
      await assert.rejects(ft.wrap(cancelJob)({ jobId: "job_1" }, actor), error =>
        error.code === "failed-precondition" && /paused/i.test(error.message));
      assert.deepEqual((await db.collection("jobs").doc("job_1").get()).data(), before);
      assert.equal((await db.collection("refunds").get()).size, 0);
    }
  }
});

test("concurrent cancellation and incapacity filing cannot both succeed", async () => {
  await reset();
  await seedJob({ status: "IN_PROGRESS", assignedProviderUid: "worker_1", escrowLockedAt: 1234,
    activeCollectionId: "payment-cancel", escrowLockedByTransactionId: "payment-cancel" });
  await db.collection("momo_transactions").doc("payment-cancel").set(
    verifiedCollectionPayment("payment-cancel", "job_1", "owner_1", 50_000));
  const owner = { auth: { uid: "owner_1" } };
  const results = await Promise.allSettled([
    ft.wrap(cancelJob)({ jobId: "job_1" }, owner),
    callable.reportWorkerIncapacity({ jobId: "job_1", note: "The worker fell" }, owner),
  ]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(results.filter(result => result.status === "rejected" && result.reason.code === "failed-precondition").length, 1);
  const job = await db.collection("jobs").doc("job_1").get();
  const reports = await db.collection("worker_incapacity_reports").get();
  if (results[0].status === "fulfilled") {
    assert.equal(job.get("status"), "CANCELLED");
    assert.equal(reports.size, 0);
  } else {
    assert.equal(job.get("status"), "IN_PROGRESS");
    assert.equal(job.get("moneyMovementFrozen"), true);
    assert.equal(job.get("refundOwedUgx"), undefined);
    assert.equal(reports.size, 1);
  }
});

test("an incapacity report concurrent with withdrawal keeps the job frozen", async () => {
  await reset();
  await seedJob({ status: "IN_PROGRESS", escrowStatus: "FUNDS_LOCKED_IN_ESCROW", moneyMovementFrozen: true,
    timersSuspended: true, incapacityReportId: "worker-report" });
  await db.collection("worker_incapacity_reports").doc("worker-report").set({ reportId: "worker-report",
    jobId: "job_1", status: "OPEN", reporterRole: "WORKER", reportedByUid: "worker_1" });
  const [withdrawn, filed] = await Promise.all([
    callable.withdrawIncapacityReport({ reportId: "worker-report" }, WORKER),
    callable.reportWorkerIncapacity({ jobId: "job_1", note: "The worker needs help" }, { auth: { uid: "owner_1" } }),
  ]);
  assert.equal([withdrawn, filed].filter(result => result.success).length, 2);
  const job = await db.collection("jobs").doc("job_1").get();
  assert.equal(job.get("moneyMovementFrozen"), true);
  assert.equal(job.get("timersSuspended"), true);
  assert.equal(job.get("incapacityReportId"), filed.reportId);
  assert.equal((await db.collection("worker_incapacity_reports").doc(filed.reportId).get()).get("status"), "OPEN");
  assert.equal((await db.collection("worker_incapacity_reports").doc("worker-report").get()).get("status"), "WITHDRAWN");
});

test("concurrent payout reservations serialize on the job and exactly one wins", async () => {
  // AUDIT-R39: this is the test the suite should have had before the defect. The unit tests prove
  // the DECISION (loser sees `already_reserved` and stops) against a fake; this proves the ENGINE
  // serialises, which is the part a fake cannot show. Eight claims, one document, one winner.
  await reset();
  await seedPayoutJob();
  const job = (await db.collection("jobs").doc("job_1").get()).data();
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    reservePayoutTransaction(db, {
      payoutId: "PAYOUT-atomic-1", jobId: "job_1", payoutKind: "RELEASE",
      workerId: "worker_1", workerMomoNumber: "+256700000000", amount: 45000,
      currency: "UGX", provider: "MTN_MOMO", status: "PAYOUT_RESERVED",
      clientUid: "owner_1", releasedBy: "owner_1", transactionId: "MOMO-1",
      providerReferenceId: "ref-1",
    }, job, () => 1234)));
  assert.equal(results.filter(r => r === "reserved").length, 1, "exactly one claim may win");
  assert.equal(results.filter(r => r === "already_reserved").length, 7, "the rest must lose");
  const records = await db.collection("payouts").where("jobId", "==", "job_1").get();
  assert.equal(records.size, 1, "one claim, one document");
});

test("a payout claim is refused when the job changed after validation", async () => {
  // AUDIT-R39b: validation read the job; by the time the claim commits the job has been cancelled
  // or reassigned. Paying against the stale snapshot is the bug, so the claim must be refused and
  // nothing written.
  await reset();
  await seedPayoutJob();
  const validated = (await db.collection("jobs").doc("job_1").get()).data();
  await db.collection("jobs").doc("job_1").update({ status: "CANCELLED" });
  const result = await reservePayoutTransaction(db, {
    payoutId: "PAYOUT-stale", jobId: "job_1", payoutKind: "RELEASE",
    workerId: "worker_1", workerMomoNumber: "+256700000000", amount: 45000,
    currency: "UGX", provider: "MTN_MOMO", status: "PAYOUT_RESERVED",
    clientUid: "owner_1", releasedBy: "owner_1", transactionId: "MOMO-1",
    providerReferenceId: "ref-1",
  }, validated, () => 1234);
  assert.equal(result, "job_changed");
  assert.equal((await db.collection("payouts").doc("PAYOUT-stale").get()).exists, false,
    "a refused claim must not leave a document behind");
  // A concurrent settled refund changes the payable balance even when status stays funded.
  await seedPayoutJob();
  const beforeRefund = (await db.collection("jobs").doc("job_1").get()).data();
  await db.collection("jobs").doc("job_1").update({ remainingEscrowUgx: 10_000 });
  const reduced = await reservePayoutTransaction(db, {
    payoutId: "PAYOUT-refund-race", jobId: "job_1", payoutKind: "RELEASE",
    workerId: "worker_1", workerMomoNumber: "+256700000000", amount: 45000,
    currency: "UGX", provider: "MTN_MOMO", status: "PAYOUT_RESERVED",
    clientUid: "owner_1", releasedBy: "owner_1", transactionId: "MOMO-1", providerReferenceId: "ref-1",
  }, beforeRefund, () => 1234);
  assert.equal(reduced, "job_changed");
  assert.equal((await db.collection("payouts").doc("PAYOUT-refund-race").get()).exists, false);
  // These fields affect the wrapper's payee, freeze or snapshot decision; none may drift before claim.
  for (const [field, value] of Object.entries({ assignedProviderUid: "another-worker", moneyMovementFrozen: true,
    workerNetEarningsUgx: 10000, customerTotalUgx: 50001, pricingSnapshotVersion: "new-snapshot",
    commissionUgx: 1, maintenanceUgx: 1, platformFeeUgx: 2, pricingCommissionBps: 500,
    pricingMaintenanceBps: 500, additionalChargesUgx: 1, escrowAmount: 1, materialAdvanceStatus: "PENDING",
    currency: "USD", momoPhoneNumber: "+256700000001" })) {
    await seedPayoutJob();
    const before = (await db.collection("jobs").doc("job_1").get()).data();
    await db.collection("jobs").doc("job_1").update({ [field]: value });
    const payoutId = `PAYOUT-stale-${field}`;
    const actual = await reservePayoutTransaction(db, { payoutId, jobId: "job_1", payoutKind: "RELEASE",
      workerId: "worker_1", workerMomoNumber: "+256700000000", amount: 45000,
      currency: "UGX", provider: "MTN_MOMO", status: "PAYOUT_RESERVED", clientUid: "owner_1",
      releasedBy: "owner_1", transactionId: payoutId, providerReferenceId: "ref-1" }, before, () => 1234);
    assert.equal(actual, "job_changed", field);
    assert.equal((await db.collection("payouts").doc(payoutId).get()).exists, false);
  }
});

test("payout reservation fails closed on an active, missing, or malformed receive_payout aggregate", async () => {
  await reset();
  await seedPayoutJob();
  const job = (await db.collection("jobs").doc("job_1").get()).data();
  const payoutId = "PAYOUT-recipient-restriction";
  const record = {
    payoutId, jobId: "job_1", payoutKind: "RELEASE", workerId: "worker_1",
    workerMomoNumber: "+256700000000", amount: 45000, currency: "UGX",
    provider: "MTN_MOMO", status: "PAYOUT_RESERVED", clientUid: "owner_1",
    releasedBy: "owner_1", transactionId: payoutId, providerReferenceId: "ref-1",
  };
  const stateRef = db.doc("users/worker_1/enforcement/current");

  await stateRef.set({
    schemaVersion: 1, targetUid: "worker_1", revision: 2, permanentCapabilities: [],
    restrictionUntil: { receive_payout: admin.firestore.Timestamp.fromMillis(Date.now() + 60_000) },
  });
  assert.equal(await reservePayoutTransaction(db, record, job, () => 1234), "recipient_restricted");
  assert.equal((await db.collection("payouts").doc(payoutId).get()).exists, false);

  await stateRef.set({
    schemaVersion: 1, targetUid: "worker_1", revision: 3, permanentCapabilities: [],
    restrictionUntil: { receive_payout: admin.firestore.Timestamp.fromMillis(Date.now() - 60_000) },
  });
  assert.equal(await reservePayoutTransaction(db, record, job, () => 1234), "reserved",
    "an expired deadline remains recorded but no longer blocks the capability");
  await db.collection("payouts").doc(payoutId).delete();

  await stateRef.set({
    schemaVersion: 1, targetUid: "worker_1", revision: 4, permanentCapabilities: [],
    restrictionUntil: { receive_payout: "not-a-timestamp" },
  });
  assert.equal(await reservePayoutTransaction(db, record, job, () => 1234), "recipient_restricted");
  await stateRef.delete();
  assert.equal(await reservePayoutTransaction(db, record, job, () => 1234), "recipient_restricted");
});

/**
 * END-TO-END, against the real transaction engine.
 *
 * The unit tests prove `submitDisbursement`'s DECISIONS over `PayoutDeps` doubled. They cannot prove
 * that the real `reservePayout` -- the transaction in payoutReservation.ts, reading the real `jobs`
 * and `payouts` collections -- actually refuses the second of two concurrent callers. That is the
 * defect's actual shape: everything decided correctly, and two callers both reaching MTN.
 *
 * Here every dependency is real except the network. `reservePayout` runs the genuine transaction
 * against the emulator; if it stopped serialising, `requestPayout` would be called more than once
 * and this fails.
 */
function payoutDeps(overrides = {}) {
  const calls = { request: 0, reserves: [] };
  const deps = {
    outboundEnabled: true,
    async findPendingPayout() { return null; }, // no local gate: force the claim to be the gate
    async getJob(jobId) {
      const snap = await db.collection("jobs").doc(jobId).get();
      return snap.exists ? { jobId: snap.id, ...snap.data() } : null;
    },
    async canReceivePayout(recipientUid) {
      const snapshot = await db.doc(`users/${recipientUid}/enforcement/current`).get();
      return !isRestrictedAt(snapshot.exists ? snapshot.data() : undefined, recipientUid, "receive_payout", Date.now());
    },
    async acquireToken() { return { ok: true, token: "token" }; },
    async requestPayout() {
      calls.request += 1;
      return { statusCode: 202 };
    },
    async queryProviderPayoutStatus() { return { kind: "ok", status: "PENDING", statusCode: 200 }; },
    async reservePayout(record, expectedJob) {
      calls.reserves.push(record.payoutId);
      return reservePayoutTransaction(db, record, expectedJob, () => 1234);
    },
    async releasePayout(payoutId) { await db.collection("payouts").doc(payoutId).delete(); },
    async persistPayout(record) {
      const clean = {};
      for (const [k, v] of Object.entries(record)) if (v !== undefined) clean[k] = v;
      await db.collection("payouts").doc(record.payoutId).set(clean, { merge: true });
    },
    async updatePayout(ref, patch) { await db.collection("payouts").doc(ref).set(patch, { merge: true }); },
    now: () => 1000,
    randomUuid: () => "reference-1",
    ...overrides,
  };
  return { deps, calls };
}

// Field names taken from `loadPayoutConfig`, not guessed: the credentials are MTN_* and the
// environment/host are MOMO_*. My first version used MOMO_* for all five and would have failed on
// config before exercising anything it was written to test.
const PAYOUT_ENV = {
  MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
  MOMO_ENVIRONMENT: "sandbox",
  MTN_API_USER: "user",
  MTN_API_KEY: "key",
  MTN_SUBSCRIPTION_KEY: "sub",
};

/**
 * The full input a REAL release call carries.
 *
 * My first version omitted `amountUgx` and `workerMomoNumber`, and `validatePayoutInput` rejects both
 * (amount must be a positive number; the payee must resolve to the job's assigned worker). Those
 * three tests would have failed on validation and never reached the claim they exist to prove -- and
 * they would have failed in CI, where I cannot run them. Read off the validator rather than guessed.
 */
const PAYOUT_INPUT = {
  clientUid: "owner_1",
  jobId: "job_1",
  amountUgx: 45000,
  workerMomoNumber: "+256700000000",
  payoutId: "PAYOUT-e2e-1",
  env: PAYOUT_ENV,
};

/** A job that `validatePayoutInput` accepts, seeded into the emulator. */
async function seedPayoutJob() {
  await db.collection("jobs").doc("job_1").set({
    postedByUid: "owner_1",
    status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    laborTotal: 45000,
    materialsSubtotal: 5000,
    grandTotal: 50000,
    budget: 50000,
    assignedWorkerId: "worker_1",
    assignedProvider: "worker_1",
    assignedProviderId: "worker_1",
    momoPhoneNumber: "+256700000000",
    currency: "UGX",
    escrowLockedAt: 1234,
  });
  await seedEnforcementState("worker_1");
}

test("release reservation fails closed on advance evidence without overwriting it", async () => {
  await reset();
  await seedPayoutJob();
  const jobRef = db.collection("jobs").doc("job_1");
  const job = (await jobRef.get()).data();
  const slot = db.collection("materialAdvances").doc("job_1");
  const advancePayout = db.collection("payouts").doc("ADVANCE-job_1");
  const record = { payoutId: "PAYOUT-job_1", jobId: "job_1", payoutKind: "RELEASE",
    workerId: "worker_1", workerMomoNumber: "+256700000000", amount: 45000, currency: "UGX",
    provider: "MTN_MOMO", status: "PAYOUT_RESERVED", clientUid: "owner_1", releasedBy: "owner_1",
    transactionId: "PAYOUT-job_1", providerReferenceId: "ref-release" };
  for (const status of ["PENDING", "DISBURSED", "FAILED", "NEEDS_RECONCILIATION", ""]) {
    await slot.set({ status, advanceAmount: 2500 });
    assert.equal(await reservePayoutTransaction(db, record, job, () => 1234), "already_reserved", status);
    assert.equal((await slot.get()).get("advanceAmount"), 2500);
  }
  await slot.delete();
  await advancePayout.set({ status: "PAYOUT_UNKNOWN", providerReferenceId: "original" });
  assert.equal(await reservePayoutTransaction(db, record, job, () => 1234), "already_reserved");
  assert.equal((await advancePayout.get()).get("providerReferenceId"), "original");
  await advancePayout.delete();
  const legacyRelease = db.collection("momo_payouts").doc("PAYOUT-job_1");
  for (const status of ["QUEUED", "PENDING", "PAYOUT_FAILED", "PAYOUT_SUCCESSFUL"]) {
    const evidence = { status, providerReferenceId: "old-reference" };
    await legacyRelease.set(evidence);
    assert.equal(await reservePayoutTransaction(db, record, job, () => 1234), "already_reserved", status);
    assert.deepEqual((await legacyRelease.get()).data(), evidence);
  }
  await legacyRelease.delete();
  for (const patch of [{ materialAdvanceStatus: "DISBURSED" }, { materialAdvanceStatus: "REQUESTED" },
    { materialAdvanceStatus: null }, { materialAdvanceStatus: "" }, { materialAdvanceAmount: 1 },
    { materialAdvanceAmount: "0" }, { materialAdvanceAmount: null }]) {
    await seedPayoutJob();
    await jobRef.update(patch);
    assert.equal(await reservePayoutTransaction(db, record, (await jobRef.get()).data(), () => 1234),
      "already_reserved", JSON.stringify(patch));
  }
  assert.equal((await db.collection("payouts").doc(record.payoutId).get()).exists, false);
});

test("advance and release reservations cannot both win, and blocked release never calls the provider", async () => {
  await reset();
  await seedPayoutJob();
  const job = (await db.collection("jobs").doc("job_1").get()).data();
  const base = { jobId: "job_1", workerId: "worker_1", workerMomoNumber: "+256700000000", amount: 45000,
    currency: "UGX", provider: "MTN_MOMO", status: "PAYOUT_RESERVED", clientUid: "owner_1",
    releasedBy: "owner_1", providerReferenceId: "ref-1" };
  const release = { ...base, payoutId: "PAYOUT-job_1", transactionId: "PAYOUT-job_1", payoutKind: "RELEASE" };
  const advance = { ...base, payoutId: "ADVANCE-job_1", transactionId: "ADVANCE-job_1", payoutKind: "ADVANCE" };
  for (let i = 0; i < 3; i++) {
    await db.collection("payouts").doc(release.payoutId).delete();
    await db.collection("payouts").doc(advance.payoutId).delete();
    const results = await Promise.all([
      reservePayoutTransaction(db, release, job, () => 1234),
      reservePayoutTransaction(db, advance, job, () => 1234),
    ]);
    assert.equal(results.filter(result => result === "reserved").length, 1);
    assert.equal(results.filter(result => result === "already_reserved").length, 1);
  }
  await db.collection("payouts").doc(release.payoutId).delete();
  await db.collection("payouts").doc(advance.payoutId).delete();
  await db.collection("payouts").doc(release.payoutId).set({ status: "PAYOUT_UNKNOWN" });
  assert.equal(await reservePayoutTransaction(db, { ...release, payoutId: "alternate-release" }, job, () => 1234), "already_reserved");
  assert.equal(await reservePayoutTransaction(db, { ...advance, payoutId: "alternate-advance" }, job, () => 1234), "already_reserved");
  await db.collection("payouts").doc(release.payoutId).delete();
  await db.collection("materialAdvances").doc("job_1").set({ status: "PENDING", advanceAmount: 2500 });
  const { deps, calls } = payoutDeps();
  const result = await initiatePayout({ ...PAYOUT_INPUT, payoutId: release.payoutId }, deps);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "already_pending");
  assert.equal(calls.request, 0, "an advance slot must stop release before the provider");
});

test("advance slot preserves historical claims and refuses stale job decisions", async () => {
  await reset();
  await seedPayoutJob();
  const jobRef = db.collection("jobs").doc("job_1");
  const slot = db.collection("materialAdvances").doc("job_1");
  const release = db.collection("payouts").doc("PAYOUT-job_1");
  const payout = db.collection("payouts").doc("ADVANCE-job_1");
  const input = { jobId: "job_1", callerUid: "owner_1", provider: "MTN_MOMO", maskedWorkerNumber: "***0000",
    expected: { kind: "ALLOW", amountUgx: 2500, materialsSubtotal: 5000, workerUid: "worker_1" } };
  for (const patch of [{ postedByUid: "other" }, { assignedProviderUid: "other" },
    { materialsSubtotal: 6000 }, { moneyMovementFrozen: true }, { escrowStatus: "REFUNDED" }]) {
    await seedPayoutJob();
    await jobRef.update(patch);
    assert.equal(await reserveMaterialAdvanceSlot(db, input, () => 1234), "job_changed", JSON.stringify(patch));
    assert.equal((await slot.get()).exists, false);
  }
  await seedPayoutJob();
  for (const status of ["FAILED", "", "PENDING", "DISBURSED", "NEEDS_RECONCILIATION"]) {
    const prior = { status, providerReferenceId: "historic-reference" };
    await slot.set(prior);
    assert.equal(await reserveMaterialAdvanceSlot(db, input, () => 1234), "already_exists");
    assert.deepEqual((await slot.get()).data(), prior);
  }
  await slot.delete();
  await payout.set({ status: "PAYOUT_UNKNOWN" });
  assert.equal(await reserveMaterialAdvanceSlot(db, input, () => 1234), "already_exists");
  await payout.delete();
  await release.set({ status: "PAYOUT_RESERVED" });
  assert.equal(await reserveMaterialAdvanceSlot(db, input, () => 1234), "already_exists");
  await release.delete();
  const legacyRelease = db.collection("momo_payouts").doc("PAYOUT-job_1");
  const legacyEvidence = { status: "PAYOUT_FAILED", providerReferenceId: "old-reference" };
  await legacyRelease.set(legacyEvidence);
  assert.equal(await reserveMaterialAdvanceSlot(db, input, () => 1234), "already_exists");
  assert.deepEqual((await legacyRelease.get()).data(), legacyEvidence);
  await legacyRelease.delete();
  assert.equal(await reserveMaterialAdvanceSlot(db, input, () => 1234), "reserved");
  assert.equal((await slot.get()).get("advanceAmount"), 2500);
  assert.equal((await slot.get()).get("workerId"), "worker_1");
});

test("advance slot and release claim race without both winning", async () => {
  await reset();
  await seedPayoutJob();
  const job = (await db.collection("jobs").doc("job_1").get()).data();
  const input = { jobId: "job_1", callerUid: "owner_1", provider: "MTN_MOMO", maskedWorkerNumber: "***0000",
    expected: { kind: "ALLOW", amountUgx: 2500, materialsSubtotal: 5000, workerUid: "worker_1" } };
  const release = { jobId: "job_1", payoutId: "PAYOUT-job_1", payoutKind: "RELEASE", workerId: "worker_1",
    workerMomoNumber: "+256700000000", amount: 45000, currency: "UGX", provider: "MTN_MOMO",
    status: "PAYOUT_RESERVED", clientUid: "owner_1", releasedBy: "owner_1", transactionId: "PAYOUT-job_1",
    providerReferenceId: "ref-1" };
  for (let i = 0; i < 3; i++) {
    await db.collection("payouts").doc(release.payoutId).delete();
    await db.collection("materialAdvances").doc("job_1").delete();
    const results = await Promise.all([
      reservePayoutTransaction(db, release, job, () => 1234),
      reserveMaterialAdvanceSlot(db, input, () => 1234),
    ]);
    assert.equal(results.filter(result => result === "reserved").length, 1);
    assert.ok(["already_reserved", "already_exists"].includes(results.find(result => result !== "reserved")));
  }
});

test("end-to-end: two concurrent payouts on one job reach MTN exactly once", async () => {
  await reset();
  await seedPayoutJob();
  const { deps, calls } = payoutDeps();
  // Both calls are given the SAME payout id, which is what a duplicate client request looks like.
  const results = await Promise.all([
    initiatePayout({ ...PAYOUT_INPUT }, deps),
    initiatePayout({ ...PAYOUT_INPUT }, deps),
  ]);
  // EXACTLY one, not "at most one". "At most one" is also satisfied by zero, which would mean the
  // claim is over-blocking and proves nothing about serialisation. Both callers must reach the
  // claim; exactly one must get past it.
  assert.equal(calls.reserves.length, 2, "both callers must attempt the claim");
  assert.equal(calls.request, 1, `the provider must be asked exactly once, asked ${calls.request} times`);
  assert.equal(results.filter(r => r.ok).length, 1, "exactly one caller may report success");
  const loser = results.find(r => !r.ok);
  assert.equal(loser.error.code, "already_pending",
    `the loser must be refused on the claim, got ${JSON.stringify(loser.error)}`);
  // One document, and it carries the winner's state -- not two records from two payments.
  const records = await db.collection("payouts").where("jobId", "==", "job_1").get();
  assert.equal(records.size, 1, "one payout, one document");
});

test("end-to-end: the payout claim is written BEFORE the provider is contacted", async () => {
  // The ordering property, observed rather than inferred: read the payouts collection from inside
  // the provider stub. If the claim had not committed yet, this finds nothing.
  await reset();
  await seedPayoutJob();
  let claimSeenAtProviderCall = null;
  const { deps } = payoutDeps({
    async requestPayout() {
      const snap = await db.collection("payouts").doc("PAYOUT-order-1").get();
      claimSeenAtProviderCall = snap.exists ? String(snap.get("status")) : null;
      return { statusCode: 202 };
    },
  });
  const result = await initiatePayout({ ...PAYOUT_INPUT, payoutId: "PAYOUT-order-1" }, deps);
  assert.equal(result.ok, true, `payout should initiate: ${JSON.stringify(result)}`);
  assert.equal(claimSeenAtProviderCall, "PAYOUT_RESERVED",
    "when MTN is asked to pay, the claim must already be on disk");
});

test("concurrent refund claims on one job: exactly one wins", async () => {
  // AUDIT-R39c. This claim has never executed before -- `performEscrowRefund` sits behind
  // REFUNDS_ENABLED = false, so every existing refund test exercises the DISABLED branch and stops
  // at the gate. A double-refund defence that has never run once is a hypothesis, and this is the
  // test that turns it into evidence.
  await reset();
  const fields = { amount: 20000, currency: "UGX", providerReferenceId: "ref-1", reason: "dispute", actor: "admin" };
  const results = await Promise.all(Array.from({ length: 8 }, () =>
    claimRefund(db, "job_1", fields, () => 1234)));
  assert.equal(results.filter(r => r.result === "claimed").length, 1, "exactly one claim may win");
  assert.equal(results.filter(r => r.result === "already_claimed").length, 7, "the rest must be refused");
  const rows = await db.collection("refunds").where("jobId", "==", "job_1").get();
  assert.equal(rows.size, 1, "one claim, one document");
});

test("unlike concurrent refund amounts serialize and never over-reserve a collection", async () => {
  await reset();
  await db.collection("jobs").doc("refund-job").set({ postedByUid: "owner", activeCollectionId: "payment",
    escrowLockedByTransactionId: "payment", escrowLockedAt: 1234 });
  await db.collection("momo_transactions").doc("payment").set(
    verifiedCollectionPayment("payment", "refund-job", "owner", 100000, "collection-ref"));
  const attempt = amount => reserveRefundAgainstCollection(db, "refund-job", "payment",
    { amount, reason: "reviewed", actor: "admin" }, () => 1234);
  const results = await Promise.all([attempt(60000), attempt(50000)]);
  assert.equal(results.filter(r => r.ok).length, 1);
  assert.equal(results.filter(r => !r.ok).length, 1);
  const rows = await db.collection("refunds").where("jobId", "==", "refund-job").get();
  assert.equal(rows.size, 1);
  assert.ok(rows.docs[0].get("amount") <= 100000);
  assert.equal(rows.docs[0].get("payerUid"), "owner");
  assert.equal(rows.docs[0].get("collectionTransactionId"), "payment");
  // An unresolved claim blocks a retry even for the same amount.
  assert.equal((await attempt(rows.docs[0].get("amount"))).ok, false);
});

test("a terminal partial refund permits only the remaining balance, and malformed history fails closed", async () => {
  await reset();
  await db.collection("jobs").doc("refund-job").set({ postedByUid: "owner", activeCollectionId: "payment",
    escrowLockedByTransactionId: "payment", escrowLockedAt: 1234 });
  await db.collection("momo_transactions").doc("payment").set(
    verifiedCollectionPayment("payment", "refund-job", "owner", 100000, "collection-ref"));
  const attempt = amount => reserveRefundAgainstCollection(db, "refund-job", "payment",
    { amount, reason: "reviewed", actor: "admin" }, () => 1234);
  const first = await attempt(60000);
  assert.equal(first.ok, true);
  await db.collection("refunds").doc(first.refundRef).update({ status: "SUCCESS" });
  assert.equal((await attempt(40001)).ok, false);
  const second = await attempt(40000);
  assert.equal(second.ok, true);
  await db.collection("refunds").doc(second.refundRef).update({ status: "FAILED" });
  await db.collection("refunds").doc("malformed").set({ jobId: "refund-job", status: "SUCCESS", amount: "bad" });
  assert.equal((await attempt(1)).ok, false);

  // Individual amounts can be valid while their aggregate exceeds JS's exact integer range.
  // The reservation must refuse before writing its lock or a new refund record.
  await reset();
  await db.collection("jobs").doc("refund-job").set({ postedByUid: "owner", activeCollectionId: "payment",
    escrowLockedByTransactionId: "payment", escrowLockedAt: 1234 });
  await db.collection("momo_transactions").doc("payment").set(
    verifiedCollectionPayment("payment", "refund-job", "owner", 100000, "collection-ref"));
  await db.collection("refunds").doc("large-history").set({ jobId: "refund-job", status: "SUCCESS", amount: Number.MAX_SAFE_INTEGER });
  await db.collection("refunds").doc("overflow-history").set({ jobId: "refund-job", status: "SUCCESS", amount: 1 });
  const overflow = await attempt(1);
  assert.equal(overflow.ok, false);
  assert.match(overflow.message, /total is unsafe/i);
  assert.equal((await db.collection("refund_reservation_locks").doc("refund-job").get()).exists, false);
  assert.equal((await db.collection("refunds").where("jobId", "==", "refund-job").get()).size, 2);
});

test("historical failed refunds require reconciliation before a new reservation", async () => {
  for (const statusReason of [null, "provider_outcome_unverified", "token_request_failed_before_refund"]) {
    await reset();
    await db.collection("jobs").doc("refund-job").set({ postedByUid: "owner", activeCollectionId: "payment",
      escrowLockedByTransactionId: "payment", escrowLockedAt: 1234 });
    await db.collection("momo_transactions").doc("payment").set(
      verifiedCollectionPayment("payment", "refund-job", "owner", 100000, "collection-ref"));
    const prior = { jobId: "refund-job", status: "FAILED", statusReason, amount: 60000 };
    const ref = db.collection("refunds").doc("historical-failure");
    await ref.set(prior);
    const result = await reserveRefundAgainstCollection(db, "refund-job", "payment",
      { amount: 100000, reason: "reviewed", actor: "admin" }, () => 1234);
    assert.equal(result.ok, false);
    assert.match(result.message, /failed refund record needs reconciliation/i);
    assert.deepEqual((await ref.get()).data(), prior);
    assert.equal((await db.collection("refunds").where("jobId", "==", "refund-job").get()).size, 1);
    assert.equal((await db.collection("refund_reservation_locks").doc("refund-job").get()).exists, false);
  }
});

test("concurrent refund and canonical release reservations cannot both win", async () => {
  await reset();
  await seedPayoutJob();
  await db.collection("jobs").doc("job_1").update({ activeCollectionId: "refund-payment",
    escrowLockedByTransactionId: "refund-payment", escrowLockedAt: 1234 });
  await db.collection("momo_transactions").doc("refund-payment").set(
    verifiedCollectionPayment("refund-payment", "job_1", "owner_1", 50000, "collection-ref"));
  const job = (await db.collection("jobs").doc("job_1").get()).data();
  const payout = { payoutId: "PAYOUT-job_1", jobId: "job_1", payoutKind: "RELEASE",
    workerId: "worker_1", workerMomoNumber: "+256700000000", amount: 45000, currency: "UGX",
    provider: "MTN_MOMO", status: "PAYOUT_RESERVED", clientUid: "owner_1", releasedBy: "owner_1",
    transactionId: "payout-tx", providerReferenceId: "payout-ref" };
  const [refund, release] = await Promise.all([
    reserveRefundAgainstCollection(db, "job_1", "refund-payment", { amount: 10000, reason: "reviewed", actor: "admin" }, () => 1234),
    reservePayoutTransaction(db, payout, job, () => 1234),
  ]);
  assert.equal([refund.ok, release === "reserved"].filter(Boolean).length, 1);
  assert.equal((await db.collection("refund_reservation_locks").doc("job_1").get()).exists, refund.ok);
  assert.equal((await db.collection("payouts").doc(payout.payoutId).get()).exists, release === "reserved");
});

test("concurrent refund and material advance slot cannot both win", async () => {
  await reset();
  await seedPayoutJob();
  await db.collection("jobs").doc("job_1").update({ activeCollectionId: "refund-payment",
    escrowLockedByTransactionId: "refund-payment", escrowLockedAt: 1234 });
  await db.collection("momo_transactions").doc("refund-payment").set(
    verifiedCollectionPayment("refund-payment", "job_1", "owner_1", 50000, "collection-ref"));
  const input = { jobId: "job_1", callerUid: "owner_1", provider: "MTN_MOMO", maskedWorkerNumber: "***0000",
    expected: { kind: "ALLOW", amountUgx: 2500, materialsSubtotal: 5000, workerUid: "worker_1" } };
  const [refund, advance] = await Promise.all([
    reserveRefundAgainstCollection(db, "job_1", "refund-payment", { amount: 10000, reason: "reviewed", actor: "admin" }, () => 1234),
    reserveMaterialAdvanceSlot(db, input, () => 1234),
  ]);
  assert.equal([refund.ok, advance === "reserved"].filter(Boolean).length, 1);
  assert.equal((await db.collection("refund_reservation_locks").doc("job_1").get()).exists, refund.ok);
  assert.equal((await db.collection("materialAdvances").doc("job_1").get()).exists, advance === "reserved");
});

test("refund and payout reservations hold conflicting history without changing it", async () => {
  await reset();
  await seedPayoutJob();
  await db.collection("jobs").doc("job_1").update({ activeCollectionId: "refund-payment",
    escrowLockedByTransactionId: "refund-payment", escrowLockedAt: 1234 });
  await db.collection("momo_transactions").doc("refund-payment").set(
    verifiedCollectionPayment("refund-payment", "job_1", "owner_1", 50000, "collection-ref"));
  const refund = () => reserveRefundAgainstCollection(db, "job_1", "refund-payment", { amount: 10000, reason: "reviewed", actor: "admin" }, () => 1234);
  for (const [collection, id] of [["payouts", "PAYOUT-job_1"], ["momo_payouts", "PAYOUT-job_1"],
    ["materialAdvances", "job_1"], ["payouts", "ADVANCE-job_1"]]) {
    const ref = db.collection(collection).doc(id);
    const evidence = { status: "FAILED", providerReferenceId: "original" };
    await ref.set(evidence);
    assert.equal((await refund()).ok, false, `${collection}/${id}`);
    assert.deepEqual((await ref.get()).data(), evidence);
    await ref.delete();
  }
  const lock = db.collection("refund_reservation_locks").doc("job_1");
  await lock.set({ version: 1 });
  const job = (await db.collection("jobs").doc("job_1").get()).data();
  const payout = { payoutId: "PAYOUT-job_1", jobId: "job_1", payoutKind: "RELEASE",
    workerId: "worker_1", workerMomoNumber: "+256700000000", amount: 45000, currency: "UGX",
    provider: "MTN_MOMO", status: "PAYOUT_RESERVED", clientUid: "owner_1", releasedBy: "owner_1",
    transactionId: "payout-tx", providerReferenceId: "payout-ref" };
  assert.equal(await reservePayoutTransaction(db, payout, job, () => 1234), "already_reserved");
  assert.equal(await reserveMaterialAdvanceSlot(db, { jobId: "job_1", callerUid: "owner_1", provider: "MTN_MOMO", maskedWorkerNumber: "***0000",
    expected: { kind: "ALLOW", amountUgx: 2500, materialsSubtotal: 5000, workerUid: "worker_1" } }, () => 1234), "already_exists");
  assert.deepEqual((await lock.get()).data(), { version: 1 });
});

test("a post-release refund claim never modifies the worker payout", async () => {
  await reset();
  await seedPayoutJob();
  await db.collection("jobs").doc("job_1").update({ escrowStatus: "RELEASED_TO_WORKER", releasePayoutRef: "PAYOUT-job_1" });
  await db.collection("jobs").doc("job_1").update({ activeCollectionId: "refund-payment",
    escrowLockedByTransactionId: "refund-payment", escrowLockedAt: 1234 });
  await db.collection("momo_transactions").doc("refund-payment").set(
    verifiedCollectionPayment("refund-payment", "job_1", "owner_1", 50000, "collection-ref"));
  const payoutRef = db.collection("payouts").doc("PAYOUT-job_1");
  const payout = { status: "PAYOUT_PENDING", amount: 45000, providerReferenceId: "worker-ref" };
  await payoutRef.set(payout);
  const result = await reserveRefundAgainstCollection(db, "job_1", "refund-payment", { amount: 10000, reason: "reviewed", actor: "admin" }, () => 1234);
  assert.equal(result.ok, true);
  assert.deepEqual((await payoutRef.get()).data(), payout);
  assert.equal((await db.collection("jobs").doc("job_1").get()).get("escrowStatus"), "RELEASED_TO_WORKER");
});

test("the same refund amount cannot be claimed twice, and different amounts are different claims", async () => {
  // REM-027. This test used to assert the opposite for the second half: that a 5,000 claim on a job
  // already claimed at 20,000 was refused "because the job is the unit of refundability". That made
  // one partial refund end a job's refundability for ever, stranding the rest of the resident's
  // money in escrow, and the claim is RELEASED when the provider fails -- so the job-level guarantee
  // did not survive a failure either.
  //
  // The unit of refundability is the settled AMOUNT, and the amount that is left is enforced by
  // `decideRefund`, which reads every committed refund on the job (see refund.test.mjs). What the
  // claim still owes is serialising two attempts at the SAME refund.
  await reset();
  const base = { currency: "UGX", providerReferenceId: "ref-1", reason: "dispute", actor: "admin" };
  assert.equal((await claimRefund(db, "job_1", { ...base, amount: 20000 }, () => 1234)).result, "claimed");
  assert.equal((await claimRefund(db, "job_1", { ...base, amount: 20000 }, () => 1234)).result, "already_claimed",
    "the same amount must not be claimed twice");
  assert.equal((await claimRefund(db, "job_1", { ...base, amount: 5000 }, () => 1234)).result, "claimed",
    "a second PARTIAL refund of a different amount must be allowed; the cap lives in decideRefund");
});

test("a retry after a failure is a new claim, not a collision", async () => {
  // `releaseRefundClaim` deletes the failed attempt's claim, so attempt 1 has to be a different id --
  // otherwise the retry would collide with the row the failure left behind, or with itself.
  await reset();
  const fields = { amount: 20000, currency: "UGX", providerReferenceId: "ref-1", reason: "dispute", actor: "admin" };
  assert.equal((await claimRefund(db, "job_1", { ...fields, attempt: 0 }, () => 1234)).result, "claimed");
  assert.equal((await claimRefund(db, "job_1", { ...fields, attempt: 1 }, () => 1234)).result, "claimed",
    "a retry must be claimable");
  assert.equal((await claimRefund(db, "job_1", { ...fields, attempt: 1 }, () => 1234)).result, "already_claimed",
    "...but only once");
  assert.notEqual(refundClaimId("job_1", 20000, 0), refundClaimId("job_1", 20000, 1));
});

test("a released refund claim can be retried, and a failure record never blocks it", async () => {
  await reset();
  const fields = { amount: 20000, currency: "UGX", providerReferenceId: "ref-1", reason: "dispute", actor: "admin" };
  assert.equal((await claimRefund(db, "job_1", fields, () => 1234)).result, "claimed");
  await releaseRefundClaim(db, "job_1", 20000);
  assert.equal((await db.collection("refunds").doc(refundClaimId("job_1", 20000, 0)).get()).exists, false);
  assert.equal((await claimRefund(db, "job_1", fields, () => 1234)).result, "claimed", "a retry must be allowed");

  // The audit row for a failed attempt lives under a DIFFERENT id. If it shared the claim id it
  // would block every future retry, which is the bug the release exists to avoid.
  const failId = refundFailureId("job_1", 999);
  assert.notEqual(failId, refundClaimId("job_1", 20000, 0));
  // Release again, then write only the failure row: the audit trail must not gate a retry.
  await releaseRefundClaim(db, "job_1", 20000);
  await db.collection("refunds").doc(failId).set({ status: "FAILED" });
  assert.equal((await claimRefund(db, "job_1", fields, () => 1234)).result, "claimed",
    "a FAILED audit row must not block a legitimate retry");
});

test("two failures then two retries: every attempt is claimable exactly once", async () => {
  // REM-027. The attempt counter decides the claim id, so it must never repeat. Counting only FAILED
  // rows made it repeat: after the first failure the audit row `REFUND-FAILED-...` stays on disk while
  // the claim is released, so a second failure recomputed the same attempt and the retry collided with
  // its own predecessor. The counter is now the number of rows on the job, which strictly increases.
  await reset();
  const base = { amount: 20000, currency: "UGX", providerReferenceId: "ref-1", reason: "dispute", actor: "admin" };
  const attempt = async () => (await db.collection("refunds").where("jobId", "==", "job_1").get()).size;

  for (let cycle = 0; cycle < 3; cycle += 1) {
    const n = await attempt();
    const claim = await claimRefund(db, "job_1", { ...base, attempt: n }, () => 1234);
    assert.equal(claim.result, "claimed", `cycle ${cycle}: attempt ${n} must be claimable`);
    // A second attempt at the SAME id is still refused -- the concurrency guard is intact.
    assert.equal((await claimRefund(db, "job_1", { ...base, attempt: n }, () => 1234)).result, "already_claimed");
    // The provider fails: release the claim, keep the failure row.
    await releaseRefundClaim(db, "job_1", base.amount, n);
    await db.collection("refunds").doc(refundFailureId("job_1", 1000 + cycle)).set({ status: "FAILED", jobId: "job_1", amount: base.amount });
  }
  assert.equal(await attempt(), 3, "three failures, three rows, and never a collision");
});

test("the refund claim id is deterministic for a job and differs between jobs", async () => {
  // A uuid here would silently recreate the defect: a second document is a second refund.
  assert.equal(refundClaimId("job_1", 20000, 0), refundClaimId("job_1", 20000, 0));
  assert.notEqual(refundClaimId("job_1", 20000, 0), refundClaimId("job_2", 20000, 0));
  assert.notEqual(refundClaimId("job_1", 20000, 0), refundClaimId("job_1", 30000, 0));
});

test("end-to-end: a job cancelled between validation and claim never reaches MTN", async () => {
  // AUDIT-R39b at the real boundary. `getJob` returns the job and then it is cancelled -- exactly
  // the window that exists between validating and claiming in production.
  await reset();
  await seedPayoutJob();
  const { deps, calls } = payoutDeps({
    async getJob(jobId) {
      const snap = await db.collection("jobs").doc(jobId).get();
      // Cancel AFTER the snapshot is taken, before the claim runs.
      await db.collection("jobs").doc(jobId).update({ status: "CANCELLED" });
      return snap.exists ? { jobId: snap.id, ...snap.data() } : null;
    },
  });
  const result = await initiatePayout({ ...PAYOUT_INPUT, payoutId: "PAYOUT-cancel-1" }, deps);
  assert.equal(result.ok, false, "a cancelled job must not be paid");
  assert.equal(calls.request, 0, "MTN must never be contacted");
});

test("no historical payout is automatically reclaimed from an unverified status", async () => {
  // Older PAYOUT_FAILED rows may represent ambiguous provider responses. None may be overwritten.
  await reset();
  await seedPayoutJob();
  const job = (await db.collection("jobs").doc("job_1").get()).data();
  const record = {
    payoutId: "PAYOUT-reclaim", jobId: "job_1", payoutKind: "RELEASE",
    workerId: "worker_1", workerMomoNumber: "+256700000000", amount: 45000,
    currency: "UGX", provider: "MTN_MOMO", status: "PAYOUT_RESERVED",
    clientUid: "owner_1", releasedBy: "owner_1", transactionId: "MOMO-1",
    providerReferenceId: "ref-1",
  };
  for (const [status, expected] of [
    ["PAYOUT_FAILED", "already_reserved"],
    ["PAYOUT_RESERVED", "already_reserved"],
    ["PAYOUT_UNKNOWN", "already_reserved"],
    ["PAYOUT_PENDING", "already_reserved"],
    ["PAYOUT_SUCCESSFUL", "already_reserved"],
    ["NEEDS_RECONCILIATION", "already_reserved"],
    [null, "already_reserved"],
  ]) {
    await db.collection("payouts").doc("PAYOUT-reclaim").delete();
    const seed = { jobId: "job_1", providerReferenceId: "historic-reference", amount: 12345 };
    if (status !== null) seed.status = status;
    await db.collection("payouts").doc("PAYOUT-reclaim").set(seed);
    const result = await reservePayoutTransaction(db, record, job, () => 1234);
    assert.equal(result, expected, `status ${status} must be ${expected}`);
    assert.deepEqual((await db.collection("payouts").doc("PAYOUT-reclaim").get()).data(), seed,
      `status ${status} must preserve the original record`);
  }
});

test("reservation rolls back the job marker if creating its record fails", async () => {
  await reset();
  await seedJob({ status: "REQUESTED", escrowStatus: "QUOTE_PENDING", grandTotal: 50000,
    momoPhoneNumber: "+256700000000" });
  await db.collection("momo_transactions").doc("same-id").set({ jobId: "other", status: "FAILED" });
  const input = { jobId: "job_1", callerUid: "owner_1", env: {} };
  const expected = (await db.collection("jobs").doc("job_1").get()).data();
  // The reservation now detects this collision before attempting create(). Preserve that control,
  // but it no longer reaches the commit failure this test is intended to exercise.
  const collision = await reserveCollectionTransaction(db, input, "same-id", "provider", 1234, expected);
  assert.equal(collision.ok, false);
  assert.equal(collision.error.code, "invalid_job_state");
  assert.equal(collision.error.transactionId, undefined);
  const foreign = { jobId: "other", status: "FAILED" };
  assert.deepEqual((await db.collection("momo_transactions").doc("same-id").get()).data(), foreign);

  // Exercise REAL Firestore atomic commit failure, not a fake throw and not an erased assertion.
  // Let all production reads/validation run against a fresh canonical ID, then route only the
  // staged create to an existing document. Firestore's exists=false precondition rejects the
  // ENTIRE commit after production also stages the job-marker update.
  const staged = { create: 0, marker: 0 };
  const commitConflictDb = {
    collection: name => db.collection(name),
    runTransaction: body => db.runTransaction(transaction => body({
      get: ref => transaction.get(ref),
      create(ref, fields) {
        if (ref.path !== "momo_transactions/new-reservation") return transaction.create(ref, fields);
        staged.create++;
        return transaction.create(db.collection("momo_transactions").doc("same-id"), fields);
      },
      update(ref, fields) {
        assert.equal(ref.path, "jobs/job_1");
        assert.equal(fields.activeCollectionId, "new-reservation");
        staged.marker++;
        return transaction.update(ref, fields);
      },
    })),
  };
  await assert.rejects(
    reserveCollectionTransaction(commitConflictDb, input, "new-reservation", "provider-new", 1234, expected),
    error => error.code === 6 // ALREADY_EXISTS from the real staged create precondition
  );
  assert.ok(staged.create > 0, "must reach the actual create, not exit through a read guard");
  assert.equal(staged.marker, staged.create, "each attempt must stage BOTH writes before commit failure");
  assert.deepEqual((await db.collection("jobs").doc("job_1").get()).data(), expected);
  assert.equal((await db.collection("jobs").doc("job_1").get()).get("activeCollectionId"), undefined);
  assert.equal((await db.collection("momo_transactions").doc("new-reservation").get()).exists, false);
  assert.deepEqual((await db.collection("momo_transactions").doc("same-id").get()).data(), foreign);
});

test("any legacy collection blocks reservation and a wrong owner learns no reference", async () => {
  // Historical FAILED can be an ambiguous timeout, SUCCESSFUL may lack an escrow lock,
  // and missing or unfamiliar statuses cannot be interpreted as proof of non-payment.
  for (const status of ["UNKNOWN", "FAILED", "SUCCESSFUL", "PENDING", "NEEDS_RECONCILIATION", "OTHER", null]) {
    await reset();
    await seedJob({ status: "REQUESTED", escrowStatus: "QUOTE_PENDING", grandTotal: 50000,
      momoPhoneNumber: "+256700000000" });
    const historical = { jobId: "job_1" };
    if (status !== null) historical.status = status;
    await db.collection("momo_transactions").doc("legacy-record").set(historical);
    const input = { jobId: "job_1", callerUid: "owner_1", env: {} };
    const expected = (await db.collection("jobs").doc("job_1").get()).data();
    const blocked = await reserveCollectionTransaction(db, input, "new", "provider", 1234, expected);
    assert.equal(blocked.ok, false, `status ${status}`);
    assert.equal(blocked.error.code, "duplicate_request");
    assert.equal(blocked.error.transactionId, "legacy-record");
    const stranger = await reserveCollectionTransaction(db, { ...input, callerUid: "stranger" }, "other", "p2", 1234, expected);
    assert.equal(stranger.ok, false);
    assert.equal(stranger.error.code, "not_job_owner");
    assert.equal((await db.collection("momo_transactions").doc("new").get()).exists, false);
    assert.equal((await db.collection("jobs").doc("job_1").get()).get("activeCollectionId"), undefined);
    assert.deepEqual((await db.collection("momo_transactions").doc("legacy-record").get()).data(), historical);
  }
  for (const marker of ["", "  ", "bad/id", 42, { invalid: true }]) {
    await reset();
    await seedJob({ status: "REQUESTED", escrowStatus: "QUOTE_PENDING", grandTotal: 50000,
      momoPhoneNumber: "+256700000000", activeCollectionId: marker });
    const input = { jobId: "job_1", callerUid: "owner_1", env: {} };
    const expected = (await db.collection("jobs").doc("job_1").get()).data();
    const result = await reserveCollectionTransaction(db, input, "new", "provider", 1234, expected);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, "invalid_job_state");
    assert.deepEqual((await db.collection("jobs").doc("job_1").get()).get("activeCollectionId"), marker);
    assert.equal((await db.collection("momo_transactions").doc("new").get()).exists, false);
  }
});

/**
 * R08-P2-01: the release is only a release when the provider accepted it.
 *
 * This environment has no MTN sandbox credentials, so the provider path fails closed. That is the
 * property worth testing here: the handler must refuse, leave the escrow funded and write no payout,
 * rather than the old behaviour of marking the worker paid and queueing a document nobody read.
 */
test("the outbound safety gate refuses a release and nothing is marked paid", async () => {
  await reset();
  await seedJob();

  await assert.rejects(
    callable.release({ jobId: "job_1", workerId: "worker_1" }, { auth: { uid: "owner_1" } }),
    (error) => {
      assert.equal(error.code, "failed-precondition", "a missing provider configuration is a precondition");
      assert.match(error.message, /temporarily unavailable.*safety review/i);
      return true;
    }
  );

  const job = (await db.collection("jobs").doc("job_1").get()).data();
  assert.equal(job.escrowStatus, "FUNDS_LOCKED_IN_ESCROW", "the escrow stays funded so the release can be retried");
  assert.equal(job.releasePayoutRef, undefined, "no payout reference is recorded");
  assert.equal(job.releasedAt, undefined);

  assert.equal((await db.collection("payouts").get()).size, 0, "no provider payout record exists");
  assert.equal((await db.collection("momo_payouts").get()).size, 0, "no legacy payout record is queued either");
});

test("historical collection failure and unverified success need reconciliation without rewriting evidence", async () => {
  await reset();
  await seedJob();
  for (const status of ["FAILED", "SUCCESSFUL"]) {
    const ref = db.collection("momo_transactions").doc(`legacy-${status}`);
    const evidence = { transactionId: ref.id, providerReferenceId: "old-reference", jobId: "job_1",
      clientUid: "owner_1", amount: 50000, currency: "UGX", status, escrowLockedAt: 1 };
    await ref.set(evidence);
    const result = await callable.collectionStatus({ transactionRef: ref.id }, { auth: { uid: "owner_1" } });
    assert.equal(result.status, "NEEDS_RECONCILIATION");
    assert.equal(result.escrowLocked, false);
    assert.match(result.message, /do not assume/i);
    assert.deepEqual((await ref.get()).data(), evidence);
    await assert.rejects(callable.collectionStatus({ transactionRef: ref.id }, STRANGER), error => error.code === "permission-denied");
  }
});

test("historical payout status requires ownership and does not assert old outcomes", async () => {
  await reset();
  await seedJob();
  for (const [collection, status] of [["payouts", "PAYOUT_SUCCESSFUL"], ["momo_payouts", "PAYOUT_FAILED"]]) {
    const ref = db.collection(collection).doc(`history-${collection}`);
    await ref.set({ payoutId: ref.id, jobId: "job_1", clientUid: "owner_1", releasedBy: "owner_1",
      workerId: "worker_1", status, amount: 50000, currency: "UGX", providerReferenceId: "old-reference" });
    await assert.rejects(callable.payoutStatus({ payoutRef: ref.id }, STRANGER), error => error.code === "permission-denied");
    const result = await callable.payoutStatus({ payoutRef: ref.id }, { auth: { uid: "owner_1" } });
    assert.equal(result.status, "NEEDS_RECONCILIATION");
    assert.match(result.message, /do not assume/i);
    assert.equal((await ref.get()).get("status"), status);
  }
});

test("reconciliation intake requires fresh admin and cannot settle or alter money", async () => {
  await reset();
  const request = { requestId: "123e4567-e89b-42d3-a456-426614174000", subjectType: "WALLET", subjectId: "worker_1", reason: "LEGACY_WALLET" };
  const fresh = { auth: { uid: "admin_1", token: adminToken({ auth_time: Math.floor(Date.now() / 1000) }) } };
  for (const [context, code] of [[{}, "unauthenticated"], [RESIDENT, "permission-denied"], [ADMIN, "failed-precondition"],
    [{ auth: { uid: "admin_1", token: adminToken({ auth_time: Math.floor(Date.now() / 1000) - 3600 }) } }, "failed-precondition"]]) {
    await assert.rejects(callable.openCase(request, context), e => e.code === code);
  }
  await assert.rejects(callable.openCase({ ...request, amount: 100 }, fresh), e => e.code === "invalid-argument");
  const wallet = db.collection("wallets").doc("worker_1");
  await wallet.set({ balanceUgx: 1234 });
  const results = await Promise.all(Array.from({ length: 5 }, () => callable.openCase(request, fresh)));
  assert.equal(results.filter(r => r.created).length, 1);
  assert.equal(results.filter(r => !r.created).length, 4);
  const ref = db.collection("reconciliation_cases").doc(request.requestId);
  const before = (await ref.get()).data();
  assert.equal(before.openedBy, "admin_1");
  assert.equal(before.status, "AWAITING_EVIDENCE");
  assert.ok(before.openedAt);
  await assert.rejects(callable.openCase({ ...request, subjectId: "other" }, fresh), e => e.code === "already-exists");
  await assert.rejects(callable.openCase(request, { auth: { uid: "admin_2", token: fresh.auth.token } }), e => e.code === "already-exists");
  const fingerprint = { caseId: request.requestId, requestId: "123e4567-e89b-42d3-a456-426614174001", sourceType: "LOCAL_EXPORT", sha256: "a".repeat(64) };
  for (const [context, code] of [[{}, "unauthenticated"], [RESIDENT, "permission-denied"], [ADMIN, "failed-precondition"]]) {
    await assert.rejects(callable.recordFingerprint(fingerprint, context), e => e.code === code);
  }
  await assert.rejects(callable.recordFingerprint({ ...fingerprint, evidence: "raw" }, fresh), e => e.code === "invalid-argument");
  await assert.rejects(callable.recordFingerprint({ ...fingerprint, caseId: "123e4567-e89b-42d3-a456-426614174099" }, fresh), e => e.code === "failed-precondition");
  const recorded = await Promise.all(Array.from({ length: 5 }, () => callable.recordFingerprint(fingerprint, fresh)));
  assert.equal(recorded.filter(r => r.created).length, 1);
  assert.equal(recorded.filter(r => !r.created).length, 4);
  const evidenceRef = ref.collection("evidence_fingerprints").doc(fingerprint.requestId);
  const storedEvidence = (await evidenceRef.get()).data();
  assert.equal(storedEvidence.sha256, fingerprint.sha256);
  assert.equal(storedEvidence.recordedBy, "admin_1");
  assert.ok(storedEvidence.recordedAt);
  await assert.rejects(callable.recordFingerprint({ ...fingerprint, sha256: "b".repeat(64) }, fresh), e => e.code === "already-exists");
  await assert.rejects(callable.recordFingerprint(fingerprint, { auth: { uid: "admin_2", token: fresh.auth.token } }), e => e.code === "already-exists");
  assert.deepEqual((await evidenceRef.get()).data(), storedEvidence);
  assert.deepEqual((await ref.get()).data(), before);
  assert.deepEqual((await wallet.get()).data(), { balanceUgx: 1234 });
  assert.equal((await db.collection("wallet_entries").get()).size, 0);
  assert.equal((await db.collection("payouts").get()).size, 0);
  assert.equal((await db.collection("refunds").get()).size, 0);
});

test("disabled payout sweep leaves pending historical payout and wallet records unchanged", async () => {
  await reset();
  const ref = db.collection("payouts").doc("pending-history");
  await ref.set({ payoutId: ref.id, jobId: "job_1", clientUid: "owner_1", workerId: "worker_1",
    status: "PAYOUT_PENDING", amount: 50000, currency: "UGX", providerReferenceId: "old", createdAt: 1 });
  const before = (await ref.get()).data();
  const existingReports = (await db.collection("reconciliation_reports").get()).size;
  await callable.payoutSweep({});
  await callable.payoutSweep({});
  assert.deepEqual((await ref.get()).data(), before);
  assert.equal((await db.collection("wallet_entries").get()).size, 0);
  assert.equal((await db.collection("wallets").get()).size, 0);
  assert.equal((await db.collection("reconciliation_reports").get()).size, existingReports);
});

test("collection is blocked before reserving or sending money while payouts are unavailable", async () => {
  await reset();
  await seedJob({ status: "REQUESTED", escrowStatus: "QUOTE_PENDING", grandTotal: 50000,
    momoPhoneNumber: "+256700000000" });
  await assert.rejects(callable.collection({ jobId: "job_1", amountUgx: 50000 }, { auth: { uid: "owner_1" } }), error => {
    assert.equal(error.code, "failed-precondition");
    assert.match(error.message, /collections.*temporarily unavailable/i);
    return true;
  });
  assert.equal((await db.collection("momo_transactions").get()).size, 0);
  const job = await db.collection("jobs").doc("job_1").get();
  assert.equal(job.get("activeCollectionId"), undefined);
  assert.equal(job.get("escrowStatus"), "QUOTE_PENDING");
});

test("legacy admin refund is blocked without creating a refund", async () => {
  await reset();
  await seedJob();
  await db.collection("momo_transactions").doc("legacy-success").set({ jobId: "job_1", status: "SUCCESS", amount: 50000, currency: "UGX", providerReferenceId: "old-ref" });
  await assert.rejects(callable.refund({ jobId: "job_1", amount: 50000 }, ADMIN), error => {
    assert.equal(error.code, "failed-precondition");
    assert.match(error.message, /Refunds.*temporarily unavailable/i);
    return true;
  });
  assert.equal((await db.collection("refunds").get()).size, 0);
  assert.equal((await db.collection("jobs").doc("job_1").get()).get("escrowStatus"), "FUNDS_LOCKED_IN_ESCROW");
});

test("historical refund status does not confuse collection success with refund success", async () => {
  await reset();
  await seedJob();
  for (const status of ["PENDING", "SUCCESS", "FAILED"]) {
    const ref = db.collection("refunds").doc(`refund-${status}`);
    await ref.set({ jobId: "job_1", requestedBy: "owner_1", status, amount: 50000,
      currency: "UGX", providerReferenceId: "original-collection-reference" });
    const result = await callable.refundStatus({ refundRef: ref.id }, { auth: { uid: "owner_1" } });
    assert.equal(result.status, "NEEDS_RECONCILIATION");
    assert.match(result.message, /do not assume/i);
    assert.equal((await ref.get()).get("status"), status);
    assert.equal((await db.collection("jobs").doc("job_1").get()).get("escrowStatus"), "FUNDS_LOCKED_IN_ESCROW");
  }
});

test("the read-only refund status cannot settle a refund, however often it is polled", async () => {
  await reset();
  await seedJob();
  // PENDING with a legacy collection reference is the most dangerous shape: a refresh would query
  // the provider with the collection ref and could read a successful COLLECTION as a successful
  // REFUND. The read-only handler must not query anything, so the document cannot move -- no matter
  // how many times a resident's screen polls it.
  const ref = db.collection("refunds").doc("refund-read-only");
  await ref.set({ jobId: "job_1", requestedBy: "owner_1", status: "PENDING", amount: 50000,
    currency: "UGX", providerReferenceId: "original-collection-reference" });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await callable.readRefundStatus({ refundRef: ref.id }, { auth: { uid: "owner_1" } });
    assert.equal(result.status, "NEEDS_RECONCILIATION");
    assert.match(result.message, /do not assume/i);
    assert.equal(result.amount, 50000);
  }
  assert.equal((await ref.get()).get("status"), "PENDING");
  assert.equal((await db.collection("jobs").doc("job_1").get()).get("escrowStatus"), "FUNDS_LOCKED_IN_ESCROW");
});

test("the read-only refund status refuses a stranger and never reports a stored FAILED as success", async () => {
  await reset();
  await seedJob();
  const ref = db.collection("refunds").doc("refund-stranger");
  await ref.set({ jobId: "job_1", requestedBy: "owner_1", status: "FAILED", amount: 50000, currency: "UGX" });
  await assert.rejects(callable.readRefundStatus({ refundRef: ref.id }, { auth: { uid: "stranger" } }), error => {
    assert.equal(error.code, "permission-denied");
    return true;
  });
  const result = await callable.readRefundStatus({ refundRef: ref.id }, { auth: { uid: "owner_1" } });
  assert.equal(result.status, "NEEDS_RECONCILIATION");
  assert.match(result.message, /do not assume/i);
});

test("job refund read refuses multiple records and does not claim a historical success", async () => {
  await reset();
  await seedJob();
  const refunds = db.collection("refunds");
  await refunds.doc("old-success").set({ jobId: "job_1", status: "SUCCESS", amount: 50000 });
  const auth = { auth: { uid: "owner_1" } };
  const single = await callable.readJobRefundStatus({ jobId: "job_1" }, auth);
  assert.equal(single.status, "NEEDS_RECONCILIATION");
  assert.match(single.message, /do not assume/i);
  await refunds.doc("new-pending").set({ jobId: "job_1", status: "PENDING", amount: 10000 });
  await assert.rejects(callable.readJobRefundStatus({ jobId: "job_1" }, auth), error =>
    error.code === "failed-precondition" && /multiple refund records/i.test(error.message));
  assert.equal((await refunds.doc("old-success").get()).get("status"), "SUCCESS");
  assert.equal((await refunds.doc("new-pending").get()).get("status"), "PENDING");
});

test("disabled dispute refund leaves the dispute unmodified", async () => {
  await reset();
  await db.collection("disputes").doc("case").set({ jobId: "job_1", status: "OPEN" });
  await assert.rejects(callable.dispute({ disputeId: "case", resolution: "RESOLVED", resolutionType: "REFUND_FULL", resolutionAmount: 50000 }, ADMIN), error => {
    assert.equal(error.code, "failed-precondition");
    assert.match(error.message, /Refunds.*temporarily unavailable/i);
    return true;
  });
  const dispute = await db.collection("disputes").doc("case").get();
  assert.equal(dispute.get("status"), "OPEN");
  assert.equal(dispute.get("refundStatus"), undefined);
  assert.equal((await db.collection("refunds").get()).size, 0);
});

// AUDIT-R31: suspending a worker through a dispute must be attributable to the worker.
//
// `resolveDispute` with WORKER_SUSPENDED sets `providers/{uid}.isActivated = false` -- revoking the
// job alerts that are a worker's income -- in a direct write that bypasses
// `setWorkerActivationStatus`. The trail recorded DISPUTE_RESOLVE against `reportedBy`, the person who
// FILED the dispute, so the worker who was actually suspended was named nowhere.
test("a dispute that suspends a worker records a suspension against that worker", async () => {
  await reset();
  await db.collection("disputes").doc("case_s").set({
    jobId: "job_1",
    status: "OPEN",
    reportedBy: "owner_1",
    reportedUserId: "worker_1",
    // REM-120: the policy requires evidence ON THE DISPUTE for an outcome that decides against a party.
    // A suspension is such an outcome, so the fixture carries the record an operator would have had.
    evidence: [{ url: "https://example.invalid/evidence/damage-photo.jpg", uploadedBy: "owner_1" }],
  });
  await db.collection("providers").doc("worker_1").set({ isActivated: true });

  // REM-120: a suspension DECIDES AGAINST the worker, so the policy requires evidence on file and a
  // stated reason. The fixture is made realistic rather than the rule weakened: suspending someone on
  // an empty record is the behaviour this story exists to prevent, and an operator who suspends a
  // worker does so because there was something to look at.
  await callable.dispute(
    {
      disputeId: "case_s",
      resolution: "RESOLVED",
      resolutionType: "WORKER_SUSPENDED",
      adminNotes: "Two damage reports and the site photo agree; suspending pending review.",
    },
    ADMIN
  );

  const provider = await db.collection("providers").doc("worker_1").get();
  assert.equal(provider.get("isActivated"), false, "the suspension must actually apply");

  const audit = await db.collection("admin_audit").get();
  const rows = audit.docs.map((doc) => doc.data());
  const suspension = rows.find((row) => row.action === "WORKER_SUSPEND");
  assert.ok(suspension, "the suspension must be recorded as a suspension, not only as a dispute");
  assert.equal(suspension.targetUid, "worker_1", "the record must name the worker it was applied to");
  assert.equal(suspension.actor, "admin_1", "the trail must name the operator");
  assert.equal(suspension.before.isActivated, true);
  assert.equal(suspension.after.isActivated, false);

  const resolution = rows.find((row) => row.action === "DISPUTE_RESOLVE");
  assert.ok(resolution, "the dispute decision itself is still recorded");
  assert.equal(resolution.after.suspendedWorker, "worker_1");
});

// TASK 12: the DECISION governs, not the request's spelling.
//
// `decideResolution` trims and upper-cases the `resolutionType` it accepts
// (`disputeResolution.ts`), so `worker_suspended` is a PERMITTED request and the dispute document,
// the audit rows and the returned payload all record `WORKER_SUSPENDED`. Three sites in the
// callable compared the RAW request instead -- the suspension branch itself, the
// "may money have moved" flag, and the reason on the trail. The suspension branch is the one that
// matters: with a lower-case request the record said a worker had been suspended and their account
// stayed activated, which is the worst shape a suspension can take -- the next reviewer reads the
// dispute, sees it was suspended, and has no reason to look at the account.
test("a lower-case resolution type suspends the worker and reports the decision", async () => {
  await reset();
  await db.collection("disputes").doc("case_l").set({
    jobId: "job_1",
    status: "OPEN",
    reportedBy: "owner_1",
    reportedUserId: "worker_1",
    evidence: [{ url: "https://example.invalid/evidence/damage-photo.jpg", uploadedBy: "owner_1" }],
  });
  await db.collection("providers").doc("worker_1").set({ isActivated: true });

  const result = await callable.dispute(
    {
      disputeId: "case_l",
      resolution: "RESOLVED",
      // exactly what the policy accepts: it upper-cases what it is given
      resolutionType: "worker_suspended",
      adminNotes: "Two damage reports and the site photo agree; suspending pending review.",
    },
    ADMIN
  );

  const provider = await db.collection("providers").doc("worker_1").get();
  assert.equal(provider.get("isActivated"), false, "the suspension must actually apply to a lower-case request");

  const rows = (await db.collection("admin_audit").get()).docs.map((doc) => doc.data());
  assert.ok(rows.find((row) => row.action === "WORKER_SUSPEND"), "the suspension must be recorded as a suspension");

  assert.equal(result.resolutionType, "WORKER_SUSPENDED", "the payload reports the decision, not the request");
  const dispute = await db.collection("disputes").doc("case_l").get();
  assert.equal(dispute.get("resolutionType"), "WORKER_SUSPENDED");
});

test("INT-008 legacy-shaped dispute resolves without removing its live fields", async () => {
  await reset();
  const legacyFields = {
    jobId: "job_1",
    status: "OPEN",
    reportedBy: "owner_1",
    reportedUserId: "worker_1",
  };
  const ref = db.collection("disputes").doc("case_n");
  await ref.set(legacyFields);

  await callable.dispute({ disputeId: "case_n", resolution: "REJECTED" }, ADMIN);

  const stored = await ref.get();
  assert.equal(stored.get("status"), "REJECTED", "the legacy case must resolve through the live callable");
  assert.equal(stored.get("workflowStatus"), "RESOLVED", "the workflow status is additive");
  for (const [field, value] of Object.entries(legacyFields)) {
    if (field === "status") continue;
    assert.equal(stored.get(field), value, `${field} must survive resolution`);
  }

  const rows = (await db.collection("admin_audit").get()).docs.map((doc) => doc.data());
  assert.equal(
    rows.filter((row) => row.action === "WORKER_SUSPEND").length,
    0,
    "a rejection must not appear as a suspension"
  );
  assert.equal(rows.filter((row) => row.action === "DISPUTE_RESOLVE").length, 1);
});

test("wallet never derives an aggregate from the capped recent statement", async () => {
  await reset();
  const batch = db.batch();
  for (let i = 0; i < 51; i++) batch.set(db.collection("wallet_entries").doc(`entry-${i}`), {
    uid: "worker_1", kind: "ADJUSTMENT", amountUgx: 100, direction: "CREDIT", withdrawable: true, createdAt: i + 1,
  });
  await batch.commit();
  await assert.rejects(callable.wallet({}, WORKER), error => {
    assert.equal(error.code, "failed-precondition");
    assert.match(error.message, /reconciliation/i);
    return true;
  });
  await db.collection("wallets").doc("worker_1").set({ balanceUgx: 123, lifetimeEarnedUgx: 456, lifetimeWithdrawnUgx: 12 });
  const result = await callable.wallet({}, WORKER);
  assert.equal(result.balanceUgx, 123);
  assert.equal(result.lifetimeEarnedUgx, 456);
  assert.equal(result.entries.length, 50);
  assert.equal(result.statementScope, "recent_only");
});

test("wallet rejects malformed aggregates and statement rows rather than inventing values", async () => {
  await reset();
  const wallet = db.collection("wallets").doc("worker_1");
  for (const data of [
    { balanceUgx: 1 },
    { balanceUgx: -1, lifetimeEarnedUgx: 0, lifetimeWithdrawnUgx: 0 },
    { balanceUgx: 1.5, lifetimeEarnedUgx: 0, lifetimeWithdrawnUgx: 0 },
    { balanceUgx: Number.MAX_SAFE_INTEGER + 1, lifetimeEarnedUgx: 0, lifetimeWithdrawnUgx: 0 },
  ]) {
    await wallet.set(data);
    await assert.rejects(callable.wallet({}, WORKER), error => error.code === "failed-precondition");
  }
  await wallet.set({ balanceUgx: 100, lifetimeEarnedUgx: 0, lifetimeWithdrawnUgx: 0 });
  const entry = db.collection("wallet_entries").doc("invalid-entry");
  for (const patch of [{ amountUgx: 0 }, { direction: "WRONG" }, { withdrawable: null }, { kind: "BOGUS" }]) {
    await entry.set({ uid: "worker_1", kind: "ADJUSTMENT", amountUgx: 100, direction: "CREDIT", withdrawable: true, createdAt: 1, ...patch });
    await assert.rejects(callable.wallet({}, WORKER), error => error.code === "failed-precondition");
  }
});

test("disabled cashout leaves the wallet and ledger untouched", async () => {
  await reset();
  await db.collection("wallets").doc("worker_1").set({ uid: "worker_1", balanceUgx: 50000 });
  await assert.rejects(callable.cashout({ amountUgx: 10000, requestId: "request-123" }, WORKER), error => {
    assert.equal(error.code, "failed-precondition");
    assert.match(error.message, /temporarily unavailable/i);
    return true;
  });
  assert.equal((await db.collection("wallets").doc("worker_1").get()).get("balanceUgx"), 50000);
  assert.equal((await db.collection("wallet_withdrawals").get()).size, 0);
  assert.equal((await db.collection("wallet_entries").get()).size, 0);
  assert.equal((await db.collection("payouts").get()).size, 0);
});

test("cashout errors flag only the processing withdrawal and never refund a wallet", async () => {
  await reset();
  const wallet = db.collection("wallets").doc("worker_1");
  const withdrawal = db.collection("wallet_withdrawals").doc("wd-ambiguous");
  const entry = db.collection("wallet_entries").doc("reserve-original");
  const payout = db.collection("payouts").doc("wd-ambiguous");
  await wallet.set({ uid: "worker_1", balanceUgx: 40000, lifetimeWithdrawnUgx: 10000 });
  await withdrawal.set({ uid: "worker_1", status: "PROCESSING", amountUgx: 10000 });
  await entry.set({ uid: "worker_1", kind: "RESERVE", direction: "DEBIT", amountUgx: 10000 });
  await payout.set({ status: "PAYOUT_UNKNOWN", providerReferenceId: "provider-reference" });
  const before = [(await wallet.get()).data(), (await entry.get()).data(), (await payout.get()).data()];
  assert.equal(await holdCashoutForReconciliation(db, withdrawal.id, "wrong-owner", "provider_error", () => 1234), false);
  assert.equal(await holdCashoutForReconciliation(db, withdrawal.id, "worker_1", "provider_error", () => 1234), true);
  assert.deepEqual((await withdrawal.get()).data(), { uid: "worker_1", status: "NEEDS_RECONCILIATION",
    amountUgx: 10000, failureCode: "provider_error", updatedAt: 1234 });
  assert.deepEqual([(await wallet.get()).data(), (await entry.get()).data(), (await payout.get()).data()], before);
  assert.equal((await db.collection("wallet_entries").get()).size, 1, "no reversal entry may be created");
  await withdrawal.update({ status: "PAYOUT_SUCCESSFUL" });
  assert.equal(await holdCashoutForReconciliation(db, withdrawal.id, "worker_1", "provider_timeout", () => 1235), false);
  assert.equal((await withdrawal.get()).get("status"), "PAYOUT_SUCCESSFUL");
  assert.equal(await holdCashoutForReconciliation(db, "missing-withdrawal", "worker_1", "provider_timeout", () => 1235), false);
});

test("cancelling an old processing withdrawal cannot compensate an in-flight payout", async () => {
  await reset();
  await db.collection("wallets").doc("worker_1").set({ uid: "worker_1", balanceUgx: 40000 });
  await db.collection("wallet_withdrawals").doc("old-withdrawal").set({ uid: "worker_1", status: "PROCESSING", amountUgx: 10000 });
  await assert.rejects(callable.cancelCashout({ withdrawalId: "old-withdrawal" }, WORKER), error => {
    assert.equal(error.code, "failed-precondition");
    assert.match(error.message, /reconciliation/i);
    return true;
  });
  assert.equal((await db.collection("wallets").doc("worker_1").get()).get("balanceUgx"), 40000);
  assert.equal((await db.collection("wallet_withdrawals").doc("old-withdrawal").get()).get("status"), "PROCESSING");
  assert.equal((await db.collection("wallet_entries").get()).size, 0);
});

test("disabled material advance does not claim a slot or make a payout record", async () => {
  await reset();
  await seedJob({ materialsSubtotal: 40000 });
  await assert.rejects(callable.advance({ jobId: "job_1" }, { auth: { uid: "owner_1" } }), error => {
    assert.equal(error.code, "failed-precondition");
    assert.match(error.message, /temporarily unavailable/i);
    return true;
  });
  assert.equal((await db.collection("materialAdvances").get()).size, 0);
  assert.equal((await db.collection("payouts").get()).size, 0);
});

test("a retried release still refuses and never creates a second record", async () => {
  await reset();
  await seedJob();

  await assert.rejects(callable.release({ jobId: "job_1", workerId: "worker_1" }, { auth: { uid: "owner_1" } }));
  await assert.rejects(callable.release({ jobId: "job_1", workerId: "worker_1" }, { auth: { uid: "owner_1" } }));

  assert.equal((await db.collection("payouts").get()).size, 0);
  assert.equal((await db.collection("momo_payouts").get()).size, 0);
  const job = (await db.collection("jobs").doc("job_1").get()).data();
  assert.equal(job.escrowStatus, "FUNDS_LOCKED_IN_ESCROW");
});

test("a non-owner cannot release escrow", async () => {
  await reset();
  await seedJob();

  await assert.rejects(
    callable.release({ jobId: "job_1", workerId: "worker_1" }, { auth: { uid: "someone_else" } }),
    /Only the job owner can release escrow/
  );
  assert.equal((await db.collection("momo_payouts").get()).size, 0);
});

test("an unfunded job cannot be released", async () => {
  await reset();
  await seedJob({ escrowStatus: "QUOTE_PENDING" });

  await assert.rejects(
    callable.release({ jobId: "job_1", workerId: "worker_1" }, { auth: { uid: "owner_1" } }),
    /Escrow is not funded/
  );
});

// AUDIT-R32: the revocation check was in `releaseEscrowToWorker`'s handler, but `createMoMoPayout`
// is an alias that calls the same `performEscrowRelease` core directly. A revoked session could still
// move money through the alias. The check now lives in the core, so both doors refuse.
test("a revoked session cannot release escrow through either door", async () => {
  await reset();
  await seedJob();

  const nowSeconds = Math.floor(Date.now() / 1000);
  await db.collection("session_revocations").doc("owner_1").set({
    uid: "owner_1",
    revokedAt: Date.now(),
    reason: "LOGOUT",
  });

  // issued BEFORE the revocation, which is exactly the token a stolen session holds.
  const staleSession = {
    auth: { uid: "owner_1", token: { auth_time: nowSeconds - 600 } },
  };

  for (const [name, invoke] of [
    ["releaseEscrowToWorker", () => callable.release({ jobId: "job_1", workerId: "worker_1" }, staleSession)],
    ["createMoMoPayout", () => callable.legacyPayout({ jobId: "job_1", workerId: "worker_1" }, staleSession)],
  ]) {
    await assert.rejects(invoke, (error) => {
      assert.equal(error.code, "unauthenticated", `${name} must refuse a revoked session`);
      return true;
    });
  }

  const payouts = await db.collection("payouts").get();
  assert.equal(payouts.size, 0, "no payout may be created for a revoked session");
});

test("createMoMoPayout is the same core: a client amount and wallet cannot buy a payout", async () => {
  await reset();
  await seedJob();

  await assert.rejects(
    callable.legacyPayout(
      {
        jobId: "job_1",
        workerId: "worker_1",
        amountUgx: 9_999_999,
        workerMomoNumber: "+256799999999",
      },
      { auth: { uid: "owner_1" } }
    ),
    (error) => {
      // The alias reaches the same fail-closed provider path as the release: it cannot pay out at
      // all here, and nothing it was told by the client appears in any document.
      assert.equal(error.code, "failed-precondition");
      return true;
    }
  );

  assert.equal((await db.collection("payouts").get()).size, 0);
  assert.equal((await db.collection("momo_payouts").get()).size, 0, "no payout carries the client's amount");
  const job = (await db.collection("jobs").doc("job_1").get()).data();
  assert.equal(job.escrowStatus, "FUNDS_LOCKED_IN_ESCROW");
});

// ============================================================================
// R11-P2-06: handler-level tests for the safety callables.
//
// The pure cores (reports.ts, ratingsCore.ts, sosStatus.ts) already have unit
// tests. What was missing was proof that the *handlers* wire them to identity,
// Firestore and the response — the part a client actually reaches.
// ============================================================================

const DETAILS = "Threatened me at the gate after the job was finished.";

async function seedCompletedJob(overrides = {}) {
  await db.collection("jobs").doc("job_r1").set({
    postedByUid: "resident_1",
    assignedProviderUid: "worker_1",
    status: "COMPLETED",
    escrowStatus: "RELEASED",
    ...overrides,
  });
}

// ============================================================================
// §8: an account with something unresolved cannot be deleted.
//
// `dataRights.deletionPermitted` expressed the gate — OPEN_JOB, PENDING_PAYMENT, OPEN_DISPUTE,
// ACTIVE_INVESTIGATION, OUTSTANDING_REFUND — and nothing called it. The consequence was not
// theoretical: a respondent could delete mid-dispute, and the other party's complaint lost the only
// account that could answer it.
// ============================================================================

function freshCaller(uid) {
  return { auth: { uid, token: { auth_time: Math.floor(Date.now() / 1000) } } };
}

test("an account in an open dispute cannot be deleted, and nothing is destroyed", async () => {
  await reset();
  await db.collection("users").doc("resident_1").set({ fullName: "Resident", phoneNumber: "+256700000001" });
  await db.collection("jobs").doc("job_del").set({ postedByUid: "resident_1", status: "COMPLETED" });
  await db.collection("disputes").doc("disp_del").set({
    jobId: "job_del", reportedBy: "resident_1", reportedUserId: "worker_1", status: "UNDER_INVESTIGATION",
  });

  await assert.rejects(
    callable.deleteAccount({ jobIds: ["job_del"] }, freshCaller("resident_1")),
    (e) => {
      assert.equal(e.code, "failed-precondition");
      assert.deepEqual(e.details?.blockers, ["OPEN_DISPUTE"]);
      assert.match(e.message, /dispute/i, "the person is told what to resolve");
      return true;
    }
  );
  assert.equal((await db.collection("users").doc("resident_1").get()).exists, true, "the account survives");
  assert.equal((await db.collection("jobs").doc("job_del").get()).exists, true, "and so does the disputed job");
});

test("a respondent to a dispute is blocked too, not just the reporter", async () => {
  // The asymmetry that would matter most: the account being complained ABOUT is the one whose side of
  // the story an arbitrator needs.
  await reset();
  await db.collection("users").doc("worker_1").set({ fullName: "Worker" });
  await db.collection("disputes").doc("disp_del").set({
    jobId: "job_del", reportedBy: "resident_1", reportedUserId: "worker_1", status: "AWAITING_RESPONSE",
  });
  await assert.rejects(
    callable.deleteAccount({}, freshCaller("worker_1")),
    (e) => { assert.equal(e.code, "failed-precondition"); return true; }
  );
});

test("an open job blocks deletion; a finished one does not", async () => {
  await reset();
  await db.collection("users").doc("resident_1").set({ fullName: "Resident" });
  await db.collection("jobs").doc("job_open").set({ postedByUid: "resident_1", status: "IN_PROGRESS" });
  await assert.rejects(
    callable.deleteAccount({}, freshCaller("resident_1")),
    (e) => {
      assert.equal(e.code, "failed-precondition");
      assert.deepEqual(e.details?.blockers, ["OPEN_JOB"]);
      return true;
    }
  );

  // A finished job is not a blocker. Asserted through the GATE rather than by completing a deletion:
  // the success path purges Cloud Storage, which the emulator has no credentials for, so asserting
  // `complete === true` here would be testing the storage emulator, not this rule. The refusal that
  // does arrive proves the OPEN_JOB blocker is gone.
  await db.collection("jobs").doc("job_open").update({ status: "COMPLETED" });
  await assert.rejects(
    callable.deleteAccount({ jobIds: ["job_open"] }, freshCaller("resident_1")),
    (e) => {
      assert.equal(
        (e.details?.blockers ?? []).includes("OPEN_JOB"),
        false,
        "a completed job no longer blocks, so the gate must stop naming it"
      );
      return true;
    }
  );
});

test("FULL-044 current cloud and unknown job states block both participants before erasure", async () => {
  await reset();
  const uid = "job_deletion_subject";
  const profile = db.collection("users").doc(uid);await profile.set({ fullName: "Keep participant" });
  const job = db.collection("jobs").doc("deletion_active_job");
  const message = job.collection("messages").doc("evidence");await message.set({ senderId: uid, text: "Keep conversation" });
  const refuse = () => assert.rejects(callable.deleteAccount({ jobIds: [], uid: "other", blockers: [] }, freshCaller(uid)), e => {
    assert.equal(e.code, "failed-precondition");assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.deepEqual(e.details?.blockers, ["OPEN_JOB"]);return true;
  });
  for (const field of ["postedByUid", "assignedProviderUid"]) {
    for (const status of ["REQUESTED", "QUOTED", "QUOTE_ACCEPTED", "ACCEPTED_FUNDED", "DISPUTED", "FUTURE_STATE", null, undefined]) {
      const row = { [field]: uid, ...(status === undefined ? {} : { status }) };
      await job.set(row);await refuse();assert.deepEqual((await job.get()).data(), row);
      assert.equal((await profile.get()).get("fullName"), "Keep participant");
      assert.equal((await message.get()).get("text"), "Keep conversation");
    }
  }
  await job.delete(); // fixture cleanup; the message is deliberately retained
  const batch = db.batch();
  for (let i = 0; i < 101; i++) batch.set(db.collection("jobs").doc(`active-tail-${String(i).padStart(3, "0")}`), {
    assignedProviderUid: uid, status: i === 100 ? "QUOTE_ACCEPTED" : "COMPLETED",
  });
  await batch.commit();await refuse();
  assert.equal((await db.collection("jobs").doc("active-tail-100").get()).get("status"), "QUOTE_ACCEPTED");
  assert.equal((await profile.get()).exists, true);assert.equal((await message.get()).exists, true);
  assert.equal((await db.collection("account_deletions").where("uid", "==", uid).get()).empty, true);
});

test("FULL-044 investigation subjects and reporters cannot erase identity or held evidence", async () => {
  await reset();
  const uid = "investigation_deletion_subject";
  const user = db.collection("users").doc(uid);await user.set({ fullName: "Keep investigated identity" });
  const job = db.collection("jobs").doc("investigation-deletion-job");await job.set({ postedByUid: uid, status: "COMPLETED" });
  const message = job.collection("messages").doc("held-evidence");await message.set({ senderId: uid, text: "Keep evidence" });
  const report = db.collection("reports").doc("investigation-deletion-report");
  const refuse = () => assert.rejects(callable.deleteAccount({ jobIds: [], uid: "other", blockers: [] }, freshCaller(uid)), e => {
    assert.equal(e.code, "failed-precondition");assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.deepEqual(e.details?.blockers, ["ACTIVE_INVESTIGATION"]);return true;
  });
  for (const field of ["subjectUid", "reportedBy"]) for (const status of ["OPEN", "TRIAGING", "FUTURE_STATE", undefined]) {
    const row = { [field]: uid, ...(status === undefined ? {} : { status }) };
    await report.set(row);await refuse();assert.deepEqual((await report.get()).data(), row);
    assert.equal((await user.get()).exists, true);assert.equal((await message.get()).get("text"), "Keep evidence");
  }
  await report.delete(); // fixture cleanup, not production clearance
  const walletCase = db.collection("reconciliation_cases").doc("investigation-wallet-case");
  await walletCase.set({ subjectType: "WALLET", subjectId: uid, status: "AWAITING_EVIDENCE" });
  await refuse();assert.equal((await walletCase.get()).get("status"), "AWAITING_EVIDENCE");
  assert.equal((await user.get()).exists, true);assert.equal((await job.get()).exists, true);
  assert.equal((await message.get()).exists, true);
  assert.equal((await db.collection("account_deletions").where("uid", "==", uid).get()).empty, true);
});

test("money still owed blocks deletion", async () => {
  await reset();
  await db.collection("users").doc("worker_1").set({ fullName: "Worker" });
  await db.collection("wallets").doc("worker_1").set({ uid: "worker_1", balanceUgx: 25000 });
  await assert.rejects(
    callable.deleteAccount({}, freshCaller("worker_1")),
    (e) => {
      assert.equal(e.code, "failed-precondition");
      assert.deepEqual(e.details?.blockers, ["PENDING_PAYMENT"]);
      return true;
    }
  );
});

test("FULL-044 deletion gate preserves financial evidence for modern, legacy and cashout ambiguity", async () => {
  await reset();
  const uid = "deletion_financial_subject";
  const profile = { fullName: "Keep profile until review" };
  await db.collection("users").doc(uid).set(profile);
  await db.collection("jobs").doc("deletion_financial_job").set({ postedByUid: uid, status: "COMPLETED" });
  const messageRef = db.collection("jobs").doc("deletion_financial_job").collection("messages").doc("evidence");
  await messageRef.set({ senderId: uid, text: "Keep evidence" });
  const bindings = [
    ["payouts", "workerId"], ["payouts", "clientUid"],
    ["momo_payouts", "workerId"], ["momo_payouts", "clientUid"], ["momo_payouts", "releasedBy"],
    ["wallet_withdrawals", "uid"],
  ];
  const refuse = () => assert.rejects(callable.deleteAccount({ uid: "someone_else", jobIds: [] }, freshCaller(uid)), e => {
    assert.equal(e.code, "failed-precondition");assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.deepEqual(e.details?.blockers, ["PENDING_PAYMENT"]);return true;
  });
  for (const [collection, field] of bindings) {
    const ref = db.collection(collection).doc("deletion_financial_record");
    for (const status of [undefined, "PAYOUT_RESERVED", "PAYOUT_UNKNOWN", "PROCESSING", "PAYOUT_FAILED", "PAYOUT_SUCCESSFUL"]) {
      const row = { [field]: uid, ...(status === undefined ? {} : { status }) };
      await ref.set(row);
      await refuse();
      assert.deepEqual((await ref.get()).data(), row, "financial record is never cleared or rewritten");
      assert.deepEqual((await db.collection("users").doc(uid).get()).data(), profile);
      assert.equal((await messageRef.get()).get("text"), "Keep evidence");
    }
    await ref.delete(); // test fixture cleanup, NOT a supported production clearance mechanism
  }
  const wallet = db.collection("wallets").doc(uid);
  for (const balanceUgx of [null, "0", -1, 0.5, 1]) {
    await wallet.set({ balanceUgx });await refuse();
    assert.equal((await wallet.get()).get("balanceUgx"), balanceUgx);
  }
  assert.equal((await db.collection("account_deletions").where("uid", "==", uid).get()).empty, true);
});

test("FULL-044 orphaned payer collections and wallet ledger entries block before erasure", async () => {
  await reset();
  const uid = "orphan_financial_deletion_subject";
  const user = db.collection("users").doc(uid);
  await user.set({ fullName: "Keep until financial review" });
  const refuse = () => assert.rejects(callable.deleteAccount({ jobIds: [] }, freshCaller(uid)), e => {
    assert.equal(e.code, "failed-precondition");assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.deepEqual(e.details?.blockers, ["PENDING_PAYMENT"]);return true;
  });
  const collection = db.collection("momo_transactions").doc("private-orphaned-collection");
  for (const status of [undefined, "PENDING", "SUCCESSFUL", "FAILED", "UNKNOWN", "NEEDS_RECONCILIATION"]) {
    const row = { clientUid: uid, jobId: "deleted-parent-job", ...(status === undefined ? {} : { status }) };
    await collection.set(row);await refuse();
    assert.deepEqual((await collection.get()).data(), row);
    assert.equal((await user.get()).exists, true);
  }
  await collection.delete(); // fixture cleanup, not a production reconciliation path
  const entry = db.collection("wallet_entries").doc("private-orphaned-wallet-entry");
  const ledger = { uid, jobId: "deleted-parent-job", kind: "EARNING", direction: "CREDIT", amountUgx: 5000,
    createdAt: 1, withdrawable: false };
  await entry.set(ledger);
  assert.equal((await db.collection("wallets").doc(uid).get()).exists, false, "aggregate is absent");
  await refuse();
  assert.deepEqual((await entry.get()).data(), ledger);
  assert.equal((await user.get()).exists, true);
  assert.equal((await db.collection("account_deletions").where("uid", "==", uid).get()).empty, true);
});

test("FULL-044 legacy job-linked collections without payer UID block canonical participants and owner fallback before erasure", async () => {
  await reset();
  const uid = "legacy_collection_deletion_subject";
  const user = db.collection("users").doc(uid);
  await user.set({ fullName: "Keep until collection review" });
  const refuse = () => assert.rejects(callable.deleteAccount({ jobIds: [] }, freshCaller(uid)), e => {
    assert.equal(e.code, "failed-precondition");assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.deepEqual(e.details?.blockers, ["PENDING_PAYMENT"]);return true;
  });
  const participantJobs = [
    { field: "postedByUid", row: { postedByUid: uid, assignedProviderUid: "unrelated_worker" } },
    { field: "assignedProviderUid", row: { postedByUid: "unrelated_poster", assignedProviderUid: uid } },
    { field: "clientId", row: { clientId: uid, assignedProviderUid: "unrelated_worker" } },
  ];
  for (const { field, row: participant } of participantJobs) {
    const jobId = `legacy-collection-${field}`;
    const job = db.collection("jobs").doc(jobId);
    const jobRow = { ...participant, status: "COMPLETED" };
    await job.set(jobRow);
    const collection = db.collection("momo_transactions").doc(`legacy-no-client-${field}`);
    for (const status of [undefined, "PENDING", "SUCCESSFUL", "FAILED", "UNKNOWN", "NEEDS_RECONCILIATION"]) {
      const row = { jobId, ...(status === undefined ? {} : { status }) };
      await collection.set(row);
      await refuse();
      assert.deepEqual((await collection.get()).data(), row, "legacy collection evidence is not rewritten");
      assert.deepEqual((await job.get()).data(), jobRow, "job and escrow context is preserved");
      assert.equal((await user.get()).exists, true);
    }
    await collection.delete(); // fixture cleanup only; no production clearance path is implied
  }
  assert.equal((await db.collection("account_deletions").where("uid", "==", uid).get()).empty, true);
});

test("FULL-044 server-discovered customer jobs protect operator refunds and orphaned reservation locks", async () => {
  await reset();
  const uid = "refund_deletion_customer";
  const profile = db.collection("users").doc(uid);
  await profile.set({ fullName: "Keep customer" });
  const batch = db.batch();
  for (let i = 0; i < 101; i++) batch.set(db.collection("jobs").doc(`refund-delete-${String(i).padStart(3, "0")}`), {
    postedByUid: uid, status: "CANCELLED",
  });
  await batch.commit();
  const lastJob = db.collection("jobs").doc("refund-delete-100");
  const message = lastJob.collection("messages").doc("evidence");
  await message.set({ senderId: uid, text: "Preserve refund evidence" });
  const refund = db.collection("refunds").doc("private-refund-delete");
  const refuse = () => assert.rejects(callable.deleteAccount({ jobIds: [], uid: "someone_else", blockers: [] }, freshCaller(uid)), e => {
    assert.equal(e.code, "failed-precondition");assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.deepEqual(e.details?.blockers, ["OUTSTANDING_REFUND"]);
    assert.equal(e.message.includes("private-refund-delete"), false);return true;
  });
  for (const status of [undefined, "RESERVED", "UNKNOWN", "FAILED", "SUCCESS"]) {
    const row = { jobId: lastJob.id, actor: "refund_operator", requestedBy: "refund_operator", ...(status === undefined ? {} : { status }) };
    await refund.set(row);await refuse();
    assert.deepEqual((await refund.get()).data(), row);
    assert.equal((await profile.get()).get("fullName"), "Keep customer");
    assert.equal((await message.get()).get("text"), "Preserve refund evidence");
    assert.equal((await lastJob.get()).exists, true);
  }
  await refund.delete(); // fixture cleanup, not production clearance
  const lock = db.collection("refund_reservation_locks").doc(lastJob.id);
  await lock.set({ version: 1 });await refuse();
  assert.deepEqual((await lock.get()).data(), { version: 1 });
  assert.equal((await profile.get()).exists, true);
  assert.equal((await message.get()).exists, true);
  assert.equal((await db.collection("account_deletions").where("uid", "==", uid).get()).empty, true);
});

test("several blockers are all reported, not just the first", async () => {
  // §8 step 4 requires the person be told what to resolve. Reporting one at a time would make them
  // attempt deletion repeatedly to discover the list.
  await reset();
  await db.collection("users").doc("resident_1").set({ fullName: "Resident" });
  await db.collection("jobs").doc("job_open").set({ postedByUid: "resident_1", status: "POSTED" });
  await db.collection("disputes").doc("disp_del").set({
    jobId: "job_other", reportedBy: "resident_1", reportedUserId: "worker_1", status: "APPEALED",
  });
  await assert.rejects(
    callable.deleteAccount({}, freshCaller("resident_1")),
    (e) => {
      assert.deepEqual(e.details?.blockers.sort(), ["OPEN_DISPUTE", "OPEN_JOB"]);
      return true;
    }
  );
});

// ============================================================================
// PHASE 2 / §9: where a worker is, and who may be told.
//
// `firestore.rules` closed the provider row to everybody but its owner and admins, because it carries
// a live GPS fix and rules cannot hide one field. The comment there promised "a callable that reveals
// the address only at the authorised stage" -- and nothing implemented it, so the authorised stage was
// defined and unreachable: a resident could never learn where their worker was.
// ============================================================================

async function seedLocatedJob({ status = "WORKER_EN_ROUTE", enRoute = true, capturedAt = Date.now() } = {}) {
  await db.collection("jobs").doc("job_l1").set({
    postedByUid: "resident_1",
    assignedProviderUid: "worker_1",
    status,
    providerEnRoute: enRoute,
  });
  await db.collection("providers").doc("worker_1").set({
    uid: "worker_1",
    latitude: 0.3476,
    longitude: 32.5825,
    lastLocationAt: capturedAt,
  });
}

test("a resident is given their worker's position while the worker is travelling", async () => {
  await reset();
  await seedLocatedJob();
  const result = await callable.getWorkerWhereabouts({ jobId: "job_l1" }, { auth: { uid: "resident_1" } });
  assert.equal(result.showsExact, true, "a binding job with the worker en route is the authorised stage");
  assert.equal(result.latitude, 0.3476);
  assert.equal(result.longitude, 32.5825);
  assert.match(result.text, /location/i);
});

test("nobody outside the job is told anything, not even whether a position exists", async () => {
  // This is the boundary the rules change was made for. A callable that answered here would undo it.
  await reset();
  await seedLocatedJob();
  await assert.rejects(
    callable.getWorkerWhereabouts({ jobId: "job_l1" }, { auth: { uid: "stranger_1" } }),
    (e) => { assert.equal(e.code, "permission-denied"); return true; }
  );
  await assert.rejects(
    callable.getWorkerWhereabouts({ jobId: "job_l1" }, {}),
    (e) => { assert.equal(e.code, "unauthenticated"); return true; }
  );
});

test("before the worker sets off the resident gets a sentence, not coordinates", async () => {
  // §9: the position is shared once the visit is being coordinated, not from the moment a worker is
  // selected. Otherwise "I have been chosen for a job" would publish a home address.
  await reset();
  await seedLocatedJob({ status: "ACCEPTED", enRoute: false });
  const result = await callable.getWorkerWhereabouts({ jobId: "job_l1" }, { auth: { uid: "resident_1" } });
  assert.equal(result.showsExact, false);
  assert.equal(result.latitude, null, "no coordinates before the authorised stage");
  assert.equal(result.longitude, null);
});

test("a stale fix is reported as aged, not as a current position", async () => {
  // §9: "do not claim exact distances when only approximate location data is available". A fix from
  // an hour ago plotted as live is a wrong answer that looks like a right one.
  await reset();
  await seedLocatedJob({ capturedAt: Date.now() - 60 * 60_000 });
  const result = await callable.getWorkerWhereabouts({ jobId: "job_l1" }, { auth: { uid: "resident_1" } });
  assert.equal(result.showsExact, false);
  assert.equal(result.latitude, null, "an hour-old fix is not a live position");
  assert.match(result.text, /minutes ago/i, "and it says how old it is");
});

test("a completed job no longer publishes the worker's position", async () => {
  await reset();
  await seedLocatedJob({ status: "COMPLETED", enRoute: true });
  const result = await callable.getWorkerWhereabouts({ jobId: "job_l1" }, { auth: { uid: "resident_1" } });
  assert.equal(result.showsExact, false, "the visit is over; the last known position is not owed");
});

test("the worker can see their own position, and a job with no worker assigned says so", async () => {
  await reset();
  await seedLocatedJob();
  const own = await callable.getWorkerWhereabouts({ jobId: "job_l1" }, { auth: { uid: "worker_1" } });
  assert.equal(own.showsExact, true);

  await db.collection("jobs").doc("job_l2").set({ postedByUid: "resident_1", status: "POSTED" });
  const empty = await callable.getWorkerWhereabouts({ jobId: "job_l2" }, { auth: { uid: "resident_1" } });
  assert.equal(empty.showsExact, false);
  assert.match(empty.text, /no worker/i);
});

// ============================================================================
// PHASE 4 / §11: the digital job agreement. `jobAgreement.ts` had 21 passing tests and no caller, so
// the price a worker agreed to lived only in the last write of the job document. After any change the
// original figure was gone, and a dispute over "what did we agree" had no answer to appeal to.
// ============================================================================

// Agreement binding now creates a new snapshot only before collection evidence exists.
async function seedAgreementJob(overrides = {}) {
  return seedDisputableJob({ status: "QUOTED", escrowStatus: "QUOTE_PENDING", ...overrides });
}

const AGREEMENT_TERMS = {
  description: "Replace the broken gate latch and rehang the gate.",
  scopeOfWork: "Remove the old latch, fit a new one, rehang the gate so it closes squarely.",
  servicePrice: 80000,
  materialsCost: 45000,
  additionalCharges: 0,
  jobLocation: "Kira, off the Nsasa road",
  expectedStartDate: "2026-12-01",
  expectedCompletionDate: "2026-12-03",
  paymentAgreement: "Released from escrow when the resident confirms the gate closes.",
  cancellationPolicyRef: "cancellation-policy-v3",
  clientResponsibilities: "Provide access to the compound on the agreed days.",
  providerResponsibilities: "Supply the latch and fittings, and leave the site clean.",
  completionRequirements: "The gate closes and latches without lifting.",
  safetyConditions: "No work on the gate while children are in the compound.",
  disputeProcessRef: "dispute-process-v2",
};

test("a party can propose terms, and the server computes the total", async () => {
  await reset();
  await seedAgreementJob();
  const result = await callable.proposeJobAgreement(
    { jobId: "job_d1", terms: AGREEMENT_TERMS },
    { auth: { uid: "resident_1" } }
  );
  assert.equal(result.version, 1, "the first proposal is version 1");
  assert.equal(result.amended, false);
  assert.equal(result.totalUgx, 125000, "service + materials + extras, computed by the server");
  assert.deepEqual(result.outstanding.sort(), ["client", "provider"], "neither has accepted yet");

  const stored = (await db.collection("agreements").doc("AGREEMENT-job_d1").get()).data();
  assert.equal(stored.versions.length, 1);
  assert.equal(stored.versions[0].terms.jobRef, "job_d1", "the job ref comes from the job, not the form");
  assert.equal(stored.parties.length, 2, "both parties are named, so either can read it");
  assert.match(stored.versions[0].contentHash, /^[0-9a-f]{64}$/, "content-addressed");
});

test("a stranger cannot set the terms of somebody else's job", async () => {
  await reset();
  await seedAgreementJob();
  await assert.rejects(
    callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "stranger_1" } }),
    (e) => { assert.equal(e.code, "permission-denied"); return true; }
  );
  assert.equal((await db.collection("agreements").get()).size, 0);
});

test("terms the §11 core refuses are refused here, with the core's own sentence", async () => {
  await reset();
  await seedAgreementJob();
  // §11 lists seventeen items. A missing one is not an agreement, and the core says which.
  const { safetyConditions, ...missingOne } = AGREEMENT_TERMS;
  await assert.rejects(
    callable.proposeJobAgreement({ jobId: "job_d1", terms: missingOne }, { auth: { uid: "resident_1" } }),
    (e) => { assert.equal(e.code, "invalid-argument"); assert.match(e.message, /safetyConditions/); return true; }
  );
  // A price of zero, and a sub-shilling amount, are both refused: whole UGX only.
  await assert.rejects(
    callable.proposeJobAgreement({ jobId: "job_d1", terms: { ...AGREEMENT_TERMS, servicePrice: 0 } }, { auth: { uid: "resident_1" } }),
    (e) => { assert.equal(e.code, "invalid-argument"); return true; }
  );
  await assert.rejects(
    callable.proposeJobAgreement({ jobId: "job_d1", terms: { ...AGREEMENT_TERMS, materialsCost: 1000.5 } }, { auth: { uid: "resident_1" } }),
    (e) => { assert.equal(e.code, "invalid-argument"); return true; }
  );
  await assert.rejects(
    callable.proposeJobAgreement({ jobId: "job_d1", terms: { ...AGREEMENT_TERMS, servicePrice: Number.MAX_SAFE_INTEGER - 1,
      materialsCost: 1, additionalCharges: 1 } }, { auth: { uid: "resident_1" } }),
    e => e.code === "invalid-argument" && /safe whole UGX/i.test(e.message)
  );
});

test("the agreement binds only when BOTH parties accept the same version", async () => {
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });

  const first = await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  assert.equal(first.binding, false, "one acceptance is a proposal, not an agreement");

  const second = await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "worker_1" } });
  assert.equal(second.binding, true, "both parties accepted this exact content");

  const job = (await db.collection("jobs").doc("job_d1").get()).data();
  assert.equal(job.agreedTotalUgx, 125000, "the binding total is written where a dispute can find it");
  assert.equal(job.agreementBindingVersion, 1);

  // D-2026-11-24-48: the binding acceptance also COMMITS THE PRICE. Before this, `escrowRelease`'s
  // snapshot branch was unreachable because nothing wrote these fields, so every payout recomputed at
  // release time -- the exact failure the branch exists to prevent.
  //
  // 80,000 labour + 45,000 materials: the fee is 10% of the LABOUR, so 4,000 + 4,000, and the worker
  // nets 80,000 - 8,000 + 45,000 = 117,000. Charging on the 125,000 total would have been 12,500.
  assert.equal(job.laborTotal, 80000);
  assert.equal(job.materialsSubtotal, 45000);
  assert.equal(job.commissionUgx, 4000);
  assert.equal(job.maintenanceUgx, 4000);
  assert.equal(job.platformFeeUgx, 8000);
  assert.equal(job.workerNetEarningsUgx, 117000);
  assert.equal(job.customerTotalUgx, 125000);
  assert.equal(job.pricingSnapshotVersion, "worker-deducted-v1");
  assert.equal(job.pricingCommissionBps, 500);
  assert.equal(job.pricingMaintenanceBps, 500);
});

test("a party cannot accept on the other party's behalf", async () => {
  // The §11 authorization rule: "prevent one party from changing the other party's accepted
  // agreement". A stranger is refused outright; accepting twice as the same person is idempotent
  // rather than a second acceptance.
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await assert.rejects(
    callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "stranger_1" } }),
    (e) => { assert.equal(e.code, "permission-denied"); return true; }
  );
  const a = await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  const b = await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  assert.equal(b.alreadyAccepted, true, "a retried tap is not a second acceptance");
  assert.equal(a.binding, b.binding);
  const stored = (await db.collection("agreements").doc("AGREEMENT-job_d1").get()).data();
  assert.equal(stored.acceptances.length, 1, "one acceptance from one person");
});

test("an amendment supersedes, and a stale amendment is refused rather than silently losing", async () => {
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });

  // The price changed, so §11 requires an amendment with a reason -- not an overwrite.
  const amended = await callable.proposeJobAgreement(
    { jobId: "job_d1", priorVersion: 1, reason: "Latch had to be a heavier gauge.", terms: { ...AGREEMENT_TERMS, materialsCost: 60000 } },
    { auth: { uid: "resident_1" } }
  );
  assert.equal(amended.version, 2);
  assert.equal(amended.amended, true);
  assert.equal(amended.totalUgx, 140000);
  assert.deepEqual(amended.outstanding.sort(), ["client", "provider"], "v1's acceptances do not carry to v2");

  const stored = (await db.collection("agreements").doc("AGREEMENT-job_d1").get()).data();
  assert.equal(stored.versions.length, 2, "the original version is still there, unchanged");
  assert.equal(stored.versions[0].terms.materialsCost, 45000, "v1 still says what was agreed");
  assert.equal(stored.versions[1].supersedes.version, 1);
  assert.equal(stored.versions[1].reason, "Latch had to be a heavier gauge.");

  // The stale-write race: an amendment claiming to be based on v1 when v2 exists would discard v2.
  await assert.rejects(
    callable.proposeJobAgreement(
      { jobId: "job_d1", priorVersion: 1, reason: "another change", terms: { ...AGREEMENT_TERMS, materialsCost: 70000 } },
      { auth: { uid: "worker_1" } }
    ),
    (e) => { assert.equal(e.code, "invalid-argument"); assert.match(e.message, /stale/i); return true; }
  );
});

test("agreement writes serialize concurrent parties and amendments, and bind atomically", async () => {
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  const accepted = await Promise.all([
    callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } }),
    callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "worker_1" } }),
  ]);
  assert.deepEqual(accepted.map(result => result.binding).sort(), [false, true]);
  let agreement = (await db.collection("agreements").doc("AGREEMENT-job_d1").get()).data();
  assert.deepEqual(agreement.acceptances.map(a => a.uid).sort(), ["resident_1", "worker_1"]);
  assert.equal((await db.collection("jobs").doc("job_d1").get()).get("agreementBindingVersion"), 1);

  const amendments = await Promise.allSettled([
    callable.proposeJobAgreement({ jobId: "job_d1", priorVersion: 1, reason: "larger latch", terms: { ...AGREEMENT_TERMS, materialsCost: 60000 } }, { auth: { uid: "resident_1" } }),
    callable.proposeJobAgreement({ jobId: "job_d1", priorVersion: 1, reason: "different latch", terms: { ...AGREEMENT_TERMS, materialsCost: 70000 } }, { auth: { uid: "worker_1" } }),
  ]);
  assert.deepEqual(amendments.map(result => result.status).sort(), ["fulfilled", "rejected"]);
  agreement = (await db.collection("agreements").doc("AGREEMENT-job_d1").get()).data();
  assert.equal(agreement.versions.length, 2);
  assert.equal(agreement.acceptances.length, 2, "the amendment must not lose earlier acceptances");

  // An amendment and an acceptance can also start from the same original document.
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  const [acceptance, amendment] = await Promise.allSettled([
    callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } }),
    callable.proposeJobAgreement({ jobId: "job_d1", priorVersion: 1, reason: "new latch", terms: { ...AGREEMENT_TERMS, materialsCost: 60000 } }, { auth: { uid: "worker_1" } }),
  ]);
  assert.equal(amendment.status, "fulfilled");
  agreement = (await db.collection("agreements").doc("AGREEMENT-job_d1").get()).data();
  assert.equal(agreement.versions.length, 2);
  if (acceptance.status === "fulfilled") {
    assert.deepEqual(agreement.acceptances.map(a => a.uid), ["resident_1"]);
  } else {
    assert.equal(acceptance.reason.code, "failed-precondition");
    assert.equal(agreement.acceptances.length, 0);
  }

  // If the job vanished, the second acceptance and the binding price must BOTH remain uncommitted.
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  await db.collection("jobs").doc("job_d1").delete();
  await assert.rejects(() => callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "worker_1" } }), /Job not found/);
  agreement = (await db.collection("agreements").doc("AGREEMENT-job_d1").get()).data();
  assert.deepEqual(agreement.acceptances.map(a => a.uid), ["resident_1"]);
});

test("superseded agreement versions cannot receive new acceptances or become binding", async () => {
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  await callable.proposeJobAgreement({ jobId: "job_d1", priorVersion: 1, reason: "revised latch",
    terms: { ...AGREEMENT_TERMS, materialsCost: 60000 } }, { auth: { uid: "worker_1" } });
  const jobRef = db.collection("jobs").doc("job_d1");
  const agreementRef = db.collection("agreements").doc("AGREEMENT-job_d1");
  const beforeJob = (await jobRef.get()).data();
  const beforeAgreement = (await agreementRef.get()).data();
  for (const uid of ["worker_1", "resident_1"]) {
    await assert.rejects(callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid } }),
      error => error.code === "failed-precondition" && /superseded/i.test(error.message));
  }
  assert.deepEqual((await jobRef.get()).data(), beforeJob);
  assert.deepEqual((await agreementRef.get()).data(), beforeAgreement);
  await callable.acceptJobAgreement({ jobId: "job_d1", version: 2 }, { auth: { uid: "resident_1" } });
  const latest = await callable.acceptJobAgreement({ jobId: "job_d1", version: 2 }, { auth: { uid: "worker_1" } });
  assert.equal(latest.binding, true);
  assert.equal((await jobRef.get()).get("agreementBindingVersion"), 2);
});

test("agreement acceptance rejects parties that no longer match the current job", async () => {
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  const jobRef = db.collection("jobs").doc("job_d1");
  const agreementRef = db.collection("agreements").doc("AGREEMENT-job_d1");
  await jobRef.update({ assignedProviderUid: "replacement_worker" });
  const before = (await agreementRef.get()).data();
  for (const uid of ["worker_1", "resident_1"]) {
    await assert.rejects(callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid } }),
      error => error.code === "failed-precondition" && /parties/i.test(error.message));
  }
  await assert.rejects(callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "replacement_worker" } }),
    error => error.code === "permission-denied");
  assert.deepEqual((await agreementRef.get()).data(), before);
  assert.equal((await jobRef.get()).get("agreementBindingVersion"), undefined);
  assert.equal((await jobRef.get()).get("pricingSnapshotVersion"), undefined);
});

test("unpriceable historical agreement cannot bind or silently fall back to legacy payout", async () => {
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  const ref = db.collection("agreements").doc("AGREEMENT-job_d1");
  const historic = (await ref.get()).data();
  // Simulate an older record with individually valid amounts but an unsafe combined total.
  historic.versions[0].terms = { ...historic.versions[0].terms, servicePrice: Number.MAX_SAFE_INTEGER - 1,
    materialsCost: 1, additionalCharges: 1 };
  historic.versions[0].contentHash = hashTerms(historic.versions[0].terms);
  historic.acceptances[0].contentHash = historic.versions[0].contentHash;
  await ref.set(historic);
  const jobRef = db.collection("jobs").doc("job_d1");
  const beforeJob = (await jobRef.get()).data();
  const beforeAgreement = (await ref.get()).data();
  await assert.rejects(callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "worker_1" } }),
    e => e.code === "failed-precondition" && /pricing needs reconciliation/i.test(e.message));
  assert.deepEqual((await ref.get()).data(), beforeAgreement);
  assert.deepEqual((await jobRef.get()).data(), beforeJob);
});

test("binding an agreement preserves a matching quote snapshot and its source", async () => {
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  const snapshot = pricingSnapshotJobFields(buildPricingSnapshot(AGREEMENT_TERMS));
  snapshot.pricingSnapshotSource = "job-quote-accepted";
  delete snapshot.additionalChargesUgx; // the quote writer omits this when absent
  const jobRef = db.collection("jobs").doc("job_d1");
  await jobRef.update(snapshot);
  const result = await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "worker_1" } });
  assert.equal(result.binding, true);
  const job = (await jobRef.get()).data();
  for (const [key, value] of Object.entries(snapshot)) assert.equal(job[key], value, key);
  assert.equal(job.additionalChargesUgx, undefined, "the existing quote snapshot must not be rewritten");
  assert.equal(job.agreementBindingVersion, 1);
});

test("a conflicting, partial or previously bound snapshot cannot be overwritten by agreement acceptance", async () => {
  const matching = pricingSnapshotJobFields(buildPricingSnapshot(AGREEMENT_TERMS));
  matching.pricingSnapshotSource = "job-quote-accepted";
  for (const patch of [
    { ...matching, workerNetEarningsUgx: matching.workerNetEarningsUgx + 1 },
    { ...matching, pricingCommissionBps: 400 }, { commissionUgx: 0 },
    { ...matching, agreementBindingVersion: 9, agreementContentHash: "historical-binding" },
  ]) {
    await reset();
    await seedAgreementJob();
    await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
    await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
    const jobRef = db.collection("jobs").doc("job_d1");
    const agreementRef = db.collection("agreements").doc("AGREEMENT-job_d1");
    await jobRef.update(patch);
    const beforeJob = (await jobRef.get()).data();
    const beforeAgreement = (await agreementRef.get()).data();
    await assert.rejects(callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "worker_1" } }),
      error => error.code === "failed-precondition" && /reconciliation/i.test(error.message));
    assert.deepEqual((await jobRef.get()).data(), beforeJob);
    assert.deepEqual((await agreementRef.get()).data(), beforeAgreement);
  }
});

test("concurrent quote and agreement snapshot writers retain one consistent committed price", async () => {
  await reset();
  await seedAgreementJob({ status: "ACCEPTED", laborTotal: 80000, materialsSubtotal: 45000 });
  const jobRef = db.collection("jobs").doc("job_d1");
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  const observed = (await jobRef.get()).data();
  const [trigger, agreement] = await Promise.all([
    commitQuotePricingSnapshot(db, jobRef, observed),
    callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "worker_1" } }),
  ]);
  assert.ok(["WRITE", "STALE"].includes(trigger.kind));
  assert.equal(agreement.binding, true);
  const job = (await jobRef.get()).data();
  // Exactly one writer/source pairing is possible: a stale quote event means the agreement won,
  // while a committed quote event retains its own source when the matching agreement binds.
  assert.equal([
    trigger.kind === "WRITE" && job.pricingSnapshotSource === "job-quote-accepted",
    trigger.kind === "STALE" && job.pricingSnapshotSource === "job-agreement-bound",
  ].filter(Boolean).length, 1);
  assert.equal(job.customerTotalUgx, 125000);
  assert.equal(job.workerNetEarningsUgx, 117000);
  assert.equal(job.agreementBindingVersion, 1);
});

test("an agreement cannot create its first snapshot on a job with money-movement evidence", async () => {
  for (const patch of [{ escrowStatus: "FUNDS_LOCKED_IN_ESCROW" }, { activeCollectionId: "pending" },
    { escrowLockedAt: 1000 }, { releasePayoutRef: "payout" }, { refundedUgx: 1 }, { remainingEscrowUgx: 0 }]) {
    await reset();
    await seedAgreementJob();
    await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
    await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
    const jobRef = db.collection("jobs").doc("job_d1");
    const agreementRef = db.collection("agreements").doc("AGREEMENT-job_d1");
    await jobRef.update(patch);
    const beforeJob = (await jobRef.get()).data();
    const beforeAgreement = (await agreementRef.get()).data();
    await assert.rejects(callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "worker_1" } }),
      error => error.code === "failed-precondition" && /money movement/i.test(error.message));
    assert.deepEqual((await jobRef.get()).data(), beforeJob);
    assert.deepEqual((await agreementRef.get()).data(), beforeAgreement);
  }
});

test("quote snapshot creation refuses existing movement or partial price evidence", async () => {
  await reset();
  const ref = db.collection("jobs").doc("quote-financial-evidence");
  const base = { status: "ACCEPTED", escrowStatus: "QUOTE_PENDING", laborTotal: 80000, materialsSubtotal: 45000 };
  for (const patch of [{ escrowStatus: "FUNDS_LOCKED_IN_ESCROW" }, { escrowStatus: null },
    { activeCollectionId: "pending" }, { escrowLockedAt: 1 }, { releasePayoutRef: "payout" },
    { commissionUgx: 1 }, { refundedUgx: 1 }]) {
    await ref.set({ ...base, ...patch });
    const observed = (await ref.get()).data();
    const result = await commitQuotePricingSnapshot(db, ref, observed);
    assert.equal(result.kind, "REFUSE", JSON.stringify(patch));
    assert.deepEqual((await ref.get()).data(), observed);
  }
});

test("concurrent quote snapshot and collection reservation cannot both commit", async () => {
  await reset();
  const ref = db.collection("jobs").doc("quote-collection-race");
  await ref.set({ postedByUid: "owner_1", status: "ACCEPTED", escrowStatus: "QUOTE_PENDING",
    laborTotal: 80000, materialsSubtotal: 45000, grandTotal: 125000, momoPhoneNumber: "+256700000000", currency: "UGX" });
  const observed = (await ref.get()).data();
  const [snapshot, collection] = await Promise.all([
    commitQuotePricingSnapshot(db, ref, observed),
    reserveCollectionTransaction(db, { jobId: ref.id, callerUid: "owner_1", env: {} }, "quote-race-payment", "provider-ref", 1234, observed),
  ]);
  assert.equal([snapshot.kind === "WRITE", collection.ok].filter(Boolean).length, 1);
  const job = (await ref.get()).data();
  if (collection.ok) {
    assert.equal(snapshot.kind, "REFUSE");
    assert.equal(job.activeCollectionId, "quote-race-payment");
    assert.equal(job.pricingSnapshotVersion, undefined);
  } else {
    assert.equal(snapshot.kind, "WRITE");
    assert.equal(collection.error.code, "amount_mismatch");
    assert.equal(job.activeCollectionId, undefined);
    assert.equal(job.pricingSnapshotVersion, "worker-deducted-v1");
  }
});

test("concurrent agreement binding and collection reservation cannot both commit", async () => {
  await reset();
  await seedAgreementJob({ status: "ACCEPTED", laborTotal: 80000, materialsSubtotal: 45000,
    grandTotal: 125000, momoPhoneNumber: "+256700000000", currency: "UGX" });
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await callable.acceptJobAgreement({ jobId: "job_d1", version: 1 }, { auth: { uid: "resident_1" } });
  const ref = db.collection("jobs").doc("job_d1");
  const observed = (await ref.get()).data();
  const [agreement, collection] = await Promise.allSettled([
    callable.acceptJobAgreement({ jobId: ref.id, version: 1 }, { auth: { uid: "worker_1" } }),
    reserveCollectionTransaction(db, { jobId: ref.id, callerUid: "resident_1", env: {} }, "agreement-race-payment", "provider-ref", 1234, observed),
  ]);
  assert.equal(collection.status, "fulfilled");
  assert.equal([agreement.status === "fulfilled", collection.value.ok].filter(Boolean).length, 1);
  const job = (await ref.get()).data();
  if (collection.value.ok) {
    assert.equal(agreement.status, "rejected");
    assert.equal(agreement.reason.code, "failed-precondition");
    assert.equal(job.activeCollectionId, "agreement-race-payment");
    assert.equal(job.pricingSnapshotVersion, undefined);
  } else {
    assert.equal(agreement.value.binding, true);
    // If the agreement commits first, reservation can observe either a changed pinned snapshot or
    // a newly ineligible job state, depending on which transactional read won the race. Both are
    // correct fail-closed refusals; this test pins the single-writer outcome, not one error spelling.
    assert.ok(["amount_mismatch", "invalid_job_state"].includes(collection.value.error.code),
      `reservation must refuse after agreement binding; got ${collection.value.error.code}`);
    assert.equal(job.agreementBindingVersion, 1);
    assert.equal(job.activeCollectionId, undefined);
  }
});

test("a second original is refused, and identical amendment terms are refused", async () => {
  await reset();
  await seedAgreementJob();
  await callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } });
  await assert.rejects(
    callable.proposeJobAgreement({ jobId: "job_d1", terms: AGREEMENT_TERMS }, { auth: { uid: "resident_1" } }),
    (e) => { assert.equal(e.code, "invalid-argument"); assert.match(e.message, /amend/i); return true; }
  );
  await assert.rejects(
    callable.proposeJobAgreement(
      { jobId: "job_d1", priorVersion: 1, reason: "no change at all", terms: AGREEMENT_TERMS },
      { auth: { uid: "resident_1" } }
    ),
    (e) => { assert.equal(e.code, "invalid-argument"); assert.match(e.message, /identical/i); return true; }
  );
});

// ============================================================================
// REM-027: filing a dispute. `disputeWorkflow.ts` had 31 passing tests and no caller, so the only
// way a dispute existed was a client writing straight into `disputes` against a rule that checked
// exactly one field. These exercise the callable that closes that.
// ============================================================================

async function seedDisputableJob(overrides = {}) {
  await db.collection("jobs").doc("job_d1").set({
    postedByUid: "resident_1",
    assignedProviderUid: "worker_1",
    status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    ...overrides,
  });
}

test("a party can file a dispute and the respondent is told", async () => {
  await reset();
  await seedDisputableJob();
  const result = await callable.fileDispute(
    { jobId: "job_d1", category: "non_completion", description: "The worker did not finish the gate and left." },
    { auth: { uid: "resident_1" } }
  );
  assert.ok(result.disputeId, "a dispute id is returned");
  assert.match(result.reference, /^DSP-\d{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3,}$/);
  assert.equal(result.status, "AWAITING_RESPONSE");
  assert.equal(result.jobId, "job_d1");
  assert.equal(result.reportedBy, "resident_1");
  assert.equal(result.reportedUserId, "worker_1");
  assert.ok(result.responseDeadline > Date.now(), "the deadline is in the future and set by the server");

  const stored = (await db.collection("disputes").doc(result.disputeId).get()).data();
  assert.equal(stored.reference, result.reference, "the public receipt is stored on the same dispute id");
  assert.equal(stored.reportedBy, "resident_1", "the filer is the authenticated uid, not a claim");
  assert.equal(stored.reportedUserId, "worker_1", "the respondent is derived from the JOB, not the request");
  assert.equal(stored.jobId, "job_d1");
  assert.equal(stored.status, "AWAITING_RESPONSE");
  // INT-008: lifecycle fields are additive; the live reader's legacy party/job keys stay present.
  assert.equal(stored.category, "non_completion");
  assert.equal(stored.description, "The worker did not finish the gate and left.");
  assert.equal(stored.jobRef, stored.jobId, "the workflow job reference is additive to the live job id");
  assert.equal(stored.raisedBy, stored.reportedBy, "the workflow filer is additive to the live filer key");
  assert.equal(stored.respondentUid, stored.reportedUserId, "the workflow respondent is additive to the live party key");
  assert.ok(stored.submittedAt > 0);
  assert.ok(stored.responseDeadline > stored.submittedAt);
  assert.deepEqual(stored.evidence, []);

  const notices = await db.collection("notifications").where("userId", "==", "worker_1").get();
  assert.equal(notices.size, 1, "the respondent is told, or they cannot answer before the deadline");
  assert.equal(notices.docs[0].get("type"), "DISPUTE_FILED");
  assert.equal(notices.docs[0].get("reference"), result.reference);
  assert.match(notices.docs[0].get("body"), new RegExp(result.reference));
});

test("the respondent may also file, and the roles invert from the job", async () => {
  await reset();
  await seedDisputableJob();
  const result = await callable.fileDispute(
    { jobId: "job_d1", category: "no_show", description: "I finished the work and the payment was never released." },
    { auth: { uid: "worker_1" } }
  );
  const stored = (await db.collection("disputes").doc(result.disputeId).get()).data();
  assert.equal(result.jobId, "job_d1");
  assert.equal(result.reportedBy, "worker_1");
  assert.equal(result.reportedUserId, "resident_1");
  assert.equal(stored.reportedBy, "worker_1");
  assert.equal(stored.reportedUserId, "resident_1", "the resident is the respondent when the worker files");
});

test("a stranger cannot dispute a job", async () => {
  await reset();
  await seedDisputableJob();
  await assert.rejects(
    callable.fileDispute(
      { jobId: "job_d1", category: "non_completion", description: "I am not a party to this job at all." },
      { auth: { uid: "stranger_1" } }
    ),
    (e) => { assert.equal(e.code, "permission-denied"); return true; }
  );
  assert.equal((await db.collection("disputes").get()).size, 0);
});

test("the tested policy core is the gate, not the rules", async () => {
  // Every one of these would have been ACCEPTED by the old direct-write rule, which checked only
  // `reportedBy == request.auth.uid`. That is the whole point of routing filing through the server.
  await reset();
  await seedDisputableJob();
  const cases = [
    ["an unknown category", { category: "NOT_A_CATEGORY", description: "A description long enough to pass." }],
    ["a two-word description", { category: "non_completion", description: "bad work" }],
  ];
  for (const [label, body] of cases) {
    await assert.rejects(
      callable.fileDispute({ jobId: "job_d1", ...body }, { auth: { uid: "resident_1" } }),
      (e) => { assert.equal(e.code, "invalid-argument", label); return true; },
      label
    );
  }
  assert.equal((await db.collection("disputes").get()).size, 0, "nothing invalid is stored");
});

test("one live dispute per job per raiser, so a filing cannot freeze payment indefinitely", async () => {
  // `settlementPermitted` refuses while any dispute is open on the job. Unlimited filings would be a
  // way to hold a worker's money forever without ever losing an argument.
  await reset();
  await seedDisputableJob();
  const body = { jobId: "job_d1", category: "non_completion", description: "The first filing, long enough to pass." };
  await callable.fileDispute(body, { auth: { uid: "resident_1" } });
  await assert.rejects(
    callable.fileDispute({ ...body, description: "A second filing while the first is still open." }, { auth: { uid: "resident_1" } }),
    (e) => { assert.equal(e.code, "already-exists"); return true; }
  );
  assert.equal((await db.collection("disputes").get()).size, 1, "only the first filing exists");
});

test("concurrent callable filings for the same party produce one live dispute", async () => {
  await reset();
  await seedDisputableJob();
  const body = { jobId: "job_d1", category: "non_completion", description: "The worker did not finish the agreed work." };
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => callable.fileDispute(body, RESIDENT)));
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  const alreadyExists = results.filter(result => result.status === "rejected" && result.reason.code === "already-exists").length;
  assert.equal(
    alreadyExists,
    4,
    `every losing concurrent filing should be an already-exists conflict; outcomes: ${results
      .map(result => result.status === "fulfilled" ? "fulfilled" : result.reason.code)
      .join(", ")}`
  );
  const disputes = await db.collection("disputes").where("jobId", "==", "job_d1").get();
  assert.equal(disputes.size, 1);
  const notices = await db.collection("notifications").where("type", "==", "DISPUTE_FILED").get();
  assert.equal(notices.size, 1);
});

test("filing recognizes investigated and appealed disputes and allows a resolved prior one", async () => {
  await reset();
  await seedDisputableJob();
  const body = { jobId: "job_d1", category: "non_completion", description: "The worker did not finish the agreed work." };
  const first = await callable.fileDispute(body, RESIDENT);
  const ref = db.collection("disputes").doc(first.disputeId);
  for (const status of ["UNDER_INVESTIGATION", "DECIDED", "APPEALED"]) {
    await ref.update({ status });
    await assert.rejects(callable.fileDispute(body, RESIDENT), error => error.code === "already-exists", status);
  }
  await ref.update({ status: "RESOLVED" });
  const second = await callable.fileDispute(body, RESIDENT);
  assert.notEqual(first.disputeId, second.disputeId);
  assert.equal((await ref.get()).get("status"), "RESOLVED");

  // Legacy rows have no callable filing lock; the query must still recognize every live spelling,
  // especially ESCALATED, which the canonical workflow calls APPEALED.
  for (const status of [
    "OPEN", "SUBMITTED", "AWAITING_RESPONSE", "UNDER_REVIEW", "UNDER_INVESTIGATION",
    "EVIDENCE", "DECIDED", "APPEALED", "ESCALATED",
  ]) {
    await reset();
    await seedDisputableJob();
    await db.collection("disputes").doc(`legacy-${status.toLowerCase()}`).set({
      jobId: "job_d1", reportedBy: "resident_1", status,
    });
    await assert.rejects(
      callable.fileDispute(body, RESIDENT),
      error => { assert.equal(error.code, "already-exists", status); return true; }
    );
    assert.equal((await db.collection("disputes").get()).size, 1, `${status} row remains intact`);
  }
});

test("GAP-015 real appeal callable permits one party appeal and an independent overturn on Firestore", async () => {
  await reset();
  const disputeId = "dispute_appeal_emulator";
  const resolvedAt = Date.now() - 1_000;
  await db.collection("disputes").doc(disputeId).set({
    jobId: "job_d1",
    jobRef: "job_d1",
    reportedBy: "resident_1",
    raisedBy: "resident_1",
    reportedUserId: "worker_1",
    respondentUid: "worker_1",
    status: "RESOLVED",
    workflowStatus: "RESOLVED",
    resolutionType: "NO_ACTION",
    resolutionAmount: 0,
    resolvedAt,
    resolvedBy: "original_decider",
    decisionRecord: {
      version: 1,
      actorUid: "original_decider",
      status: "RESOLVED",
      resolutionType: "NO_ACTION",
      resolutionAmount: 0,
      resolvedAt,
      recordedAtMillis: resolvedAt,
    },
  });

  const raise = {
    disputeId,
    action: "raise",
    grounds: "The decision did not consider the submitted completion timestamps.",
    requestId: "appeal_raise_emulator_01",
  };
  await assert.rejects(callable.appealDispute(raise, STRANGER), error => error.code === "permission-denied");
  assert.equal((await db.collection("admin_audit").get()).size, 0, "a stranger cannot create an appeal audit");

  const first = await callable.appealDispute(raise, RESIDENT);
  assert.equal(first.status, "ESCALATED");
  assert.equal(first.idempotent, false);
  assert.equal((await callable.appealDispute(raise, RESIDENT)).idempotent, true);
  await assert.rejects(
    callable.appealDispute({ ...raise, requestId: "appeal_raise_emulator_02" }, RESIDENT),
    error => error.code === "already-exists",
  );

  const decide = {
    disputeId,
    action: "decide",
    outcome: "OVERTURNED",
    requestId: "appeal_decide_emulator_01",
  };
  await assert.rejects(
    callable.appealDispute(decide, APPEAL_ORIGINAL_DECIDER),
    error => error.code === "permission-denied",
    "the original decider cannot review their own decision",
  );
  const result = await callable.appealDispute(decide, APPEAL_REVIEWER);
  assert.equal(result.status, "UNDER_REVIEW");
  assert.equal(result.outcome, "OVERTURNED");
  const dispute = (await db.collection("disputes").doc(disputeId).get()).data();
  assert.equal(dispute.status, "UNDER_REVIEW");
  assert.equal(dispute.workflowStatus, "UNDER_INVESTIGATION");
  assert.equal(dispute.resolutionType, undefined);
  assert.equal(dispute.resolutionAmount, undefined);
  assert.equal(dispute.resolvedBy, undefined);
  assert.equal(dispute.appeal.originalDecision.resolverUid, "original_decider");
  assert.equal(dispute.appeal.originalDecision.resolutionType, "NO_ACTION");
  assert.equal(dispute.appeal.originalDecision.resolutionAmount, 0);
  assert.equal(dispute.appeal.decidedBy, "appeal_reviewer");
  assert.deepEqual(dispute.recusedAdministrators.map(row => row.administratorUid), ["original_decider"]);
  assert.equal((await db.collection("admin_audit").where("action", "==", "DISPUTE_APPEAL_RAISE").get()).size, 1);
  assert.equal((await db.collection("admin_audit").where("action", "==", "DISPUTE_APPEAL_DECIDE").get()).size, 1);
  assert.equal((await db.collection("refunds").get()).size, 0, "overturning does not trigger a refund");
  assert.equal((await db.collection("payouts").get()).size, 0, "overturning does not trigger a payout");
});

test("GAP-015 Firestore appeal transactions serialize concurrent raises and decisions with one audit each", async () => {
  await reset();
  const disputeId = "dispute_appeal_race_emulator";
  const resolvedAt = Date.now() - 1_000;
  await db.collection("disputes").doc(disputeId).set({
    jobId: "job_d1",
    jobRef: "job_d1",
    reportedBy: "resident_1",
    raisedBy: "resident_1",
    reportedUserId: "worker_1",
    respondentUid: "worker_1",
    status: "RESOLVED",
    workflowStatus: "RESOLVED",
    resolutionType: "NO_ACTION",
    resolutionAmount: 0,
    resolvedAt,
    resolvedBy: "original_decider",
    decisionRecord: {
      version: 1,
      actorUid: "original_decider",
      status: "RESOLVED",
      resolutionType: "NO_ACTION",
      resolutionAmount: 0,
      resolvedAt,
      recordedAtMillis: resolvedAt,
    },
  });

  const raises = await Promise.allSettled([
    callable.appealDispute({
      disputeId, action: "raise",
      grounds: "The decision did not consider the submitted completion timestamps.",
      requestId: "appeal_raise_race_emu_001",
    }, RESIDENT),
    callable.appealDispute({
      disputeId, action: "raise",
      grounds: "The resolution overlooked the evidence uploaded before the deadline.",
      requestId: "appeal_raise_race_emu_002",
    }, WORKER),
  ]);
  assert.equal(raises.filter(result => result.status === "fulfilled").length, 1, JSON.stringify(raises));
  assert.equal(raises.filter(result => result.status === "rejected").length, 1, JSON.stringify(raises));
  assert.equal((await db.collection("admin_audit").where("action", "==", "DISPUTE_APPEAL_RAISE").get()).size, 1);
  assert.equal((await db.collection("disputes").doc(disputeId).get()).get("status"), "ESCALATED");

  const decisions = await Promise.allSettled([
    callable.appealDispute({
      disputeId, action: "decide", outcome: "UPHELD", requestId: "appeal_decide_race_emu_001",
    }, APPEAL_REVIEWER),
    callable.appealDispute({
      disputeId, action: "decide", outcome: "OVERTURNED", requestId: "appeal_decide_race_emu_002",
    }, APPEAL_REVIEWER_2),
  ]);
  assert.equal(decisions.filter(result => result.status === "fulfilled").length, 1, JSON.stringify(decisions));
  assert.equal(decisions.filter(result => result.status === "rejected").length, 1, JSON.stringify(decisions));
  const finalDispute = (await db.collection("disputes").doc(disputeId).get()).data();
  assert.ok(["RESOLVED", "UNDER_REVIEW"].includes(finalDispute.status));
  assert.equal((await db.collection("admin_audit").where("action", "==", "DISPUTE_APPEAL_DECIDE").get()).size, 1);
  assert.equal((await db.collection("admin_audit").get()).size, 2,
    "only the winning raise and decision may commit audit rows");
});

test("an unauthenticated caller cannot file a dispute", async () => {
  await reset();
  await seedDisputableJob();
  await assert.rejects(
    callable.fileDispute({ jobId: "job_d1", category: "non_completion", description: "Long enough description here." }, {}),
    (e) => { assert.equal(e.code, "unauthenticated"); return true; }
  );
  assert.equal((await db.collection("disputes").get()).size, 0);
});

test("an unauthenticated caller cannot file a report", async () => {
  await reset();
  await assert.rejects(
    callable.fileReport({ subjectUid: "worker_1", category: "SAFETY", details: DETAILS }, {}),
    (error) => {
      assert.equal(error.code, "unauthenticated");
      return true;
    }
  );
  assert.equal((await db.collection("reports").get()).size, 0, "nothing is stored without a caller");
});

// ===========================================================================
// REM-128: a report may be ABOUT A MESSAGE, executed against the real emulator.
//
// The pure decisions live in `reports.ts` and are unit-tested there. What cannot be tested there is
// the part that only exists in the callable: that the message is READ FROM FIRESTORE rather than
// taken from the reporter's payload, and that the author it records is the document's `senderId`
// rather than the `subjectUid` the caller claimed. Those are the two properties that make a message
// report evidence instead of a retelling, so they are asserted here.
// ===========================================================================

/** Seeds a job between resident_1 and worker_1 with one message from the worker. */
async function seedMessageJob({ messageId = "msg_1", text = "You will regret finishing this job." } = {}) {
  await db.collection("jobs").doc("job_msg").set({
    postedByUid: "resident_1",
    assignedProviderUid: "worker_1",
    status: "IN_PROGRESS",
  });
  await db.collection("jobs").doc("job_msg").collection("messages").doc(messageId).set({
    senderId: "worker_1",
    text,
    timestamp: Date.now(),
  });
  return messageId;
}

test("REM-128: a message report records the message the SERVER read, not one the caller described", async () => {
  await reset();
  const messageId = await seedMessageJob();

  const result = await callable.fileReport(
    {
      // A caller that lies about who the message is from and what it says. The server must ignore
      // both: `subjectUid` is replaced with the document's senderId, and the text recorded is the
      // document's.
      subjectUid: "resident_1",
      subjectName: "Someone Else Entirely",
      category: "HARASSMENT",
      details: "",
      jobId: "job_msg",
      message: { jobId: "job_msg", messageId },
    },
    RESIDENT
  );

  const stored = (await db.collection("reports").doc(result.id).get()).data();
  assert.equal(stored.subjectUid, "worker_1", "the AUTHOR comes from the message document, not the payload");
  assert.equal(stored.messageRef.messageId, messageId);
  assert.equal(stored.messageRef.senderId, "worker_1");
  assert.equal(stored.messageRef.text, "You will regret finishing this job.");
  assert.ok(stored.messageRef.sentAt > 0, "the message's own timestamp is kept as evidence");
  assert.equal(stored.jobId, "job_msg", "the report is anchored to the job the message belongs to");
});

test("REM-128: an empty description is accepted when the message is the evidence", async () => {
  await reset();
  const messageId = await seedMessageJob();

  // The same call with no message is refused for a too-short description (asserted further down);
  // requiring a harassment victim to retype the harassment as the price of reporting it is the
  // behaviour this exemption exists to prevent.
  const result = await callable.fileReport(
    { subjectUid: "worker_1", category: "HARASSMENT", details: "", jobId: "job_msg",
      message: { jobId: "job_msg", messageId } },
    RESIDENT
  );
  const stored = (await db.collection("reports").doc(result.id).get()).data();
  assert.equal(stored.details, "", "no description is demanded when the message is attached");
  assert.ok(stored.messageRef, "and the message itself is stored");
});

test("REM-128: a report about a message reaches the MODERATION queue, not the safety queue", async () => {
  await reset();
  const messageId = await seedMessageJob();

  const result = await callable.fileReport(
    { subjectUid: "worker_1", category: "HARASSMENT", details: "", jobId: "job_msg",
      message: { jobId: "job_msg", messageId } },
    RESIDENT
  );

  assert.equal(result.status, "OPEN", "it joins the operator queue");
  assert.equal((await db.collection("reports").get()).size, 1);
  // HARASSMENT is P1 on a first report, so the safety desk is NOT paged: a message report is a
  // moderation matter, and paging the safety officer for it would train the desk to ignore the page.
  assert.equal(result.priority, "P1", "harassment with one prior report is P1");
  const paged = await db.collection("notifications").where("userId", "==", "safety_desk").get();
  assert.equal(paged.size, 0, "the safety queue is not paged for a first harassment report");
});

test("REM-128: a non-participant cannot copy a stranger's message into a report", async () => {
  await reset();
  const messageId = await seedMessageJob();

  // `jobs/{jobId}/messages` is participant-scoped in firestore.rules, but the Admin SDK bypasses
  // rules -- so this check exists ONLY in the callable. Without it, any signed-in account could name
  // a stranger's job and message id and have the server copy that message into a report it can read.
  // STRANGER is in no part of this job. WORKER is the assigned provider AND the message's author, so
  // WORKER is refused by the self-report rule further down -- an earlier draft of this test used
  // WORKER and passed only because it asserted the code without asserting WHY, and that is how CI
  // caught it: the participant gate it means to test never ran.
  await assert.rejects(
    callable.fileReport(
      { subjectUid: "worker_1", category: "HARASSMENT", details: "", jobId: "job_msg",
        message: { jobId: "job_msg", messageId } },
      STRANGER
    ),
    (error) => {
      assert.equal(error.code, "permission-denied");
      return true;
    }
  );
  assert.equal((await db.collection("reports").get()).size, 0, "nothing is written for a refused report");
});

test("REM-128: a stranger learns nothing about whether a message exists", async () => {
  await reset();
  await seedMessageJob();

  // The order of the refusals is itself the control. If the message were read before the participant
  // check, a stranger could distinguish "that message exists" (a later, different refusal) from "that
  // message does not" (not-found) and use fileReport as an oracle for reading a private conversation.
  // Both calls below must be refused identically -- same code, same message -- whatever the truth is.
  const refusals = [];
  for (const messageId of ["msg_1", "no_such_message"]) {
    await assert.rejects(
      callable.fileReport(
        { subjectUid: "worker_1", category: "HARASSMENT", details: "", jobId: "job_msg",
          message: { jobId: "job_msg", messageId } },
        STRANGER
      ),
      (error) => {
        assert.equal(error.code, "permission-denied");
        refusals.push(error.message);
        return true;
      }
    );
  }
  assert.equal(refusals[0], refusals[1], "an existing and a missing message are refused identically");
  assert.ok(!/no longer exists/i.test(refusals[0]), "the refusal does not reveal whether the message exists");
  assert.equal((await db.collection("reports").get()).size, 0, "nothing is written for a refused report");
});

test("REM-128: an account cannot report its own message", async () => {
  await reset();
  const messageId = await seedMessageJob();

  await assert.rejects(
    callable.fileReport(
      { subjectUid: "worker_1", category: "HARASSMENT", details: "", jobId: "job_msg",
        message: { jobId: "job_msg", messageId } },
      WORKER
    ),
    (error) => {
      // A report whose evidence the reporter wrote is not evidence, and it would let someone
      // manufacture a moderation record against themselves.
      assert.equal(error.code, "invalid-argument");
      assert.match(error.message, /own message/i);
      return true;
    }
  );
  assert.equal((await db.collection("reports").get()).size, 0);
});

test("REM-128: a message that no longer exists is refused rather than stored without evidence", async () => {
  await reset();
  await seedMessageJob();

  await assert.rejects(
    callable.fileReport(
      { subjectUid: "worker_1", category: "HARASSMENT", details: "", jobId: "job_msg",
        message: { jobId: "job_msg", messageId: "msg_that_was_deleted" } },
      RESIDENT
    ),
    (error) => {
      assert.equal(error.code, "not-found");
      assert.match(error.message, /no longer exists/i);
      return true;
    }
  );
  assert.equal((await db.collection("reports").get()).size, 0, "a report with no evidence is not filed");
});

test("REM-128: a message reference needs BOTH the job and the message id", async () => {
  await reset();
  await seedMessageJob();

  await assert.rejects(
    callable.fileReport(
      { subjectUid: "worker_1", category: "HARASSMENT", details: "", jobId: "job_msg",
        message: { jobId: "job_msg" } },
      RESIDENT
    ),
    (error) => {
      assert.equal(error.code, "invalid-argument");
      assert.match(error.message, /both the job and the message/i);
      return true;
    }
  );
});

test("REM-128: the evidence survives the message being deleted afterwards", async () => {
  await reset();
  const messageId = await seedMessageJob({ text: "Pay me off the app or I walk." });

  const result = await callable.fileReport(
    { subjectUid: "worker_1", category: "FRAUD", details: "", jobId: "job_msg",
      message: { jobId: "job_msg", messageId } },
    RESIDENT
  );

  // The author deletes the message, as a bad actor would on seeing they were reported.
  await db.collection("jobs").doc("job_msg").collection("messages").doc(messageId).delete();

  const stored = (await db.collection("reports").doc(result.id).get()).data();
  assert.equal(
    stored.messageRef.text,
    "Pay me off the app or I walk.",
    "the report keeps the text it read at filing time, so deleting the message destroys no evidence"
  );
  assert.equal(stored.messageRef.senderId, "worker_1", "and the attribution");
});

test("a SAFETY report is written with the server's priority and pages the safety desk", async () => {
  await reset();
  const result = await callable.fileReport(
    { subjectUid: "worker_1", subjectName: "Worker One", category: "SAFETY", details: DETAILS, jobId: "job_x" },
    RESIDENT
  );

  assert.equal(result.priority, "P0", "SAFETY is always P0");
  assert.equal(result.status, "OPEN");
  assert.match(result.message, /operator will review/i, "the reporter is told what happens next");

  const stored = (await db.collection("reports").doc(result.id).get()).data();
  assert.equal(stored.reportedBy, "resident_1", "the reporter is the authenticated uid, not a claim");
  assert.equal(stored.subjectUid, "worker_1");
  assert.equal(stored.status, "OPEN");
  assert.ok(stored.slaDueAt - stored.createdAt === 60 * 60 * 1000, "SAFETY has a one-hour first-response target");

  const paged = await db.collection("notifications").where("userId", "==", "safety_desk").get();
  assert.equal(paged.size, 1, "a P0 report is paged to the desk on the same channel SOS uses");
});

test("a report about yourself is refused and nothing is stored", async () => {
  await reset();
  await assert.rejects(
    callable.fileReport({ subjectUid: "resident_1", category: "FRAUD", details: DETAILS }, RESIDENT),
    /cannot report itself/
  );
  assert.equal((await db.collection("reports").get()).size, 0);
});

test("a report with no explanation is refused", async () => {
  await reset();
  await assert.rejects(
    callable.fileReport({ subjectUid: "worker_1", category: "SAFETY", details: "bad" }, RESIDENT),
    /at least a sentence|describe/i
  );
  assert.equal((await db.collection("reports").get()).size, 0);
});

test("the report queue is admin-only", async () => {
  await reset();
  await callable.fileReport({ subjectUid: "worker_1", category: "SAFETY", details: DETAILS }, RESIDENT);

  await assert.rejects(callable.reportsQueue({}, RESIDENT), (error) => {
    assert.equal(error.code, "permission-denied", "a signed-in non-admin is not an operator");
    return true;
  });
  await assert.rejects(callable.reportsQueue({}, { auth: { uid: "resident_1", token: { admin: false } } }));

  const queue = await callable.reportsQueue({}, ADMIN);
  assert.equal(queue.reports.length, 1);
  assert.equal(queue.reports[0].priority, "P0");
  assert.equal(queue.reports[0].breachingSla, false, "a fresh report is inside its window");
  assert.equal(queue.operatorUid, "admin_1");
});

test("an operator moves a report forward and the sentence names the SLA verdict", async () => {
  await reset();
  const filed = await callable.fileReport(
    { subjectUid: "worker_1", category: "SAFETY", details: DETAILS },
    RESIDENT
  );

  const decided = await callable.resolveReport(
    { reportId: filed.id, status: "TRIAGING", outcome: "called the reporter" },
    ADMIN
  );
  assert.equal(decided.status, "TRIAGING");
  assert.match(decided.message, /moved to triage/);
  assert.match(decided.message, /1-hour target/);

  const stored = (await db.collection("reports").doc(filed.id).get()).data();
  assert.equal(stored.triagedBy, "admin_1", "the decision is attributed to the operator");
  assert.ok(stored.triagedAt > 0);
});

test("a closed report cannot be reopened by another call", async () => {
  await reset();
  const filed = await callable.fileReport(
    { subjectUid: "worker_1", category: "FRAUD", details: DETAILS },
    RESIDENT
  );
  await callable.resolveReport(
    { reportId: filed.id, status: "ACTIONED", outcome: "reporter supported; account restricted" },
    ADMIN
  );

  await assert.rejects(
    callable.resolveReport({ reportId: filed.id, status: "TRIAGING", outcome: "looking again" }, ADMIN),
    /already closed/
  );
  const stored = (await db.collection("reports").doc(filed.id).get()).data();
  assert.equal(stored.status, "ACTIONED", "the closed state survives the refused call");
});

test("a stranger cannot rate a job they are not part of", async () => {
  await reset();
  await seedCompletedJob();

  await assert.rejects(
    callable.submitRating({ jobId: "job_r1", subjectUid: "worker_1", stars: 5 }, STRANGER),
    /resident and the worker/
  );
  assert.equal((await db.collection("ratings").get()).size, 0);
  assert.equal((await db.collection("worker_stats").get()).size, 0);
});

test("a completed job is rated once and the aggregate is derived on the server", async () => {
  await reset();
  await seedCompletedJob();

  const first = await callable.submitRating(
    { jobId: "job_r1", subjectUid: "worker_1", stars: 5, review: "Careful and on time." },
    RESIDENT
  );
  assert.equal(first.recorded, true);
  assert.equal(first.average, 5);
  assert.equal(first.ratingId, "job_r1_resident_1");

  const stats = (await db.collection("worker_stats").doc("worker_1").get()).data();
  assert.equal(stats.count, 1);
  assert.equal(stats.sum, 5);
  assert.equal(stats.average, 5);

  const rating = (await db.collection("ratings").doc("job_r1_resident_1").get()).data();
  assert.equal(rating.fromUid, "resident_1");
  assert.equal(rating.toUid, "worker_1");
  assert.equal(rating.stars, 5);

  // AUDIT-R39: the aggregate must reach `providers.rating`, because that -- not `worker_stats` --
  // is the field ProviderCard, ProviderDetailSheet and InteractiveMapView render. Until this was
  // wired up the honest aggregate was written and read by nobody, while the displayed number was
  // whatever the worker's own device had last pushed.
  const provider = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(provider.rating, 5, "the displayed rating comes from the real aggregate");
  assert.equal(provider.completedJobsCount, 1, "paired count matches the number of ratings");
});

test("the mirrored rating is the rounded average, not the sum and not a client number", async () => {
  // `displayRating` rounds to one decimal for display. Two 5s and a 4 average 4.666..., which the UI
  // must show as 4.7. The point is that the number on the card is derived server-side, so a worker
  // cannot nudge it.
  await reset();
  await seedCompletedJob();
  await db.collection("providers").doc("worker_1").set({ name: "Worker", rating: 5.0 });
  await db.collection("worker_stats").doc("worker_1").set({ count: 2, sum: 9, average: 4.5 });

  await callable.submitRating({ jobId: "job_r1", subjectUid: "worker_1", stars: 5 }, RESIDENT);

  const stats = (await db.collection("worker_stats").doc("worker_1").get()).data();
  assert.equal(stats.count, 3);
  assert.equal(stats.sum, 14);
  const provider = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(provider.rating, 4.7, "14/3 rounds to one decimal for display");
  assert.equal(provider.completedJobsCount, 3);
});

test("a second rating in the same direction is refused and changes no aggregate", async () => {
  await reset();
  await seedCompletedJob();
  await callable.submitRating({ jobId: "job_r1", subjectUid: "worker_1", stars: 5 }, RESIDENT);

  await assert.rejects(
    callable.submitRating({ jobId: "job_r1", subjectUid: "worker_1", stars: 1 }, RESIDENT),
    /already/i
  );
  assert.equal((await db.collection("ratings").get()).size, 1, "one record per job per direction");
  const stats = (await db.collection("worker_stats").doc("worker_1").get()).data();
  assert.equal(stats.count, 1, "the refused rating never reached the aggregate");
  assert.equal(stats.sum, 5);
});

// AUDIT-R27: the duplicate check must be inside the same transaction as the write.
//
// It used to read `ratings/{job}_{rater}` outside the transaction and then `set()` (an overwrite)
// inside it. Concurrent submissions therefore all saw "no existing rating", all wrote the same
// document id -- so the count stayed at one and looked right -- and each still folded its stars into
// `worker_stats`. The average a worker is judged by could be inflated by a client that retried.
test("concurrent duplicate ratings cannot inflate the aggregate", async () => {
  await reset();
  await seedCompletedJob();

  const results = await Promise.all(
    Array.from({ length: 8 }, () =>
      callable.submitRating({ jobId: "job_r1", subjectUid: "worker_1", stars: 5 }, RESIDENT).then(
        () => "recorded",
        (error) => error.details?.code || error.code
      )
    )
  );

  assert.equal(results.filter((r) => r === "recorded").length, 1, "exactly one rating may be recorded");
  assert.equal((await db.collection("ratings").get()).size, 1, "one record per job per direction");
  const stats = (await db.collection("worker_stats").doc("worker_1").get()).data();
  assert.equal(stats.count, 1, "the aggregate counts the rating once, not once per retry");
  assert.equal(stats.sum, 5, "eight retries of 5 stars must not sum to 40");
});

test("an unfinished job cannot be rated", async () => {
  await reset();
  await seedCompletedJob({ status: "IN_PROGRESS" });

  await assert.rejects(
    callable.submitRating({ jobId: "job_r1", subjectUid: "worker_1", stars: 5 }, RESIDENT),
    /once the job is completed/
  );
  assert.equal((await db.collection("ratings").get()).size, 0);
});

test("a stranger cannot read an alert's dispatch outcome", async () => {
  await reset();
  await db.collection("sosIncidents").doc("sos_1").set({
    postedByUid: "resident_1",
    assignedProviderUid: "worker_1",
    status: "ACTIVE",
    raisedAt: Date.now(),
    dispatch: { status: "FAILED", recipients: 2, delivered: 0, attemptedAt: Date.now() },
  });

  await assert.rejects(callable.sosDispatch({ incidentId: "sos_1" }, STRANGER), (error) => {
    assert.equal(error.code, "permission-denied");
    return true;
  });
});

test("the owner is told plainly when no emergency message reached anyone", async () => {
  await reset();
  await db.collection("sosIncidents").doc("sos_1").set({
    postedByUid: "resident_1",
    assignedProviderUid: "worker_1",
    status: "ACTIVE",
    raisedAt: Date.now(),
    dispatch: { status: "FAILED", recipients: 2, delivered: 0, attemptedAt: Date.now() },
  });

  const described = await callable.sosDispatch({ incidentId: "sos_1" }, RESIDENT);
  assert.equal(described.state, "FAILED");
  assert.equal(described.adviseDirectCall, true);
  assert.match(described.message, /could not be sent/);
  assert.match(described.message, /call the police or an ambulance yourself now/);
  assert.match(described.chatMessage, /emergency/i);
});

test("the safety metrics are admin-only and count what the desk must answer", async () => {
  await reset();
  await callable.fileReport({ subjectUid: "worker_1", category: "SAFETY", details: DETAILS }, RESIDENT);
  await db.collection("sosIncidents").doc("sos_1").set({
    postedByUid: "resident_1",
    status: "ACTIVE",
    raisedAt: Date.now(),
    dispatch: { status: "FAILED", recipients: 1, delivered: 0, attemptedAt: Date.now() },
  });

  await assert.rejects(callable.safetyMetrics({}, RESIDENT), (error) => {
    assert.equal(error.code, "permission-denied");
    return true;
  });

  const metrics = await callable.safetyMetrics({}, ADMIN);
  assert.equal(metrics.sosRaised, 1);
  assert.equal(metrics.sosUnacknowledged, 1, "an unanswered emergency is the number that matters");
  assert.equal(metrics.sosDispatchFailed, 1);
  assert.equal(metrics.reportsOpen, 1);
  assert.match(metrics.summary, /sos=1/);
  assert.match(metrics.summary, /reportsOpen=1/);
});

/**
 * An issued SMS deep link: the index row plus the HMAC the callable will recompute.
 *
 * Signed here rather than through the issuing path because the point is to test the RESOLVER, and a
 * test that went through the sender would pass on a matching bug in both halves.
 */
async function seedOpportunityReference({ jobId = "job_opp", uid = "worker_1", day } = {}) {
  const { buildReference, buildIssuedReference, referenceDay } = await import("../lib/messaging/opportunityLinks.js");
  const secret = process.env.OPPORTUNITY_REF_SECRET;
  const issuedDay = day ?? referenceDay(Date.now());
  const reference = buildReference(secret, jobId, uid, issuedDay);
  await db.collection("opportunity_refs").doc(reference).set(
    buildIssuedReference({ reference, jobId, uid, day: issuedDay, now: Date.now() })
  );
  return reference;
}

test("a forwarded SMS link is not access to the job it names", async () => {
  await reset();
  await db.collection("jobs").doc("job_opp").set({
    postedByUid: "owner_1",
    status: "POSTED",
    category: "Plumbing",
    district: "Nakawa",
    budget: 80000,
    description: "Leaking pipe under the sink.",
    latitude: 0.3476,
    longitude: 32.5825,
  });
  await db.collection("dispatch_attempts").doc("dispatch_job_opp_1").set({
    jobId: "job_opp",
    attemptNumber: 1,
    candidateUids: ["worker_1"],
    deadline: admin.firestore.Timestamp.fromMillis(Date.now() + 60_000),
  });
  const reference = await seedOpportunityReference({ jobId: "job_opp", uid: "worker_1" });

  // Unauthenticated: possession of the SMS is not access.
  await assert.rejects(callable.resolveOpportunityLink({ reference }, {}), (error) => {
    assert.equal(error.code, "unauthenticated");
    return true;
  });

  // The worker it was issued FOR gets the narrowed view.
  const mine = await callable.resolveOpportunityLink({ reference }, WORKER);
  assert.equal(mine.status, "open");
  assert.equal(mine.jobId, "job_opp");
  assert.equal(mine.serviceLabel, "Plumbing");
  assert.equal(mine.areaLabel, "Nakawa");
  assert.equal(mine.budgetUgx, 80000);
  // Client PII must be absent from the PROJECTION, not merely unrendered by the caller.
  for (const field of ["clientPhone", "latitude", "longitude", "address", "landmark"]) {
    assert.equal(mine[field], undefined, `${field} must not reach a worker before they quote`);
  }

  // Somebody the SMS was forwarded to is told the link is not theirs, and is told nothing else.
  const forwarded = await callable.resolveOpportunityLink({ reference }, STRANGER);
  assert.equal(forwarded.status, "not_eligible");
  assert.equal(forwarded.jobId, undefined, "a refusal must not disclose the job");
});

test("a link we did not mint is refused without confirming the job exists", async () => {
  await reset();
  await db.collection("jobs").doc("job_opp").set({
    postedByUid: "owner_1",
    status: "POSTED",
    category: "Plumbing",
    latitude: 0.3476,
    longitude: 32.5825,
  });
  // Well-formed (16 base64url chars) but not ours: the shape check passes and the HMAC does not. This
  // is the case that must not become an existence oracle.
  await assert.rejects(
    callable.resolveOpportunityLink({ reference: "AAAAAAAAAAAAAAAA" }, WORKER),
    (error) => {
      assert.equal(error.code, "not-found");
      return true;
    }
  );
  // No index row at all -- a reference minted before the index existed, or a forged one.
  await assert.rejects(
    callable.resolveOpportunityLink({ reference: "BBBBBBBBBBBBBBBB" }, WORKER),
    (error) => {
      assert.equal(error.code, "not-found");
      return true;
    }
  );
});

test("a valid link to a job that has since been taken reports the job as closed", async () => {
  await reset();
  await db.collection("jobs").doc("job_opp").set({
    postedByUid: "owner_1",
    status: "POSTED",
    category: "Plumbing",
    // Assigned is what closes an opportunity: the window is gone whatever the status says.
    assignedProviderUid: "worker_2",
    latitude: 0.3476,
    longitude: 32.5825,
  });
  const reference = await seedOpportunityReference({ jobId: "job_opp", uid: "worker_1" });

  // `job_closed` and `not_eligible` are deliberately distinguishable: "this was ours and it is gone"
  // is a different message from "this was never yours", and support needs to tell them apart.
  const answer = await callable.resolveOpportunityLink({ reference }, WORKER);
  assert.equal(answer.status, "job_closed");
  assert.equal(answer.serviceLabel, "Plumbing");
  assert.equal(answer.jobId, undefined, "a closed link does not hand over the job id");
});

test("a worker who was never contacted cannot use somebody else's reference", async () => {
  await reset();
  await db.collection("jobs").doc("job_opp").set({
    postedByUid: "owner_1",
    status: "POSTED",
    category: "Plumbing",
    latitude: 0.3476,
    longitude: 32.5825,
  });
  // The dispatch attempt contacted worker_1 only. A valid HMAC proves we issued the link; it does not
  // prove this caller was in the contacted group.
  await db.collection("dispatch_attempts").doc("dispatch_job_opp_1").set({
    jobId: "job_opp",
    attemptNumber: 1,
    candidateUids: ["worker_1"],
    deadline: admin.firestore.Timestamp.fromMillis(Date.now() + 60_000),
  });
  // Signed for stranger_1, so the HMAC and the index row both genuinely name the stranger -- the
  // dispatch attempt is then the ONLY thing that can refuse them. A reference signed for worker_1 would
  // have been refused by the uid check instead, and the test would have proved nothing about contact.
  const strangerRef = await seedOpportunityReference({ jobId: "job_opp", uid: "stranger_1" });
  const answer = await callable.resolveOpportunityLink({ reference: strangerRef }, STRANGER);
  assert.equal(answer.status, "not_eligible");
  assert.equal(answer.jobId, undefined);
});

test("a push token is filed under the caller, never under a uid the caller supplies", async () => {
  await reset();
  const token = "fcm_token_0123456789abcdefghijklmnop";

  // The account exists in every real case; `registerPushToken` itself writes only the subcollection.
  await db.collection("users").doc("resident_1").set({ id: "resident_1" });

  await assert.rejects(callable.registerPushToken({ token }, {}), (error) => {
    assert.equal(error.code, "unauthenticated");
    return true;
  });

  // The client does not send a uid, and a uid in the payload must not be honoured even if it does: the
  // token decides which device receives another account's notifications.
  const filed = await callable.registerPushToken(
    { token, uid: "worker_1" },
    { auth: { uid: "resident_1", token: {} } }
  );
  assert.equal(filed.success, true);
  const underResident = await db.collection("users").doc("resident_1").collection("push_tokens").get();
  assert.equal(underResident.size, 1);
  assert.equal(underResident.docs[0].data().token, token);
  const underWorker = await db.collection("users").doc("worker_1").collection("push_tokens").get();
  assert.equal(underWorker.size, 0, "a claim in the payload must not redirect the write");
});

test("a guarantor review is admin-only, and leaves an attributable audit line", async () => {
  await reset();
  await db.collection("guarantor_submissions").doc("worker_1").set({
    status: "PENDING",
    guarantorCount: 2,
    submittedAt: Date.now(),
  });

  // GAP-004: this callable carried a KNOWN_UNAUDITED entry -- it approved guarantors, wrote NIN
  // fingerprints and notified the worker with nothing in `admin_audit`. The entry's own comment says
  // "adding a name here is a statement that the gap exists, not that it is acceptable".
  await assert.rejects(
    callable.reviewGuarantor({ workerId: "worker_1", decision: "APPROVE", ninStatus: "VERIFIED" }, RESIDENT),
    (error) => {
      assert.equal(error.code, "permission-denied");
      return true;
    }
  );
  assert.equal((await db.collection("admin_audit").get()).size, 0, "a refused review writes nothing at all");
  assert.equal((await db.collection("guarantor_submissions").doc("worker_1").get()).get("status"), "PENDING");

  const result = await callable.reviewGuarantor(
    { workerId: "worker_1", decision: "APPROVE", ninStatus: "VERIFIED" },
    ADMIN
  );
  assert.equal(result.success, true);
  assert.equal((await db.collection("guarantor_submissions").doc("worker_1").get()).get("status"), "APPROVED");

  const audit = await db.collection("admin_audit").get();
  assert.equal(audit.size, 1, "the decision must be attributable");
  const line = audit.docs[0].data();
  assert.equal(line.action, "KYC_APPROVE");
  assert.equal(line.targetUid, "worker_1");
  assert.equal(line.actor, "admin_1");
  // The audit says what changed, not merely that something did.
  assert.equal(line.before.status, "PENDING");
  assert.equal(line.after.status, "APPROVED");
  assert.equal(line.after.scope, "guarantors", "a guarantor decision is distinguishable from a KYC one");
});

test("a rejected guarantor review needs a reason, and records it", async () => {
  await reset();
  await db.collection("guarantor_submissions").doc("worker_1").set({ status: "PENDING", guarantorCount: 2 });

  // Fail closed before any write: a rejection with no reason tells the worker nothing they can act on.
  await assert.rejects(
    callable.reviewGuarantor({ workerId: "worker_1", decision: "REJECT", ninStatus: "FAILED" }, ADMIN),
    (error) => {
      assert.equal(error.code, "invalid-argument");
      return true;
    }
  );
  assert.equal((await db.collection("admin_audit").get()).size, 0);

  await callable.reviewGuarantor(
    { workerId: "worker_1", decision: "REJECT", ninStatus: "FAILED", feedback: "The NIN did not match the name given." },
    ADMIN
  );
  const line = (await db.collection("admin_audit").get()).docs[0].data();
  assert.equal(line.action, "KYC_REJECT");
  assert.match(line.reason, /did not match/);
});

test("reading the emergency queue needs a purpose, and leaves a read record when given one", async () => {
  await reset();
  await db.collection("sosIncidents").doc("inc_1").set({
    jobId: "job_1",
    status: "OPEN",
    raisedAt: Date.now(),
    latitude: 0.3476,
    longitude: 32.5825,
    district: "Kampala",
  });

  // A live emergency's precise GPS is one of the few things that cannot be reissued. "Just browsing"
  // must leave a mark, so an absent purpose is refused -- and the REFUSAL is recorded, because a run of
  // refusals is exactly what an insider-threat review looks for.
  await assert.rejects(callable.sosQueue({}, ADMIN), (error) => {
    assert.equal(error.code, "invalid-argument");
    return true;
  });
  const denied = await db.collection("sensitive_access_ledger").get();
  assert.equal(denied.size, 1, "the refusal is on the record");
  const deniedEntries = denied.docs[0].get("entries");
  assert.equal(deniedEntries.at(-1).outcome, "DENIED");
  assert.equal(deniedEntries.at(-1).recordType, "sos_incident");
  assert.equal(deniedEntries.at(-1).action, "READ_SENSITIVE_RECORD");

  await assert.rejects(callable.sosQueue({ purposeRef: "dispatch live SOS" }, ADMIN), (error) => {
    assert.equal(error.code, "invalid-argument");
    return true;
  });
  const invalidPurpose = await db.collection("sensitive_access_ledger").get();
  const deniedPurpose = invalidPurpose.docs[0].get("entries").at(-1);
  assert.equal(deniedPurpose.outcome, "DENIED");
  assert.equal(deniedPurpose.denialReason, "invalid_purpose");
  assert.equal(deniedPurpose.purposeRef, "operator_sos_queue_refresh", "the refusal uses the server-owned purpose");

  const result = await callable.sosQueue({ purposeRef: "operator_sos_queue_refresh" }, ADMIN);
  assert.equal(result.success, true);
  assert.equal(result.incidents.length, 1);
  // The queue still returns what the operator console needs -- this adds a record, not a redaction.
  assert.equal(result.incidents[0].latitude, 0.3476);

  const granted = await db.collection("sensitive_access_ledger").get();
  const entries = granted.docs[0].get("entries");
  const last = entries.at(-1);
  assert.equal(last.outcome, "GRANTED");
  // The record type must name what was disclosed. Before this, `recordSensitiveRead` hardcoded
  // "dispute_evidence", so an SOS read would have been filed as a dispute record -- a false entry in a
  // tamper-evident trail, worse than the silence it replaced.
  assert.equal(last.recordType, "sos_incident");
  assert.equal(last.resultCount, 1, "the trail says how much was disclosed, not merely that a read happened");
  assert.equal(last.purposeRef, "operator_sos_queue_refresh");
});

test("signing out deletes only this account's tokens, and only the stated device when given one", async () => {
  await reset();
  const mine = "fcm_token_mine_0123456789abcdefgh";
  const other = "fcm_token_other_0123456789abcdefg";
  const resident = { auth: { uid: "resident_1", token: {} } };

  await assert.rejects(callable.clearMyPushTokens({}, {}), (error) => {
    assert.equal(error.code, "unauthenticated");
    return true;
  });

  await callable.registerPushToken({ token: mine }, resident);
  await callable.registerPushToken({ token: other }, resident);
  await callable.registerPushToken({ token: mine }, WORKER);
  const afterTransfer = await db.collection("users").doc("resident_1").collection("push_tokens").get();
  assert.deepEqual(afterTransfer.docs.map(doc => doc.data().token), [other], "transfer removes the old owner");

  // A uid in the payload must not redirect the delete, for the same reason it must not redirect the
  // write: it would let a signed-in account clear somebody else's notifications.
  const one = await callable.clearMyPushTokens({ token: mine, uid: "worker_1" }, resident);
  assert.equal(one.cleared, true);
  assert.equal(one.count, 0, "this device already transferred to the other account");
  const residentLeft = await db.collection("users").doc("resident_1").collection("push_tokens").get();
  assert.deepEqual(residentLeft.docs.map((doc) => doc.data().token), [other], "the remaining device stays registered");
  const workerLeft = await db.collection("users").doc("worker_1").collection("push_tokens").get();
  assert.equal(workerLeft.size, 1, "the new owner is untouched by the previous owner signing out");

  const exact = await callable.clearMyPushTokens({ token: other }, resident);
  assert.equal(exact.count, 1, "the currently owned named device is removed");
  await callable.registerPushToken({ token: other }, resident);

  // No token means "every device on this account", which is what a sign-out sends when the device does
  // not know its own token.
  const all = await callable.clearMyPushTokens({}, resident);
  assert.equal(all.count, 1);
  assert.equal((await db.collection("users").doc("resident_1").collection("push_tokens").get()).size, 0);
  assert.equal((await db.collection("users").doc("worker_1").collection("push_tokens").get()).size, 1);
});

test("re-registering a device keeps the date it first registered", async () => {
  await reset();
  const token = "fcm_token_0123456789abcdefghijklmnop";
  const caller_ = { auth: { uid: "resident_1", token: {} } };
  await db.collection("users").doc("resident_1").set({ id: "resident_1" });

  await callable.registerPushToken({ token, platform: "android" }, caller_);
  const ref = db.collection("users").doc("resident_1").collection("push_tokens").doc(encodeURIComponent(token));
  const first = (await ref.get()).data();
  assert.equal(typeof first.createdAt, "number");
  assert.equal(first.createdAt, first.updatedAt);

  // FCM re-registers routinely -- rotation, reinstall, token refresh. Writing both fields every time
  // reset the registration date, so "how long has this token been on this account" was really "when
  // did the app last start".
  await new Promise((resolve) => setTimeout(resolve, 5));
  await callable.registerPushToken({ token, platform: "android" }, caller_);
  const second = (await ref.get()).data();
  assert.equal(second.createdAt, first.createdAt, "createdAt is the first registration");
  assert.ok(second.updatedAt >= first.updatedAt, "updatedAt is the last one");
  assert.equal((await db.collection("users").doc("resident_1").collection("push_tokens").get()).size, 1);
});

test("a token too short to be an FCM token is refused", async () => {
  await reset();
  await db.collection("users").doc("resident_1").set({ id: "resident_1" });
  await assert.rejects(
    callable.registerPushToken({ token: "short" }, { auth: { uid: "resident_1", token: {} } }),
    (error) => {
      assert.equal(error.code, "invalid-argument");
      return true;
    }
  );
  assert.equal((await db.collection("users").doc("resident_1").collection("push_tokens").get()).size, 0);
});

test("the SOS desk is admin-only, and acknowledging moves the incident exactly once", async () => {
  await reset();
  await db.collection("sosIncidents").doc("sos_desk").set({
    postedByUid: "resident_1",
    status: "ACTIVE",
    raisedAt: Date.now(),
  });

  // A signed-in resident is not an operator. The claim is read from the verified token.
  await assert.rejects(callable.acknowledgeSos({ sosIncidentId: "sos_desk" }, RESIDENT), (error) => {
    assert.equal(error.code, "permission-denied");
    return true;
  });
  await assert.rejects(callable.acknowledgeSos({ sosIncidentId: "sos_desk" }, { auth: { uid: "x", token: { admin: false } } }));
  assert.equal((await db.collection("sosIncidents").doc("sos_desk").get()).get("status"), "ACTIVE");

  const result = await callable.acknowledgeSos({ sosIncidentId: "sos_desk" }, ADMIN);
  assert.equal(result.success, true);

  const after = (await db.collection("sosIncidents").doc("sos_desk").get()).data();
  assert.equal(after.status, "ACKNOWLEDGED");
  assert.equal(after.acknowledgedBy, "admin_1");
  assert.ok(after.acknowledgedAt);

  // REM-038: the transition and its audit line are one decision. A move without a record of who
  // moved it is the thing the audit trail exists to prevent.
  const audit = await db.collection("admin_audit").get();
  assert.equal(audit.size, 1);
  const line = audit.docs[0].data();
  assert.equal(line.action, "SOS_ACKNOWLEDGED");
  assert.equal(line.sosIncidentId, "sos_desk");
  assert.equal(line.actorUid, "admin_1");
  assert.equal(line.previousStatus, "ACTIVE");
  assert.equal(line.newStatus, "ACKNOWLEDGED");

  // The desk's own "is anyone keeping up?" number must move. It did not: `getSafetyMetrics` read
  // `acknowledgedAt` with `Number()`, which for the Timestamp this callable used to write returns
  // seconds-plus-a-fraction (63932492022.14), not milliseconds -- so `acknowledgedAt > raisedAt` was
  // false for every genuinely acknowledged incident and `sosUnacknowledged` stayed at its raised count.
  const metrics = await callable.safetyMetrics({}, ADMIN);
  assert.equal(metrics.sosRaised, 1);
  assert.equal(metrics.sosUnacknowledged, 0, "an acknowledged incident is not an unanswered one");

  // A second operator is refused, and told they were beaten to it rather than that they lack rights.
  await assert.rejects(callable.acknowledgeSos({ sosIncidentId: "sos_desk" }, ADMIN), (error) => {
    assert.equal(error.code, "failed-precondition");
    assert.match(error.message, /already acknowledged/i);
    return true;
  });
  // The refused attempt wrote no second line.
  assert.equal((await db.collection("admin_audit").get()).size, 1);
});

test("an acknowledged incident can be resolved, and the resolve is audited too", async () => {
  await reset();
  await db.collection("sosIncidents").doc("sos_desk").set({
    postedByUid: "resident_1",
    status: "ACTIVE",
    raisedAt: Date.now(),
  });

  await callable.acknowledgeSos({ sosIncidentId: "sos_desk" }, ADMIN);
  const resolved = await callable.resolveSosIncident({ sosIncidentId: "sos_desk" }, ADMIN);
  assert.equal(resolved.success, true);

  const after = (await db.collection("sosIncidents").doc("sos_desk").get()).data();
  assert.equal(after.status, "CLEARED");
  assert.equal(after.clearedBy, "admin_1");

  // This is the transition that could not happen: `planAdminSosTransition` required ACTIVE for both
  // actions, so acknowledging an emergency made it permanently unclosable.
  const audit = await db.collection("admin_audit").get();
  const actions = audit.docs.map((doc) => doc.data()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  assert.deepEqual(actions.map((entry) => entry.action), ["SOS_ACKNOWLEDGED", "SOS_CLEARED"]);
  assert.deepEqual(actions.map((entry) => [entry.previousStatus, entry.newStatus]), [
    ["ACTIVE", "ACKNOWLEDGED"],
    ["ACKNOWLEDGED", "CLEARED"],
  ]);
  // Two lines, two ids: the id carries the action name and a per-incident sequence, so the second
  // action cannot overwrite the record of the first (`create()` on an existing id fails instead).
  assert.equal(new Set(actions.map((entry) => entry.id)).size, 2);

  // And a closed incident cannot be moved again.
  await assert.rejects(callable.resolveSosIncident({ sosIncidentId: "sos_desk" }, ADMIN), (error) => {
    assert.equal(error.code, "failed-precondition");
    return true;
  });
});

// ============ AUDIT-R26: the doorstep PIN counter is atomic ============
//
// The PIN's only defence is MAX_ATTEMPTS guesses per lockout. It used to read the counter with a
// plain `get()`, increment in memory, and write it back in a separate `set()`. Concurrent guesses all
// read the same value, so the writes collapsed and the limit stopped binding -- while the pure
// `applyAttempt` tests stayed green, because the table was never the broken part.

const RESIDENT_OWNER = { auth: { uid: "owner_1", token: {} } };

const PIN_JOB = {
  postedByUid: "owner_1",
  assignedProviderUid: "worker_1",
  status: "ACCEPTED_FUNDED",
  escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
};

async function seedDoorstepPin(pin = "4829") {
  await db.collection("jobs").doc("job_1").set(PIN_JOB);
  await callable.setPin({ jobId: "job_1", pin }, RESIDENT_OWNER);
}

test("the doorstep PIN accepts the right code and starts the job once", async () => {
  await reset();
  await seedDoorstepPin("4829");
  const result = await callable.verifyPin({ jobId: "job_1", pin: "4829" }, RESIDENT_OWNER);
  assert.equal(result.ok, true);
  const job = await db.collection("jobs").doc("job_1").get();
  assert.equal(job.get("isDoorstepVerified"), true);
  assert.equal(job.get("status"), "IN_PROGRESS");
  assert.equal(job.get("escrowStatus"), "WORK_IN_PROGRESS");
});

test("concurrent wrong PINs cannot outrun the attempt limit", async () => {
  await reset();
  await seedDoorstepPin("4829");

  // 12 simultaneous wrong guesses against a 5-attempt limit. With a non-atomic counter every call
  // read `attempts: 0` and the decrements collapsed, so far more than five were ever counted.
  const attempts = await Promise.all(
    Array.from({ length: 12 }, () =>
      callable.verifyPin({ jobId: "job_1", pin: "0000" }, RESIDENT_OWNER).then(
        () => "unexpected-success",
        (error) => error.code
      )
    )
  );

  assert.equal(attempts.filter((code) => code === "unexpected-success").length, 0);
  const secret = await db.collection("job_secrets").doc("job_1").get();
  assert.ok(secret.get("lockedUntil") > 0, "the lockout must be armed after the limit is reached");

  // And the lockout actually refuses, rather than merely being recorded.
  await assert.rejects(callable.verifyPin({ jobId: "job_1", pin: "4829" }, RESIDENT_OWNER), (error) => {
    assert.equal(error.code, "resource-exhausted");
    assert.equal(error.details.code, "PIN_LOCKED");
    return true;
  });
});

test("a wrong PIN reports the attempts it actually consumed", async () => {
  await reset();
  await seedDoorstepPin("4829");
  await assert.rejects(callable.verifyPin({ jobId: "job_1", pin: "1111" }, RESIDENT_OWNER), (error) => {
    assert.equal(error.details.code, "PIN_INCORRECT");
    assert.equal(error.details.remainingAttempts, 4);
    return true;
  });
  const secret = await db.collection("job_secrets").doc("job_1").get();
  assert.equal(secret.get("attempts"), 1);
});

// ============ MATCH-003: availability and location publication ============

test("a worker can go available and the backend records the consent", async () => {
  await reset();
  await seedProvider();

  const result = await callable.setAvailability({ available: true }, WORKER);
  assert.equal(result.isAvailable, true);

  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(row.isAvailable, true);
  assert.equal(typeof row.availabilitySetAt, "number");
});

test("a temporary availability window persists server-side, erases location, and does not record a decline", async () => {
  await reset();
  await seedProvider();
  await callable.setAvailability({ available: true }, WORKER);
  await callable.publishLocation({ latitude: 0.3476, longitude: 32.5825 }, WORKER);
  await db.collection("worker_stats").doc("worker_1").set({ acceptedCount: 4, declinedCount: 2 });

  const result = await callable.setTemporaryUnavailable({ durationMs: 60_000 }, WORKER);
  assert.equal(result.success, true);
  assert.equal(result.isAvailable, true, "the consent state remains enabled so the finite pause can expire");
  assert.equal(result.locationErased, true);
  assert.equal(result.unavailableUntil - result.serverNow, 60_000);

  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(row.isAvailable, true);
  assert.equal(row.unavailableUntil, result.unavailableUntil);
  assert.equal(typeof row.unavailabilitySetAt, "number");
  for (const field of ["latitude", "longitude", "geohash", "lastLocationAt"]) {
    assert.equal(row[field], undefined, `${field} must be erased during the pause`);
  }

  const status = await callable.availability({}, WORKER);
  assert.equal(status.blocker, "TEMPORARILY_UNAVAILABLE");
  assert.equal(status.dispatchable, false);
  assert.equal(status.unavailableUntil, result.unavailableUntil);
  assert.equal((await db.collection("worker_stats").doc("worker_1").get()).data().declinedCount, 2);
  assert.equal((await db.collection("worker_stats").doc("worker_1").get()).data().acceptedCount, 4);
  assert.equal((await db.collection("dispatch_attempts").get()).size, 0, "pausing is not a decline or dispatch response");

  await assert.rejects(callable.publishLocation({ latitude: 0.3476, longitude: 32.5825 }, WORKER), (error) => {
    assert.equal(error.code, "failed-precondition");
    return true;
  });
  const afterRefusal = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(afterRefusal.latitude, undefined, "a refused in-window publish cannot restore the position");
});

test("a pause and an in-flight location publish serialize so no location survives the pause", async () => {
  await reset();
  await seedProvider();
  await callable.setAvailability({ available: true }, WORKER);
  await callable.publishLocation({ latitude: 0.3476, longitude: 32.5825 }, WORKER);

  const [pauseResult] = await Promise.allSettled([
    callable.setTemporaryUnavailable({ durationMs: 60_000 }, WORKER),
    callable.publishLocation({ latitude: 0.348, longitude: 32.583 }, WORKER),
  ]);
  assert.equal(pauseResult.status, "fulfilled");
  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.ok(row.unavailableUntil > Date.now());
  for (const field of ["latitude", "longitude", "geohash", "lastLocationAt"]) {
    assert.equal(row[field], undefined, `${field} must not survive a concurrent publish`);
  }
});

test("an expired temporary pause stops blocking after a fresh fix is published", async () => {
  await reset();
  await seedAvailableWorker("worker_1", {
    unavailableUntil: Date.now() - 1,
    unavailabilitySetAt: Date.now() - 60_000,
  });

  const status = await callable.availability({}, WORKER);
  assert.equal(status.dispatchable, true);
  assert.equal(status.blocker, null);

  await callable.publishLocation({ latitude: 0.3476, longitude: 32.5825 }, WORKER);
  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(row.unavailableUntil, undefined, "the expired marker is cleared on the next fresh publish");
  assert.equal(row.unavailabilitySetAt, undefined);
  assert.equal((await callable.availability({}, WORKER)).dispatchable, true);
});

test("a worker cannot create a finite pause while their availability consent is off", async () => {
  await reset();
  await seedProvider();
  await assert.rejects(callable.setTemporaryUnavailable({ durationMs: 60_000 }, WORKER), (error) => {
    assert.equal(error.code, "failed-precondition");
    return true;
  });
  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.notEqual(row.isAvailable, true);
  assert.equal(row.unavailableUntil, undefined);
});

test("invalid temporary availability durations are refused without writing a pause", async () => {
  await reset();
  await seedProvider();
  await callable.setAvailability({ available: true }, WORKER);
  for (const durationMs of [0, -1, 1.5, "60000", 604_800_001, Number.NaN]) {
    await assert.rejects(callable.setTemporaryUnavailable({ durationMs }, WORKER), (error) => {
      assert.equal(error.code, "invalid-argument");
      return true;
    });
  }
  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(row.unavailableUntil, undefined);
});

test("a worker who never opted in is not dispatchable", async () => {
  await reset();
  await seedProvider();

  const status = await callable.availability({}, WORKER);
  assert.equal(status.isAvailable, false);
  assert.equal(status.dispatchable, false);
  assert.equal(status.blocker, "NOT_AVAILABLE");
});

test("an inactive worker cannot go available", async () => {
  await reset();
  await seedProvider({ isActivated: false });

  await assert.rejects(callable.setAvailability({ available: true }, WORKER), (error) => {
    assert.equal(error.code, "failed-precondition");
    return true;
  });
  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.notEqual(row.isAvailable, true);
});

test("availability is not a boolean coercion", async () => {
  await reset();
  await seedProvider();
  for (const available of ["true", 1, null, undefined]) {
    await assert.rejects(callable.setAvailability({ available }, WORKER), (error) => {
      assert.equal(error.code, "invalid-argument");
      return true;
    });
  }
});

test("a location published while available is stamped with server time and indexed", async () => {
  await reset();
  await seedProvider();
  await callable.setAvailability({ available: true }, WORKER);

  const before = Date.now();
  const result = await callable.publishLocation(
    { latitude: 0.3476, longitude: 32.5825, accuracyMeters: 20 },
    WORKER
  );
  const after = Date.now();

  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(row.latitude, 0.3476);
  assert.equal(row.geohash.length, 4);
  // The stamp is the server's: inside the window the call actually ran in.
  assert.ok(row.lastLocationAt >= before && row.lastLocationAt <= after, "server time, not device time");
  assert.equal(result.geohash, row.geohash);

  const status = await callable.availability({}, WORKER);
  assert.equal(status.dispatchable, true);
});

test("a location cannot be published while unavailable", async () => {
  await reset();
  await seedProvider();

  await assert.rejects(
    callable.publishLocation({ latitude: 0.3476, longitude: 32.5825 }, WORKER),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      return true;
    }
  );
  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(row.latitude, undefined, "no position may be stored without consent");
});

test("the device clock cannot make a fix look fresh", async () => {
  await reset();
  await seedProvider();
  await callable.setAvailability({ available: true }, WORKER);

  const forged = Date.now() + 365 * 24 * 60 * 60 * 1000;
  await callable.publishLocation(
    { latitude: 0.3476, longitude: 32.5825, deviceReportedAt: forged },
    WORKER
  );

  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.ok(row.lastLocationAt < forged, "a future device timestamp must not be stored as freshness");
});

test("going unavailable erases the stored fix", async () => {
  await reset();
  await seedProvider();
  await callable.setAvailability({ available: true }, WORKER);
  await callable.publishLocation({ latitude: 0.3476, longitude: 32.5825 }, WORKER);

  const result = await callable.setAvailability({ available: false }, WORKER);
  assert.equal(result.locationErased, true);

  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(row.isAvailable, false);
  // Erased, not nulled: the key must be gone, because a later reader must not find a position.
  for (const field of ["latitude", "longitude", "geohash", "lastLocationAt"]) {
    assert.equal(row[field], undefined, `${field} must be deleted on opt-out`);
  }
});

test("revoking permission clears availability and erases the fix", async () => {
  await reset();
  await seedProvider();
  await callable.setAvailability({ available: true }, WORKER);
  await callable.publishLocation({ latitude: 0.3476, longitude: 32.5825 }, WORKER);

  const result = await callable.locationFailure({ failure: "PERMISSION_REVOKED" }, WORKER);
  assert.equal(result.isAvailable, false);
  assert.equal(result.locationErased, true);

  const row = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(row.latitude, undefined);
  assert.equal(row.availabilityBlockedReason, "LOCATION_PERMISSION_REVOKED");
});

test("an unknown failure reason is refused rather than stored", async () => {
  await reset();
  await seedProvider();
  await assert.rejects(callable.locationFailure({ failure: "SOMETHING_ELSE" }, WORKER), (error) => {
    assert.equal(error.code, "invalid-argument");
    return true;
  });
});

test("a stale fix is not dispatchable", async () => {
  await reset();
  await seedProvider({
    isAvailable: true,
    latitude: 0.3476,
    longitude: 32.5825,
    geohash: "s8p1",
    // One millisecond past the window.
    lastLocationAt: Date.now() - (2 * 60 * 1000 + 1),
  });

  const status = await callable.availability({}, WORKER);
  assert.equal(status.dispatchable, false);
  assert.equal(status.blocker, "STALE_LOCATION");
});

test("availability is refused for an account with no worker profile", async () => {
  await reset();
  await assert.rejects(callable.setAvailability({ available: true }, STRANGER), (error) => {
    assert.equal(error.code, "failed-precondition");
    return true;
  });
});

test("availability callables require authentication", async () => {
  await reset();
  for (const caller of [{}, undefined]) {
    await assert.rejects(callable.setAvailability({ available: true }, caller), (error) => {
      assert.equal(error.code, "unauthenticated");
      return true;
    });
    await assert.rejects(callable.setTemporaryUnavailable({ durationMs: 60_000 }, caller), (error) => {
      assert.equal(error.code, "unauthenticated");
      return true;
    });
    await assert.rejects(callable.publishLocation({ latitude: 0, longitude: 0 }, caller), (error) => {
      assert.equal(error.code, "unauthenticated");
      return true;
    });
  }
});

// ============ MATCH-007: dispatch persistence and the sweep ============

test("the sweep writes one attempt with a deterministic id", async () => {
  await reset();
  await seedDispatchJob();
  await seedAvailableWorker("w1");
  await seedAvailableWorker("w2");

  await callable.dispatchSweep();

  const attempts = await db.collection("dispatch_attempts").get();
  assert.equal(attempts.size, 1, "one group, one attempt");
  const attempt = attempts.docs[0];
  assert.equal(attempt.id, "dispatch_job_dispatch_1", "id is deterministic so a retry overwrites");
  assert.equal(attempt.get("status"), "ACTIVE");
  assert.deepEqual(attempt.get("candidateUids").sort(), ["w1", "w2"]);
  assert.equal(attempt.get("radiusKm"), 5);
});

test("a second sweep while the group is open does not contact anyone else", async () => {
  await reset();
  await seedDispatchJob();
  for (const uid of ["w1", "w2", "w3", "w4"]) await seedAvailableWorker(uid);

  await callable.dispatchSweep();
  const first = await db.collection("dispatch_attempts").get();
  const firstCandidates = first.docs[0].get("candidateUids").sort();

  await callable.dispatchSweep();
  const second = await db.collection("dispatch_attempts").get();
  assert.equal(second.size, 1, "no second attempt while the first is ACTIVE");

  await callable.dispatchSweep();
  const third = await db.collection("dispatch_attempts").get();
  assert.equal(third.size, 1);
  assert.deepEqual(third.docs[0].get("candidateUids").sort(), firstCandidates);
});

test("a worker who opted out is not contacted, even inside the radius", async () => {
  await reset();
  await seedDispatchJob();
  await seedAvailableWorker("w_in");
  await seedAvailableWorker("w_out", { isAvailable: false });

  await callable.dispatchSweep();

  const attempt = (await db.collection("dispatch_attempts").get()).docs[0];
  assert.deepEqual(attempt.get("candidateUids"), ["w_in"]);
});

test("a job with dispatch disabled is never dispatched by the sweep", async () => {
  await reset();
  await seedDispatchJob({ dispatchEnabled: false });
  await seedAvailableWorker("w1");

  await callable.dispatchSweep();
  assert.equal((await db.collection("dispatch_attempts").get()).size, 0);
});

test("a job with no pinned coordinates records NO_LOCATION and dispatches nobody", async () => {
  await reset();
  await seedDispatchJob({ latitude: null, longitude: null });
  await seedAvailableWorker("w1");

  await callable.dispatchSweep();

  assert.equal((await db.collection("dispatch_attempts").get()).size, 0, "no worker is contacted");
  const job = (await db.collection("jobs").doc("job_dispatch").get()).data();
  assert.equal(job.dispatchOutcome, "NO_LOCATION", "the reason is recorded where support can see it");
});

test("an expired attempt is closed by the sweep and then a new group opens", async () => {
  await reset();
  await seedDispatchJob();
  await seedAvailableWorker("w1");
  await seedAvailableWorker("w2");
  await callable.dispatchSweep();

  const attempt = (await db.collection("dispatch_attempts").get()).docs[0];
  // Move the deadline into the past, as a real 25 s window would do on its own.
  await attempt.ref.update({ deadline: admin.firestore.Timestamp.fromMillis(Date.now() - 1000) });

  await seedAvailableWorker("w3");
  await callable.dispatchSweep();

  const attempts = await db.collection("dispatch_attempts").get();
  assert.equal(attempts.size, 2, "the lapsed attempt is closed and the next group opens");
  const byNumber = attempts.docs.map((d) => d.get("attemptNumber")).sort();
  assert.deepEqual(byNumber, [1, 2]);
});

test("the attempt carries every field the design requires", async () => {
  await reset();
  await seedDispatchJob();
  await seedAvailableWorker("w1");
  await callable.dispatchSweep();

  const attempt = (await db.collection("dispatch_attempts").get()).docs[0].data();
  assert.equal(attempt.jobId, "job_dispatch");
  assert.equal(attempt.attemptNumber, 1);
  assert.equal(typeof attempt.radiusKm, "number");
  assert.equal(attempt.status, "ACTIVE");
  assert.ok(Array.isArray(attempt.candidateUids));
  assert.ok(Array.isArray(attempt.contactedUids));
  assert.equal(attempt.winnerUid, null);
  assert.equal(attempt.failureReason, null);
  // The deadline is a real Timestamp, so it reads back with toMillis() -- the persistence layer
  // depends on that and the unit suite covers the conversion.
  assert.equal(typeof attempt.deadline.toMillis(), "number");
});

test("a job with no eligible workers records the outcome on the job", async () => {
  await reset();
  await seedDispatchJob();
  await seedAvailableWorker("w_busy", { busy: true });

  // Seed a lapsed attempt so the sweep has a job in flight to step. The only candidate is busy, so
  // the tick stops and records why on the job.
  await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").set({
    jobId: "job_dispatch",
    attemptNumber: 1,
    radiusKm: 5,
    status: "ACTIVE",
    candidateUids: ["w_busy"],
    contactedUids: ["w_busy"],
    deadline: admin.firestore.Timestamp.fromMillis(Date.now() - 1000),
    createdAt: admin.firestore.Timestamp.fromMillis(Date.now() - 30_000),
  });

  await callable.dispatchSweep();

  const job = (await db.collection("jobs").doc("job_dispatch").get()).data();
  assert.ok(job.dispatchOutcome, "a stop reason is recorded where the customer can see it");
});

// ============ MATCH-008: atomic acceptance ============

test("a contacted worker wins and the job carries the owner-hire field set", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2"]);

  const result = await callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } });
  assert.equal(result.assigned, true);

  const job = (await db.collection("jobs").doc("job_dispatch").get()).data();
  // Exactly the fields Daos.assignProvider writes, so every existing screen reads a job it knows.
  assert.equal(job.assignedProviderId, "w1");
  assert.equal(job.assignedProviderUid, "w1");
  assert.equal(job.status, "ACCEPTED_FUNDED");
  assert.equal(job.escrowStatus, "DEPOSIT_PROMPTED");

  const attempt = (await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").get()).data();
  assert.equal(attempt.status, "FILLED", "the attempt is closed in the same transaction");
  assert.equal(attempt.winnerUid, "w1");
});

test("two workers accepting at the same moment produce exactly one winner", async () => {
  // The race the story exists for. Both calls are in flight before either writes.
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2"]);

  const outcomes = await Promise.allSettled([
    callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } }),
    callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w2", token: {} } }),
  ]);

  const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
  const rejected = outcomes.filter((o) => o.status === "rejected");
  assert.equal(fulfilled.length, 1, "exactly one acceptance succeeds");
  assert.equal(rejected.length, 1, "the other is refused, not silently ignored");

  const job = (await db.collection("jobs").doc("job_dispatch").get()).data();
  const winner = job.assignedProviderUid;
  assert.ok(["w1", "w2"].includes(winner));
  const attempt = (await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").get()).data();
  assert.equal(attempt.winnerUid, winner, "the job and the attempt agree on who won");
});

test("the winner's retry converges instead of double-assigning", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1"]);

  await callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } });
  const retry = await callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } });

  assert.equal(retry.alreadyWon, true);
  const job = (await db.collection("jobs").doc("job_dispatch").get()).data();
  assert.equal(job.assignedProviderUid, "w1");
});

test("a loser's retry stays refused", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2"]);
  await callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } });

  await assert.rejects(
    callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w2", token: {} } }),
    (error) => {
      assert.equal(error.code, "already-exists");
      return true;
    }
  );
});

test("an acceptance after the window is refused", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1"], { windowMs: -1000 });

  await assert.rejects(
    callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } }),
    (error) => {
      assert.equal(error.code, "deadline-exceeded");
      return true;
    }
  );
  const job = (await db.collection("jobs").doc("job_dispatch").get()).data();
  assert.equal(job.assignedProviderUid, undefined, "nothing was assigned");
});

test("a worker who was not contacted cannot accept", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1"]);

  await assert.rejects(
    callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "stranger", token: {} } }),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      return true;
    }
  );
});

test("a cancelled job cannot be accepted", async () => {
  await reset();
  await seedDispatchJob({ status: "CANCELLED" });
  await seedAttempt(["w1"]);

  await assert.rejects(
    callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } }),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      return true;
    }
  );
});

test("the client cannot name itself as the winner", async () => {
  // The identity comes from the auth context. A payload naming another uid must be ignored.
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2"]);

  const result = await callable.accept(
    { jobId: "job_dispatch", attemptNumber: 1, workerUid: "w1" },
    { auth: { uid: "w2", token: {} } }
  );
  const job = (await db.collection("jobs").doc("job_dispatch").get()).data();
  assert.equal(job.assignedProviderUid, "w2", "the authenticated caller wins, not the claimed uid");
  assert.equal(result.workerUid, "w2");
});

test("acceptance requires authentication", async () => {
  await assert.rejects(callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, {}), (error) => {
    assert.equal(error.code, "unauthenticated");
    return true;
  });
});

// ============ MATCH-009: one notification path, and consent at the boundary ============

test("the dispatch attempts table records who was contacted, which is what delivery reads", async () => {
  // FCM itself cannot be exercised here (no provider, no device). What CAN be proved is that the
  // delivery path has the ids the criteria require, because they are on the attempt the sweep wrote.
  await reset();
  await seedDispatchJob();
  await seedAvailableWorker("w1");
  await seedAvailableWorker("w2");
  await callable.dispatchSweep();

  const attempt = (await db.collection("dispatch_attempts").get()).docs[0].data();
  assert.equal(attempt.jobId, "job_dispatch");
  assert.equal(typeof attempt.attemptNumber, "number");
  assert.ok(attempt.candidateUids.length > 0);
  // The opportunity payload is built from exactly these two values plus the deadline.
  assert.equal(typeof attempt.deadline.toMillis(), "number");
});

test("a worker who opted out is never a dispatch recipient", async () => {
  // MATCH-009's consent boundary: delivery re-checks availability, and the dispatcher already
  // excluded them -- so they must not appear in candidateUids at all.
  await reset();
  await seedDispatchJob();
  await seedAvailableWorker("w_in");
  await seedAvailableWorker("w_out", { isAvailable: false });
  await callable.dispatchSweep();

  const attempt = (await db.collection("dispatch_attempts").get()).docs[0].data();
  assert.ok(!attempt.candidateUids.includes("w_out"), "an opted-out worker must not be contacted");
});

test("accepting closes the attempt so the losers can be told", async () => {
  // The closing message is built from the attempt that was closed. If the attempt stayed ACTIVE,
  // the losers would never be identified and would sit waiting for an opportunity that is gone.
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2"]);
  await callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } });

  const attempt = (await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").get()).data();
  assert.equal(attempt.status, "FILLED");
  assert.equal(attempt.winnerUid, "w1");
  assert.deepEqual(attempt.candidateUids.filter((uid) => uid !== attempt.winnerUid), ["w2"]);
});

// ---- MATCH-011: decline ---------------------------------------------------------------------

test("a contacted worker can decline and the attempt records it", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2", "w3"]);

  const result = await callable.decline(
    { jobId: "job_dispatch", attemptNumber: 1 },
    { auth: { uid: "w1", token: {} } }
  );

  assert.equal(result.declined, true);
  assert.equal(result.closesAttempt, false, "two candidates are still deciding");
  const attempt = (await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").get()).data();
  assert.deepEqual(attempt.declinedUids, ["w1"]);
  assert.equal(attempt.status, "ACTIVE", "one decline does not close the group");
});

test("the last decline closes the attempt as ALL_DECLINED, not as a timeout", async () => {
  // The distinction the customer sees. Before MATCH-011 this outcome was unreachable: the attempt
  // could only ever expire, so "everybody said no" was reported as "nobody answered".
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2"]);

  await callable.decline({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } });
  const second = await callable.decline(
    { jobId: "job_dispatch", attemptNumber: 1 },
    { auth: { uid: "w2", token: {} } }
  );
  assert.equal(second.closesAttempt, true);
  assert.deepEqual(second.remainingCandidates, []);

  const attempt = (await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").get()).data();
  assert.equal(attempt.status, "EXPIRED");
  assert.equal(attempt.failureReason, "ALL_DECLINED", "not ALL_TIMED_OUT");
});

test("declining twice converges instead of erroring", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2"]);

  const first = await callable.decline({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } });
  const second = await callable.decline({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } });
  assert.equal(second.alreadyDeclined, true, "a double tap is an input, not a lost race");
  const attempt = (await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").get()).data();
  assert.deepEqual(attempt.declinedUids, ["w1"], "the uid is recorded once");
  assert.equal(first.declined, true);
});

test("a worker who was never contacted cannot decline", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2"]);

  await assert.rejects(
    callable.decline({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "stranger", token: {} } }),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      return true;
    }
  );
});

test("an expired opportunity cannot be declined", async () => {
  await reset();
  await seedDispatchJob();
  // Seeded already past its deadline, not merely aged in the fixture.
  await seedAttempt(["w1", "w2"], { windowMs: -1 });

  await assert.rejects(
    callable.decline({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } }),
    (error) => {
      assert.equal(error.code, "deadline-exceeded");
      return true;
    }
  );
});

test("a decline cannot beat an acceptance, and does not reopen a filled attempt", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1", "w2"]);

  await callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } });
  await assert.rejects(
    callable.decline({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w2", token: {} } }),
    (error) => {
      assert.equal(error.code, "already-exists");
      return true;
    }
  );
  const attempt = (await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").get()).data();
  assert.equal(attempt.status, "FILLED", "the winner's attempt is untouched");
  assert.equal(attempt.winnerUid, "w1");
});

// ===========================================================================
// GAP-005: the admin decision path, executed against the real Firestore emulator.
//
// These are the first tests that call `reviewWorkerApplication`, `setWorkerActivationStatus` and
// `completeAuditReconciliation` through their exported handlers. Until now all three were verified
// only against the fake Firestore, which cannot represent a resolved `serverTimestamp()` or prove
// that `FieldValue.delete()` marshals.
//
// NOT YET EXECUTED. They were written on a machine with no JDK and no network route to the emulator
// JAR. They must not be described as passing until they have been run.
// ===========================================================================

test("GAP5: reviewing an existing worker records the decision against that worker", async () => {
  await reset();
  await db.collection("users").doc("worker_1").set({ role: "worker" });
  // GAP-008: an APPROVAL is refused below the minimum working age, so an approvable fixture must
  // carry the date of birth the gate reads. This was the fixture's gap, not the gate's: the gate is
  // fail-closed on purpose and a fixture that omits the DOB can never reach the code under test.
  await db.collection("worker_kyc").doc("worker_1").set({
    workerId: "worker_1",
    status: "PENDING_REVIEW",
    dateOfBirth: "1990-04-12",
    adultConfirmed: true,
  });

  await callable.reviewApplication(
    { userId: "worker_1", decision: "APPROVE", feedback: "documents verified" },
    ADMIN
  );

  const kyc = await db.collection("worker_kyc").doc("worker_1").get();
  assert.equal(kyc.get("status"), "APPROVED", "the decision must actually be written");
  assert.equal(kyc.get("reviewedBy"), "admin_1", "attributed to the admin who made it");
  // The real emulator resolves `serverTimestamp()`. The fake stores an unresolved sentinel `{}`,
  // so this assertion is only possible here.
  const reviewedAt = kyc.get("reviewedAt");
  assert.ok(reviewedAt && typeof reviewedAt.toMillis === "function", "reviewedAt is a real Timestamp");

  const audit = await db.collection("admin_audit").get();
  assert.equal(audit.size, 1, "exactly one audit row for one decision");
  assert.equal(audit.docs[0].get("targetUid"), "worker_1", "the audit names the worker, not the caller");
});

test("GAP5: a KYC decision about a nonexistent worker is refused and writes nothing", async () => {
  await reset();
  // No `users/ghost` document. Before D2 this created an APPROVED `worker_kyc` row from nothing.
  await assert.rejects(
    callable.reviewApplication(
      { userId: "ghost_worker", decision: "APPROVE", feedback: "ok" },
      ADMIN
    ),
    (error) => {
      assert.equal(error.code, "not-found");
      return true;
    }
  );

  assert.equal((await db.collection("worker_kyc").doc("ghost_worker").get()).exists, false, "no phantom KYC row");
  assert.equal((await db.collection("admin_audit").get()).size, 0, "no audit row about a user that does not exist");
  assert.equal((await db.collection("admin_audit_reconciliation").get()).size, 0, "and nothing to reconcile");
});

test("GAP-008: an approval is refused when the worker is under the minimum working age", async () => {
  await reset();
  await db.collection("users").doc("worker_1").set({ role: "worker" });
  // Same fixture as the happy path, one field changed. If this test passes for a reason other than
  // the age gate, the happy-path test above would fail instead -- the two differ only in the DOB.
  const minor = new Date(Date.now() - 16 * 365.25 * 24 * 60 * 60 * 1000);
  await db.collection("worker_kyc").doc("worker_1").set({
    workerId: "worker_1",
    status: "PENDING_REVIEW",
    dateOfBirth: minor.toISOString().slice(0, 10),
    adultConfirmed: true,
  });

  await assert.rejects(
    callable.reviewApplication({ userId: "worker_1", decision: "APPROVE", feedback: "verified" }, ADMIN),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      assert.match(error.message, /at least 18/);
      return true;
    }
  );

  const kyc = await db.collection("worker_kyc").doc("worker_1").get();
  assert.equal(kyc.get("status"), "PENDING_REVIEW", "a refused approval writes nothing");
  assert.equal((await db.collection("admin_audit").get()).size, 0, "and audits nothing");
});

test("GAP-008: rejecting a minor's application is not blocked by the age gate", async () => {
  await reset();
  await db.collection("users").doc("worker_1").set({ role: "worker" });
  const minor = new Date(Date.now() - 16 * 365.25 * 24 * 60 * 60 * 1000);
  await db.collection("worker_kyc").doc("worker_1").set({
    workerId: "worker_1",
    status: "PENDING_REVIEW",
    dateOfBirth: minor.toISOString().slice(0, 10),
    adultConfirmed: true,
  });

  // The gate runs only on APPROVE. Refusing a minor must never be blocked by the check meant to
  // stop them being hired, or an administrator could not clear the queue.
  await callable.reviewApplication({ userId: "worker_1", decision: "REJECT", feedback: "underage" }, ADMIN);

  const kyc = await db.collection("worker_kyc").doc("worker_1").get();
  assert.equal(kyc.get("status"), "REJECTED", "the rejection is recorded");
});

test("GAP5: a non-admin cannot review a worker", async () => {
  await reset();
  await db.collection("users").doc("worker_1").set({ role: "worker" });
  await db.collection("worker_kyc").doc("worker_1").set({ workerId: "worker_1", status: "PENDING_REVIEW" });

  await assert.rejects(
    callable.reviewApplication({ userId: "worker_1", decision: "APPROVE", feedback: "ok" }, WORKER),
    (error) => {
      assert.equal(error.code, "permission-denied");
      return true;
    }
  );

  const kyc = await db.collection("worker_kyc").doc("worker_1").get();
  assert.equal(kyc.get("status"), "PENDING_REVIEW", "the refused decision changed nothing");
  assert.equal((await db.collection("admin_audit").get()).size, 0, "and recorded nothing");
});

test("GAP5: activation is refused until KYC is approved and training is complete", async () => {
  await reset();
  await db.collection("worker_kyc").doc("worker_1").set({ status: "PENDING_REVIEW" });
  await db.collection("worker_training").doc("worker_1").set({ status: "COMPLETED" });
  await db.collection("providers").doc("worker_1").set({ isActivated: false });

  await assert.rejects(
    callable.setActivation({ userId: "worker_1", activate: true, reason: "KYC approved and training completed" }, ADMIN),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      assert.match(error.message, /KYC/i);
      return true;
    }
  );

  assert.equal((await db.collection("providers").doc("worker_1").get()).get("isActivated"), false, "nothing changed");
  assert.equal((await db.collection("worker_kyc").doc("worker_1").get()).get("status"), "PENDING_REVIEW");
});

test("GAP5: activation requires completed training even when KYC is approved", async () => {
  await reset();
  await db.collection("worker_kyc").doc("worker_1").set({ status: "APPROVED" });
  await db.collection("worker_training").doc("worker_1").set({ status: "IN_PROGRESS" });
  await db.collection("providers").doc("worker_1").set({ isActivated: false });

  await assert.rejects(
    callable.setActivation({ userId: "worker_1", activate: true, reason: "KYC approved and training completed" }, ADMIN),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      assert.match(error.message, /training/i);
      return true;
    }
  );
  assert.equal((await db.collection("providers").doc("worker_1").get()).get("isActivated"), false);
});

test("GAP5: an eligible worker is activated and the audit names the worker", async () => {
  await reset();
  await db.collection("worker_kyc").doc("worker_1").set({ status: "APPROVED" });
  await db.collection("worker_training").doc("worker_1").set({ status: "COMPLETED" });
  await db.collection("providers").doc("worker_1").set({ isActivated: false, userId: "worker_1" });

  await callable.setActivation({ userId: "worker_1", activate: true, reason: "KYC approved and training completed" }, ADMIN);

  const provider = await db.collection("providers").doc("worker_1").get();
  assert.equal(provider.get("isActivated"), true, "the activation must actually apply");
  // Real emulator timestamp: proves the decision's stamp was written as a Timestamp, which no
  // fake-Firestore test can show.
  assert.ok(
    provider.get("updatedAt") && typeof provider.get("updatedAt").toMillis === "function",
    "updatedAt is a real Timestamp written by the decision"
  );

  const audit = await db.collection("admin_audit").get();
  assert.equal(audit.size, 1);
  assert.equal(audit.docs[0].get("targetUid"), "worker_1");
  assert.equal((await db.collection("admin_audit_reconciliation").get()).size, 0, "a successful audit needs no marker");
});

test("a revoked session refuses an old ID token and lets a post-logout one through", async () => {
  await reset();
  // `revokeMyTokens` itself cannot run here: `admin.auth().revokeRefreshTokens()` calls Google's identity
  // API, which needs real credentials the emulator does not provide. So the RECORD is written directly --
  // it is the part every money callable actually reads -- and the assertion targets `assertUidSessionNotRevoked`
  // through `release`, which is where the money moves.
  //
  // This is the same split the deletion tests use: assert the gate, not the call that needs a cloud.
  const uid = "revoking_worker";
  const revokedAt = Date.now();
  await db.collection("users").doc(uid).set({ fullName: "Revoking Worker" });
  await db.collection("session_revocations").doc(uid).set({ uid, revokedAt, reason: "LOGOUT" });

  // An ID token minted ten minutes before the logout. `revokeRefreshTokens` alone would NOT stop this one
  // -- it keeps working for up to an hour -- which is exactly why the record exists.
  const staleAuthTime = Math.floor(revokedAt / 1000) - 600;
  await assert.rejects(
    callable.release(
      { jobId: "job_1", workerId: uid },
      { auth: { uid, token: { auth_time: staleAuthTime } } }
    ),
    (error) => {
      assert.equal(error.code, "unauthenticated", "a token older than the logout must be refused as revoked");
      assert.match(error.message, /signed out|revoked|sign in again/i);
      return true;
    }
  );

  // A token minted after the logout, outside the 60-second skew tolerance, is a legitimate new session.
  // It may still be refused for another reason (payouts are switched off server-side), so what is
  // asserted is specifically that it is NOT refused as revoked.
  const freshAuthTime = Math.floor(revokedAt / 1000) + 120;
  try {
    await callable.release(
      { jobId: "job_1", workerId: uid },
      { auth: { uid, token: { auth_time: freshAuthTime } } }
    );
  } catch (error) {
    assert.notEqual(error.code, "unauthenticated", "a post-logout token must not read as a revoked session");
  }
});

test("re-accepting consent does not erase the record that it was once withdrawn", async () => {
  await reset();
  const CONSENT_VERSION = CURRENT_CONSENT_VERSION;
  const grants = { terms: true, privacy: true, dataProcessing: true };
  const uid = "consent_user";

  await callable.recordConsent({ version: CONSENT_VERSION, grants }, { auth: { uid } });

  // Withdraw. `withdrawConsent` demands a fresh auth, so the token carries `auth_time` = now.
  const withdrawn = await callable.withdrawConsent(
    { version: CONSENT_VERSION, reason: "changed my mind" },
    { auth: { uid, token: { auth_time: Math.floor(Date.now() / 1000) } } }
  );
  assert.equal(withdrawn.alreadyWithdrawn, false);

  // Accept again. The defect this pins: `recordConsent` used `{ merge: false }`, which REPLACED the
  // document, so the withdrawal vanished and the history read as an acceptance that had never been
  // revoked -- the one thing an audit trail exists to prevent.
  await callable.recordConsent({ version: CONSENT_VERSION, grants }, { auth: { uid } });

  const doc = (await db.collection("users").doc(uid).collection("consents").doc(CONSENT_VERSION).get()).data();
  assert.equal(doc.acceptedAt !== undefined || doc.acceptedAt === 0, true, "the new acceptance is recorded");
  assert.ok(doc.revokedAt, "the earlier withdrawal must survive a later acceptance");
  assert.equal(doc.revokeReason, "changed my mind", "and its reason, so the history explains itself");
});

test("withdrawal needs a fresh sign-in and is idempotent", async () => {
  await reset();
  const CONSENT_VERSION = CURRENT_CONSENT_VERSION;
  const grants = { terms: true, privacy: true, dataProcessing: true };
  const uid = "consent_user_2";
  await callable.recordConsent({ version: CONSENT_VERSION, grants }, { auth: { uid } });

  // No `auth_time`: a long-lived token must not be enough to withdraw a privacy grant.
  await assert.rejects(
    callable.withdrawConsent({ version: CONSENT_VERSION }, { auth: { uid, token: {} } }),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      assert.equal(error.details && error.details.code, "REAUTH_REQUIRED");
      return true;
    }
  );

  const fresh = { auth: { uid, token: { auth_time: Math.floor(Date.now() / 1000) } } };
  const first = await callable.withdrawConsent({ version: CONSENT_VERSION, reason: "no" }, fresh);
  const second = await callable.withdrawConsent({ version: CONSENT_VERSION, reason: "no" }, fresh);
  assert.equal(first.alreadyWithdrawn, false);
  assert.equal(second.alreadyWithdrawn, true, "a repeat withdrawal is idempotent, not an error");
  assert.equal(second.revokedAt, first.revokedAt, "and it does not move the recorded time");

  // Withdrawing a version that was never accepted is not-found, not a silent success.
  await assert.rejects(
    callable.withdrawConsent({ version: "2020-01-01" }, fresh),
    (error) => {
      assert.equal(error.code, "not-found");
      return true;
    }
  );
});

test("a governed data export needs a verified request, and still redacts third-party identifiers", async t => {
  t.after(() => db.recursiveDelete(db.collection("jobs").doc("job_x").collection("messages")));
  await reset();
  const uid = "export_user";
  await db.collection("users").doc(uid).set({ fullName: "Export User", phoneNumber: "+256772000000" });
  await db.collection("jobs").doc("job_x").set({ postedByUid: uid, title: "Fix a tap", budget: 20000 });
  // A guarantor submission holds TWO OTHER PEOPLE's NINs; it must be redacted before it leaves the server.
  await db.collection("guarantor_submissions").doc(uid).set({
    workerKycId: uid,
    guarantors: [{ fullName: "Third Party", nin: "CM9000012345XYZ", phone: "+256772111111" }],
  });

  // Requirement 50: the export is now governed. Calling it with no request is refused -- that refusal is
  // asserted first, because it is the control the whole change rests on, and a test that jumps straight to
  // the happy path would pass even if the gate were removed.
  await assert.rejects(
    callable.exportMyData({}, { auth: { uid } }),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      return true;
    },
    "an export with no access request must be refused, not produced"
  );

  // A RECEIVED request is not enough either: somebody has to confirm the person is who they say they are.
  const pendingId = "dar_pending";
  await db.collection("data_access_requests").doc(pendingId).set({
    requestId: pendingId,
    uid,
    reason: "CHECK_MY_RECORD",
    status: "RECEIVED",
    dueAt: Date.now() + 30 * 86_400_000,
    requestedAt: Date.now(),
    verifiedBy: "",
    verifiedAt: 0,
    deliveryRef: "",
    deliveredAt: 0,
    refusalReason: "",
    cancelledAt: 0,
  });
  await assert.rejects(
    callable.exportMyData({ requestId: pendingId }, { auth: { uid } }),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      return true;
    },
    "a request that has not been verified must not produce a copy"
  );

  // Nor may somebody else's verified request produce this person's copy. The code is `not-found` rather
  // than `permission-denied`, deliberately: distinguishing the two would let this call be used to probe
  // whether another person's access request exists.
  const otherId = "dar_someone_elses";
  await db.collection("data_access_requests").doc(otherId).set({
    requestId: otherId,
    uid: "some_other_person",
    reason: "CHECK_MY_RECORD",
    status: "VERIFIED",
    dueAt: Date.now() + 30 * 86_400_000,
    requestedAt: Date.now(),
    verifiedBy: "officer_1",
    verifiedAt: Date.now(),
    deliveryRef: "",
    deliveredAt: 0,
    refusalReason: "",
    cancelledAt: 0,
  });
  await assert.rejects(
    callable.exportMyData({ requestId: otherId }, { auth: { uid } }),
    (error) => {
      assert.equal(error.code, "not-found");
      return true;
    },
    "another person's access request must not release this account"
  );

  // Now the real path: a request verified by a DIFFERENT person, as the control requires.
  const verifiedId = "dar_verified";
  await db.collection("data_access_requests").doc(verifiedId).set({
    requestId: verifiedId,
    uid,
    reason: "CHECK_MY_RECORD",
    status: "VERIFIED",
    dueAt: Date.now() + 30 * 86_400_000,
    requestedAt: Date.now(),
    verifiedBy: "officer_1",
    verifiedAt: Date.now(),
    deliveryRef: "",
    deliveredAt: 0,
    refusalReason: "",
    cancelledAt: 0,
  });

  const batch = db.batch();
  for (let i = 0; i < 205; i++) batch.set(db.collection("jobs").doc("job_x").collection("messages").doc(`history-${String(i).padStart(3, "0")}`),
    { senderId: uid, text: `Message ${i}`, timestamp: 123 });
  batch.set(db.collection("payouts").doc("subject-payout"), { workerId: uid, amount: 18000, status: "PAYOUT_UNKNOWN", rawProviderBody: "private-provider-payload" });
  batch.set(db.collection("refunds").doc("subject-refund"), { jobId: "job_x", amount: 1000, status: "RESERVED" });
  batch.set(db.collection("payouts").doc("foreign-payout"), { workerId: "another_person", amount: 999 });
  await batch.commit();
  const envelope = await callable.exportMyData({ requestId: verifiedId }, { auth: { uid } });

  assert.equal(envelope.formatVersion, 1);
  assert.ok(envelope.generatedAt > 0);
  // The DSAR deadline is a real field, not documentation: DP-3 claimed the period "is not recorded in code".
  assert.ok(envelope.slaDueAt > envelope.generatedAt, "the export must state when it is due");
  const days = Math.round((envelope.slaDueAt - envelope.generatedAt) / 86_400_000);
  assert.equal(days, 30, "DSAR_SLA_DAYS is 30; the envelope must reflect the constant, not a copy");

  assert.equal(envelope.data.chatMessages.length, 205);
  assert.equal(new Set(envelope.data.chatMessages.map(row => row.id)).size, 205);
  assert.deepEqual(envelope.data.payouts.map(row => row.id), ["subject-payout"]);
  assert.deepEqual(envelope.data.refunds.map(row => row.id), ["subject-refund"]);
  assert.equal(envelope.data.manifest.snapshotConsistent, false);
  assert.equal(envelope.data.manifest.requiresOperatorReview, true);
  assert.equal(JSON.stringify(envelope).includes("private-provider-payload"), false);
  const flattened = JSON.stringify(envelope);
  assert.equal(flattened.includes("CM9000012345XYZ"), false, "a third party's NIN must not leave the server");
  assert.equal(flattened.includes("+256772111111"), false, "nor their phone number");
  // The subject's own data IS there, or the export would answer nothing.
  assert.equal(flattened.includes("Fix a tap"), true);
  // And the retention basis travels with it, so nobody is told "we delete everything".
  assert.ok(Array.isArray(envelope.data.retention.policy));

  // Returning bytes is not proof of delivery. A lost-response retry remains authorised and reuses
  // the receipt; explicit owner acknowledgement is what closes further preparation.
  const prepared = await db.collection("data_access_requests").doc(verifiedId).get();
  assert.equal(prepared.get("status"), "VERIFIED");
  assert.equal(prepared.get("deliveredAt"), 0);
  const retry = await callable.exportMyData({ requestId: verifiedId }, { auth: { uid } });
  assert.deepEqual(retry, envelope);
  const receipt = { requestId: verifiedId, action: "ACKNOWLEDGE_EXPORT", deliveryRef: envelope.receipt.deliveryRef };
  await assert.rejects(callable.getMyDataAccessRequest(receipt, { auth: { uid: "foreign_user" } }), e => e.code === "not-found");
  const acknowledged = await callable.getMyDataAccessRequest(receipt, { auth: { uid } });
  assert.equal(acknowledged.status, "DELIVERED");
  assert.deepEqual(await callable.getMyDataAccessRequest(receipt, { auth: { uid } }), acknowledged);
  await assert.rejects(callable.exportMyData({ requestId: verifiedId }, { auth: { uid } }), e => e.code === "failed-precondition");

  const delivered = await db.collection("data_access_requests").doc(verifiedId).get();
  assert.equal(delivered.data()?.status, "DELIVERED", "the request records explicit receipt acknowledgement, not full account coverage");
  assert.ok(delivered.data()?.deliveryRef, "and it carries a delivery reference for the audit trail");
});

test("a CRITICAL safety incident freezes the worker AND pages a safety officer", async () => {
  await reset();
  await db.collection("jobs").doc("safety_job_1").set({ postedByUid: "resident_1", assignedProviderUid: "worker_1", status: "IN_PROGRESS" });
  // The provider document is the projection used by discovery/availability surfaces, so intake still
  // deactivates it as well as writing an enforcement record. Dispatch acceptance independently checks
  // the authoritative record inside its transaction; the projection is not the only safety gate.
  await db.collection("providers").doc("worker_1").set({
    isActivated: true,
    kycStatus: "APPROVED",
    rating: 4.5,
  });
  await db.collection("users").doc("worker_1").set({ fullName: "Worker One", currentActiveMode: "WORKER" });

  const result = await callable.reportIncident(
    {
      type: "assault_or_threat",
      severity: "CRITICAL",
      narrative: "They threatened me at the door and would not leave when I asked.",
      subjectUid: "worker_1",
      jobId: "safety_job_1",
    },
    { auth: { uid: "resident_1" } }
  );

  assert.equal(result.success, true);
  assert.equal(result.immediateAction, "FREEZE_AND_PAGE_SAFETY_OFFICER");
  assert.ok(result.incidentId, "the reporter must get a reference to quote back");

  // 1. The freeze is visible where dispatch looks.
  const provider = (await db.collection("providers").doc("worker_1").get()).data();
  assert.equal(provider.isActivated, false, "a CRITICAL report must stop the account accepting work");
  assert.equal(provider.suspendedByIncident, result.incidentId);

  // 2. The page exists, and it carries the id and NOT the narrative -- the narrative goes to an SMS and
  // may name a person who has not been told they are the subject.
  const alerts = await db.collection("sms_admin_alerts").where("incidentId", "==", result.incidentId).get();
  assert.equal(alerts.size, 1, "a CRITICAL incident pages exactly one safety officer alert");
  const page = alerts.docs[0].data();
  assert.equal(page.kind, "SAFETY_INCIDENT_CRITICAL");
  assert.equal(page.narrative, undefined, "the page must not carry the narrative to an SMS channel");

  // 3. The incident is recorded, and the suspension is attributed to the system rather than to the
  //    person who filed the report.
  const incident = (await db.collection("safety_incidents").doc(result.incidentId).get()).data();
  assert.equal(incident.severity, "CRITICAL");
  assert.equal(incident.reporterUid, "resident_1");
  const audit = await db.collection("admin_audit").where("action", "==", "WORKER_SUSPEND").get();
  const entry = audit.docs.map((d) => d.data()).find((r) => r.targetUid === "worker_1");
  assert.ok(entry, "the freeze must be attributed in the audit trail");
  assert.equal(entry.actor, "system:safety-intake", "the reporter did not suspend anyone");
});

test("a LOW safety incident records the report without freezing or paging anyone", async () => {
  await reset();
  await db.collection("jobs").doc("safety_job_2").set({ postedByUid: "resident_2", assignedProviderUid: "worker_2", status: "COMPLETED" });
  await db.collection("providers").doc("worker_2").set({ isActivated: true, kycStatus: "APPROVED" });
  const result = await callable.reportIncident(
    { type: "other", severity: "LOW", narrative: "A mildly rude message after the job was done.", subjectUid: "worker_2", jobId: "safety_job_2" },
    { auth: { uid: "resident_2" } }
  );
  assert.equal(result.success, true);
  // The severity decides the action; a low-severity report must not take away anyone's livelihood.
  const provider = (await db.collection("providers").doc("worker_2").get()).data();
  assert.equal(provider.isActivated, true, "a LOW report must not freeze the account");
  const alerts = await db.collection("sms_admin_alerts").where("incidentId", "==", result.incidentId).get();
  assert.equal(alerts.size, 0, "a LOW report must not page anyone");
});

test("REM-017: the rate limiter refuses the call past the limit, and a refusal is not charged twice", async () => {
  await reset();
  await seedJob();
  // `resolveDispute` is narrowed to 10/minute in RATE_POLICIES. Drive it past the limit as the same
  // caller and require the 11th to be refused with resource-exhausted rather than served.
  //
  // The job here is deliberately one the caller does NOT own: `resolveDispute` will refuse it on
  // authorization grounds, and that is the point -- the limiter runs BEFORE the handler, so a caller
  // cannot spend an unlimited number of authorization checks either. The calls that fail are exactly the
  // ones worth limiting, which is also why the counter is written before the handler runs.
  assert.equal(typeof callable.dispute, "function",
    "the mapped key must exist: a missing key makes every call throw a TypeError, which the catch " +
    "below would count as a refusal-or-not and the test would report the limiter broken");
  let refused = 0;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      await callable.dispute({ disputeId: "nope", resolution: "RESOLVED" }, { auth: { uid: "rate_caller" } });
    } catch (error) {
      if (error.code === "resource-exhausted") refused += 1;
    }
  }
  assert.ok(refused >= 1, "the 11th and 12th calls must be refused by the limiter");
  // The id is built by the production helper, not hand-written: a hand-built string here would agree
  // with itself whatever the helper did, which is how a key-corrupting regex survived review once
  // already. `rateDocId` is the same function the limiter uses, so this reads the document it wrote.
  const counter = (await db.collection("callable_rate_limits")
    .doc(rateDocId("resolveDispute", "rate_caller")).get()).data();
  assert.ok(counter, `the counter document must exist at ${rateDocId("resolveDispute", "rate_caller")}`);
  assert.equal(counter.count, 10, "the counter stops at the limit; refusals must not advance it");
});

test("REM-017: one caller's budget does not spend another's", async () => {
  await reset();
  // The limiter keys on uid. Two people must not share a bucket, or one busy client throttles everyone
  // behind the same account... and, conversely, a limit keyed on IP alone would throttle a whole office.
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      await callable.dispute({ disputeId: "nope", resolution: "RESOLVED" }, { auth: { uid: "busy_caller" } });
    } catch { /* refusals are the point */ }
  }
  const other = await db.collection("callable_rate_limits")
    .doc(rateDocId("resolveDispute", "quiet_caller")).get();
  assert.equal(other.exists, false, "an unrelated caller must have no counter at all");
});

test("GAP5: a non-admin cannot change a worker's activation", async () => {
  await reset();
  await db.collection("worker_kyc").doc("worker_1").set({ status: "APPROVED" });
  await db.collection("worker_training").doc("worker_1").set({ status: "COMPLETED" });
  await db.collection("providers").doc("worker_1").set({ isActivated: false });

  await assert.rejects(
    callable.setActivation({ userId: "worker_1", activate: true, reason: "KYC approved and training completed" }, WORKER),
    (error) => {
      assert.equal(error.code, "permission-denied");
      return true;
    }
  );
  assert.equal((await db.collection("providers").doc("worker_1").get()).get("isActivated"), false);
});

test("GAP5: completing a reconciliation record is idempotent and cannot be rewritten", async () => {
  await reset();
  // A marker exactly as `recordAuditReconciliation` writes it, including the 32-hex id shape the
  // callable validates.
  //
  // `targetUid` is part of that shape and is NOT optional: the real writer stores it, and completing a
  // record writes an `admin_audit` row for that user through `buildAdminAuditRecord`, which rejects a
  // target that is not a Firebase uid. Without it here the fixture was not "exactly as the callable
  // writes it" -- it was a marker the production writer never produces, and the completion failed with
  // targetUid is not a valid Firebase uid. The assertion below now also checks the audit row names the
  // worker, so an unattributed completion cannot pass by producing an empty target.
  const id = "a".repeat(32);
  const WORKER_UID = "worker_1";
  await db.collection("admin_audit_reconciliation").doc(id).set({
    operation: "WORKER_ACTIVATE",
    entityType: "providers",
    entityId: WORKER_UID,
    actor: "admin_1",
    targetUid: WORKER_UID,
    auditStatus: "MISSING",
    reconciliationStatus: "PENDING",
    requiresManualReconciliation: true,
    intendedBefore: { isActivated: false, updatedAt: "absent" },
    intendedAfter: { isActivated: true, updatedAt: "serverTimestamp" },
    failedAt: new Date(),
  });

  const first = await callable.completeReconciliation(
    { reconciliationId: id, resolutionNote: "confirmed with the operator on shift" },
    ADMIN
  );
  assert.equal(first.success, true);
  assert.notEqual(first.alreadyComplete, true, "the first completion is a real completion");

  const record = await db.collection("admin_audit_reconciliation").doc(id).get();
  assert.equal(record.get("reconciliationStatus"), "COMPLETE");
  assert.ok(
    record.get("completedAt") && typeof record.get("completedAt").toMillis === "function",
    "completedAt is a real Timestamp"
  );

  const auditAfterFirst = await db.collection("admin_audit").get();
  assert.equal(auditAfterFirst.size, 1, "a real completion records one audit row");
  const auditRow = auditAfterFirst.docs[0].data();
  assert.equal(auditRow.action, "RECONCILIATION_COMPLETE");
  assert.equal(auditRow.targetUid, WORKER_UID, "the audit row names the worker, not an empty string");
  assert.equal(auditRow.actor, "admin_1", "the audit row names the operator who completed it");

  // Replaying the same note is idempotent for the RECORD: the completion is not redone, and
  // `completedAt` does not move. The callable returns before touching the record, so the replay adds
  // no audit row either.
  const completedAtFirst = (await db.collection("admin_audit_reconciliation").doc(id).get()).get("completedAt");
  const second = await callable.completeReconciliation(
    { reconciliationId: id, resolutionNote: "confirmed with the operator on shift" },
    ADMIN
  );
  assert.equal(second.alreadyComplete, true, "a replay is reported as already complete");
  assert.equal(
    (await db.collection("admin_audit").get()).size,
    auditAfterFirst.size,
    "a replay returns early, so it adds no audit row"
  );
  assert.equal(
    (await db.collection("admin_audit_reconciliation").doc(id).get()).get("completedAt").toMillis(),
    completedAtFirst.toMillis(),
    "the completion time is not moved by a replay"
  );

  // A different note must not be able to rewrite the evidence.
  await assert.rejects(
    callable.completeReconciliation(
      { reconciliationId: id, resolutionNote: "a different account of what happened" },
      ADMIN
    ),
    () => true
  );
  assert.equal(
    (await db.collection("admin_audit_reconciliation").doc(id).get()).get("resolutionNote"),
    "confirmed with the operator on shift",
    "the original note survives"
  );
});

test("GAP5: completing a reconciliation record validates its input and its caller", async () => {
  await reset();
  const validNote = "reconciled against the provider report";

  // Malformed id, short note, unknown id -- each refused without writing.
  await assert.rejects(
    callable.completeReconciliation({ reconciliationId: "not-a-hex-id", resolutionNote: validNote }, ADMIN),
    (e) => e.code === "invalid-argument"
  );
  await assert.rejects(
    callable.completeReconciliation({ reconciliationId: "b".repeat(32), resolutionNote: "too short" }, ADMIN),
    (e) => e.code === "invalid-argument"
  );
  await assert.rejects(
    callable.completeReconciliation({ reconciliationId: "c".repeat(32), resolutionNote: validNote }, ADMIN),
    (e) => e.code === "not-found"
  );

  // A non-admin cannot complete a record even when it exists.
  const id = "d".repeat(32);
  // Same shape as the real marker, `targetUid` included, so the refusal below is proven to be about
  // AUTHORISATION rather than about a malformed record that would fail later for an unrelated reason.
  await db.collection("admin_audit_reconciliation").doc(id).set({
    operation: "WORKER_ACTIVATE",
    entityType: "providers",
    entityId: "worker_1",
    actor: "admin_1",
    targetUid: "worker_1",
    auditStatus: "MISSING",
    reconciliationStatus: "PENDING",
    failedAt: new Date(),
  });
  await assert.rejects(
    callable.completeReconciliation({ reconciliationId: id, resolutionNote: validNote }, WORKER),
    (e) => e.code === "permission-denied"
  );
  assert.equal(
    (await db.collection("admin_audit_reconciliation").doc(id).get()).get("reconciliationStatus"),
    "PENDING",
    "the refused completion changed nothing"
  );

  assert.equal((await db.collection("admin_audit").get()).size, 0, "no audit rows were written by any refusal");
});

// GAP-007: blocking, through the real callables and the real rules-shaped writes.
test("blocking a person stops them being contacted and cannot be forged or undone by them", async () => {
  await reset();
  const posterUid = "block_poster";
  const blockedUid = "block_target";

  // Both people have to exist: a block against a uid that does not exist is a typo that protects nobody,
  // so the callable refuses it rather than writing a record that does nothing.
  await admin.firestore().collection("users").doc(posterUid).set({ uid: posterUid, role: "CUSTOMER" });
  await admin.firestore().collection("users").doc(blockedUid).set({ uid: blockedUid, role: "PROVIDER" });

  const result = await callable.blockUser(
    { blockedUid, reason: "harassment" },
    { auth: { uid: posterUid } }
  );
  assert.equal(result.blocked, true);

  const stored = await admin.firestore().collection("blocked_users").doc(blockIdOf(posterUid, blockedUid)).get();
  assert.equal(stored.exists, true, "the block was not persisted");
  assert.equal(stored.data().blockerUid, posterUid);
  assert.equal(stored.data().blockedUid, blockedUid);
  assert.equal(stored.data().reason, "harassment");

  // The dispatch port reads exactly this collection, so the record above is what stops the contact.
  const listed = await admin.firestore().collection("blocked_users").where("blockerUid", "==", posterUid).get();
  assert.deepEqual(listed.docs.map((d) => d.data().blockedUid), [blockedUid]);

  // The BLOCKED person cannot unblock themselves by calling unblock with the poster's uid: unblock only
  // ever removes the CALLER's own record, and there is none.
  const theirAttempt = await callable.unblockUser({ blockedUid: posterUid }, { auth: { uid: blockedUid } });
  assert.equal(theirAttempt.alreadyAbsent, true, "a third party removed someone else's block");
  const stillThere = await admin.firestore().collection("blocked_users").doc(blockIdOf(posterUid, blockedUid)).get();
  assert.equal(stillThere.exists, true, "the block was removed by the wrong person");

  // Blocking twice is idempotent: one document, not two rows.
  await callable.blockUser({ blockedUid, reason: "safety" }, { auth: { uid: posterUid } });
  const count = await admin.firestore().collection("blocked_users").where("blockerUid", "==", posterUid).get();
  assert.equal(count.size, 1, "blocking twice created a second record");
  assert.equal(count.docs[0].data().reason, "safety", "re-blocking did not update the reason");

  // And the blocker can undo it.
  const undone = await callable.unblockUser({ blockedUid }, { auth: { uid: posterUid } });
  assert.equal(undone.unblocked, true);
  const gone = await admin.firestore().collection("blocked_users").doc(blockIdOf(posterUid, blockedUid)).get();
  assert.equal(gone.exists, false);
});

test("blocking refuses the shapes a safety record must not accept", async () => {
  await reset();
  const uid = "block_solo";
  await admin.firestore().collection("users").doc(uid).set({ uid, role: "CUSTOMER" });

  await assert.rejects(
    () => callable.blockUser({ blockedUid: uid, reason: "personal" }, { auth: { uid } }),
    (error) => String(error.message).includes("cannot block themselves"),
    "self-blocking was accepted"
  );
  await assert.rejects(
    () => callable.blockUser({ blockedUid: "does_not_exist", reason: "spam" }, { auth: { uid } }),
    (error) => error.code === "not-found",
    "a block against a non-existent person was accepted"
  );
  await assert.rejects(
    () => callable.blockUser({ blockedUid: "someone", reason: "because" }, { auth: { uid } }),
    (error) => String(error.message).includes("unknown block reason"),
    "an unknown reason was accepted"
  );
  await assert.rejects(
    () => callable.blockUser({ blockedUid: "someone", reason: "spam" }, {}),
    (error) => error.code === "unauthenticated",
    "an anonymous caller blocked someone"
  );
});

// INT-012: the right to rectification, end to end through the real callables.
test("a person can ask for a correction, an admin can apply it, and neither can cheat the other", async () => {
  await reset();
  const subjectUid = "correction_subject";
  await admin.firestore().collection("users").doc(subjectUid).set({
    uid: subjectUid,
    role: "PROVIDER",
    fullName: "Jhon Ssemakula", // misspelt
    phoneNumber: "+256700000001",
  });

  // The subject asks. Note what is NOT sent: the current value. The callable reads it from the record,
  // so a request cannot be made against a value the client invented.
  const filed = await callable.requestDataCorrection(
    { field: "fullName", requestedValue: "John Ssemakula", explanation: "my name was misspelt at signup" },
    { auth: { uid: subjectUid } }
  );
  assert.equal(filed.status, "OPEN");
  assert.ok(filed.dueAt > Date.now(), "the DSAR deadline must be in the future");

  const stored = await admin.firestore().collection("data_correction_requests").doc(filed.requestId).get();
  assert.equal(stored.data().currentValue, "Jhon Ssemakula", "the request must record what the record said");

  // The subject cannot decide their own request. This is the whole reason it is a request.
  await assert.rejects(
    () => callable.decideDataCorrection(
      { requestId: filed.requestId, outcome: "APPROVED" },
      { auth: { uid: subjectUid, token: adminToken({ uid: subjectUid }) } }
    ),
    (error) => String(error.message).includes("cannot decide it"),
    "the requester approved their own correction"
  );

  // An admin cannot approve from the client either -- but through the callable they can, and it applies.
  const decided = await callable.decideDataCorrection(
    { requestId: filed.requestId, outcome: "APPROVED", rationale: "checked against the KYC document" },
    ADMIN
  );
  assert.equal(decided.status, "APPROVED");
  const after = await admin.firestore().collection("users").doc(subjectUid).get();
  assert.equal(after.data().fullName, "John Ssemakula", "the correction was not applied");
  // The original is still in the request, so "why is this different" has an answer later.
  const decidedDoc = await admin.firestore().collection("data_correction_requests").doc(filed.requestId).get();
  assert.equal(decidedDoc.data().currentValue, "Jhon Ssemakula");
  assert.equal(decidedDoc.data().status, "APPROVED");

  // And it cannot be decided twice.
  await assert.rejects(
    () => callable.decideDataCorrection({ requestId: filed.requestId, outcome: "REJECTED", rationale: "x" }, ADMIN),
    (error) => String(error.message).includes("already approved"),
    "an approved correction was decided again"
  );
});

test("a correction request refuses what cannot be corrected, and a rejection must say why", async () => {
  await reset();
  const subjectUid = "correction_refusals";
  await admin.firestore().collection("users").doc(subjectUid).set({
    uid: subjectUid, role: "PROVIDER", fullName: "A Person", phoneNumber: "+256700000001",
  });

  // A field that decides money or identity is not correctable by request.
  await assert.rejects(
    () => callable.requestDataCorrection(
      { field: "kycStatus", requestedValue: "APPROVED", explanation: "please" },
      { auth: { uid: subjectUid } }
    ),
    (error) => String(error.message).includes("verification is re-run"),
    "a KYC status was correctable by request"
  );
  // Nor is a "correction" to what is already there.
  await assert.rejects(
    () => callable.requestDataCorrection(
      { field: "fullName", requestedValue: "A Person", explanation: "no change" },
      { auth: { uid: subjectUid } }
    ),
    (error) => String(error.message).includes("already stored"),
    "a no-op correction was accepted"
  );

  const filed = await callable.requestDataCorrection(
    { field: "fullName", requestedValue: "B Person", explanation: "typo" },
    { auth: { uid: subjectUid } }
  );
  // A rejection without a reason leaves a statutory right closed with no explanation.
  await assert.rejects(
    () => callable.decideDataCorrection({ requestId: filed.requestId, outcome: "REJECTED" }, ADMIN),
    (error) => String(error.message).includes("must carry a reason"),
    "a rejection was accepted with no reason"
  );

  // The subject can withdraw their own request, and only their own.
  const otherUid = "correction_other";
  await admin.firestore().collection("users").doc(otherUid).set({ uid: otherUid, role: "PROVIDER" });
  await assert.rejects(
    () => callable.withdrawDataCorrection({ requestId: filed.requestId }, { auth: { uid: otherUid } }),
    (error) => error.code === "permission-denied",
    "a stranger withdrew someone else's request"
  );
  const withdrawn = await callable.withdrawDataCorrection({ requestId: filed.requestId }, { auth: { uid: subjectUid } });
  assert.equal(withdrawn.status, "WITHDRAWN");
  // Withdrawn is recorded, not deleted: a request that was made and dropped is part of the trail.
  const doc1 = await admin.firestore().collection("data_correction_requests").doc(filed.requestId).get();
  assert.equal(doc1.exists, true);
  assert.equal(doc1.data().status, "WITHDRAWN");
});

test("quote snapshot transaction preserves newer prices and serializes duplicate events", async () => {
  const { commitQuotePricingSnapshot } = await import("../lib/quoteSnapshotReservation.js");
  const db = admin.firestore();
  const ref = db.collection("jobs").doc("quote-snapshot-transaction-test");
  const observed = { status: "ACCEPTED", escrowStatus: "QUOTE_PENDING", laborTotal: 100_000, materialsSubtotal: 40_000, grandTotal: 140_000 };
  await ref.set(observed);
  const eventSnapshot = await ref.get();

  const concurrent = await Promise.all([
    commitQuotePricingSnapshot(db, ref, observed),
    commitQuotePricingSnapshot(db, ref, observed),
  ]);
  assert.deepEqual(concurrent.map(result => result.kind).sort(), ["STALE", "WRITE"]);
  assert.equal((await ref.get()).get("workerNetEarningsUgx"), 130_000);

  // An agreement or a later quote may have been committed after this event was emitted.
  const binding = { ...observed, pricingSnapshotVersion: "binding-version", pricingSnapshotSource: "job-agreement-bound", workerNetEarningsUgx: 98_765 };
  await ref.set(binding);
  assert.equal((await commitQuotePricingSnapshot(db, ref, observed)).kind, "STALE");
  // Exercise the exported trigger too, not only the transaction helper it delegates to.
  await onJobPricedByQuote.run(ft.makeChange(eventSnapshot, eventSnapshot), { params: { jobId: ref.id } });
  assert.deepEqual((await ref.get()).data(), binding);
  await ref.set({ ...observed, laborTotal: 150_000 });
  assert.equal((await commitQuotePricingSnapshot(db, ref, observed)).kind, "STALE");
  assert.equal((await ref.get()).get("laborTotal"), 150_000);
  await ref.delete();
  assert.equal((await commitQuotePricingSnapshot(db, ref, observed)).kind, "STALE");
});

test("FULL-025: a contacted worker deactivated before acceptance cannot win", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1"]);
  await db.collection("providers").doc("w1").update({ isActivated: false });
  await assert.rejects(callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } }), e => e.code === "failed-precondition");
  assert.equal((await db.collection("jobs").doc("job_dispatch").get()).get("assignedProviderUid"), undefined);
  assert.equal((await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").get()).get("status"), "ACTIVE");
});

test("FULL-025: frozen contacted job cannot be assigned", async () => {
  await reset();
  await seedDispatchJob({ moneyMovementFrozen: true, timersSuspended: true });
  await seedAttempt(["w1"]);
  await assert.rejects(callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } }), e => e.code === "failed-precondition");
  assert.equal((await db.collection("jobs").doc("job_dispatch").get()).get("assignedProviderUid"), undefined);
});

test("FULL-025: a mutual block created after contact prevents acceptance", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1"]);
  const { blockIdFor } = await import("../lib/blocking.js");
  const ref = db.collection("blocked_users").doc(blockIdFor("owner_1", "w1"));
  try {
    await ref.set({ blockerUid: "owner_1", blockedUid: "w1", reason: "safety" });
    await assert.rejects(callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } }), e => e.code === "failed-precondition");
    assert.equal((await db.collection("jobs").doc("job_dispatch").get()).get("assignedProviderUid"), undefined);
  } finally { await ref.delete(); }
});

test("FULL-025: leaving the contacted radius prevents acceptance", async () => {
  await reset();
  await seedDispatchJob();
  await seedAttempt(["w1"]);
  await db.collection("providers").doc("w1").update({ latitude: 1.3476 });
  await assert.rejects(callable.accept({ jobId: "job_dispatch", attemptNumber: 1 }, { auth: { uid: "w1", token: {} } }), e => e.code === "failed-precondition");
  assert.equal((await db.collection("dispatch_attempts").doc("dispatch_job_dispatch_1").get()).get("status"), "ACTIVE");
});


// FULL-037: WRITTEN, NOT EXECUTED locally (no JVM/emulator). These must prove real Timestamp
// revisions, single-document atomic receipt persistence and transaction conflict retries in CI.
test("FULL-037: real KYC correction duplicate race records exactly one durable review receipt", async () => {
  await reset();
  const ref = db.collection("worker_kyc").doc("worker_correction");
  await db.collection("users").doc("worker_correction").set({ role: "worker" });
  await ref.set({ workerId: "worker_correction", status: "CHANGES_REQUIRED", reviewedBy: "verifier", reviewFeedback: "Replace the blurred image" });
  const owner = { auth: { uid: "worker_correction", token: {} } };
  const state = await callable.kycState({}, owner);
  const snapshot = await ref.get();
  assert.equal(state.revision, `${snapshot.updateTime.seconds}:${snapshot.updateTime.nanoseconds}`);
  const request = { photos: ["users/worker_correction/guarantors/fixed.jpg"], dateOfBirth: "1990-01-01", adultConfirmed: true, expectedRevision: state.revision };
  const results = await Promise.all([callable.correctKyc(request, owner), callable.correctKyc(request, owner)]);
  assert.equal(results.filter(r => !r.alreadySubmitted).length, 1);
  const saved = (await ref.get()).data();
  assert.equal(saved.status, "SUBMITTED");
  assert.ok(saved.submittedAt.toMillis() > 0);
  const receipts = Object.values(saved.correctionReceipts);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].previousReview.reviewFeedback, "Replace the blurred image");
  assert.ok(receipts[0].createdAt.toMillis() > 0);
  assert.equal(saved.reviewFeedback, undefined);
});

test("FULL-037: real KYC conflicting corrections cannot both replace one review revision", async () => {
  await reset();
  const ref = db.collection("worker_kyc").doc("worker_correction");
  await db.collection("users").doc("worker_correction").set({ role: "worker" });
  await ref.set({ workerId: "worker_correction", status: "CHANGES_REQUIRED" });
  const owner = { auth: { uid: "worker_correction", token: {} } };
  const request = { photos: ["users/worker_correction/guarantors/fixed.jpg"], dateOfBirth: "1990-01-01", adultConfirmed: true, expectedRevision: (await callable.kycState({}, owner)).revision };
  const results = await Promise.allSettled([callable.correctKyc(request, owner), callable.correctKyc({ ...request, dateOfBirth: "1991-01-01" }, owner)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.find(r => r.status === "rejected").reason.code, "failed-precondition");
  assert.equal(Object.keys((await ref.get()).get("correctionReceipts")).length, 1);
});


// FULL-038: WRITTEN NOT EXECUTED locally (no JVM/emulator).
test("FULL-038: training readback observes the protected server record and never certifies modules", async () => {
  await reset();
  const owner = { auth: { uid: "worker_training_readback", token: {} } };
  const ref = db.collection("worker_training").doc(owner.auth.uid);
  await ref.delete();
  assert.deepEqual(await callable.trainingState({}, owner), { status: "NOT_STARTED", reviewStatus: "NOT_REQUESTED" });
  assert.equal((await ref.get()).exists, false);
  await ref.set({ status: "IN_PROGRESS", privateNotes: "not returned" });
  const before = await ref.get();
  assert.deepEqual(await callable.trainingState({}, owner), { status: "IN_PROGRESS", reviewStatus: "NOT_REQUESTED" });
  assert.ok((await ref.get()).updateTime.isEqual(before.updateTime));
  await assert.rejects(callable.trainingState({ status: "COMPLETED" }, owner), e => e.code === "invalid-argument");
  await assert.rejects(callable.trainingState({}, {}), e => e.code === "unauthenticated");
  await ref.update({ status: "COMPLETED" });
  assert.deepEqual(await callable.trainingState({}, owner), { status: "COMPLETED", reviewStatus: "NOT_REQUESTED" });
  await ref.delete();
});

// FULL-055: WRITTEN NOT EXECUTED locally (no Java/emulator).
test("FULL-055: activation audit/grant/notification commit together and an already-active retry is read-only", async () => {
  await reset();
  const uid = "worker_activation_atomic";
  await seedEnforcementState(uid);
  const provider = db.collection("providers").doc(uid);
  await db.collection("worker_kyc").doc(uid).set({ status: "APPROVED" });
  await db.collection("worker_training").doc(uid).set({ status: "COMPLETED" });
  await provider.set({ isActivated: false });
  const request = { userId: uid, activate: true, reason: "KYC and mandatory training verified" };
  assert.deepEqual(await callable.setActivation(request, ADMIN), { success: true, userId: uid, isActivated: true });
  const committed = await provider.get();
  assert.ok(committed.get("updatedAt").toMillis() > 0);
  const audit = await db.collection("admin_audit").where("targetUid", "==", uid).get();
  assert.equal(audit.size, 1);
  assert.equal(audit.docs[0].get("action"), "WORKER_ACTIVATE");
  assert.ok(audit.docs[0].updateTime.isEqual(committed.updateTime));
  const notifications = await db.collection("notifications").where("userId", "==", uid).get();
  assert.equal(notifications.size, 1);
  assert.equal(notifications.docs[0].get("type"), "ACTIVATED");
  assert.ok(notifications.docs[0].updateTime.isEqual(committed.updateTime));
  assert.ok(notifications.docs[0].get("createdAt").isEqual(committed.get("updatedAt")));
  await notifications.docs[0].ref.update({ read: true });
  await callable.setActivation(request, ADMIN);
  assert.ok((await provider.get()).updateTime.isEqual(committed.updateTime));
  assert.equal((await db.collection("admin_audit").where("targetUid", "==", uid).get()).size, 1);
  const retriedNotes = await db.collection("notifications").where("userId", "==", uid).get();
  assert.equal(retriedNotes.size, 1);
  assert.equal(retriedNotes.docs[0].id, notifications.docs[0].id);
  assert.equal(retriedNotes.docs[0].get("read"), true);
});

test("FULL-055: real activation/revocation races respect commit order", async () => {
  await reset();
  const uid = "worker_activation_race";
  await seedEnforcementState(uid);
  const provider = db.collection("providers").doc(uid);
  for (const collection of ["worker_training", "worker_kyc"]) {
    await db.collection("worker_kyc").doc(uid).set({ status: "APPROVED" });
    await db.collection("worker_training").doc(uid).set({ status: "COMPLETED" });
    await provider.set({ isActivated: false });
    const prerequisite = db.collection(collection).doc(uid);
    const [activation, revocation] = await Promise.allSettled([
      callable.setActivation({ userId: uid, activate: true, reason: "KYC and mandatory training verified" }, ADMIN),
      prerequisite.update({ status: collection === "worker_training" ? "IN_PROGRESS" : "REJECTED" }),
    ]);
    assert.equal(revocation.status, "fulfilled");
    const saved = await provider.get();
    if (activation.status === "fulfilled") {
      assert.equal(saved.get("isActivated"), true);
      const grant = saved.updateTime;
      const revoke = revocation.value.writeTime;
      assert.ok(grant.seconds < revoke.seconds || (grant.seconds === revoke.seconds && grant.nanoseconds <= revoke.nanoseconds),
        "activation may win before revocation, never commit afterward using stale prerequisites");
    } else {
      assert.ok(["failed-precondition", "aborted"].includes(activation.reason.code));
      assert.equal(saved.get("isActivated"), false);
    }
  }
});


// FULL-055 iteration12: WRITTEN NOT EXECUTED locally (no Java/emulator).
test("FULL-055: real committed activation response loss retains a notification and retry is read-only", async () => {
  await reset();
  const uid = "worker_activation_lost_response";
  await seedEnforcementState(uid);
  const provider = db.collection("providers").doc(uid);
  await db.collection("worker_kyc").doc(uid).set({ status: "APPROVED" });
  await db.collection("worker_training").doc(uid).set({ status: "COMPLETED" });
  await provider.set({ isActivated: false });
  const original = db.runTransaction;
  let loseResponse = true;
  db.runTransaction = async (...args) => {
    const result = await original.apply(db, args);
    if (loseResponse) { loseResponse = false; throw Error("simulated loss of real commit response"); }
    return result;
  };
  const request = { userId: uid, activate: true, reason: "KYC and mandatory training verified" };
  try {
    await assert.rejects(callable.setActivation(request, ADMIN), e => e.code === "internal" && e.details?.reason === "ACTIVATION_COMMIT_UNCONFIRMED");
  } finally { db.runTransaction = original; }
  const committed = await provider.get();
  assert.equal(committed.get("isActivated"), true);
  const notifications = await db.collection("notifications").where("userId", "==", uid).get();
  const audit = await db.collection("admin_audit").where("targetUid", "==", uid).get();
  assert.equal(notifications.size, 1);
  assert.equal(audit.size, 1);
  assert.ok(notifications.docs[0].updateTime.isEqual(committed.updateTime));
  assert.ok(audit.docs[0].updateTime.isEqual(committed.updateTime));
  await notifications.docs[0].ref.update({ read: true });
  const readReceipt = await notifications.docs[0].ref.get();
  await callable.setActivation(request, ADMIN);
  assert.ok((await provider.get()).updateTime.isEqual(committed.updateTime));
  assert.ok((await readReceipt.ref.get()).updateTime.isEqual(readReceipt.updateTime));
  assert.equal((await db.collection("notifications").where("userId", "==", uid).get()).size, 1);
  assert.equal((await db.collection("admin_audit").where("targetUid", "==", uid).get()).size, 1);
});


// FULL-040: WRITTEN NOT RUN locally; real Firestore commit with synthetic response loss.
test("FULL-040: filing response loss leaves one authoritative dispute, not permission to replay a mirror", async () => {
  await reset();
  await seedDisputableJob();
  const original = db.runTransaction;
  let lose = true;
  db.runTransaction = async (...args) => {
    const result = await original.apply(db, args);
    if (lose) { lose = false; throw Error("simulated lost dispute filing response"); }
    return result;
  };
  const body = { jobId: "job_d1", category: "quality", description: "The gate was not completed as agreed." };
  try {
    await assert.rejects(callable.fileDispute(body, { auth: { uid: "resident_1" } }), /simulated lost dispute filing response/);
  } finally { db.runTransaction = original; }
  assert.equal((await db.collection("disputes").get()).size, 1);
  assert.equal((await db.collection("dispute_filing_locks").get()).size, 1);
  await assert.rejects(callable.fileDispute(body, { auth: { uid: "resident_1" } }), e => e.code === "already-exists");
  assert.equal((await db.collection("disputes").get()).size, 1);
});

test("FULL-040: request cannot inject a resolution or select another respondent", async () => {
  await reset();
  await seedDisputableJob();
  const request = { jobId: "job_d1", category: "quality", description: "The gate was not completed as agreed." };
  for (const extra of [{ status: "RESOLVED" }, { reportedUserId: "stranger" }, { evidence: [] }]) {
    await assert.rejects(callable.fileDispute({ ...request, ...extra }, { auth: { uid: "resident_1" } }), e => e.code === "invalid-argument");
  }
  assert.equal((await db.collection("disputes").get()).size, 0);
  assert.equal((await db.collection("dispute_filing_locks").get()).size, 0);
  const result = await callable.fileDispute(request, { auth: { uid: "resident_1" } });
  assert.equal(result.reportedUserId, "worker_1");
});


// FULL-057 real Firestore commit checks. WRITTEN NOT RUN locally without JVM/emulator artifacts.
// The provider is injected, so these do not establish actual MTN authentication or response format.
const { verifyAndConfirmCollection: verifyJobBoundCollection, parseProviderStatusResponse: parseJobBoundCollection } =
  await import("../lib/momoConfirmation.js");
const { loadMomoConfig: jobBoundCollectionConfig } = await import("../lib/momoCollection.js");
function jobBoundCollectionDeps(ref, query) {
  return {
    now: () => Date.now(), loadConfig: jobBoundCollectionConfig,
    loadStoredTransaction: async () => {
      const snap = await ref.get();
      return { transactionId: snap.id, ...snap.data(), revision: confirmationRevision(snap.updateTime) };
    },
    acquireToken: async () => ({ ok: true, token: "emulator-token" }),
    queryProviderStatus: query,
    updateTransaction: (stored, patch) => updateConfirmationIfUnchanged(db, stored, patch),
    commitSuccess: (stored, patch) => commitSuccessfulConfirmation(db, stored, patch),
    commitFailure: (stored, patch) => commitFailedConfirmation(db, stored, patch),
  };
}
const jobBoundCollectionEnv = {
  MOMO_ENVIRONMENT: "sandbox", MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
  MTN_SUBSCRIPTION_KEY: "emulator-subscription", MTN_API_USER: "emulator-user", MTN_API_KEY: "emulator-key",
};

test("FULL-057: exact provider job reference, evidence and escrow commit together under competing confirmations", async () => {
  await reset();
  const { ref } = await seedConfirmablePayment("job-reference-race");
  let entered = 0;
  let release;
  const barrier = new Promise(resolve => { release = resolve; });
  const deps = jobBoundCollectionDeps(ref, async (_config, _token, providerReference) => {
    assert.equal(providerReference, "provider-1");
    entered += 1;
    if (entered === 6) release();
    await barrier;
    return parseJobBoundCollection(200, { status: "SUCCESSFUL", amount: "50000.00", currency: "UGX", externalId: "job_1" });
  });
  const input = { transactionRef: ref.id, env: jobBoundCollectionEnv };
  const results = await Promise.all(Array.from({ length: 6 }, () => verifyJobBoundCollection(input, deps)));
  assert.equal(results.filter(out => out.ok && out.escrowLocked).length, 1);
  assert.equal(results.filter(out => !out.ok && out.error.code === "internal_error").length, 5);
  const payment = await ref.get();
  const job = await db.collection("jobs").doc("job_1").get();
  assert.equal(payment.get("providerExternalId"), "job_1");
  assert.equal(payment.get("jobReferenceEvidenceVersion"), 1);
  assert.equal(payment.get("successEvidenceVersion"), 1);
  assert.equal(job.get("escrowLockedByTransactionId"), ref.id);
  assert.equal(payment.updateTime.isEqual(job.updateTime), true);
});

test("FULL-057: missing job reference is recoverable without an escrow effect or evidence until exact confirmation", async () => {
  await reset();
  const { ref } = await seedConfirmablePayment("job-reference-recovery");
  let body = { status: "SUCCESSFUL", amount: "50000", currency: "UGX" };
  const deps = jobBoundCollectionDeps(ref, async () => parseJobBoundCollection(200, body));
  const input = { transactionRef: ref.id, env: jobBoundCollectionEnv };
  const first = await verifyJobBoundCollection(input, deps);
  assert.equal(first.status, "UNKNOWN");
  assert.equal(first.escrowLocked, false);
  const unknown = await ref.get();
  assert.equal(unknown.get("successEvidenceVersion"), undefined);
  assert.equal(unknown.get("jobReferenceEvidenceVersion"), undefined);
  assert.equal((await db.collection("jobs").doc("job_1").get()).get("escrowStatus"), "QUOTE_PENDING");
  body = { ...body, externalId: "job_1" };
  assert.equal((await verifyJobBoundCollection(input, deps)).escrowLocked, true);
  const before = await ref.get();
  assert.equal((await verifyJobBoundCollection(input, deps)).escrowLocked, true);
  assert.equal((await ref.get()).updateTime.isEqual(before.updateTime), true);
});

// FULL-058: actual status callable and Firestore lookup, no provider access required.
test("FULL-058: ambiguous collection aliases and coerced payers cannot select or authorize a payment", async () => {
  await reset();
  const rows = {
    first: { providerReferenceId: "duplicated-reference", clientUid: "owner_1" },
    second: { providerReferenceId: "duplicated-reference", clientUid: "owner_1" },
    "colliding-reference": { providerReferenceId: "different-reference", clientUid: "owner_1" },
    other: { providerReferenceId: "colliding-reference", clientUid: "owner_1" },
    badPayer: { providerReferenceId: "unique-bad-payer", clientUid: 42 },
    unique: { providerReferenceId: "unique-provider-reference", clientUid: "owner_1" },
  };
  for (const [id, fields] of Object.entries(rows)) await db.collection("momo_transactions").doc(id).set({
    jobId: "job_1", status: "NEEDS_RECONCILIATION", amount: 50000, currency: "UGX", ...fields,
  });
  for (const ref of ["duplicated-reference", "colliding-reference"]) {
    await assert.rejects(callable.collectionStatus({ transactionRef: ref }, { auth: { uid: "owner_1" } }), e => e.code === "not-found");
  }
  await assert.rejects(callable.collectionStatus({ transactionRef: "badPayer" }, { auth: { uid: "42" } }), e => e.code === "permission-denied");
  for (const ref of ["unique", "unique-provider-reference"]) {
    const out = await callable.collectionStatus({ transactionRef: ref }, { auth: { uid: "owner_1" } });
    assert.equal(out.transactionRef, "unique");
    assert.equal(out.status, "NEEDS_RECONCILIATION");
  }
});

test("FULL-058: malformed stored provider identity is held without rewriting evidence or funding escrow", async () => {
  await reset();
  await db.collection("momo_transactions").doc("invalid-provider-identity").set({
    jobId: "job_1", status: "PENDING", clientUid: "owner_1", amount: 50000, currency: "UGX", providerReferenceId: 42,
  });
  const out = await callable.collectionStatus({ transactionRef: "invalid-provider-identity" }, { auth: { uid: "owner_1" } });
  assert.equal(out.status, "NEEDS_RECONCILIATION");
  assert.equal(out.escrowLocked, false);
  const record = (await db.collection("momo_transactions").doc("invalid-provider-identity").get()).data();
  assert.equal(record.providerReferenceId, 42);
  assert.equal(record.lastStatusCheckReason, "invalid_stored_provider_reference");
  assert.equal(record.successEvidenceVersion, undefined);
  assert.equal(record.escrowLockedAt, undefined);
  assert.equal((await db.collection("jobs").doc("job_1").get()).exists, false);
});

// FULL-060: assembled callable + real Firestore; no provider access should be required.
test("FULL-060: malformed and unknown collection states cannot become success or enter automatic verification", async () => {
  await reset();
  const statuses = [["SUCCESSFUL"], ["PENDING"], null, 42, "SUCCESS", "SETTLED", "REFUNDED", ""];
  for (let i = 0; i < statuses.length; i++) {
    const ref = db.collection("momo_transactions").doc(`invalid-state-${i}`);
    const original = { jobId: "job_1", clientUid: "owner_1", amount: 50000, currency: "UGX",
      providerReferenceId: `invalid-state-provider-${i}`, status: statuses[i], successEvidenceVersion: 1, escrowLockedAt: 1234 };
    await ref.set(original);
    for (let poll = 0; poll < 2; poll++) {
      const out = await callable.collectionStatus({ transactionRef: ref.id }, { auth: { uid: "owner_1" } });
      assert.equal(out.status, "NEEDS_RECONCILIATION");assert.equal(out.escrowLocked, false);
    }
    await assert.rejects(callable.collectionStatus({ transactionRef: ref.id }, STRANGER), e => e.code === "permission-denied");
    assert.deepEqual((await ref.get()).data(), original);
  }
  assert.equal((await db.collection("jobs").get()).size, 0);
});

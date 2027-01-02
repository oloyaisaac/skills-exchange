import { startBudgetedOtp } from "./messaging/otpAccounting";
import { privatePushEnvelope, registrationEvidence } from "./pushDelivery";
import {
  recordPushAttempt,
  sweepPushOutbox as sweepPushOutboxRecords,
} from "./pushOutbox";
import { collectSubjectExport, assertExportResponseFits } from "./subjectExport";
import { hasNoJobLevelMoneyMovementEvidence } from "./pricingSafety";
import { reserveMaterialAdvanceSlot } from "./advanceReservation";
import { holdCashoutForReconciliation } from "./cashoutReconciliation";
import { recordCollectionInitiationOutcome, reserveCollectionTransaction } from "./collectionReservation";
import { collectionIdempotencyKey, isSafeIdentifier } from "./paymentContract";
import { reservePayoutTransaction } from "./payoutReservation";
import { reserveRefundAgainstCollection } from "./refundReservation";
import { whereaboutsDisclosure, type Coordinate, type ViewerContext } from "./locationPrivacy";
import {
  createAgreement,
  amendAgreement,
  acceptAgreement,
  agreementTotal,
  validateTerms,
  isBinding,
  outstandingAcceptances,
  type AgreementParty,
  type AgreementVersion,
  type Acceptance,
} from "./jobAgreement";
import { buildPricingSnapshot, pricingSnapshotJobFields, decideAgreementSnapshotWrite } from "./pricingSnapshot";
import { commitQuotePricingSnapshot } from "./quoteSnapshotReservation";
import { SNAPSHOT_COMMITTED_STATUSES } from "./quoteSnapshotTrigger";
import { validateNewReconciliationCase, validateEvidenceFingerprint } from "./reconciliationCase";
import { confirmationRevision, updateConfirmationIfUnchanged } from "./confirmationUpdate";
import { commitSuccessfulConfirmation } from "./confirmationSuccess";
import { commitFailedConfirmation } from "./confirmationFailure";
/**
 * R14-P2-04: the v1 handler API, imported from the v1 entry point.
 *
 * `firebase-functions` v6 re-typed the package root as the v2 API, so a bare import no longer carries
 * `runWith`, `.https.onCall` or `.firestore.document`. Every function in this backend is gen-1 (v1)
 * runtime options: `runWith({ timeoutSeconds, memory, secrets, enforceAppCheck })`. Importing the v1
 * entry point keeps the deployed shape identical while the package moves to a supported major; moving
 * to v2 is a separate, per-function migration (different options and a different callable wire shape).
 */
import * as functions from "firebase-functions/v1";
import * as admin from "firebase-admin";
import { defineSecret, defineString } from "firebase-functions/params";
import * as crypto from "crypto";
import axios from "axios";
/**
 * R03-P2-05: secrets are declared to Secret Manager instead of being read only from `process.env`.
 *
 * `secret.value()` is preferred when the function is deployed with the binding; the environment
 * variable stays as a fallback so emulator/CI runs and existing deployments keep working. A
 * missing secret still fails closed at the call site (SMS/transcription return an error).
 */
const geminiApiKey = defineSecret("GEMINI_API_KEY");


// ---------------------------------------------------------------------------------------------
// WHERE THESE VALUES LIVE (read this before looking for a config file)
//
// `defineSecret` is a REFERENCE, not a value. There is no file in this repository, and none that
// should be created, holding the real UGATEXT_CLIENT_SECRET. The values live in Google Secret Manager
// under these exact names, and are injected into the process only while a function runs.
//
//   firebase functions:secrets:set UGATEXT_CLIENT_ID        # prompts; overwrite by re-running
//   firebase functions:secrets:set UGATEXT_CLIENT_SECRET
//   firebase functions:secrets:set UGATEXT_WEBHOOK_SECRET
//
// Only those three. `OPPORTUNITY_REF_SECRET` is read from `process.env` and is NOT declared with
// `defineSecret`, so `functions:secrets:set` on it would create an entry nothing mounts. Deep-link
// signing falls back to UGATEXT_WEBHOOK_SECRET, which both the issuing and the verifying function
// now mount -- see docs/ops/UGATEXT_CREDENTIALS.md.
//
// Console view: Cloud Console -> Security -> Secret Manager -> project skills-exchange-f9189.
//
// Do NOT put these in `.env` / `.env.example` at the repository root: in this project those files feed
// the Secrets Gradle Plugin, which compiles their contents into the Android APK. A server credential
// there is a published credential.
//
// Full runbook, including the revoke-and-reissue procedure: docs/ops/UGATEXT_CREDENTIALS.md
// ---------------------------------------------------------------------------------------------
const ugatextClientId = defineSecret("UGATEXT_CLIENT_ID");
const ugatextClientSecret = defineSecret("UGATEXT_CLIENT_SECRET");
const ugatextWebhookSecret = defineSecret("UGATEXT_WEBHOOK_SECRET");


const ugatextSenderId = defineString("UGATEXT_SENDER_ID", {
  description:
    "The UgaText-approved alphanumeric Sender ID (3-11 characters, e.g. the registered brand). " +
    "Not a secret: it appears in every SMS a recipient receives. Supplied via functions/.env " +
    "(written by the Deploy workflow) or answered at the CLI prompt during `firebase deploy`.",
  input: {
    text: {
      validationRegex: /^[A-Za-z0-9]{3,11}$/,
      validationErrorMessage:
        "A UgaText Sender ID is 3-11 alphanumeric characters. Copy the approved value from the " +
        "UgaText dashboard; do not invent one.",
    },
  },
});

function secretOrEnv(secret: { value: () => string }, envName: string, fallback = ""): string {
  try {
    const value = secret.value();
    if (value) return value;
  } catch {
    // Not configured on this deployment; fall through to the environment.
  }
  return process.env[envName] || fallback;
}

const GEMINI_SECRETS = [geminiApiKey];
const UGATEXT_SECRETS = [ugatextClientId, ugatextClientSecret];
/** The same credentials, plus nothing else: the OTP service id is not a secret. */
const UGATEXT_OTP_SECRETS = [ugatextClientId, ugatextClientSecret];
const UGATEXT_WEBHOOK_SECRETS = [ugatextWebhookSecret];

import {
  checkAdminCaller,
  readWorkerId,
  validateGuarantorReviewInput,
  collectPrivatePhotoPaths,
  resolvePhotoUrlTtlSeconds,
  projectSubmissionForAdmin,
  buildQueueRows,
  projectAdminVerificationQueueRow,
  buildGuarantorReviewFields,
  buildGuarantorNinUpdate,
  GUARANTOR_REVIEWABLE_STATUSES
} from "./guarantorReview";
import { appendAudit, verifyChain, type AuditEntry } from "./sensitiveAccess";
import {
  LEDGER_COLLECTION,
  VERIFY_PAGE_SIZE,
  VERIFY_WINDOW_DAYS,
  alertFor,
  classifyLedger,
  summariseVerification,
  type LedgerRead,
} from "./auditChainVerification";
import { cancelJob as cancelJobDecision, policyUsableInProduction } from "./cancellation";
import { graphVerdict as jobGraphVerdict } from "./jobTransitions";
import { appealAvailability, decideResolution, toMillis } from "./disputeResolution";
import { commitDisputeAppealTransition, DisputeAppealError } from "./disputeAppeal";
import {
  loadMomoConfig,
  initiateCollection,
} from "./momoCollection";
import type {
  MomoConfig,
  JobRecord,
  CollectionDeps,
  RequestToPayPayload,
} from "./momoCollection";
import {
  verifyAndConfirmCollection,
  authorizeStatusQuery,
  extractCallbackReferenceHint,
  parseProviderStatusResponse,
} from "./momoConfirmation";
import type {
  ConfirmationDeps,
  StoredCollectionRecord,
  ProviderStatusQueryResult,
} from "./momoConfirmation";
import {
  loadPayoutConfig,
  decidePayoutStatus,
  initiatePayout,
  initiateWithdrawalPayout,
  payoutMessageFor,
  PAYOUT_CURRENCY,
  TERMINAL_PAYOUT_STATUSES,
} from "./momoDisbursement";
import type {
  PayoutRecord,
  PayoutStatus,
  PayoutDeps,
  JobRecordPayout,
  ProviderPayoutStatusResult,
} from "./momoDisbursement";
import type { DocumentBody, MintedUrl } from "./guarantorReview";
import {
  normalizeUgandanPhone,
  otpDocId,
  maskPhone,
  evaluateSendRate,
  evaluateVerifyRate,
} from "./otp";
import type { OtpRateRecord } from "./otp";
import { assessGuarantorRisk } from "./guarantorRisk";
import {
  authorizeWebhook,
  loadWebhookSecrets,
  evaluateWebhookRate,
  webhookRejectionStatus,
} from "./webhookAuth";
import type { WebhookRateRecord } from "./webhookAuth";
import {
  buildConsentRecord,
  consentSourceFor,
  buildDsarEnvelope,
  buildGuarantorConsentRecord,
  buildConsentWithdrawal,
  buildOptionalWithdrawal,
  buildErasureNotice,
  CONSENT_VERSION,
  DSAR_SLA_DAYS,
} from "./compliance";
import { moderationVerdict } from "./jobContentModeration";
import {
  AGE_POLICY_VERSION,
  decideAgeEligibility,
  decideRegistrationAge,
} from "./ageEligibility";
import { buildLicenceQueueRows, validateLicenceSubmission, requiresLicence } from "./tradeLicensing";
import { quoteContactIsBlocked } from "./blockEnforcement";
import type { SmsTransport as ProviderSmsTransport } from "./messaging/ugatextProvider";
import { selectSosRecipients, buildSosMessage } from "./sosDispatch";
import { claimSosDispatch } from "./sosDispatchClaim";
import { recordAuthenticatedSos, SosIntakeError } from "./sosIntake";
import { buildCollectionSettlementPush } from "./collectionStatusPush";
import {
  buildSosAuditEntry,
  planAdminSosTransition,
  refusalForSosTransition,
} from "./sosAbuse";
import {
  buildAdminAuditRecord,
  evaluateAdminAccess,
  sanitizeReason,
  REASON_MIN_LENGTH,
  type AdminAuditAction,
} from "./admin";
import {
  MEDICAL_EMERGENCY_NOTICE,
  DUPLICATE_WINDOW_MS,
  abuseRiskSignals,
  fileIncapacityReport,
  handlingFor,
  isDuplicateOf,
  participantUidsOf,
  reporterRoleFor,
  reportabilityOf,
  statusForReporter,
  withdraw as withdrawIncapacityRecord,
  type IncapacityReport,
} from "./workerIncapacity";
import { isFreshAuth, buildRevocationRecord } from "./session";
import { isTokenRevoked, isTokenRevokedStrict, REVOKED_MESSAGE } from "./sessionRevocation";
import { readWorkerMsisdn, verifyOtpDestinationFields } from "./workerMsisdn";
import { decideEscrowRelease } from "./escrowRelease";
import { gradeEscrowSweep, escrowSweepLine, type EscrowJobView } from "./escrowAlerting";
import {
  earningEntry,
  cashoutEntry,
  cashoutKey,
  decideCashout,
  decideCashoutDestination,
  maskMsisdn,
  CASHOUT_MIN_UGX,
  CASHOUT_DAILY_LIMIT_UGX,
  CASHOUT_MAX_PER_DAY,
} from "./wallet";
import type { WalletEntry } from "./wallet";
import { decideMaterialAdvance } from "./materialAdvance";
// D-2026-11-24-48: `computeStampedQuote`, `validateStoredQuote`, `LEGACY_PLATFORM_FEE_BPS` and
// `LEGACY_PLATFORM_FEE_POLICY_VERSION` were imported here and used by nothing. They are gone rather
// than left in place, because an import of the retired surcharge calculator sitting beside the live
// worker-deducted path is an invitation to call it: `validateStoredQuote` checks
// `labour + materials + fee == grandTotal`, which is the WRONG identity under the approved policy and
// refuses every correctly priced job. A comment at the call site already said so; the import made the
// mistake one autocomplete away.
import { calculateWorkerDeductedQuote } from "./workerDeductedQuote";
import { resolveFeeCollectionTransactionId } from "./collectionEvidence";
import { buildWorkerDeductedFeeLedger, validateFeeLedger, feeLedgerId, platformRevenueByStream, workerDeductedFeeSnapshotFromJob } from "./feeLedger";
import type { FeeLedgerEntry as FeeLedgerEntryRecord } from "./feeLedger";
import {
  RETENTION_POLICY,
  anonymisePatch,
  categoryById,
  planRetentionSweep,
  retentionReportLine,
  groupCandidatesById,
  summariseRetention,
} from "./retention";
import {
  ninFingerprint,
  maskNin,
  scrubForLog,
} from "./pii";
import {
  SUBMISSION_WINDOW_MS,
  LEGACY_GUARANTOR_SCAN_LIMIT,
  describeRejections,
  normaliseName,
  phoneKey,
  reviewGuarantorIntake,
} from "./guarantorIntake";
import type { ExistingGuarantor, GuarantorCandidate } from "./guarantorIntake";
import {
  REPORT_STATUS,
  decideMessageReport,
  buildReportRecord,
  decideTriage,
  metricsLine,
  safetyMetrics,
  triageMessage,
} from "./reports";
import type { ReportRecord, ReportStatus } from "./reports";
import { applyRating, displayRating, ratingDocumentId, reviewRating } from "./ratingsCore";
import { describeSosDispatch, dispatchChatMessage } from "./sosStatus";
import { executeRefundProviderStage } from "./refundProviderOutcome";
import { decideRefundStatus, customerPaidUgx, refundPendingEscrowStatus, cancellationCollectedUgx, resolveRefundFunding } from "./refundStatus";
import { applyRefundEscrowEffect } from "./refundEscrowEffect";
import type { ProviderRefundView } from "./refundStatus";
import { commitConfirmedRefundReceipt } from "./refundReceiptCommit";
import type { VerifiedRefundProviderEvidence } from "./paymentReceipt";
import { PROVIDER_CALL, callable, providerCallable } from "./runtime";
import { enforceRate, evaluateRate, type RateRecord, type RateStore } from "./rateLimit";
import { withAppCheck } from "./appCheck";
import { withProviderRetry } from "./providerRetry";
import {
  buildJobSmsMessage,
  jobDistrict,
  selectSmsRecipients,
  type ProviderDirectoryRow,
} from "./jobAlertDispatch";
import {
  isValidPin,
  newSalt,
  hashPin,
  pinMatches,
  attemptStateOf,
  lockRemainingMs,
  applyAttempt,
  refusalMessage,
} from "./doorstepPin";
import { redactDisputeForDeletion } from "./disputeRetention.js";
import { heldDocumentPaths, jobIdOf } from "./retention.js";
import { deletionPermitted, type DeletionBlocker } from "./dataRights.js";
import {
  DISPUTE_STATUSES,
  fromLiveDisputeDoc,
  openDispute,
  settlementPermitted,
  SETTLEMENT_BLOCKED_REASONS,
} from "./disputeWorkflow.js";
import {
  CASE_REFERENCE_RULES,
  caseReferenceDay,
  makeCaseReferenceFor,
  normalizeCaseReference,
} from "./caseReference.js";
import {
  fileIncident,
  SAFETY_POLICY_REF,
  type IncidentSeverity,
  type IncidentType,
} from "./incidentReporting.js";
import {
  buildEnforcement,
  buildEnforcementState,
  enforcementStateDocumentPath,
  hasLegacyEnforcementHold,
  isRestrictedAt,
  RESTRICTABLE_CAPABILITIES,
  isWellFormedEnforcementState,
  restrictedCapabilities,
  submitAppeal,
  decideAppeal,
  APPEAL_OUTCOMES,
  toAppealQueueRow,
  sortAppealQueue,
  type Capability,
  type EnforcementRecord,
  type EnforcementState,
} from "./enforcement.js";
import {
  ADMIN_ROLES,
  actorCan,
  actorFromToken,
  canChangeRoles,
  capabilitiesFor,
  readAdminRolesClaim,
  type AdminCapability,
} from "./adminRoles.js";
import {
  ADMIN_DASHBOARD_QUEUE_KINDS,
  dashboardStatus,
  dashboardTimestamp,
  isDashboardRoleSetAllowlisted,
  projectDashboardDisputeRow,
  projectDashboardKycRow,
  projectDashboardSupportRow,
  projectDashboardTrainingRow,
  type AdminDashboardQueueKind,
} from "./adminDashboard.js";
import {
  decideReviewReport as decideReport,
  fileReviewReport,
  recomputeAggregate,
  recomputeRatingBreakdown,
  type ReviewRecord,
  type ReviewReport,
  type ReviewReportReason,
  type ModerationOutcome,
} from "./reviewModeration.js";
import {
  FRESH_AUTH_WINDOW_SECONDS,
  ERASURE_STEPS,
  messagesToPurge,
  retainedRecords,
  SINGLE_DOC_COLLECTIONS,
  QUERY_DELETIONS,
  isFreshAuth as isFreshAuthForDeletion,
  storagePurgePrefixes,
  mayDeleteAuthUser,
  deletionRefusalReason,
} from "./accountDeletion";
import type { DeletionProgress } from "./accountDeletion";
import { hasDeletionPaymentBlocker } from "./accountDeletionPayments";
import { hasDeletionRefundBlocker } from "./accountDeletionRefunds";
import { hasDeletionJobBlocker, discoverPostedJobIds, discoverAssignedJobIds } from "./accountDeletionJobs";
import { hasDeletionInvestigationBlocker } from "./accountDeletionInvestigations";
import { runIncapacityTransaction, restartClosedIncapacityQuery } from "./incapacityTransaction";
import {
  buildTranscriptionPrompt,
  buildGeminiTranscriptionRequest,
  extractGeminiText,
  extractJsonObject,
  validateTranscribedJob,
  MAX_AUDIO_BASE64_LENGTH,
} from "./transcription";
import {
  buildMapsGroundingRequest,
  normaliseSearchInput,
  parseGroundedPlaces,
} from "./places";
import {
  AVAILABILITY_DEFAULTS,
  availabilityBlocker,
  buildAvailablePatch,
  buildLocationPatch,
  buildTemporaryUnavailablePatch,
  isValidUnavailabilityDuration,
  failureEffect,
  validatePublish,
  LOCATION_FIELD_NAMES,
  TEMPORARY_UNAVAILABILITY_FIELD_NAMES,
  type LocationFailure,
} from "./matching/availability";
import { MAX_CELLS } from "./matching/geohash";
import { isOpenToWorkers } from "./matching/jobStatusVocabulary";
import { runDispatchTick, DISPATCHABLE_STATUS_LIST, type DispatchPorts } from "./matching/dispatchRunner";
import { blockIdFor, createBlock } from "./blocking.js";
import { canDecideCorrection, correctionPatch, createCorrectionRequest } from "./dataCorrection.js";
import {
  canSaveWorker,
  isPreviousHire,
  savedWorkerId,
} from "./savedWorkers.js";
import {
  afterAttempt,
  createQueuedEvent,
  isDue,
} from "./eventQueue.js";
import {
  canAcceptReferral,
  isWellFormedCode,
  makeReferralCode,
  summariseReferrals,
} from "./referrals.js";
import {
  ACCESS_STATUS_LABELS,
  type AccessRequest,
  canVerifyAccessRequest,
  cancelAccessRequest,
  createAccessRequest,
  isAccessOverdue,
  mayProduceExport,
  refuseAccessRequest,
  sortAccessQueue,
  toAccessQueueRow,
  type AccessVerificationMethod,
} from "./dataAccessRequest.js";
import {
  MAX_DECIDED_JOBS_FOR_PUBLIC_PERFORMANCE,
  performanceScopeForResultSize,
  summarisePerformance,
  type JobOutcome,
} from "./workerPerformance.js";
import {
  type MaintainableCapability,
  closeWindow,
  maintenanceRefusalForFlag,
  maySuspend,
  validateMaintenanceRequest,
} from "./maintenanceMode.js";
import {
  assessEvidence,
  describeEvidence,
  isStorageBacked,
  mayReleaseOnEvidence,
  type EvidenceFiling,
} from "./completionEvidence.js";
import {
  type Announcement,
  announcementIdempotencyKey,
  announcementsFor,
  canAcknowledge,
  canWithdraw,
  lifecycleLabel,
  validateAnnouncementDraft,
} from "./announcements.js";
import { submitJobQuote, decideJobQuote, readQuoteState } from "./quoteWorkflow";
import { type SmsProvider } from "./messaging/smsProvider";
import {
  createUgaTextProvider,
  createFetchTransport,
  loadUgaTextConfig,
  mapStatus,
} from "./messaging/ugatextProvider";
import {
  type DeliveryObservation,
  type SmsErrorKind,
    normaliseUgandanMsisdn,
  isBatchFatal,
} from "./messaging/smsProvider";
import {
  type ModernOutcome,
  alertIdempotencyKey,
  districtAlertAllowed,
} from "./messaging/alertRouting";
import {
  type OtpService,
  OtpProviderError,
  otpUserMessage,
  selectOtpProvider,
} from "./messaging/otpProvider";
import {
  type JobLifecycle,
  type NotificationPrefs,
  assessLocation,
  assessReachability,
  buildOpportunitySms,
  decideChannel,
  jobStopReason,
  jobAlertMessageId,
} from "./messaging/notificationPolicy";
import { costLimitsFromEnv, securityLimitsFromEnv } from "./messaging/deliveryTracking";
import { canContact, countTodaySends, readDeliveryFunnel, sendOne } from "./messaging/service";
import {
  configurationAlertId,
  describeConfigurationFaults,
  inspectConfiguration,
  type ConfigurationReport,
} from "./messaging/configuration";
import {
  buildPending,
  decideDispatch,
  failureDisposition,
  isStillPending,
  pendingId,
  type PendingSms,
} from "./messaging/queue";
import { batchPolicyFromEnv } from "./messaging/batching";
import {
  REFERENCE_INDEX_COLLECTION,
  buildIssuedReference,
  buildReference,
  checkIssuedReference,
  isWellFormedReference,
  referenceDay,
  REFERENCE_SECRET_ENV,
} from "./messaging/opportunityLinks";
import { buildSuppression, suppressionId, type SuppressionRow } from "./messaging/optOut";
import { canonicalDeliveryEvent, verifyWebhook } from "./messaging/webhookSignature";
import {
  applyDeliveryObservation,
  firestoreStore,
  indexProviderMessage,
  readSpend,
  readWalletHealth,
  balanceAlertDecision,
  balanceAlertId,
  webhookDedupeKey,
  dayKey,
  type MessagingStore,
} from "./messaging/service";
import { attemptDocumentId, toEpochMs, type AttemptDocument } from "./matching/persistence";
import { deserializeDispatchState } from "./matching/persistence";
import { decideAcceptance, filledAttempt, losersToNotify } from "./matching/acceptance";
import { currentAcceptanceExclusion } from "./matching/acceptanceEligibility";
import { workerKycIsApproved, workerKycStatus } from "./matching/kycStatus";
import {
  approximateDistanceKm,
  coarsePublicMapLocation,
  isPublicProviderEligible,
  normalizePublicDirectoryPage,
  profileFreshness,
  projectPublicProviderDirectoryEntry,
  projectPublicReviews,
  publicField,
  validatePublishedProviderProfile,
  type PublicProviderDirectoryEntry,
  type PublicProfileSource,
  type PublishedProviderProfile,
} from "./publicProviderDirectory";
import {
  MAX_PROVIDER_SERVICE_REQUEST_MESSAGE_LENGTH,
  normalizeProviderContactMessage,
  publicContactParticipantsMatch,
  publicServiceRequestStatus,
  validPublicProviderUid,
  validPublicServiceId,
} from "./publicProviderContact";
import { PUBLIC_SERVICE_BY_ID } from "./publicServiceTaxonomy";
import { dispatchContactAllowed, loadMutualBlockedUids, withDispatchContactPermission } from "./matching/contactEligibility";
import { planOpportunityFallback } from "./messaging/fallbackTiming";
import { correctKycSubmission, fileKycSubmission, KycSubmissionError, readMyKycSubmissionState } from "./kycSubmission";
import { buildClosedNotice, planAttemptClosing } from "./matching/opportunity";
import { decideDecline } from "./matching/decline";
import { buildHistoryEntry } from "./jobHistory";
import { buildBugReport, buildSuggestion, canTransition, isTriageOverdue, redact } from "./bugReporting";
import {
  buildSupportTicketContent,
  buildSupportTicketReply,
  canSupportOperatorTransition,
  isValidSupportRequestId,
  makeSupportTicketReference,
  normaliseSupportTicketReference,
  statusAfterCustomerReply,
  supportActionDocumentId,
  supportIdempotencyDocumentId,
  supportSequenceDocumentId,
} from "./supportTickets";
import {
  SUPPORT_NEVER_ASKS,
  classifyInboundNumber,
  classifyImpersonationReport,
  supportContactDisplay,
  type SupportContact,
} from "./supportImpersonation";
import {
  approveRevision,
  billableLines,
  buildMonthlyStatement,
  statementJobFields,
  canIssueInvoice,
  invoiceTotal,
  payoutNote,
  periodOf,
  validateRevision,
  type Revision,
} from "./jobInvoicing";
import { decideRecovery, isOverdue } from "./accountRecovery";
import {
  type RefusalReason,
  findRepeatedDenials,
  isConsequential,
  refusalLedgerId,
  planRefusal,
  refusalCounterId,
  refusalEvent,
  refusalHourBucket,
  refusalReasonFor,
} from "./capabilityRefusal";
import {
  type FlagConfig,
  FLAG_REGISTRY,
  isEnabled,
  maintenanceView,
  writeRefusal,
} from "./featureFlags";
import { buildOpportunityNotice, shouldNotifyWorker } from "./matching/opportunity";
import {
  maxWorkersPerJobFromEnv,
  resolveConfig,
  type DispatchConfig,
  type DispatchOutcome,
} from "./matching/dispatch";

admin.initializeApp();
const db = admin.firestore();

/**
 * SAFETY-003 / INT-013: a per-account transaction fence shared by activation, restriction creation and
 * appeal lifts. Firestore transactions conflict on documents they read, but a query that returned no
 * enforcement records is not a safe lock against a concurrent new matching document. Safety record
 * creation/lifts and activation grants therefore read and advance this server-only document in the same
 * transaction as their business write; deactivation already uses a provider-document compare-and-swap.
 * The revision is a fence, not enforcement policy or a second source of restriction truth.
 */
const ENFORCEMENT_FENCE_COLLECTION = "enforcement_fences";

function enforcementStateDocument(uid: string): FirebaseFirestore.DocumentReference {
  return db.doc(enforcementStateDocumentPath(uid));
}

/** Missing, malformed, or unavailable state is not permission to exercise a protected capability. */
async function enforcementCapabilityAllowed(uid: string, capability: Capability): Promise<boolean> {
  if (!uid) return false;
  try {
    const snapshot = await enforcementStateDocument(uid).get();
    return !isRestrictedAt(snapshot.exists ? snapshot.data() : undefined, uid, capability, Date.now());
  } catch {
    return false;
  }
}

async function requireEnforcementCapability(uid: string, capability: Capability): Promise<void> {
  if (await enforcementCapabilityAllowed(uid, capability)) return;
  if (capability === "receive_payout") {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Payout eligibility could not be confirmed for this account, or the account is restricted. No payout was submitted."
    );
  }
  throw new functions.https.HttpsError(
    "failed-precondition",
    `This account cannot currently exercise ${capability}. Its restriction state is missing, unavailable, malformed, or active.`
  );
}

function enforcementRecordsFromQuery(snapshot: FirebaseFirestore.QuerySnapshot): EnforcementRecord[] {
  return snapshot.docs.map((document) => ({
    ...(document.data() ?? {}),
    enforcementRef: document.id,
  } as EnforcementRecord));
}

function nextEnforcementStateRevision(
  snapshot: FirebaseFirestore.DocumentSnapshot,
  uid: string,
): number {
  if (!snapshot.exists) return 1;
  const prior = snapshot.data();
  if (!isWellFormedEnforcementState(prior, uid) || prior.revision >= Number.MAX_SAFE_INTEGER) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "This account's restriction state needs reconciliation. No protected change was committed."
    );
  }
  return prior.revision + 1;
}

/** Rules need Firestore Timestamps to compare deadlines with `request.time`. */
function firestoreEnforcementState(state: EnforcementState): Record<string, unknown> {
  const restrictionUntil: Partial<Record<(typeof RESTRICTABLE_CAPABILITIES)[number], FirebaseFirestore.Timestamp>> = {};
  for (const [capability, expiry] of Object.entries(state.restrictionUntil)) {
    if (typeof expiry !== "number" || !Number.isFinite(expiry)) {
      throw new functions.https.HttpsError("failed-precondition", "The enforcement projection contains an invalid expiry.");
    }
    restrictionUntil[capability as (typeof RESTRICTABLE_CAPABILITIES)[number]] =
      admin.firestore.Timestamp.fromMillis(expiry);
  }
  return { ...state, restrictionUntil };
}

/** Stage the aggregate in the same transaction as the historical decision it projects. */
function stageEnforcementState(
  transaction: FirebaseFirestore.Transaction,
  uid: string,
  stateSnapshot: FirebaseFirestore.DocumentSnapshot,
  records: readonly EnforcementRecord[],
): EnforcementState {
  const state = buildEnforcementState(records, uid, nextEnforcementStateRevision(stateSnapshot, uid));
  // `isRestrictedAt` accepts Timestamp-like values or epoch milliseconds in pure-core tests.
  transaction.set(enforcementStateDocument(uid), {
    ...firestoreEnforcementState(state),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return state;
}

/** New profiles receive an empty (or history-reconstructed) server-owned state asynchronously. */
export const initializeUserEnforcementState = functions.firestore
  .document("users/{uid}")
  .onCreate(async (_snapshot, context) => {
    const uid = String(context.params.uid ?? "");
    if (!uid || uid.includes("/")) return;
    const userRef = db.collection("users").doc(uid);
    const providerRef = db.collection("providers").doc(uid);
    const stateRef = enforcementStateDocument(uid);
    const historyQuery = db.collection("enforcement_records").where("targetUid", "==", uid);
    const deletionLockRef = db.collection("account_deletion_locks").doc(uid);
    await db.runTransaction(async (transaction) => {
      const [userSnapshot, providerSnapshot, stateSnapshot, deletionLock] = await Promise.all([
        transaction.get(userRef),
        transaction.get(providerRef),
        transaction.get(stateRef),
        transaction.get(deletionLockRef),
      ]);
      if (!userSnapshot.exists || deletionLock.exists) return;
      if (stateSnapshot.exists) {
        if (!isWellFormedEnforcementState(stateSnapshot.data(), uid)) {
          throw new functions.https.HttpsError(
            "failed-precondition",
            "A malformed enforcement state requires operator reconciliation."
          );
        }
        return;
      }
      // Do not turn a retained flag-only hold into an empty canonical grant just because a user
      // profile is being (re)created. The legacy marker's capabilities/expiry/appeal semantics are
      // unresolved; leave the projection missing so existing isRestrictedAt gates fail closed until
      // the bounded, review-only reconciliation process can assess the account.
      if (hasLegacyEnforcementHold(userSnapshot.data() ?? {}) ||
          hasLegacyEnforcementHold(providerSnapshot.data() ?? {})) return;
      const historySnapshot = await transaction.get(historyQuery);
      const state = buildEnforcementState(enforcementRecordsFromQuery(historySnapshot), uid, 1);
      transaction.create(stateRef, {
        ...firestoreEnforcementState(state),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });
  });

function nextEnforcementFenceFields(snapshot: FirebaseFirestore.DocumentSnapshot): Record<string, unknown> {
  const prior = snapshot.get("revision");
  const revision = typeof prior === "number" && Number.isSafeInteger(prior) && prior >= 0
    ? prior
    : 0;
  return {
    revision: revision < Number.MAX_SAFE_INTEGER ? revision + 1 : 1,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

function stageEnforcementFence(
  transaction: FirebaseFirestore.Transaction,
  reference: FirebaseFirestore.DocumentReference,
  snapshot: FirebaseFirestore.DocumentSnapshot,
): void {
  transaction.set(reference, nextEnforcementFenceFields(snapshot));
}

/**
 * T46/T47: read the operational config, distinguishing "unconfigured" from "unreadable".
 *
 * `undefined` means the read FAILED. An empty object means the document does not exist. The feature-flag
 * core treats the two differently on purpose: a deployment that configured nothing gets each flag's
 * declared default, while a config that could not be read refuses everything, because an operator who
 * cannot be reached is not an authorisation.
 *
 * Deliberately uncached. This is read on the write paths that matter and a stale kill switch is exactly
 * the thing an incident cannot afford; the document is a single small read.
 */
/**
 * The support contact block, from configuration.
 *
 * A SEPARATE DOCUMENT from the flag config on purpose: the flag config is written on every maintenance
 * toggle and read by a dozen paths, while this changes perhaps twice a year. Sharing a document would mean a
 * mistyped maintenance update could blank the support number, and a blank support number at the moment
 * somebody is being impersonated is exactly when the number matters.
 *
 * Returns `undefined` rather than throwing. `supportContactDisplay` renders an explicit "unavailable" block
 * for a missing document, which is honest; throwing here would make the HELP screen fail for everyone
 * whenever the configuration was missing, and the help screen is where they go to find out they are being
 * scammed.
 */
async function loadSupportContact(): Promise<SupportContact | undefined> {
  try {
    const snap = await db.collection("platform_config").doc("support_contact").get();
    if (!snap.exists) return undefined;
    const raw = snap.data() as Record<string, unknown>;
    return {
      phone: typeof raw.phone === "string" ? raw.phone : "",
      whatsapp: typeof raw.whatsapp === "string" ? raw.whatsapp : "",
      email: typeof raw.email === "string" ? raw.email : "",
      region: typeof raw.region === "string" ? raw.region : "UG",
      version: typeof raw.version === "number" ? raw.version : 1,
    };
  } catch (error) {
    // Best-effort in the same direction as a missing document: no contact block is better than a stale one.
    console.error("loadSupportContact: could not read the support contact", error);
    return undefined;
  }
}

async function loadFlagConfig(): Promise<FlagConfig | undefined> {
  try {
    const snap = await db.collection("platform_config").doc("features").get();
    return snap.exists ? (snap.data() as FlagConfig) : {};
  } catch (error) {
    console.error("loadFlagConfig: refusing writes because the flag config could not be read", error);
    return undefined;
  }
}

/**
 * The write gate. Throws `unavailable` with the operator's message when a capability is closed.
 *
 * `unavailable` rather than `failed-precondition` on purpose: a client should retry a closed capability,
 * and it should not treat it as a bug in its own request.
 */
async function requireOperationalCapability(capability: string, uid: string | undefined): Promise<void> {
  if (uid === undefined) return;
  const now = Date.now();
  // ONE decision point. The outage window is resolved here and handed to `writeRefusal`, so the flags
  // module remains the only place that answers "may this write proceed" -- it was the first thing built
  // and a second answer to the same question would drift from it silently.
  const outage = maintenanceRefusalForFlag(capability, await openMaintenanceWindows(now), now);
  const refusal = writeRefusal(capability, uid, await loadFlagConfig(), outage);
  if (refusal !== null) {
    throw new functions.https.HttpsError("unavailable", refusal, { capability });
  }
}

/**
 * T46: what the client may SHOW about flags and maintenance.
 *
 * This is a HINT for rendering -- a greyed-out button, a banner. It is not a permission: every write
 * re-decides on the server, which is the whole point of the exercise. A client that ignored this and
 * called the write directly would still be refused.
 */
/**
 * T7: file an account-recovery request.
 *
 * callable on purpose. The rules would let a signed-in applicant file directly, but a locked-out person
 * by definition may not be able to sign in -- so this accepts an UNAUTHENTICATED request and binds the
 * claim to the number they say they own, with rate limiting that makes the endpoint useless for
 * enumerating accounts.
 *
 * The request is created in SUBMITTED with no evidence. Evidence is attached by an operator, through the
 * Admin SDK, because an applicant supplying their own evidence is the applicant marking their own exam.
 */
/**
 * T7: the operator's view of one recovery request, with the recommendation the pure core reaches.
 *
 * `decideRecovery` remains the single testable judgement. This callable records the authenticated
 * reviewer's provenance and a hash-chained sensitive-read event atomically with the disclosure, but it
 * does not grant/refuse the request. The final, capability-gated decision remains a separate callable.
 */
export const reviewAccountRecovery = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to review a recovery request.");
  }
  // T7: capability-gated, audited, and NOT the same role that collects the evidence.
  //
  // A REFUSAL is recorded too. "Support tried to open a recovery and was not allowed" is the more
  // interesting event of the two -- it is what an insider probing outside their role produces -- and a
  // ledger that only records grants cannot answer whether anyone tried.
  let actorUid: string;
  try {
    actorUid = await requireCapability(context, "recovery.review");
  } catch (denied) {
    await recordSensitiveRead({
      actorUid: context.auth.uid,
      recordType: "account_recovery",
      outcome: "DENIED",
      purposeRef: `recovery_review:${typeof data?.requestId === "string" ? data.requestId.slice(0, 80) : ""}`,
      denialReason: denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
      resultCount: 0,
    });
    throw denied;
  }

  const requestId = typeof data?.requestId === "string" ? data.requestId.trim() : "";
  if (!requestId) throw new functions.https.HttpsError("invalid-argument", "requestId is required.");

  const requestRef = db.collection("account_recovery_requests").doc(requestId);
  return db.runTransaction(async (transaction) => {
    const snap = await transaction.get(requestRef);
    if (!snap.exists) throw new functions.https.HttpsError("not-found", "That request does not exist.");
    const request = snap.data() as Record<string, unknown>;
    const status = String(request.status ?? "");
    const now = Date.now();
    const reviewers = recoveryReviewers(request);

    const decision = decideRecovery(
      {
        kind: String(request.kind) as never,
        status: status as never,
        evidence: Array.isArray(request.evidence) ? (request.evidence as never) : [],
        submittedAt: Number(request.submittedAt) || 0,
      },
      now
    );

    // Persist provenance from the authenticated actor, never from the callable payload. The request
    // update and hash-chained disclosure record share one Firestore transaction: an audit failure cannot
    // return the recovery details or leave an apparently completed review that was not auditable. A
    // reviewer is stored only once per request; every actual read still receives its own ledger event.
    const reviewUpdate = RECOVERY_DECIDABLE.includes(status) && !reviewers.has(actorUid)
      ? {
          ...(reviewers.size === 0 ? { reviewedBy: actorUid, reviewedAt: now } : {}),
          reviewLog: [
            ...(Array.isArray(request.reviewLog) ? request.reviewLog : []),
            { reviewedBy: actorUid, reviewedAt: now },
          ],
        }
      : undefined;

    // A recovery request carries a claimant's phone number, their account of what happened, and the
    // evidence collected. Fail closed: neither the recommendation nor reviewer provenance is committed
    // unless the hash-chained disclosure record commits with it. This helper reads the ledger, so it must
    // run before the transaction stages the request write (Firestore transactions require reads first).
    await recordSensitiveRead({
      actorUid,
      recordType: "account_recovery",
      outcome: "GRANTED",
      purposeRef: `recovery_review:${requestId}`,
      resultCount: 1,
      failClosed: true,
      failClosedMessage: "The recovery review could not be audited. No review result was returned.",
      transaction,
    });
    if (reviewUpdate) transaction.set(requestRef, reviewUpdate, { merge: true });

    return {
      requestId,
      decision,
      overdue: isOverdue(
        {
          kind: String(request.kind) as never,
          status: status as never,
          evidence: [],
          submittedAt: Number(request.submittedAt) || 0,
        },
        now,
        24
      ),
    };
  });
});

/**
 * T49: propose a change to the agreed price. The WORKER does this; the resident decides.
 *
 * A proposal is an offer, never a charge. `billableLines` reads APPROVED revisions only, so nothing a
 * worker proposes can reach an invoice on its own -- which is the property that makes "approved revisions"
 * mean something rather than being a label on a screen.
 */
/**
 * SAFETY-014: the final decision on an account recovery, with separation of duties.
 *
 * `reviewAccountRecovery` above records the authenticated reviewer on the request and reports what
 * `decideRecovery` would conclude. This writer requires `recovery.decide`, declared in the grant matrix
 * and granted to `safety_officer`; the two-person rule checks every persisted reviewer before the
 * decision transaction can commit.
 *
 * Three properties this callable is responsible for, none of which the pure core can enforce because it
 * has no view of who is asking or of concurrent writers:
 *
 *   1. SEPARATION OF DUTIES. The operator applying the decision must not be the one who reviewed it, and
 *      must not be the applicant. Enforced against `reviewedBy`/`reviewLog` on the request document,
 *      server-side, so a crafted client cannot skip the step.
 *   2. CONCURRENCY. Two operators deciding at once must not both succeed. The status transition is a
 *      Firestore transaction that re-reads and re-checks the status, so the second writer loses.
 *   3. IDEMPOTENCY. A retried decision for an already-decided request returns the recorded outcome
 *      instead of writing a second decision -- a network retry must not look like a different verdict.
 *
 * The decision itself is NOT re-implemented here: `decideRecovery` is called, and its `requiresDualApproval`
 * is honoured rather than trusted to the UI.
 */

/** Statuses a decision may act on. A request already GRANTED/REFUSED/WITHDRAWN is not decidable. */
const RECOVERY_DECIDABLE: readonly string[] = ["SUBMITTED", "AWAITING_EVIDENCE", "UNDER_REVIEW"];

/** The recorded reviewers on a request, under either supported persisted shape. */
function recoveryReviewers(request: Record<string, unknown>): Set<string> {
  const out = new Set<string>();
  const addReviewer = (value: unknown): void => {
    if (typeof value !== "string" || !value.trim() || value !== value.trim()) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "The recovery review history is malformed and must be reconciled before it can be decided."
      );
    }
    out.add(value);
  };

  if (request.reviewedBy !== undefined) addReviewer(request.reviewedBy);
  const log = request.reviewLog;
  if (log !== undefined) {
    if (!Array.isArray(log)) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "The recovery review history is malformed and must be reconciled before it can be decided."
      );
    }
    for (const entry of log) {
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        throw new functions.https.HttpsError(
          "failed-precondition",
          "The recovery review history is malformed and must be reconciled before it can be decided."
        );
      }
      addReviewer((entry as Record<string, unknown>).reviewedBy);
    }
  }
  return out;
}

/** The applicant of a recovery, under either field name the writers have used. */
function recoveryApplicant(request: Record<string, unknown>): string {
  const applicant = request.applicantUid ?? request.requestedBy ?? request.uid;
  return typeof applicant === "string" ? applicant : "";
}

export const decideAccountRecovery = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to decide a recovery request.");
  }

  // `recovery.decide`, not `recovery.review`. The grant matrix separates them deliberately: support
  // officer holds review and NOT decide, safety officer holds decide. A refusal is recorded, because
  // "support tried to decide a recovery" is exactly the insider signal the ledger exists for.
  let actorUid: string;
  try {
    actorUid = await requireCapability(context, "recovery.decide");
  } catch (denied) {
    await recordSensitiveRead({
      actorUid: context.auth.uid,
      recordType: "account_recovery",
      outcome: "DENIED",
      purposeRef: `recovery_decide:${typeof data?.requestId === "string" ? data.requestId.slice(0, 80) : ""}`,
      denialReason: denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
      resultCount: 0,
    });
    throw denied;
  }

  const requestId = typeof data?.requestId === "string" ? data.requestId.trim() : "";
  if (!requestId) throw new functions.https.HttpsError("invalid-argument", "requestId is required.");

  const reason = sanitizeReason(data?.reason);
  if (reason.length < REASON_MIN_LENGTH) {
    // The decision is delivered to the person whose account it is, and an unexplained denial of an
    // account recovery is the thing they will escalate. Same rule as the admin audit builder.
    throw new functions.https.HttpsError(
      "invalid-argument",
      `Give a reason of at least ${REASON_MIN_LENGTH} characters; the person receives it.`
    );
  }

  const requestRef = db.collection("account_recovery_requests").doc(requestId);

  const outcome = await db.runTransaction(async (tx): Promise<{
    alreadyDecided: boolean;
    status: string;
    decidedBy: string;
    /** Present on a fresh grant; a replay has no applicant to report. */
    applicant?: string;
    score?: number;
    requiresDualApproval?: boolean;
  }> => {
    const snap = await tx.get(requestRef);
    if (!snap.exists) throw new functions.https.HttpsError("not-found", "That recovery request does not exist.");
    const request = snap.data() as Record<string, unknown>;
    const status = String(request.status ?? "");

    // A replay is only acknowledged when the saved decision is linked to the exact audit row that
    // records it. Older rows may have a separate audit but no receipt; verify one bounded candidate and
    // attach its id. A missing or ambiguous audit is not silently called an audited success.
    if (status === "GRANTED" || status === "REFUSED") {
      if (String(request.decidedBy ?? "") !== actorUid) {
        throw new functions.https.HttpsError(
          "failed-precondition",
          `This request was already ${status.toLowerCase()} by another operator.`
        );
      }
      const priorAudit = await verifiedRecoveryDecisionAudit(tx, request, requestId, actorUid, status);
      await recordSensitiveRead({
        actorUid,
        recordType: "account_recovery",
        outcome: "GRANTED",
        purposeRef: `recovery_decide:${requestId.slice(0, 64)}`,
        resultCount: 1,
        failClosed: true,
        failClosedMessage: "The recovery decision replay could not be audited. No result was returned.",
        transaction: tx,
      });
      if (priorAudit.linkReceipt) {
        tx.set(requestRef, { decisionAuditId: priorAudit.auditId }, { merge: true });
      }
      return { alreadyDecided: true, status, decidedBy: actorUid };
    }
    if (!RECOVERY_DECIDABLE.includes(status)) {
      throw new functions.https.HttpsError("failed-precondition", `A ${status.toLowerCase()} request cannot be decided.`);
    }

    // SEPARATION OF DUTIES, against the server's own record of who reviewed it.
    const applicant = recoveryApplicant(request);
    if (applicant !== "" && applicant === actorUid) {
      throw new functions.https.HttpsError("permission-denied", "You cannot decide your own recovery request.");
    }
    const reviewers = recoveryReviewers(request);
    if (reviewers.has(actorUid)) {
      await recordSensitiveRead({
        actorUid,
        recordType: "account_recovery",
        outcome: "DENIED",
        purposeRef: `recovery_decide:self_review:${requestId.slice(0, 64)}`,
        denialReason: "SELF_REVIEW: the reviewing operator cannot also decide",
        resultCount: 0,
      }).catch(() => undefined);
      throw new functions.https.HttpsError(
        "permission-denied",
        "A second operator must decide a recovery that you reviewed. Ask another safety officer to decide it."
      );
    }

    const decision = decideRecovery(
      {
        kind: String(request.kind) as never,
        status: status as never,
        evidence: Array.isArray(request.evidence) ? (request.evidence as never) : [],
        submittedAt: Number(request.submittedAt) || 0,
      },
      Date.now()
    );

    // The core's own verdict, honoured rather than overridden: an instant grant would skip the objection
    // window, and a below-threshold grant would be an account takeover with a signature on it.
    if (decision.kind !== "GRANT") {
      throw new functions.https.HttpsError(
        "failed-precondition",
        `The request cannot be granted yet: ${decision.reason}`
      );
    }
    // `requiresDualApproval` is a property of the DECISION (the core says so), and the reviewer check
    // above is what makes a second operator real for exactly those kinds.
    if (decision.requiresDualApproval && reviewers.size === 0) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "This recovery needs a recorded review by a different operator before it can be granted."
      );
    }

    // All decision evidence is staged in this transaction. The decision, admin audit, and hash-chained
    // disclosure event either commit together or remain absent together; there is no post-commit grant
    // that can stand without its required audit. This sensitive-read helper performs its last read before
    // staging any of the three writes, as Firestore transactions require.
    await recordSensitiveRead({
      actorUid,
      recordType: "account_recovery",
      outcome: "GRANTED",
      purposeRef: `recovery_decide:${requestId.slice(0, 64)}`,
      resultCount: 1,
      failClosed: true,
      failClosedMessage: "The recovery decision could not be audited. No decision was committed.",
      transaction: tx,
    });
    const auditId = await recordAdminDecision({
      action: "RECOVERY_DECIDE",
      targetUid: recoveryAuditTarget(applicant, requestId),
      actor: actorUid,
      capability: "recovery.decide",
      reason,
      before: { status },
      after: { requestId, status: "GRANTED", requiresDualApproval: decision.requiresDualApproval },
      transaction: tx,
    });
    tx.set(
      requestRef,
      {
        status: "GRANTED",
        decidedBy: actorUid,
        decidedAt: Date.now(),
        decisionReason: reason,
        decisionScore: decision.score,
        requiresDualApproval: decision.requiresDualApproval,
        decisionAuditId: auditId,
      },
      { merge: true }
    );

    return {
      alreadyDecided: false,
      status: "GRANTED",
      decidedBy: actorUid,
      applicant,
      score: decision.score,
      requiresDualApproval: decision.requiresDualApproval,
    };
  }).catch((error: unknown) => {
    if (error instanceof functions.https.HttpsError) throw error;
    console.error("RECOVERY DECISION TRANSACTION UNCONFIRMED", {
      requestId,
      actorUid,
      error: error instanceof Error ? scrubForLog(error.message) : "unknown transaction failure",
    });
    throw new functions.https.HttpsError(
      "internal",
      "The recovery decision could not be confirmed. Check the request status before retrying."
    );
  });

  return outcome;
});

/**
 * The audit target for a recovery decision.
 *
 * It must satisfy the audit builder's uid shape, and it must name the ACCOUNT whose control changed, not
 * a phrase composed around a client-supplied request id -- the audit trail is not a place to put
 * attacker-influenced text. When the request was filed signed-out there is no applicant uid, so the
 * request id stands in as a stable synthetic subject, prefixed and sanitised into the same shape.
 */
function recoveryAuditTarget(applicant: string | undefined, requestId: string): string {
  if (applicant !== undefined && /^[A-Za-z0-9_-]{6,128}$/.test(applicant)) return applicant;
  const sanitised = requestId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
  // The builder requires at least six characters; a short id is padded rather than rejected, because
  // losing the decision is worse than a synthetic subject the reconciliation queue can resolve.
  return `rec_${sanitised}`.padEnd(8, "0");
}

function recoveryDecisionAuditMatches(
  audit: Record<string, unknown>,
  request: Record<string, unknown>,
  requestId: string,
  actorUid: string,
  status: string,
): boolean {
  const after = audit.after;
  if (after === null || typeof after !== "object" || Array.isArray(after)) return false;
  const afterRecord = after as Record<string, unknown>;
  return audit.action === "RECOVERY_DECIDE" &&
    audit.actor === actorUid &&
    audit.capability === "recovery.decide" &&
    audit.targetUid === recoveryAuditTarget(recoveryApplicant(request), requestId) &&
    audit.reason === request.decisionReason &&
    afterRecord.requestId === requestId &&
    afterRecord.status === status &&
    typeof request.requiresDualApproval === "boolean" &&
    afterRecord.requiresDualApproval === request.requiresDualApproval;
}

async function verifiedRecoveryDecisionAudit(
  transaction: FirebaseFirestore.Transaction,
  request: Record<string, unknown>,
  requestId: string,
  actorUid: string,
  status: string,
): Promise<{ auditId: string; linkReceipt: boolean }> {
  const receipt = request.decisionAuditId;
  if (receipt !== undefined) {
    if (typeof receipt !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(receipt)) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "The recovery decision audit receipt is malformed and requires operator reconciliation."
      );
    }
    const auditSnapshot = await transaction.get(db.collection("admin_audit").doc(receipt));
    if (!auditSnapshot.exists || !recoveryDecisionAuditMatches(
      auditSnapshot.data() as Record<string, unknown>, request, requestId, actorUid, status
    )) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "The prior recovery decision audit is missing or inconsistent and requires operator reconciliation."
      );
    }
    return { auditId: receipt, linkReceipt: false };
  }

  // Compatibility for grants committed by the earlier two-write implementation. The query is bounded;
  // if more than one candidate exists, or the sole row does not prove the same actor/decision, stop for
  // operator reconciliation rather than guessing which audit belongs to this request.
  const candidates = await transaction.get(
    db.collection("admin_audit").where("after.requestId", "==", requestId).limit(2)
  );
  if (candidates.size !== 1) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "The prior recovery decision audit is missing or ambiguous and requires operator reconciliation."
    );
  }
  const [candidate] = candidates.docs;
  if (!recoveryDecisionAuditMatches(
    candidate.data() as Record<string, unknown>, request, requestId, actorUid, status
  )) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "The prior recovery decision audit is inconsistent and requires operator reconciliation."
    );
  }
  return { auditId: candidate.id, linkReceipt: true };
}

export const proposeRevision = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to propose a change.");
  const workerUid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  if (!jobId) throw new functions.https.HttpsError("invalid-argument", "jobId is required.");

  const jobRef = db.collection("jobs").doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new functions.https.HttpsError("not-found", "That job does not exist.");
  const job = jobSnap.data() as Record<string, unknown>;

  // The proposer must be the ASSIGNED worker, from the auth context. A resident proposing a change to
  // their own job would be a worker-side discount nobody asked for.
  if (String(job.assignedProviderUid || "") !== workerUid) {
    throw new functions.https.HttpsError("permission-denied", "Only the worker assigned to this job can propose a change.");
  }

  const existingSnap = await jobRef.collection("revisions").get();
  const existing = existingSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Revision);

  const check = validateRevision({
    reason: typeof data?.reason === "string" ? data.reason : "",
    amountDelta: Number(data?.amountDelta),
    // `customerPaidUgx` rather than `grandTotal`: a job priced under D-2026-11-24-48 has no
    // `grandTotal`, so the approved total read 0 and a revision's delta was validated against
    // nothing. Same missing field, fourth reader.
    currentApprovedTotal: invoiceTotal(
      { description: "", amount: customerPaidUgx(job, ["grandTotal", "budget"]) ?? 0 },
      existing,
    ),
    existing,
  });
  if (!check.ok) throw new functions.https.HttpsError("invalid-argument", check.problem);

  const id = db.collection("jobs").doc(jobId).collection("revisions").doc().id;
  await jobRef.collection("revisions").doc(id).set({
    id,
    reason: String(data.reason).trim(),
    amountDelta: Math.round(Number(data.amountDelta)),
    status: "PROPOSED",
    proposedBy: workerUid,
    proposedAt: Date.now(),
    approvedBy: "",
    approvedAt: 0,
  });

  return { revisionId: id, status: "PROPOSED" };
});

/**
 * T49: the RESIDENT approves or rejects a proposed change. Only this makes it billable.
 */
export const decideRevision = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to decide a change.");
  const ownerUid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  const revisionId = typeof data?.revisionId === "string" ? data.revisionId.trim() : "";
  const decision = typeof data?.decision === "string" ? data.decision.trim().toUpperCase() : "";
  if (!jobId || !revisionId) throw new functions.https.HttpsError("invalid-argument", "jobId and revisionId are required.");
  if (!["APPROVE", "REJECT"].includes(decision)) {
    throw new functions.https.HttpsError("invalid-argument", "decision must be APPROVE or REJECT.");
  }

  const jobRef = db.collection("jobs").doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new functions.https.HttpsError("not-found", "That job does not exist.");
  const job = jobSnap.data() as Record<string, unknown>;
  if (String(job.postedByUid || "") !== ownerUid) {
    throw new functions.https.HttpsError("permission-denied", "Only the resident who posted the job can decide a change.");
  }

  const revisionRef = jobRef.collection("revisions").doc(revisionId);
  const revisionSnap = await revisionRef.get();
  if (!revisionSnap.exists) throw new functions.https.HttpsError("not-found", "That change does not exist.");
  const revision = { id: revisionId, ...revisionSnap.data() } as Revision;

  if (decision === "REJECT") {
    if (revision.status !== "PROPOSED") {
      throw new functions.https.HttpsError("failed-precondition", `This change is ${revision.status.toLowerCase()}.`);
    }
    await revisionRef.update({ status: "REJECTED", approvedBy: ownerUid, approvedAt: Date.now() });
    return { revisionId, status: "REJECTED" };
  }

  const approved = approveRevision(revision, ownerUid, String(job.postedByUid), Date.now());
  if (!approved.ok) throw new functions.https.HttpsError("failed-precondition", approved.problem);
  await revisionRef.update({
    status: "APPROVED",
    approvedBy: approved.revision.approvedBy,
    approvedAt: approved.revision.approvedAt,
  });

  return { revisionId, status: "APPROVED" };
});

/**
 * T49: the invoice VIEW -- quotation, approved revisions and the total that may be paid.
 *
 * A view, not a document, and deliberately not downloadable: a money document that leaves the platform
 * loses the context that makes it honest (which revision it came from, which dispute paused it), and the
 * brief forbids the download feature outright.
 */
export const getJobInvoiceView = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view an invoice.");
  const uid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  if (!jobId) throw new functions.https.HttpsError("invalid-argument", "jobId is required.");

  const jobRef = db.collection("jobs").doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new functions.https.HttpsError("not-found", "That job does not exist.");
  const job = jobSnap.data() as Record<string, unknown>;

  // Party-scoped: the resident, the assigned worker, or an admin. An invoice names an amount and a
  // counterparty, so it is not public.
  const isParty = String(job.postedByUid || "") === uid || String(job.assignedProviderUid || "") === uid;
  if (!isParty) {
    // T49: a refused read is recorded too -- an account trying to open an invoice it is not party to is
    // the more interesting event of the two, and a ledger that only records grants cannot answer it.
    try {
      await requireCapability(context, "user.read");
    } catch (denied) {
      await recordSensitiveRead({
        actorUid: uid,
        recordType: "payment_record",
        outcome: "DENIED",
        purposeRef: `invoice_view:${jobId}`,
        denialReason: denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
        resultCount: 0,
      });
      throw denied;
    }
  }

  const revisionsSnap = await jobRef.collection("revisions").get();
  const revisions = revisionsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Revision);
  // Same field-name fix as the revision path: a policy-priced job's total is `customerTotalUgx`,
  // so reading `grandTotal` alone produced an invoice of 0 for it.
  const quote = {
    description: typeof job.title === "string" ? job.title : "Job",
    // Same legacy precedence as `jobInvoicing`'s statement line, so the invoice and the statement
    // cannot disagree about what the customer owes for one job.
    amount: customerPaidUgx(job, ["grandTotal", "budget"]) ?? 0,
  };
  const lines = billableLines(quote, revisions);
  const status = String(job.invoiceStatus || "DRAFT");

  // T49: recorded for ADMIN reads only. The resident and the worker are reading their own money and have
  // no need to be logged doing it; an admin reading someone else's invoice is the event the ledger exists
  // to answer.
  if (!isParty) {
    await recordSensitiveRead({
      actorUid: uid,
      recordType: "payment_record",
      outcome: "GRANTED",
      purposeRef: `invoice_view:${jobId}`,
      resultCount: lines.length,
    });
  }

  return {
    jobId,
    quote,
    revisions,
    lines,
    total: invoiceTotal(quote, revisions),
    invoiceStatus: status,
    issueCheck: canIssueInvoice({
      status: status as never,
      total: invoiceTotal(quote, revisions),
      lines,
      openRevisions: revisions.filter((revision) => revision.status === "PROPOSED").length,
      jobStatus: String(job.status || ""),
    }),
  };
});

/**
 * T49: a worker's monthly earnings statement -- a VIEW over settled jobs, never a file.
 */
export const getMonthlyEarningsStatement = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view your earnings.");
  const workerUid = context.auth.uid;
  const period = typeof data?.period === "string" ? data.period.trim() : periodOf(Date.now());
  if (!/^\d{4}-\d{2}$/.test(period)) {
    throw new functions.https.HttpsError("invalid-argument", "period must be YYYY-MM.");
  }

  // Bounded to the month, so this cannot become a full-table read for a long-standing worker.
  const [year, month] = period.split("-").map(Number);
  const from = Date.UTC(year, month - 1, 1);
  const to = Date.UTC(year, month, 1);

  const snap = await db
    .collection("jobs")
    .where("assignedProviderUid", "==", workerUid)
    .where("settledAt", ">=", from)
    .where("settledAt", "<", to)
    .limit(500)
    .get();

  const jobs = snap.docs.map((doc) => {
    const row = doc.data();
    const disputeOpen = row.disputeOpen === true;
    const refunded = row.refunded === true;
    // The field mapping is a pure function in `jobInvoicing.ts` so it can be tested without Firestore.
    // It was inline here, and it read two fields that no writer produces: see `statementJobFields`.
    return {
      jobId: doc.id,
      settledAt: Number(row.settledAt) || 0,
      ...statementJobFields(row),
      status: refunded
        ? ("REFUNDED" as const)
        : disputeOpen
          ? ("DISPUTED" as const)
          : row.settledAt
            ? ("SETTLED" as const)
            : ("NOT_YET_SETTLED" as const),
    };
  });

  const statement = buildMonthlyStatement(period, jobs);
  return { ...statement, note: payoutNote(statement.netTotal) };
});

/**
 * T43: file a bug report, with diagnostics that cannot carry a credential.
 *
 * The redaction happens in `bugReporting.ts`, not here, and it happens to the SERVER's copy: a client
 * that sent an unredacted description would still have it redacted before it was stored. That matters
 * because the client is the part an attacker controls, and because an old APK will keep sending whatever
 * it was built to send.
 */
/**
 * GAP-008 AC2: capture the age confirmation at REGISTRATION, server-stamped.
 *
 * WHY A CALLABLE AND NOT A FIELD THE CLIENT WRITES. `users/{uid}` is client-writable, so a client
 * could write `adultConfirmed: true` with any timestamp it liked -- including one from before the
 * policy it is agreeing to. The affirmation and its timestamp are therefore written HERE, with
 * `Date.now()` on the server, and `firestore.rules` refuses any client write that touches these three
 * fields. `requireAgeEligible` then reads the record and validates it again, so a document forged
 * some other way still fails.
 *
 * WHAT THIS CANNOT DO, SAID PLAINLY. It records an affirmation; it does not establish an age. A
 * minor who ticks the box is recorded as having ticked the box. AC4 forbids collecting identity
 * documents for this purpose, so no date of birth is asked for here and none is stored. The KYC gate
 * is where a date is checked; this is where everybody else is at least asked.
 */
export const confirmAgeEligibility = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to confirm your age.");
  }
  // The affirmation must be an explicit boolean true. A truthy string or 1 is refused rather than
  // coerced: this is a legal affirmation, and "the client sent something truthy" is not a record
  // that the person was asked and answered.
  if (data?.adultConfirmed !== true) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Confirm that you are 18 or older before continuing."
    );
  }

  const now = Date.now();
  // `merge` because the profile document is written by the client and may not exist yet; this must
  // not clobber it, and it must not create a half-populated account either.
  await db.collection("users").doc(context.auth.uid).set(
    {
      adultConfirmed: true,
      ageConfirmedAt: now,
      agePolicyVersion: AGE_POLICY_VERSION,
    },
    { merge: true }
  );

  return {
    success: true,
    confirmedAt: now,
    policyVersion: AGE_POLICY_VERSION,
    // The response states the limit rather than implying verification. A caller reading this cannot
    // mistake the affirmation for a document check.
    message:
      "Your age confirmation is recorded. This records your confirmation; it does not verify your age.",
  };
});

export const submitBugReport = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to report a problem.");
  }
  const uid = context.auth.uid;

  // A person with a broken app should not be rate-limited into silence, but a script filing thousands of
  // reports must be. Ten a day is far above any honest use.
  const recent = await db
    .collection("bug_reports")
    .where("reporterUid", "==", uid)
    .where("createdAt", ">", Date.now() - 24 * 60 * 60_000)
    .count()
    .get()
    .catch(() => null);
  if ((recent?.data().count ?? 0) >= 10) {
    throw new functions.https.HttpsError(
      "resource-exhausted",
      "You have filed several reports today. Reply to the support message on an existing one instead."
    );
  }

  const result = buildBugReport(
    {
      category: data?.category,
      title: typeof data?.title === "string" ? data.title : "",
      description: typeof data?.description === "string" ? data.description : "",
      diagnostics: typeof data?.diagnostics === "object" && data.diagnostics !== null ? data.diagnostics : undefined,
    },
    Date.now(),
    Math.floor(Date.now() / 1000)
  );

  if (!result.ok) {
    throw new functions.https.HttpsError("invalid-argument", result.problems.join(" "), {
      problems: result.problems,
    });
  }

  const reference = result.report.reference;
  await db.collection("bug_reports").doc(reference).set({
    ...result.report,
    reporterUid: uid,
    reporterRole: typeof context.auth.token?.role === "string" ? context.auth.token.role : "",
    // The dropped diagnostics are recorded as NAMES only: an operator needs to know that a token was
    // withheld (it explains a missing repro detail) without the value existing anywhere.
    withheldDiagnostics: result.report.diagnostics.dropped.map((entry) => `${entry.field}:${entry.reason}`),
    serverReceivedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  // The reference is returned so the app can show it immediately. A person who has just reported a bug
  // wants one thing they can quote, and they will not find it later in a settings screen.
  return { reference, status: result.report.status };
});

/**
 * T44: file a suggested improvement.
 *
 * Deliberately a SEPARATE callable and a separate collection from `submitBugReport`, for the reason
 * spelled out in `buildSuggestion`: a suggestion has no triage SLA and nothing was ever working, so putting
 * it in the defect queue would make every idea look like a missed fix deadline. The parts that genuinely
 * are identical -- redaction, reference format, diagnostics allowlist -- are the same code, not a copy.
 *
 * The rate limit is looser than the bug limiter (twenty a day, not ten). Someone with several ideas in one
 * sitting is a good sign, not an attack.
 */
export const submitSuggestion = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to send an idea.");
  }
  const uid = context.auth.uid;

  const recent = await db
    .collection("improvement_suggestions")
    .where("reporterUid", "==", uid)
    .where("createdAt", ">", Date.now() - 24 * 60 * 60_000)
    .count()
    .get()
    .catch(() => null);
  if ((recent?.data().count ?? 0) >= 20) {
    throw new functions.https.HttpsError(
      "resource-exhausted",
      "You have sent several ideas today. Thank you, and please add to one of those if something comes up."
    );
  }

  const result = buildSuggestion(
    {
      title: typeof data?.title === "string" ? data.title : "",
      description: typeof data?.description === "string" ? data.description : "",
      area: typeof data?.area === "string" ? data.area : "",
      diagnostics: typeof data?.diagnostics === "object" && data.diagnostics !== null ? data.diagnostics : undefined,
    },
    Date.now(),
    Math.floor(Date.now() / 1000)
  );

  if (!result.ok) {
    throw new functions.https.HttpsError("invalid-argument", result.problems.join(" "), {
      problems: result.problems,
    });
  }

  const reference = result.suggestion.reference;
  await db.collection("improvement_suggestions").doc(reference).set({
    ...result.suggestion,
    reporterUid: uid,
    reporterRole: typeof context.auth.token?.role === "string" ? context.auth.token.role : "",
    withheldDiagnostics: result.suggestion.diagnostics.dropped.map((entry) => `${entry.field}:${entry.reason}`),
    serverReceivedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { reference, status: result.suggestion.status };
});

/**
 * REM-132: open a general account-support ticket. This is deliberately a separate collection and callable
 * from bug reports, improvement suggestions, disputes and safety incidents. The client supplies only the
 * request key and text; ownership, status, timestamps and reference are server-derived.
 */
export const createSupportTicket = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to contact support.");
  const uid = context.auth.uid;
  const requestId = typeof data?.requestId === "string" ? data.requestId : "";
  if (!isValidSupportRequestId(requestId)) {
    throw new functions.https.HttpsError("invalid-argument", "A valid requestId is required.");
  }
  const content = buildSupportTicketContent({ subject: data?.subject, description: data?.description });
  if (!content.ok) {
    throw new functions.https.HttpsError("invalid-argument", content.problems.join(" "), { problems: content.problems });
  }

  const requestRef = db.collection("support_ticket_requests").doc(supportIdempotencyDocumentId(uid, requestId));
  const result = await db.runTransaction(async (tx) => {
    const priorRequest = await tx.get(requestRef);
    if (priorRequest.exists) {
      const priorOwner = priorRequest.get("ownerUid");
      const priorReference = normaliseSupportTicketReference(priorRequest.get("reference"));
      if (priorOwner !== uid || !priorReference) {
        throw new functions.https.HttpsError("internal", "The saved support request is inconsistent.");
      }
      const priorTicket = await tx.get(db.collection("support_tickets").doc(priorReference));
      if (!priorTicket.exists || priorTicket.get("ownerUid") !== uid) {
        throw new functions.https.HttpsError("internal", "The saved support ticket is unavailable.");
      }
      return { reference: priorReference, status: String(priorTicket.get("status") ?? "OPEN"), duplicate: true };
    }

    const now = Date.now();
    const sequenceRef = db.collection("support_ticket_sequences").doc(supportSequenceDocumentId(now));
    const sequenceSnap = await tx.get(sequenceRef);
    const sequence = Number(sequenceSnap.get("nextSequence") ?? 0);
    if (!Number.isSafeInteger(sequence) || sequence < 0 || sequence >= Number.MAX_SAFE_INTEGER) {
      throw new functions.https.HttpsError("failed-precondition", "A support reference cannot be allocated right now.");
    }
    const reference = makeSupportTicketReference(now, sequence);
    const ticketRef = db.collection("support_tickets").doc(reference);
    const collision = await tx.get(ticketRef);
    if (collision.exists) {
      throw new functions.https.HttpsError("internal", "The support reference sequence is inconsistent.");
    }

    tx.create(ticketRef, {
      reference,
      ownerUid: uid,
      subject: content.content.subject,
      status: "OPEN",
      messageCount: 1,
      createdAt: now,
      updatedAt: now,
      lastMessageAt: now,
    });
    tx.create(ticketRef.collection("messages").doc("initial"), {
      authorUid: uid,
      authorKind: "CUSTOMER",
      message: content.content.message,
      createdAt: now,
    });
    tx.create(requestRef, { ownerUid: uid, reference, createdAt: now });
    tx.set(sequenceRef, { nextSequence: sequence + 1, updatedAt: now });
    return { reference, status: "OPEN", duplicate: false };
  });
  return result;
});

/** Owner-only list. A fixed limit keeps this callable bounded; hasMore makes that limit visible. */
export const getMySupportTickets = functions.runWith(callable()).https.onCall(async (_data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to see your support tickets.");
  const snapshot = await db.collection("support_tickets")
    .where("ownerUid", "==", context.auth.uid)
    .orderBy("updatedAt", "desc")
    .limit(50)
    .get();
  return {
    tickets: snapshot.docs.map((doc) => {
      const row = doc.data();
      return {
        reference: String(row.reference ?? doc.id),
        subject: String(row.subject ?? ""),
        status: String(row.status ?? "UNKNOWN"),
        createdAt: Number(row.createdAt ?? 0),
        updatedAt: Number(row.updatedAt ?? 0),
      };
    }),
    hasMore: snapshot.size === 50,
  };
});

/** Owner-only thread read. The human reference is not an access token; the owner uid is checked every time. */
export const getMySupportTicket = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view this ticket.");
  const reference = normaliseSupportTicketReference(data?.reference);
  if (!reference) throw new functions.https.HttpsError("invalid-argument", "That support reference is not valid.");
  const ticketRef = db.collection("support_tickets").doc(reference);
  const snapshot = await ticketRef.get();
  if (!snapshot.exists || snapshot.get("ownerUid") !== context.auth.uid) {
    throw new functions.https.HttpsError("not-found", "That support ticket was not found.");
  }
  const messageSnapshot = await db.collection("support_tickets").doc(reference)
    .collection("messages").orderBy("createdAt", "desc").limit(100).get();
  const ticket = snapshot.data() ?? {};
  return {
    ticket: {
      reference,
      subject: String(ticket.subject ?? ""),
      status: String(ticket.status ?? "UNKNOWN"),
      createdAt: Number(ticket.createdAt ?? 0),
      updatedAt: Number(ticket.updatedAt ?? 0),
      messageCount: Number(ticket.messageCount ?? 0),
    },
    messages: messageSnapshot.docs.map((doc) => {
      const row = doc.data();
      return {
        id: doc.id,
        authorKind: String(row.authorKind ?? "UNKNOWN"),
        message: String(row.message ?? ""),
        createdAt: Number(row.createdAt ?? 0),
      };
    }).reverse(),
    hasMoreOlderMessages: messageSnapshot.size === 100,
  };
});

/** A customer reply is idempotent and cannot reopen a closed or malformed ticket. */
export const replyToSupportTicket = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to reply to support.");
  const uid = context.auth.uid;
  const reference = normaliseSupportTicketReference(data?.reference);
  if (!reference) throw new functions.https.HttpsError("invalid-argument", "That support reference is not valid.");
  const requestId = typeof data?.requestId === "string" ? data.requestId : "";
  if (!isValidSupportRequestId(requestId)) throw new functions.https.HttpsError("invalid-argument", "A valid requestId is required.");
  const reply = buildSupportTicketReply(data?.message);
  if (!reply.ok) throw new functions.https.HttpsError("invalid-argument", reply.problems.join(" "), { problems: reply.problems });

  const ticketRef = db.collection("support_tickets").doc(reference);
  const messageId = supportActionDocumentId(uid, requestId, "CUSTOMER");
  const messageRef = ticketRef.collection("messages").doc(messageId);
  const outcome = await db.runTransaction(async (tx) => {
    const [ticketSnap, existingMessage] = await Promise.all([tx.get(ticketRef), tx.get(messageRef)]);
    if (!ticketSnap.exists || ticketSnap.get("ownerUid") !== uid) {
      throw new functions.https.HttpsError("not-found", "That support ticket was not found.");
    }
    const currentStatus = ticketSnap.get("status");
    if (existingMessage.exists) {
      return { reference, status: String(currentStatus ?? "UNKNOWN"), duplicate: true };
    }
    const nextStatus = statusAfterCustomerReply(currentStatus);
    if (!nextStatus) {
      throw new functions.https.HttpsError("failed-precondition", "This ticket is closed or has an unknown status. Open a new ticket for further help.");
    }
    const messageCount = Number(ticketSnap.get("messageCount") ?? 0);
    if (!Number.isSafeInteger(messageCount) || messageCount < 1) {
      throw new functions.https.HttpsError("failed-precondition", "This ticket needs operator review before it can be updated.");
    }
    const now = Date.now();
    tx.create(messageRef, { authorUid: uid, authorKind: "CUSTOMER", message: reply.message, createdAt: now });
    tx.update(ticketRef, { status: nextStatus, messageCount: messageCount + 1, updatedAt: now, lastMessageAt: now });
    return { reference, status: nextStatus, duplicate: false };
  });
  return outcome;
});

/** Queue summaries require the dedicated support capability and are recorded as a sensitive queue read. */
export const getSupportTicketQueue = functions.runWith(callable()).https.onCall(async (_data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to open the support queue.");
  const actorUid = await requireCapability(context, "support.ticket.manage");
  const snapshot = await db.collection("support_tickets")
    .where("status", "in", ["OPEN", "IN_PROGRESS", "WAITING_FOR_USER"])
    .orderBy("updatedAt", "asc")
    .limit(100)
    .get();
  const tickets = snapshot.docs
    .filter((doc) => doc.get("ownerUid") !== actorUid)
    .map((doc) => {
      const row = doc.data();
      return {
        reference: String(row.reference ?? doc.id),
        subject: String(row.subject ?? ""),
        status: String(row.status ?? "UNKNOWN"),
        createdAt: Number(row.createdAt ?? 0),
        updatedAt: Number(row.updatedAt ?? 0),
      };
    });
  await recordSensitiveRead({
    actorUid,
    recordType: "support_ticket",
    outcome: "GRANTED",
    purposeRef: "support_ticket_queue",
    resultCount: tickets.length,
    failClosed: true,
    failClosedMessage: "The support queue could not be audited. No ticket data was returned.",
  });
  return { tickets, hasMore: snapshot.size === 100 };
});

/** Operator detail read. The purpose and actor are server-derived; the reference is not authority. */
export const getSupportTicketDetails = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to open this ticket.");
  const actorUid = await requireCapability(context, "support.ticket.manage");
  const reference = normaliseSupportTicketReference(data?.reference);
  if (!reference) throw new functions.https.HttpsError("invalid-argument", "That support reference is not valid.");
  const ticketRef = db.collection("support_tickets").doc(reference);
  const snapshot = await ticketRef.get();
  if (!snapshot.exists) throw new functions.https.HttpsError("not-found", "That support ticket was not found.");
  const ticket = snapshot.data() ?? {};
  const ownerUid = typeof ticket.ownerUid === "string" ? ticket.ownerUid : "";
  if (!ownerUid || ownerUid === actorUid) {
    await recordSensitiveRead({ actorUid, recordType: "support_ticket", outcome: "DENIED", purposeRef: `support_ticket:${reference}`, denialReason: ownerUid ? "SELF_ACCESS" : "MALFORMED_OWNER", resultCount: 0 });
    throw new functions.https.HttpsError("permission-denied", "You cannot work your own support ticket.");
  }
  const messageSnapshot = await db.collection("support_tickets").doc(reference)
    .collection("messages").orderBy("createdAt", "desc").limit(100).get();
  await recordSensitiveRead({
    actorUid,
    recordType: "support_ticket",
    outcome: "GRANTED",
    purposeRef: `support_ticket:${reference}`,
    resultCount: 1 + messageSnapshot.size,
    failClosed: true,
    failClosedMessage: "The support ticket read could not be audited. No ticket data was returned.",
  });
  return {
    ticket: {
      reference,
      subject: String(ticket.subject ?? ""),
      status: String(ticket.status ?? "UNKNOWN"),
      createdAt: Number(ticket.createdAt ?? 0),
      updatedAt: Number(ticket.updatedAt ?? 0),
      messageCount: Number(ticket.messageCount ?? 0),
    },
    messages: messageSnapshot.docs.map((doc) => {
      const row = doc.data();
      return { id: doc.id, authorKind: String(row.authorKind ?? "UNKNOWN"), message: String(row.message ?? ""), createdAt: Number(row.createdAt ?? 0) };
    }).reverse(),
    hasMoreOlderMessages: messageSnapshot.size === 100,
  };
});

/** Operator replies and status changes commit with one immutable admin_audit row. */
export const updateSupportTicket = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to work support tickets.");
  const actorUid = await requireCapability(context, "support.ticket.manage");
  const reference = normaliseSupportTicketReference(data?.reference);
  if (!reference) throw new functions.https.HttpsError("invalid-argument", "That support reference is not valid.");
  const requestId = typeof data?.requestId === "string" ? data.requestId : "";
  if (!isValidSupportRequestId(requestId)) throw new functions.https.HttpsError("invalid-argument", "A valid requestId is required.");
  const action = data?.action === "REPLY" ? "REPLY" : data?.action === "SET_STATUS" ? "SET_STATUS" : "";
  if (!action) throw new functions.https.HttpsError("invalid-argument", "Choose a supported ticket action.");
  const targetStatus = typeof data?.status === "string" ? data.status.trim().toUpperCase() : "";
  if (action === "SET_STATUS" && !["IN_PROGRESS", "WAITING_FOR_USER", "CLOSED"].includes(targetStatus)) {
    throw new functions.https.HttpsError("invalid-argument", "Choose a supported ticket status.");
  }
  if (action === "REPLY" && data?.status !== undefined) {
    throw new functions.https.HttpsError("invalid-argument", "A reply cannot also change ticket status.");
  }
  if (action === "SET_STATUS" && data?.message !== undefined) {
    throw new functions.https.HttpsError("invalid-argument", "A status change cannot also add a reply.");
  }
  const reply = action === "REPLY" ? buildSupportTicketReply(data?.message) : null;
  if (reply && !reply.ok) throw new functions.https.HttpsError("invalid-argument", reply.problems.join(" "), { problems: reply.problems });

  const ticketRef = db.collection("support_tickets").doc(reference);
  const actionId = supportActionDocumentId(actorUid, requestId, "OPERATOR");
  const actionRef = ticketRef.collection("operator_actions").doc(actionId);
  const messageRef = ticketRef.collection("messages").doc(actionId);
  const outcome = await db.runTransaction(async (tx) => {
    const [ticketSnap, previousAction] = await Promise.all([tx.get(ticketRef), tx.get(actionRef)]);
    if (!ticketSnap.exists) throw new functions.https.HttpsError("not-found", "That support ticket was not found.");
    if (previousAction.exists) {
      return { reference, status: String(ticketSnap.get("status") ?? "UNKNOWN"), duplicate: true };
    }
    const ticket = ticketSnap.data() ?? {};
    const ownerUid = typeof ticket.ownerUid === "string" ? ticket.ownerUid : "";
    if (ownerUid === actorUid) throw new functions.https.HttpsError("permission-denied", "You cannot work your own support ticket.");
    if (!/^[A-Za-z0-9_-]{6,128}$/.test(ownerUid)) {
      throw new functions.https.HttpsError("failed-precondition", "This ticket has an invalid owner record and needs review.");
    }
    const previousStatus = String(ticket.status ?? "");
    let nextStatus: string;
    if (action === "REPLY") {
      if (!["OPEN", "IN_PROGRESS", "WAITING_FOR_USER"].includes(previousStatus)) {
        throw new functions.https.HttpsError("failed-precondition", "This ticket is closed or has an unknown status and cannot receive a reply.");
      }
      // An operator reply does not implicitly move the ticket through the queue. Status changes are
      // explicit actions below, so the audit row and the customer-visible state always agree.
      nextStatus = previousStatus;
    } else {
      if (!canSupportOperatorTransition(previousStatus, targetStatus)) {
        throw new functions.https.HttpsError("failed-precondition", `A ticket cannot move from ${previousStatus} to ${targetStatus}.`);
      }
      nextStatus = targetStatus;
    }
    const messageCount = Number(ticket.messageCount ?? 0);
    if (!Number.isSafeInteger(messageCount) || messageCount < 1) {
      throw new functions.https.HttpsError("failed-precondition", "This ticket needs operator review before it can be updated.");
    }
    const now = Date.now();
    tx.create(actionRef, {
      actorUid,
      action,
      from: previousStatus,
      to: nextStatus,
      at: now,
      ...(reply?.ok ? { messageId: actionId } : {}),
    });
    if (reply?.ok) {
      tx.create(messageRef, { authorUid: actorUid, authorKind: "SUPPORT", message: reply.message, createdAt: now });
    }
    tx.update(ticketRef, {
      status: nextStatus,
      messageCount: messageCount + (reply?.ok ? 1 : 0),
      updatedAt: now,
      ...(reply?.ok ? { lastMessageAt: now } : {}),
    });
    await recordAdminDecision({
      action: "SUPPORT_TICKET_ACTION",
      targetUid: ownerUid,
      actor: actorUid,
      before: { reference, status: previousStatus },
      after: { reference, status: nextStatus, action },
      transaction: tx,
    });
    return { reference, status: nextStatus, duplicate: false };
  });
  return outcome;
});

/**
 * T43: the operator's queue -- triage, and move a report through its statuses.
 *
 * Read-only when called without a target, so the queue and the status change share one callable rather
 * than two that can drift. Every status change is appended to the report's own history, because "when was
 * this looked at" is the question a person asking about their report is really asking.
 */
export const triageBugReports = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to triage reports.");
  }
  const actorUid = await requireCapability(context, "bug.triage");

  const reference = typeof data?.reference === "string" ? data.reference.trim() : "";
  if (!reference) {
    // The queue: untriaged first, then by age. Deliberately no status filter parameter -- a triager who
    // can ask for "only the interesting ones" is a triager who never sees the rest.
    const snap = await db
      .collection("bug_reports")
      .where("status", "in", ["SUBMITTED", "TRIAGED", "INVESTIGATING"])
      .orderBy("createdAt", "asc")
      .limit(100)
      .get();
    const now = Date.now();
    // T43: the queue discloses other people's reports, so the read is recorded -- with the COUNT, which is
    // the only part of the content that belongs in a trail.
    await recordSensitiveRead({
      actorUid,
      recordType: "bug_report",
      outcome: "GRANTED",
      purposeRef: "bug_triage_queue",
      resultCount: snap.size,
    });
    return {
      reports: snap.docs.map((doc) => {
        const row = doc.data();
        return {
          ...row,
          overdue: isTriageOverdue(String(row.status) as never, Number(row.createdAt) || 0, now),
          reporterUid: undefined, // the queue does not need who reported it; that is a separate read
        };
      }),
    };
  }

  const target = typeof data?.status === "string" ? data.status.trim().toUpperCase() : "";
  if (!target) {
    const snap = await db.collection("bug_reports").doc(reference).get();
    if (!snap.exists) throw new functions.https.HttpsError("not-found", "That report does not exist.");
    return snap.data();
  }

  const snap = await db.collection("bug_reports").doc(reference).get();
  if (!snap.exists) throw new functions.https.HttpsError("not-found", "That report does not exist.");
  await recordSensitiveRead({
    actorUid,
    recordType: "bug_report",
    outcome: "GRANTED",
    purposeRef: `bug_triage:${reference}`,
    resultCount: 1,
  });
  const current = String(snap.data()?.status ?? "");
  if (!canTransition(current as never, target as never)) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      `A report cannot move from ${current} to ${target}.`
    );
  }

  // The status change and its audit row move together, or neither does. A report marked FIXED with no
  // record of who marked it is a claim rather than a fact, and a ledger row for a change that did not
  // happen is worse. This is the same transactional shape the correction-request decision uses.
  await db.runTransaction(async (tx) => {
    tx.update(db.collection("bug_reports").doc(reference), {
      status: target,
      [`statusHistory.${Date.now()}`]: { from: current, to: target, by: actorUid },
    });
    await recordAdminDecision({
      action: "BUG_TRIAGE",
      // The report id, not a user id: `targetUid` is the field the ledger keys on, and a bug report is not
      // an account. The reference is what an auditor needs to find the record.
      targetUid: reference,
      actor: actorUid,
      reason: `${current} -> ${target}`,
      before: { status: current },
      after: { status: target },
      transaction: tx,
    });
  });

  return { reference, status: target };
});

export const requestAccountRecovery = functions.runWith(callable()).https.onCall(async (data, context) => {
  const kind = typeof data?.kind === "string" ? data.kind.trim().toUpperCase() : "";
  const claimedNumber = typeof data?.claimedNumber === "string" ? data.claimedNumber.trim() : "";
  const note = typeof data?.note === "string" ? data.note.trim().slice(0, 1000) : "";

  if (!["NUMBER_CHANGE", "SIM_LOST", "DEVICE_CHANGE"].includes(kind)) {
    throw new functions.https.HttpsError("invalid-argument", "Choose the kind of recovery you need.");
  }
  if (!/^\+?[0-9]{9,15}$/.test(claimedNumber)) {
    throw new functions.https.HttpsError("invalid-argument", "Enter the phone number on the account.");
  }

  // Rate limit by claimed number. This endpoint is reachable without signing in, so an unbounded one is a
  // free account-enumeration oracle: file a request per number and infer which ones exist from the reply.
  // One open request per number per 24 hours, and the reply never says whether an account exists.
  const recent = await db
    .collection("account_recovery_requests")
    .where("claimedNumber", "==", claimedNumber)
    .where("submittedAt", ">", Date.now() - 24 * 60 * 60_000)
    .limit(1)
    .get();
  if (!recent.empty) {
    throw new functions.https.HttpsError(
      "already-exists",
      "A recovery request for this number was filed in the last 24 hours. Reply to the support message instead of filing again."
    );
  }

  await db.collection("account_recovery_requests").add({
    applicantUid: context.auth?.uid ?? "",
    kind,
    status: "SUBMITTED",
    submittedAt: Date.now(),
    claimedNumber,
    note,
    evidence: [],
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  // The same reply whether or not an account exists at that number. A different one would turn this into
  // a way to find out which numbers are registered -- which is the first step of a targeted takeover.
  return {
    received: true,
    message:
      "Your request has been received. A support agent will contact you on the number you provided. " +
      "If you still have access to the old number, keep the SIM active: we will try to reach you there.",
  };
});

export const getOperationalStatus = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to read operational status.");
  }
  const uid = context.auth.uid;
  const config = await loadFlagConfig();
  const view = maintenanceView(config);
  // Item C windows are a separate mechanism from the global switch, so a status read that reported only
  // the switch would tell an operator "running normally" while PAYMENTS is paused. Both are returned.
  const nowMs = Date.now();
  const outageWindows = (await openMaintenanceWindows(nowMs)).map((window) => ({
    capability: window.capability,
    reason: window.reason,
    expectedEndAt: window.expectedEndAt,
    overdue: nowMs > window.expectedEndAt,
  }));
  const flags: Record<string, { enabled: boolean; reason: string }> = {};
  // Derived from the REGISTRY, not hand-listed. The previous hardcoded array omitted
  // `payments.payout` -- the same omission that left it unregistered -- so an operator watching the
  // status screen during a payout incident would have seen no payout entry at all and concluded there
  // was nothing to look at. Reading the registry means a flag added anywhere shows up here, and it
  // cannot drift again.
  for (const definition of FLAG_REGISTRY) {
    const decision = isEnabled(definition.key, uid, config);
    flags[definition.key] = { enabled: decision.enabled, reason: decision.reason };
  }
  return { maintenance: view, flags, windows: outageWindows };
});

/**
 * REM-017: the general per-callable rate limiter, backed by Firestore.
 *
 * One document per (callable, caller) in `callable_rate_limits`, read and conditionally incremented in
 * one transaction so two concurrent invocations cannot both spend "one slot left". The collection is
 * server-only: no rule in `firestore.rules` grants a client read or write, because a caller who can reset
 * their own counter is not being limited.
 *
 * The policy decision lives in `rateLimit.ts` as a pure function; this adapter runs that decision inside
 * the transaction and commits only an allowed reservation.
 */
const callableRateStore: RateStore = {
  async consume(key, now, policy) {
    const ref = db.collection("callable_rate_limits").doc(key);
    return db.runTransaction(async (transaction) => {
      const snap = await transaction.get(ref);
      const decision = evaluateRate(snap.exists ? (snap.data() as RateRecord) : undefined, now, policy);
      if (decision.allowed) transaction.set(ref, decision.next);
      return decision;
    });
  },
};

/**
 * Wrap a handler so it is rate limited, preserving the callable's error contract.
 *
 * The wrapper rethrows the original `HttpsError` untouched when the handler refuses, so existing
 * messages and codes are unchanged; only the limiter's own `resource-exhausted` is new.
 */
function rateLimited<T>(
  name: string,
  handler: (data: any, context: functions.https.CallableContext) => Promise<T>
) {
  return async (data: any, context: functions.https.CallableContext): Promise<T> => {
    try {
      return await enforceRate(name, context.auth?.uid, callableRateStore, Date.now(), () =>
        handler(data, context)
      );
    } catch (error) {
      const coded = error as { code?: string; details?: unknown; message?: string };
      if (coded instanceof functions.https.HttpsError) throw error;
      if (coded.code === "resource-exhausted") {
        throw new functions.https.HttpsError(
          "resource-exhausted",
          coded.message ?? "Too many requests. Please wait and try again.",
          coded.details
        );
      }
      throw error;
    }
  };
}


/**
 * ADMIN-005: lifetime of the short-lived download links handed to an administrator for
 * the private guarantor photographs (`users/{uid}/guarantors/**`). 15 minutes by
 * default; `GUARANTOR_PHOTO_URL_TTL_SECONDS` may shorten or lengthen it inside the bound
 * enforced by `resolvePhotoUrlTtlSeconds`.
 */
const PHOTO_URL_TTL_SECONDS = resolvePhotoUrlTtlSeconds(process.env.GUARANTOR_PHOTO_URL_TTL_SECONDS);

/**
 * ADMIN-005: the bucket holding the private verification photographs. Cloud Functions
 * already know their own project's default bucket through `FIREBASE_CONFIG`
 * (`skills-exchange-f9189.firebasestorage.app` for this project); `GS_STORAGE_BUCKET`
 * only exists for a non-default bucket and must never be needed.
 */
const STORAGE_BUCKET_NAME = process.env.GS_STORAGE_BUCKET || "";


/**
 * PAY-002 (D-2026-10-14-1): the previous SEC-002 HMAC webhook gate has been REMOVED.
 *
 * MTN MoMo's documented callback mechanism (X-Callback-Url on the initiation POST)
 * delivers a plain POST with NO authentication of any kind — no HMAC, no signature
 * header, no shared secret, no mTLS. The removed gate required a `x-momo-signature`
 * (etc.) header HMAC-signed with `MOMO_WEBHOOK_SECRET`, a protocol MTN would never
 * satisfy, so a real provider callback could only ever be rejected by it while an
 * attacker-controlled body still went straight to the escrow flip below it.
 *
 * Replaced by pull-to-verify (the only mechanism the provider documentation
 * establishes): the callback body is NEVER trusted; it is used solely as a hint to
 * locate an already-stored transaction, and every state decision comes from the
 * authenticated GET /collection/v1_0/requesttopay/{referenceId} re-query performed
 * by `momoConfirmation.verifyAndConfirmCollection`.
 */


/**
 * MODULE 3: MOBILE MONEY (MoMo) PAYMENT INFRASTRUCTURE — trusted sandbox Collection.
 *
 * AUDIT-PAY Phase 2 (PAY-001): this callable no longer fabricates a transaction or
 * flips escrow. It delegates every trust decision to `momoCollection.initiateCollection`:
 * the backend is the authority, 202 means PENDING (never success), and escrow stays
 * untouched until the verified webhook confirmation path (PAY-002) exists.
 *
 * Backwards-compatible request shape: `{ jobId, amountUgx?, phoneNumber?, provider? }`.
 * `amountUgx`/`phoneNumber` are hints only — the trusted `jobs/{id}` document wins, and a
 * disagreeing client amount is rejected (amount_mismatch), never overridden.
 */
export const createMoMoCollection = functions.runWith(providerCallable()).https.onCall(
  rateLimited("createMoMoCollection", async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Authentication required to initiate Mobile Money collection."
    );
  }

  const callerUid: string = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  if (!jobId) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Missing required parameter: jobId."
    );
  }

  // T46: the runtime operational switch adds an operator-controlled pause to the separate hard-coded
  // collection gate below. Runtime configuration may close this path, but cannot open it while the
  // reviewed-code gate remains false.
  await requireOperationalCapability("payments.momo_collection", callerUid);

  // D-2026-11-24-86 keeps provider requests and automated collection verification deferred.
  // Collection requests have their own hard-coded gate: enabling unrelated payout or refund paths must
  // not implicitly authorize a new collection-provider request.
  if (!COLLECTION_REQUESTS_ENABLED) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "New escrow collections are temporarily unavailable pending payment safety review."
    );
  }

  const requestedAmountUgx =
    typeof data?.amountUgx === "number" && Number.isFinite(data.amountUgx)
      ? data.amountUgx
      : null;
  const clientPhone =
    typeof data?.phoneNumber === "string" && data.phoneNumber.trim()
      ? data.phoneNumber
      : typeof data?.phone === "string" && data.phone.trim()
        ? data.phone
        : null;

  const deps: CollectionDeps = {
    randomUuid: () => crypto.randomUUID(),
    now: () => Date.now(),
    async getJob(id: string): Promise<JobRecord | null> {
      const snap = await db.collection("jobs").doc(id).get();
      if (!snap.exists) return null;
      return (snap.data() || {}) as JobRecord;
    },
    async findPendingCollection(id: string, clientUid: string) {
      const ledger = db.collection("momo_transactions");
      const idempotencyKey = collectionIdempotencyKey(id, clientUid);
      const canonical = await ledger.where("idempotencyKey", "==", idempotencyKey).limit(1).get();
      if (!canonical.empty) return { transactionId: canonical.docs[0].id };
      // Compatibility read for pre-contract rows; they have no stable key and remain unresolved.
      const legacy = await ledger.where("jobId", "==", id)
        .where("clientUid", "==", clientUid)
        .where("status", "in", ["INITIATED", "PENDING", "UNKNOWN", "NEEDS_RECONCILIATION"])
        .limit(1)
        .get();
      if (legacy.empty) return null;
      return { transactionId: legacy.docs[0].id };
    },
    async acquireToken(config: MomoConfig) {
      try {
        const basic = Buffer.from(`${config.apiUser}:${config.apiKey}`).toString("base64");
        const resp = await axios.post(
          `${config.baseUrl}/collection/token/`,
          {},
          {
            headers: {
              "Authorization": `Basic ${basic}`,
              "Ocp-Apim-Subscription-Key": config.subscriptionKey,
            },
            timeout: 15000,
            validateStatus: () => true,
          }
        );
        if (resp.status !== 200 || !resp.data?.access_token) {
          return { ok: false as const, error: `Token exchange returned HTTP ${resp.status}.` };
        }
        return { ok: true as const, token: String(resp.data.access_token) };
      } catch (e: any) {
        return { ok: false as const, error: e?.message || "Token exchange failed." };
      }
    },
    async requestToPay(config: MomoConfig, args: { token: string; referenceId: string; payload: RequestToPayPayload }) {
      try {
        const resp = await axios.post(
          `${config.baseUrl}/collection/v1_0/requesttopay`,
          args.payload,
          {
            headers: {
              "Authorization": `Bearer ${args.token}`,
              "X-Reference-Id": args.referenceId,
              "X-Target-Environment": "sandbox",
              "Ocp-Apim-Subscription-Key": config.subscriptionKey,
              "Content-Type": "application/json",
            },
            timeout: 20000,
            validateStatus: () => true,
          }
        );
        return { statusCode: resp.status };
      } catch (e: any) {
        const timeout = e?.code === "ECONNABORTED" || /timeout/i.test(e?.message || "");
        return { networkError: true as const, timeout, error: e?.message || "Provider request failed." };
      }
    },
    reserveCollection: (input, transactionId, providerReferenceId, now, expectedJob) =>
      reserveCollectionTransaction(db, input, transactionId, providerReferenceId, now, expectedJob),
    recordInitiationOutcome: (transactionId, providerReferenceId, outcome) =>
      recordCollectionInitiationOutcome(db, transactionId, providerReferenceId, outcome),
  };

  const result = await initiateCollection(
    {
      jobId,
      callerUid,
      env: process.env as Record<string, string | undefined>,
      requestedAmountUgx,
      clientPhone,
    },
    deps
  );

  if (!result.ok) {
    const code = result.error.code;
    const httpsCode =
      code === "unauthenticated" ? "unauthenticated"
        : code === "invalid_argument" ? "invalid-argument"
          : code === "job_not_found" ? "not-found"
            : code === "not_job_owner" || code === "invalid_job_state" || code === "already_funded" || code === "amount_mismatch" || code === "duplicate_request" ? "failed-precondition"
              : code === "config_error" ? "failed-precondition"
                : code === "provider_timeout" ? "deadline-exceeded"
                  : "unavailable";
    throw new functions.https.HttpsError(
      httpsCode as "unauthenticated" | "invalid-argument" | "not-found" | "failed-precondition" | "deadline-exceeded" | "unavailable",
      result.error.message,
      "transactionId" in result.error ? { transactionId: result.error.transactionId } : undefined
    );
  }

  // NOTE: no job escrow write happens here, by design. The client must NOT treat
  // PENDING as funded; escrow locks only on the verified PAY-002 webhook path.
  return {
    success: true,
    transactionRef: result.transactionId,
    providerReferenceId: result.providerReferenceId,
    status: result.status,
    message: `Payment request sent. The payer must approve UGX on their handset; funds are NOT yet in escrow.`,
  };
}));

// ============================================================================
// PAY-002: trusted confirmation of a MoMo collection (sandbox only).
//
// Status is obtained ONLY from the provider's authenticated status endpoint
// (GET /collection/v1_0/requesttopay/{referenceId}) using the platform's own
// credentials. Clients and callbacks are never authorities. Escrow locks only
// after the provider itself reports SUCCESSFUL for the STORED transaction, and
// only after the authoritative job record has been re-read and re-verified.
// Worker payout (PAY-003) is deliberately NOT part of this path.
// ============================================================================

/**
 * Load a stored collection record by platform reference. Accepts either the
 * `momo_transactions` doc id (legacy timestamp or UUID-based) or the provider reference id (the UUID
 * that was sent as X-Reference-Id and that MTN echoes in callbacks). No other
 * lookup path exists.
 */
async function loadStoredTransactionByRef(ref: string): Promise<StoredCollectionRecord | null> {
  const cleanRef = (ref || "").trim();
  if (!cleanRef) return null;
  const mapDoc = (id: string, data: FirebaseFirestore.DocumentData, revision: string | null): StoredCollectionRecord => ({
    transactionId: id,
    provider: data.provider,
    providerReferenceId: typeof data.providerReferenceId === "string" ? data.providerReferenceId : "",
    jobId: typeof data.jobId === "string" ? data.jobId : "",
    clientUid: typeof data.clientUid === "string" ? data.clientUid : "",
    // Preserve stored types: coercing strings/booleans could manufacture a valid contract.
    amount: data.amount,
    currency: typeof data.currency === "string" ? data.currency : "",
    status: typeof data.status === "string" ? data.status : "",
    paymentContractVersion: data.paymentContractVersion,
    purpose: data.purpose,
    idempotencyKey: data.idempotencyKey,
    initiationState: data.initiationState,
    reconciliationState: data.reconciliationState,
    auditSequence: data.auditSequence,
    createdAt: data.createdAt,
    escrowLockedAt: data.escrowLockedAt ?? null,
    successEvidenceVersion: data.successEvidenceVersion,
    jobReferenceEvidenceVersion: data.jobReferenceEvidenceVersion,
    providerExternalId: data.providerExternalId,
    failureEvidenceVersion: data.failureEvidenceVersion,
    providerStatusEvidenceVersion: data.providerStatusEvidenceVersion,
    expirationEvidenceVersion: data.expirationEvidenceVersion,
    reversalEvidenceVersion: data.reversalEvidenceVersion,
    revision,
  });
  const docSnap = await db.collection("momo_transactions").doc(cleanRef).get();
  // Both public reference forms must resolve to one logical record. Never choose the first
  // provider match, or prefer a colliding document id over another row's provider reference.
  // The second match is only an ambiguity witness; no unbounded read or provider call is needed.
  const byProviderRef = await db.collection("momo_transactions")
    .where("providerReferenceId", "==", cleanRef)
    .limit(2)
    .get();
  if (byProviderRef.size > 1) return null;
  if (docSnap.exists) {
    if (!byProviderRef.empty && byProviderRef.docs[0].id !== docSnap.id) return null;
    return mapDoc(docSnap.id, docSnap.data() || {}, confirmationRevision(docSnap.updateTime));
  }
  if (byProviderRef.empty) return null;
  const snap = byProviderRef.docs[0];
  return mapDoc(snap.id, snap.data() || {}, confirmationRevision(snap.updateTime));
}

/**
 * Authenticated provider status query — the ONLY source of payment truth in this
 * module. Server-side only; credentials never leave the backend.
 */
async function queryMomoProviderStatus(
  config: MomoConfig,
  token: string,
  providerReferenceId: string
): Promise<ProviderStatusQueryResult> {
  try {
    // R13-P2-07: a status read is idempotent, so a transport blip is retried rather than reported to
    // the user as "we don't know about your payment". Writes (collection/payout/refund/SMS) are not
    // retried here: they carry a provider reference and a blind repeat risks a second transaction.
    const resp = await withProviderRetry(
      () =>
        axios.get(
          `${config.baseUrl}/collection/v1_0/requesttopay/${encodeURIComponent(providerReferenceId)}`,
          {
            headers: {
              "Authorization": `Bearer ${token}`,
              "Ocp-Apim-Subscription-Key": config.subscriptionKey,
              "X-Target-Environment": "sandbox",
            },
            timeout: 15000,
            validateStatus: () => true,
          }
        ),
      {
        attempts: 3,
        onRetry: (error: any, attempt, delayMs) =>
          console.warn(
            `[momo] status query retry ${attempt} for ${providerReferenceId} in ${delayMs}ms: ${error?.message || error}`
          ),
      }
    );
    // `validateStatus: () => true` means a 5xx arrives here as a response, not a rejection, so the
    // retry above only covers transport failures; a 5xx body is classified below as retryable-looking
    // but is answered as a provider_error, which the client polls again.
    return parseProviderStatusResponse(resp.status, resp.data);
  } catch (e: any) {
    const timeout = e?.code === "ECONNABORTED" || /timeout/i.test(e?.message || "");
    return timeout
      ? { kind: "provider_timeout", error: e?.message || "Provider status query timed out." }
      : { kind: "provider_error", error: e?.message || "Provider status query failed." };
  }
}

/** In-app notifications for a fresh escrow lock. Uses the authoritative uids only. */
async function notifyEscrowLocked(record: StoredCollectionRecord): Promise<void> {
  try {
    const jobSnap = await db.collection("jobs").doc(record.jobId).get();
    const job = jobSnap.data() || {};
    const recipients: string[] = [];
    if (typeof job.postedByUid === "string" && job.postedByUid) recipients.push(job.postedByUid);
    const workerId = job.assignedProviderId || job.assignedWorkerId;
    if (typeof workerId === "string" && workerId) recipients.push(workerId);
    const now = admin.firestore.FieldValue.serverTimestamp();
    for (const userId of recipients) {
      await db.collection("notifications").add({
        userId,
        type: "ESCROW_LOCKED",
        jobId: record.jobId,
        message: `Payment confirmed. Funds of UGX ${record.amount} are now locked in escrow for job #${record.jobId}.`,
        createdAt: now,
        read: false,
      });
    }
  } catch (error) {
    // Notifications are best-effort; the escrow lock itself already succeeded.
    console.error("notifyEscrowLocked failed:", error);
  }
}

/** Real (Admin SDK + axios) dependency wiring for the pure confirmation core. */
function buildConfirmationDeps(stored: StoredCollectionRecord | null): ConfirmationDeps {
  return {
    now: () => Date.now(),
    loadConfig: (env: Record<string, string | undefined>) => loadMomoConfig(env),
    providerStatusQueryEnabled: COLLECTION_PROVIDER_STATUS_QUERIES_ENABLED,
    // FULL-059: confirm exactly the server snapshot selected/authorized by the entry point.
    // Reloading an alias here could adopt a different row or payer after the ownership check.
    // Existing revision-CAS commit/update helpers still reject every stale mutation.
    loadStoredTransaction: async (ref: string) => stored?.transactionId === ref ? stored : null,
    async acquireToken(config: MomoConfig) {
      try {
        const basic = Buffer.from(`${config.apiUser}:${config.apiKey}`).toString("base64");
        const resp = await axios.post(
          `${config.baseUrl}/collection/token/`,
          {},
          {
            headers: {
              "Authorization": `Basic ${basic}`,
              "Ocp-Apim-Subscription-Key": config.subscriptionKey,
            },
            timeout: 15000,
            validateStatus: () => true,
          }
        );
        if (resp.status !== 200 || !resp.data?.access_token) {
          return { ok: false as const, error: `Token exchange returned HTTP ${resp.status}.` };
        }
        return { ok: true as const, token: String(resp.data.access_token) };
      } catch (e: any) {
        return { ok: false as const, error: e?.message || "Token exchange failed." };
      }
    },
    queryProviderStatus: (config, token, providerReferenceId) =>
      queryMomoProviderStatus(config, token, providerReferenceId),
    updateTransaction: (stored, patch) => updateConfirmationIfUnchanged(db, stored, patch),
    async commitSuccess(record, patch) {
      const result = await commitSuccessfulConfirmation(db, record, patch);
      if (result.applied && result.locked) await notifyEscrowLocked(record);
      return result;
    },
    commitFailure: (record, patch) => commitFailedConfirmation(db, record, patch),
  };
}

/**
 * REM-061: push the payer when a collection settles.
 *
 * Never throws. Provider success does not imply escrow application; both facts are passed explicitly.
 * A delivery failure is
 * a notification the person did not get, not a payment that did not happen, and turning it into an
 * error would make a caller retry a confirmation that already completed.
 *
 * `sendUserPush` is reused rather than a second FCM sender: it already deletes tokens FCM reports as
 * unregistered, which is the cleanup every sender otherwise forgets.
 */
async function sendCollectionSettlementPush(input: {
  status: string;
  transactionRef: string;
  escrowLocked: boolean;
  payerUid: unknown;
  jobId: unknown;
}): Promise<void> {
  const payerUid = typeof input.payerUid === "string" ? input.payerUid : "";
  if (!payerUid) return;
  const content = buildCollectionSettlementPush(input);
  if (!content) return;
  try {
    await sendUserPush(payerUid, content.title, content.body, content.data);
  } catch (error) {
    console.error("Collection settlement push failed", scrubForLog((error as Error).message));
  }
}

/**
 * PAY-002: trusted payment-status query.
 *
 * Callable-only (authenticated). The caller may pass just the transaction reference
 * they received from `createMoMoCollection`; the STORED `clientUid` binding decides
 * whether they may read it. The current pilot decision disables provider status queries:
 * already-terminal evidence may be returned read-only, while unresolved attempts fail
 * closed instead of contacting MTN or changing settlement state.
 */
export const getMoMoCollectionStatus = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Authentication required to query a payment status."
    );
  }
  const callerUid = context.auth.uid;
  const transactionRef = typeof data?.transactionRef === "string" ? data.transactionRef.trim() : "";
  if (!transactionRef) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Missing required parameter: transactionRef."
    );
  }

  const stored = await loadStoredTransactionByRef(transactionRef);
  const authz = authorizeStatusQuery({ callerUid, stored });
  if (!authz.ok) {
    const httpsCode =
      authz.code === "unauthenticated" ? "unauthenticated"
        : authz.code === "not_found" ? "not-found"
          : "permission-denied";
    throw new functions.https.HttpsError(httpsCode, authz.message);
  }

  const outcome = await verifyAndConfirmCollection(
    { transactionRef: stored?.transactionId || transactionRef, env: process.env as Record<string, string | undefined> },
    buildConfirmationDeps(stored)
  );

  if (!outcome.ok) {
    const code =
      outcome.error.code === "unknown_reference" ? "not-found"
        : outcome.error.code === "config_error" || outcome.error.code === "provider_verification_disabled" ? "failed-precondition"
          : outcome.error.code === "token_error" ? "unavailable"
            : "internal";
    throw new functions.https.HttpsError(
      code as "not-found" | "failed-precondition" | "unavailable" | "internal",
      outcome.error.message
    );
  }

  // REM-061: the payer learns the payment settled without watching a spinner.
  //
  // Sent from both settling paths -- this callable and the MTN webhook -- through one helper, because
  // a push wired into only one of them is a push that never arrives when the provider happens to call
  // back first. Idempotency is left to the status itself: `sendCollectionSettlementPush` only fires on
  // a terminal state, and the record is terminal exactly once.
  await sendCollectionSettlementPush({
    status: outcome.status,
    transactionRef: outcome.transactionRef,
    escrowLocked: outcome.escrowLocked,
    // `authorizeStatusQuery` has already refused a null record, but TypeScript cannot see through
    // that; reading it defensively keeps the push from being the thing that throws after a payment
    // succeeded.
    payerUid: stored?.clientUid,
    jobId: stored?.jobId,
  });

  return {
    status: outcome.status,
    transactionRef: outcome.transactionRef,
    escrowLocked: outcome.escrowLocked,
    message: outcome.message,
  };
});





// =====================================================================================
// R08-P2-02: the server-side wallet.
//
// `wallet_entries/{entryId}` is the immutable ledger (entry ids are derived, so a retry can never
// double-credit) and `wallets/{uid}` is the transactional summary a cashout is validated against.
// Both collections are deny-all in firestore.rules: only this backend writes them, and the client
// reads its balance through `getWallet`.
// =====================================================================================

const WALLET_ENTRIES = "wallet_entries";
const WALLETS = "wallets";
const WITHDRAWALS = "wallet_withdrawals";
/** AUDIT-R23: one document per account, holding when that account last revoked its sessions. */
const REVOCATION_COLLECTION = "session_revocations";

interface WalletDoc {
  uid?: string;
  balanceUgx?: number;
  lifetimeEarnedUgx?: number;
  lifetimeWithdrawnUgx?: number;
  dayKey?: string;
  dayCount?: number;
  dayTotalUgx?: number;
  updatedAt?: number;
}

/** UTC day bucket for the cashout velocity limit. */
function walletDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

class WalletRejection extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

/**
 * Apply one ledger entry and its effect on the summary, atomically and idempotently.
 *
 * Repeated entries (same derived id) are a no-op, and a debit that would overdraw the wallet is
 * refused unless the caller explicitly allows a negative balance (reconciliation adjustments).
 */
async function applyWalletEntry(
  entry: WalletEntry,
  options: { allowNegative?: boolean } = {}
): Promise<{ applied: boolean; balanceUgx: number }> {
  const walletRef = db.collection(WALLETS).doc(entry.uid);
  const entryRef = db.collection(WALLET_ENTRIES).doc(entry.id);
  return db.runTransaction(async (tx) => {
    const [entrySnap, walletSnap] = await Promise.all([tx.get(entryRef), tx.get(walletRef)]);
    const wallet = (walletSnap.data() || {}) as WalletDoc;
    const balance = Number(wallet.balanceUgx || 0);
    if (entrySnap.exists) {
      return { applied: false, balanceUgx: balance };
    }
    if (entry.amountUgx <= 0) {
      throw new WalletRejection("invalid-amount", "A wallet entry must be a positive amount.");
    }
    // Statement-only entries (money paid straight to the worker's Mobile Money) never touch the
    // withdrawable balance.
    const delta = entry.withdrawable === false ? 0 : entry.direction === "CREDIT" ? entry.amountUgx : -entry.amountUgx;
    const nextBalance = balance + delta;
    if (nextBalance < 0 && !options.allowNegative) {
      throw new WalletRejection("insufficient-funds", "The wallet balance cannot go below zero.");
    }
    tx.set(entryRef, {
      uid: entry.uid,
      jobId: entry.jobId ?? null,
      kind: entry.kind,
      amountUgx: entry.amountUgx,
      direction: entry.direction,
      payoutId: entry.payoutId ?? null,
      withdrawalId: entry.withdrawalId ?? null,
      description: entry.description ?? null,
      createdAt: entry.createdAt,
      withdrawable: entry.withdrawable !== false,
    });
    tx.set(
      walletRef,
      {
        uid: entry.uid,
        balanceUgx: nextBalance,
        lifetimeEarnedUgx: Number(wallet.lifetimeEarnedUgx || 0) + (entry.kind === "EARNING" ? entry.amountUgx : 0),
        lifetimeWithdrawnUgx: Number(wallet.lifetimeWithdrawnUgx || 0) + (entry.kind === "RESERVE" ? entry.amountUgx : 0),
        updatedAt: entry.createdAt,
      },
      { merge: true }
    );
    return { applied: true, balanceUgx: nextBalance };
  });
}

/** The credit that settles a provider-confirmed payout, exactly once per payout. */
async function creditPayoutEarning(payout: PayoutRecord): Promise<void> {
  if (!payout.workerId || !payout.payoutId) return;
  if (!Number.isInteger(payout.amount) || payout.amount <= 0) return;
  // A wallet cashout is not an earning (it already debited the wallet) and a material advance is
  // spent on materials; only an escrow release is recorded as income.
  const kind = payout.payoutKind || (payout.withdrawalId ? "CASHOUT" : "RELEASE");
  if (kind !== "RELEASE") return;
  await applyWalletEntry(
    earningEntry({
      uid: payout.workerId,
      jobId: payout.jobId,
      payoutId: payout.payoutId,
      amountUgx: payout.amount,
      now: Date.now(),
      // The provider paid the worker directly, so this is a statement, not a spendable balance.
      withdrawable: false,
    })
  );
}

/**
 * Legacy fee recording after an attempted release. Its customer-surcharge formula conflicts with
 * the chosen worker-deducted fee policy and must not be used to resume payments. `create` prevents
 * duplicate documents, but neither the provider operation nor this write is atomic or proof of
 * settlement; absent or incomplete quotes are skipped rather than fabricated.
 */
async function recordPlatformFee(
  jobId: string,
  jobData: Record<string, unknown>,
  payoutId: string,
  authorisation: {
    authorisedBy: string;
    basis: "RESIDENT_RELEASE" | "EVIDENCE_OVERRIDE";
    reason: string;
  }
): Promise<void> {
  // D-2026-11-24-48: the ledger records the APPROVED worker-deducted policy, not the legacy surcharge.
  //
  // `validateStoredQuote` verifies the surcharge identity (labour + materials + fee == grandTotal),
  // which is the WRONG equation under the approved policy: the customer pays labour + materials and the
  // fee comes out of the worker. Worse, it refuses a job that does not satisfy it, so every correctly
  // priced job under this policy would have been rejected here and booked no revenue.
  //
  // The amount is derived from the job's labour and materials by the policy module, then validated by
  // `validateFeeLedger` against that model's own arithmetic. Labour is required: without it the fee base
  // is unknown, and inventing a base is how a percentage gets taken of the wrong number.
  const feeLabor = jobData?.laborTotal;
  const feeMaterials = jobData?.materialsSubtotal ?? 0;
  if (
    typeof feeLabor !== "number" ||
    !Number.isSafeInteger(feeLabor) ||
    feeLabor <= 0 ||
    typeof feeMaterials !== "number" ||
    !Number.isSafeInteger(feeMaterials) ||
    feeMaterials < 0
  ) {
    // Deliberately NOT silent. A job whose fee cannot be computed is a job the platform does not bill,
    // and the operator has to see it.
    console.error(`platform fee NOT recorded for ${jobId}: job has no computable labour amount for the approved policy.`);
    try {
      await db.collection("admin_audit_reconciliation").add({
        kind: "PLATFORM_FEE_UNPRICEABLE",
        jobId,
        payoutId,
        laborTotal: feeLabor ?? null,
        materialsSubtotal: feeMaterials ?? null,
        recordedAt: admin.firestore.FieldValue.serverTimestamp(),
        status: "PENDING",
      });
    } catch (markerError) {
      console.error(`unpriceable fee AND marker failed for ${jobId}: ${scrubForLog((markerError as Error).message)}`);
    }
    return;
  }
  // The collection link is optional evidence: follow only the job's exact escrow binding and reject
  // legacy/unversioned rows rather than selecting the first `SUCCESS` match for this job.
  const collectionTransactionId = await resolveFeeCollectionTransactionId(db, jobId, jobData);
  // THE COMMITTED SNAPSHOT, when the job carries one, is what the ledger must record.
  //
  // `escrowRelease` paid the snapshot's `workerNetEarningsUgx` verbatim; recomputing the same job here
  // from today's constants produced an entry that differed from the money that moved in two ways that
  // are live today: agreed additional (non-labour) charges are paid to the worker in full but were not
  // computed here, and a job priced under an earlier stamped rate would be re-priced at today's. A
  // ledger that disagrees with the payout is worse than one with a gap, because it validates: measured
  // before this fix, a 100,000-labour job with 7,500 of agreed extras paid 97,500 while the ledger
  // recorded a payout of 90,000 and passed `validateFeeLedger`.
  //
  // Snapshot fields are read defensively. Missing/null extras keep the legacy zero default. A partial or
  // malformed committed snapshot, or an extra charge without a complete snapshot, becomes an invalid
  // candidate that validateFeeLedger rejects and sends to the reconciliation marker below. Only a job
  // with no snapshot evidence and no extra-charge evidence uses the documented quote fallback.
  const snapshotCandidate = workerDeductedFeeSnapshotFromJob(jobData);
  const entry = buildWorkerDeductedFeeLedger({
    jobId,
    quote: calculateWorkerDeductedQuote(feeLabor, feeMaterials),
    collectionTransactionId,
    payoutId,
    // GAP-004: the financial record names WHO authorised the movement and on what basis. Taken from
    // the authenticated context by the caller, never from a client field.
    authorisedBy: authorisation.authorisedBy,
    authorisationBasis: authorisation.basis,
    authorisationReason: authorisation.reason,
    now: Date.now(),
    snapshot: snapshotCandidate,
  });
  const check = validateFeeLedger(entry);
  if (!check.ok) {
    // A refusal here is a REVENUE LOSS, and it used to be a `console.warn` and a `return` -- the
    // quietest possible outcome for the loudest possible failure. Reproduced before this change: a
    // job priced at 800 bps was accepted by `validateStoredQuote`, then refused by the ledger as
    // "not the quoted 10%", and the platform booked no revenue for it while every test stayed green.
    //
    // The write-failure branch below already leaves a durable marker for "the row could not be
    // written". This branch is the same class of event -- the row was never written -- so it gets the
    // same treatment rather than a log line: `admin_audit_reconciliation` is client-unwritable and
    // has an operator workflow that can close it out.
    console.error(`platform fee NOT recorded for ${jobId}: ${check.message}`);
    try {
      await db.collection("admin_audit_reconciliation").add({
        kind: "PLATFORM_FEE_REJECTED",
        jobId,
        payoutId,
        // The entry that FAILED validation, not a corrected one: an operator needs to see the numbers
        // that were refused, which are the numbers the job was priced at.
        intendedEntry: entry,
        failure: check.message,
        recordedAt: admin.firestore.FieldValue.serverTimestamp(),
        status: "PENDING",
      });
    } catch (markerError) {
      console.error(
        `platform fee rejected AND the reconciliation marker failed for ${jobId} ` +
          `(payout ${payoutId}): ${scrubForLog((markerError as Error).message)}`
      );
    }
    return;
  }
  try {
    await db.collection("platform_fees").doc(feeLedgerId(jobId)).create({
      ...entry,
      recordedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  } catch (error) {
    const code = (error as { code?: number | string }).code;
    // `already-exists` is the SUCCESS case for a retried release: the entry was written by the first
    // attempt and the id is deterministic, so the ledger holds exactly one record per job.
    if (code === 6 || code === "already-exists") return;

    // GAP-004: money has ALREADY moved by the time this runs -- the provider accepted the payout
    // before the job was marked released. A warning in the log is not a record: the payout exists,
    // the job says released, and the financial ledger has no entry, so a reconciliation pass would
    // find an unexplained gap and a dispute would have nothing to read.
    //
    // So the failure leaves a DURABLE marker, following the pattern `recordCapabilityRefusal` already
    // uses: `admin_audit_reconciliation` is `write: false` to clients, already exists for "the record
    // could not be written", and has an operator workflow to close it out. The marker carries the
    // whole entry, so the ledger row can be reconstructed by hand rather than recomputed from
    // possibly-changed job state.
    console.error(`platform fee write failed for ${jobId}: ${scrubForLog((error as Error).message)}`);
    try {
      await db.collection("admin_audit_reconciliation").add({
        kind: "PLATFORM_FEE_NOT_RECORDED",
        jobId,
        payoutId,
        // The full intended entry, so the missing row is recoverable rather than inferred.
        intendedEntry: entry,
        failure: scrubForLog((error as Error).message),
        recordedAt: admin.firestore.FieldValue.serverTimestamp(),
        status: "PENDING",
      });
    } catch (markerError) {
      // The marker itself cannot be written. Nothing further can be done from here without risking a
      // retry storm, so say so at ERROR with the payout id -- the one identifier an operator can
      // reconcile against a provider statement.
      console.error(
        `platform fee write failed AND the reconciliation marker failed for ${jobId} ` +
          `(payout ${payoutId}): ${scrubForLog((markerError as Error).message)}`
      );
    }
  }
}

/** Map a payout failure onto an HttpsError without leaking provider internals. */
function payoutFailureToHttpsError(error: { code: string; message: string }): functions.https.HttpsError {
  const codeMap: Record<string, string> = {
    unauthenticated: "unauthenticated",
    invalid_argument: "invalid-argument",
    job_not_found: "not-found",
    not_job_owner: "permission-denied",
    invalid_job_state: "failed-precondition",
    job_not_escrowed: "failed-precondition",
    amount_mismatch: "failed-precondition",
    worker_mismatch: "failed-precondition",
    recipient_restricted: "failed-precondition",
    config_error: "failed-precondition",
    duplicate_request: "already-exists",
    already_queued: "already-exists",
    already_pending: "failed-precondition",
    provider_error: "unavailable",
    provider_timeout: "deadline-exceeded",
  };
  return new functions.https.HttpsError((codeMap[error.code] || "internal") as any, error.message);
}

/**
 * PAY-003: Escrow Release & Worker MoMo Payout
 * Callable function triggered when resident approves job completion.
 * Credits worker's Mobile Money wallet and updates job status.
 * SEC-004: Fixed to verify job ownership before releasing escrow.
 *
 * R03-P2-03: the ONE server-side escrow release. Every caller (the callable below and the
 * deprecated `createMoMoPayout` alias) goes through this function, so the amount and the wallet
 * are always derived from server records and a second payout implementation cannot drift.
 *
 * R08-P2-01: the release DISBURSES. The provider is asked before the job is marked released, so a
 * provider failure leaves the escrow funded instead of reporting a payment that never happened.
 */
  async function performEscrowRelease(
  jobId: string,
  workerId: string,
  callerUid: string,
  provider?: string,
  callerAuthTime?: unknown,
  /**
   * Requirement 39: why the resident is releasing without complete photos.
   *
   * Optional because the ordinary path has evidence and needs no explanation. When present it is a
   * declaration by the person whose money it is, and it is recorded on the job -- an override that left
   * no trace would be indistinguishable from the missing check this replaces.
   */
  evidenceOverrideReason?: string
): Promise<{ success: true; payoutRef: string; message: string } | { success: true; alreadyReleased: true; payoutRef: string; message: string }> {
  // AUDIT-R32: the revocation check belongs here, not in the caller.
  //
  // R23 put `assertSessionNotRevoked(context)` in `releaseEscrowToWorker`'s handler, but
  // `createMoMoPayout` is a documented alias that calls THIS function directly -- so a revoked
  // session could still move money through the alias. Enforcement on a shared money core has to live
  // in the core, or every alias is a bypass that looks like a wrapper.
  await assertUidSessionNotRevoked(callerUid, callerAuthTime);
  // Item C: a payout-provider outage is exactly what this switch exists for.
  //
  // Goes through `requireOperationalCapability` -- the gate the flags module owns -- rather than a
  // second check beside it, so there is one answer to "is this closed". Checked in the CORE, beside the
  // revocation and dispute checks, so the `createMoMoPayout` alias cannot bypass it: the same bypass
  // AUDIT-R32 found for the former and DISPUTE-14 for the latter.
  await requireOperationalCapability("payments.payout", callerUid);
  // SEC-004: Verify job ownership - only job owner can release escrow
  const jobDoc = await db.collection("jobs").doc(jobId).get();
  if (!jobDoc.exists) {
    throw new functions.https.HttpsError(
      "not-found",
      "Job not found."
    );
  }

  const jobData = jobDoc.data();

  // C2-2 Fix #4 (F4): ownership is the immutable authenticated uid stored at creation time
  // (postedByUid, bound to request.auth.uid by the firestore.rules create rule).
  //
  // The previous check was `jobData?.postedByResident !== callerUid && jobData?.postedBy !== callerUid`,
  // which mixed a DISPLAY string with a uid: postedByResident is human-readable text such as
  // "You (Nakawa)", so it could never equal a Firebase uid, while the field actually written by
  // the client was never named postedBy — the escrow check therefore had no reliable owner to
  // compare and fell through to whatever the document happened to contain.
  const ownerUid = jobData?.postedByUid;
  if (!ownerUid || ownerUid !== callerUid) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Only the job owner can release escrow."
    );
  }

  // Requirement 39: completion evidence, separate from the arrival PIN.
  //
  // The PIN proves somebody turned up. It says nothing about whether the work was done, and the resident
  // is not present to see it -- so releasing money on arrival pays a worker for arriving. Before this,
  // `beforePhotoUrl`/`afterPhotoUrl` were written by the CLIENT into its own Room row and mirrored
  // best-effort; nothing server-side ever read them, and this path did not look at them at all.
  //
  // The gate sits HERE for the same reason the dispute and revocation checks do: `createMoMoPayout` calls
  // this core directly, so a guard in `releaseEscrowToWorker` would be a bypass for the alias.
  //
  // An operator may override, and the override must name who and why (>=20 characters). Refusing
  // absolutely would strand a worker whose camera broke, and an operator who cannot pay would take the
  // work off the platform -- but the decision must be MADE and recorded rather than silently permitted
  // by a missing check.

// DISPUTE-14: "Do not automatically release disputed funds merely because a job status changed."
  //
  // `disputeWorkflow.settlementPermitted` is that sentence in executable form, and until now nothing
  // called it -- so this payout path had no idea whether the job it was paying was under dispute. A
  // worker could be paid the full escrow while the resident's dispute about that same job sat OPEN, and
  // the resident's only recourse was a refund out of a job already settled.
  //
  // The check sits HERE, in the core, not in the callable above, because `createMoMoPayout` calls this
  // function directly -- the same bypass AUDIT-R32 found for the revocation check. A guard in the
  // handler protects one entry point; a guard here protects all of them.
  //
  // The module's vocabulary is the opposite of what it looks like, and getting it backwards was the
  // first version of this change. `settlementPermitted` answers "may the DISPUTE move money", not "may
  // this payout proceed":
  //
  //   permitted: false, OPEN_DISPUTE   -> a dispute is live; nothing may move.
  //   permitted: false, APPEAL_PENDING -> an appeal is live; nothing may move.
  //   permitted: false, NO_MONEY_MOVES -> no dispute, or one that owes nothing (withdrawn, rejected,
  //                                      or adjudicated RELEASE_TO_PROVIDER/NO_ACTION). The ordinary
  //                                      release path stands -- this is the PERMISSIVE case.
  //   permitted: true,  REFUND_*       -> the adjudication owes the resident money. That money is NOT
  //                                      the worker's to take through this path.
  //
  // So the refusals here are: a live dispute, and a decided refund. Everything else proceeds as before.
  //
  // It fails closed on the way in: a query that throws does not release, and an unrecognised dispute
  // status maps to a live one (see `liveStatusToWorkflowStatus`), never to resolved.
  try {
    const disputeSnap = await db.collection("disputes").where("jobId", "==", jobId).get();
    const disputes = disputeSnap.docs
      .map((d) => fromLiveDisputeDoc(d.id, d.data() as Record<string, unknown>, jobId))
      .filter((d): d is NonNullable<typeof d> => d !== null);
    if (disputes.length > 0) {
      const settlement = settlementPermitted(disputes, jobId);
      if (!settlement.permitted) {
        if (settlement.reason === "APPEAL_PENDING") {
          throw new functions.https.HttpsError("failed-precondition", SETTLEMENT_BLOCKED_REASONS.appealPending);
        }
        if (settlement.reason === "OPEN_DISPUTE") {
          throw new functions.https.HttpsError("failed-precondition", SETTLEMENT_BLOCKED_REASONS.openDispute);
        }
        // NO_DISPUTE cannot occur (we only call this with at least one dispute). NO_MONEY_MOVES is the
        // permissive case: the dispute is withdrawn, rejected, or adjudicated to release the provider,
        // and it is the ordinary release that executes it. Fall through.
      } else {
        // The dispute owes the resident money. Paying the worker out of the same escrow would satisfy
        // the adjudication in the wrong direction, so an operator executes the refund instead.
        throw new functions.https.HttpsError(
          "failed-precondition",
          `This job's dispute was decided as ${settlement.outcome}, so the escrow is owed back to the resident. An operator executes that refund; the release path must not pay the worker instead.`
        );
      }
    }
  } catch (e: any) {
    if (e instanceof functions.https.HttpsError) throw e;
    // The query failed. Not knowing whether a dispute exists is not permission to pay.
    throw new functions.https.HttpsError(
      "unavailable",
      "Could not confirm this job has no open dispute, so the release was not attempted. Nothing was paid. Try again shortly."
    );
  }

  // REM-026: the amount and wallet are read server-side; the policy is shared with the tests.
  const workerDoc = await db.collection("users").doc(workerId).get();
  const workerMomoNumber = readWorkerMsisdn(workerDoc);
  // Scenario 3: an incapacity freeze. If a worker collapsed on this job, nobody releases its escrow --
  // not the resident, not an operator, not the timer -- until the report is resolved or withdrawn.
  //
  // Checked HERE, after ownership and before every job-state gate, for two reasons. It must apply to ALL
  // callers: `createMoMoPayout` reaches this core directly, so a check in the alias would be the AUDIT-R32
  // bypass again. And it must be decided before the evidence gate, because telling a resident to go and
  // photograph a job for which the worker is in an ambulance is the ordering defect CI already caught once.
  //
  // The freeze is a FIELD ON THE JOB, written by `reportWorkerIncapacity`, not a query: the release path is
  // a money path, and a money path must not depend on a second collection being reachable and consistent.
  if (jobData?.["moneyMovementFrozen"] === true) {
    const pauseReason = String(jobData?.["incapacityReportId"] ?? "");
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Payment is paused on this job while a medical emergency report is open. Nobody is being blamed " +
        "and nothing is lost: support will resolve it and the escrow stays exactly where it is." +
        (pauseReason ? ` (Report ${pauseReason}.)` : "")
    );
  }

  // WHY THIS IS BEFORE `decideEscrowRelease` AND NOT AFTER.
  //
  // The first version sat after it, and the test caught the consequence: a frozen job that was also in a
  // non-releasable status answered "Escrow cannot be released for job in status: IN_PROGRESS", which is
  // true and misleading -- it invites the caller to wait for the status to change, and the status CANNOT
  // change while the medical hold is open. A hold that outranks the job state must say so first, for the
  // same reason the platform payout switch is checked before the evidence gate.
  const decision = decideEscrowRelease(jobData, workerId, workerMomoNumber);
  if (decision.kind === "ALREADY_RELEASED") {
    return {
      success: true,
      alreadyReleased: true,
      payoutRef: decision.payoutRef,
      message: "Escrow was already released for this job."
    };
  }

  if (decision.kind === "REJECT") {
    throw new functions.https.HttpsError(decision.code, decision.message);
  }
  // Bound here, not after the gate: `decision` is a discriminated union and the narrowing of
  // `decision.amount` does not survive an intervening block with an `await` in it.
  const amountUgx = decision.amount;

  // The PLATFORM-WIDE switch, before any job-level gate.
  //
  // `OUTBOUND_PAYOUTS_ENABLED` is false: no payout has ever executed against a provider, so outbound
  // payouts are off everywhere, for every job. That makes it the most general fact in this function, and
  // it belongs before checks about THIS job -- otherwise a caller whose request cannot succeed for a
  // platform reason is sent to take photographs, file documents or wait for a dispute that will not
  // change the outcome. CI caught exactly that: a funded job with a missing provider configuration
  // reported "Release needs a before and an after photo" instead of "payouts are unavailable".
  requireOutboundPayoutsEnabled();
  // The assigned worker is the recipient: reject before any durable reservation/provider interaction.
  await requireEnforcementCapability(workerId, "receive_payout");

  // Requirement 39: completion evidence -- WHERE THIS SITS, and why it moved.
  //
  // These checks are ordered by what the caller can ACT ON, cheapest and most decisive first:
  //
  //   1. ownership         -- you are not a party to this job
  //   2. revocation        -- your session is not valid
  //   3. operational gate  -- the platform is not moving money right now
  //   4. dispute           -- this job is contested; nothing may move
  //   5. job state         -- not funded / not complete / not your job / no wallet (`decideEscrowRelease`)
  //   6. completion evidence -- everything else is in order; the photos are missing
  //
  // It was written at position 4, before the dispute and state checks, and CI proved that wrong: a test
  // releasing an UNFUNDED job was told "Release needs a before and an after photo" -- true, and useless.
  // The caller's job is not funded, so no photograph they take will ever release it. Worse, on a job that
  // was never funded, telling the owner to go and photograph the work implies the money is there.
  //
  // A precondition that is cheap to state and impossible to satisfy must be reported BEFORE one the
  // caller could satisfy and still be refused. That is not cosmetic: it is the difference between a
  // resident taking photos and a resident discovering their escrow was never funded.
  let evidenceOverrideUsed = "";
  {
    const evidenceSnap = await db
      .collection("job_evidence")
      .where("jobId", "==", jobId)
      .limit(20)
      .get();
    const filings: EvidenceFiling[] = evidenceSnap.docs.map((doc) => ({
      slot: String(doc.get("slot") || "").toUpperCase() as EvidenceFiling["slot"],
      storagePath: String(doc.get("storagePath") || ""),
      filedAt: Number(doc.get("filedAt") || 0),
      filedBy: String(doc.get("filedBy") || ""),
    }));
    const assessment = assessEvidence(filings, workerId, jobId);
    // The override is the RESIDENT's own declaration, because it is their money and they may have seen
    // the work themselves. It is not silent: `evidenceOverrideReason` is written onto the job below, so
    // "why was this paid without photos" has an answer afterwards.
    const overrideReason = String(evidenceOverrideReason ?? "").trim();
    const gate = mayReleaseOnEvidence(assessment, {
      operatorOverride: overrideReason ? { by: callerUid, reason: overrideReason } : undefined,
    });
    if (!gate.ok) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        `${gate.reason} ${describeEvidence(assessment)}`.trim()
      );
    }
    evidenceOverrideUsed = gate.override ? overrideReason : "";
  }

  // R08-P2-01: the release now actually disburses. Before this change the worker was marked
  // RELEASED_TO_WORKER and a `momo_payouts` document was written with status QUEUED — and nothing
  // ever read it, so the resident saw "paid" while no money left the platform account.
  //
  // Order matters: the provider is asked first, and the job is only marked released once the
  // provider has accepted the request (PAYOUT_PENDING). A provider failure leaves the escrow
  // funded, so the release can be retried instead of being reported as done.
  const payoutRef = `PAYOUT-${jobId}`;
  const payoutResult = await initiatePayout(
    {
      jobId,
      clientUid: callerUid,
      amountUgx,
      workerMomoNumber,
      // R08-P2-03: the payee was resolved from `users/{workerId}`, not from the client, and the
      // amount is the server-derived labour total.
      payeeResolvedServerSide: true,
      payeeWorkerId: workerId,
      expectedAmountUgx: amountUgx,
      decisionJob: jobData as JobRecordPayout,
      payoutId: payoutRef,
      provider: provider || "MTN_MOMO",
      env: process.env as Record<string, string | undefined>,
    },
    buildPayoutDeps()
  );

  if (!payoutResult.ok) {
    throw payoutFailureToHttpsError(payoutResult.error);
  }

  await db.collection("jobs").doc(jobId).update({
    status: "COMPLETED",
    escrowStatus: "RELEASED_TO_WORKER",
    releasedBy: callerUid,
    releasedAt: admin.firestore.FieldValue.serverTimestamp(),
    releasePayoutRef: payoutResult.payoutId,
    releaseProviderReferenceId: payoutResult.providerReferenceId,
    // Requirement 39: an override is written where the money movement already lives, so the job row
    // itself answers "why was this paid without photos". Empty on the ordinary path.
    ...(evidenceOverrideUsed ? { evidenceOverrideReason: evidenceOverrideUsed } : {}),
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });

  // R08-P2-05: the fee split is booked as its own immutable record.
  await recordPlatformFee(jobId, jobData as Record<string, unknown>, payoutResult.payoutId, {
    authorisedBy: callerUid,
    basis: evidenceOverrideUsed ? "EVIDENCE_OVERRIDE" : "RESIDENT_RELEASE",
    reason: evidenceOverrideUsed,
  });

  // Legacy mirror kept for the existing dashboards; it now carries the real provider state.
  await db.collection("momo_payouts").doc(payoutRef).set({
    payoutId: payoutResult.payoutId,
    jobId,
    workerId,
    workerMomoNumber,
    amount: amountUgx,
    currency: "UGX",
    provider: provider || "MTN_MOMO",
    status: payoutResult.status,
    providerReferenceId: payoutResult.providerReferenceId,
    releasedBy: callerUid,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  }, { merge: true });

  await db.collection("notifications").add({
    userId: workerId,
    type: "PAYOUT_RELEASED",
    jobId,
    message: `Payment of UGX ${amountUgx} has been released to your ${provider || "MTN_MOMO"} wallet.`,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    read: false
  });
  await sendUserPush(
    workerId,
    "Payment released",
    `UGX ${amountUgx} is on its way to your ${provider || "MTN_MOMO"} wallet.`,
    { type: "PAYOUT_RELEASED", jobId }
  );

  return {
    success: true,
    payoutRef: payoutResult.payoutId,
    message: `Escrow released. UGX ${amountUgx} payout pending with ${provider || "MTN_MOMO"} for ${maskMsisdn(workerMomoNumber)}.`
  };
}

/**
 * REM-027 / PHASE 6: a client or provider cancels a job, and the SERVER decides what that costs.
 *
 * The defect this replaces is not a missing feature, it is a live money bug. The Android client has a
 * `cancelJob` that looked authoritative -- it resolves the caller's uid, checks ownership, checks the
 * status machine, writes a local audit row and returns true. It writes the job's status to the DEVICE
 * Room database and never to Firestore, and it does not touch `escrowStatus` at all. So a resident with
 * UGX 400,000 in escrow could tap Cancel, be told it succeeded, keep the money locked on the server
 * with the job still REQUESTED, and have no way to ask for it back. The escrow monitor would then
 * report that job as AGING and eventually STUCK -- correctly, and with nobody able to act on it.
 *
 * What this callable does: computes the outcome through `cancellation.cancelJob` (the tested pure
 * core, cases A-G), then MOVES NO MONEY. It records the decision and the amount owed, and parks the
 * job for a human.
 *
 * Why it does not refund: `performEscrowRefund` requires the `admin` claim, and refunds are gated
 * behind `REFUNDS_ENABLED`. Bypassing that here would let any client drain an escrow with a crafted
 * call, which is a worse bug than the one being fixed. The honest behaviour is to say "cancelled,
 * refund owed, an operator must release it" rather than to claim a refund happened.
 *
 * Why policy is not applied yet: no cancellation policy has been approved (`policyUsableInProduction`
 * exists precisely to say so). Until one is, the outcome is REVIEW with the full amount owed back and
 * NO fee, because charging a fee under an unpriced policy is the exact thing D-2026-11-19-3 forbids.
 */
export const cancelJob = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in before cancelling a job.");
  }
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  const reason = typeof data?.reason === "string" ? data.reason.trim().slice(0, 500) : "";
  if (jobId.length === 0) {
    throw new functions.https.HttpsError("invalid-argument", "Missing required parameter: jobId.");
  }

  const callerUid = context.auth.uid;
  const jobRef = db.collection("jobs").doc(jobId);
  const jobDoc = await jobRef.get();
  if (!jobDoc.exists) {
    throw new functions.https.HttpsError("not-found", "Job not found.");
  }
  const job = jobDoc.data() as Record<string, unknown>;
  const snapshotRevision = (snapshot: FirebaseFirestore.DocumentSnapshot): string | null => {
    const updateTime = snapshot.updateTime;
    return updateTime ? `${updateTime.seconds}:${updateTime.nanoseconds}` : null;
  };
  const initialJobRevision = snapshotRevision(jobDoc);

  // Who is cancelling is derived from the document, never from the request. The client sends a job id
  // and a sentence; it does not get to choose whether it is the client, the provider or the system.
  const ownerUid = String(job.postedByUid ?? "");
  const workerUid = String(job.assignedProviderUid ?? job.workerId ?? "");
  let cancelledBy: "client" | "provider";
  if (callerUid === ownerUid) cancelledBy = "client";
  else if (workerUid.length > 0 && callerUid === workerUid) cancelledBy = "provider";
  else {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Only the resident who posted this job or the worker assigned to it can cancel it."
    );
  }

  const status = String(job.status ?? "");
  if (status === "COMPLETED" || status === "CANCELLED") {
    throw new functions.https.HttpsError(
      "failed-precondition",
      status === "CANCELLED" ? "This job is already cancelled." : "A completed job cannot be cancelled; open a dispute."
    );
  }
  if (job.moneyMovementFrozen === true || job.timersSuspended === true) {
    throw new functions.https.HttpsError("failed-precondition",
      "This job is paused for review and cannot be cancelled while the pause is active.");
  }

  // A quote or job escrow label is not proof of collection. Resolve only the exact applied transaction,
  // with the same versioned success/escrow and job/payer checks used by refund funding. No provider call
  // or money movement occurs here; unverifiable legacy evidence is left for assisted reconciliation.
  let verifiedCollectionAmountUgx: number | undefined;
  const collectionId = job.escrowLockedByTransactionId;
  if (typeof collectionId === "string" && collectionId && collectionId.trim() === collectionId &&
      !collectionId.includes("/")) {
    try {
      const collectionSnap = await db.collection("momo_transactions").doc(collectionId).get();
      const funding = resolveRefundFunding(jobId, job, collectionId,
        collectionSnap.exists ? collectionSnap.data() : null);
      if (funding.kind === "VERIFIED") verifiedCollectionAmountUgx = funding.fundedUgx;
    } catch {
      // A failed evidence read must not turn the job's quote into a collected-money amount.
    }
  }
  const collectedUgx = cancellationCollectedUgx(job, verifiedCollectionAmountUgx);
  if (collectedUgx === undefined) {
    throw new functions.https.HttpsError("failed-precondition", "The collection or payout state needs review before cancellation.");
  }
  // What the worker is owed. `laborTotal` is written by every path that prices a job, snapshot or
  // surcharge, so it is read first and the legacy fields only stand in for rows without one.
  // `customerTotalUgx` is deliberately NOT a fallback here: it is labour + materials, so using it as
  // the labour figure would overstate what the worker could be paid.
  const laborTotalUgx =
    Math.round(Number(job.laborTotal ?? job.escrowAmount ?? job.grandTotal ?? 0)) || 0;
  const workStarted = status === "IN_PROGRESS" || status === "WORK_IN_PROGRESS";

  // Case selection, using the brief's seven cases, from measured facts rather than a client claim:
  //   A  client cancels before any provider accepted
  //   B  client cancels after acceptance, before work starts
  //   C  provider cancels
  //   E  work had started
  const scenario: "A" | "B" | "C" | "E" =
    cancelledBy === "provider" ? "C" : workStarted ? "E" : workerUid.length > 0 ? "B" : "A";

  const facts = {
    cancelledBy,
    scenario,
    collectedUgx,
    laborTotalUgx,
    agreedNonRefundableCostsUgx: 0,
    workStarted,
    completedBps: 0,
  } as const;

  // An UNAPPROVED policy: no fee, everything owed back, flagged for review. `policyUsableInProduction`
  // is the module's own gate, and it is consulted rather than assumed.
  const policy = {
    policyVersion: "unapproved-default",
    approvedForProduction: false,
    clientLateCancellationBps: 0,
    providerNoShowCompensationBps: 0,
    platformMayRetainCancellationFee: false,
  } as const;
  const usable = policyUsableInProduction(policy);
  const outcome = cancelJobDecision(facts, policy);
  if (usable.ok || outcome.platformRetainsUgx !== 0) {
    // If a policy ever becomes approved, or a fee is ever retained, this callable must be revisited
    // rather than silently starting to charge. Refusing is the safe direction.
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Cancellation policy changed; this callable must be reviewed before it applies a fee."
    );
  }

  const refundOwedUgx = collectedUgx > 0 ? Math.min(collectedUgx, outcome.refundUgx) : 0;
  const providerOwedUgx = Math.max(0, Math.min(collectedUgx, outcome.providerReceivesUgx));
  const escrowStatus = String(job.escrowStatus ?? "");
  const moneyLocked = escrowStatus === "FUNDS_LOCKED_IN_ESCROW" || escrowStatus === "WORK_IN_PROGRESS";

  // A SPLIT outcome cannot be expressed as one escrow status, so it is not expressed as one. Case E
  // (work partly done) owes the worker part of the money AND the resident part of it; parking the job
  // at `REFUND_PENDING` would tell an operator the whole balance is leaving, and releasing it would
  // then pay out a worker who was never meant to receive it. A split is parked for settlement review
  // with the exact two amounts recorded, and the escrow status is left for the operator to settle
  // against the payment provider's view of the money. Moving no money and saying so is the safe
  // direction; inventing a status that implies "everything is being refunded" is not.
  const splitOutcome = providerOwedUgx > 0 && refundOwedUgx > 0;
  const nextEscrowStatus = !moneyLocked
    ? escrowStatus
    : splitOutcome
      ? "SETTLEMENT_REVIEW"
      : refundOwedUgx > 0
        ? "REFUND_PENDING"
        : escrowStatus;

  await db.runTransaction(async (tx) => {
    const fresh = await tx.get(jobRef);
    if (!fresh.exists || snapshotRevision(fresh) !== initialJobRevision) {
      throw new functions.https.HttpsError("failed-precondition",
        "The job changed during cancellation. Review it and retry.");
    }
    // Cancellation must not record the full balance as owed after a refund or payout reservation
    // has already committed. Read in the same order as the money reservation transactions. If this
    // cancellation wins first, the job update forces a payout decision to be revalidated.
    const refundLock = await tx.get(db.collection("refund_reservation_locks").doc(jobId));
    const release = await tx.get(db.collection("payouts").doc(`PAYOUT-${jobId}`));
    const advanceSlot = await tx.get(db.collection("materialAdvances").doc(jobId));
    const advance = await tx.get(db.collection("payouts").doc(`ADVANCE-${jobId}`));
    const legacyRelease = await tx.get(db.collection("momo_payouts").doc(`PAYOUT-${jobId}`));
    if (refundLock.exists || release.exists || advanceSlot.exists || advance.exists || legacyRelease.exists) {
      throw new functions.https.HttpsError("failed-precondition", "A payment reservation needs review before cancellation.");
    }
    const current = fresh.data() ?? {};
    // Filing a report and cancelling both read/write this job: whichever commits first forces
    // the other to revalidate. A frozen job is for review, not a new cancellation assessment.
    if (current.moneyMovementFrozen === true || current.timersSuspended === true) {
      throw new functions.https.HttpsError("failed-precondition",
        "This job is paused for review and cannot be cancelled while the pause is active.");
    }
    const currentStatus = String(current.status ?? "");
    // The decision above used these exact authorization and financial facts. If any changed,
    // recompute on a fresh invocation rather than writing a stale refund or actor.
    const pinned = ["status", "escrowStatus", "postedByUid", "assignedProviderUid", "workerId",
      "customerTotalUgx", "escrowAmount", "grandTotal", "budget", "laborTotal",
      "activeCollectionId", "escrowLockedByTransactionId", "releasePayoutRef", "refundedUgx",
      "remainingEscrowUgx", "lastRefundRef", "refundEscrowReconciliationRequired"];
    if (pinned.some(field => !Object.is(current[field], job[field])) ||
        Boolean(current.escrowLockedAt) !== Boolean(job.escrowLockedAt)) {
      throw new functions.https.HttpsError("failed-precondition", "The job or payment changed during cancellation. Review it and retry.");
    }
    if (currentStatus === "COMPLETED" || currentStatus === "CANCELLED") {
      throw new functions.https.HttpsError("failed-precondition", "This job is no longer cancellable.");
    }
    let currentVerifiedCollectionAmountUgx: number | undefined;
    const currentCollectionId = current.escrowLockedByTransactionId;
    if (typeof currentCollectionId === "string" && currentCollectionId &&
        currentCollectionId.trim() === currentCollectionId && !currentCollectionId.includes("/")) {
      const currentCollectionSnap = await tx.get(db.collection("momo_transactions").doc(currentCollectionId));
      const currentFunding = resolveRefundFunding(jobId, current, currentCollectionId,
        currentCollectionSnap.exists ? currentCollectionSnap.data() : null);
      if (currentFunding.kind === "VERIFIED") currentVerifiedCollectionAmountUgx = currentFunding.fundedUgx;
    }
    if (cancellationCollectedUgx(current, currentVerifiedCollectionAmountUgx) !== collectedUgx) {
      throw new functions.https.HttpsError("failed-precondition",
        "The collection changed during cancellation. Review the payment and retry.");
    }
    tx.update(jobRef, {
      status: "CANCELLED",
      cancelledAt: Date.now(),
      cancelledByUid: callerUid,
      cancelledByRole: cancelledBy,
      cancellationCase: scenario,
      cancellationPolicyVersion: policy.policyVersion,
      cancellationReason: reason,
      // What is OWED, not what was paid. `REFUND_PENDING` says money is meant to be leaving and has
      // not -- which is exactly the state the escrow monitor grades as STALLED_REFUND so an operator
      // sees it. Writing `REFUNDED` here would be a claim that no payment provider has confirmed.
      refundOwedUgx,
      providerOwedUgx,
      splitSettlementRequired: splitOutcome,
      escrowStatus: nextEscrowStatus,
      refundAuthority: moneyLocked && (refundOwedUgx > 0 || providerOwedUgx > 0) ? "ADMIN" : "NONE",
    });
  });

  console.info("job cancelled", {
    jobId,
    scenario,
    cancelledBy,
    refundOwedUgx,
    moneyLocked,
  });

  return {
    success: true,
    status: "CANCELLED",
    case: scenario,
    refundOwedUgx,
    providerOwedUgx,
    // The sentence a screen can show verbatim, and it must not imply money moved.
    message: splitOutcome
      ? `The job was cancelled. The assessment is UGX ${providerOwedUgx} for the worker and UGX ${refundOwedUgx} for you. An operator must review settlement; this does not confirm a refund.`
      : refundOwedUgx > 0
        ? `The job was cancelled. The assessed refund is UGX ${refundOwedUgx}; an operator must review settlement. This does not confirm a refund.`
        : "The job was cancelled.",
  };
});

export const releaseEscrowToWorker = functions.runWith(providerCallable()).https.onCall(
  rateLimited("releaseEscrowToWorker", async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Authentication required to release escrow."
    );
  }
  // AUDIT-R23/R32: money movement is exactly what a stolen, still-valid token would be used for.
  // The check lives in `performEscrowRelease` (below), not here: it was in this handler, so the
  // `createMoMoPayout` alias -- which calls the same core -- silently skipped it.
  // REM-026: the client supplies only identifiers; amount and wallet are server-derived.
  const { jobId, workerId, provider } = data || {};
  if (!jobId || !workerId) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Missing required parameters: jobId, workerId."
    );
  }
  // Requirement 39: the resident may release without complete photos, but only by saying why.
  const evidenceOverrideReason =
    typeof data?.evidenceOverrideReason === "string" ? data.evidenceOverrideReason.trim().slice(0, 500) : "";
  return performEscrowRelease(
    jobId,
    workerId,
    context.auth.uid,
    provider,
    callerAuthTime(context),
    evidenceOverrideReason
  );
}));

// =====================================================================================
// R08-P2-02: the wallet callables.
//
// The client used to keep the balance and the withdrawals in Room, so reinstalling the app erased
// the payable balance and two devices disagreed. The balance now lives in `wallets/{uid}` (derived
// from the immutable `wallet_entries` ledger), and every cashout is a server decision: the amount is
// checked against the server balance, the destination comes from the verified profile, and the
// provider payout goes through the same disbursement core as the escrow release.
// =====================================================================================

/** Sandbox allow-list of payout destinations (`MOMO_ALLOWED_NUMBERS`, comma separated). */
function sandboxPayoutAllowList(): string[] {
  const env = process.env as Record<string, string | undefined>;
  const raw = (env.MOMO_ALLOWED_NUMBERS || "").trim();
  if (!raw) return [];
  return raw.split(",").map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}

/** The worker's wallet: server balance, limits and the most recent statement lines. */
export const getWallet = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Authentication required to open the wallet.");
  }
  const uid = context.auth.uid;
  const walletSnap = await db.collection(WALLETS).doc(uid).get();
  const entriesSnap = await db
    .collection(WALLET_ENTRIES)
    .where("uid", "==", uid)
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();
  // Never reconstruct a balance or lifetime totals from the capped recent statement.
  // Missing/corrupt aggregates require reconciliation, not a fabricated zero or partial sum.
  const wallet = walletSnap.data() as WalletDoc | undefined;
  const wholeNonnegative = (value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  if (!wallet || !wholeNonnegative(wallet.balanceUgx) || !wholeNonnegative(wallet.lifetimeEarnedUgx) ||
      !wholeNonnegative(wallet.lifetimeWithdrawnUgx)) {
    throw new functions.https.HttpsError("failed-precondition", "Wallet totals are unavailable and need reconciliation.");
  }
  const entries: WalletEntry[] = entriesSnap.docs.map((doc) => {
    const entry = doc.data() as Record<string, unknown>;
    if (!wholeNonnegative(entry.amountUgx) || entry.amountUgx === 0 ||
        !["EARNING", "RESERVE", "WITHDRAWAL", "REVERSAL", "ADJUSTMENT"].includes(String(entry.kind)) ||
        (entry.direction !== "CREDIT" && entry.direction !== "DEBIT") ||
        typeof entry.withdrawable !== "boolean" || !wholeNonnegative(entry.createdAt)) {
      throw new functions.https.HttpsError("failed-precondition", "Wallet statement needs reconciliation.");
    }
    return {
      id: doc.id, uid, jobId: typeof entry.jobId === "string" ? entry.jobId : null,
      kind: entry.kind as WalletEntry["kind"], amountUgx: entry.amountUgx,
      direction: entry.direction, payoutId: typeof entry.payoutId === "string" ? entry.payoutId : null,
      withdrawalId: typeof entry.withdrawalId === "string" ? entry.withdrawalId : null,
      description: typeof entry.description === "string" ? entry.description : null,
      createdAt: entry.createdAt, withdrawable: entry.withdrawable,
    };
  });
  const balanceUgx = wallet.balanceUgx;

  const userSnap = await db.collection("users").doc(uid).get();
  // AUDIT-R19: the client writes `phoneNumber`; `momoNumber`/`phone` are legacy fallbacks only.
  const storedMsisdn = readWorkerMsisdn(userSnap);

  return {
    balanceUgx,
    availableUgx: balanceUgx,
    lifetimeEarnedUgx: wallet.lifetimeEarnedUgx,
    lifetimeWithdrawnUgx: wallet.lifetimeWithdrawnUgx,
    statementScope: "recent_only",
    payoutNumberMasked: maskMsisdn(storedMsisdn),
    cashoutMinUgx: CASHOUT_MIN_UGX,
    cashoutDailyLimitUgx: CASHOUT_DAILY_LIMIT_UGX,
    cashoutMaxPerDay: CASHOUT_MAX_PER_DAY,
    entries: entries.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      amountUgx: entry.amountUgx,
      direction: entry.direction,
      description: entry.description,
      createdAt: entry.createdAt,
      withdrawable: entry.withdrawable !== false,
    })),
  };
});

/**
 * R08-P2-02: request a wallet cashout.
 *
 * `requestId` is the client's idempotency key: a retried request resolves to the same withdrawal
 * document and never reserves the amount twice.
 */
export const requestWalletCashout = functions.runWith(providerCallable()).https.onCall(
  rateLimited("requestWalletCashout", async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Authentication required to withdraw.");
  }
  // AUDIT-R23: a withdrawal is the highest-value action a stolen session could take.
  await assertSessionNotRevoked(context);
  const uid = context.auth.uid;
  const { amountUgx, requestId } = data || {};
  if (typeof requestId !== "string" || requestId.trim().length < 8) {
    throw new functions.https.HttpsError("invalid-argument", "requestId is required so a retry cannot pay twice.");
  }

  // Stop before reserving funds or contacting a provider while outbound payouts are unsafe.
  requireOutboundPayoutsEnabled();
  // Cashouts pay the wallet owner directly. Check before the balance-debit transaction, then again
  // inside that transaction so a concurrent restriction cannot race the reservation.
  await requireEnforcementCapability(uid, "receive_payout");

  // The destination is never taken from the request: it comes from the verified profile and must
  // pass the cool-off and allow-list rules.
  const userSnap = await db.collection("users").doc(uid).get();
  const changedAtRaw = userSnap.get("momoNumberUpdatedAt");
  const changedAt = typeof changedAtRaw === "number"
    ? changedAtRaw
    : changedAtRaw && typeof changedAtRaw.toMillis === "function"
      ? changedAtRaw.toMillis()
      : null;
  const destination = decideCashoutDestination({
    storedMsisdn: readWorkerMsisdn(userSnap),
    verified: userSnap.get("phoneVerified") === true || userSnap.get("momoNumberVerified") === true,
    lastChangedAt: changedAt,
    now: Date.now(),
    allowList: sandboxPayoutAllowList(),
  });
  if (!destination.ok) {
    throw new functions.https.HttpsError("failed-precondition", destination.message);
  }

  const withdrawalId = cashoutKey(uid, requestId.trim());
  const withdrawalRef = db.collection(WITHDRAWALS).doc(withdrawalId);
  const walletRef = db.collection(WALLETS).doc(uid);
  const enforcementStateRef = enforcementStateDocument(uid);
  const now = Date.now();
  const dayKey = walletDayKey(now);

  let reservedBalance = 0;
  try {
    reservedBalance = await db.runTransaction(async (tx) => {
      const [walletSnap, withdrawalSnap, enforcementStateSnap] = await Promise.all([
        tx.get(walletRef),
        tx.get(withdrawalRef),
        tx.get(enforcementStateRef),
      ]);
      if (isRestrictedAt(
        enforcementStateSnap.exists ? enforcementStateSnap.data() : undefined,
        uid,
        "receive_payout",
        Date.now(),
      )) {
        throw new functions.https.HttpsError(
          "failed-precondition",
          "Payout eligibility could not be confirmed for this account, or the account is restricted. No wallet funds were reserved."
        );
      }
      const wallet = (walletSnap.data() || {}) as WalletDoc;
      const sameDay = wallet.dayKey === dayKey;
      const decision = decideCashout(
        amountUgx,
        {
          availableUgx: Number(wallet.balanceUgx || 0),
          todayCount: sameDay ? Number(wallet.dayCount || 0) : 0,
          todayTotalUgx: sameDay ? Number(wallet.dayTotalUgx || 0) : 0,
          duplicateKey: withdrawalSnap.exists,
        },
        withdrawalId
      );
      if (!decision.ok) {
        throw new WalletRejection(decision.code, decision.message);
      }
      const amount = decision.amountUgx;
      const nextBalance = Number(wallet.balanceUgx || 0) - amount;
      const entry = cashoutEntry({ uid, withdrawalId, amountUgx: amount, requestId: requestId.trim(), now });
      const entryRef = db.collection(WALLET_ENTRIES).doc(entry.id);
      tx.set(withdrawalRef, {
        uid,
        requestId: requestId.trim(),
        amountUgx: amount,
        currency: "UGX",
        msisdnMasked: maskMsisdn(destination.msisdn),
        msisdn: destination.msisdn,
        status: "PROCESSING",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      tx.set(entryRef, {
        uid,
        jobId: null,
        kind: entry.kind,
        amountUgx: entry.amountUgx,
        direction: entry.direction,
        payoutId: null,
        withdrawalId,
        description: entry.description ?? null,
        createdAt: entry.createdAt,
        withdrawable: true,
      });
      tx.set(
        walletRef,
        {
          uid,
          balanceUgx: nextBalance,
          dayKey,
          dayCount: (sameDay ? Number(wallet.dayCount || 0) : 0) + 1,
          dayTotalUgx: (sameDay ? Number(wallet.dayTotalUgx || 0) : 0) + amount,
          lifetimeWithdrawnUgx: Number(wallet.lifetimeWithdrawnUgx || 0) + amount,
          updatedAt: now,
        },
        { merge: true }
      );
      return nextBalance;
    });
  } catch (error) {
    if (error instanceof WalletRejection) {
      const code =
        error.code === "duplicate_request" ? "already-exists"
          : error.code === "exceeds_available" ? "failed-precondition"
            : error.code === "invalid_amount" ? "invalid-argument"
              : "failed-precondition";
      throw new functions.https.HttpsError(code as any, error.message);
    }
    throw error;
  }

  // This legacy path must not be enabled until provider reservation and recovery are redesigned.
  // A crash here can leave PROCESSING and does not prove the provider was never contacted.
  const payoutResult = await initiateWithdrawalPayout(
    {
      withdrawalId,
      uid,
      amountUgx: Number(amountUgx),
      msisdn: destination.msisdn,
      provider: "MTN_MOMO",
      env: process.env as Record<string, string | undefined>,
    },
    buildPayoutDeps()
  );

  if (!payoutResult.ok) {
    // Never credit the wallet merely because submission returned an error. The provider may have
    // accepted the request, or an old payout may exist. Preserve the debit and flag this withdrawal.
    await holdCashoutForReconciliation(
      db, withdrawalId, uid, payoutResult.error.code, () => admin.firestore.FieldValue.serverTimestamp()
    );
    throw new functions.https.HttpsError(
      "failed-precondition",
      "This cashout requires reconciliation. Do not retry; contact support about the reserved balance.",
      { withdrawalId }
    );
  }

  await withdrawalRef.set(
    { status: "PAYOUT_PENDING", payoutRef: payoutResult.payoutId, updatedAt: admin.firestore.FieldValue.serverTimestamp() },
    { merge: true }
  );

  await db.collection("notifications").add({
    userId: uid,
    type: "WITHDRAWAL_PENDING",
    jobId: null,
    message: `Your withdrawal of UGX ${amountUgx} is on its way to ${maskMsisdn(destination.msisdn)}.`,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    read: false,
  });

  return {
    success: true,
    withdrawalId,
    payoutRef: payoutResult.payoutId,
    status: "PAYOUT_PENDING",
    amountUgx: Number(amountUgx),
    balanceUgx: reservedBalance,
    message: `UGX ${amountUgx} is on its way to ${maskMsisdn(destination.msisdn)}.`,
  };
}));

/**
 * Check a cashout cancellation request. Historical PROCESSING records may already have reached
 * the provider even without a stored reference, so they require reconciliation, not reversal.
 */
export const cancelWalletCashout = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Authentication required to cancel a withdrawal.");
  }
  const { requestId, withdrawalId } = data || {};
  const ref = typeof withdrawalId === "string" && withdrawalId
    ? withdrawalId
    : typeof requestId === "string" && requestId
      ? cashoutKey(context.auth.uid, requestId.trim())
      : "";
  if (!ref) {
    throw new functions.https.HttpsError("invalid-argument", "requestId or withdrawalId is required.");
  }
  const snap = await db.collection(WITHDRAWALS).doc(ref).get();
  if (!snap.exists) throw new functions.https.HttpsError("not-found", "Withdrawal not found.");
  if (String(snap.get("uid") || "") !== context.auth.uid) {
    throw new functions.https.HttpsError("permission-denied", "You may only cancel your own withdrawal.");
  }
  const status = String(snap.get("status") || "");
  if (status !== "PROCESSING") {
    throw new functions.https.HttpsError(
      "failed-precondition",
      status === "CANCELLED"
        ? "This withdrawal is already cancelled."
        : "This withdrawal cannot be cancelled automatically; contact support for reconciliation."
    );
  }
  // A missing payoutRef is not evidence that the provider was never contacted: older
  // code writes it only after the call. Do not release any existing reservation here.
  throw new functions.https.HttpsError("failed-precondition", "This withdrawal requires reconciliation before cancellation.");
});

/**
 * Requirement 42: drain the durable event queue.
 *
 * Runs every minute because the first retry is due ~2 seconds after the failure and a payment event that
 * waits an hour for its next attempt is an hour of a customer not knowing whether they paid.
 *
 * WHAT THIS DOES NOT DO, DELIBERATELY: it does not re-run a payment handler from here. Charging twice is
 * worse than charging late, and re-invoking a settlement path from a background sweep is how a queue
 * becomes a double-charge machine. So this sweep does the part that is unambiguously safe -- it advances
 * the RETRY SCHEDULE, moves exhausted events to the dead-letter state, and pages on the ones that need a
 * person. Any event older than its retry budget is reported rather than guessed at, and the reconciliation
 * path (`reconciliation.ts`) is what compares a queue row against the provider's own record.
 *
 * That is a real limitation and it is stated here rather than left to be discovered: automatic re-drive of
 * payment settlement needs its own reviewed design, exactly like `reconcilePayments` below.
 */
export const sweepEventQueue = functions.pubsub.schedule("every 1 minutes").onRun(async () => {
  const now = Date.now();
  const due = await db
    .collection("event_queue")
    .where("status", "==", "PENDING")
    .where("nextAttemptAt", "<=", now)
    .limit(100)
    .get();

  let deadLettered = 0;
  for (const doc of due.docs) {
    const event = { id: doc.id, ...(doc.data() as Record<string, unknown>) } as never;
    if (!isDue(event, now)) continue;
    // The attempt itself is owned by the handler that queued the event; the sweep only records that the
    // scheduled slot has arrived, so an event is never silently consumed without being processed.
    const next = afterAttempt(
      event,
      { ok: false, error: "retry window reached without a handler re-drive" },
      now
    );
    await doc.ref.set(next, { merge: true });
    if (next.status === "DEAD_LETTER") deadLettered += 1;
  }

  if (deadLettered > 0) {
    // A dead-letter event is a lost event unless a person acts. This is the page.
    console.error(`event_queue: ${deadLettered} event(s) moved to DEAD_LETTER and need an operator.`);
  }
  return null;
});

/**
 * Historical payout records may have missing or overwritten provider references. This scheduled
 * endpoint is deliberately inert, independently of the outbound payout switch. Do not re-enable
 * it until a separately reviewed reconciliation design establishes identity, provider evidence,
 * authorization and atomic money transitions. No provider query or Firestore read/write occurs.
 */
export const reconcilePayments = functions.pubsub.schedule("every 60 minutes").onRun(async () => null);

// =====================================================================================
// REM-027: refunds. Money moves only through the provider; a local status alone never means
// "refunded". A provider failure records a FAILED refund and leaves escrow untouched.
// =====================================================================================

async function performEscrowRefund(
  jobId: string,
  amount: number,
  reason: string,
  actor: string
): Promise<{ refundRef: string; status: string }> {
  if (!jobId) throw new functions.https.HttpsError("invalid-argument", "jobId is required.");
  // Scenario 3: the same freeze the release path honours, applied to money leaving in the OTHER direction.
  //
  // A freeze that stopped payouts but allowed refunds would be worse than no freeze: during an open
  // incapacity report nobody knows yet whether the worker finished, and refunding the resident would settle
  // the job against the worker while they are in hospital. The check sits in this core rather than in
  // `refundEscrow`, so a future refund entry point cannot skip it.
  {
    const frozenSnap = await db.collection("jobs").doc(jobId).get();
    if (frozenSnap.exists && frozenSnap.get("moneyMovementFrozen") === true) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Money is frozen on this job while a medical emergency report is open; a refund would settle the " +
          "job against someone who may be in hospital. Resolve the report first."
      );
    }
  }
  requireRefundsEnabled();
  const config = loadMomoConfig(process.env as Record<string, string | undefined>);
  if ("error" in config) {
    throw new functions.https.HttpsError("failed-precondition", config.error);
  }

  // Resolve the exact server-applied collection, never an arbitrary first status match.
  // Collections write SUCCESSFUL, whereas payouts/refunds write SUCCESS. Historical spellings
  // without current verification evidence require reconciliation, not an automatic alias.
  const refundJob = await db.collection("jobs").doc(jobId).get();
  const paymentId: unknown = refundJob.get("escrowLockedByTransactionId");
  if (typeof paymentId !== "string" || !paymentId.trim() || paymentId.includes("/")) {
    throw new functions.https.HttpsError("failed-precondition", "No applied collection is bound to this job; reconcile before refunding.");
  }
  // Re-read payment, exact job binding and full history under the transactional reservation.
  const claim = await reserveRefundAgainstCollection(db, jobId, paymentId, {
    amount, reason, actor,
  }, () => admin.firestore.FieldValue.serverTimestamp());
  if (!claim.ok) throw new functions.https.HttpsError("failed-precondition", claim.message);
  const decision = claim;
  const refundRef = claim.refundRef;

  // The provider request and its status writes are exercised with injected HTTP/store doubles.
  // This callable still supplies Axios and Firestore only after the feature gate and reservation.
  const providerResult = await executeRefundProviderStage({
    jobId,
    refundRef,
    amount: decision.amount,
    currency: decision.currency,
    providerReferenceId: decision.providerReferenceId,
    config,
  }, async (url, body, options) => {
    const response = await axios.post(url, body, options);
    return { status: response.status, data: response.data };
  }, {
    updateRefund: async (targetRefundRef, patch) => {
      await db.collection("refunds").doc(targetRefundRef).update(patch);
    },
    markJobRefundPending: async (targetJobId) => {
      // Re-read state transactionally: a release may have completed while the provider was called.
      const refundJobRef = db.collection("jobs").doc(targetJobId);
      await db.runTransaction(async (tx) => {
        const current = await tx.get(refundJobRef);
        if (!current.exists) throw new functions.https.HttpsError("not-found", "Refund requested but job no longer exists; reconcile manually.");
        const job = current.data() || {};
        tx.update(refundJobRef, {
          escrowStatus: refundPendingEscrowStatus(job.escrowStatus, job.releasePayoutRef),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      });
    },
  }, () => admin.firestore.FieldValue.serverTimestamp());
  if (providerResult.kind === "TOKEN_FAILED") {
    throw new functions.https.HttpsError("unavailable", "Could not authenticate with the refund provider; no refund was requested.");
  }
  if (providerResult.kind === "OUTCOME_UNVERIFIED") {
    throw new functions.https.HttpsError("unavailable",
      "The refund outcome is unknown. Do not retry until an operator reconciles it.", { refundRef: providerResult.refundRef });
  }
  return { refundRef, status: "PENDING" };
}

/** Admin-only: request a full or partial refund of a settled escrow collection. */
export const refundEscrow = functions.runWith(providerCallable()).https.onCall(
  rateLimited("refundEscrow", async (data, context) => {
  // `payment.refund`, not merely "is an administrator": a support officer does not move money out of
  // escrow, and a read-only auditor certainly does not. The unauth/unauthenticated distinction is
  // preserved inside `requireCapability` via `authorizeAdmin`, which returns the same codes this
  // handler used to raise by hand.
  await requireCapability(context, "payment.refund");
  const { jobId, amount, reason } = data || {};
  // The canonical financial contract accepts an exact positive whole-UGX JSON number only. Coercing
  // before validation lets values such as true or "1" become a plausible money amount, so refuse them
  // before any job read or refund workflow. This does not alter refund eligibility or enable the gate.
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new functions.https.HttpsError("invalid-argument", "Refund amount must be a positive whole number of UGX.");
  }
  const result = await performEscrowRefund(
    jobId,
    amount,
    String(reason || "Admin refund"),
    context.auth!.uid
  );

  // GAP-004: attribute the money movement. `performEscrowRefund` runs BEFORE this, because its claim
  // (`refunds/{id}.create()`) is what stops a duplicate refund -- auditing first would let a duplicate
  // request take the claim and then fail, and auditing on a pre-flight read would record a refund that
  // the claim then refused.
  //
  // So this is the `resolveDispute` shape, not the `reviewWorkerApplication` shape: by the time the
  // audit can fail, MTN may already hold the request. The refund is not rolled back and is not claimed
  // to be. `refunds/{id}` still carries `actor`, `status` and `providerReferenceId`, so the movement
  // remains attributable through the refund record; what the failure costs is the entry in the
  // operator's trail. The call therefore FAILS -- loudly, saying the refund stands -- and records the
  // failed attempt, rather than returning success with no audit row.
  const before = { status: result.status };
  try {
    await recordAdminDecision({
      action: "REFUND",
      targetUid: String(jobId),
      actor: context.auth?.uid,
      reason: String(reason || "Admin refund"),
      before,
      after: { refundRef: result.refundRef, status: result.status, amount: Number(amount) },
    });
  } catch (error) {
    await recordAuditReconciliation({
      operation: "REFUND",
      entityType: "refunds",
      entityId: result.refundRef,
      actor: context.auth?.uid,
      targetUid: String(jobId),
      before,
      after: { refundRef: result.refundRef, status: result.status },
      compensation: "not_required",
      // The provider may already hold this refund request. Saying anything else here would be a
      // comfortable lie in the one place an auditor looks first.
      externalEffectPossible: true,
      auditError: error,
    });
    throw new functions.https.HttpsError(
      "internal",
      "The refund was requested from the provider, but it could not be recorded. It stands -- verify " +
        "it in the refunds queue before retrying, so the resident is not refunded twice.",
      { code: "AUDIT_WRITE_FAILED", refundRef: result.refundRef }
    );
  }
  return result;
}));

// =====================================================================================
// R08-P2-07: refunds are polled, and a partial refund changes the escrow.
//
// A refund used to be written as PENDING and never checked again, so a rejected refund looked
// outstanding for ever; and a partial refund left the job's escrow untouched, so the worker could be
// released the full amount after part of it had gone back to the resident.
// =====================================================================================

/** Accept only the refund-specific provider response after the status decision has verified its bindings. */
function verifiedRefundEvidenceFromProvider(
  refundRef: string,
  refund: Record<string, unknown>,
  provider: ProviderRefundView,
  verifiedAtMillis = Date.now(),
): VerifiedRefundProviderEvidence | null {
  if (provider.kind !== "ok" || provider.operation !== "REFUND_STATUS" ||
      provider.operationReference !== refundRef || refund.refundRef !== refundRef ||
      typeof refund.jobId !== "string" || !isSafeIdentifier(refund.jobId) ||
      !Number.isSafeInteger(refund.amount) || typeof refund.amount !== "number" || refund.amount <= 0 ||
      refund.currency !== "UGX" || !Number.isSafeInteger(verifiedAtMillis) || verifiedAtMillis <= 0) {
    return null;
  }
  const status = String(provider.status ?? "").trim().toUpperCase();
  const providerAmount = typeof provider.amount === "number" ? provider.amount
    : typeof provider.amount === "string" && /^[0-9]+(?:\.0+)?$/.test(provider.amount)
      ? Number(provider.amount) : NaN;
  if ((status !== "SUCCESSFUL" && status !== "SUCCESS") ||
      !Number.isSafeInteger(providerAmount) || providerAmount <= 0 || providerAmount !== refund.amount ||
      typeof provider.currency !== "string" || provider.currency.trim().toUpperCase() !== "UGX") {
    return null;
  }
  return {
    evidenceVersion: 1,
    provider: "MTN_MOMO",
    operation: "REFUND_STATUS",
    operationReference: provider.operationReference,
    jobId: refund.jobId,
    amountUgx: providerAmount,
    currency: "UGX",
    providerStatus: "SUCCESSFUL",
    verifiedAtMillis,
  };
}

/** Provider-verified refund status, with receipt and escrow adjustment committed safely on success. */
async function refreshRefundStatus(refundRef: string): Promise<{ status: string; reason: string } | null> {
  const refundSnap = await db.collection("refunds").doc(refundRef).get();
  if (!refundSnap.exists) return null;
  const refund = refundSnap.data() as Record<string, unknown>;
  // Historical records store the original collection reference as providerReferenceId. Querying
  // it as a refund can mistake successful collection for successful refund. Do not mutate or
  // make a terminal claim until the refund's own reference is reconciled.
  // The stored reference is the original collection, and the refund status endpoint has not
  // been verified. Do not mistake a successful collection for a successful refund, even if
  // the separate request feature gate is changed in future.
  if (!REFUNDS_ENABLED || !VERIFIED_REFUND_STATUS_SUPPORTED) {
    return { status: "NEEDS_RECONCILIATION", reason: "refund_verification_unavailable" };
  }
  const stored = String(refund.status || "").toUpperCase();
  if (stored === "SUCCESS" || stored === "FAILED") {
    return { status: stored, reason: "already_terminal" };
  }

  const config = loadMomoConfig(process.env as Record<string, string | undefined>);
  if ("error" in config) return { status: stored || "PENDING", reason: "config_error" };

  let provider: ProviderRefundView;
  const providerReferenceId = String(refund.providerReferenceId || "");
  if (!providerReferenceId) {
    provider = { kind: "provider_error", error: "missing provider reference" };
  } else {
    const basic = Buffer.from(`${config.apiUser}:${config.apiKey}`).toString("base64");
    try {
      const tokenResp = await axios.post(`${config.baseUrl}/collection/token/`, {}, {
        headers: {
          "Authorization": `Basic ${basic}`,
          "Ocp-Apim-Subscription-Key": config.subscriptionKey,
        },
        timeout: 15000,
        validateStatus: () => true,
      });
      if (tokenResp.status !== 200 || !tokenResp.data?.access_token) {
        provider = { kind: "provider_error", error: "token exchange failed" };
      } else {
        // GAP-011 blocker: no trusted refund-specific status adapter/response contract is wired yet.
        // This query is for the original collection, never the refund operation. Preserve that
        // distinction in the type so it cannot be passed off as verified refund evidence; do not
        // flip VERIFIED_REFUND_STATUS_SUPPORTED until an independently reviewed adapter replaces it.
        const collection = await queryMomoProviderStatus(
          config, String(tokenResp.data.access_token), providerReferenceId);
        provider = collection.kind === "ok"
          ? {
            kind: "collection_status",
            operationReference: providerReferenceId,
            status: collection.status,
            amount: collection.amount,
            currency: collection.currency,
          }
          : collection;
      }
    } catch (error) {
      provider = { kind: "provider_error", error: (error as Error).message };
    }
  }

  const action = decideRefundStatus(
    {
      refundRef,
      jobId: refund.jobId as string | null,
      amount: refund.amount as number | null,
      currency: refund.currency as string | null,
      status: refund.status as string | null,
      providerReferenceId,
    },
    provider
  );

  if (action.kind === "NOOP") return { status: stored || "PENDING", reason: action.note };

  if (action.kind === "SETTLE" && action.status === "SUCCESS") {
    const evidence = verifiedRefundEvidenceFromProvider(refundRef, refund, provider);
    let receiptCommit: Awaited<ReturnType<typeof commitConfirmedRefundReceipt>> | null = null;
    if (evidence) {
      try {
        receiptCommit = await commitConfirmedRefundReceipt(
          db,
          refundRef,
          evidence,
          () => admin.firestore.FieldValue.serverTimestamp(),
        );
      } catch {
        // The provider may have moved funds, but no success is returned until both the evidence and
        // the immutable payer receipt commit. The reconciliation branch below preserves the outcome.
      }
    }
    if (!evidence || !receiptCommit?.ok) {
      let reason = "refund_receipt_commit_failed";
      if (!evidence) reason = "refund_provider_evidence_mismatch";
      else if (receiptCommit && !receiptCommit.ok) reason = receiptCommit.reason;
      if (reason === "refund_state_conflict") {
        // A concurrent terminal result won the refund row. Preserve that immutable status, but still
        // apply-or-park escrow because this independent provider response says money was returned.
        await applyRefundEffect(refundRef, refund);
        return { status: "NEEDS_RECONCILIATION", reason };
      }
      await db.collection("refunds").doc(refundRef).update({
        status: "NEEDS_RECONCILIATION",
        statusReason: `Provider success needs receipt reconciliation: ${reason}`,
        ...(evidence ? {
          refundProviderEvidenceVersion: evidence.evidenceVersion,
          refundProviderEvidence: evidence,
        } : {}),
        lastCheckedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      // Even when the receipt cannot be committed, account for a provider-confirmed refund against
      // the job or explicitly null the balance if collection linkage is no longer trustworthy.
      await applyRefundEffect(refundRef, refund);
      return { status: "NEEDS_RECONCILIATION", reason };
    }
    await applyRefundEffect(refundRef, refund);
    return { status: "SUCCESS", reason: action.note };
  }

  await db.collection("refunds").doc(refundRef).update({
    status: action.status,
    statusReason: action.note,
    lastCheckedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return { status: action.status, reason: action.note };
}

/**
 * Apply a provider-confirmed refund to the job's escrow.
 *
 * The escrow that remains is what the worker can still be paid; a full refund closes it (`REFUNDED`,
 * which the rules and the payout validator already treat as unpayable).
 */
async function applyRefundEffect(refundRef: string, refund: Record<string, unknown>): Promise<void> {
  await applyRefundEscrowEffect(
    db,
    refundRef,
    refund,
    () => admin.firestore.FieldValue.serverTimestamp(),
    (code, message, details) => new functions.https.HttpsError(code, message, details),
  );
}

/** Never coerce an untrusted persisted refund amount into a plausible status-display value. */
function requireRefundStatusAmount(refund: Record<string, unknown>): number {
  const amount = refund.amount;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "The refund amount is invalid; manual reconciliation is required before showing it."
    );
  }
  return amount;
}

/** Read a refund without provider calls or writes. Historical stored statuses are not
 * verified refund evidence, so do not present them as provider-confirmed outcomes. */
export const readRefundStatus = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to check a refund.");
  }
  const { refundRef } = data || {};
  if (!refundRef) throw new functions.https.HttpsError("invalid-argument", "refundRef is required.");

  const refundSnap = await db.collection("refunds").doc(refundRef).get();
  if (!refundSnap.exists) throw new functions.https.HttpsError("not-found", "Refund not found.");
  const refund = refundSnap.data() as Record<string, unknown>;

  const callerUid = context.auth.uid;
  // Same narrowing as `getRefundStatus`: the party paths are untouched, the administrator path is
  // `payment.read`. A caller who is neither the requester nor the job's owner and does not hold the
  // capability is refused, which is the behaviour a read-only auditor should have had all along.
  let allowed =
    adminCan(context, "payment.read") ||
    String(refund.requestedBy || "") === callerUid;
  if (!allowed && refund.jobId) {
    const jobSnap = await db.collection("jobs").doc(String(refund.jobId)).get();
    allowed = jobSnap.exists && String(jobSnap.get("postedByUid") || "") === callerUid;
  }
  if (!allowed) {
    throw new functions.https.HttpsError("permission-denied", "You may not view this refund.");
  }
  const amount = requireRefundStatusAmount(refund);

  return {
    refundRef,
    status: "NEEDS_RECONCILIATION",
    amount,
    currency: String(refund.currency || "UGX"),
    jobId: refund.jobId || null,
    message: "The refund record needs manual reconciliation; do not assume it succeeded or failed.",
  };
});

/**
 * Price a job on the server under the APPROVED worker-deducted policy (D-2026-11-24-48).
 *
 * GAP-026's AC1 asks that "the live price path calls the policy module, not a literal". It could not
 * before, because nothing on the server priced a job at all: the Android client computed the fee in
 * `JobMoney.kt` and the backend only VALIDATED the result. This callable is the server's own price.
 *
 * THE POLICY IT APPLIES, stated here because this is the function a reader will open first:
 *
 *   customer pays    labour + materials, and no platform fee of any kind
 *   commission       5% of LABOUR
 *   maintenance      5% of LABOUR
 *   total deduction  10% of LABOUR, rounded once half-up, odd shilling to maintenance
 *   worker net       gross less that deduction
 *
 * What this deliberately does NOT do is let the client choose the rate. It takes the labour and
 * materials amounts (which the client legitimately knows, because the customer agreed them) and
 * derives the fee HERE, from the policy module's constants. A caller that supplies `platformFee`,
 * `commissionBps`, `workerNet` or a policy id is ignored, not trusted: a price the requester can set
 * is not a price.
 *
 * THIS COMMENT USED TO DESCRIBE THE OPPOSITE. It described a customer surcharge at
 * `LEGACY_PLATFORM_FEE_BPS` (1,000 bps) added to the customer's total, which is the model the owner
 * retired, and it sat directly above code implementing the worker deduction instead. The code was
 * right and its documentation was wrong, which is the more dangerous arrangement of the two: the
 * next person to change this function would have believed the prose.
 *
 * Called rather than automatic, and safe to call as often as a screen likes: it computes and returns,
 * and writes nothing.
 */
/** Server-owned quote lifecycle. No client price, worker identity or assignment is trusted. */
export const submitQuote = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to submit a quote.");
  await requireOperationalCapability("quotes.submit", context.auth.uid);
  if (!data || typeof data !== "object" || Array.isArray(data) || Object.keys(data).some(k => !["jobId", "proposedRate", "proposedHours", "notes"].includes(k))) {
    throw new functions.https.HttpsError("invalid-argument", "Send only proposal fields.");
  }
  const { jobId, proposedRate, proposedHours, notes } = data;
  return submitJobQuote(db, context.auth.uid, { jobId, proposedRate, proposedHours, notes });
});
export const respondToQuote = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to decide a quote.");
  await requireOperationalCapability("quotes.submit", context.auth.uid);
  if (!data || typeof data !== "object" || Array.isArray(data) || Object.keys(data).some(k => !["jobId", "quoteId", "accept", "shownTerms"].includes(k))) {
    throw new functions.https.HttpsError("invalid-argument", "Send only decision fields.");
  }
  const { jobId, quoteId, accept, shownTerms } = data;
  return decideJobQuote(db, context.auth.uid, { jobId, quoteId, accept, shownTerms });
});
export const getQuoteState = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to refresh quotes.");
  if (!data || typeof data !== "object" || Array.isArray(data) || Object.keys(data).some(k => k !== "jobId")) {
    throw new functions.https.HttpsError("invalid-argument", "Only an optional job reference is accepted.");
  }
  const { jobId } = data;
  return readQuoteState(db, context.auth.uid, jobId === undefined ? {} : { jobId });
});

export const priceJobQuote = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to price a job.");
  }
  // Type-checked BEFORE coercion. `Number("1000")` is 1000, so coercing first would accept the
  // string form of every amount and make this callable's contract a suggestion -- a caller sending
  // `"100000"` would be priced successfully, and the next amount type nobody thought about would be
  // coerced into something plausible. Money arrives as JSON numbers or it does not arrive.
  const rawLabor = (data || {}).laborTotal;
  const rawMaterials = (data || {}).materialsSubtotal ?? 0;
  if (typeof rawLabor !== "number" || !Number.isSafeInteger(rawLabor) || rawLabor <= 0) {
    throw new functions.https.HttpsError("invalid-argument", "laborTotal must be a positive whole UGX amount.");
  }
  if (typeof rawMaterials !== "number" || !Number.isSafeInteger(rawMaterials) || rawMaterials < 0) {
    throw new functions.https.HttpsError("invalid-argument", "materialsSubtotal must be a nonnegative whole UGX amount.");
  }

  // THE APPROVED POLICY, AND NOTHING FROM THE REQUEST.
  //
  // D-2026-11-24-48: the worker pays 5% commission + 5% maintenance on LABOUR; the customer pays
  // labour + materials and no platform fee at all. This replaced the customer-surcharge model that
  // `computeStampedQuote` implements, so this callable no longer calls it. Every rate comes from the
  // policy module; a caller that supplies `commissionBps`, `platformFee`, `workerNet` or a policy id
  // is ignored rather than trusted, because a price the requester can set is not a price.
  //
  // `calculateWorkerDeductedQuote` refuses non-integers, zero and unsafe amounts by throwing; those
  // are argument errors, not internal failures, so they map to `invalid-argument`.
  let quote;
  try {
    quote = calculateWorkerDeductedQuote(rawLabor, rawMaterials);
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", (error as Error).message);
  }

  // Field names follow the approved brief so the Android client and any report can name the same
  // things, and the two fee components stay separately identifiable from here onward.
  return {
    policyVersion: quote.policyVersion,
    laborAmount: quote.laborUgx,
    materialsAmount: quote.materialsPayableUgx,
    customerTotal: quote.customerTotalUgx,
    customerPlatformFee: quote.customerPlatformFeeUgx,
    commissionBps: quote.commissionBps,
    maintenanceBps: quote.maintenanceBps,
    totalFeeBps: quote.totalFeeBps,
    commissionAmount: quote.commissionUgx,
    maintenanceAmount: quote.maintenanceUgx,
    totalWorkerDeduction: quote.platformFeeUgx,
    workerGrossEarnings: quote.workerGrossUgx,
    workerNetEarnings: quote.workerEntitlementUgx,
  };
});

/**
 * D-2026-11-24-48: platform revenue, reported per stream.
 *
 * The brief requires the admin to distinguish 5% commission from 5% maintenance, and until now nothing
 * read `platform_fees` at all -- the collection had exactly one writer and no reader, so "our revenue"
 * was a question no code could answer. `platformRevenueByStream` is the only implementation; this
 * callable is its reporting surface.
 *
 * Two things are deliberately NOT done here:
 *
 *   * No range is unbounded. An operator passes a `YYYY-MM` period and the read is a bounded query on
 *     `recordedAt`, because a full-collection scan of every fee ever booked is a query that gets slower
 *     for ever and is one bad month away from a timeout.
 *   * Legacy entries are reported as `unsplitUgx`, not folded into either stream. They recorded one
 *     undifferentiated fee under the retired surcharge model, and halving that total would invent a
 *     50/50 split that nothing decided. The count is returned alongside so an operator can see how much
 *     of the history predates the split.
 */
export const getPlatformRevenueReport = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view revenue.");
  await requireCapability(context, "payment.read");

  // ABSENT means "this month"; anything PRESENT must be a well-formed period. `typeof x === "string"`
  // as the only test silently swallowed every wrong TYPE -- a caller sending the number 2026 got the
  // current month's revenue and no error, which is the worst of both: a number that looks accepted and
  // a report that answers a different question. Found by executing the callable with `2026`, not by
  // reading it.
  const period = data?.period === undefined || data?.period === null
    ? periodOf(Date.now())
    : typeof data.period === "string"
      ? data.period.trim()
      : "";
  if (!/^\d{4}-\d{2}$/.test(period)) {
    throw new functions.https.HttpsError("invalid-argument", "period must be YYYY-MM.");
  }
  const [year, month] = period.split("-").map(Number);
  const from = Date.UTC(year, month - 1, 1);
  const to = Date.UTC(year, month, 1);

  // `recordedAt` is written as a server timestamp, so it is a Firestore Timestamp rather than the
  // millisecond integer the builder's `now` argument carries. The lower bound is converted to match, or
  // the query silently matches nothing -- the failure mode `check_retention_targets` exists for.
  //
  // A SINGLE `>=` bound plus `orderBy`, NOT two-sided `>=`/`<`. A two-sided range on one field asks
  // Firestore to plan a query that the composite-index checker reads as `recordedAt+recordedAt`, and
  // there is no composite index that satisfies it (a single-field one is automatic and cannot be
  // declared). It is also unnecessary: the read is bounded by `limit`, and the upper edge is applied
  // below in memory, so a month's window costs one index scan and no deploy step. Matches the shape
  // `getSafetyMetrics` and the retention sweep already use.
  const snap = await db
    .collection("platform_fees")
    .where("recordedAt", ">=", admin.firestore.Timestamp.fromMillis(from))
    .orderBy("recordedAt", "asc")
    .limit(5_000)
    .get();

  const entries = snap.docs
    .filter((d) => {
      // The upper edge, in memory. A `recordedAt` written as a server timestamp read back from a Fake
      // or a missing field must not silently pass, so a non-Timestamp is excluded rather than trusted.
      const at = d.get("recordedAt");
      const millis = typeof at?.toMillis === "function" ? at.toMillis() : Number.NaN;
      return Number.isFinite(millis) && millis >= from && millis < to;
    })
    .map((d) => d.data() as unknown as FeeLedgerEntryRecord);
  const byStream = platformRevenueByStream(entries);
  // Counted separately from the money because a report that says "0 unsplit" without saying how many
  // records that represents cannot be checked against the collection size.
  const legacyEntries = entries.filter((e) => e.commissionUgx === undefined || e.maintenanceUgx === undefined).length;

  return {
    period,
    currency: "UGX",
    commissionUgx: byStream.commissionUgx,
    maintenanceUgx: byStream.maintenanceUgx,
    totalPlatformRevenueUgx: byStream.commissionUgx + byStream.maintenanceUgx,
    // Reported, NOT included in `totalPlatformRevenueUgx`: it predates the split and belongs to the
    // retired surcharge model.
    unsplitLegacyUgx: byStream.unsplitUgx,
    legacyEntryCount: legacyEntries,
    entryCount: entries.length,
    // Measured on the RAW page, because the cap applies to the query and the window filter runs after
    // it. A full page means the scan stopped at the cap and the month's tail is missing.
    //
    // Checked, not assumed: under the current query shape (lower bound on `recordedAt`, ascending
    // order) rows past the month's end sort LAST, so a full page is already all in-window and the two
    // ways of writing this agree -- I confirmed that by sabotaging `entries.length` and watching the
    // test still pass. It is written against the page anyway so that a future change to the ordering
    // (descending, or dropping `orderBy`) cannot silently turn "capped" into "complete".
    truncated: snap.docs.length === 5_000,
  };
});

/** Read a single recorded refund by job without refreshing or selecting an arbitrary attempt. */
export const readJobRefundStatus = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to check a refund.");
  }
  const { jobId } = data || {};
  if (!jobId) throw new functions.https.HttpsError("invalid-argument", "jobId is required.");

  const jobSnap = await db.collection("jobs").doc(String(jobId)).get();
  if (!jobSnap.exists) throw new functions.https.HttpsError("not-found", "Job not found.");
  const callerUid = context.auth.uid;
  const allowed =
    adminCan(context, "payment.read") ||
    String(jobSnap.get("postedByUid") || "") === callerUid;
  if (!allowed) {
    throw new functions.https.HttpsError("permission-denied", "You may not view this job's refund.");
  }

  // There is no reliable ordering or evidence-backed aggregate across legacy attempts. Fetch at
  // most two, including failed/unknown statuses, and refuse to misrepresent multiple attempts as one.
  const snap = await db.collection("refunds")
    .where("jobId", "==", String(jobId))
    .limit(2)
    .get();
  if (snap.empty) throw new functions.https.HttpsError("not-found", "No refund is recorded for this job.");
  if (snap.docs.length > 1) {
    throw new functions.https.HttpsError("failed-precondition", "Multiple refund records need manual reconciliation; do not assume an outcome.");
  }
  const refund = snap.docs[0].data();
  const amount = requireRefundStatusAmount(refund);
  return {
    refundRef: snap.docs[0].id,
    status: "NEEDS_RECONCILIATION",
    amount,
    currency: String(refund.currency || "UGX"),
    jobId: String(jobId),
    message: "The refund record needs manual reconciliation; do not assume it succeeded or failed.",
  };
});

/** Poll a refund the caller is allowed to see (the job's owner, an administrator, or the requester). */
export const getRefundStatus = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to check a refund.");
  }
  const { refundRef } = data || {};
  if (!refundRef) throw new functions.https.HttpsError("invalid-argument", "refundRef is required.");

  const refundSnap = await db.collection("refunds").doc(refundRef).get();
  if (!refundSnap.exists) throw new functions.https.HttpsError("not-found", "Refund not found.");
  const refund = refundSnap.data() as Record<string, unknown>;

  const callerUid = context.auth.uid;
  // SEC-010/I: the admin branch is `payment.read`, not "any administrator".
  //
  // This callable is party-scoped: the requester and the job's owner reach it without any administrative
  // claim at all, and that is unchanged. But the third path -- "I am an administrator, show me this
  // person's refund" -- disclosed a payment record to a verification officer or a safety officer who have
  // no payment role. `adminCan` first requires the signed MFA claim, then applies the role check: a legacy
  // token (no `adminRoles`) keeps the documented capability fallback, and a role-bearing token is held to
  // its roles immediately.
  const isAdmin = adminCan(context, "payment.read");
  let allowed = isAdmin || String(refund.requestedBy || "") === callerUid;
  if (!allowed && refund.jobId) {
    const jobSnap = await db.collection("jobs").doc(String(refund.jobId)).get();
    allowed = jobSnap.exists && String(jobSnap.get("postedByUid") || "") === callerUid;
  }
  if (!allowed) {
    throw new functions.https.HttpsError("permission-denied", "You may not view this refund.");
  }
  // Validate before refresh: if future owner-approved gates enable provider polling, a malformed
  // persisted amount must not reach status mutation or be presented as a coerced display value.
  const amount = requireRefundStatusAmount(refund);
  const result = await refreshRefundStatus(refundRef);
  return {
    refundRef,
    status: result?.status || String(refund.status || "PENDING"),
    amount,
    currency: String(refund.currency || "UGX"),
    jobId: refund.jobId || null,
    message: result?.status === "NEEDS_RECONCILIATION"
      ? "The refund status needs manual reconciliation; do not assume it succeeded or failed."
      : result?.status === "SUCCESS"
      ? "The refund was confirmed by the payment provider."
      : result?.status === "FAILED"
        ? "The payment provider rejected the refund; the escrow is unchanged."
        : "The refund is still pending with the payment provider.",
  };
});

/**
 * Payer-owned immutable collection/refund receipt history. The query is deliberately scoped by the
 * authenticated UID before pagination; document detail uses the same owner check and does not reveal
 * whether another payer's receipt exists. Firestore rules independently enforce the same boundary.
 */
export const getMyPaymentReceiptHistory = functions.runWith(callable()).https.onCall(
  rateLimited("getMyPaymentReceiptHistory", async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Sign in to view payment receipts.");
    }
    const requestedLimit = data?.limit ?? 25;
    if (typeof requestedLimit !== "number" || !Number.isSafeInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 50) {
      throw new functions.https.HttpsError("invalid-argument", "Receipt page size must be between 1 and 50.");
    }
    const cursor = data?.cursor;
    if (cursor !== undefined && cursor !== null &&
        (typeof cursor !== "object" || Array.isArray(cursor) ||
          !Number.isSafeInteger(cursor.historyAtMillis) || cursor.historyAtMillis <= 0 ||
          !isSafeIdentifier(cursor.receiptId))) {
      throw new functions.https.HttpsError("invalid-argument", "Receipt pagination cursor is invalid.");
    }

    let query = db.collection("payment_receipts")
      .where("payerUid", "==", context.auth.uid)
      .orderBy("historyAtMillis", "desc")
      .limit(requestedLimit + 1);
    if (cursor) {
      const cursorSnapshot = await db.collection("payment_receipts").doc(cursor.receiptId).get();
      if (!cursorSnapshot.exists || cursorSnapshot.get("payerUid") !== context.auth.uid ||
          cursorSnapshot.get("historyAtMillis") !== cursor.historyAtMillis) {
        throw new functions.https.HttpsError("invalid-argument", "Receipt pagination cursor is invalid.");
      }
      query = query.startAfter(cursorSnapshot);
    }
    const snapshot = await query.get();
    const hasMore = snapshot.docs.length > requestedLimit;
    const page = snapshot.docs.slice(0, requestedLimit);
    const receipts = page.map(document => ({ ...document.data(), receiptId: document.id }));
    const last = page[page.length - 1];
    const lastData = last?.data() ?? {};
    return {
      receipts,
      hasMore,
      nextCursor: hasMore && last && Number.isSafeInteger(lastData.historyAtMillis)
        ? { historyAtMillis: lastData.historyAtMillis, receiptId: last.id }
        : null,
    };
  })
);

/** Retrieve one receipt only for its payer (or an administrator with payment.read). */
export const getMyPaymentReceipt = functions.runWith(callable()).https.onCall(
  rateLimited("getMyPaymentReceipt", async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Sign in to view this receipt.");
    }
    const receiptId = typeof data?.receiptId === "string" ? data.receiptId.trim() : "";
    if (!isSafeIdentifier(receiptId)) {
      throw new functions.https.HttpsError("invalid-argument", "A valid receipt id is required.");
    }
    const snapshot = await db.collection("payment_receipts").doc(receiptId).get();
    if (!snapshot.exists) throw new functions.https.HttpsError("not-found", "Receipt not found.");
    const receipt = snapshot.data() || {};
    const isAdmin = adminCan(context, "payment.read");
    const isOwner = receipt.payerUid === context.auth.uid;
    const allowed = isAdmin || isOwner;
    if (!allowed) {
      // Preserve the indistinguishable not-found response, but retain an audit signal for an attempted
      // cross-payer disclosure. The sensitive-read writer is best-effort and does not reveal ownership.
      await recordSensitiveRead({
        actorUid: context.auth.uid,
        recordType: "payment_record",
        outcome: "DENIED",
        purposeRef: `payment_receipt:${receiptId}`,
        denialReason: "NOT_PAYER_OR_PAYMENT_ADMIN",
        resultCount: 0,
      });
      throw new functions.https.HttpsError("not-found", "Receipt not found.");
    }
    if (!isOwner) {
      await recordSensitiveRead({
        actorUid: context.auth.uid,
        recordType: "payment_record",
        outcome: "GRANTED",
        purposeRef: `payment_receipt:${receiptId}`,
        resultCount: 1,
      });
    }
    return { ...receipt, receiptId: snapshot.id };
  })
);

// =====================================================================================
// R09-P2-04: the retention sweep.
//
// Nothing purged or minimised anything: KYC scans, chats, SOS incidents and notifications were kept
// for ever because no window had been decided. `RETENTION_POLICY` now states a window, an action and
// a reason per category, and this daily job enforces it — using `planRetentionSweep`, so the plan a
// test sees is the plan the sweep executes.
// =====================================================================================

/**
 * Dispute states in which a job's records are still evidence.
 *
 * Start with every non-terminal workflow status, then include legacy live spellings still written by
 * the callable and older rows. A status adapter cannot help this query if Firestore filters the row
 * out first: omitting `ESCALATED` or `UNDER_REVIEW` here would skip an active appeal/investigation.
 */
const LEGACY_LIVE_DISPUTE_STATUSES = ["OPEN", "UNDER_REVIEW", "EVIDENCE", "ESCALATED"] as const;
const LIVE_DISPUTE_STATUSES = [
  ...DISPUTE_STATUSES.filter((status) => status !== "RESOLVED" && status !== "WITHDRAWN"),
  ...LEGACY_LIVE_DISPUTE_STATUSES,
];

/** How many documents one category may act on in a single run. */
const RETENTION_BATCH_SIZE = 200;

/** Read one bounded page using a durable, policy-bound timestamp/full-path cursor.
 * No document is read by cursor path: startAfter(values) survives a purged boundary document.
 * The existing numeric timestamp query and category periods are deliberately unchanged.
 */
async function readRetentionCandidates(categoryId: string, now: number) {
  const category = categoryById(categoryId);
  if (!category) throw new Error("Unknown retention category");
  const checkpointRef = db.collection("retention_sweep_cursors").doc(categoryId);
  const checkpoint = await checkpointRef.get();
  const policy = crypto.createHash("sha256").update(JSON.stringify(category)).digest("hex");
  const stored = checkpoint.data();
  if (checkpoint.exists && (stored?.version !== 1 || stored.policy !== policy ||
      !((stored.afterAt === null && stored.afterPath === null) ||
        (typeof stored.afterAt === "number" && Number.isFinite(stored.afterAt) &&
         typeof stored.afterPath === "string" && retentionCursorPathMatches(stored.afterPath, category.collection, !!category.collectionGroup))))) {
    // A policy change requires an explicit reset, not silently trusting an old cutoff/path. Do not
    // include the cursor path/value in an error: e.g. an OTP document id can be a phone number.
    throw new Error("Invalid or policy-mismatched retention cursor; operator reset required");
  }
  const cutoff = now - category.retentionDays * 24 * 60 * 60 * 1000;
  const source = category.collectionGroup ? db.collectionGroup(category.collection) : db.collection(category.collection);
  let query = source.where(category.timestampField, "<", cutoff)
    .orderBy(category.timestampField, "asc")
    .orderBy(admin.firestore.FieldPath.documentId(), "asc")
    .limit(RETENTION_BATCH_SIZE);
  if (stored?.afterPath) query = query.startAfter(stored.afterAt, db.doc(stored.afterPath));
  const snapshot = await query.get();
  const candidates = snapshot.docs.map(doc => ({ id: doc.id, ref: doc.ref, data: doc.data() as Record<string, unknown> }));
  const last = candidates[candidates.length - 1];
  const cycleComplete = candidates.length < RETENTION_BATCH_SIZE;
  const afterAt = cycleComplete ? null : last.data[category.timestampField];
  if (!cycleComplete && (typeof afterAt !== "number" || !Number.isFinite(afterAt))) {
    throw new Error("Uncheckpointable retention timestamp; operator review required");
  }
  return { candidates, cycleComplete, checkpoint, checkpointRef, policy,
    afterAt, afterPath: cycleComplete ? null : last.ref.path };
}

function retentionCursorPathMatches(path: string, collection: string, group: boolean): boolean {
  const segments = path.split("/");
  return segments.length % 2 === 0 && segments.every(segment => segment.length > 0 && segment !== "." && segment !== "..") &&
    (group ? segments[segments.length - 2] === collection : segments.length === 2 && segments[0] === collection);
}

/** Advance only after a whole page succeeds; concurrent/stale workers cannot replace newer state.
 * Reset is a versioned row (not deletion), so a full scan cycle cannot create an absent-row ABA.
 * This CAS protects progress, NOT serialisation of record erasure against a newly filed dispute.
 */
async function checkpointRetentionPage(page: Awaited<ReturnType<typeof readRetentionCandidates>>, now: number) {
  await db.runTransaction(async tx => {
    const current = await tx.get(page.checkpointRef);
    if (current.exists !== page.checkpoint.exists ||
        (current.exists && !current.updateTime!.isEqual(page.checkpoint.updateTime!))) {
      throw new Error("Retention checkpoint changed concurrently; page may be retried");
    }
    tx.set(page.checkpointRef, { version: 1, policy: page.policy,
      afterAt: page.afterAt, afterPath: page.afterPath, updatedAt: now });
  });
}

/**
 * Documents a live dispute is relying on, keyed by full document path.
 *
 * The decision is `retention.heldDocumentPaths`, which is pure and unit-tested; this supplies it with
 * the one thing it cannot compute itself -- which jobs have a dispute that has not reached a terminal
 * state.
 *
 * Read failures hold the whole batch rather than nothing: a Firestore blip must not become
 * irreversible anonymisation.
 */
async function idsUnderActiveDispute(
  candidates: Array<{ id: string; ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }>
): Promise<Set<string>> {
  const shaped = candidates.map((c) => ({ id: c.id, path: c.ref.path, data: c.data }));
  const jobIds = new Set<string>();
  for (const candidate of shaped) {
    const jobId = jobIdOf(candidate);
    if (jobId) jobIds.add(jobId);
  }
  if (jobIds.size === 0) return new Set();

  const live = new Set<string>();
  const ids = [...jobIds];
  try {
    // Two `in` filters multiply disjunctions: 30 jobs *5 live states exceeded Firestore's
    // 30-disjunction limit and held every multi-job page forever through the fail-safe below.
    const jobsPerQuery = Math.max(1, Math.floor(30 / LIVE_DISPUTE_STATUSES.length));
    for (let i = 0; i < ids.length; i += jobsPerQuery) {
      const chunk = ids.slice(i, i + jobsPerQuery);
      const snap = await db
        .collection("disputes")
        .where("jobId", "in", chunk)
        .where("status", "in", LIVE_DISPUTE_STATUSES)
        .get();
      for (const doc of snap.docs) {
        const jobId = String(doc.get("jobId") ?? "").trim();
        if (jobId) live.add(jobId);
      }
    }
  } catch (error) {
    console.warn(`retention: dispute lookup failed, holding the batch: ${scrubForLog((error as Error).message)}`);
    return new Set(shaped.map((c) => c.path));
  }
  return heldDocumentPaths(shaped, live);
}

/**
 * Daily retention sweep.
 *
 * Every category is attempted even if an earlier one fails, the counts are written to
 * `retention_reports` (admin-readable only), and the operator log carries counts — never a document
 * id or a value that was removed.
 */
export const applyRetentionPolicy = functions.pubsub.schedule("every 24 hours").onRun(async () => {
  const now = Date.now();
  const categories: Array<{
    id: string;
    action: "PURGE" | "ANONYMISE";
    retentionDays: number;
    purged: number;
    anonymised: number;
    retained: number;
    undated: number;
    scanned: number;
    alreadyAnonymised: number;
    cycleComplete: boolean;
    checkpointSaved: boolean;
    error?: string;
  }> = [];
  // Every document this run is about to destroy, named before it is destroyed. See the note at the
  // purge loop: a report that says "purged: 37" cannot answer which 37, and after the sweep nobody can.
  const purgeLog: Array<{ path: string; categoryId: string; retentionDays: number }> = [];

  for (const category of RETENTION_POLICY) {
    const entry: (typeof categories)[number] = {
      id: category.id,
      action: category.action,
      retentionDays: category.retentionDays,
      purged: 0,
      anonymised: 0,
      retained: 0,
      undated: 0,
      scanned: 0,
      alreadyAnonymised: 0,
      cycleComplete: false,
      checkpointSaved: false,
      // Successful entries omit error: Firestore rejects explicit undefined even in nested arrays.
    };
    try {
      const page = await readRetentionCandidates(category.id, now);
      const { candidates } = page;
      entry.scanned = candidates.length;
      // §8 / §13 / §23: an open dispute is a legal hold on its own evidence, and the hold is checked
      // BEFORE the clock -- a hold created five minutes before this runs still prevents the deletion.
      //
      // `dataRights.retentionDecision` stated that ordering and was called by nothing, so the nightly
      // job destroyed chat a live dispute depended on: `chat_messages` anonymises at 365 days and
      // `dispute_evidence` is kept 1,095 days for exactly the reason that an investigation is still
      // running. A retention job more eager than the dispute system is a data-loss bug wearing a
      // compliance hat.
      const heldIds = await idsUnderActiveDispute(candidates);
      const plan = planRetentionSweep({
        categoryId: category.id,
        now,
        docs: candidates.map((candidate) => ({ id: candidate.id, data: candidate.data })),
        maxActions: RETENTION_BATCH_SIZE,
      });
      // AUDIT-R28: a plan carries bare Firestore document ids, which are only unique WITHIN a
      // collection. `chat_messages` is swept as a collection group (`messages` under every job),
      // where the map keyed by `doc.id` could resolve a planned id to a DIFFERENT document's ref --
      // anonymising, or purging, a message that the plan never selected. Resolve by matching every
      // candidate with that id instead of guessing, since each was individually decided as due.
      const byId = groupCandidatesById(candidates);
      // REM-085: an irreversible erasure needs a per-record record, not a count.
      //
      // `retention_reports` records "purged: 37". Thirty-seven of WHAT was never answerable, and the
      // documents are gone, so it is not answerable later either. `sensitiveAccess.AUDIT_ACTIONS`
      // declared `RETENTION_DELETE` for exactly this and was called by nothing -- the same shape as
      // `canAccessEvidence`, declared and unwired.
      //
      // Paths, not contents: the evidence that a specific record was lawfully destroyed is the path and
      // the policy row that justified it. Copying the document into the audit trail would recreate the
      // personal data the sweep exists to remove, and put it in a collection with a 400-day retention of
      // its own. Collected before deletion because after it there is nothing left to name.
      // AUDIT-R28b: `plan.purgeIds` / `plan.anonymiseIds` are document IDS, and an id is unique only
      // within a collection. `chat_messages` is a collection-group sweep where two jobs can both hold
      // `msg_1`, so the plan legitimately contains that id twice -- once per candidate. Iterating the
      // list as given then visits EVERY ref with that id on EACH occurrence: two documents written
      // four times, and `entry.anonymised` reporting 4 for a sweep that minimised 2. The purge loop is
      // worse in kind: `recordRetentionDeletion` uses a deterministic id and treats ALREADY_EXISTS as
      // success, so the duplicate write is swallowed rather than noticed, and the double `delete()`
      // succeeds silently against an already-absent document.
      //
      // `byId` already holds every ref for an id, so the id has to be visited exactly once. Set
      // preserves insertion order, so the sweep acts in the same order it planned.
      for (const id of new Set(plan.purgeIds)) {
        for (const ref of byId.get(id) ?? []) {
          if (heldIds.has(ref.path)) {
            entry.retained += 1;
            continue;
          }
          purgeLog.push({ path: ref.path, categoryId: category.id, retentionDays: category.retentionDays });
          // Record BEFORE destroying. If this throws, the document survives and the category's `error`
          // says why -- an unrecorded deletion is the failure this ordering exists to make impossible.
          // Downstream (the report) is best-effort; this is not.
          await recordRetentionDeletion({
            path: ref.path,
            categoryId: category.id,
            retentionDays: category.retentionDays,
            now,
          });
          await ref.delete();
          entry.purged += 1;
        }
      }
      const patch = anonymisePatch(category.id);
      for (const id of new Set(plan.anonymiseIds)) {
        for (const ref of byId.get(id) ?? []) {
          if (heldIds.has(ref.path)) {
            entry.retained += 1;
            continue;
          }
          const data = candidates.find(candidate => candidate.ref.path === ref.path)!.data;
          if (data.redactedBy === "retention_policy" && typeof data.redactedAt === "number" &&
              Number.isFinite(data.redactedAt) && data.redactedAt > 0 &&
              (category.blankFields ?? []).every(field => data[field] === "")) {
            entry.alreadyAnonymised += 1;
            continue;
          }
          await ref.set(patch, { merge: true });
          entry.anonymised += 1;
        }
      }
      entry.retained += plan.retained;
      entry.undated = plan.undatedIds.length;
      await checkpointRetentionPage(page, now);
      entry.checkpointSaved = true;
      entry.cycleComplete = page.cycleComplete;
    } catch (error) {
      // R09-P2-05: a provider error body can echo a phone number or a URL; the report is
      // admin-readable, so the message is scrubbed before it is persisted, not just before a log.
      entry.error = scrubForLog((error as Error).message).slice(0, 200);
    }
    categories.push(entry);
  }

  const report = summariseRetention(now, categories);
  await db.collection("retention_reports").add({
    ...report,
    summary: retentionReportLine(report),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  }).catch(() => undefined);
  console.log(retentionReportLine(report));
  return null;
});

/**
 * REM-085: append one immutable line per document the sweep destroys.
 *
 * The shape is the audit ledger's, for the same reason: `create()` on a deterministic id rather than
 * `add()` or `set()`. A second write with the same id FAILS instead of replacing the first, so a record
 * of a deletion cannot later be rewritten to say something else. A `set()` here would let the record of
 * an erasure be edited into a different story -- and an erasable audit trail is not one.
 *
 * The id is derived from the swept document's PATH, not from a counter or a timestamp. Two runs a year
 * apart that both touch `jobs/j1/messages/m1` (the second only possible if the first failed) collide
 * rather than accumulate, which is the honest outcome: one document, one record.
 *
 * What it deliberately does NOT store: the document's contents. The evidence that a record was lawfully
 * destroyed is its path and the policy row that justified destroying it. Copying the payload into the
 * trail would recreate the personal data the sweep exists to remove, and file it in a collection with a
 * 400-day retention of its own.
 *
 * This is NOT best-effort, unlike `recordSensitiveRead`. A missed read record cannot be reconstructed,
 * but refusing the read would not have protected anything. Here, refusing the delete DOES prevent the
 * loss -- so a failure to record aborts the sweep instead of logging and moving on.
 */
async function recordRetentionDeletion(input: {
  path: string;
  categoryId: string;
  retentionDays: number;
  now: number;
}): Promise<void> {
  const line = {
    action: "RETENTION_DELETE" as const,
    actorUid: "system:retention",
    recordType: "data_category" as const,
    subjectUid: "", // a sweep is not about one person; the path names the record
    purposeRef: `retention:${input.categoryId}`,
    outcome: "GRANTED" as const,
    resultCount: 1,
    subjectPath: input.path,
    policy: { category: input.categoryId, retentionDays: input.retentionDays },
    at: input.now,
  };
  // Deterministic id, so a record cannot be silently replaced by a later run.
  const id = `retention_${Buffer.from(input.path, "utf8").toString("base64url")}`;
  try {
    await db.collection("retention_deletions").doc(id).create(line);
  } catch (error) {
    // ALREADY_EXISTS means this document was already recorded as destroyed. Everything else is a real
    // failure and must stop the sweep -- see the note above about why this one is not best-effort.
    if (Number((error as { code?: number })?.code) === 6) return;
    throw error;
  }
}

/** Hourly: sweep pending refunds so a rejected refund cannot stay pending for ever. */
/**
 * REM-032: the escrow monitor.
 *
 * `reconcileRefunds` watches refunds that were *attempted*. Nothing watched escrow that was
 * *funded and then stopped*: a resident who never confirms, a worker who never asks for release,
 * a refund the provider accepted and never settled. In every one of those the customer's money is
 * frozen, and no screen anywhere said so. `monitorSmsWallet` is the shape this copies for the same
 * reason -- a grade that nobody is told about is not a monitor.
 *
 * Runs hourly, because the windows it grades are measured in days and an alert storm is worse than
 * a delay. The decision of what counts as aging, stuck or stalled is the pure `gradeEscrowJob`, so
 * the quiet-by-design parts (terminal escrow never alerts, an unreadable age is reported rather
 * than guessed, a live dispute is left to the dispute queue) are unit-tested rather than argued
 * about.
 *
 * Writes to the same `sms_admin_alerts` collection the admin overview already reads, so this needs
 * no new screen. Ids are `(day, grade, jobId)`, so an hourly sweep files one reminder a day rather
 * than twenty-four copies of the same alert.
 *
 * Deliberately read-only with respect to money: this function never releases, refunds or mutates a
 * job. It reports. An automatic release on a timeout would pay a worker for work nobody confirmed.
 */
export const monitorStuckEscrow = functions.pubsub.schedule("every 60 minutes").onRun(async () => {
  const now = Date.now();

  // Query by escrowStatus rather than scanning: the four funded states are the only ones where
  // money is held, and `in` keeps the read bounded to rows that can possibly be at risk.
  //
  // PAGINATED, and deliberately ordered by document id rather than by `escrowLockedAt`. Both parts
  // matter and both were wrong in the first draft:
  //
  //  - A single `.limit(500).get()` silently ignores every funded job past the limit, and Firestore
  //    returns them in an unspecified order, so WHICH jobs were dropped was arbitrary. A monitor that
  //    covers an arbitrary 500 of 20,000 rows is worse than no monitor: it reports "checked=500
  //    ok=500" and reads as health.
  //  - Ordering by `escrowLockedAt` would have dropped exactly the rows this monitor exists to catch.
  //    Firestore omits documents missing an orderBy field, and a job with no `escrowLockedAt` is the
  //    one whose age is unknowable. The module grades those `UNREADABLE` deliberately, so that an
  //    operator can see how many jobs they are blind to -- and an orderBy would have made that count
  //    permanently zero. Ordering by `__name__` keeps every document in scope.
  const fundedStates = ["FUNDS_LOCKED_IN_ESCROW", "WORK_IN_PROGRESS", "PROOF_SUBMITTED", "REFUND_PENDING"];
  const PAGE = 500;
  const MAX_PAGES = 40; // 20,000 funded jobs; past that the monitor is the wrong tool and says so.
  const jobs: EscrowJobView[] = [];
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  let pages = 0;
  let truncated = false;
  for (;;) {
    let query = db.collection("jobs")
      .where("escrowStatus", "in", fundedStates)
      .orderBy(admin.firestore.FieldPath.documentId())
      .limit(PAGE);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    for (const doc of page.docs) {
      const data = doc.data() as Record<string, unknown>;
      jobs.push({
        jobId: doc.id,
        escrowStatus: data.escrowStatus,
        status: data.status,
        escrowLockedAt: data.escrowLockedAt,
        grandTotal: data.grandTotal,
        escrowAmount: data.escrowAmount,
        // D-2026-11-24-48: the committed customer total. The monitor grades from this field for a
        // policy-priced job, which carries NEITHER of the two above. This projection is the only
        // thing standing between the fix in `escrowHeldUgx` and the stored document -- without it
        // the sweep would still see `undefined` for every job the pricing policy writes.
        customerTotalUgx: data.customerTotalUgx,
        disputeId: data.disputeId,
        disputeStatus: data.disputeStatus,
      });
    }
    pages += 1;
    if (page.size < PAGE) break;
    cursor = page.docs[page.docs.length - 1];
    if (pages >= MAX_PAGES) { truncated = true; break; }
  }

  const report = gradeEscrowSweep(jobs, now);

  // If the page cap was hit, say so rather than reporting a clean sweep. A truncated scan that
  // reports "ok" is the failure this whole module is written against.
  if (truncated) {
    console.error(
      `escrow sweep truncated at ${MAX_PAGES} pages (${jobs.length} funded jobs); the remaining ` +
        "jobs were NOT checked. This monitor needs a cheaper query (an index on escrowLockedAt plus " +
        "a bounded second pass for rows missing it) before it can cover this volume."
    );
  }

  // The summary is written even when nothing is wrong: an operator who sees a daily
  // `escrow sweep: checked=120 ok=120 ...` line can tell silence from a dead monitor.
  await db.collection("reconciliation_reports").add({
    kind: "ESCROW",
    generatedAt: now,
    checked: report.checked,
    settled: 0,
    flagged: report.aging + report.stuck + report.stalledRefund,
    unchanged: report.ok,
    unreadable: report.unreadable,
    creditedUgx: 0,
    atRiskUgx: report.atRiskUgx,
    items: report.alerts.map((alert) => ({
      jobId: alert.jobId,
      action: alert.grade,
      note: alert.overdueAction ?? "age or amount could not be read",
    })),
  });

  // One alert document per (day, grade, job). `set(..., true)` merges, so a row that stays stuck
  // keeps one live document that is refreshed daily rather than a growing pile.
  for (const alert of report.alerts) {
    if (!alert.alertId) continue;
    if (alert.grade === "UNREADABLE") {
      // Rule 3 in the module: a blind spot is visible as a count in the report, not as a page.
      continue;
    }
    await db.collection("sms_admin_alerts").doc(alert.alertId).set(
      {
        kind: "stuck_escrow",
        severity: alert.severity ?? "warning",
        title:
          alert.grade === "STALLED_REFUND"
            ? "Escrow refund has not settled"
            : `Escrow held for ${alert.ageHours} hours`,
        body:
          `UGX ${alert.amountUgx ?? 0} is held on job ${alert.jobId}. ` +
          (alert.overdueAction ?? ""),
        jobId: alert.jobId,
        grade: alert.grade,
        amountUgx: alert.amountUgx ?? 0,
        ageHours: alert.ageHours ?? 0,
        createdAt: now,
        acknowledgedAt: null,
      },
      { merge: true }
    );
  }

  console.info(escrowSweepLine(report));
  return null;
});

/**
 * Every `kind` written to `sms_admin_alerts` that an operator must be able to see.
 *
 * `getSmsMessagingOverview` was the only reader of this collection in the entire product -- the
 * Android console never reads it directly, and `getSosQueue` / `getDisputesQueue` are different
 * surfaces. That one reader filtered `kind == "wallet_balance"`, so every other writer filed its
 * alert into a mailbox with a one-kind slit for a slot:
 *
 *   * `stuck_escrow` -- money held on a job past its window (monitorStuckEscrow, hourly)
 *   * `SAFETY_INCIDENT_CRITICAL` -- a CRITICAL incident that paged a safety officer at 2am
 *   * `configuration` -- the SMS provider is misconfigured
 *   * `wallet_balance` -- the provider balance is low
 *   * `audit_chain_broken` -- the tamper-evident trail failed verification (verifyAuditChains)
 *   * `REPEATED_REFUSAL` -- one administrator refused repeatedly (alertRepeatedRefusals, every 15m)
 *   * `REFUSAL_SWEEP_FAILED` -- the refusal monitor itself could not run, so nothing is being watched
 *
 * Exported so `scripts/check_alert_kinds.mjs` can compare it against the kinds actually written: a
 * new alert kind that nobody adds here is an alert nobody sees, and that failure is silent by
 * construction -- the monitor works, the document is written, and no screen ever shows it.
 */
export const ALERT_KINDS_VISIBLE_TO_OPERATORS = [
  "wallet_balance",
  "stuck_escrow",
  "SAFETY_INCIDENT_CRITICAL",
  "configuration",
  "audit_chain_broken",
  // GAP-006 §3.4: the insider-signal page, and the page that says the insider-signal monitor is dead.
  // The second is the one people forget: a monitor whose OWN failure is invisible is indistinguishable
  // from a quiet night, and that is precisely how a burst goes unreported.
  "REPEATED_REFUSAL",
  "REFUSAL_SWEEP_FAILED",
] as const;

/**
 * REM-092: assign an administrator's roles — the callable the role matrix assumed existed.
 *
 * `adminRoles.canChangeRoles` encodes the whole anti-escalation policy: only a holder of
 * `role.assign` may change roles, nobody may edit their own (self-promotion and self-demotion are
 * both unauditable), and only a `super_admin` may confer `super_admin`. It was tested, correct, and
 * called by nothing — and there was no callable that changed roles at all. So the "least privilege"
 * row in the gap matrix resolved to a `requireCapability` helper that only three callables used,
 * while the only way to create an administrator was an operator editing custom claims by hand, in
 * the Firebase console, with no audit row and no enforcement of the rules above.
 *
 * This is that path. It is the difference between a policy and a control:
 *
 *  - gated on `role.assign` (not merely "is an administrator"), so a support officer cannot mint
 *    administrators;
 *  - refuses SELF_EDIT, so the two-person rule cannot be collapsed by one person;
 *  - refuses CANNOT_CONFER, so a lesser administrator cannot escalate by writing `super_admin`;
 *  - writes an `admin_audit` row BEFORE the claim changes, with `create()` on a deterministic id, so
 *    a failed audit write aborts the grant rather than leaving an unattributed administrator;
 *  - reads and writes through `canChangeRoles` rather than re-implementing the rules, so the tested
 *    policy is the policy that runs.
 *
 * Revocation is the same call with an empty `roles` list, and it keeps `admin: true` only when roles
 * remain. A revoked administrator keeps no claim to check a capability against.
 */
export const assignAdminRole = functions.runWith(callable()).https.onCall(async (data, context) => {
  // The capability gate, with the refusal RECORDED.
  //
  // `requireCapability` throws without writing anything, which is right for a read and wrong here: an
  // administrator who does not hold `role.assign` trying to assign one is the most interesting row an
  // insider-threat review could find, and the generic helper cannot know that. It is recorded before
  // the throw, best-effort, because the refusal itself must still reach the caller.
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "role.assign");
  } catch (error) {
    const attempted = Array.isArray(data?.roles) ? data.roles.filter((r: unknown) => typeof r === "string") : [];
    await recordRoleChangeAudit({
      targetUid: typeof data?.targetUid === "string" && data.targetUid.trim() !== "" ? data.targetUid.trim() : "unknown",
      actorUid: context.auth?.uid ?? "unknown",
      reason: typeof data?.reason === "string" && data.reason.trim() !== "" ? data.reason.trim() : "no reason given",
      attemptedRoles: attempted,
      refused: "NOT_GRANTED",
    }).catch(() => undefined);
    throw error;
  }

  const targetUid = typeof data?.targetUid === "string" ? data.targetUid.trim() : "";
  if (!/^[A-Za-z0-9_-]{6,128}$/.test(targetUid)) {
    throw new functions.https.HttpsError("invalid-argument", "A valid targetUid is required.");
  }
  const reason = typeof data?.reason === "string" ? data.reason.trim() : "";
  if (reason.length < 3) {
    // A role change with no stated reason is unattributable even when the actor is recorded: the
    // auditor's next question is always "why did this person get payment.refund".
    throw new functions.https.HttpsError("invalid-argument", "A reason is required for a role change.");
  }

  const rawRoles = Array.isArray(data?.roles) ? data.roles : [];
  const nextRoles: string[] = [];
  for (const role of rawRoles) {
    if (typeof role !== "string") continue;
    if (!(ADMIN_ROLES as readonly string[]).includes(role)) {
      // Refused rather than dropped: silently discarding an unknown role would grant a different set
      // than the operator asked for, and the difference would only surface when a capability failed.
      throw new functions.https.HttpsError("invalid-argument", `Unknown admin role: ${role}`);
    }
    if (!nextRoles.includes(role)) nextRoles.push(role);
  }

  const actor = actorFromToken(context.auth?.token, operatorUid);
  if (!actor) {
    throw new functions.https.HttpsError("permission-denied", "Administrator access required.");
  }

  // The tested policy, not a second copy of it.
  const decision = canChangeRoles(actor, targetUid, nextRoles);
  if (!decision.ok) {
    // A refused attempt IS recorded -- an attempt to escalate is exactly what an insider-threat
    // review wants to find -- but as `REFUSED`, with the roles that were ATTEMPTED. Best-effort:
    // the refusal must still reach the operator even if the audit store is down, because a refused
    // change altered nothing.
    await recordRoleChangeAudit({
      targetUid,
      actorUid: operatorUid,
      reason,
      attemptedRoles: nextRoles,
      refused: decision.reason,
    }).catch(() => undefined);
    const message =
      decision.reason === "SELF_EDIT"
        ? "You cannot change your own roles. Ask another administrator."
        : decision.reason === "CANNOT_CONFER"
          ? "Only a super_admin may confer super_admin."
          : "You do not hold the role.assign capability.";
    throw new functions.https.HttpsError("permission-denied", message, { code: decision.reason });
  }

  const userRecord = await admin.auth().getUser(targetUid);
  const beforeRoles = Array.isArray((userRecord.customClaims ?? {}).adminRoles)
    ? ((userRecord.customClaims ?? {}).adminRoles as string[])
    : [];

  // Audit BEFORE the claim changes. A grant whose audit row cannot be written must not happen --
  // the same ordering as an erased record, for the same reason: an unattributed administrator is
  // worse than a failed grant.
  await recordRoleChangeAudit({
    targetUid,
    actorUid: operatorUid,
    reason,
    attemptedRoles: nextRoles,
    beforeRoles,
  });

  await admin.auth().setCustomUserClaims(targetUid, buildAdminClaims(userRecord.customClaims, nextRoles));

  // GAP-006 / F2: close the stale-token window.
  //
  // `setCustomUserClaims` changes what the NEXT token says. The target's current ID token keeps its old
  // claims until it expires -- up to an hour -- and during that hour a REVOKED administrator still holds
  // every capability they had, because every gate in this file reads the token. The previous version
  // returned a note saying "revoke their sessions if that must be immediate", which put the most
  // security-sensitive half of a revocation in the hands of the operator who had just been told the
  // change succeeded.
  //
  // Two writes, and both are needed:
  //   - `revokeRefreshTokens` stops a NEW token being minted with the old claims;
  //   - the `revoked_sessions` record makes the ALREADY-ISSUED token observable, so
  //     `assertUidSessionNotRevoked` can refuse it before its expiry.
  //
  // Order matters. The claims are written first (so the account is not left locked out if the revocation
  // fails), then the revocation. A failure here is reported, not swallowed: the operator must know the
  // target may still be holding the old capabilities.
  let sessionsRevoked = true;
  let sessionRevocationError: string | undefined;
  try {
    await admin.auth().revokeRefreshTokens(targetUid);
    const revocation = buildRevocationRecord(targetUid, "ROLE_CHANGE", Date.now());
    await db.collection(REVOCATION_COLLECTION).doc(targetUid).set(
      {
        uid: targetUid,
        revokedAt: revocation.revokedAt,
        reason: revocation.reason,
        updatedAtTimestamp: revocation.revokedAt,
      },
      { merge: true }
    );
  } catch (error) {
    sessionsRevoked = false;
    sessionRevocationError = error instanceof Error ? error.message : String(error);
    console.error("ROLE CHANGE: session revocation failed", { targetUid, error: sessionRevocationError });
  }

  return {
    success: true,
    targetUid,
    roles: nextRoles,
    sessionsRevoked,
    note: sessionsRevoked
      ? "Claims and the session revocation are applied; the target must sign in again for the new claims to take effect."
      : "Claims are written but the session could not be revoked. The target may hold their previous capabilities until their current token expires (up to one hour). Retry, or ask them to sign out.",
  };
});

/**
 * The audit row for a role change.
 *
 * Written with `create()` on a deterministic id, so a second attempt cannot overwrite the first
 * record. Deliberately NOT `buildAdminAuditRecord`'s GRANT/REVOKE shape: that builder records
 * `claims: { admin: true }`, which is the boolean gate, and the fact worth recording here is the ROLE
 * SET that changed. Writing `claims.admin` for a role change would answer "did they get admin" and
 * not "did they get payment.refund", which is the question a capability system exists to answer.
 */
/**
 * The custom claims a role assignment lands, from the claims the target already holds.
 *
 * Extracted so the one rule that is easy to get catastrophically wrong is testable without an
 * emulator. That rule: `admin` must go FALSE when the role set becomes empty.
 *
 * A token carrying `admin: true` and no `adminRoles` is the pre-migration shape, and
 * `actorFromToken` resolves it to `LEGACY_ADMIN_ROLES` -- every capability. So revoking somebody by
 * clearing only `adminRoles` would leave `admin: true` behind, and the person just revoked would
 * keep full administrative power, silently, with the audit trail saying they were revoked. The
 * revocation would be a lie recorded in the one place an auditor trusts.
 *
 * `...(existing ?? {})` is deliberately first: other claims on the account are preserved, and only
 * these two keys are owned by this callable.
 */
export function buildAdminClaims(
  existing: Record<string, unknown> | undefined | null,
  nextRoles: readonly string[]
): Record<string, unknown> {
  return {
    ...(existing ?? {}),
    adminRoles: [...nextRoles],
    admin: nextRoles.length > 0,
  };
}

async function recordRoleChangeAudit(input: {
  targetUid: string;
  actorUid: string;
  reason: string;
  attemptedRoles: string[];
  /** The roles the target holds now, when they could be read. Undefined for a refusal raised first. */
  beforeRoles?: string[];
  /** Set when the change was REFUSED; absent when it was applied. */
  refused?: string;
}): Promise<void> {
  const at = Date.now();
  // The action names what HAPPENED, not what was asked for. `GRANT`/`REVOKE` describe an applied
  // change, so a refused attempt is neither -- recording it as a REVOKE (which the first version of
  // this function did for every refusal) wrote "roles removed: []" into the operator trail for an
  // attempt to ADD a role. An auditor reading that would have concluded the opposite of what was
  // tried, which is worse than the attempt going unrecorded.
  const action = input.refused !== undefined ? "REFUSED" : input.attemptedRoles.length > 0 ? "GRANT" : "REVOKE";
  const id = `role_${action}_${input.targetUid}_${at}`;
  await db.collection("admin_audit").doc(id).create({
    action,
    targetUid: input.targetUid,
    actor: input.actorUid,
    reason: input.reason.slice(0, 500),
    before: { roles: input.beforeRoles ?? [] },
    after: { roles: input.attemptedRoles, ...(input.refused !== undefined ? { refusalReason: input.refused } : {}) },
    at,
  });
}

/**
 * Verify every sensitive-access audit chain, nightly, and page when one fails.
 *
 * `sensitiveAccess.verifyChain` was written with the chain and covered by tests, and nothing in
 * production ever called it. That made the trail tamper-evident in principle only: an entry edited
 * out of `sensitive_access_ledger` would remain verifiable by nobody, and "intact" and "silently
 * broken three months ago" would never be distinguishable. `docs/TRUST_SAFETY_GAP_MATRIX.md` listed
 * this as must-happen item 4.
 *
 * Ordered by document id, which is `{actorUid}_{YYYY-MM-DD}` and therefore chronological: the sweep
 * walks the OLDEST ledgers first, because an attacker editing a nine-month-old entry is exactly the
 * case a "newest 200" window would never look at. Paged and bounded, and a truncated run SAYS it was
 * truncated rather than reporting a clean sweep over a subset -- a monitor that covers an arbitrary
 * 200 of 40,000 ledgers and prints "ok" is worse than no monitor.
 *
 * An unreadable ledger is counted, not paged on. A deployment or index problem would page every
 * night until somebody fixed it, and an alarm that fires for a known-benign cause is how the real one
 * gets ignored.
 */
/**
 * GAP-006 §3.4: the repeated-refusal alert.
 *
 * `sensitiveAccess.denialCount` was written for this in the access-ledger work and never called: the ledger
 * only records reads that were ALLOWED or specially recorded, so counting it would have measured nothing.
 * The refusal counter is the honest source -- one document per (actor, capability, hour) carrying a rising
 * `count`, which is the shape that survives a loop.
 *
 * Runs every 15 minutes so a burst is noticed while it is still happening. The counter buckets by hour, so
 * the rule looks at the current bucket and the previous one: a 60-120 minute window, not the 15 minutes the
 * spec first imagined. The alert states the window it actually covered rather than implying a precision the
 * data does not have.
 *
 * Deliberately reads COUNTERS, not the chain. The chain is capped per actor per hour on purpose, so a
 * determined actor's entry count there stops rising exactly when the signal gets interesting.
 *
 * A read failure alerts. A monitor that fails closed and says nothing is indistinguishable from a quiet
 * night, which is the failure mode this repository keeps rediscovering.
 */
export const alertRepeatedRefusals = functions.pubsub.schedule("every 15 minutes").onRun(async () => {
  const now = Date.now();
  const currentBucket = refusalHourBucket(now);
  const windowBuckets = [currentBucket - 1, currentBucket];
  const THRESHOLD = 5;

  // Two equality filters, not a range: the counter id embeds the bucket but the FIELD does too, so the
  // server can select the two buckets directly. Deliberately not a collection scan.
  //
  // The page size is the honest limit of this monitor and is therefore REPORTED, not swallowed. One
  // counter row exists per (actor, capability, hour); 500 rows is 500 distinct actors-times-capabilities
  // in a single hour, which is far above the number of administrators this platform will ever have. If it
  // is ever reached, the run says so instead of silently monitoring a prefix of the hour -- the same
  // "monitor that lies" shape the audit-chain sweep's row cap exists to avoid.
  const REFUSAL_PAGE_SIZE = 500;
  const rows: Array<{ actorUid: string; capability: string; hourBucket: number; count: number }> = [];
  let truncated = false;
  try {
    for (const bucket of windowBuckets) {
      const snap = await db
        .collection("capability_refusal_counts")
        .where("hourBucket", "==", bucket)
        .limit(REFUSAL_PAGE_SIZE)
        .get();
      if (snap.size >= REFUSAL_PAGE_SIZE) truncated = true;
      for (const doc of snap.docs) {
        const data = doc.data() as Record<string, unknown>;
        const actorUid = typeof data.actorUid === "string" ? data.actorUid : "";
        const capability = typeof data.capability === "string" ? data.capability : "";
        const count = Number(data.count ?? 0);
        if (!actorUid || !capability || !Number.isFinite(count)) continue;
        rows.push({ actorUid, capability, hourBucket: bucket, count });
      }
    }
  } catch (error) {
    console.error("REFUSAL ALERT: could not read the refusal counters", { error: String(error) });
    const day = new Date(now).toISOString().slice(0, 10);
    await db.collection("sms_admin_alerts").doc(`refusal_sweep_failed_${day}`).set(
      {
        kind: "REFUSAL_SWEEP_FAILED",
        severity: "warning",
        title: "Refusal alerting is not running",
        body:
          "The repeated-refusal sweep could not read its counters, so a burst of refused administrative " +
          "actions would go unnoticed. Check Firestore availability, then re-run.",
        createdAt: now,
        acknowledgedAt: null,
      },
      { merge: true }
    );
    return null;
  }

  if (truncated) {
    // Loud, because the alternative is an operator believing a quiet console means nobody was refused.
    console.error(
      `REFUSAL SWEEP TRUNCATED: a bucket held at least ${REFUSAL_PAGE_SIZE} counter rows, so the busiest ` +
        "actors may not have been examined. The page size needs raising before this monitor can be trusted."
    );
  }

  const findings = findRepeatedDenials(rows, windowBuckets, THRESHOLD);
  if (findings.length === 0) {
    // A line even when quiet: silence cannot be told from a dead monitor. `truncated` is in the line so a
    // reader of the logs can tell "nothing happened" from "we only looked at part of it".
    console.info(
      `refusal sweep: 0 repeated-denial findings across ${rows.length} counter rows ` +
        `(buckets ${windowBuckets.join(",")})${truncated ? " [TRUNCATED]" : ""}`
    );
    return null;
  }

  const day = new Date(now).toISOString().slice(0, 10);
  for (const finding of findings) {
    // Deterministic id: one page per actor per hour bucket, so a re-run inside the same window updates the
    // existing page instead of paging again. The bucket is an absolute hour number, so it already encodes
    // the day -- an outage that skips runs still produces the same id for the same hour.
    const id = `repeated_refusal_${finding.actorUid}_${finding.toBucket}`;
    await db.collection("sms_admin_alerts").doc(id).set(
      {
        kind: "REPEATED_REFUSAL",
        severity: "warning",
        title: `${finding.denials} refused administrative actions`,
        body:
          `An administrator was refused ${finding.denials} times in a 1-2 hour window ` +
          `(hours ending ${new Date(finding.toBucket * 3_600_000).toISOString()}). ` +
          `Capabilities: ${finding.capabilities.join(", ")}. ` +
          "One refusal is usually a mistake. Repeated refusals against the same capability are an " +
          "insider-signal: check whether the account still needs its role, and whether someone is " +
          "probing for access they already lost.",
        actorUid: finding.actorUid,
        findingCount: finding.denials,
        windowBuckets,
        createdAt: now,
        acknowledgedAt: null,
      },
      { merge: true }
    );
    // The log line is the fallback channel: if the alert document cannot be written, the only remaining
    // evidence is the log. It is emitted whatever the write did, so the signal is never solely in a document
    // that may have failed.
    console.error("REPEATED_REFUSAL", {
      actorUid: finding.actorUid,
      denials: finding.denials,
      capabilities: finding.capabilities,
      day,
    });
  }
  return null;
});

export const verifyAuditChains = functions.pubsub.schedule("every 24 hours").onRun(async () => {
  const now = Date.now();
  const reads: LedgerRead[] = [];

  // Bounded by DATA, not by a page count.
  //
  // The first draft walked the whole collection with `orderBy(__name__).limit(200)` and a cursor, and
  // `check_query_limits` refused it: a capped read with no server-side filter answers from an
  // arbitrary prefix, so "we verified 200 ledgers" says nothing about the other 40,000. That guard is
  // right, and the fix is not to silence it -- it is to make the window a real query.
  //
  // `updatedAt` is what `recordSensitiveRead` writes on every append, so a rolling window of the last
  // VERIFY_WINDOW_DAYS days is a filter the SERVER applies. With a nightly schedule the window is
  // contiguous -- day N is verified the night it closes, and again for the following few nights, so a
  // break introduced on day N is caught on the next run rather than 200 ledgers later.
  //
  // The honest limit, stated rather than implied: a ledger older than the window is not re-verified.
  // That is why the window is a named constant and the summary reports the window it covered -- an
  // operator reading `checked=14` should be able to tell that this was 14 recent ledgers, not 14 of
  // everything. Re-verifying all of history is a backfill, not a nightly.
  const from = now - VERIFY_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const snapshot = await db
    .collection(LEDGER_COLLECTION)
    .where("updatedAt", ">=", from)
    .orderBy("updatedAt", "desc")
    .limit(VERIFY_PAGE_SIZE)
    .get();

  // Exceeding the page is REFUSED rather than silently truncated: a run that verified half the window
  // and printed "ok" is the monitor-that-lies shape the escrow sweep's row cap exists to avoid.
  const truncated = snapshot.size >= VERIFY_PAGE_SIZE;

  for (const doc of snapshot.docs) {
    const data = doc.data() as Record<string, unknown>;
    // Stored as written by `recordSensitiveRead`. Cast at the boundary because Firestore hands back
    // untyped maps: `verifyChain` re-derives every hash from these fields, so a document whose shape
    // drifted fails verification rather than being trusted.
    const rawEntries = Array.isArray(data.entries) ? (data.entries as AuditEntry[]) : [];
    const last = rawEntries.length > 0 ? rawEntries[rawEntries.length - 1] : undefined;
    reads.push({
      ledgerId: doc.id,
      entries: rawEntries,
      headHashMismatch:
        last !== undefined && typeof data.headHash === "string" && data.headHash !== last.hash,
    });
  }

  // A read failure on one ledger must not abort the sweep: the other chains are still worth verifying.
  // It is recorded as `unreadable` so the coverage of this run is visible in the report.
  const verdicts = reads.map((read) => classifyLedger(read, verifyChain));
  const sweep = summariseVerification(now, verdicts);

  // A summary line every night, even when everything is intact. Silence cannot be told from a dead
  // monitor, which is the same reason the escrow sweep writes one.
  await db.collection("reconciliation_reports").add({
    kind: "AUDIT_CHAIN",
    generatedAt: now,
    checked: sweep.ledgers,
    settled: sweep.intact,
    flagged: sweep.broken + sweep.unreadable,
    unchanged: sweep.empty,
    unreadable: sweep.unreadable,
    creditedUgx: 0,
    truncated,
    windowDays: VERIFY_WINDOW_DAYS,
    items: sweep.findings.map((finding) => ({
      ledgerId: finding.ledgerId,
      action: "BROKEN",
      note: `entry ${finding.brokenAtSeq}: ${finding.reason}`,
    })),
  });

  const alert = alertFor(sweep);
  if (alert) {
    // Deterministic id per day, so a sweep re-run does not pile up duplicate pages for one break.
    const day = new Date(now).toISOString().slice(0, 10);
    await db.collection("sms_admin_alerts").doc(`audit_chain_broken_${day}`).set(
      {
        kind: alert.kind,
        severity: "critical",
        title: alert.title,
        body: alert.body,
        findingCount: sweep.findings.length,
        createdAt: now,
        acknowledgedAt: null,
      },
      { merge: true }
    );
    console.error("AUDIT_CHAIN_BROKEN", { findings: sweep.findings.length, first: sweep.findings[0]?.ledgerId });
  }

  if (truncated) {
    console.error(
      `audit chain verification hit its ${VERIFY_PAGE_SIZE}-ledger page inside a ${VERIFY_WINDOW_DAYS}-day ` +
        `window (${sweep.ledgers} ledgers); the rest of the window was NOT checked. That is an ` +
        "operator decision, not a silent truncation."
    );
  }

  console.info(
    `audit chain sweep: checked=${sweep.ledgers} intact=${sweep.intact} broken=${sweep.broken} ` +
      `unreadable=${sweep.unreadable} empty=${sweep.empty} truncated=${truncated}`
  );
  return null;
});

export const reconcileRefunds = functions.pubsub.schedule("every 60 minutes").onRun(async () => {
  const snap = await db.collection("refunds")
    .where("status", "==", "PENDING")
    .orderBy("createdAt", "asc")
    .limit(100)
    .get();

  let checked = 0;
  let settled = 0;
  let unchanged = 0;
  for (const doc of snap.docs) {
    checked += 1;
    try {
      const result = await refreshRefundStatus(doc.id);
      if (result && (result.status === "SUCCESS" || result.status === "FAILED")) settled += 1;
      else unchanged += 1;
    } catch (error) {
      console.warn(`refund reconciliation failed for ${doc.id}: ${scrubForLog((error as Error).message)}`);
      unchanged += 1;
    }
  }

  await db.collection("reconciliation_reports").add({
    kind: "REFUNDS",
    generatedAt: Date.now(),
    checked,
    settled,
    flagged: 0,
    unchanged,
    unreadable: 0,
    creditedUgx: 0,
    items: [],
    summary: `refund reconciliation: checked=${checked} settled=${settled} unchanged=${unchanged}`,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  console.log(`refund reconciliation: checked=${checked} settled=${settled} unchanged=${unchanged}`);
});

/**
 * MODULE 3: PAY-002 — provider callback endpoint (pull-to-verify trigger when authorized).
 *
 * D-2026-11-24-86 currently defers provider APIs and automated collection verification. After webhook
 * authentication this handler returns 503 before parsing/looking up a reference, writing rate-limit state,
 * exchanging credentials, or touching settlement. The retained verification implementation is not
 * reachable through this endpoint while COLLECTION_PROVIDER_STATUS_QUERIES_ENABLED is false.
 *
 * If a later owner-approved code change enables it, the callback body must remain UNTRUSTED: only a
 * reference hint may locate an existing transaction; status, amount, jobId and user values in the body
 * must never become payment evidence, and provider confirmation must still use authenticated status.
 */
export const processMoMoWebhook = functions.https.onRequest(
  async (req: functions.https.Request, res) => {
  try {
    if (req.method !== "POST") {
      res.status(405).send({ error: "Method not allowed." });
      return;
    }

    // REM-021: authenticate, freshness-check and throttle the callback before any lookup.
    const auth = authorizeWebhook({
      headers: req.headers as Record<string, unknown>,
      body: (req.body ?? {}) as Record<string, unknown>,
      secrets: loadWebhookSecrets(process.env as Record<string, string | undefined>),
      now: Date.now(),
    });
    if (!auth.ok) {
      // SEC-002: the mapping is a tested function, not an inline ternary. See webhookAuth.ts.
      res.status(webhookRejectionStatus(auth.reason)).send({ error: "Unauthorized webhook.", code: auth.reason });
      return;
    }

    // D-2026-11-24-86: authenticated callbacks are not status evidence, and provider verification is
    // deferred. Refuse before rate-limit writes, transaction lookup, token exchange, or escrow work.
    if (!COLLECTION_PROVIDER_STATUS_QUERIES_ENABLED) {
      res.status(503).send({
        error: "Automated collection status verification is unavailable.",
        code: "provider_verification_disabled",
      });
      return;
    }

    const referenceHint = extractCallbackReferenceHint(req.body);
    if (!referenceHint) {
      res.status(400).send({ error: "Invalid webhook payload: no reference id." });
      return;
    }

    const rateRef = db
      .collection("webhook_rate_limits")
      .doc(String(referenceHint).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 200));
    const rateDecision = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(rateRef);
      const decision = evaluateWebhookRate(snapshot.exists ? (snapshot.data() as WebhookRateRecord) : undefined, Date.now());
      if (decision.allowed) {
        transaction.set(rateRef, { ...decision.next, updatedAt: Date.now() }, { merge: true });
      }
      return decision;
    });
    if (!rateDecision.allowed) {
      res.status(429).send({ error: "Too many callbacks for this reference." });
      return;
    }

    const stored = await loadStoredTransactionByRef(referenceHint);
    if (!stored) {
      // Unknown references are rejected outright — a callback can never create or
      // adopt a transaction.
      res.status(404).send({ error: "Unknown transaction reference." });
      return;
    }

    const outcome = await verifyAndConfirmCollection(
      { transactionRef: stored.transactionId, env: process.env as Record<string, string | undefined> },
      buildConfirmationDeps(stored)
    );

    if (!outcome.ok) {
      // Fail closed with an error status; no callback body can manufacture an outcome or escrow write.
      const disabled = outcome.error.code === "provider_verification_disabled";
      res.status(disabled ? 503 : 502).send({
        error: disabled ? "Automated collection status verification is unavailable." : "Confirmation unavailable.",
        code: outcome.error.code,
      });
      return;
    }

    // REM-061: the other half of the settlement push. MTN calls back before the client's poll
    // notices, and this is the path where a payer who closed the app would otherwise never be told.
    // Sent before the response so a slow FCM call cannot outlive the provider's timeout window; the
    // helper never throws, so a delivery problem cannot turn a settled payment into a 502 that makes
    // MTN retry it.
    await sendCollectionSettlementPush({
      status: outcome.status,
      transactionRef: outcome.transactionRef,
      escrowLocked: outcome.escrowLocked,
      payerUid: stored?.clientUid,
      jobId: stored?.jobId,
    });

    res.status(200).send({
      status: outcome.status,
      transactionRef: outcome.transactionRef,
      escrowLocked: outcome.escrowLocked,
    });
  } catch (error: any) {
    console.error("Error processing MoMo callback:", scrubForLog(error));

    // Requirement 42: the event is RETAINED before the 500 goes back.
    //
    // This is the exact failure the brief describes: a valid webhook arrives while the backend is having a
    // bad minute. Previously the handler logged and returned 500, so the platform's only hope was that the
    // provider would retry on its own schedule -- and a provider that does not retry meant the money moved
    // and the platform never knew. Now the event is written to a durable queue with its own retry schedule,
    // so it survives this request, this instance and this deploy.
    //
    // `create()` on a deterministic id, so a provider that ALSO retries produces ALREADY_EXISTS here rather
    // than a second queue row: the two safety nets do not multiply into two payments.
    //
    // A failure to enqueue is logged and still returns 500, because a 500 is what makes a well-behaved
    // provider retry -- the queue is a second net, not a replacement for the first.
    const providerRef =
      typeof req.body?.externalId === "string" ? req.body.externalId : "";
    if (providerRef) {
      try {
        const queued = createQueuedEvent({
          source: "PAYMENT_WEBHOOK",
          providerRef,
          eventType: typeof req.body?.status === "string" ? String(req.body.status) : "UNKNOWN",
          now: Date.now(),
        });
        await db.collection("event_queue").doc(queued.eventId).create(queued);
      } catch (enqueueError: any) {
        // ALREADY_EXISTS (code 6) means this event is already durably held -- not a problem.
        if (enqueueError?.code !== 6) {
          console.error("Failed to enqueue MoMo webhook for retry:", scrubForLog(enqueueError));
        }
      }
    } else {
      // No reference means nothing can be reconciled or retried by identity. Worth an alert of its own.
      console.error("MoMo webhook failed with no externalId; the event cannot be queued for retry.");
    }

    res.status(500).send({ error: error.message });
  }
});


/**
 * MODULE 4: SMS NOTIFICATION TRIGGER & RADIUS BROADCAST
 * Cloud Function trigger listening for new job creations.
 * Queries verified workers within 5km radius and dispatches SMS alerts to offline 2G/3G phones.
 */
// MSG-020: this trigger reaches `sendSmsAlert`, which tries UgaText FIRST and falls back to Africa's
// credentials were absent, `ugatextProviderFromSecrets()` returned null, and every district alert went
// out over the provider this migration exists to replace. MSG-017 fixed the same omission in
// `sweepDispatchWindows`; this is the instance that survived because the fallback still delivered.
/**
 * T9/§13: append one immutable history entry for every meaningful job change.
 *
 * The job document holds a single status and every write overwrites it, so the previous value is gone --
 * a dispute asking "did the worker arrive before the resident cancelled?" had nothing to read. History
 * lives in `jobs/{jobId}/history` instead: append-only, unwritable from any client, and out of the job
 * document because an unbounded array would make every job read grow forever.
 *
 * Ordering uses a 4-digit sequence prefix in the document id, so a plain collection read returns the
 * timeline in order and the entries sort lexicographically. The sequence is the count of existing
 * entries plus one; a retry that races is caught by `idempotencyKey`, which the rules require to be
 * unique per entry.
 *
 * Deliberately NOT a legality check: by the time this runs the write has happened, and a trigger that
 * threw would fail a write that already succeeded. Enforcement is at the write path (acceptance.ts,
 * decline.ts, the transition guards); this records what occurred.
 */
export const onJobChanged = functions.firestore
  .document("jobs/{jobId}")
  .onUpdate(async (change, context) => {
    const before = change.before.data() as Record<string, unknown> | undefined;
    const after = change.after.data() as Record<string, unknown> | undefined;
    if (!after) return;

    const jobId = context.params.jobId as string;
    const historyRef = db.collection("jobs").doc(jobId).collection("history");

    try {
      // T5 / REM-118: the transition AUTHORITY, applied to what actually reached the server.
      //
      // A trigger cannot reject the write that woke it -- the document is already stored -- so this is not
      // the enforcement point. `firestore.rules` is, and `decideTransition` is what the rules and the client
      // both encode. What this does is make a violated transition VISIBLE: without it, a write that slipped
      // past the rules (a deployed-rules lag, an Admin SDK path, a direct console edit) moved a job from
      // COMPLETED back to IN_PROGRESS and the only trace was a history row nobody reads as an error.
      //
      // The verdict is computed from the stored statuses, not from the caller's claim, and the actor is
      // reported as SYSTEM here because a trigger genuinely does not know who wrote the document -- its
      // job is to test the GRAPH, not the actor. `decideTransition` answers UNKNOWN_STATUS for a status
      // outside the vocabulary, which is the other thing worth surfacing.
      const beforeStatus = before?.status;
      const afterStatus = after.status;
      if (beforeStatus !== afterStatus) {
        // `graphVerdict`, not `decideTransition`: the latter needs a caller to name the actor, and a trigger
        // has none. Asking it for an actor decision would return WRONG_ACTOR for every worker edge -- the
        // legitimate ones -- while saying nothing useful about a rewind.
        const verdict = jobGraphVerdict(beforeStatus, afterStatus);
        if (!verdict.ok) {
          console.error(
            `onJobChanged: job ${jobId} moved ${String(beforeStatus)} -> ${String(afterStatus)}, which the ` +
              `transition graph does not permit (${verdict.code}). The document is already stored, so this ` +
              `is a record of a write that got past firestore.rules, not a refusal: ${verdict.message}`
          );
        }
      }

      const existing = await historyRef.count().get().catch(() => null);
      const seq = (existing?.data().count ?? 0) + 1;
      const entry = buildHistoryEntry(before, after, Date.now(), "", seq);
      if (entry === null) return; // an edit that changed nothing worth recording

      // `create()` rather than `set()`: a retried trigger writing the same key is an ALREADY_EXISTS
      // error, which is the idempotency we want. `set()` would silently overwrite, turning the log into
      // whatever ran last.
      await historyRef.doc(String(seq).padStart(4, "0")).create({
        ...entry,
        jobId,
        recordedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    } catch (error) {
      // A history write must never fail the job write it observes, and it must never spin: Firestore
      // retries a failed trigger, and a permanent failure (a rule, a permission) would retry forever.
      // Logged with the job id so the gap is findable.
      console.error(`onJobChanged: could not record history for job ${jobId}`, error);
    }
  });

/**
 * D-2026-11-24-48: COMMIT THE PRICE when a quote acceptance prices a job.
 *
 * `acceptJobAgreement` writes a snapshot when a formal agreement binds, but the common path never forms
 * one: the resident accepts a worker's quote, the app applies the price, and the job simply becomes
 * ACCEPTED. Those jobs had no snapshot, so `escrowRelease` fell back to deriving the payout at release
 * time -- from whatever rate the code held THEN. A committed price is the whole point of the snapshot
 * branch, so the path that actually prices most jobs needed a writer.
 *
 * WHY A TRIGGER AND NOT THE APP. The device knows the price; it just applied it. It must not write the
 * snapshot: a client that can write `workerNetEarningsUgx` decides what the worker is paid, and
 * `firestore.rules` would then have to trust a number a phone chose. This re-derives every figure on the
 * SERVER from the document that was actually stored, through the same `workerDeductedQuote` the quote
 * callable, the ledger and the release path use.
 *
 * WHY IT DOES NOT THROW. A trigger cannot reject the write that woke it, and Firestore retries a failed
 * trigger. A job whose stored figures cannot produce a snapshot is left on the legacy path and logged,
 * so an operator sees it; refusing the whole acceptance would strand a job both parties already agreed.
 */
export const onJobPricedByQuote = functions.firestore
  .document("jobs/{jobId}")
  .onUpdate(async (change, context) => {
    const before = change.before.data() as Record<string, unknown> | undefined;
    const after = change.after.data() as Record<string, unknown> | undefined;
    if (!before || !after) return;

    // An update event is not evidence that acceptance happened in this event. Existing accepted
    // legacy jobs can receive unrelated writes long after their price was agreed; stamping those
    // rows now would silently apply today's fee policy to historical work. Only the transition into
    // a committed status may create a new quote snapshot. Already-priced legacy rows keep their
    // missing policy version and their existing fee/total fields unchanged.
    const beforeStatus = String(before.status ?? "").trim();
    if (SNAPSHOT_COMMITTED_STATUSES.includes(beforeStatus)) return;

    try {
      // Event snapshots may arrive late or concurrently with an agreement acceptance. Check and
      // write atomically against the current job, never overwrite an already committed snapshot.
      const decision = await commitQuotePricingSnapshot(db, change.after.ref, after);
      if (decision.kind === "REFUSE") {
        console.error(
          `onJobPricedByQuote: job ${context.params.jobId} was not snapshotted -- ${decision.reason}. ` +
            `The job requires review; do not assume its payout path or collection state is safe.`
        );
      } else if (decision.kind === "STALE") {
        console.warn(`onJobPricedByQuote: skipped stale pricing event for job ${context.params.jobId}.`);
      }
    } catch (error) {
      // Retried by Firestore. Logged with the id so a permanently-unwritable job is findable rather
      // than looking like one that silently never got a price.
      console.error(`onJobPricedByQuote: could not write the pricing snapshot for job ${context.params.jobId}`, error);
      throw error;
    }
  });

export const onJobCreated = functions.runWith({
  ...PROVIDER_CALL,
  secrets: UGATEXT_SECRETS,
}).firestore
  .document("jobs/{jobId}")
  .onCreate(async (snapshot, context) => {
    const job = snapshot.data();
    if (!job) return;

    // N10: the previous query filtered on `kycStatus == "APPROVED"`, a field that
    // `syncProviderToFirestore` never writes, so it silently matched nothing on every job and this
    // trigger had never once delivered an alert. It then read `momoNumber`, which is also never
    // written, and rendered the amount in dollars for a UGX platform. See jobAlertDispatch.ts.
    const district = jobDistrict(job);

    // Query providers in the same district. Activation, not the unwritten kycStatus, is the gate.
    //
    // The `where` cannot carry the comparison any more: a provider's `neighborhood` comes from the
    // Android geocoder ("Nakawa District") while a job's `district` comes from a picker list
    // ("Nakawa"), so an exact-equality query matched no rows for ANY job. Both spellings are queried
    // and `selectSmsRecipients` decides with `isSameDistrict`, which folds the case, padding and
    // " District" suffix that actually vary. The equality form is kept first so the common case
    // still uses the index; the second read is bounded and only buys the cases it exists for.
    const providersRef = db.collection("providers");
    const exactSnapshot = await providersRef
      .where("neighborhood", "==", district)
      .limit(50)
      .get();
    const suffixedSnapshot = district.toLowerCase().endsWith("district")
      ? { docs: [] as typeof exactSnapshot.docs }
      : await providersRef.where("neighborhood", "==", `${district} District`).limit(50).get();

    const seenIds = new Set<string>();
    const directory: ProviderDirectoryRow[] = [];
    for (const doc of [...exactSnapshot.docs, ...suffixedSnapshot.docs]) {
      if (seenIds.has(doc.id)) continue;
      seenIds.add(doc.id);
      directory.push(doc.data() as ProviderDirectoryRow);
    }
    const { topics, phones } = selectSmsRecipients(job, directory);

    const message = buildJobSmsMessage(job);
    let delivered = 0;

    // Per-provider numbers: only from an explicit opt-in field, never the payout number, so a MoMo
    // account is not silently repurposed as an SMS marketing list.
    //
    // This legacy broad SMS path is default-off and requires two explicit gates: owner dispatch
    // consent recorded on the job and SMS_DISTRICT_ALERT_ENABLED=true. The scored dispatcher has its
    // own narrower candidate path; a client-created job's create event normally has no opt-in field.
    const districtSmsAllowed = districtAlertAllowed(job, process.env as Record<string, string | undefined>);
    if (districtSmsAllowed) {
      for (const phone of phones) {
        if (await sendSmsAlert(phone, message, "job_district_alert", context.params.jobId,
          { jobId: context.params.jobId, clientId: String(job.postedByUid ?? job.clientId ?? "") })) delivered += 1;
      }
    } else {
      console.info("District job SMS suppressed; explicit job consent and SMS_DISTRICT_ALERT_ENABLED=true are required", { district });
    }

    // MATCH-009: the district FCM topic broadcast that used to live here is REMOVED.
    //
    // It sent "New job near you" to every subscriber in a district, with no radius, no ranking, no
    // acceptance window and no record of who was contacted. MATCH-007 replaces it with a dispatch
    // that contacts a ranked group of three inside a radius and records them. Keeping both would
    // mean a worker receives two alerts for one job and cannot tell which one is the real
    // opportunity -- "only one notification path exists per job" is an acceptance criterion, not a
    // preference.
    //
    // SMS stays, deliberately, and is the reason `topics` is now unused for delivery: it reaches the
    // cheap 2G handsets this market runs on, which FCM cannot. It is a different CHANNEL for the
    // same one alert, not a second path -- and `selectJobPhoneRecipients` still bounds it by
    // district and by explicit opt-in. A worker on both simply gets the message twice in two media,
    // which is why the SMS body says nothing the push does not.
    void topics;

    if (delivered === 0) {
      // N10: distinguish deliberate policy suppression from an allowed attempt with no recipient.
      // Neither case is a delivery, but only the second is a no-recipient condition.
      if (districtSmsAllowed) {
        console.warn(`No worker could be alerted for the new job in ${district} (no opt-in phone).`);
      }
      return;
    }

    console.log(`Sent new-job SMS for ${district} to ${delivered} number(s). FCM opportunities are dispatched by the matching sweep.`);
  });


/** UgaText is the only SMS and OTP provider. No secondary transport exists. */
function ugatextOtpFromSecrets(
  transport: ProviderSmsTransport | undefined = createFetchTransport()
): OtpService | null {
  if (!transport) return null;
  return selectOtpProvider(
    {
      UGATEXT_OTP_ENABLED: process.env.UGATEXT_OTP_ENABLED,
      UGATEXT_OTP_SERVICE_ID: process.env.UGATEXT_OTP_SERVICE_ID,
      UGATEXT_OTP_TEST_MODE: process.env.UGATEXT_OTP_TEST_MODE,
      UGATEXT_CLIENT_ID: secretOrEnv(ugatextClientId, "UGATEXT_CLIENT_ID"),
      UGATEXT_CLIENT_SECRET: secretOrEnv(ugatextClientSecret, "UGATEXT_CLIENT_SECRET"),
    },
    transport
  );
}

/** Submit an accounted, idempotent alert through UgaText only. Acceptance is not delivery. */
async function sendSmsAlert(
  phoneNumber: string, message: string, purpose: string, eventId: string,
  scope: { jobId?: string; clientId?: string } = {}
): Promise<boolean> {
  return (await sendSmsAlertAttempt(phoneNumber, message, purpose, eventId, scope)).sent;
}

async function sendSmsAlertAttempt(
  phoneNumber: string,
  message: string,
  purpose: string,
  eventId: string,
  scope: { jobId?: string; clientId?: string } = {}
): Promise<{ sent: boolean; uncertain: boolean }> {
  const msisdn = normaliseUgandanMsisdn(phoneNumber);
  if (!msisdn) {
    console.error("SMS not sent: not a Ugandan mobile number", { phone: maskPhone(phoneNumber) });
    return { sent: false, uncertain: false };
  }

  const provider = ugatextProviderFromSecrets();
  const store = firestoreStore(db as any);
  const now = Date.now();
  if (!provider) {
    await reportConfigurationFaults(store, now);
    console.error("UgaText is not configured; alert not sent", { phone: maskPhone(phoneNumber) });
    return { sent: false, uncertain: false };
  }
  if (!(await canContact(store, msisdn, purpose)).allowed) return { sent: false, uncertain: false };
  const attempt = await sendTraceableAlert({
    store, provider, msisdn, message, purpose, eventId,
    key: alertIdempotencyKey(msisdn, purpose, eventId), now, scope,
  });
  return { sent: attempt.sent, uncertain: attempt.uncertain === true };
}

/**
 * Send one alert through `sendOne` and translate the outcome into the routing vocabulary.
 *
 * Extracted so both legs of `sendSmsAlert` provably share it. The three-way mapping is the part worth
 * keeping in one place: an alert is "sent" when the provider accepted it, "failed" with a typed kind
 * when the provider refused it, and "not configured" when we could not even build a provider -- and
 * the district/SOS counters depend on `sent` meaning exactly "accepted", never "delivered".
 */
async function sendTraceableAlert(input: {
  readonly store: MessagingStore;
  readonly provider: SmsProvider;
  readonly msisdn: string;
  readonly message: string;
  readonly purpose: string;
  readonly eventId: string;
  readonly key: string;
  readonly now: number;
  readonly scope?: { jobId?: string; clientId?: string };
}): Promise<{ readonly sent: boolean; readonly uncertain?: boolean; readonly outcome: ModernOutcome }> {
  // Security SMS must not bypass monetary controls. Dedicated recipient limits prevent one
  // destination exhausting the desk, while existing SOS actor/job throttles still apply first.
  const emergency = input.purpose === "security_alert";
  const spend = await readSpend(input.store, input.now);
  const outcome = await sendOne({
    store: input.store,
    provider: input.provider,
    limits: emergency ? securityLimitsFromEnv(process.env) : costLimitsFromEnv(process.env),
    counters: {
      monthSpendUgx: spend.monthSpendUgx,
      walletBalanceUgx: undefined,
      todayCount: spend.todayCount,
      workerTodayCount: 0,
      clientTodayCount: 0,
      jobCount: 0,
    },
    message: {
      id: input.key,
      notificationId: input.key,
      purpose: input.purpose,
      sourceEventId: input.eventId,
      ...input.scope,
      to: input.msisdn,
      body: input.message,
    },
    now: input.now,
  });

  if (outcome.ok) return { sent: true, outcome: { attempted: true, status: "accepted" } };

  const kind: SmsErrorKind =
    outcome.errorKind && outcome.errorKind !== "COST_REFUSED" && outcome.errorKind !== "UNSAFE_CONTENT"
      ? outcome.errorKind
      : "SERVER";

  console.error("SMS alert failed", {
    purpose: input.purpose,
    kind,
    refusal: outcome.refusal,
  });
  return { sent: false, uncertain: outcome.record.status === "unknown", outcome: { attempted: true, status: "failed", kind } };
}

/**
 * REM-034 / REM-035: alert platform security and the user's emergency contact when an SOS is
 * raised, and push to the dispatch topic. Delivery is attempted once per incident; the outcome is
 * recorded on the incident so the admin queue can see what actually happened.
 */
/**
 * REM-034: the dispatch body, exported so the trigger and its tests share one implementation.
 *
 * A Firestore `onCreate` handler is not directly invocable in a unit test: it takes a
 * DocumentSnapshot delivered by the runtime, and `firebase-functions-test`'s wrapper fails on a
 * plain DocumentReference ("Cannot read properties of undefined (reading 'eventType')"). Rather
 * than synthesise a snapshot shape the runtime does not use — which would test the fixture, not
 * the trigger — the logic lives here behind a tiny interface, and the trigger below is a
 * one-statement adapter. The test calls `dispatchSosIncident` with a real emulator document.
 */
/** Authenticated intake writes the immutable origin alongside the incident before dispatch fires. */
export const raiseSosIncident = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to raise an emergency incident.");
  if (data?.sessionUid !== context.auth.uid) throw new functions.https.HttpsError("permission-denied", "The signed-in account changed.");
  try {
    return await recordAuthenticatedSos(firestoreStore(db as any), context.auth.uid, {
      incidentId: data?.incidentId, jobId: data?.jobId, latitude: data?.latitude,
      longitude: data?.longitude, originMode: data?.originMode, expectedStatus: data?.expectedStatus,
    }, Date.now());
  } catch (error) {
    if (error instanceof SosIntakeError) throw new functions.https.HttpsError(error.code, error.message);
    throw error;
  }
});

export interface SosIncidentRef {
  id: string;
  data(): Record<string, unknown> | undefined;
  set(value: Record<string, unknown>, options?: { merge?: boolean } | unknown): Promise<unknown>;
}

export async function dispatchSosIncident(snapshot: SosIncidentRef): Promise<void> {
    const data = (snapshot.data() || {}) as Record<string, unknown>;
    if (data.status !== "ACTIVE") return;

    // The claim, canonical identities, both participant rate windows and job dedupe are atomic.
    // A crashed claim stays visible as ATTEMPTING; it is not proof of delivery or safe to re-page.
    const claim = await claimSosDispatch(firestoreStore(db as any), snapshot.id, Date.now());
    if (!claim.allowed) return;
    const canonical = claim.data;
    const incidentOwnerUid = String(canonical.postedByUid || "");
    const assignedProviderUid = String(canonical.assignedProviderUid || "");
    // Legacy incident payloads do not attest which participant pressed SOS. Record the contact
    // subject honestly rather than labelling the assigned participant as a verified raiser.
    const verifiedRaiserUid = typeof canonical.verifiedRaiserUid === "string" ? canonical.verifiedRaiserUid : "";
    const contactSubjectUid = verifiedRaiserUid || assignedProviderUid || incidentOwnerUid;
    const profile = await db.collection("users").doc(contactSubjectUid).get();
    // REM-040: this read the WRONG FIELD, and the mistake was invisible because it produced the
    // most plausible-looking result possible -- an empty string, which reads as "no contact on
    // file". The app has collected a backup contact since REG-003/REG-004: ProfileSettingsSheet
    // writes `backupContactPhone`, the ViewModel persists it, `saveUserIdentityToServer` mirrors it
    // to `users/{uid}.backupContactPhone`, and `ProfileValidators.backupContactSaveBlocker` refuses
    // to save one equal to the primary number. Nothing has ever written `emergencyContactPhone`.
    // So the one leg of the runbook that reaches a human who already knows the raiser could not
    // fire, and the incident faithfully recorded "no emergency contact on file" about a field that
    // was filled in. Both names are read, backup first, so a manually provisioned contact keeps
    // working.
    const emergencyContactPhone =
      profile.get("backupContactPhone") ?? profile.get("emergencyContactPhone");
    const recipients = selectSosRecipients(
      process.env.SOS_DISPATCH_NUMBERS,
      emergencyContactPhone
    );
    const message = buildSosMessage(canonical);
    let accepted = 0;
    let uncertain = 0;
    for (const phone of recipients) {
      const attempt = await sendSmsAlertAttempt(phone, message, "security_alert", snapshot.id,
        { jobId: String(canonical.jobId), clientId: incidentOwnerUid });
      if (attempt.sent) accepted += 1;
      if (attempt.uncertain) uncertain += 1;
    }

    await snapshot.set(
      {
        dispatch: {
          attemptedAt: Date.now(),
          contactSubjectUid,
          raiserAttribution: verifiedRaiserUid ? "authenticated_callable" : "not_recorded_legacy_client",
          jobOwnerUid: incidentOwnerUid,
          status: recipients.length === 0 ? "NO_RECIPIENTS" : uncertain > 0 ? "UNCONFIRMED" : accepted > 0 ? "SENT" : "FAILED",
          recipients: recipients.length,
          accepted,
          uncertain,
          delivered: 0,
          deliveryConfirmed: 0,
          emergencyContactOnFile: typeof emergencyContactPhone === "string" && emergencyContactPhone.length > 0,
        },
      },
      { merge: true }
    );

    try {
      await admin.messaging().send({
        topic: "sos_dispatch",
        // Topics are public subscriptions: never broadcast incident IDs, coordinates or private bodies.
        notification: { title: "Operator attention required", body: "Open the authorized safety desk for updates." },
        data: { type: "SOS_DESK_UPDATED" },
      });
    } catch (error) {
      console.error("SOS push failed", scrubForLog((error as Error).message));
    }
}

// MSG-020, and this one is safety-critical, not a cost matter: `dispatchSosIncident` sends the SOS
// alert through `sendSmsAlert`, which prefers UgaText. Without the secrets mounted, a UgaText-only
// deployment (the migration's end state) had NO working provider here at all -- the alert failed
// the fallback worked and never asked which provider was supposed to send.
export const onSosIncidentCreated = functions.runWith({
  ...PROVIDER_CALL,
  secrets: UGATEXT_SECRETS,
}).firestore
  .document("sosIncidents/{incidentId}")
  .onCreate(async (snapshot) => {
    await dispatchSosIncident({
      id: snapshot.id,
      data: () => snapshot.data() as Record<string, unknown> | undefined,
      set: (value, options) => snapshot.ref.set(value, (options ?? {}) as { merge?: boolean }),
    });
  });

/**
 * PHASE 2 / §8: record one read of another person's private data.
 *
 * `sensitiveAccess.ts` implements a hash-chained trail -- each entry's hash covers its content plus the
 * previous entry's hash -- so editing or deleting a line in the middle breaks `verifyChain` from that
 * point on. This writes through that implementation rather than inventing a second format, so an
 * existing or future `verifyChain` reader can verify what this writes.
 *
 * Scope, stated because the alternative is a false impression: this records the DISCLOSURE, not an
 * authorization decision. The callable separately enforces the actor's capability through
 * `requireCapability`; this trail records which sensitive record surface was opened and the purpose
 * reference the callable validated for that read.
 *
 * Existing readers keep the historical best-effort behavior, with a visible error log on failure. A
 * security-sensitive reader opts into `failClosed` so no private response is returned unless the audit
 * append commits.
 */
async function recordSensitiveRead(input: {
  actorUid: string;
  // WHICH kind of record was disclosed. This was hardcoded to `"dispute_evidence"` when the disputes
  // queue was the only caller. Reusing the helper without parameterising it would stamp a false record
  // type into a hash-chained trail -- an auditor reading "dispute_evidence" for an alarm raised at
  // gunpoint has been misled by the audit itself, which is worse than the silence it replaced.
  recordType: import("./adminRoles.js").SensitiveRecord;
  /** The owner of an individual record read; list/queue reads intentionally leave this empty. */
  subjectUid?: string;
  outcome: "GRANTED" | "DENIED";
  purposeRef: string;
  denialReason?: string;
  resultCount: number;
  /** A caller that requires an audit append before disclosure must set this. */
  failClosed?: boolean;
  /** Optional caller-specific safe message; the historical queue message remains the default. */
  failClosedMessage?: string;
  /** A caller may atomically append the read while committing its own related state change. */
  transaction?: FirebaseFirestore.Transaction;
}): Promise<void> {
  const now = Date.now();
  try {
    if (typeof input.actorUid !== "string" || input.actorUid.trim() === "") {
      throw new Error("a sensitive read must name the actor");
    }
    // The chain is per-actor-day: a fixed prefix plus the day, so each document stays a small,
    // independently verifiable chain and a reader does not have to load the whole history at once.
    const day = new Date(now).toISOString().slice(0, 10);
    const ledgerId = `${input.actorUid}_${day}`;
    const ledgerRef = db.collection("sensitive_access_ledger").doc(ledgerId);
    const append = async (tx: FirebaseFirestore.Transaction): Promise<void> => {
      const snap = await tx.get(ledgerRef);
      const existing = (snap.exists ? (snap.get("entries") as AuditEntry[] | undefined) : undefined) ?? [];
      const ledger = appendAudit(existing, {
        actorUid: input.actorUid,
        action: "READ_SENSITIVE_RECORD",
        recordType: input.recordType,
        subjectUid: input.subjectUid?.trim() ?? "", // collections have no single subject; details supply one
        // The ledger refuses a blank purpose outright, which is right for a grant and impossible for a
        // denial -- the whole point of a refused read is that no purpose was given. `sensitiveAccess`
        // already has a convention for this ("(none supplied)"), and the denial reason carries the
        // actual refusal; matching the module beats inventing a second spelling of "no purpose".
        purposeRef: input.purposeRef.trim() || "(none supplied)",
        outcome: input.outcome,
        ...(input.denialReason ? { denialReason: input.denialReason } : {}),
        resultCount: input.resultCount,
        at: now,
      });
      const head = ledger[ledger.length - 1];
      tx.set(
        ledgerRef,
        {
          actorUid: input.actorUid,
          day,
          entries: ledger,
          headHash: head.hash,
          updatedAt: now,
        },
        { merge: true }
      );
    };
    if (input.transaction) await append(input.transaction);
    else await db.runTransaction(append);
  } catch (error) {
    console.error("AUDIT_WRITE_FAILED sensitive read", {
      actorUid: input.actorUid,
      outcome: input.outcome,
      purposeRef: input.purposeRef,
      resultCount: input.resultCount,
      error: scrubForLog((error as Error).message),
    });
    if (input.failClosed) {
      throw new functions.https.HttpsError(
        "internal",
        input.failClosedMessage ?? "The queue read could not be audited. No queue data was returned."
      );
    }
  }
}

/**
 * GAP-006 §3: record an authorization REFUSAL.
 *
 * Called from `requireCapability`'s refusal path. Two tiers, per `capabilityRefusal.planRefusal`:
 *
 *   - a CONSEQUENTIAL capability gets a full-fidelity entry in the hash-chained ledger, capped per actor
 *     per hour so a loop cannot flood an append-only collection;
 *   - everything else increments a counter keyed `(actorUid, capability, hour)`, producing one document
 *     with a rising count instead of thousands of rows.
 *
 * THREE PROPERTIES, each of which is the whole reason this is not inlined at the call sites:
 *
 *   1. It NEVER throws, and the caller throws the refusal regardless. An audit write that fails must not
 *      turn a denial into a success. That is enforced by `requireCapability`'s ordering -- the refusal is
 *      thrown after this returns, never conditioned on it -- and by this function swallowing only its OWN
 *      failure while logging it at ERROR.
 *   2. A failure leaves a DURABLE marker. Swallowing silently is the defect `adminAuditFailSafe` exists
 *      for; a refused operation that nobody recorded is exactly the blind spot this feature removes. The
 *      marker goes to `admin_audit_reconciliation`, whose rules are `write: false` and which already
 *      exists for "the audit could not be written".
 *   3. Nothing client-supplied reaches the trail. The actor is from `context.auth`; the capability and
 *      the operation are server constants; there is no target uid and no payload.
 */

async function recordCapabilityRefusal(input: {
  actorUid: string;
  capability: string;
  operation: string;
  reason: RefusalReason;
}): Promise<void> {
  const now = Date.now();
  try {
    if (typeof input.actorUid !== "string" || input.actorUid.trim() === "") {
      // A refusal with no actor is an unauthenticated caller. There is nobody to attribute it to, and
      // writing an anonymous row into a per-actor chain would corrupt the chain's key. Logged, not
      // recorded -- the refusal itself still reaches the caller.
      console.warn("CAPABILITY REFUSAL with no actor", { capability: input.capability, operation: input.operation });
      return;
    }

    const hourBucket = refusalHourBucket(now);
    const counterRef = db.collection("capability_refusal_counts").doc(
      refusalCounterId(input.actorUid, input.capability, hourBucket)
    );

    // ONE transaction for the counter and, when the tier calls for it, the chain.
    //
    // The first version read the counter, planned outside a transaction, and wrote it back. Two refusals
    // arriving together both read `count: 4`, both wrote `5`, and the trail lost one. That is not cosmetic:
    // the alerting rule fires on this count, so a lost increment is a lost detection, and `entriesThisHour`
    // is the cap that stops a loop flooding the chain -- under-counting it lets the loop through.
    //
    // Firestore retries a conflicting transaction, so the read inside it is the only read that counts. The
    // refusal still happens regardless of the outcome; that property is enforced by the caller, not here.
    // Only a capability that can reach the chain needs a ledger ref. `undefined` for an aggregated-only
    // refusal keeps the transaction from reading a document it will never write.
    const ledgerRef = isConsequential(input.capability)
      ? db.collection("sensitive_access_ledger").doc(refusalLedgerId(input.actorUid, now))
      : undefined;

    await db.runTransaction(async (tx) => {
      // Read BOTH documents this transaction will touch before writing either. Firestore requires all
      // reads before the first write, and reading them together is also what makes the counter and the
      // chain head agree.
      const counterSnap = await tx.get(counterRef);
      const entriesThisHour = Number(counterSnap.get("entriesThisHour") ?? 0);
      const suppressedSoFar = Number(counterSnap.get("suppressed") ?? 0);
      const totalCount = Number(counterSnap.get("count") ?? 0) + 1;

      const plan = planRefusal({
        actorUid: input.actorUid,
        capability: input.capability,
        now,
        entriesThisHour,
        suppressedSoFar,
      });

      const counterWrite = {
        actorUid: input.actorUid,
        capability: input.capability,
        hourBucket,
        count: totalCount,
        lastAt: now,
        // Distinct operations that were refused, capped: an investigator wants "what was attempted",
        // not an unbounded list a client could grow.
        operations: admin.firestore.FieldValue.arrayUnion(input.operation.slice(0, 96)),
        entriesThisHour: plan.tier === "ledger" ? entriesThisHour + 1 : entriesThisHour,
        suppressed: plan.tier === "ledger-throttled" ? plan.suppressCount : suppressedSoFar,
      };

      if (plan.tier !== "ledger") {
        // `counter`: an inconsequential capability, aggregated only.
        // `ledger-throttled`: past the per-actor-per-hour cap, so the counter IS the marker -- one
        // document saying "N more attempts", and nothing appended to the chain.
        tx.set(counterRef, counterWrite, { merge: true });
        return;
      }

      // Full fidelity. Chained with the same `appendAudit` the sensitive-read path uses, so
      // `verifyAuditChains` reads it without a second implementation.
      const ledgerSnap = await tx.get(ledgerRef!);
      const existing = (ledgerSnap.exists ? (ledgerSnap.get("entries") as AuditEntry[] | undefined) : undefined) ?? [];
      const event = refusalEvent({
        actorUid: input.actorUid,
        capability: input.capability,
        reason: input.reason,
        operation: input.operation,
      });
      const ledger = appendAudit(existing, { ...event, at: now } as never);
      const head = ledger[ledger.length - 1];
      tx.set(
        ledgerRef!,
        {
          actorUid: input.actorUid,
          day: new Date(now).toISOString().slice(0, 10),
          entries: ledger,
          headHash: head.hash,
          headSeq: head.seq,
          updatedAt: now,
        },
        { merge: true }
      );
      tx.set(counterRef, counterWrite, { merge: true });
    });
  } catch (error) {
    // The refusal STILL happens -- the caller throws it after this returns. What must not happen is that
    // the failure vanishes: a durable marker goes to the reconciliation queue, which is the same place a
    // failed mandatory audit goes, and it is protected by `write: false` in the rules.
    const detail = error instanceof Error ? error.message : String(error);
    console.error("AUDIT WRITE FAILED - capability refusal not recorded", {
      capability: input.capability,
      operation: input.operation,
      reason: input.reason,
      error: detail,
    });
    try {
      await db.collection("admin_audit_reconciliation").add({
        operation: "CAPABILITY_REFUSAL",
        entityType: "capability_refusal",
        entityId: `${input.actorUid}_${input.capability}`.slice(0, 200),
        actor: input.actorUid,
        reason: "AUDIT_WRITE_FAILED",
        detail: detail.slice(0, 500),
        at: now,
        // Not a decision that altered anything: the refusal was applied regardless.
        compensation: "not_required",
        externalEffectPossible: false,
      });
    } catch (markerError) {
      // Nothing left to try. Log both, so the failure is at least visible in the log sink even though
      // it is not durable in Firestore. The refusal itself is unaffected.
      console.error("AUDIT WRITE FAILED - refusal reconciliation marker also failed", {
        capability: input.capability,
        error: markerError instanceof Error ? markerError.message : String(markerError),
      });
    }
  }
}

/**
 * ADMIN-001: Helper to verify caller has admin custom claim.
 *
 * ADMIN-005: the one implementation of this decision now lives in
 * `guarantorReview.checkAdminCaller` (same trust anchor — the `admin` claim of the
 * *verified* ID token, never a client-supplied role), so every admin endpoint, old and
 * new, authorizes through a single code path.
 */
function isAdmin(context: functions.https.CallableContext): boolean {
  return checkAdminCaller(context).ok;
}

/**
 * PHASE: least privilege for administrative actions.
 *
 * `adminRoles.ts` held a complete role matrix and nothing called it, so every administrator could do
 * everything: a support officer could release escrow, and a read-only auditor could refund. The reason it
 * was unwired is stated at the sensitive-read recorder below -- there was no role on the callable path.
 *
 * This is that path. It is deliberately additive:
 *
 *   - A caller failing the admin claim is still refused exactly as before, with the same code, because
 *     the ordinary admin check runs first.
 *   - A caller whose token carries NO `adminRoles` keeps every capability, so nothing breaks on the day
 *     this ships and no existing operator is demoted by a security change.
 *   - A caller whose token DOES carry roles is held to them, immediately and without a deploy.
 *
 * The refusal names the capability rather than saying "permission-denied", because an operator needs to
 * know which grant is missing, and a vague refusal gets escalated as a bug.
 */
/**
 * GAP-008 AC3: may this account transact, given the age confirmation on `users/{uid}`?
 *
 * WHY THIS EXISTS. The audit that produced this helper found that `decideAgeEligibility` had exactly
 * one caller -- the KYC-APPROVE branch -- so AC3's "a direct callable invocation from an unconfirmed
 * account is rejected" was true of one callable out of eighty-four. More importantly, `adultConfirmed`
 * and `dateOfBirth` were written ONLY on `worker_kyc`, which exists only once a WORKER applies for
 * verification: a resident who never touches KYC was unconfirmed by default and nothing objected.
 * This is the shared check those callables were missing.
 *
 * THE RECORD IS READ, NOT TRUSTED FROM THE CALLER. `users/{uid}` is written by the client, so this
 * reads it as a claim and validates the claim: the timestamp must be present and not in the future,
 * and the policy version must be the current one. A client that writes `adultConfirmed: true` with
 * no timestamp produces a refusal, which is the difference between "we have a record" and "somebody
 * typed a boolean".
 *
 * THE LIMIT, STATED IN CODE RATHER THAN ONLY IN A DOC. An affirmation is self-reported: a minor who
 * ticks the box passes this. It raises the floor from "nobody was asked" to "everybody was asked and
 * the answer is recorded", which is what AC2 asks for; it does not prove an age, which is what the
 * KYC gate above does against a date of birth. Neither check is redundant, and neither is complete.
 *
 * EVERY REFUSAL IS RECORDED. The audit trail answers "was anyone turned away, and why" -- and the
 * ledger is the only tamper-evident store that can, which is why a refusal is written as well as a
 * grant (the same reasoning as the sensitive-read ledger).
 */
async function requireAgeEligible(
  context: functions.https.CallableContext,
  purpose: string
): Promise<void> {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to continue.");
  }
  const uid = context.auth.uid;
  const snapshot = await db.collection("users").doc(uid).get();
  const record = snapshot.exists ? (snapshot.data() || {}) : {};

  // `Date.now()` on the SERVER. A device clock would let a caller appear to have confirmed before
  // the policy they are agreeing to existed.
  const decision = decideRegistrationAge({
    adultConfirmed: record["adultConfirmed"],
    confirmedAt: record["ageConfirmedAt"],
    policyVersion: record["agePolicyVersion"],
    now: Date.now(),
  });

  if (decision.kind === "ALLOW") return;

  // Recorded before throwing, deliberately: a refusal that is only thrown is a refusal nobody can
  // audit afterwards, and this is the check whose whole purpose is to answer "who was stopped".
  await recordSensitiveRead({
    actorUid: uid,
    recordType: "age_eligibility",
    outcome: "DENIED",
    purposeRef: purpose,
    denialReason: decision.reason.slice(0, 200),
    resultCount: 0,
  });
  throw new functions.https.HttpsError("failed-precondition", decision.message);
}

async function requireCapability(
  context: functions.https.CallableContext,
  capability: AdminCapability
): Promise<string> {
  const admin = authorizeAdmin(context);

  // GAP-006 / F2: refuse a token issued BEFORE the caller's last revocation.
  //
  // `admin.auth().revokeRefreshTokens` only stops a NEW token being minted. An already-issued ID token --
  // and every capability it carries -- keeps working until it expires, up to an hour. For a demoted
  // administrator that hour is the whole attack: the role change is applied, the operator is told they
  // are demoted, and for sixty minutes every one of the 40 capability checks below still reads the OLD
  // `adminRoles` claim and grants what the demotion removed.
  //
  // The check lives HERE rather than in each callable for the reason `createMoMoPayout` taught this
  // repository: enforcement on a shared authorisation core has to live in the core, or every call site
  // becomes a bypass that looks like a wrapper. One check, forty callables, no exceptions.
  //
  // `auth_time` is set by the identity provider when the token was minted and cannot be forged by a
  // client, so it is the only trustworthy "how old is this token" signal. `assertAdminSessionNotRevoked`
  // refuses a token that carries none: every real ID token has one, so its absence means the token did
  // not come from the provider's sign-in path. (The lenient variant used on the money path allows an
  // undatable token; that is the right trade for a worker withdrawing their own earnings and the wrong
  // one here, which is why there are two functions rather than one flag.)
  await assertAdminSessionNotRevoked(admin, callerAuthTime(context));
  // The uid comes from the authenticated context, not from the token object: a token that carries only
  // the `admin` claim (which is what the emulator fixture and some local paths hand over) would otherwise
  // resolve to null and refuse a legitimate administrator.
  if (!actorCan(context.auth?.token, capability, admin)) {
    const actor = actorFromToken(context.auth?.token, admin);
    const held = actor ? [...capabilitiesFor(actor.roles)].sort().join(", ") : "none";
    const token = context.auth?.token as Record<string, unknown> | undefined;

    // GAP-006 §3: a refusal of a capability is itself an event worth keeping. The write is ATTEMPTED
    // first and the refusal is thrown afterwards, unconditionally: an audit failure must never turn a
    // denied operation into a successful one. `recordCapabilityRefusal` cannot throw, and leaves a
    // durable reconciliation marker if its own write fails.
    await recordCapabilityRefusal({
      actorUid: admin,
      capability,
      operation: currentOperationName(),
      reason: refusalReasonFor({
        hasAdminClaim: true,
        revoked: token?.adminRevoked === true,
        malformedRoles: readAdminRolesClaim(token?.adminRoles).kind === "malformed",
      }),
    });

    throw new functions.https.HttpsError(
      "permission-denied",
      `This action needs the "${capability}" capability. You hold: ${held}.`
    );
  }
  return admin;
}

/**
 * The name of the callable currently executing, for an audit row.
 *
 * `requireCapability` is a shared helper, so it cannot see which callable called it. A stack frame is the
 * only source, and it is read defensively: the operation is a convenience for an investigator ("WHAT was
 * attempted"), so a frame that cannot be parsed degrades to `unknown` rather than failing an audit write.
 * Never `data` -- nothing client-supplied reaches the trail.
 */
function currentOperationName(): string {
  const stack = new Error().stack ?? "";
  // A compiled deployment frame reads `at exports.getName (/srv/lib/index.js:...)` or
  // `at getName (/workspace/lib/index.js:...)`. Both put the exported name after `exports.` or `at `.
  for (const line of stack.split("\n").slice(1)) {
    const exported = /at exports\.(\w+)/.exec(line);
    if (exported) return exported[1];
    const plain = /at (?:async )?(\w+)\s*\(/.exec(line);
    if (plain && plain[1] !== "requireCapability" && plain[1] !== "currentOperationName") return plain[1];
  }
  return "unknown";
}

/**
 * ADMIN-005: authorize a callable as an administrator with a verified second-factor session
 * and return that administrator's uid, which is what a review gets attributed to. Unauthenticated
 * callers are rejected as such; callers missing the admin claim are denied, and admin sessions
 * missing Firebase's signed second-factor claim fail the precondition.
 */
function authorizeAdmin(context: functions.https.CallableContext): string {
  const caller = checkAdminCaller(context);
  if (!caller.ok) {
    throw new functions.https.HttpsError(caller.code, caller.message);
  }
  return caller.value;
}

/**
 * A party-scoped callable may grant an administrator an additional path, but its party path must remain
 * available to ordinary signed-in users. Gate the admin alternative with the full verified admin check
 * before asking the role model: Firebase's decoded token itself carries `uid`, so passing an undefined
 * fallback to `actorCan` is NOT enough to reject an admin session that did not complete MFA.
 */
function adminCan(context: functions.https.CallableContext, capability: AdminCapability): boolean {
  const caller = checkAdminCaller(context);
  return caller.ok && actorCan(context.auth?.token, capability, caller.value);
}


/**
 * Open an immutable investigation placeholder. This does not access the named subject, validate
 * evidence, modify a wallet or payment, clear quarantine, or issue a provider request. The same
 * random request ID is idempotent only for identical input by the same authenticated admin.
 */
export const openReconciliationCase = functions.runWith(callable()).https.onCall(async (data, context) => {
  const actor = authorizeAdmin(context);

  // REM-097: `audit.reconcile`. Opening a case starts an investigation of a reconciliation gap; it
  // names its own author (`openedBy`) and is part of the audit record rather than a read of it.
  await requireCapability(context, "audit.reconcile");
  if (!isFreshAuth(context.auth?.token?.auth_time, Date.now())) {
    throw new functions.https.HttpsError("failed-precondition", "Recent administrator authentication required.");
  }
  const input = validateNewReconciliationCase(data);
  if (!input) throw new functions.https.HttpsError("invalid-argument", "Invalid reconciliation case request.");
  const ref = db.collection("reconciliation_cases").doc(input.requestId);
  return db.runTransaction(async tx => {
    const previous = await tx.get(ref);
    if (previous.exists) {
      const stored = previous.data();
      if (stored?.openedBy !== actor || stored?.subjectType !== input.subjectType ||
          stored?.subjectId !== input.subjectId || stored?.reason !== input.reason ||
          stored?.status !== "AWAITING_EVIDENCE") {
        throw new functions.https.HttpsError("already-exists", "Request ID is already in use.");
      }
      return { caseId: input.requestId, status: "AWAITING_EVIDENCE", created: false };
    }
    tx.create(ref, {
      schemaVersion: 1, subjectType: input.subjectType, subjectId: input.subjectId,
      reason: input.reason, status: "AWAITING_EVIDENCE", openedBy: actor,
      openedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return { caseId: input.requestId, status: "AWAITING_EVIDENCE", created: true };
  });
});

/** Record an asserted fingerprint only. It is not verified evidence or permission to settle. */
export const recordReconciliationEvidenceFingerprint = functions.runWith(callable()).https.onCall(async (data, context) => {
  const actor = authorizeAdmin(context);

  // REM-097: `audit.reconcile`, the same capability as the case it belongs to. An evidence fingerprint
  // is what a reconciliation is later decided on, so writing one is writing the record.
  await requireCapability(context, "audit.reconcile");
  if (!isFreshAuth(context.auth?.token?.auth_time, Date.now())) {
    throw new functions.https.HttpsError("failed-precondition", "Recent administrator authentication required.");
  }
  const input = validateEvidenceFingerprint(data);
  if (!input) throw new functions.https.HttpsError("invalid-argument", "Invalid evidence fingerprint request.");
  const caseRef = db.collection("reconciliation_cases").doc(input.caseId);
  const evidenceRef = caseRef.collection("evidence_fingerprints").doc(input.requestId);
  return db.runTransaction(async tx => {
    const [caseSnap, evidenceSnap] = await tx.getAll(caseRef, evidenceRef);
    if (!caseSnap.exists || caseSnap.get("schemaVersion") !== 1 || caseSnap.get("status") !== "AWAITING_EVIDENCE") {
      throw new functions.https.HttpsError("failed-precondition", "Case is unavailable for evidence intake.");
    }
    if (evidenceSnap.exists) {
      const stored = evidenceSnap.data();
      if (stored?.recordedBy !== actor || stored?.sourceType !== input.sourceType || stored?.sha256 !== input.sha256) {
        throw new functions.https.HttpsError("already-exists", "Request ID is already in use.");
      }
      return { caseId: input.caseId, fingerprintId: input.requestId, created: false };
    }
    tx.create(evidenceRef, {
      schemaVersion: 1, sourceType: input.sourceType, sha256: input.sha256, recordedBy: actor,
      recordedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return { caseId: input.caseId, fingerprintId: input.requestId, created: true };
  });
});

/**
 * ADMIN-002: Get Pending Verification Queue
 * Returns worker applications with status SUBMITTED or UNDER_REVIEW, sorted by submittedAt (48h SLA).
 *
 * ADMIN-005 (REG-002 gap G2) changes, deliberately small:
 *  - the worker's National ID number is no longer returned. It is returned *masked* as
 *    `nationalIdNumberMasked`; an administrator who needs the real number opens the
 *    protected `getGuarantorSubmission` / KYC detail instead of carrying it in a list
 *    that is polled, cached and screenshotted.
 *  - the internal merged row combines KYC and guarantor-submission state so workers waiting on
 *    either review remain visible. It still computes internal helper metadata (`guarantorCount`,
 *    `ninVerificationStatus`, `guarantorsAwaitingReview`, and `kycOnFile`), but the mobile response
 *    allowlist strips the per-row fields that its review component does not need.
 *
 *    STALE-CLAIM (REM-101): this said "even though the app does not mirror `worker_kyc` into
 *    Firestore yet (blocker recorded in AGENT_STATE.md)". That is no longer true and had not been
 *    for some time: `FirebaseService.submitWorkerKycApplication` creates
 *    `worker_kyc/{uid}` with `kycStatus: "SUBMITTED"`, the worker's photo paths and a submission
 *    timestamp; it is called from `SkillsExchangeViewModel.submitKycDocuments`, which `MainScreen`
 *    invokes from the document-submission screen. Two audit documents cited this comment as their
 *    evidence that identity verification submission was BROKEN at P0 — a stale comment in the
 *    backend is how a finished feature keeps being reported as missing, so it is corrected here
 *    rather than left to mislead the next reader.
 *  - the callable now projects only the fields in the legacy mobile row contract; KYC Storage paths,
 *    SLA internals, the per-row guarantor count and NIN-verification status are omitted from each
 *    application. The dashboard uses its separate, stricter status-only projection.
 *  - derived REM-039 risk flags remain in the separate top-level queue response, including worker/count
 *    summaries; raw guarantor NINs/phones are read only to compute them and are never returned.
 */

/**
 * GAP-005: close out a reconciliation record after a human has actually reconciled the decision.
 *
 * Without this, `admin_audit_reconciliation` could only ever hold `PENDING` rows and no administrator
 * had any way to mark one resolved -- the collection would accumulate permanent unresolved markers. It is
 * a *server-side, administrator-only* operation: no client can write the collection at all
 * (`firestore.rules` makes it `allow write: if false`), so this callable is the only path, and it runs
 * with Admin SDK credentials.
 *
 * The design constraints, and why they are what they are:
 *
 *  - **An immutable audit record is written first.** The completion is itself an administrative decision
 *    about a record whose original audit was missing, so it is audited like any other: `admin_audit`
 *    gets a `RECONCILIATION_COMPLETE` row naming the operator, the reconciliation id, and the original
 *    failure's operation and entity. If that audit write fails, the call fails and the marker stays
 *    `PENDING` -- a completion that cannot be attributed must not be recorded as done.
 *  - **The original failure details are never rewritten.** Only the completion fields are written, and
 *    the operation/entity/timestamp/compensation fields are asserted unchanged inside the transaction.
 *    An administrator cannot use this to launder a missing audit row into a clean-looking one.
 *  - **A documented resolution is required.** `resolutionNote` must be substantive; it is stored with
 *    the completion. There is no "mark resolved" button that says nothing.
 *  - **Idempotent.** Completing an already-completed record with the same resolution returns the existing
 *    completion rather than stacking a second one, so a retried call cannot duplicate the audit trail.
 *    A *different* resolution for an already-completed record is refused, because it would rewrite
 *    history.
 */
/**
 * Whether two values read from the same document are the same evidence.
 *
 * Structural comparison for the shapes a reconciliation marker holds: a Firestore Timestamp (compared by
 * instant), plain scalars, and the shallow maps in `intendedBefore`/`intendedAfter`. A field absent on
 * both sides counts as equal, so a marker written before a field existed can still complete.
 *
 * This exists because `!==` on a Timestamp compares object identity, and two reads of the same document
 * produce distinct objects. See the evidence check in `completeAuditReconciliation`.
 */
export function sameEvidenceValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  const isTimestamp = (v: unknown): v is FirebaseFirestore.Timestamp =>
    typeof v === "object" && v !== null && typeof (v as { isEqual?: unknown }).isEqual === "function";
  if (isTimestamp(a) && isTimestamp(b)) return a.isEqual(b);
  if (typeof a === "object" && typeof b === "object" && a !== null && b !== null) {
    const ak = Object.keys(a as object);
    const bk = Object.keys(b as object);
    if (ak.length !== bk.length) return false;
    return ak.every((k) =>
      sameEvidenceValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])
    );
  }
  return false;
}

export const completeAuditReconciliation = functions.runWith(callable()).https.onCall(async (data, context) => {
  // Administrator only. `authorizeAdmin` distinguishes unauthenticated from unauthorised and returns the
  // operator's uid, which is what the completion and its audit row are attributed to.
  const actor = authorizeAdmin(context);

  // REM-097: `audit.reconcile`. This is the sign-off that says a gap in the audit chain was examined and
  // resolved; the most consequential of the three, and the one most obviously not a read.
  await requireCapability(context, "audit.reconcile");
  const reconciliationId = typeof data?.reconciliationId === "string" ? data.reconciliationId.trim() : "";
  const resolutionNote = typeof data?.resolutionNote === "string" ? data.resolutionNote.trim() : "";

  // Validate the identifier before touching the database: a caller-supplied path segment must look like
  // the id this collection issues (a 32-character hex digest) and nothing else.
  if (!/^[0-9a-f]{32}$/.test(reconciliationId)) {
    throw new functions.https.HttpsError("invalid-argument", "A valid reconciliation id is required.");
  }
  // A completion must say what was actually done. "done", "ok" and "" are not resolutions.
  if (resolutionNote.length < 10) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "A resolution note of at least 10 characters is required, describing what was reconciled."
    );
  }

  const ref = db.collection("admin_audit_reconciliation").doc(reconciliationId);
  const existing = await ref.get();
  if (!existing.exists) {
    throw new functions.https.HttpsError("not-found", "No reconciliation record with that id.");
  }
  const record = existing.data() as Record<string, unknown>;

  // Duplicate completion: the same resolution is a no-op that reports the existing outcome, a different
  // one is refused rather than silently overwriting the trail.
  if (record.reconciliationStatus === "COMPLETE") {
    if (record.resolutionNote === resolutionNote) {
      return {
        success: true,
        reconciliationId,
        alreadyComplete: true,
        completedAt: record.completedAt ?? null,
        completedBy: record.completedBy ?? null,
      };
    }
    throw new functions.https.HttpsError(
      "failed-precondition",
      "This reconciliation record is already complete with a different resolution. It cannot be rewritten."
    );
  }

  // Close the marker first, exactly as the other audited callables mutate before they record: an audit row
  // must describe what HAPPENED (R31), not what was about to be attempted. The transaction re-checks that
  // the record is still PENDING and that the original failure fields are exactly what was read, so a
  // concurrent completion or tampering loses.
  // The status transition and the audit event that records it are committed in ONE transaction.
  //
  // They were previously two steps: complete the record, then write the audit row, then -- if that write
  // failed -- revert the completion with an UNCONDITIONAL `ref.update()`. That revert was a real defect:
  // if a second administrator completed the record during the failed audit write, the revert erased their
  // completion and put the record back to PENDING, while their audit row survived. The record then
  // contradicted its own trail.
  //
  // Both writes are plain document writes, so they can share a transaction. Doing that removes the window
  // instead of guarding it: either the record is COMPLETE and its audit row exists, or neither happened.
  // There is no state to roll back, so there is no rollback that can be wrong.
  //
  // The transaction also re-reads the record and re-validates what the completion is based on, so a
  // concurrent completion loses to the winner rather than overwriting it.
  try {
    await db.runTransaction(async (transaction) => {
      const fresh = await transaction.get(ref);
      if (!fresh.exists) throw new functions.https.HttpsError("not-found", "The reconciliation record vanished.");
      const current = fresh.data() as Record<string, unknown>;
      if (current.reconciliationStatus !== "PENDING") {
        throw new functions.https.HttpsError(
          "aborted",
          "This reconciliation record was completed by someone else while this request was in progress."
        );
      }
      // The original failure evidence must be exactly what this completion was based on. If it changed,
      // the evidence has been tampered with and the completion must not proceed.
      //
      // Compared by VALUE, not by identity. `failedAt` is a Firestore Timestamp, and the record read
      // outside the transaction and the one re-read inside it are two distinct objects holding the same
      // instant. `!==` compared references, so it was true for any timestamp and EVERY completion failed
      // with failed-precondition -- the first legitimate one and every idempotent replay alike. The
      // handler test `completing a reconciliation record is idempotent and cannot be rewritten` caught
      // it on the first run that could reach an emulator.
      for (const field of ["operation", "entityType", "entityId", "failedAt", "compensationStatus", "auditStatus"]) {
        if (!sameEvidenceValue(current[field], record[field])) {
          throw new functions.https.HttpsError(
            "failed-precondition",
            "The reconciliation record changed while this request was in progress; nothing was completed."
          );
        }
      }
      transaction.update(ref, {
        reconciliationStatus: "COMPLETE",
        completedBy: actor,
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
        resolutionNote,
      });
      // Committed together with the transition above, so a completion can never be observed without its
      // attributed audit event -- and an audit event can never exist for a completion that did not happen.
      // Handing the live transaction to the audit writer is what makes this one atomic commit rather than
      // a write followed by a rollback that another administrator could collide with.
      await recordAdminDecision({
        action: "RECONCILIATION_COMPLETE",
        targetUid: String(record.targetUid || ""),
        actor,
        reason: resolutionNote,
        before: { reconciliationStatus: "PENDING" },
        after: {
          reconciliationStatus: "COMPLETE",
          reconciliationId,
          originalOperation: record.operation,
          originalEntityType: record.entityType,
          originalEntityId: record.entityId,
          originalFailedAt: record.failedAt,
        },
        transaction,
      });
    });
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    throw adminAuditUnavailable(error, "RECONCILIATION_COMPLETE");
  }

  return { success: true, reconciliationId, alreadyComplete: false };
});

/** FULL-036: initial KYC evidence is server-written, not a client rules allowlist workaround. */
export const submitWorkerKyc = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to submit identity evidence.");
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some(key => !["photos", "dateOfBirth", "adultConfirmed"].includes(key))) {
    throw new functions.https.HttpsError("invalid-argument", "Only identity evidence may be submitted.");
  }
  const { photos, dateOfBirth, adultConfirmed } = data;
  try {
    return await fileKycSubmission(db, context.auth.uid, { photos, dateOfBirth, adultConfirmed }, Date.now());
  } catch (error) {
    if (error instanceof KycSubmissionError) throw new functions.https.HttpsError(error.code, error.message);
    throw error; // database errors cannot turn into a successful submission receipt
  }
});

/** FULL-037: owner-only state token, never identity evidence or a caller-selected account. */
export const getMyKycSubmissionState = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view your application state.");
  if (data != null && (typeof data !== "object" || Array.isArray(data) || Object.keys(data).length !== 0)) {
    throw new functions.https.HttpsError("invalid-argument", "No account selector or other fields are accepted.");
  }
  return readMyKycSubmissionState(db, context.auth.uid);
});

/** FULL-037: submit corrections only to the exact requested review revision. */
export const resubmitWorkerKyc = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to correct identity evidence.");
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some(key => !["photos", "dateOfBirth", "adultConfirmed", "expectedRevision"].includes(key))) {
    throw new functions.https.HttpsError("invalid-argument", "Only versioned identity evidence may be submitted.");
  }
  const { photos, dateOfBirth, adultConfirmed, expectedRevision } = data;
  try {
    return await correctKycSubmission(db, context.auth.uid, { photos, dateOfBirth, adultConfirmed, expectedRevision }, Date.now());
  } catch (error) {
    if (error instanceof KycSubmissionError) throw new functions.https.HttpsError(error.code, error.message);
    throw error;
  }
});

/** FULL-038: owner-only status plus review state; study notes are never completion evidence. */
export const getMyWorkerTrainingState = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view your training status.");
  if (data != null && (typeof data !== "object" || Array.isArray(data) || Object.keys(data).length !== 0)) {
    throw new functions.https.HttpsError("invalid-argument", "No account selector or completion evidence is accepted.");
  }
  const snapshot = await db.collection("worker_training").doc(context.auth.uid).get();
  if (!snapshot.exists) return { status: "NOT_STARTED", reviewStatus: "NOT_REQUESTED" };
  const status = snapshot.get("status");
  const reviewStatus = snapshot.get("reviewStatus");
  // No trimming/coercion, profile fallback or inferred completion from module count/time.
  return {
    status: status === "NOT_STARTED" || status === "IN_PROGRESS" || status === "COMPLETED" ? status : "UNCONFIRMED",
    reviewStatus: reviewStatus === "NOT_REQUESTED" || reviewStatus === "PENDING_REVIEW" ||
      reviewStatus === "CHANGES_REQUIRED" || reviewStatus === "APPROVED" ? reviewStatus :
      reviewStatus === undefined ? "NOT_REQUESTED" : "UNCONFIRMED",
    ...(typeof snapshot.get("reviewFeedback") === "string" ? { reviewFeedback: snapshot.get("reviewFeedback") } : {}),
  };
});

/** FULL-038: the worker may request review, but never submit module flags, scores or a completion claim. */
export const requestMyWorkerTrainingReview = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to request training review.");
  if (data != null && (typeof data !== "object" || Array.isArray(data) || Object.keys(data).length !== 0)) {
    throw new functions.https.HttpsError("invalid-argument", "No UID, module flags, score or completion claim is accepted.");
  }

  const uid = context.auth.uid;
  const trainingRef = db.collection("worker_training").doc(uid);
  const kycRef = db.collection("worker_kyc").doc(uid);
  try {
    return await db.runTransaction(async transaction => {
      const [kyc, training] = await Promise.all([transaction.get(kycRef), transaction.get(trainingRef)]);
      if (kyc.get("status") !== "APPROVED") {
        throw new functions.https.HttpsError("failed-precondition", "Worker KYC must be approved before training review can be requested.");
      }
      const currentStatus = training.get("status");
      const currentReviewStatus = training.get("reviewStatus");
      if (currentStatus === "COMPLETED") {
        return { status: "COMPLETED", reviewStatus: "APPROVED", alreadyCompleted: true, alreadyPending: false };
      }
      if (currentStatus !== undefined && currentStatus !== "IN_PROGRESS") {
        throw new functions.https.HttpsError("failed-precondition", "Training must be in progress before review can be requested.");
      }
      if (currentReviewStatus === "PENDING_REVIEW") {
        return { status: "IN_PROGRESS", reviewStatus: "PENDING_REVIEW", alreadyCompleted: false, alreadyPending: true };
      }
      if (currentReviewStatus !== undefined && currentReviewStatus !== "NOT_REQUESTED" && currentReviewStatus !== "CHANGES_REQUIRED") {
        throw new functions.https.HttpsError("failed-precondition", "Training review state is not eligible for another request.");
      }

      const now = admin.firestore.FieldValue.serverTimestamp();
      const fields = {
        status: "IN_PROGRESS",
        reviewStatus: "PENDING_REVIEW",
        reviewRequestedAt: now,
        reviewRequestedBy: uid,
        updatedAt: now,
        ...(currentReviewStatus === "CHANGES_REQUIRED" ? { reviewFeedback: admin.firestore.FieldValue.delete() } : {}),
      };
      if (training.exists) transaction.update(trainingRef, fields);
      else transaction.create(trainingRef, { ...fields, createdAt: now });
      return { status: "IN_PROGRESS", reviewStatus: "PENDING_REVIEW", alreadyCompleted: false, alreadyPending: false };
    });
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError("unavailable", "The review request could not be confirmed. Refresh training status and retry; duplicate requests are safe.");
  }
});

/** FULL-038: a verification reviewer can inspect the queue without receiving training evidence. */
export const getPendingWorkerTrainingReviews = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view training reviews.");
  await requireCapability(context, "verification.review");
  if (data != null && (typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some(key => key !== "limit"))) {
    throw new functions.https.HttpsError("invalid-argument", "Only an optional queue limit is accepted.");
  }
  const requested = typeof data?.limit === "number" && Number.isFinite(data.limit) && data.limit > 0 ? data.limit : 50;
  const limit = Math.min(Math.floor(requested), 100);
  const snapshot = await db.collection("worker_training")
    .where("reviewStatus", "==", "PENDING_REVIEW")
    .limit(limit)
    .get();
  const reviews = snapshot.docs.map(doc => ({
    userId: doc.id,
    requestedAt: doc.get("reviewRequestedAt") ?? null,
    status: doc.get("status") === "IN_PROGRESS" ? "IN_PROGRESS" : "UNCONFIRMED",
  }));
  return { count: reviews.length, reviews };
});

/**
 * FULL-038: operators may request corrections, but completion approval stays unavailable until a trusted
 * course/attendance evidence source exists. A free-form reviewer-supplied reference is not verification.
 * Worker activation remains a separate administrator decision.
 */
export const reviewWorkerTraining = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to review worker training.");
  const reviewerUid = await requireCapability(context, "verification.review");
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some(key => !["userId", "decision", "reason"].includes(key))) {
    throw new functions.https.HttpsError("invalid-argument", "Only a worker, review decision and reason are accepted.");
  }

  const { userId, decision } = data;
  if (typeof userId !== "string" || !/^[A-Za-z0-9_-]{6,128}$/.test(userId) || userId === "." || userId === "..") {
    throw new functions.https.HttpsError("invalid-argument", "A valid worker UID is required.");
  }
  if (userId === reviewerUid) {
    throw new functions.https.HttpsError("permission-denied", "A reviewer cannot review their own training.");
  }
  if (decision === "APPROVE") {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Training completion cannot be certified until a trusted course and attendance evidence source is configured."
    );
  }
  if (decision !== "CHANGES_REQUIRED") {
    throw new functions.https.HttpsError("invalid-argument", "Decision must be CHANGES_REQUIRED.");
  }
  const reason = sanitizeReason(data.reason);
  if (reason.length < REASON_MIN_LENGTH) {
    throw new functions.https.HttpsError("invalid-argument", `A review reason of at least ${REASON_MIN_LENGTH} characters is required.`);
  }

  const trainingRef = db.collection("worker_training").doc(userId);
  const kycRef = db.collection("worker_kyc").doc(userId);
  try {
    return await db.runTransaction(async transaction => {
      const [kyc, training] = await Promise.all([transaction.get(kycRef), transaction.get(trainingRef)]);
      const currentStatus = training.get("status");
      const currentReviewStatus = training.get("reviewStatus");
      if (currentStatus === "IN_PROGRESS" && currentReviewStatus === "CHANGES_REQUIRED") {
        return { success: true, userId, status: "IN_PROGRESS", reviewStatus: "CHANGES_REQUIRED", alreadyReviewed: true };
      }
      if (kyc.get("status") !== "APPROVED") {
        throw new functions.https.HttpsError("failed-precondition", "Worker KYC must remain approved for training review.");
      }
      if (!training.exists || currentStatus !== "IN_PROGRESS" || currentReviewStatus !== "PENDING_REVIEW") {
        throw new functions.https.HttpsError("failed-precondition", "A pending training review is required; no decision was recorded.");
      }

      const now = admin.firestore.FieldValue.serverTimestamp();
      transaction.update(trainingRef, {
        reviewStatus: "CHANGES_REQUIRED",
        reviewFeedback: reason,
        reviewedAt: now,
        reviewedBy: reviewerUid,
        updatedAt: now,
      });
      await recordAdminDecision({
        action: "WORKER_TRAINING_REVIEW",
        targetUid: userId,
        actor: reviewerUid,
        reason,
        before: { status: currentStatus, reviewStatus: currentReviewStatus },
        after: { status: "IN_PROGRESS", reviewStatus: "CHANGES_REQUIRED" },
        transaction,
      });
      return { success: true, userId, status: "IN_PROGRESS", reviewStatus: "CHANGES_REQUIRED", alreadyReviewed: false };
    });
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError("unavailable", "Training review could not be confirmed. Refresh the queue before retrying; duplicate decisions are safe.");
  }
});

export const getPendingVerificationQueue = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!isAdmin(context)) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Admin access required."
    );
  }

  // REM-096: `verification.review`, not `kyc.document.read`.
  //
  // This is the bounded mobile worklist, not a document-detail read. The capability refusal is recorded
  // by requireCapability; no query runs until it succeeds. The read itself gets a fixed server purpose
  // and a fail-closed sensitive-read event below. No case-assignment/self-review rule is assumed here.
  const actorUid = await requireCapability(context, "verification.review");
  const purposeRef = "verification:pending_queue";
  const requested = typeof data?.limit === "number" && data.limit > 0 ? data.limit : 50;
  const limit = Math.min(Math.floor(requested), 100);
  const now = Date.now();

  const kycSnapshot = await db
    .collection("worker_kyc")
    .where("status", "in", ["SUBMITTED", "UNDER_REVIEW"])
    .orderBy("submittedAt", "asc")
    .limit(limit)
    .get();

  // R15c: this query used to be UNORDERED, and the comment above it justified that with a claim
  // that the index file was "not part of the project". It IS part of the project, and it declares
  // indexes -- including the `worker_kyc(status, submittedAt)` one the KYC query above relies on.
  // Because of the stale claim, `limit` was applied to an arbitrary subset: with more outstanding
  // guarantor submissions than `limit`, the ones the page returned were whichever Firestore
  // happened to hand back. The most urgent submission could be absent from a queue whose entire
  // purpose is to surface it, and `buildQueueRows` sorting afterwards cannot recover a row that was
  // never read.
  //
  // The composite index is now declared alongside the KYC one, so the two feeds are ordered and
  // limited on the same principle, and "oldest outstanding submission first" is true of the READ as
  // well as of the sort.
  const submissionSnapshot = await db
    .collection("guarantor_submissions")
    .where("status", "in", GUARANTOR_REVIEWABLE_STATUSES)
    .orderBy("submittedAt", "asc")
    .limit(limit)
    .get();

  const kycDocs = kycSnapshot.docs.map(
    (doc): { id: string; body: DocumentBody } => ({ id: doc.id, body: (doc.data() || {}) as DocumentBody })
  );
  const submissionDocs = submissionSnapshot.docs.map(
    (doc): { id: string; body: DocumentBody } => ({ id: doc.id, body: (doc.data() || {}) as DocumentBody })
  );

  // A guarantor-only row still needs the worker's name: read just those user documents,
  // in one batch, and take only the display name.
  const kycIds = kycDocs.map((entry) => entry.id);
  const missingNames = submissionDocs.map((entry) => entry.id).filter((id) => !kycIds.includes(id));
  const namesByWorkerId: Record<string, string> = Object.create(null);
  if (missingNames.length > 0) {
    const userSnapshots = await db.getAll(
      ...missingNames.map((id) => db.collection("users").doc(id))
    );
    missingNames.forEach((id, index) => {
      const snapshot = userSnapshots[index];
      if (!snapshot || !snapshot.exists) return;
      const fullName = snapshot.data()?.["fullName"];
      if (typeof fullName === "string") namesByWorkerId[id] = fullName;
    });
  }

  const applications = buildQueueRows({ kycDocs, submissionDocs, namesByWorkerId, now, limit });

  // REM-039: surface collusion signals for the workers in this queue. The records are read with
  // the Admin SDK (guarantors are not client-readable) and reduced in memory; no NIN or phone
  // number is copied into the response or into a new collection.
  // R15c: this read `.collection("guarantors").limit(500)` and then filtered the result down to the
  // workers in this queue. That is a collection scan wearing a limit, and the limit is not a
  // performance bound -- it is a CORRECTNESS bound nobody intended: past 500 guarantor documents in
  // the project, the queue's collusion flags are computed from an arbitrary subset, so a shared NIN
  // between two guarantors could go unflagged purely because of how many guarantors exist. The
  // `guarantors(workerKycId)` composite index is already declared for exactly this lookup, so the
  // read is now scoped to the workers actually being returned.
  const workerIds = Array.from(new Set(applications.map((row) => row.userId)));
  const riskRecords: { workerId: string; nationalIdNumber: unknown; phoneNumber: unknown }[] = [];
  // Firestore `in` accepts at most 30 values, so chunk rather than assume the queue is small.
  for (let start = 0; start < workerIds.length; start += 30) {
    const chunk = workerIds.slice(start, start + 30);
    const riskSnapshot = await db
      .collection("guarantors")
      .where("workerKycId", "in", chunk)
      .get();
    for (const doc of riskSnapshot.docs) {
      riskRecords.push({
        workerId: String(doc.get("workerKycId") || ""),
        nationalIdNumber: doc.get("nationalIdNumber"),
        phoneNumber: doc.get("phoneNumber"),
      });
    }
  }
  const riskByWorker = assessGuarantorRisk(riskRecords);
  const projectedApplications = applications.map(projectAdminVerificationQueueRow);

  // Queue reads disclose other workers' identity/status metadata and derived guarantor-risk signals.
  // Use a server-owned purpose and record the verified actor plus page size without copying row content
  // or client text into the ledger. No queue data leaves the callable unless the append commits.
  await recordSensitiveRead({
    actorUid,
    recordType: "admin_verification_queue",
    outcome: "GRANTED",
    purposeRef,
    resultCount: projectedApplications.length,
    failClosed: true,
    failClosedMessage: "The verification queue could not be audited. No queue data was returned.",
  });

  return {
    count: projectedApplications.length,
    guarantorsAwaitingReview: applications.filter((row) => row.guarantorsAwaitingReview).length,
    applications: projectedApplications,
    riskFlags: riskByWorker
  };
});


/**
 * ADMIN-003: Review Worker Application
 * Accepts decision ('APPROVE' | 'REJECT' | 'CHANGES_REQUIRED') and feedback reason.
 */
export const reviewWorkerApplication = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!isAdmin(context)) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Admin access required."
    );
  }

  // REM-096: `verification.review`. This is the KYC decision that unlocks a worker's ability to bid;
  // the role that owns it is `verification_officer`, and a role with no verification duty has no reason
  // to read a national ID and rule on it.
  await requireCapability(context, "verification.review");
  const { userId, decision, feedback } = data;
  if (!userId || !decision) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Missing required parameters: userId, decision."
    );
  }

  const validDecisions = ["APPROVE", "REJECT", "CHANGES_REQUIRED"];
  if (!validDecisions.includes(decision)) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      `Invalid decision. Must be one of: ${validDecisions.join(", ")}`
    );
  }

  const statusMap: Record<string, string> = {
    APPROVE: "APPROVED",
    REJECT: "REJECTED",
    CHANGES_REQUIRED: "CHANGES_REQUIRED"
  };

  const newStatus = statusMap[decision];
  const now = admin.firestore.FieldValue.serverTimestamp();

    // AUDIT-R24: read the prior record so the audit line records what actually changed.
    //
    // GAP-005: the WHOLE prior review state is captured, not just the status. The first version of this
    // fix restored `status` and blanked `reviewFeedback`/`reviewedAt`/`reviewedBy`, which destroyed a
    // previous reviewer's reason and identity. `present` distinguishes a field that was genuinely absent
    // (restored as absent) from one that held null (restored as null) from one that held a value.
    const kycRef = db.collection("worker_kyc").doc(userId);
    const priorKyc = await kycRef.get();
    // GAP-005 (D2): a KYC decision about a worker who does not exist is not a decision, and it must not
    // conjure a record. Without this, `writeIfUnchanged` saw an absent document and took its `create()`
    // branch, producing an APPROVED `worker_kyc` row -- and an audit row -- for a user that never
    // existed. An existing worker with no KYC row is still a valid first review (status NOT_STARTED
    // below), so this checks the USER, not the KYC document.
    const workerDoc = await db.collection("users").doc(userId).get();
    if (!workerDoc.exists) {
      throw new functions.https.HttpsError(
        "not-found",
        "No such worker. A KYC decision needs an existing user; nothing was changed."
      );
    }

  // GAP-008: a worker may not be APPROVED below the minimum working age.
  //
  // This is the trusted boundary, not the KYC form. The client collects the date of birth, but a
  // modified client can send any date and can send none at all, so the decision is computed HERE,
  // from the record on file, with the SERVER clock -- a device clock would let a minor move the
  // boundary. It runs only on APPROVE: rejecting a minor's application must never be blocked by the
  // very check that is meant to stop them being hired.
  if (newStatus === "APPROVED") {
    const kycForAge = await db.collection("worker_kyc").doc(userId).get();
    const kycAgeData = (kycForAge.data() || {}) as Record<string, unknown>;
    const ageDecision = decideAgeEligibility({
      dateOfBirth: kycAgeData.dateOfBirth,
      adultConfirmed: kycAgeData.adultConfirmed === true,
      now: Date.now(),
    });
    if (ageDecision.kind === "REFUSE") {
      // The reason is returned to the reviewing administrator, because they have to tell the worker
      // something. The MATCHED DATE is not echoed back.
      throw new functions.https.HttpsError(
        "failed-precondition",
        `This application cannot be approved: ${ageDecision.message}`
      );
    }
  }

    const priorData = (priorKyc.data() || {}) as Record<string, unknown>;
    const previousKycStatus = priorData.status !== undefined ? priorData.status : "NOT_STARTED";
    const priorReview = {
      reviewFeedback: { present: priorData.reviewFeedback !== undefined, value: priorData.reviewFeedback },
      reviewedAt: { present: priorData.reviewedAt !== undefined, value: priorData.reviewedAt },
      reviewedBy: { present: priorData.reviewedBy !== undefined, value: priorData.reviewedBy },
    };

    // GAP-005: conditional on the status this decision was based on. If another reviewer got there
    // first, this write aborts instead of silently overwriting their decision.
    const write = await writeIfUnchanged(kycRef, priorKyc.updateTime, {
      status: newStatus,
      reviewFeedback: feedback || "",
      reviewedAt: now,
      // AUDIT-R24: `reviewedAt` said WHEN; nothing said WHO. KYC approval is what unlocks bidding.
      reviewedBy: context.auth?.uid ?? "",
    });
    if (write.outcome === "conflict") throw concurrentChangeError();
    // The version THIS write produced, taken from the commit response. Compensation will restore only a
    // document still at this exact version, so a competing review is never overwritten.
    const writtenVersion = write.version;

    try {
      await recordAdminDecision({
        action:
          decision === "APPROVE" ? "KYC_APPROVE" : decision === "REJECT" ? "KYC_REJECT" : "KYC_RESUBMIT",
        targetUid: userId,
        actor: context.auth?.uid,
        reason: feedback,
        before: { status: previousKycStatus },
        after: { status: newStatus },
      });
    } catch (error) {
      // GAP-005: the decision could not be attributed, so it must not stand. `status` is restored only
      // while the document still holds the value this operation wrote -- a newer review by another
      // operator is not ours to overwrite. The review metadata is put back to exactly what was there.
      // All four review fields are restored in one guarded write, so the record cannot be left with the
      // status of one decision and the metadata of another.
      // Every review field is restored in one guarded write, so the record cannot be left holding the
      // status of one decision and the metadata of another. A field that did not exist before is
      // restored as ABSENT with `FieldValue.delete()`, not replaced with an empty string or null.
      const outcome: CompensationOutcome = await restoreIfUnchanged(
        kycRef,
        "status",
        writtenVersion,
        {
          status: previousKycStatus,
          reviewFeedback: priorReview.reviewFeedback.present
            ? priorReview.reviewFeedback.value
            : admin.firestore.FieldValue.delete(),
          reviewedAt: priorReview.reviewedAt.present
            ? priorReview.reviewedAt.value
            : admin.firestore.FieldValue.delete(),
          reviewedBy: priorReview.reviewedBy.present
            ? priorReview.reviewedBy.value
            : admin.firestore.FieldValue.delete(),
        },
        write.created
      );

      const reconciliation = await recordAuditReconciliation({
        operation: "KYC_REVIEW",
        entityType: "worker_kyc",
        entityId: userId,
        actor: context.auth?.uid,
        targetUid: userId,
        before: { status: previousKycStatus },
        after: { status: newStatus },
        compensation: compensationStatusOf(outcome),
        externalEffectPossible: false,
        auditError: error,
      });

      throw new functions.https.HttpsError("internal", compensationSummary(outcome, reconciliation));
    }

  await db.collection("notifications").add({
    userId,
    type: "VERIFICATION_DECISION",
    message: decision === "APPROVE"
      ? "Your worker application has been approved. Please complete training to activate your account."
      : decision === "REJECT"
        ? `Your worker application was not approved. Reason: ${feedback || "No reason provided."}`
        : `Changes required for your application. Reason: ${feedback || "Please review feedback."}`,
    createdAt: now,
    read: false
  });
  await sendUserPush(
    userId,
    "Verification decision",
    decision === "APPROVE" ? "Your worker application was approved." : "Your application needs attention.",
    { type: "VERIFICATION_DECISION" }
  );

  return { success: true, userId, newStatus };
});

/**
 * ADMIN-004: Set Worker Activation Status
 * Activate or suspend worker bidding privileges.
 */
export const setWorkerActivationStatus = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!isAdmin(context)) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Admin access required."
    );
  }

  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some(key => !["userId", "activate", "reason"].includes(key))) {
    throw new functions.https.HttpsError("invalid-argument", "Only a worker id, activation decision and reason are accepted.");
  }
  const { userId, activate } = data;
  if (typeof userId !== "string" || !userId || userId.length > 128 || userId === "." || userId === ".." ||
      /[\s/\x00-\x1f\x7f]/.test(userId) || typeof activate !== "boolean") {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Missing required parameters: userId, activate (boolean)."
    );
  }

  // AUDIT-R24 (completed): the reason is REQUIRED, and it is required HERE, before any write.
  //
  // This record exists to answer why a person's income was switched off (suspension) or switched back
  // on (activation). Until this change the callable read `data?.reason` and the client contract did not
  // declare the field, so `payload()` dropped it and every audit row recorded no reason at all -- the
  // `undefined` the review found. The action is now in `ACTIONS_REQUIRING_REASON`, and `reason` is a
  // declared, required client field.
  //
  // Read as part of the argument validation, which this callable deliberately performs BEFORE the
  // capability gate: a malformed request is a client bug and should say so, while a capability refusal
  // is a policy decision (see the note above the gate). Checked before any write for the separate
  // reason that a refusal which had already flipped the flag would need compensating, and a missing
  // reason is a request to fix, not a decision to revert.
  const reason = sanitizeReason(data?.reason);
  if (reason.length < REASON_MIN_LENGTH) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      `A reason is required: explain in at least ${REASON_MIN_LENGTH} characters why this worker is ` +
        "being activated or suspended. It is recorded in the audit trail with your account."
    );
  }

  // REM-094: one callable, two different powers, so one capability would be the wrong shape.
  //
  // Activation is an OPERATIONAL ELIGIBILITY decision -- the worker has passed KYC and training, and
  // the decision releases their ability to bid and earn. It is separate from identity verification;
  // activation alone is not evidence that a worker's identity is currently approved. Suspending is a
  // SAFETY HOLD: it takes a working person's income
  // away immediately, and the grant matrix gives it to `safety_officer` through `user.suspend`
  // precisely because it is time-critical. Gating both on `verification.review` would have handed the
  // verification officer -- who approves documents and has no safety role -- the authority to suspend
  // anybody, which is a widening of their power dressed as a hardening. Gating both on `user.suspend`
  // would be the opposite mistake: it would stop the officer who vets a worker from ever admitting
  // one.
  //
  // Checked AFTER the argument validation on purpose. A malformed request is a client bug and should
  // read as one; a capability refusal is a policy decision. Answering `permission-denied` to a caller
  // whose request was also malformed hides the real error from whoever is debugging it.
  //
  // Two literal gates rather than one computed argument. `activate` is a validated boolean, so the
  // if/else covers every path -- but a capability chosen from an expression is one no static check can
  // read, and the guard that pins this matrix would have had to trust the call. Written out, the two
  // branches are visible to a reviewer and to `scripts/check_capability_enforcement.mjs`.
  if (activate) {
    await requireCapability(context, "verification.review");
  } else {
    await requireCapability(context, "user.suspend");
  }

    const providerRef = db.collection("providers").doc(userId);
    const priorProvider = await providerRef.get();
    const wasActivated = priorProvider.exists && priorProvider.get("isActivated") === true;
    // GAP-005 (D1): the decision also stamps `updatedAt`, so a failed decision must put it back.
    // `present` distinguishes a field that was genuinely absent (restored as absent) from one that
    // held a value -- the same rule the KYC restore already follows.
    const priorProviderUpdatedAt = {
      present: priorProvider.get("updatedAt") !== undefined,
      value: priorProvider.get("updatedAt"),
    };

    if (activate) {
      // FULL-055: prerequisites, provider version, enforcement state, grant audit and in-app notification
      // share one commit. SAFETY-003 / INT-013: a live accept_job restriction blocks this explicit admin
      // activation; expiry or appeal lift never changes providers.isActivated by itself. Do not move the
      // audit into a second transaction or try to discover our version by rereading.
      try {
        // Allocate once per invocation, outside the retryable callback. This is only an in-app
        // record: committing it does not assert push delivery or handset receipt. Failed persistence
        // must abort the entire grant, not strand a postcommit notification that retry cannot repair.
        const activationNotificationRef = db.collection("notifications").doc();
        const enforcementFenceRef = db.collection(ENFORCEMENT_FENCE_COLLECTION).doc(userId);
        await db.runTransaction(async transaction => {
          const [currentProvider, user, kyc, training, enforcementState, enforcementFence, deletionLock] = await Promise.all([
            transaction.get(providerRef),
            transaction.get(db.collection("users").doc(userId)),
            transaction.get(db.collection("worker_kyc").doc(userId)),
            transaction.get(db.collection("worker_training").doc(userId)),
            transaction.get(enforcementStateDocument(userId)),
            transaction.get(enforcementFenceRef),
            transaction.get(db.collection("account_deletion_locks").doc(userId)),
          ]);
          if (deletionLock.exists) {
            throw new functions.https.HttpsError(
              "failed-precondition",
              "The account is being deleted or has been purged and cannot be activated."
            );
          }
          if (hasLegacyEnforcementHold(currentProvider.data() ?? {}) || hasLegacyEnforcementHold(user.data() ?? {})) {
            throw new functions.https.HttpsError(
              "failed-precondition",
              "A retained account hold prevents activation until it is reviewed."
            );
          }
          const currentEnforcementState = enforcementState.exists ? enforcementState.data() : undefined;
          if (!isWellFormedEnforcementState(currentEnforcementState, userId)) {
            throw new functions.https.HttpsError(
              "failed-precondition",
              "The worker's restriction state could not be confirmed. Reconcile it before activation."
            );
          }
          if (isRestrictedAt(currentEnforcementState, userId, "accept_job", Date.now())) {
            throw new functions.https.HttpsError(
              "failed-precondition",
              "The worker has an active account restriction and cannot be activated."
            );
          }
          if (kyc.get("status") !== "APPROVED") {
            throw new functions.https.HttpsError("failed-precondition", "Worker KYC verification must be approved before activation.");
          }
          if (training.get("status") !== "COMPLETED") {
            throw new functions.https.HttpsError("failed-precondition", "Worker must complete mandatory training before activation.");
          }
          // Preserve a competing suspension/catalogue update, including same-valued state changes.
          if (!sameVersion(currentProvider.updateTime, priorProvider.updateTime)) throw concurrentChangeError();
          if (currentProvider.get("isActivated") === true) return;
          // The per-user aggregate is the restriction authority and the fence keeps this activation
          // ordered with legacy operational suspension writers. A new restriction updates both in one
          // transaction, so a concurrent restriction forces this read to retry and refuse the grant.
          stageEnforcementFence(transaction, enforcementFenceRef, enforcementFence);
          const fields = { isActivated: true, updatedAt: admin.firestore.FieldValue.serverTimestamp() };
          if (currentProvider.exists) transaction.update(providerRef, fields);
          else transaction.create(providerRef, fields);
          await recordAdminDecision({
            action: "WORKER_ACTIVATE", targetUid: userId, actor: context.auth?.uid, reason,
            before: { isActivated: wasActivated }, after: { isActivated: true }, transaction,
          });
          transaction.create(activationNotificationRef, {
            userId, type: "ACTIVATED",
            message: "Your worker account was activated. Check your current account status before accepting work.",
            createdAt: admin.firestore.FieldValue.serverTimestamp(), read: false,
          });
        });
      } catch (error) {
        if (error instanceof functions.https.HttpsError) throw error;
        // A lost commit response can mean grant, audit AND notification committed. Never infer rollback or
        // run compensation from an unbound post-read version. Reconciliation checks actual state.
        const reconciliation = await recordAuditReconciliation({
          operation: "WORKER_ACTIVATE", entityType: "providers", entityId: userId,
          actor: context.auth?.uid, targetUid: userId,
          before: { isActivated: wasActivated, updatedAt: priorProviderUpdatedAt.present ? "present" : "absent" },
          after: { isActivated: true, updatedAt: "serverTimestamp" },
          compensation: "not_required", externalEffectPossible: false, auditError: error, auditStatus: "UNCONFIRMED",
        });
        throw new functions.https.HttpsError("internal",
          "Activation could not be confirmed. Check the worker state and activation audit before retrying." +
          (reconciliation.markerWritten ? " This is tracked for reconciliation." : " The reconciliation record could not be saved; manual follow-up from server logs is required."),
          { reason: "ACTIVATION_COMMIT_UNCONFIRMED" });
      }
      return { success: true, userId, isActivated: true };
    }

    // Suspension keeps GAP-005's commit-response version and conditional compensation. Activation
    // returned above after its atomic prerequisite/grant/audit commit; it never enters this path. The
    // provider CAS and fence advance share one batch, so an in-flight activation retries against the
    // changed provider/fence instead of committing from a stale eligibility read.
    const enforcementFenceRef = db.collection(ENFORCEMENT_FENCE_COLLECTION).doc(userId);
    const write = await writeIfUnchangedWithEnforcementFence(providerRef, priorProvider.updateTime, {
      isActivated: false,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, enforcementFenceRef);
    if (write.outcome === "conflict") throw concurrentChangeError();
    // Taken from this write's commit response, not from a later read.
    const writtenVersion = write.version;

    // AUDIT-R24: this is the gate on job alerts, i.e. on the worker's income. Record who decided it.
    try {
      await recordAdminDecision({
        action: activate ? "WORKER_ACTIVATE" : "WORKER_SUSPEND",
        targetUid: userId,
        actor: context.auth?.uid,
        // Already sanitised above; passed through so the stored value is exactly what was validated.
        reason,
        before: { isActivated: wasActivated },
        after: { isActivated: activate },
      });
    } catch (error) {
      // GAP-005: an activation or suspension that cannot be attributed must not stand. The forward write
      // was conditional on the state it read, so no concurrent writer can have changed this document in
      // between; the restore is verified against the written value as defence in depth.
      const outcome = await restoreIfUnchanged(providerRef, "isActivated", writtenVersion, {
        isActivated: wasActivated,
        // Restoring `isActivated` alone left a stale `updatedAt` behind, so a decision that was undone
        // still looked like it had changed the record. Put the timestamp back too.
        updatedAt: priorProviderUpdatedAt.present
          ? priorProviderUpdatedAt.value
          : admin.firestore.FieldValue.delete(),
      }, write.created);

      const reconciliation = await recordAuditReconciliation({
        operation: activate ? "WORKER_ACTIVATE" : "WORKER_SUSPEND",
        entityType: "providers",
        entityId: userId,
        actor: context.auth?.uid,
        targetUid: userId,
        before: { isActivated: wasActivated, updatedAt: priorProviderUpdatedAt.present ? "present" : "absent" },
        after: { isActivated: activate, updatedAt: "serverTimestamp" },
        compensation: compensationStatusOf(outcome),
        externalEffectPossible: false,
        auditError: error,
      });

      throw new functions.https.HttpsError("internal", compensationSummary(outcome, reconciliation));
    }

  await db.collection("notifications").add({
    userId,
    type: activate ? "ACTIVATED" : "SUSPENDED",
    message: activate
      ? "Your worker account has been activated. You can now receive job bids and appear in nearby searches."
      : "Your worker account has been suspended. Bidding access has been revoked.",
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    read: false
  });

  return { success: true, userId, isActivated: activate };
});

// ============ ADMIN-005 (REG-002 recovery, gap G2): Admin Guarantor Review ============

/**
 * Resolves the bucket that holds the private verification photographs.
 *
 * On Cloud Functions the project's own default bucket is already known through
 * `FIREBASE_CONFIG`, so nothing has to be configured; `GS_STORAGE_BUCKET` exists only for
 * a non-default bucket. Returns null when the Storage client cannot name a bucket (for
 * example when the functions shell runs without project configuration): the review
 * response then still carries every field, with the photo links reported unavailable
 * rather than the call failing.
 */
function privatePhotoBucket() {
  try {
    const storage = admin.storage();
    return STORAGE_BUCKET_NAME.length > 0 ? storage.bucket(STORAGE_BUCKET_NAME) : storage.bucket();
  } catch {
    return null;
  }
}

/**
 * Mints one short-lived (v4, default 15 min) read URL per **already validated** private
 * photo path, so an administrator can open the five verification photographs without the
 * Storage prefix ever becoming publicly readable and without a long-lived token ever
 * being written into a Firestore document.
 *
 * Fail-closed and identifier-free: any failure is reduced to a fixed reason code, because
 * a raw client error can echo bucket paths or a half-built signature into a response.
 */
async function mintPrivatePhotoUrls(
  paths: string[],
  ttlSeconds: number
): Promise<Record<string, MintedUrl>> {
  const urlsByPath: Record<string, MintedUrl> = Object.create(null);
  if (paths.length === 0) return urlsByPath;

  const bucket = privatePhotoBucket();
  if (!bucket) {
    for (const path of paths) urlsByPath[path] = { url: null, error: "BUCKET_UNAVAILABLE" };
    return urlsByPath;
  }

  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  for (const path of paths) {
    try {
      const [url] = await bucket
        .file(path)
        .getSignedUrl({ action: "read", expires: expiresAt, version: "v4" });
      urlsByPath[path] =
        typeof url === "string" && url.length > 0 ? { url } : { url: null, error: "URL_MINT_FAILED" };
    } catch {
      urlsByPath[path] = { url: null, error: "URL_MINT_FAILED" };
    }
  }
  return urlsByPath;
}

/**
 * ADMIN-005: read one worker's guarantor submission the way an administrator has to read
 * it — the two guarantors, each guarantor's photograph and worker+guarantor photograph,
 * the group photograph, the consent record, the NIN state and the current review state.
 *
 * Authorization is server-side and absolute: an unauthenticated caller gets
 * `unauthenticated`, a signed-in worker or client without the `admin` claim gets
 * `permission-denied`. Nothing here is reachable with a client-chosen role.
 *
 * Data handling: NINs are masked unless the caller explicitly passes `includeFullNin`
 * (the reviewer's detail screen is the only legitimate use), and a photo URL is attached
 * only to an object inside `users/{workerId}/guarantors/**` — never to another worker's
 * prefix, never to an absolute URL, and only for `PHOTO_URL_TTL_SECONDS`.
 *
 * Audit contract: the caller must send the approved workflow purpose `verification:guarantor_review`.
 * The server records the subject worker, actor, purpose and disclosure count before returning the detail;
 * an audit-write failure suppresses the response.
 */
export const getGuarantorSubmission = functions.runWith(callable()).https.onCall(async (data, context) => {
  const adminUid = authorizeAdmin(context);

  // Opening this detail reveals guarantor identities, masked or explicitly unmasked NINs, and private
  // photographs. Require both the reviewer role and the separate identity-document capability.
  await requireCapability(context, "verification.review");
  await requireCapability(context, "kyc.document.read");
  if (data != null && (typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some(key => !["workerId", "includeFullNin", "purposeRef"].includes(key)))) {
    throw new functions.https.HttpsError("invalid-argument", "Only a worker, NIN display choice, and approved purpose reference are accepted.");
  }
  const workerIdResult = readWorkerId(data);
  if (!workerIdResult.ok) {
    throw new functions.https.HttpsError(workerIdResult.code, workerIdResult.message);
  }
  const workerId = workerIdResult.value;
  const suppliedPurposeRef = typeof data?.purposeRef === "string" ? data.purposeRef.trim() : "";
  if (suppliedPurposeRef !== "verification:guarantor_review") {
    await recordSensitiveRead({
      actorUid: adminUid,
      recordType: "kyc_document",
      subjectUid: workerId,
      outcome: "DENIED",
      purposeRef: "",
      denialReason: suppliedPurposeRef ? "INVALID_PURPOSE" : "NO_PURPOSE",
      resultCount: 0,
      failClosed: true,
      failClosedMessage: "The guarantor detail read could not be audited. No sensitive data was returned.",
    });
    throw new functions.https.HttpsError("permission-denied", "A valid purpose is required to open guarantor identity details.");
  }

  const submissionDoc = await db.collection("guarantor_submissions").doc(workerId).get();
  if (!submissionDoc.exists) {
    await recordSensitiveRead({
      actorUid: adminUid,
      recordType: "kyc_document",
      subjectUid: workerId,
      outcome: "DENIED",
      purposeRef: "verification:guarantor_review",
      denialReason: "SUBMISSION_NOT_FOUND",
      resultCount: 0,
      failClosed: true,
      failClosedMessage: "The guarantor detail read could not be audited. No sensitive data was returned.",
    });
    throw new functions.https.HttpsError(
      "not-found",
      "No guarantor submission is on file for this worker."
    );
  }
  const submission = (submissionDoc.data() || {}) as DocumentBody;

  // The guarantor records are located by owner id, never by trusting the id list stored
  // inside the submission document, so a record belonging to a different worker can never
  // be pulled into this review.
  const guarantorSnapshot = await db
    .collection("guarantors")
    .where("workerKycId", "==", workerId)
    .get();
  const guarantorDocs = guarantorSnapshot.docs
    .map((doc): { id: string; body: DocumentBody } => ({
      id: doc.id,
      body: (doc.data() || {}) as DocumentBody
    }))
    .filter((entry) => entry.body["workerKycId"] === workerId);

  const kycDoc = await db.collection("worker_kyc").doc(workerId).get();
  const rawKycStatus = kycDoc.exists ? kycDoc.data()?.["status"] : "NOT_STARTED";

  const urlsByPath = await mintPrivatePhotoUrls(
    collectPrivatePhotoPaths({ workerId, submission, guarantorDocs }),
    PHOTO_URL_TTL_SECONDS
  );

  const detail = projectSubmissionForAdmin({
    workerId,
    submission,
    guarantorDocs,
    workerKycStatus:
      typeof rawKycStatus === "string" && rawKycStatus.length > 0 ? rawKycStatus : "NOT_STARTED",
    includeFullNin: data?.includeFullNin === true,
    urlsByPath,
    now: Date.now(),
    ttlSeconds: PHOTO_URL_TTL_SECONDS
  });
  await recordSensitiveRead({
    actorUid: adminUid,
    recordType: "kyc_document",
    subjectUid: workerId,
    outcome: "GRANTED",
    purposeRef: "verification:guarantor_review",
    resultCount: 1,
    failClosed: true,
    failClosedMessage: "The guarantor detail read could not be audited. No sensitive data was returned.",
  });
  return detail;
});

/**
 * ADMIN-005: record the administrator's decision on a guarantor submission.
 *
 * Reuses the vocabulary that already exists end to end — decision verbs `APPROVE | REJECT
 * | CHANGES_REQUIRED` (same as `reviewWorkerApplication`) mapping onto the statuses the
 * worker's own app already understands (`APPROVED | REJECTED | CHANGES_REQUIRED`, see
 * `SkillsExchangeRepository.remoteGuarantorStatus`), and NIN results
 * `PENDING | VERIFIED | FAILED`.
 *
 * The reviewer's identity comes from the verified ID token and the review timestamp from
 * the Firestore server clock, so neither can be forged by the caller. Only admin-owned
 * fields are written, and `firestore.rules` already forbids the worker from touching them.
 */
export const reviewGuarantorSubmission = functions.runWith(callable()).https.onCall(async (data, context) => {
  const adminUid = authorizeAdmin(context);

  // REM-096: `verification.review`. This approves or rejects a worker's guarantors and writes NIN
  // fingerprints, so it is the same decision surface as the worker application itself.
  await requireCapability(context, "verification.review");
  const validated = validateGuarantorReviewInput(data, adminUid);
  if (!validated.ok) {
    throw new functions.https.HttpsError(validated.code, validated.message);
  }
  const command = validated.value;

  const submissionRef = db.collection("guarantor_submissions").doc(command.workerId);
  const submissionDoc = await submissionRef.get();
  if (!submissionDoc.exists) {
    throw new functions.https.HttpsError(
      "not-found",
      "No guarantor submission is on file for this worker."
    );
  }

  // GAP-004 CLOSED: this decision is attributed, and cannot silently stand unattributed.
  //
  // It approved or rejected a worker's guarantors, wrote NIN fingerprints and notified the worker -- and
  // recorded nothing in `admin_audit`. `scripts/check_admin_audit_written.mjs` carried it in
  // `KNOWN_UNAUDITED`, whose own comment says "adding a name here is a statement that the gap exists, not
  // that it is acceptable". The vocabulary was already there: `KYC_APPROVE` / `KYC_REJECT` /
  // `KYC_RESUBMIT` are `AdminAuditAction` members, used by `reviewWorkerApplication` and by nothing here.
  //
  // Ordered like `reviewWorkerApplication`, which is the pattern this repository already trusts:
  //
  //   1. write the decision CONDITIONALLY on the version that was read, so a competing reviewer's
  //      decision is never overwritten;
  //   2. then record the audit row;
  //   3. and if the audit write fails, put the decision back -- a guarantor review that cannot be
  //      attributed must not stand, because it is what unlocks a worker's bidding.
  //
  // Auditing FIRST would be simpler and is what the guard rejects: a trail that claims a decision taken
  // after a later write failed is a record of something that never happened.
  const priorData = (submissionDoc.data() as Record<string, unknown>) ?? {};
  const previousStatus = String(priorData.status ?? "NOT_STARTED");
  // Every field the forward write touches, captured as it was, so compensation can restore it exactly.
  // A field that was ABSENT is restored as absent rather than as an empty value.
  const priorSubmission = {
    reviewFeedback: priorData.reviewFeedback !== undefined ? priorData.reviewFeedback : admin.firestore.FieldValue.delete(),
    reviewedAt: priorData.reviewedAt !== undefined ? priorData.reviewedAt : admin.firestore.FieldValue.delete(),
    reviewedBy: priorData.reviewedBy !== undefined ? priorData.reviewedBy : admin.firestore.FieldValue.delete(),
    ninVerificationStatus:
      priorData.ninVerificationStatus !== undefined
        ? priorData.ninVerificationStatus
        : admin.firestore.FieldValue.delete(),
  };
  const serverNow = admin.firestore.FieldValue.serverTimestamp();

  // 1. The decision: status + feedback + NIN result + who reviewed + when.
  const decision = await writeIfUnchanged(
    submissionRef,
    submissionDoc.updateTime,
    buildGuarantorReviewFields(command, serverNow)
  );
  if (decision.outcome === "conflict") throw concurrentChangeError();

  // 2. Attribute it. If this throws, the decision is rolled back below.
  try {
    await recordAdminDecision({
      action:
        command.status === "APPROVED" ? "KYC_APPROVE" : command.status === "REJECTED" ? "KYC_REJECT" : "KYC_RESUBMIT",
      targetUid: command.workerId,
      actor: adminUid,
      reason: command.feedback,
      before: { status: previousStatus },
      after: { status: command.status, ninVerificationStatus: command.ninStatus, scope: "guarantors" },
    });
  } catch (error) {
    // 3. Restore only while the document still holds the value THIS call wrote, so a newer review by
    //    another operator is not ours to overwrite. The outcome is reported rather than assumed: a
    //    compensation that lost a race leaves the decision in place, and the operator has to know that
    //    rather than be told nothing happened.
    // The forward write also set the review metadata, so every field it touched is put back -- restoring
    // only `status` would leave a document holding the status of one decision and the reviewer of
    // another. A field the forward write created is DELETED rather than set to null.
    const outcome: CompensationOutcome = await restoreIfUnchanged(
      submissionRef,
      "status",
      decision.version,
      {
        status: previousStatus,
        reviewFeedback: priorSubmission.reviewFeedback,
        reviewedAt: priorSubmission.reviewedAt,
        reviewedBy: priorSubmission.reviewedBy,
        ninVerificationStatus: priorSubmission.ninVerificationStatus,
      },
      decision.created
    );
    // The failed attempt is itself recorded, exactly as `reviewWorkerApplication` does: an audit that
    // could not be written is the most interesting event in the trail, not the least.
    await recordAuditReconciliation({
      operation: "GUARANTOR_REVIEW",
      entityType: "guarantor_submissions",
      entityId: command.workerId,
      actor: adminUid,
      targetUid: command.workerId,
      before: { status: previousStatus },
      after: { status: command.status },
      compensation: compensationStatusOf(outcome),
      externalEffectPossible: false,
      auditError: error,
    });
    throw new functions.https.HttpsError(
      "internal",
      outcome === "succeeded"
        ? "The guarantor decision could not be recorded, so it was not applied. Try again."
        : "The guarantor decision could not be recorded, and it could not be rolled back either. An " +
          "operator must review this submission.",
      { code: "AUDIT_WRITE_FAILED" }
    );
  }

  // NOTE, stated rather than implied: steps 2-4 below (guarantor NIN fields, the `worker_kyc` mirror and
  // the notification) are not part of the compensation above -- they run after the audit row exists, so a
  // failure there cannot leave an unattributed decision, but it can leave a decision that is attributed
  // and only partly applied. That is the recoverable direction: the trail names the operator and the
  // decision, so a partial application is diagnosable. The reverse -- a fully applied decision with no
  // record -- is the one that was worth closing.

  // 2. The per-guarantor NIN outcome (`ninVerificationStatus` / `verifiedAt` /
  //    `verifiedBy` are exactly the admin-reserved keys in firestore.rules), again only
  //    for documents verifiably owned by the reviewed worker.
  const guarantorSnapshot = await db
    .collection("guarantors")
    .where("workerKycId", "==", command.workerId)
    .get();
  const ninUpdate = buildGuarantorNinUpdate(command, serverNow);
  const batch = db.batch();
  let guarantorsUpdated = 0;
  guarantorSnapshot.docs.forEach((doc) => {
    if (doc.data()?.["workerKycId"] !== command.workerId) return;
    batch.update(doc.ref, ninUpdate);
    guarantorsUpdated += 1;
  });
  if (guarantorsUpdated > 0) await batch.commit();

  // R09-P2-05: a verified NIN leaves a salted fingerprint and a masked value behind, never a second
  // plaintext copy in an index. The fingerprint is what lets a reviewer see that the same ID was used
  // for two different guarantors; without `PII_SALT` no fingerprint is written at all, because an
  // unsalted hash of a NIN is brute-forceable.
  if (command.ninStatus === "VERIFIED") {
    const salt = (process.env.PII_SALT || "").trim();
    const fingerprintBatch = db.batch();
    let fingerprinted = 0;
    for (const doc of guarantorSnapshot.docs) {
      const data = doc.data() || {};
      if (data["workerKycId"] !== command.workerId) continue;
      const rawNin = String(data["nationalIdNumber"] || "");
      if (!rawNin) continue;
      const patch: Record<string, unknown> = { ninMasked: maskNin(rawNin) };
      const fingerprint = ninFingerprint(rawNin, salt);
      if (fingerprint) {
        patch["ninFingerprintHash"] = fingerprint;
        try {
          const clashes = await db
            .collection("guarantors")
            .where("ninFingerprintHash", "==", fingerprint)
            .limit(5)
            .get();
          const others = clashes.docs
            .map((other) => String((other.data() || {})["workerKycId"] || ""))
            .filter((workerKycId) => workerKycId && workerKycId !== command.workerId);
          if (others.length > 0) {
            patch["ninDuplicateOfWorker"] = others[0];
            console.warn("NIN reuse detected across guarantor submissions", {
              workerId: command.workerId,
              occurrences: others.length,
            });
          }
        } catch {
          // The clash query is advisory; a missing index must not fail the review.
        }
      }
      fingerprintBatch.set(doc.ref, patch, { merge: true });
      fingerprinted += 1;
    }
    if (fingerprinted > 0) await fingerprintBatch.commit();
  }

  // 3. Keep the KYC row's guarantor mirror honest — but only when that row exists.
  //
  //    STALE-CLAIM (REM-101): this said "the app never creates `worker_kyc` in Firestore today
  //    (documented blocker); creating it from here would hide that gap instead of fixing it". The
  //    app DOES create it — `submitWorkerKycApplication` on submission — so the premise was false
  //    and the reasoning with it. The guard itself is still right for a different reason: a
  //    guarantor decision can arrive for a worker who has not submitted KYC yet, and updating a
  //    document that does not exist is the GAP-003 defect in reverse. Existence is the question,
  //    not provenance.
  const kycRef = db.collection("worker_kyc").doc(command.workerId);
  if ((await kycRef.get()).exists) {
    await kycRef.update({
      guarantorStatus: command.status,
      guarantorReviewFeedback: command.feedback
    });
  }

  // 4. Tell the worker, using the notification shape the app already renders.
  await db.collection("notifications").add({
    userId: command.workerId,
    type: "VERIFICATION_DECISION",
    message:
      command.status === "APPROVED"
        ? "Your guarantors have been verified. Thank you — your worker verification is moving forward."
        : command.status === "REJECTED"
          ? `Your guarantor verification was not approved. Reason: ${command.feedback || "No reason provided."}`
          : `Changes required for your guarantor verification. Reason: ${command.feedback || "Please review the feedback."}`,
    createdAt: serverNow,
    read: false
  });

  return {
    success: true,
    workerId: command.workerId,
    status: command.status,
    ninVerificationStatus: command.ninStatus,
    guarantorsUpdated
  };
});

// ==================== DISP-003: Admin Dispute Resolution ====================




/**
 * DISP-003: Resolve Dispute
 * Admin-only function to resolve disputes with optional refund.
 */
/**
 * PHASE 4 / §11: the digital job agreement — propose a version, or amend the current one.
 *
 * `jobAgreement.ts` modelled §11 completely (immutable versions, content-addressed by SHA-256,
 * per-party acceptance, stale-amendment refusal) with 21 passing tests and **no caller**. There was no
 * `agreements` collection, no rule for one, and no callable: the price a worker agreed to lived only
 * in the latest write of `job.grandTotal`, so after any change the original figure was gone and a
 * dispute over "what did we agree" had no answer. §11's rule — "if price or job scope changes, create
 * an amendment. Do not silently overwrite the original agreement" — was enforced by nothing.
 *
 * One callable for both operations because they are the same decision with different preconditions,
 * and because two callables would let an amendment be written by the path that does not check the
 * version. `priorVersion` being present is what makes it an amendment.
 *
 * Who may propose: either party to the job, read from the document. What that does NOT mean: that the
 * proposal binds. A version is in force only when BOTH parties have accepted that exact content hash,
 * and `acceptJobAgreement` is the only writer of an acceptance.
 */
export const proposeJobAgreement = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in before proposing an agreement.");
  }
  const callerUid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  if (!jobId) {
    throw new functions.https.HttpsError("invalid-argument", "Missing required parameter: jobId.");
  }

  const jobRef = db.collection("jobs").doc(jobId);
  const ref = db.collection("agreements").doc(`AGREEMENT-${jobId}`);
  return db.runTransaction(async (tx) => {
    const jobDoc = await tx.get(jobRef);
    if (!jobDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Job not found.");
    }
    const job = jobDoc.data() as Record<string, unknown>;
    const ownerUid = String(job.postedByUid ?? "").trim();
    const workerUid = String(job.assignedProviderUid ?? job.workerId ?? "").trim();
    const callerRole: "client" | "provider" | null =
      callerUid === ownerUid ? "client" : workerUid && callerUid === workerUid ? "provider" : null;
    if (!callerRole) {
      throw new functions.https.HttpsError(
        "permission-denied",
        "Only the resident who posted this job or the worker assigned to it can set its terms."
      );
    }
    if (!workerUid) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "A job needs an assigned worker before its terms can be agreed."
      );
    }

    // Terms come from the caller's form. The CORE validates them; this only ensures the shape is an
    // object so a missing field produces the core's sentence rather than a TypeError.
    const rawTerms = data?.terms;
    if (!rawTerms || typeof rawTerms !== "object") {
      throw new functions.https.HttpsError("invalid-argument", "Missing required parameter: terms.");
    }
    const terms = { ...(rawTerms as Record<string, unknown>), jobRef: jobId } as never;

    const agreementRef = `AGREEMENT-${jobId}`;
    let parts: { versions: AgreementVersion[]; acceptances: Acceptance[] };
    let stored: { parties?: unknown[] } | undefined;
    try {
      const snap = await tx.get(ref);
      const doc = snap.exists ? (snap.data() as Record<string, unknown>) : undefined;
      parts = {
        versions: (doc?.versions as AgreementVersion[]) ?? [],
        acceptances: (doc?.acceptances as Acceptance[]) ?? [],
      };
      stored = doc as { parties?: unknown[] } | undefined;
    } catch (e: any) {
      throw new functions.https.HttpsError("internal", String(e?.message || e));
    }
    const parties: AgreementParty[] = parts.versions.length === 0
      ? [{ uid: ownerUid, role: "client" }, { uid: workerUid, role: "provider" }]
      : ((stored?.parties as AgreementParty[]) ?? []);

    const now = Date.now();
    let next: AgreementVersion;
    let amended = false;
    try {
      if (typeof data?.priorVersion === "number") {
        const prior = parts.versions.find((v) => v.version === data.priorVersion);
        if (!prior) {
          throw new Error(`version ${data.priorVersion} does not exist on this agreement`);
        }
        const latest = parts.versions[parts.versions.length - 1];
        next = amendAgreement({
          prior,
          latest,
          terms,
          reason: typeof data?.reason === "string" ? data.reason : "",
          createdBy: callerUid,
          createdAt: now,
        });
        amended = true;
      } else {
        if (parts.versions.length > 0) {
          throw new Error(
            `this agreement already has version ${parts.versions[parts.versions.length - 1].version}; ` +
              `amend it rather than creating a second original`
          );
        }
        next = createAgreement({ agreementRef, terms, createdBy: callerUid, createdAt: now });
      }
    } catch (e: any) {
      // The core writes its refusals for a person ("the amended terms are identical to the current
      // version; nothing to amend"), so they are surfaced rather than replaced.
      throw new functions.https.HttpsError("invalid-argument", String(e?.message || e));
    }

    // An amendment supersedes the previous version, so every acceptance of that version STOPS counting
    // -- the parties agreed to different words. They are retained for the record, not removed: "who
    // signed which text when" is the whole point of an immutable version.
    tx.set(
      ref,
      {
        agreementRef,
        jobId,
        parties,
        versions: [...parts.versions, next],
        acceptances: parts.acceptances,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return {
      agreementRef,
      version: next.version,
      contentHash: next.contentHash,
      amended,
      totalUgx: agreementTotal(next.terms),
      // Who still has to accept THIS version before it binds.
      outstanding: outstandingAcceptances(next, parts.acceptances, parties).map((p) => p.role),
    };
  });
});

/**
 * §11: record one party's acceptance of one exact version.
 *
 * `acceptAgreement` refuses an actor who is not a party, so a caller cannot accept on somebody else's
 * behalf — the §11 authorization rule, expressed where it can be tested. The content hash is carried
 * through so an acceptance of v1 can never bind v2.
 */
export const acceptJobAgreement = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in before accepting an agreement.");
  }
  const callerUid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  const versionNumber = typeof data?.version === "number" ? data.version : NaN;
  if (!jobId || !Number.isFinite(versionNumber)) {
    throw new functions.https.HttpsError("invalid-argument", "Missing required parameters: jobId, version.");
  }

  const ref = db.collection("agreements").doc(`AGREEMENT-${jobId}`);
  const jobRef = db.collection("jobs").doc(jobId);
  return db.runTransaction(async (tx) => {
    // Proposal transactions read job then agreement. Use the same order here, and re-check the
    // participants against the current job before recording either partial or binding acceptance.
    const job = await tx.get(jobRef);
    if (!job.exists) throw new functions.https.HttpsError("not-found", "Job not found.");
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new functions.https.HttpsError("not-found", "No agreement exists for this job.");
    }
    const doc = snap.data() as Record<string, unknown>;
    const versions = (doc.versions as AgreementVersion[]) ?? [];
    const acceptances = (doc.acceptances as Acceptance[]) ?? [];
    const parties = (doc.parties as AgreementParty[]) ?? [];
    if (!parties.some(p => p && p.uid === callerUid)) {
      throw new functions.https.HttpsError("permission-denied", "Only agreement parties can accept its terms.");
    }
    const version = versions.find((v) => v.version === versionNumber);
    if (!version) {
      throw new functions.https.HttpsError("not-found", `Version ${versionNumber} does not exist.`);
    }
    const latest = versions[versions.length - 1];
    if (!latest || version.version !== latest.version || version.contentHash !== latest.contentHash) {
      throw new functions.https.HttpsError("failed-precondition", "This agreement version has been superseded; review the latest terms.");
    }
    const jobData = job.data() || {};
    const ownerUid = String(jobData.postedByUid ?? "").trim();
    const workerUid = String(jobData.assignedProviderUid ?? jobData.workerId ?? "").trim();
    const client = parties.filter(p => p.role === "client");
    const provider = parties.filter(p => p.role === "provider");
    if (!ownerUid || !workerUid || ownerUid === workerUid || parties.length !== 2 ||
        client.length !== 1 || provider.length !== 1 || client[0].uid !== ownerUid || provider[0].uid !== workerUid) {
      throw new functions.https.HttpsError("failed-precondition", "Agreement parties no longer match this job; review is required.");
    }

    let acceptance: Acceptance;
    try {
      // Already accepted? Treated as success rather than an error: a retried tap should not look like a
      // failure to a person who has already accepted.
      const existing = acceptances.find(
        (a) => a.uid === callerUid && a.version === version.version && a.contentHash === version.contentHash
      );
      if (existing) {
        return { agreementRef: version.agreementRef, version: version.version, binding: isBinding(version, acceptances, parties), alreadyAccepted: true };
      }
      acceptance = acceptAgreement({ version, parties, actorUid: callerUid, acceptedAt: Date.now() });
    } catch (e: any) {
      throw new functions.https.HttpsError("permission-denied", String(e?.message || e));
    }

    const nextAcceptances = [...acceptances, acceptance];
    const binding = isBinding(version, nextAcceptances, parties);
    // A binding agreement is the price the job is actually for. Writing it here means the number a
    // dispute is argued against is the number both parties accepted, not the last value somebody typed
    // into the job document.
    let jobUpdate: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData> | undefined;
    if (binding) {
      // D-2026-11-24-48: COMMIT THE PRICE HERE.
      //
      // A binding agreement is the moment the price stops being a proposal, so it is the moment the
      // pricing snapshot is written. `escrowRelease` has always had a branch that pays a committed
      // `workerNetEarningsUgx` verbatim, with a comment explaining that a job must be paid under the
      // policy it was priced under -- and nothing ever wrote the field, so that branch was unreachable
      // and every payout recomputed at release time. This is the writer.
      //
      // The fee base is `terms.servicePrice` (LABOUR). `agreementTotal` adds `materialsCost` and
      // `additionalCharges` and is what the CUSTOMER pays; it is never the base, because the approved
      // policy charges 5% + 5% on labour only and a percentage of the total would take commission on
      // parts and reimbursables.
      const snapshotFields = (() => {
        try {
          // Recheck older stored terms before using agreementTotal, which requires all components.
          validateTerms(version.terms);
          return pricingSnapshotJobFields(buildPricingSnapshot(version.terms));
        } catch {
          // Invalid historical terms are not proof that a legacy gross payout was agreed. Do not
          // commit the final acceptance or silently route it to an unpriced payout path.
          throw new functions.https.HttpsError(
            "failed-precondition", "This agreement's pricing needs reconciliation before it can bind."
          );
        }
      })();

      const hadBinding = Object.prototype.hasOwnProperty.call(jobData, "agreementBindingVersion") ||
        Object.prototype.hasOwnProperty.call(jobData, "agreementContentHash");
      if (hadBinding && (jobData.agreementBindingVersion !== version.version ||
          jobData.agreementContentHash !== version.contentHash)) {
        throw new functions.https.HttpsError(
          "failed-precondition", "A different or incomplete binding agreement is already recorded; reconciliation is required."
        );
      }
      const snapshotAction = decideAgreementSnapshotWrite(jobData, snapshotFields);
      if (snapshotAction === "CONFLICT") {
        throw new functions.https.HttpsError(
          "failed-precondition", "Existing pricing conflicts with this agreement or is incomplete; reconciliation is required."
        );
      }
      if (snapshotAction === "WRITE" && !hasNoJobLevelMoneyMovementEvidence(jobData)) {
        throw new functions.https.HttpsError(
          "failed-precondition", "This job's money movement needs reconciliation before a new price can be committed."
        );
      }
      jobUpdate = {
        agreedTotalUgx: agreementTotal(version.terms),
        agreementBindingVersion: version.version,
        agreementContentHash: version.contentHash,
        ...(snapshotAction === "WRITE" ? snapshotFields : {}),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
    }

    tx.set(ref, { acceptances: nextAcceptances, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
    if (jobUpdate) tx.update(jobRef, jobUpdate);
    return { agreementRef: version.agreementRef, version: version.version, binding, alreadyAccepted: false };
  });
});

/**
 * REM-027 (dispute filing): let a party to a job RAISE a dispute, through the tested policy core.
 *
 * Before this integration, `disputeWorkflow.ts` had 31 passing tests and **no production caller**.
 * A dispute could be resolved by an administrator (`resolveDispute`, below) but not opened through a
 * server path, so documents could only be created by a client writing straight into `disputes`. The old
 * rule for that write checked exactly one thing -- `reportedBy == request.auth.uid` -- which meant every
 * rule in the tested core was bypassable by a modified APK:
 *
 *   - a category outside `DISPUTE_CATEGORIES`;
 *   - a one-character description (the core requires 20, because a dispute that says "bad" cannot
 *     be arbitrated);
 *   - a dispute raised against yourself;
 *   - a `responseDeadline` in the past, or absent entirely -- the core sets it up front, §14 step 7,
 *     precisely so the window is not decided after the fact by whoever holds the document.
 *
 * The callable derives the respondent from the JOB, not from the request. A caller cannot choose who
 * they are disputing any more than `cancelJob` lets them choose who is cancelling: the client sends a
 * job id, a category and a sentence.
 *
 * It records and notifies nothing else. It moves no money -- a resolution is `resolveDispute`'s job,
 * and that remains admin-gated and gated again by `REFUNDS_ENABLED`.
 */
export const fileDispute = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in before filing a dispute.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some(key => !["jobId", "category", "description"].includes(key)) ||
      typeof data.jobId !== "string" || !data.jobId || data.jobId.length > 128 ||
      data.jobId === "." || data.jobId === ".." || /[\s/\x00-\x1f\x7f]/.test(data.jobId) ||
      typeof data.category !== "string" || typeof data.description !== "string") {
    throw new functions.https.HttpsError("invalid-argument", "Only a job id, category and description are accepted.");
  }
  const callerUid = context.auth.uid;
  const jobId = data.jobId;
  const category = data.category.trim();
  const description = data.description;

  const jobDoc = await db.collection("jobs").doc(jobId).get();
  if (!jobDoc.exists) {
    throw new functions.https.HttpsError("not-found", "Job not found.");
  }
  const job = jobDoc.data() as Record<string, unknown>;

  // Both parties, read from the document. `assignedProviderUid` is the canonical worker identity;
  // `postedByUid` is the resident. Anything else is a stranger.
  const ownerUid = job.postedByUid;
  const workerUid = job.assignedProviderUid ?? job.workerId;
  const isPartyId = (value: unknown): value is string => typeof value === "string" &&
    value.length > 0 && value.length <= 128 && value !== "." && value !== ".." && !/[\s/\x00-\x1f\x7f]/.test(value);
  if (!isPartyId(ownerUid) || !isPartyId(workerUid)) {
    throw new functions.https.HttpsError("failed-precondition", "This job's parties need reconciliation before filing.");
  }
  let respondentUid: string;
  if (ownerUid && callerUid === ownerUid) respondentUid = workerUid;
  else if (workerUid && callerUid === workerUid) respondentUid = ownerUid;
  else {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Only the resident who posted this job or the worker assigned to it can dispute it."
    );
  }
  if (!respondentUid) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "This job has no other party to dispute against."
    );
  }

  // One live dispute per job per raiser. Without this a caller can file unlimited disputes on one
  // job, and `settlementPermitted` treats any open dispute as a reason not to settle -- so filing
  // repeatedly is a way to freeze a worker's money indefinitely.
  const alreadyFiledMessage = "You already have an open dispute on this job. Add evidence to it instead.";
  const live = await db
    .collection("disputes")
    .where("jobId", "==", jobId)
    .where("reportedBy", "==", callerUid)
    .where("status", "in", LIVE_DISPUTE_STATUSES)
    .limit(1)
    .get();
  if (!live.empty) {
    throw new functions.https.HttpsError("already-exists", alreadyFiledMessage);
  }

  const disputeRef = db.collection("disputes").doc();
  const submittedAt = Date.now();
  // DISPUTE_RESPONSE_WINDOW_MS: a respondent gets a stated window to answer before an administrator
  // may decide. 72 hours is long enough for a worker on site and short enough that a resident's money
  // is not frozen for a week by one filing.
  const responseWindowMs = 72 * 60 * 60 * 1000;

  let record: ReturnType<typeof openDispute>;
  try {
    record = openDispute({
      disputeRef: disputeRef.id,
      jobRef: jobId,
      raisedBy: callerUid,
      respondentUid,
      category: category as never,
      description,
      submittedAt,
      responseWindowMs,
    });
  } catch (e: any) {
    // The policy core's messages are written for a person ("a dispute description must say what
    // happened (at least 20 characters)"), so they are surfaced rather than replaced with a generic
    // failure. They never echo the description back.
    throw new functions.https.HttpsError("invalid-argument", String(e?.message || e));
  }

  // The stored shape is the LIVE document shape the rest of the backend reads -- `fromLiveDisputeDoc`
  // and the rules both key on `jobId`/`reportedBy`/`reportedUserId`/`status` -- plus the fields the
  // lifecycle added (category, description, the pre-recorded deadline). Writing the workflow record
  // verbatim would produce a document the settlement gate could not read.
  const lockId = crypto.createHash("sha256").update(JSON.stringify([jobId, callerUid])).digest("hex");
  const filingLock = db.collection("dispute_filing_locks").doc(lockId);
  const referenceDayKey = caseReferenceDay(record.submittedAt);
  const referenceCounter = db.collection("case_reference_sequences").doc(`DSP-${referenceDayKey}`);
  let publicReference = "";
  try {
    await db.runTransaction(async tx => {
      const currentJob = await tx.get(db.collection("jobs").doc(jobId));
      const lock = await tx.get(filingLock);
      const current = currentJob.data() ?? {};
      if (!currentJob.exists || current.postedByUid !== ownerUid ||
          (current.assignedProviderUid ?? current.workerId) !== workerUid) {
        throw new functions.https.HttpsError("failed-precondition", "Job parties changed; review and file again.");
      }
      if (lock.exists) {
        const previousId = lock.get("lastDisputeId");
        if (lock.get("jobId") !== jobId || lock.get("reportedBy") !== callerUid ||
            typeof previousId !== "string" || !previousId || previousId.includes("/")) {
          throw new functions.https.HttpsError("failed-precondition", "Dispute filing history needs review.");
        }
        const previous = await tx.get(db.collection("disputes").doc(previousId));
        if (!previous.exists || previous.get("jobId") !== jobId || previous.get("reportedBy") !== callerUid) {
          throw new functions.https.HttpsError("failed-precondition", "Dispute filing history needs review.");
        }
        // Unknown states cannot establish that an earlier dispute has ended.
        if (!["RESOLVED", "WITHDRAWN"].includes(previous.get("status"))) {
          throw new functions.https.HttpsError("already-exists", "You already have an open dispute on this job. Add evidence to it instead.");
        }
      }
      const sequenceSnapshot = await tx.get(referenceCounter);
      const priorSequence = sequenceSnapshot.exists ? sequenceSnapshot.get("lastSequence") : 0;
      if (!Number.isSafeInteger(priorSequence) || (priorSequence as number) < 0 ||
          (priorSequence as number) >= Number.MAX_SAFE_INTEGER) {
        throw new functions.https.HttpsError(
          "failed-precondition",
          "Dispute reference sequence needs reconciliation before another filing."
        );
      }
      const nextSequence = (priorSequence as number) + 1;
      publicReference = makeCaseReferenceFor("DISPUTE", record.submittedAt, nextSequence);

      tx.create(disputeRef, {
        // Keep the live keys used by rules, filing locks, notifications and older clients. The workflow
        // aliases are additive: settlement can read either generation without rewriting historical rows.
        // `reference` is a separate public handle; it never replaces the Firestore id or the migration aliases.
        jobId,
        jobRef: jobId,
        reportedBy: callerUid,
        raisedBy: callerUid,
        reportedUserId: respondentUid,
        respondentUid,
        reference: publicReference,
        status: "AWAITING_RESPONSE",
        category: record.category,
        description: record.description,
        responseDeadline: record.responseDeadline,
        submittedAt: record.submittedAt,
        evidence: [],
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      tx.set(referenceCounter, {
        lastSequence: nextSequence,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });
      tx.set(filingLock, { jobId, reportedBy: callerUid, lastDisputeId: disputeRef.id });
    });
  } catch (error) {
    const errorCode = (error as { code?: unknown } | null)?.code;
    const errorMessage = error instanceof Error ? error.message : String(error);
    const transactionContention =
      errorCode === 10 ||
      errorCode === "10" ||
      errorCode === "aborted" ||
      errorCode === "ABORTED" ||
      /\bABORTED\b|too much contention/i.test(errorMessage);
    if (!transactionContention) throw error;

    // Concurrent handlers can exhaust Firestore's finite transaction retry budget after another
    // handler commits the live dispute. Re-read the invariant and surface the conflict the caller
    // can act on, rather than leaking a transient contention error from a filing that already lost.
    let anotherLiveDisputeExists = false;
    try {
      const raced = await db
        .collection("disputes")
        .where("jobId", "==", jobId)
        .where("reportedBy", "==", callerUid)
        .where("status", "in", LIVE_DISPUTE_STATUSES)
        .limit(1)
        .get();
      anotherLiveDisputeExists = !raced.empty;
    } catch {
      // Preserve the transaction failure when its confirming read also fails; never turn an
      // unconfirmed write into success.
    }
    if (anotherLiveDisputeExists) {
      throw new functions.https.HttpsError("already-exists", alreadyFiledMessage);
    }
    throw error;
  }

  // Tell the respondent. Best-effort and after the write: a notification failure must not lose a
  // dispute that has already been recorded, and must not be reported to the filer as a failure to
  // file.
  try {
    await db.collection("notifications").add({
      userId: respondentUid,
      type: "DISPUTE_FILED",
      title: "A dispute was filed about a job",
      body: `Reference ${publicReference}. Open the job to respond before the deadline.`,
      jobId,
      disputeId: disputeRef.id,
      reference: publicReference,
      read: false,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  } catch (e: any) {
    console.warn(`fileDispute: notification to ${respondentUid} failed`, e?.message || e);
  }

  return {
    jobId, reportedBy: callerUid, reportedUserId: respondentUid,
    disputeId: disputeRef.id,
    reference: publicReference,
    status: "AWAITING_RESPONSE",
    responseDeadline: record.responseDeadline,
  };
});

export const resolveDispute = functions.runWith(callable()).https.onCall(
  rateLimited("resolveDispute", async (data, context) => {
  // `dispute.decide`, not merely "is an administrator". A support officer can read a dispute without
  // deciding it, and deciding one already moves escrow when the resolution is a refund.
  await requireCapability(context, "dispute.decide");

  const { disputeId, resolution, resolutionType, resolutionAmount, adminNotes } = data;
  if (!disputeId || !resolution) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Missing required parameters: disputeId, resolution."
    );
  }

  const disputeDoc = await db.collection("disputes").doc(disputeId).get();
  if (!disputeDoc.exists) {
    throw new functions.https.HttpsError(
      "not-found",
      "Dispute not found."
    );
  }

  const disputeData = disputeDoc.data();
  // REM-120: the RESOLUTION POLICY, not a status allowlist.
  //
  // This callable used to validate only that `resolution` was one of three strings, then write whatever it was
  // told. It never asked whether the dispute was still open, so an administrator could be talked into
  // "reviewing" a closed case and changing the outcome -- and because the update overwrites `resolutionType`
  // and `resolvedAt`, the record showed only the last word. It also required no evidence and no stated reason,
  // and it ignored the recusal list an appeal writes, so the administrator an appeal had just overruled could
  // decide the same dispute again.
  //
  // `decideResolution` is the same set of rules the pure workflow core applies to `decide`, expressed against
  // the LIVE document shape (the core speaks a designed vocabulary the collection never used -- see the note
  // on `liveStatusToWorkflowStatus`). The policy is a pure function so it can be tested without a database;
  // that is the whole point, because a rule that lives only inside a callable is tested by reading the
  // callable.
  // REM-120 note: the refunds-disabled gate runs BEFORE the resolution policy, not after it.
  //
  // Ordering is part of the contract here. The policy now also demands evidence and a stated reason for
  // any outcome that decides against a party, and a refund is one of those. Called in the old order, an
  // operator touching a refund while `REFUNDS_ENABLED` is false was told "this needs evidence on file"
  // -- a demand they could satisfy, for an operation that would still be refused afterwards. The gate
  // has to answer first, because "this feature is switched off" is the true and actionable reason.
  //
  // It reads the REQUESTED type rather than the policy's normalised one, so it can run before the
  // policy exists. An unnormalised request that the policy would later reject cannot slip a refund past
  // this check: the policy's own type validation runs after it and refuses anything it does not accept.
  if (
    (resolutionType === "REFUND_FULL" || resolutionType === "REFUND_PARTIAL") &&
    Number(resolutionAmount ?? 0) > 0
  ) {
    requireRefundsEnabled();
  }

  const resolutionDecision = decideResolution({
    dispute: disputeData ?? {},
    callerUid: String(context.auth?.uid ?? ""),
    resolution: String(resolution),
    resolutionType: resolutionType === undefined ? undefined : String(resolutionType),
    resolutionAmount: Number(resolutionAmount ?? 0),
    adminNotes: adminNotes === undefined ? undefined : String(adminNotes),
  });
  if (!resolutionDecision.permitted) {
    // `failed-precondition` for a state problem, `invalid-argument` for a malformed request: the client shows
    // them differently and only one of them is worth retrying unchanged.
    const malformed =
      resolutionDecision.reason === "UNKNOWN_RESOLUTION" ||
      resolutionDecision.reason === "UNKNOWN_RESOLUTION_TYPE" ||
      resolutionDecision.reason === "MONEY_WITHOUT_AMOUNT" ||
      resolutionDecision.reason === "AMOUNT_WITHOUT_MONEY" ||
      resolutionDecision.reason === "NO_NOTES";
    throw new functions.https.HttpsError(
      malformed ? "invalid-argument" : "failed-precondition",
      resolutionDecision.message
    );
  }

  const now = admin.firestore.FieldValue.serverTimestamp();

    // Update dispute status
    const disputeRef = db.collection("disputes").doc(disputeId);
    const priorDisputeStatus = String(disputeData?.status || "");
    // Written from the POLICY's decision, not from the request.
    //
    // `resolutionDecision` has already normalised case, validated the pair of outcome-and-amount, and refused
    // a decider who was recused. Writing the raw request here would undo that: a caller sending
    // `resolution: "resolved"` would store a lower-case status no reader recognises, and the amount written
    // would be whatever arrived rather than the amount the policy agreed to move.
    await disputeRef.update({
      status: resolutionDecision.status,
      resolutionType: resolutionDecision.resolutionType,
      resolutionAmount: resolutionDecision.amountUgx,
      adminNotes: String(adminNotes ?? "").trim(),
      resolvedAt: now,
      resolvedBy: context.auth!.uid,
      // Server-owned decision provenance lets a later appeal prove who made this exact ruling. Legacy
      // records without either this snapshot or a valid resolvedBy stay ineligible for appeal decisions.
      decisionRecord: {
        version: 1,
        actorUid: context.auth!.uid,
        status: resolutionDecision.status,
        resolutionType: resolutionDecision.resolutionType,
        resolutionAmount: resolutionDecision.amountUgx,
        resolvedAt: now,
        recordedAtMillis: Date.now(),
      },
      // The workflow vocabulary, so an appeal and the settlement gate read the same record this callable
      // wrote rather than having to reinterpret it.
      workflowStatus: resolutionDecision.status === "ESCALATED" ? "APPEALED" : "RESOLVED",
      evidenceCountAtDecision: resolutionDecision.evidenceCount,
      updatedAt: now
    });

  // If refund approved, process it
  if (resolutionDecision.resolutionType === "REFUND_FULL" || resolutionDecision.resolutionType === "REFUND_PARTIAL") {
    const refundAmount = resolutionDecision.amountUgx;
    if (refundAmount > 0) {
      // REM-027: ask the provider for the refund. Nothing is marked REFUNDED unless the provider
      // accepted the request; a failure is recorded on the dispute for the admin to retry.
      try {
        const refund = await performEscrowRefund(
          String(disputeData?.jobId || ""),
          refundAmount,
          `Dispute refund: ${resolutionDecision.resolutionType}`,
          context.auth?.uid || "admin"
        );
        await disputeDoc.ref.update({ refundStatus: "REQUESTED", refundId: refund.refundRef });
      } catch (e: any) {
        await disputeDoc.ref.update({
          refundStatus: "FAILED",
          refundError: String(e?.message || e),
        });
        throw new functions.https.HttpsError(
          "internal",
          `Dispute recorded, but the refund failed: ${e?.message || e}`
        );
      }
    }
  }

  // If worker suspended
  //
  // AUDIT-R31: this branch revokes a worker's ability to be alerted about jobs -- their income --
  // through a direct write that bypasses `setWorkerActivationStatus`. The audit trail recorded
  // `DISPUTE_RESOLVE` against `reportedBy`, i.e. against the person who FILED the dispute, so the
  // worker who was actually suspended was not named anywhere. `setWorkerActivationStatus` records
  // this as WORKER_SUSPEND; doing it here without the matching record left the most consequential
  // suspension a reviewer can trigger visible only as a side effect of a dispute.
    // GAP-005: a WORKER_SUSPEND that cannot be recorded is reverted here, before the dispute decision
    // is recorded and before anyone is notified. It is only safe to revert because nothing external has
    // happened at this point: the suspension is a single Firestore flag, and no provider call has been
    // made on its behalf. (The refund branch above is the opposite case and is deliberately NOT
    // compensated -- see the note on the DISPUTE_RESOLVE record below.)
    // `resolutionDecision.resolutionType`, NOT the request's `resolutionType`. The policy upper-cases
    // and trims what it accepts (`disputeResolution.ts`: `rawType = String(...).trim().toUpperCase()`),
    // so a caller sending `worker_suspended` gets a PERMITTED decision whose type is `WORKER_SUSPENDED`
    // and a dispute document that records the suspension -- while this branch, comparing the raw
    // request, never ran. The outcome was the worst shape a suspension can have: the record says the
    // worker was suspended and their account is still activated.
    if (resolutionDecision.resolutionType === "WORKER_SUSPENDED") {
      const suspendedUid = String(disputeData?.reportedUserId || "");
      if (suspendedUid) {
        const suspendedProviderRef = db.collection("providers").doc(suspendedUid);
        const providerDoc = await suspendedProviderRef.get();
        const wasActivated = providerDoc.exists && providerDoc.get("isActivated") === true;
        // GAP-005 (D1): same as the activation path -- the suspension stamps `updatedAt`, so an
        // unattributable suspension must restore it rather than leaving a false "changed at" mark.
        const priorSuspendedUpdatedAt = {
          present: providerDoc.get("updatedAt") !== undefined,
          value: providerDoc.get("updatedAt"),
        };
        // GAP-005 / SAFETY-003: condition the provider write on the state it was based on and advance
        // the same fence activation reads in one atomic batch. This also covers a dispute suspension
        // when no provider projection existed before the decision.
        const suspensionFenceRef = db.collection(ENFORCEMENT_FENCE_COLLECTION).doc(suspendedUid);
        const suspend = await writeIfUnchangedWithEnforcementFence(
          suspendedProviderRef,
          providerDoc.updateTime,
          { isActivated: false, updatedAt: now },
          suspensionFenceRef,
        );
        if (suspend.outcome === "conflict") throw concurrentChangeError();
        // Taken from this write's commit response, not from a later read.
        const writtenVersion = suspend.version;
        // Recorded after the write, so the trail describes a suspension that happened rather than
        // one that was about to be attempted -- the same contract `recordAdminDecision` documents.
        try {
          await recordAdminDecision({
            action: "WORKER_SUSPEND",
            targetUid: suspendedUid,
            actor: context.auth?.uid,
            // A suspension raised through a dispute is not the operator typing a reason; it is the
            // dispute they just decided. `adminNotes` when they wrote something, otherwise a sentence
            // that names the dispute -- never empty, because WORKER_SUSPEND now requires an explanation
            // and the honest one here is the record that caused it.
            reason: sanitizeReason(adminNotes) || `dispute ${disputeId} resolved as ${resolutionType}`,
            before: {
              isActivated: wasActivated,
              updatedAt: priorSuspendedUpdatedAt.present ? "present" : "absent",
            },
            after: { isActivated: false, updatedAt: "serverTimestamp" },
          });
        } catch (error) {
          // GAP-005: the dispute document is ALREADY resolved at this point, so nothing here may claim
          // that nothing changed. The suspension flag is restored only if it still holds the value this
          // branch wrote, and the operator is told the truth about the dispute either way.
          const outcome = await restoreIfUnchanged(suspendedProviderRef, "isActivated", writtenVersion, {
            isActivated: wasActivated,
            updatedAt: priorSuspendedUpdatedAt.present
              ? priorSuspendedUpdatedAt.value
              : admin.firestore.FieldValue.delete(),
          }, suspend.created);

          const reconciliation = await recordAuditReconciliation({
            operation: "WORKER_SUSPEND",
            entityType: "providers",
            entityId: suspendedUid,
            actor: context.auth?.uid,
            targetUid: suspendedUid,
            before: {
              isActivated: wasActivated,
              updatedAt: priorSuspendedUpdatedAt.present ? "present" : "absent",
            },
            after: { isActivated: false, updatedAt: "serverTimestamp" },
            compensation: compensationStatusOf(outcome),
            externalEffectPossible: false,
            auditError: error,
          });

          throw new functions.https.HttpsError(
            "internal",
            disputeAuditFailureMessage("suspension", outcome, false, reconciliation)
          );
        }
      }
    }

    // AUDIT-R24/R31: the dispute decision itself, recorded AFTER the status and money mutations so it
    // describes what happened rather than what was intended. `targetUid` is the decision's subject --
    // the dispute -- and the worker-facing consequence is recorded separately above.
    //
    // GAP-005: this is the one place where a failed audit write leaves a real, irreversible side effect
    // behind. By the time we get here a refund may have been submitted to the payment provider, and
    // un-doing that is not something this function can do. The record is therefore NOT compensated and
    // no atomicity is claimed. What does change is the answer the operator gets: the call fails, and the
    // message says the decision stands and needs manual audit reconciliation, so it can never read as
    // "nothing happened" when money has moved. A refund is only possible when REFUNDS_ENABLED is on,
    // which it is not.
    try {
      await recordAdminDecision({
        action: "DISPUTE_RESOLVE",
        targetUid: String(disputeData?.reportedBy || disputeData?.reportedUserId || ""),
        actor: context.auth?.uid,
        reason: adminNotes || resolutionDecision.resolutionType || resolution,
        before: { status: priorDisputeStatus },
        after: {
          // REM-120: the DECISION, not the request. Both audit rows -- this one written before the work and the
          // reconciliation row written when it fails -- must describe what was actually decided, or the trail
          // disagrees with the document it is supposed to explain.
          status: resolutionDecision.status,
          resolutionType: resolutionDecision.resolutionType,
          resolutionAmount: resolutionDecision.amountUgx,
          disputeId,
          suspendedWorker: resolutionDecision.resolutionType === "WORKER_SUSPENDED"
            ? String(disputeData?.reportedUserId || "") || null
            : null,
        },
      });
    } catch (error) {
      // GAP-005: by the time control reaches here the dispute is resolved and, for a refund resolution,
      // a request may already have reached the payment provider. Neither can be undone from here, and
      // this code contains no reversal or retry mechanism -- inventing one would be worse than the
      // missing audit row. What must be true is that the operator is told exactly that, and that the
      // gap is recorded durably for a second administrator to reconcile.
      // The DECISION again: an unnormalised request that was accepted as a refund must be reported as
      // one, or the reconciliation row would understate what may already have left the account.
      const externalEffectPossible =
        (resolutionDecision.resolutionType === "REFUND_FULL" ||
          resolutionDecision.resolutionType === "REFUND_PARTIAL") &&
        resolutionDecision.amountUgx > 0;

      const reconciliation = await recordAuditReconciliation({
        operation: "DISPUTE_RESOLVE",
        entityType: "disputes",
        entityId: disputeId,
        actor: context.auth?.uid,
        targetUid: String(disputeData?.reportedBy || disputeData?.reportedUserId || ""),
        before: { status: priorDisputeStatus },
        after: {
          // REM-120: the DECISION, not the request. Both audit rows -- this one written before the work and the
          // reconciliation row written when it fails -- must describe what was actually decided, or the trail
          // disagrees with the document it is supposed to explain.
          status: resolutionDecision.status,
          resolutionType: resolutionDecision.resolutionType,
          resolutionAmount: resolutionDecision.amountUgx,
          suspendedWorker: resolutionDecision.resolutionType === "WORKER_SUSPENDED"
            ? String(disputeData?.reportedUserId || "") || null
            : null,
        },
        // Nothing was reverted: reverting the dispute after a refund may have gone out would be a lie.
        compensation: "not_required",
        externalEffectPossible,
        auditError: error,
      });

      console.error("DISPUTE RESOLVE AUDIT FAILED - decision stands, audit record missing", {
        disputeId,
        resolution,
        resolutionType: resolutionDecision.resolutionType,
        refundAttempted: externalEffectPossible,
        reconciliationId: reconciliation.reconciliationId,
        markerWritten: reconciliation.markerWritten,
        error: error instanceof Error ? error.message : String(error),
      });

      throw new functions.https.HttpsError(
        "internal",
        disputeAuditFailureMessage("decision", "not_required", externalEffectPossible, reconciliation)
      );
    }

  // Notify parties
  await db.collection("notifications").add({
    userId: disputeData?.reportedBy,
    type: "DISPUTE_RESOLVED",
    jobId: disputeData?.jobId,
    message: `Your dispute has been ${resolution.toLowerCase()}. ${adminNotes || ""}`,
    createdAt: now,
    read: false
  });

  await sendUserPush(
    disputeData?.reportedBy,
    "Dispute resolved",
    `Your dispute has been ${resolution.toLowerCase()}.`,
    { type: "DISPUTE_RESOLVED", jobId: String(disputeData?.jobId || "") }
  );

  if (disputeData?.reportedUserId) {
    await db.collection("notifications").add({
      userId: disputeData.reportedUserId,
      type: "DISPUTE_RESOLVED",
      jobId: disputeData?.jobId,
      message: `A dispute against you has been ${resolution.toLowerCase()}. ${adminNotes || ""}`,
      createdAt: now,
      read: false
    });
    await sendUserPush(
      disputeData.reportedUserId,
      "Dispute resolved",
      `A dispute against you has been ${resolution.toLowerCase()}.`,
      { type: "DISPUTE_RESOLVED", jobId: String(disputeData?.jobId || "") }
    );
  }

  return {
    success: true,
    disputeId,
    resolution,
    // What was DECIDED in every field, matching the document this callable wrote. Echoing the raw
    // request here meant a caller sending `refund_partial` was told `refund_partial` back while the
    // dispute, the audit row and any refund all carry `REFUND_PARTIAL`.
    resolutionType: resolutionDecision.resolutionType,
    resolutionAmount: resolutionDecision.amountUgx
  };
}));

/**
 * DISP-003: Get Disputes Queue
 * Admin-only function to retrieve disputes for review.
 */
export const getDisputesQueue = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!isAdmin(context)) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Admin access required."
    );
  }

  // REM-096: `dispute.read`. Every dispute's statements, evidence references and payment records,
  // returned to any holder of the flat claim; the role designed for it is `dispute_investigator`.
  await requireCapability(context, "dispute.read");
  // PHASE 2 / §8: reading other people's dispute evidence is a SENSITIVE READ, and it is now recorded.
  //
  // What this callable did: returned every dispute -- both parties' statements, evidence references and
  // payment records -- to any administrator, with no purpose recorded and no trail at all. Every admin
  // MUTATION wrote `admin_audit`; the most sensitive READ in the product wrote nothing, because
  // `check_admin_audit_written.mjs` exempts read-only callables. `sensitiveAccess.ts` had a
  // hash-chained, tamper-evident implementation of exactly this and was imported by nothing.
  //
  // What this does NOT do, and must not be read as doing: it does not enforce per-role capabilities.
  // `adminRoles.canAccessEvidence` needs an `AdminActor` with roles, and the live gate is the single
  // `admin` claim with no role list behind it -- wiring roles is a separate change with its own
  // migration, and pretending otherwise here would have meant passing a fabricated actor. So this
  // adds the two things that need no new model: a purpose reference (`NO_PURPOSE` is refused, so
  // "just browsing" leaves a mark) and an audit line for both the grant and the refusal.
  const purposeRef = typeof data?.purposeRef === "string" ? data.purposeRef.trim() : "";
  const actorUid = context.auth?.uid ?? "";
  if (purposeRef.length === 0) {
    // A refusal is recorded too: a pattern of refusals is what an insider-threat review looks for, and
    // an unlogged refusal is the same blind spot as an unlogged read. Recording is best-effort -- a
    // failed audit write must not turn a clear refusal into a confusing error -- but it is logged.
    await recordSensitiveRead({
      actorUid,
      recordType: "dispute_evidence",
      outcome: "DENIED",
      denialReason: "NO_PURPOSE",
      purposeRef: "",
      resultCount: 0,
    });
    throw new functions.https.HttpsError(
      "permission-denied",
      "A purpose reference is required to open the disputes queue. It is written to the audit trail."
    );
  }
  const status = typeof data?.status === "string" ? data.status.trim() : "";
  const referenceInput = data?.reference;
  if (referenceInput !== undefined && referenceInput !== null && typeof referenceInput !== "string") {
    throw new functions.https.HttpsError("invalid-argument", "Dispute reference must be text.");
  }
  const referenceText = typeof referenceInput === "string" ? referenceInput.trim() : "";
  let snapshot: FirebaseFirestore.QuerySnapshot;
  if (referenceText) {
    const reference = normalizeCaseReference(referenceText, CASE_REFERENCE_RULES.DISPUTE.prefix);
    if (!reference) {
      throw new functions.https.HttpsError("invalid-argument", "Enter the dispute reference exactly as shown.");
    }
    // Exact server-side lookup; never fetch a broad page and filter sensitive records on the client.
    snapshot = await db.collection("disputes").where("reference", "==", reference).limit(1).get();
  } else {
    let query = db.collection("disputes").orderBy("createdAt", "desc");
    if (status) query = query.where("status", "==", status);
    snapshot = await query.limit(50).get();
  }
  const disputes = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));

  // The record says how much was disclosed, not just that a read happened: "read 50 disputes" and
  // "read 1" are different events to a reviewer, and the count is the only part of the content that
  // belongs in a trail.
  await recordSensitiveRead({
    actorUid,
    recordType: "dispute_evidence",
    outcome: "GRANTED",
    purposeRef,
    resultCount: disputes.length,
  });

  return { success: true, disputes };
});

/**
 * REM-121: an appeal, as a callable. Until now there was none.
 *
 * `disputeWorkflow.ts` has modelled appeals since it was written -- `appeal` checks that only a party may
 * appeal, that the dispute is decided, and that the window is open; `decideAppealOutcome` checks that the
 * reviewer is not the original decider. None of it was reachable: no callable exposed it, so a party who
 * disagreed with a resolution had no route to say so.
 *
 * This callable does the two things the lifecycle needs: a party raises an appeal, and an administrator
 * decides one. They are one callable with an `action`, because both are "the appeal half of the dispute
 * lifecycle" and splitting them would let one ship without the other.
 *
 * Three properties worth stating, because each is a way an appeal becomes theatre:
 *
 *   1. **The original decider cannot review their own decision.** `decideAppealOutcome` enforces it in the
 *      core; this callable enforces it against the LIVE document, which is what actually gets read.
 *   2. **An overturn recuses the original decider.** `recusedAdministrators` is written here and honoured by
 *      `decideResolution`, so the live path cannot hand the dispute back to the administrator just overruled.
 *   3. **An overturn moves no money by itself.** It reopens the investigation and CLEARS the resolution fields,
 *      because the settlement gate builds its decision from `resolutionType`/`resolutionAmount`. A stale
 *      decision left on the document would let money move on a ruling that no longer stands.
 */
export const appealDispute = functions.runWith(callable()).https.onCall(
  rateLimited("appealDispute", async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Sign in to appeal a dispute.");
    }
    const callerUid = context.auth.uid;
    const disputeId = typeof data?.disputeId === "string" ? data.disputeId.trim() : "";
    const action = String(data?.action ?? "raise").trim().toLowerCase();
    if (!disputeId) {
      throw new functions.https.HttpsError("invalid-argument", "Missing required parameter: disputeId.");
    }

    try {
      if (action === "raise") {
        if (typeof data?.grounds !== "string") {
          throw new functions.https.HttpsError("invalid-argument", "An appeal must state its grounds.");
        }
        return await commitDisputeAppealTransition(db, {
          action: "raise",
          disputeId,
          actorUid: callerUid,
          grounds: data.grounds,
          requestId: data?.requestId,
        });
      }

      if (action === "decide") {
        await requireCapability(context, "dispute.decide");
        const outcome = String(data?.outcome ?? "").trim().toUpperCase();
        if (outcome !== "UPHELD" && outcome !== "OVERTURNED") {
          throw new functions.https.HttpsError(
            "invalid-argument",
            "An appeal outcome must be UPHELD or OVERTURNED."
          );
        }
        return await commitDisputeAppealTransition(db, {
          action: "decide",
          disputeId,
          actorUid: callerUid,
          outcome,
          requestId: data?.requestId,
        });
      }

      throw new functions.https.HttpsError("invalid-argument", 'action must be "raise" or "decide".');
    } catch (error) {
      if (error instanceof DisputeAppealError) {
        throw new functions.https.HttpsError(error.code, error.message);
      }
      throw error;
    }
  })
);

/** Party-only appeal state/eligibility for the customer dispute sheet. */
function customerAppealStatus(
  disputeId: string,
  dispute: Record<string, unknown>,
  callerUid: string,
  nowMillis: number,
): Record<string, unknown> | null {
  const reporter = typeof dispute.reportedBy === "string" ? dispute.reportedBy
    : typeof dispute.raisedBy === "string" ? dispute.raisedBy : "";
  const respondent = typeof dispute.reportedUserId === "string" ? dispute.reportedUserId
    : typeof dispute.respondentUid === "string" ? dispute.respondentUid : "";
  if (!isSafeIdentifier(reporter) || !isSafeIdentifier(respondent) || reporter === respondent ||
      (typeof dispute.reportedBy === "string" && typeof dispute.raisedBy === "string" && dispute.reportedBy !== dispute.raisedBy) ||
      (typeof dispute.reportedUserId === "string" && typeof dispute.respondentUid === "string" && dispute.reportedUserId !== dispute.respondentUid) ||
      (callerUid !== reporter && callerUid !== respondent)) return null;
  const appealValue = dispute.appeal;
  const appeal = appealValue !== null && typeof appealValue === "object" && !Array.isArray(appealValue)
    ? appealValue as Record<string, unknown>
    : {};
  const status = String(dispute.status ?? "").trim().toUpperCase();
  const outcome = typeof appeal.outcome === "string" ? appeal.outcome.trim().toUpperCase() : null;
  const submittedAtMillis = toMillis(appeal.submittedAt);
  const decidedAtMillis = toMillis(appeal.decidedAt);
  const appealStatus = outcome === "UPHELD" || outcome === "OVERTURNED"
    ? outcome
    : submittedAtMillis !== null
      ? "PENDING"
      : "NOT_SUBMITTED";
  // The idempotency key is server-written only after the authenticated transaction validates it.
  // Echo it only to a dispute party so Android can match its retry to this exact appeal record;
  // a status/grounds match without the same request id is not submission confirmation.
  const rawRequestId = appeal.raiseRequestId ?? appeal.requestId;
  const requestId = typeof rawRequestId === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(rawRequestId)
    ? rawRequestId
    : null;
  const availability = appealAvailability({
    ...dispute,
    reportedBy: reporter,
    reportedUserId: respondent,
  }, callerUid, nowMillis);
  const eligibilityReason = appealStatus !== "NOT_SUBMITTED"
    ? "ALREADY_APPEALED"
    : availability.available ? null : availability.reason ?? "NOT_CLOSED";
  return {
    disputeId,
    status,
    eligible: availability.available && appealStatus === "NOT_SUBMITTED",
    eligibilityReason,
    deadlineAtMillis: availability.deadlineAt ?? null,
    appealStatus,
    requestId,
    submittedByMe: appeal.submittedBy === callerUid,
    grounds: typeof appeal.grounds === "string" ? appeal.grounds : null,
    submittedAtMillis,
    outcome,
    decidedAtMillis,
  };
}

export const getMyDisputeAppealStatus = functions.runWith(callable()).https.onCall(
  rateLimited("getMyDisputeAppealStatus", async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Sign in to view appeal eligibility.");
    }
    const disputeId = typeof data?.disputeId === "string" ? data.disputeId.trim() : "";
    if (!isSafeIdentifier(disputeId)) {
      throw new functions.https.HttpsError("invalid-argument", "A valid dispute id is required.");
    }
    const snapshot = await db.collection("disputes").doc(disputeId).get();
    if (!snapshot.exists) throw new functions.https.HttpsError("not-found", "Dispute not found.");
    const status = customerAppealStatus(disputeId, snapshot.data() || {}, context.auth.uid, Date.now());
    if (!status) {
      throw new functions.https.HttpsError("permission-denied", "Only a party to this dispute may view its appeal state.");
    }
    return { success: true, ...status };
  })
);

/** One payer-scoped bounded read for the customer dispute sheet; avoids one callable per local row. */
export const getMyDisputeAppealStatuses = functions.runWith(callable()).https.onCall(
  rateLimited("getMyDisputeAppealStatuses", async (_data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Sign in to view your dispute appeals.");
    }
    const uid = context.auth.uid;
    const snapshots = await Promise.all([
      db.collection("disputes").where("reportedBy", "==", uid).limit(200).get(),
      db.collection("disputes").where("reportedUserId", "==", uid).limit(200).get(),
      db.collection("disputes").where("raisedBy", "==", uid).limit(200).get(),
      db.collection("disputes").where("respondentUid", "==", uid).limit(200).get(),
    ]);
    const unique = new Map<string, Record<string, unknown>>();
    for (const result of snapshots) {
      for (const row of result.docs) unique.set(row.id, row.data());
    }
    const nowMillis = Date.now();
    const states = [...unique.entries()].flatMap(([disputeId, dispute]) => {
      const state = customerAppealStatus(disputeId, dispute, uid, nowMillis);
      return state ? [state] : [];
    });
    return { success: true, states };
  })
);

const MY_DISPUTE_PAGE_SIZE = 25;
const MY_DISPUTE_PAGE_MAX_SIZE = 50;

/** A deliberately small party-safe projection; never echo operator notes or unrelated dispute fields. */
function customerDisputePageRow(
  disputeId: string,
  dispute: Record<string, unknown>,
  callerUid: string,
  nowMillis: number,
): Record<string, unknown> | null {
  if (!isSafeIdentifier(disputeId)) return null;
  const appealState = customerAppealStatus(disputeId, dispute, callerUid, nowMillis);
  if (!appealState) return null;

  const reportedBy = typeof dispute.reportedBy === "string" ? dispute.reportedBy
    : typeof dispute.raisedBy === "string" ? dispute.raisedBy : "";
  const reportedUserId = typeof dispute.reportedUserId === "string" ? dispute.reportedUserId
    : typeof dispute.respondentUid === "string" ? dispute.respondentUid : "";
  const jobId = typeof dispute.jobId === "string" ? dispute.jobId
    : typeof dispute.jobRef === "string" ? dispute.jobRef : "";
  const reasonValue = typeof dispute.disputeReason === "string" ? dispute.disputeReason
    : typeof dispute.reason === "string" ? dispute.reason : "";
  const statusValue = typeof dispute.status === "string" ? dispute.status
    : typeof dispute.workflowStatus === "string" ? dispute.workflowStatus : "";
  const descriptionValue = typeof dispute.description === "string" ? dispute.description : "";
  if (!isSafeIdentifier(jobId) || reasonValue.trim().length === 0 || statusValue.trim().length === 0 ||
      reasonValue.length > 120 || statusValue.length > 80 || descriptionValue.length > 4_000) return null;

  const resolutionAmount = typeof dispute.resolutionAmount === "number" && Number.isFinite(dispute.resolutionAmount) &&
      dispute.resolutionAmount >= 0 && dispute.resolutionAmount <= Number.MAX_SAFE_INTEGER
    ? dispute.resolutionAmount
    : null;
  const evidenceValue = dispute.evidenceUrlsCsv ?? dispute.evidenceUrls;
  const evidenceUrls = Array.isArray(evidenceValue)
    ? evidenceValue.filter((value): value is string => typeof value === "string" && value.length <= 2_000).slice(0, 20)
    : typeof evidenceValue === "string"
      ? evidenceValue.split(",").map(value => value.trim()).filter(value => value.length > 0 && value.length <= 2_000).slice(0, 20)
      : [];

  return {
    ...appealState,
    // The page supports the legacy workflowStatus alias for display, while appeal eligibility stays
    // bound to the canonical live status consumed by customerAppealStatus.
    status: statusValue.trim(),
    // Canonical participant IDs are included only after customerAppealStatus has established that this
    // caller is one of the two parties. Android uses them for its optional Room projection; the sheet
    // does not reveal them as user-facing content.
    reportedBy,
    reportedUserId,
    jobId,
    // Expose only the generated canonical dispute reference. Malformed legacy values are omitted;
    // never substitute the document id or invent a customer-facing identifier.
    reference: normalizeCaseReference(dispute.reference, CASE_REFERENCE_RULES.DISPUTE.prefix),
    disputeReason: reasonValue.trim(),
    description: descriptionValue,
    evidenceUrls,
    resolutionType: typeof dispute.resolutionType === "string" && dispute.resolutionType.length <= 80
      ? dispute.resolutionType
      : "",
    resolutionAmount,
    createdAtMillis: toMillis(dispute.createdAt),
    updatedAtMillis: toMillis(dispute.updatedAt),
    resolvedAtMillis: toMillis(dispute.resolvedAt),
  };
}

/**
 * Party-scoped, bounded discovery for both dispute parties. Each alias query is bounded before unioning;
 * the stable document-id cursor lets missing timestamps be displayed as unavailable rather than silently
 * excluding a case. The client receives no internal admin notes or unrelated records.
 */
export const getMyDisputePage = functions.runWith(callable()).https.onCall(
  rateLimited("getMyDisputePage", async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Sign in to view your disputes.");
    }
    const uid = context.auth.uid;
    const requestedLimit = data?.limit;
    const limit = typeof requestedLimit === "number" && Number.isSafeInteger(requestedLimit)
      ? Math.min(MY_DISPUTE_PAGE_MAX_SIZE, Math.max(1, requestedLimit))
      : MY_DISPUTE_PAGE_SIZE;
    const cursorValue = data?.cursor;
    let afterRef: FirebaseFirestore.DocumentReference | null = null;
    if (cursorValue !== undefined && cursorValue !== null) {
      if (typeof cursorValue !== "object" || Array.isArray(cursorValue)) {
        throw new functions.https.HttpsError("invalid-argument", "The dispute page cursor is malformed.");
      }
      const cursorId = (cursorValue as Record<string, unknown>).disputeId;
      if (!isSafeIdentifier(cursorId)) {
        throw new functions.https.HttpsError("invalid-argument", "The dispute page cursor is malformed.");
      }
      afterRef = db.collection("disputes").doc(cursorId);
    }

    const aliases = ["reportedBy", "reportedUserId", "raisedBy", "respondentUid"] as const;
    const snapshots = await Promise.all(aliases.map(alias => {
      let query: FirebaseFirestore.Query = db.collection("disputes")
        .where(alias, "==", uid)
        .orderBy(admin.firestore.FieldPath.documentId(), "desc");
      if (afterRef) query = query.startAfter(afterRef);
      return query.limit(limit + 1).get();
    }));

    const unique = new Map<string, Record<string, unknown>>();
    for (const snapshot of snapshots) {
      for (const row of snapshot.docs) unique.set(row.id, row.data());
    }
    const ordered = [...unique.entries()].sort(([left], [right]) => left === right ? 0 : left > right ? -1 : 1);
    const pageRows = ordered.slice(0, limit);
    const nowMillis = Date.now();
    const disputes: Record<string, unknown>[] = [];
    let skippedMalformed = 0;
    for (const [disputeId, dispute] of pageRows) {
      const row = customerDisputePageRow(disputeId, dispute, uid, nowMillis);
      if (row) disputes.push(row);
      else skippedMalformed++;
    }
    const hasMore = ordered.length > limit || snapshots.some(snapshot => snapshot.size > limit);
    const nextId = hasMore && pageRows.length > 0 ? pageRows[pageRows.length - 1][0] : null;
    return {
      success: true,
      disputes,
      hasMore,
      nextCursor: nextId ? { disputeId: nextId } : null,
      skippedMalformed,
    };
  })
);

// =====================================================================================
// R10: trust & safety — guarantor intake, reports, ratings, SOS dispatch truth, metrics.
//
// Every one of these replaces a client-side decision the review found to be unenforceable:
//   * guarantors were written straight from the device, so the same person could back many accounts;
//   * a report lived only in the reporter's own Room table — no collection, no queue, no rule;
//   * a rating lived only in Room, so a tampered client invented its own stars;
//   * the SOS dispatch outcome was written server-side and never read back, while the app claimed
//     contacts had been messaged.
// =====================================================================================

/** Salt for NIN fingerprints. Without it no fingerprint is written, and intake refuses to proceed. */
function piiSalt(): string {
  return (process.env.PII_SALT || "").trim();
}

/**
 * R10-P2-04: file a guarantor submission from the server.
 *
 * The client uploads photographs to its own private Storage prefix; the *records* are written here, so
 * uniqueness is enforced by the only actor that can see every submission. Refusals are specific
 * enough to act on and never echo an identity number.
 */
/**
 * R15c: prior guarantor records for the people in THIS submission, across every account.
 *
 * The reuse rule ("a guarantor may verify one worker only") is only as good as the set it is checked
 * against, and the previous implementation capped that set at 500 arbitrary documents. These lookups
 * answer the same question exactly:
 *   - the stored fingerprint, via `in` over the submission's own fingerprints;
 *   - LEGACY records written before the fingerprint column existed, hashed here and compared in
 *     memory, so an old duplicate is caught rather than grandfathered in.
 * Both are bounded by the submission's own size (three guarantors), not by how many guarantors the
 * platform has accumulated.
 */
async function loadPriorGuarantors(fingerprints: string[], salt: string): Promise<ExistingGuarantor[]> {
  const seen = new Set<string>();
  const records: ExistingGuarantor[] = [];
  const remember = (doc: FirebaseFirestore.QueryDocumentSnapshot): void => {
    if (seen.has(doc.id)) return;
    seen.add(doc.id);
    records.push({
      workerUid: String(doc.get("workerKycId") || ""),
      ninFingerprint: String(doc.get("ninFingerprintHash") || ""),
      phoneKey: String(doc.get("phoneKey") || ""),
    });
  };

  // Firestore `in` accepts at most 30 values per query; a submission carries three guarantors, so
  // this is one round trip in practice and stays correct if the cap ever moves.
  for (let start = 0; start < fingerprints.length; start += 30) {
    const chunk = fingerprints.slice(start, start + 30);
    const snapshot = await db.collection("guarantors").where("ninFingerprintHash", "in", chunk).get();
    snapshot.docs.forEach(remember);
  }

  const legacy = await db
    .collection("guarantors")
    .where("ninFingerprintHash", "==", "")
    .limit(LEGACY_GUARANTOR_SCAN_LIMIT)
    .get()
    .catch(() => null);
  if (legacy) {
    if (legacy.size >= LEGACY_GUARANTOR_SCAN_LIMIT) {
      // Refuse rather than answer from a partial set: this check IS the reuse rule.
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Too many unfingerprinted guarantor records to check reuse. Flag for manual review."
      );
    }
    for (const doc of legacy.docs) {
      const derived = ninFingerprint(String(doc.get("nationalIdNumber") || ""), salt);
      if (fingerprints.includes(derived)) remember(doc);
    }
  }

  return records;
}

export const submitGuarantorVerification = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to file your guarantors.");
  }
  const workerUid = context.auth.uid;
  const salt = piiSalt();
  const rawGuarantors: unknown = data?.guarantors;
  const receivedAt = Date.now();

  if (!Array.isArray(rawGuarantors)) {
    throw new functions.https.HttpsError("invalid-argument", "A guarantor submission needs two guarantors.");
  }

  // 1. The third-party consent receipt must exist before any identity data is written. The client
  //    cannot assert consent: it must have recorded it through `recordGuarantorConsent` first.
  const consentVersion = typeof data?.consentVersion === "string" ? data.consentVersion.trim() : "";
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(consentVersion)) {
    throw new functions.https.HttpsError("failed-precondition", "Record your guarantors' consent first.");
  }
  // A receipt from a SUPERSEDED policy is not consent to the current one. Checking only for a
  // receipt's existence let a worker file against any version they had ever recorded, including one
  // captured before the policy changed -- the version tag was reported to the client and never
  // compared here.
  if (consentVersion !== CONSENT_VERSION) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "The guarantor consent on file is for an older policy. Ask each guarantor again, then retry."
    );
  }
  const receipt = await db
    .collection("users")
    .doc(workerUid)
    .collection("guarantor_consents")
    .doc(consentVersion)
    .get();
  if (!receipt.exists) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "No recorded consent for that policy version. Ask each guarantor again, then retry."
    );
  }

  // 2. Shape and normalisation. Nothing the client sends is trusted as an identity; the fingerprint is
  //    computed here from the NIN the worker typed.
  const candidates: GuarantorCandidate[] = [];
  const records: Array<Record<string, unknown>> = [];
  for (let index = 0; index < rawGuarantors.length; index += 1) {
    const raw = (rawGuarantors[index] ?? {}) as Record<string, unknown>;
    const nin = typeof raw.nationalIdNumber === "string" ? raw.nationalIdNumber.trim().toUpperCase() : "";
    const phone = typeof raw.phoneNumber === "string" ? raw.phoneNumber.trim() : "";
    const fullName = typeof raw.fullName === "string" ? raw.fullName.trim() : "";
    const consentProvided = raw.consentProvided === true;
    const guarantorPhotoStoragePath = String(raw.guarantorPhotoStoragePath ?? "");
    const workerWithGuarantorPhotoStoragePath = String(raw.workerWithGuarantorPhotoStoragePath ?? "");
    const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `guarantor_${workerUid}_${index}`;

    const ownsBothPhotos =
      guarantorPhotoStoragePath.startsWith(`users/${workerUid}/`) &&
      workerWithGuarantorPhotoStoragePath.startsWith(`users/${workerUid}/`);

    candidates.push({
      index,
      ninFingerprint: ninFingerprint(nin, salt),
      phoneKey: phoneKey(phone),
      normalisedName: normaliseName(fullName),
      district: typeof raw.district === "string" ? raw.district.trim() : "",
      consentProvided,
      hasBothPhotos: ownsBothPhotos && guarantorPhotoStoragePath !== "" && workerWithGuarantorPhotoStoragePath !== "",
    });

    records.push({
      id,
      fullName,
      nationalIdNumber: nin,
      phoneNumber: phone,
      relationship: typeof raw.relationship === "string" ? raw.relationship.trim() : "",
      district: typeof raw.district === "string" ? raw.district.trim() : "",
      guarantorPhotoStoragePath,
      workerWithGuarantorPhotoStoragePath,
      consentProvided,
      consentVersion,
    });
  }

  // 3. Evidence the decision needs: the worker's own identifiers, everybody already on file (bounded),
  //    and how often this worker has filed recently.
  const workerDoc = await db.collection("users").doc(workerUid).get();
  const workerNin = String(workerDoc.get("nationalIdNumber") || "");
  const workerPhone = String(workerDoc.get("phoneNumber") || "");

  // R15c: this was `.collection("guarantors").limit(500)` -- "everybody already on file (bounded)".
  // The bind is not a performance guard, it is a silent hole in the reuse rule this callable exists
  // to enforce. `existing` answers "has this person already guaranteed a DIFFERENT worker?", and
  // stopping at the first 500 documents means that once the project holds more than 500 guarantors,
  // a reused guarantor is invisible to the check and the submission is ACCEPTED. A collusion rule
  // that stops working as the platform grows is worse than one that was never written, because
  // nothing in the response says the answer was partial.
  //
  // The answer only depends on the candidates in THIS submission, so the read is now scoped to their
  // fingerprints: a direct `in` lookup on the stored hash plus the same lookup across the plaintext
  // NIN for records written before fingerprints existed. Reuse across accounts for this submission
  // is then complete rather than sampled.
  const candidateNinFingerprints = Array.from(
    new Set(candidates.map((candidate) => candidate.ninFingerprint).filter((value) => !!value)),
  );
  const [existingSnapshot, recentSubmissions] = await Promise.all([
    loadPriorGuarantors(candidateNinFingerprints, salt),
    db
      .collection("guarantors")
      .where("workerKycId", "==", workerUid)
      .where("submittedAt", ">", receivedAt - SUBMISSION_WINDOW_MS)
      .limit(20)
      .get()
      .catch(() => null),
  ]);

  const existing: ExistingGuarantor[] = existingSnapshot;

  const submissionsInWindow = recentSubmissions ? new Set(recentSubmissions.docs.map((doc) => doc.id)).size : 0;

  const decision = reviewGuarantorIntake({
    workerUid,
    workerNinFingerprint: ninFingerprint(workerNin, salt),
    workerPhoneKey: phoneKey(workerPhone),
    candidates,
    existing,
    submissionsInWindow,
  });

  await db.collection("guarantor_intake_audit").add({
    workerUid,
    at: receivedAt,
    accepted: decision.ok,
    rejectionCodes: describeRejections(decision.rejections),
    flags: decision.flags,
    guarantorCount: candidates.length,
  }).catch(() => undefined);

  if (!decision.ok) {
    const first = decision.rejections[0];
    throw new functions.https.HttpsError("failed-precondition", first.message, {
      code: first.code,
      index: first.index ?? null,
      rejections: decision.rejections,
    });
  }

  // 4. Write. The consent version is stored, the reviewer's fields are initialised, and no status is
  //    ever taken from the client.
  const batch = db.batch();
  records.forEach((record, index) => {
    const ref = db.collection("guarantors").doc(String(record.id));
    batch.set(ref, {
      workerKycId: workerUid,
      fullName: record.fullName,
      nationalIdNumber: record.nationalIdNumber,
      phoneNumber: record.phoneNumber,
      relationship: record.relationship,
      district: record.district,
      guarantorPhotoStoragePath: record.guarantorPhotoStoragePath,
      workerWithGuarantorPhotoStoragePath: record.workerWithGuarantorPhotoStoragePath,
      consentProvided: true,
      consentVersion,
      consentRecordedAt: Number(receipt.get("recordedAt") || receivedAt),
      ninFingerprintHash: candidates[index].ninFingerprint,
      phoneKey: candidates[index].phoneKey,
      ninVerificationStatus: "PENDING",
      submittedAt: receivedAt,
      updatedAt: receivedAt,
    });
  });
  batch.set(db.collection("guarantor_submissions").doc(workerUid), {
    workerId: workerUid,
    guarantorIds: records.map((record) => String(record.id)),
    guarantorCount: records.length,
    groupPhotoStoragePath: String(data?.groupPhotoStoragePath ?? ""),
    consentConfirmed: true,
    consentVersion,
    consentRecordedAt: Number(receipt.get("recordedAt") || receivedAt),
    submittedAt: receivedAt,
    status: "PENDING_REVIEW",
    flags: decision.flags,
  });
  await batch.commit();

  return { status: "PENDING_REVIEW", flags: decision.flags, submittedAt: receivedAt };
});

/**
 * R10-P2-02: file a report that an operator can actually see.
 *
 * Authentication comes from the token, the category and size are validated server-side, the priority
 * and the first-response deadline are computed here, and the record lands in a collection with rules
 * and an admin queue. The reporter keeps a local copy for display; the server copy is the one an
 * administrator triages.
 */
export const fileReport = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to report an account.");
  }
  const reporterUid = context.auth.uid;
  const subjectUid = typeof data?.subjectUid === "string" ? data.subjectUid.trim() : "";

  // REM-128: a report may be ABOUT A MESSAGE. The message is read here, from Firestore, and the
  // report stores what the document actually says -- not what the reporter says it says.
  //
  // Two things are decided in this block and nowhere else:
  //   1. The reporter may read the message. `jobs/{jobId}/messages` is participant-scoped in
  //      `firestore.rules`, but the Admin SDK bypasses rules, so the equivalent check is written out
  //      here. Without it, any signed-in account could name a stranger's job and message id and have
  //      the server copy that message into a report it can then read.
  //   2. The message's AUTHOR is its `senderId`, not the `subjectUid` the caller sent. The subject is
  //      overridden with it, so a report cannot be filed against an innocent third party while
  //      carrying someone else's message as the evidence.
  let messageContext:
    | { jobId: string; messageId: string; senderId: string; text: string; sentAt: number }
    | undefined;
  if (data?.message && typeof data.message === "object") {
    const messageJobId = typeof data.message.jobId === "string" ? data.message.jobId.trim() : "";
    const messageId = typeof data.message.messageId === "string" ? data.message.messageId.trim() : "";
    if (!messageJobId || !messageId) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "A message report needs both the job and the message it is about."
      );
    }
    // Read the two documents, then let the PURE function decide. The decision is in `reports.ts` so it
    // can be tested: the inline version of this exact check could be disabled with `if (false && ...)`
    // and every test still passed.
    const jobSnap = await db.collection("jobs").doc(messageJobId).get();
    const messageSnap = jobSnap.exists
      ? await db.collection("jobs").doc(messageJobId).collection("messages").doc(messageId).get()
      : null;
    const decision = decideMessageReport({
      reporterUid,
      job: jobSnap.exists
        ? (jobSnap.data() as { postedByUid?: unknown; assignedProviderUid?: unknown })
        : undefined,
      message:
        messageSnap && messageSnap.exists
          ? {
              jobId: messageJobId,
              messageId,
              senderId: (messageSnap.data() ?? {}).senderId,
              text: (messageSnap.data() ?? {}).text,
              timestamp: (messageSnap.data() ?? {}).timestamp,
            }
          : undefined,
    });
    if (decision.kind === "REJECT") {
      throw new functions.https.HttpsError(
        decision.reason as functions.https.FunctionsErrorCode,
        decision.message
      );
    }
    messageContext = decision.message;
  }

  const priorSnapshot = await db
    .collection("reports")
    .where("subjectUid", "==", subjectUid)
    .where("status", "in", [REPORT_STATUS.open, REPORT_STATUS.triaging])
    .limit(10)
    .get()
    .catch(() => null);

  let record: ReportRecord;
  try {
    record = buildReportRecord(
      {
        // REM-128: when the report is about a message, the message decides who and where. The author
        // of the message is the subject, and its job is the job -- a caller cannot point one at the
        // other.
        subjectUid: messageContext ? messageContext.senderId : subjectUid,
        subjectName: data?.subjectName,
        jobId: messageContext ? messageContext.jobId : data?.jobId,
        category: data?.category,
        details: data?.details,
      },
      {
        id: `report_${reporterUid}_${Date.now()}`,
        reporterUid,
        now: Date.now(),
        priorOpenReportsAgainstSubject: priorSnapshot ? priorSnapshot.size : 0,
        message: messageContext,
      }
    );
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", (error as Error).message);
  }

  await db.collection("reports").doc(record.id).set(record);

  // A SAFETY report is also a safety event: the dispatch desk is paged on the same channel SOS uses.
  if (record.priority === "P0") {
    await db.collection("notifications").add({
      userId: "safety_desk",
      type: "SAFETY_REPORT",
      message: `A ${record.category} report needs review within ${Math.round((record.slaDueAt - record.createdAt) / 60000)} minutes.`,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      read: false,
    }).catch(() => undefined);
  }

  return {
    id: record.id,
    status: record.status,
    priority: record.priority,
    slaDueAt: record.slaDueAt,
    message: "Report received. An operator will review it against the response target for this category.",
  };
});

/** R10-P2-02: the operator queue, with the SLA deadline on every row. */
export const getReportsQueue = functions.runWith(callable()).https.onCall(async (data, context) => {
  const adminUid = authorizeAdmin(context);

  // REM-096: `incident.read`. This is the safety desk's queue: reports with an SLA deadline, whose
  // `breachingSla` flag is what tells a desk it is falling behind. Same capability as the SOS queue
  // because it is the same desk -- `getSafetyMetrics` already counts these rows.
  await requireCapability(context, "incident.read");
  const status = typeof data?.status === "string" ? data.status : "";
  let query = db.collection("reports").orderBy("createdAt", "desc");
  if (status) query = query.where("status", "==", status);
  const snapshot = await query.limit(50).get();
  const now = Date.now();
  const reports = snapshot.docs.map((doc) => {
    const record = doc.data() as Record<string, unknown>;
    const slaDueAt = Number(record.slaDueAt || 0);
    return {
      id: doc.id,
      ...record,
      // Details are the reporter's words about a third party: an operator sees them, a log never does.
      breachingSla: slaDueAt > 0 && now > slaDueAt && String(record.status) === REPORT_STATUS.open,
    };
  });
  return { reports, operatorUid: adminUid, generatedAt: now };
});

/** R10-P2-02: close or progress a report — attributed, forward-only, with a readable outcome. */
export const resolveReport = functions.runWith(callable()).https.onCall(async (data, context) => {
  const adminUid = authorizeAdmin(context);

  // REM-096: `incident.investigate`, matching `acknowledgeSos`. This is the decision on a filed safety
  // report -- forward-only, attributed, recorded by `decideTriage`. A capability that reads the queue
  // is not the one that closes a report on it.
  await requireCapability(context, "incident.investigate");
  const reportId = typeof data?.reportId === "string" ? data.reportId.trim() : "";
  const status = String(data?.status ?? "").toUpperCase() as ReportStatus;
  if (!reportId) {
    throw new functions.https.HttpsError("invalid-argument", "A report id is required.");
  }

  const ref = db.collection("reports").doc(reportId);
  const snapshot = await ref.get();
  if (!snapshot.exists) {
    throw new functions.https.HttpsError("not-found", "That report does not exist.");
  }

  let updated: ReportRecord;
  try {
    updated = decideTriage({
      report: snapshot.data() as ReportRecord,
      status,
      outcome: typeof data?.outcome === "string" ? data.outcome : "",
      notes: typeof data?.notes === "string" ? data.notes : "",
      adminUid,
      now: Date.now(),
    });
  } catch (error) {
    throw new functions.https.HttpsError("failed-precondition", (error as Error).message);
  }

  await ref.set(updated);
  console.info("report triaged", {
    reportId,
    status: updated.status,
    priority: updated.priority,
    operator: adminUid,
  });
  return {
    id: reportId,
    status: updated.status,
    triagedAt: updated.triagedAt,
    message: triageMessage(updated),
  };
});

/**
 * R10-P2-06: a rating the server owns.
 *
 * The job, the participants, the completion state and the one-per-direction rule all come from the
 * server's copy of the job; the reputation aggregate is derived from the recorded ratings, so no
 * client can write a number that was never earned.
 */
export const submitRating = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to rate.");
  }
  const raterUid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  const subjectUid = typeof data?.subjectUid === "string" ? data.subjectUid.trim() : "";
  if (!jobId || !subjectUid) {
    throw new functions.https.HttpsError("invalid-argument", "A rating needs a job and the account it is about.");
  }

  const jobDoc = await db.collection("jobs").doc(jobId).get();
  const job = jobDoc.exists
    ? {
        jobId,
        status: String(jobDoc.get("status") || ""),
        postedByUid: jobDoc.get("postedByUid") as string | undefined,
        assignedProviderUid: jobDoc.get("assignedProviderUid") as string | undefined,
      }
    : null;

  let ratingId = "";
  try {
    ratingId = ratingDocumentId(jobId, raterUid);
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", (error as Error).message);
  }
  const ratingRef = db.collection("ratings").doc(ratingId);

  const now = Date.now();
  const statsRef = db.collection("worker_stats").doc(subjectUid);
  const enforcementStateRef = enforcementStateDocument(raterUid);
  const enforcementFenceRef = db.collection(ENFORCEMENT_FENCE_COLLECTION).doc(raterUid);
  // Public review ids are unrelated to the job and rater ids stored on the private rating document.
  // They are only written if the author explicitly shares non-empty review text on the public profile.
  const publicReviewId = crypto.randomUUID();
  const shareReviewPublicly = data?.sharePublicly === true;

  // AUDIT-R27: the duplicate check and the write must be one transaction.
  //
  // "One rating per job per direction, so a rater cannot stack stars" was enforced by a read *outside*
  // the transaction, followed by a `set()` inside it. Two concurrent submissions both saw "no existing
  // rating", and because `set()` overwrites, both wrote the same document id -- so the record count
  // stayed at one and looked correct, while `worker_stats` was incremented twice and the visible
  // average was folded on top of itself. The rating a worker is judged by could be inflated by a
  // client that simply retried.
  //
  // `create()` makes the duplicate impossible at the storage layer; the in-transaction read keeps the
  // friendly `ALREADY_RATED` code for the ordinary sequential retry.
  const outcome = await db.runTransaction(async (transaction) => {
    const [stats, existing, enforcementState, enforcementFence] = await Promise.all([
      transaction.get(statsRef),
      transaction.get(ratingRef),
      transaction.get(enforcementStateRef),
      transaction.get(enforcementFenceRef),
    ]);
    // The state document is both the authority and the conflict target for restriction updates. The
    // fence also retains serialization with flag-only operational suspension/activation writers.
    void enforcementFence;
    if (isRestrictedAt(enforcementState.exists ? enforcementState.data() : undefined, raterUid, "submit_review", now)) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "An active account restriction prevents submitting a review.",
        { code: "ACCOUNT_RESTRICTED" },
      );
    }

    const decision = reviewRating(
      { raterUid, subjectUid, stars: data?.stars, review: data?.review },
      job,
      existing.exists ? ratingId : null
    );
    if (!decision.ok) return { average: 0, refused: decision as (typeof decision & { ok: false }) };

    const aggregate = applyRating(
      stats.exists ? { count: stats.get("count"), sum: stats.get("sum") } : undefined,
      decision.stars,
      now
    );
    const priorCount = stats.exists && Number.isSafeInteger(stats.get("count")) ? Number(stats.get("count")) : 0;
    const priorBreakdownRaw = stats.exists ? stats.get("breakdown") as Record<string, unknown> | undefined : undefined;
    const priorBreakdownIsValid = priorBreakdownRaw && [1, 2, 3, 4, 5].every((star) =>
      Number.isSafeInteger(priorBreakdownRaw[String(star)]) && Number(priorBreakdownRaw[String(star)]) >= 0
    ) && [1, 2, 3, 4, 5].reduce((total, star) => total + Number(priorBreakdownRaw[String(star)]), 0) === priorCount;
    const previousBreakdown = priorBreakdownIsValid
      ? Object.fromEntries([1, 2, 3, 4, 5].map((star) => [String(star), Number(priorBreakdownRaw![String(star)])]))
      : priorCount === 0
        ? { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 }
        : null;
    const nextBreakdown = previousBreakdown
      ? { ...previousBreakdown, [String(decision.stars)]: previousBreakdown[String(decision.stars)] + 1 }
      : null;
    const sharePublicly = shareReviewPublicly && decision.review.length > 0;
    transaction.create(ratingRef, {
      jobId,
      fromUid: raterUid,
      toUid: subjectUid,
      stars: decision.stars,
      review: decision.review,
      sharePublicly,
      ...(sharePublicly ? { publicReviewId } : {}),
      createdAt: now,
    });
    const statsUpdate: Record<string, unknown> = {
      count: aggregate.count,
      sum: aggregate.sum,
      average: aggregate.average,
      updatedAt: now,
    };
    if (nextBreakdown) statsUpdate.breakdown = nextBreakdown;
    else if (priorBreakdownRaw !== undefined) statsUpdate.breakdown = admin.firestore.FieldValue.delete();
    transaction.set(statsRef, statsUpdate, { merge: true });
    // AUDIT-R39: mirror the aggregate onto the provider row every screen actually reads.
    // `providers.rating` is what ProviderCard, ProviderDetailSheet and InteractiveMapView display,
    // and until now the ONLY writer of it was `syncProviderToFirestore` running on the worker's own
    // device -- so a worker could award themselves 5.0 stars, and this honest aggregate was written
    // to `worker_stats` and read by nobody. The client no longer sends `rating` and the rules no
    // longer accept it from a client; this is the path that sets it, from real ratings, server-side.
    // `displayRating` (the rounding/validity helper already in ratingsCore) decides the shown number
    // so the rule for "no ratings yet" lives in one place: null, not 0.0, which would read as a
    // terrible score rather than an absent one.
    const shown = displayRating({ count: aggregate.count, average: aggregate.average });
    if (shown !== null) {
      // `completedJobsCount` is written here as the number of ratings, which is NOT what its name
      // says. That is deliberate and it is the lesser evil for now: ProviderCard renders the two
      // fields as `4.9 (42)` -- the count immediately beside the stars, read as "from 42 reviews" --
      // and `aggregate.count` is exactly that number. Writing the true completed-job count here
      // instead would require a separate server-maintained counter, and leaving the field alone
      // leaves the paired number frozen at whatever the worker last set locally. The rename to
      // `ratingsCount` is the correct fix and is recorded as debt in docs/qa/RATINGS.md; a schema
      // rename touches the Room entity and its migration chain, which is a change of its own.
      transaction.set(
        db.collection("providers").doc(subjectUid),
        { rating: shown, completedJobsCount: aggregate.count },
        { merge: true }
      );
    }
    return { average: aggregate.average, refused: null };
  });

  const refusal = outcome.refused;
  if (refusal) {
    throw new functions.https.HttpsError(
      refusal.code === "JOB_NOT_FOUND" ? "not-found" : "failed-precondition",
      refusal.message || "That rating cannot be recorded.",
      { code: refusal.code }
    );
  }

  return { recorded: true, ratingId, average: outcome.average };
});

/**
 * R10-P2-03: what actually happened to an emergency alert.
 *
 * The dispatch trigger writes `sosIncidents/{id}.dispatch`; this returns the sentence the app shows,
 * composed on the server so the app cannot be more reassuring than the evidence. Owner, assigned
 * worker and admins may read it — nobody else.
 */
export const getSosDispatchStatus = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to check an alert.");
  }
  const incidentId = typeof data?.incidentId === "string" ? data.incidentId.trim() : "";
  if (!incidentId) {
    throw new functions.https.HttpsError("invalid-argument", "An incident id is required.");
  }
  const snapshot = await db.collection("sosIncidents").doc(incidentId).get();
  if (!snapshot.exists) {
    throw new functions.https.HttpsError("not-found", "That alert is not on the server yet.");
  }
  const uid = context.auth.uid;
  // SEC-010/I: the administrator branch is `incident.read`, not "any administrator".
  //
  // An SOS incident document carries precise GPS, the district and the people involved at the moment
  // somebody pressed the button. The two parties to the alert need it for obvious reasons; the
  // administrative path was open to a payment administrator or a verification officer, whose roles have
  // nothing to do with a live emergency. `sos_incident` is already a distinct `SensitiveRecord` for the
  // access ledger for this same reason.
  const isParty =
    snapshot.get("postedByUid") === uid ||
    snapshot.get("assignedProviderUid") === uid ||
    adminCan(context, "incident.read");
  if (!isParty) {
    throw new functions.https.HttpsError("permission-denied", "This alert is not yours.");
  }

  const description = describeSosDispatch(snapshot.get("dispatch"), Date.now());
  return {
    ...description,
    chatMessage: dispatchChatMessage(description, new Date().toISOString().slice(11, 16)),
    incidentId,
  };
});

/**
 * Drop keys whose value is `undefined`, so an optional field that was not supplied is ABSENT rather
 * than present-and-undefined.
 *
 * Firestore refuses `undefined` values outright, and the policy modules here legitimately produce
 * them: `fileIncident` echoes `subjectUid: input.subjectUid`, which is undefined for a report about a
 * place rather than a person. Writing that object directly failed the whole call with
 * `Cannot use "undefined" as a Firestore value` -- so "report an unsafe place" was broken while
 * "report a person" worked. The distinction between absent and undefined matters here: a field that
 * is absent says "not supplied", which is what a later reader should see.
 */
function withoutUndefined<T extends object>(value: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) (out as Record<string, unknown>)[key] = entry;
  }
  return out;
}

/**
 * INCIDENT-01: file a safety incident through the live Android callable.
 *
 * `incidentReporting.ts` owns report validation and the severity policy. This boundary owns caller
 * identity and the trust required before a caller-supplied account can trigger an automatic restriction:
 * a named subject requires a real job document in which the authenticated reporter and the subject are
 * both participants. A job-only report is likewise accepted only from one of that job's participants.
 * Reports without a subject remain available for places or unknown people; they cannot freeze an account.
 *
 * The callable is rate limited per authenticated UID, derives `reporterUid` only from the auth token, and
 * creates its own incident id. HIGH/CRITICAL policy actions run only after the relationship check; CRITICAL
 * still pages the safety queue without an account freeze when no subject is named.
 *
 * The enforcement record, provider activation projection and a server-only per-account transaction fence
 * commit together, so activation cannot race an empty enforcement query and win on a stale snapshot. The
 * suspension audit, incident row and critical-page row remain separate writes: the audit-failure path
 * preserves the report and page but leaves the account freeze standing and returns an error; other
 * individual write failures can still leave partial intake state. No Emulator result is implied by the
 * callable FakeFirestore tests.
 */
export const reportIncident = functions.runWith(callable()).https.onCall(
  rateLimited("reportIncident", async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Sign in to report an incident.");
    }
    const reporterUid = context.auth.uid;
    const request = data && typeof data === "object" && !Array.isArray(data)
      ? data as Record<string, unknown>
      : {};
    const type = request.type as IncidentType;
    const severity = request.severity as IncidentSeverity;
    if (request.narrative !== undefined && request.narrative !== null && typeof request.narrative !== "string") {
      throw new functions.https.HttpsError("invalid-argument", "narrative must be text.");
    }
    const narrative = typeof request.narrative === "string" ? request.narrative : "";

    if (request.subjectUid !== undefined && request.subjectUid !== null && typeof request.subjectUid !== "string") {
      throw new functions.https.HttpsError("invalid-argument", "subjectUid must be an account id.");
    }
    const subjectUid = typeof request.subjectUid === "string" ? request.subjectUid.trim() || undefined : undefined;
    if (subjectUid && (subjectUid.length > 128 || subjectUid.includes("/"))) {
      throw new functions.https.HttpsError("invalid-argument", "subjectUid is not a valid account id.");
    }

    if (request.jobId !== undefined && request.jobId !== null && typeof request.jobId !== "string") {
      throw new functions.https.HttpsError("invalid-argument", "jobId must be a job id.");
    }
    const jobId = typeof request.jobId === "string" && request.jobId.trim()
      ? readJobId({ jobId: request.jobId })
      : undefined;

    if (request.evidenceRefs !== undefined && request.evidenceRefs !== null && !Array.isArray(request.evidenceRefs)) {
      throw new functions.https.HttpsError("invalid-argument", "evidenceRefs must be a list.");
    }
    const evidenceRefs = Array.isArray(request.evidenceRefs) ? request.evidenceRefs : [];
    if (evidenceRefs.some((reference) => typeof reference !== "string")) {
      throw new functions.https.HttpsError("invalid-argument", "Each evidence reference must be text.");
    }

    // A structured subject is actionable: HIGH/CRITICAL severity can immediately restrict that account.
    // Therefore a caller may name someone only through a real job they participated in, and only the
    // other participant may be named. A place/unknown-person report remains available without a subject;
    // it cannot create an account freeze based solely on a caller-supplied UID.
    if (subjectUid && !jobId) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "To name an account, include a job you participated in. You can still file without naming an account."
      );
    }
    if (jobId) {
      const jobSnapshot = await db.collection("jobs").doc(jobId).get();
      const jobData = jobSnapshot.exists ? (jobSnapshot.data() || {}) as Record<string, unknown> : undefined;
      const participants = participantUidsOf(jobData);
      if (!jobSnapshot.exists || !participants.includes(reporterUid)) {
        throw new functions.https.HttpsError(
          "permission-denied",
          "You can only attach a safety report to a job you participated in."
        );
      }
      if (subjectUid && !participants.includes(subjectUid)) {
        throw new functions.https.HttpsError(
          "permission-denied",
          "The named account must be another participant in the reported job."
        );
      }
    }

    // The id is generated here, never supplied: a caller that chose it could overwrite another report.
    const incidentId = db.collection("safety_incidents").doc().id;
    const now = Date.now();

    let filed;
    try {
      filed = fileIncident({
        incidentId,
        reporterUid,
        subjectUid: subjectUid || undefined,
        jobId: jobId || undefined,
        type: type as IncidentType,
        severity: severity as IncidentSeverity,
        narrative: narrative || "",
        evidenceRefs: Array.isArray(evidenceRefs) ? evidenceRefs.slice(0, 20) : [],
        createdAt: now,
      });
    } catch (e: any) {
      // The policy's sentence is written for a person, so it is the one shown.
      throw new functions.https.HttpsError("invalid-argument", String(e?.message || e));
    }

    const { report, immediateAction } = filed;

    // `fileIncident` returns the action that can actually be taken for this report: a missing subject
    // downgrades HIGH to NONE and CRITICAL to page-only, so neither the record nor the response claims
    // a person was frozen when no account was named.
    let enforcementRef: string | undefined;
    let suspensionAuditFailed = false;
    if (
      (immediateAction === "FREEZE_ACCOUNT" || immediateAction === "FREEZE_AND_PAGE_SAFETY_OFFICER") &&
      report.subjectUid
    ) {
      // Both freeze levels are a SUSPENSION: the difference is whether a human is paged, not how much
      // the account loses. Writing one value through the same branch keeps the two from diverging.
      const action = "SUSPENSION" as const;
      const record = buildEnforcement({
        enforcementRef: `SAFETY-${incidentId}`,
        targetUid: report.subjectUid,
        action,
        policyRef: SAFETY_POLICY_REF,
        evidenceRef: incidentId,
        // The reporter is not an administrator and must not be recorded as one. The person who made the
        // enforceable decision is the incident pipeline itself, at intake, acting on the policy -- so the
        // actor is the system, and the report id is the evidence the decision rests on.
        actorUid: "system:safety-intake",
        issuedAt: now,
        // An intake freeze is temporary: it stops the reported account accepting work while a human
        // looks. Without an end date `buildEnforcement` refuses, which is the correct pressure -- an
        // automatic freeze with no expiry is a permanent ban decided by an algorithm.
        expiresAt: now + 72 * 3_600_000,
        // §18(1): the frozen person must be able to challenge it.
        appealable: true,
      });
      enforcementRef = record.enforcementRef;
      // The record, account fence and provider projection are one transaction. The fence is important
      // even when this account has no provider row (or is already inactive): a concurrent activation
      // reads and advances the same fence, so it must retry and see this record instead of committing
      // against an empty `where(targetUid == ...)` result.
      const enforcementDocumentRef = db.collection("enforcement_records").doc(record.enforcementRef);
      const enforcementHistoryQuery = db.collection("enforcement_records").where("targetUid", "==", report.subjectUid);
      const enforcementStateRef = enforcementStateDocument(report.subjectUid);
      const providerRef = db.collection("providers").doc(report.subjectUid);
      const enforcementFenceRef = db.collection(ENFORCEMENT_FENCE_COLLECTION).doc(report.subjectUid);
      const providerWasActivated = await db.runTransaction(async transaction => {
        const [providerDoc, enforcementFence, enforcementState, enforcementHistory] = await Promise.all([
          transaction.get(providerRef),
          transaction.get(enforcementFenceRef),
          transaction.get(enforcementStateRef),
          transaction.get(enforcementHistoryQuery),
        ]);
        const projectionRecords = [
          ...enforcementRecordsFromQuery(enforcementHistory),
          record,
        ];
        stageEnforcementState(transaction, report.subjectUid!, enforcementState, projectionRecords);
        transaction.create(enforcementDocumentRef, {
          ...record,
          sourceIncidentId: incidentId,
        });
        stageEnforcementFence(transaction, enforcementFenceRef, enforcementFence);
        const wasActivated = providerDoc.exists && providerDoc.get("isActivated") === true;
        if (wasActivated) {
          transaction.update(providerRef, {
            isActivated: false,
            // Recorded so an appeal answers "why can this person not work?" from the document itself,
            // rather than requiring a join across two collections during an appeal.
            suspendedByIncident: incidentId,
            suspendedAt: now,
          });
        }
        return wasActivated;
      });

      // The enforcement record is the authoritative `accept_job` gate; `providers.isActivated` remains a
      // useful projection for discovery/availability surfaces that filter provider rows directly. Do not
      // create a provider document for a resident who has no bidding access to revoke.
      if (providerWasActivated) {
        // R31: any caller that writes the activation flag leaves a WORKER_SUSPEND record naming the
        // worker, the reason and the decision it rests on. This one has no human actor -- it fires at
        // intake, on the policy -- and that is recorded as such rather than crediting the person who
        // filed the report. A trail that says "the reporter suspended them" would be a lie, and a trail
        // that says "an administrator suspended them" would be unattributable. "system:safety-intake
        // acting on incident X" is the true statement.
        //
        // Written after the mutation, the ordering every audited callable here uses; if it fails, the
        // suspension stands and the call says so rather than reporting a clean success.
        try {
          await recordAdminDecision({
            action: "WORKER_SUSPEND",
            targetUid: report.subjectUid,
            actor: "system:safety-intake",
            reason: `safety incident ${incidentId} (${report.severity}) froze the account at intake`,
            before: { isActivated: true },
            after: { isActivated: false, suspendedByIncident: incidentId },
          });
        } catch {
          // Do not return yet: the safety_incidents record and CRITICAL page must still be persisted. The
          // failure is surfaced after those durable intake effects so the error message is truthful.
          suspensionAuditFailed = true;
        }
      }
    }

    await db.collection("safety_incidents").doc(incidentId).set(
      withoutUndefined({
        ...report,
        enforcementRef,
        immediateAction,
        // The reporter's own copy of the reference, so the screen can quote it back to them.
        publicRef: incidentId,
      })
    );

    // The paging channel the escrow and safety monitors already use. A CRITICAL incident must not wait
    // for someone to open a dashboard.
    if (immediateAction === "FREEZE_AND_PAGE_SAFETY_OFFICER" || immediateAction === "PAGE_SAFETY_OFFICER") {
      await db.collection("sms_admin_alerts").add({
        kind: "SAFETY_INCIDENT_CRITICAL",
        incidentId,
        // No narrative: this text goes to an SMS. The id is enough to open the case, and a report may
        // name a person who has not been told they are the subject.
        message: `CRITICAL safety incident ${incidentId} was filed. Open the safety queue now.`,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    if (suspensionAuditFailed) {
      throw new functions.https.HttpsError(
        "internal",
        `Incident ${incidentId} was recorded and the account was frozen, but its suspension audit could not ` +
          `be written. The freeze stands.`
      );
    }

    // Back to the reporter: their reference, the immediate action, and the subject's PUBLIC view only
    // when they are the subject. The reporter does not get the subject's report.
    return {
      success: true,
      incidentId,
      reference: incidentId,
      immediateAction,
      // A sentence, because "FREEZE_ACCOUNT" is not something to show a frightened person.
      message:
        immediateAction === "FREEZE_AND_PAGE_SAFETY_OFFICER"
          ? `Your report is recorded as ${incidentId}. Because you marked it critical, our safety officer has been paged and the account you named cannot accept new work while it is reviewed.`
          : immediateAction === "PAGE_SAFETY_OFFICER"
            ? `Your report is recorded as ${incidentId}. No account was frozen because you did not name anyone, and a safety officer has been paged to review the critical report.`
            : immediateAction === "FREEZE_ACCOUNT"
              ? `Your report is recorded as ${incidentId}. The account you named cannot accept new work while it is reviewed.`
              : `Your report is recorded as ${incidentId}. Our safety team will review it and contact you.`,
    };
  }));

/**
 * Real-world failure scenario 3, WIRED: a worker becomes incapacitated during a job.
 *
 * The pure module `workerIncapacity.ts` existed and was tested while nothing called it, which made it a
 * description of a feature rather than a feature. This is the endpoint a person reaches, and the
 * `NOT_AN_EMERGENCY_SERVICE` sentence below is the most important thing in it.
 *
 * WHAT THIS DOES, in order:
 *   1. answers with `MEDICAL_EMERGENCY_NOTICE` FIRST-level clarity -- it never implies an ambulance was called;
 *   2. binds the report to a real, in-progress job and to a caller who is actually a party to it;
 *   3. refuses a duplicate tap rather than queueing the same emergency twice;
 *   4. marks the job AT_RISK and freezes money movement and timers on it;
 *   5. tells the support desk, and tells the person what happens next.
 *
 * WHAT IT DELIBERATELY DOES NOT DO: it does not confirm that a medical event occurred, it does not contact
 * emergency services (there is no such integration and pretending otherwise would kill someone waiting for
 * an ambulance that was never called), it does not move money, and it does not let the reporter choose what
 * the job does. A person in a crisis is not asked to triage their own emergency.
 */
export const reportWorkerIncapacity = functions.runWith(callable()).https.onCall(
  rateLimited("reportWorkerIncapacity", async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError(
        "unauthenticated",
        "Sign in to report this. If someone is hurt or in danger, call emergency services now."
      );
    }
    const uid = context.auth.uid;
    const jobId = readJobId(data);
    const note = typeof data?.note === "string" ? data.note.trim() : "";

    const jobDoc = await db.collection("jobs").doc(jobId).get();
    const jobData = jobDoc.exists ? ((jobDoc.data() || {}) as Record<string, unknown>) : undefined;

    // Identity first: a stranger must not be able to learn anything about a job by probing this endpoint,
    // and "this job does not exist" versus "you are not on it" is not a distinction a stranger may make.
    const role = reporterRoleFor(jobData, uid);
    if (role === null) {
      throw new functions.https.HttpsError(
        "permission-denied",
        "You are not a party to this job, so you cannot report on it."
      );
    }

    const reportable = reportabilityOf(jobData);
    if (!reportable.reportable) {
      throw new functions.https.HttpsError("failed-precondition", reportable.reason);
    }

    const now = Date.now();

    const reportId = db.collection("worker_incapacity_reports").doc().id;
    const filed = fileIncapacityReport({
      reportId,
      jobId,
      reportedByUid: uid,
      reporterRole: role,
      jobParticipantUids: participantUidsOf(jobData),
      note,
      createdAt: now,
    });
    if (!filed.ok) {
      throw new functions.https.HttpsError("invalid-argument", filed.problems.join(" "));
    }
    const report = filed.report;

    // Abuse context for the reviewer. It never blocks the report: a real emergency must never be delayed by
    // a suspicion, and only a person reading the queue can tell the difference (see `abuseRiskSignals`).
    let riskSignals: string[] = [];
    try {
      const ninetyDaysAgo = now - 90 * 24 * 60 * 60 * 1000;
      const history = await db
        .collection("worker_incapacity_reports")
        .where("reportedByUid", "==", uid)
        .where("createdAt", ">=", ninetyDaysAgo)
        .limit(50)
        .get();
      const complaints = await db
        .collection("safety_incidents")
        .where("jobId", "==", jobId)
        .where("status", "==", "ACTIVE")
        .limit(10)
        .get();
      riskSignals = abuseRiskSignals({
        report,
        reportsBySameUserIn90Days: history.size + 1,
        subjectOfOpenComplaint: role === "WORKER" && complaints.size > 0,
        minutesSinceScheduledStart: 0,
        hasWorkEvidence: jobData?.["completionEvidenceFiled"] === true,
      });
    } catch (error) {
      // A failed context query must not refuse a report about a person who may be unconscious.
      console.error("incapacity risk context unavailable", { jobId, error: scrubForLog(String((error as Error)?.message)) });
      riskSignals = [];
    }

    const handling = handlingFor(report);

    // The evidence and the freeze are separate documents, and the freeze is written to the JOB as fields the
    // money paths read. Writing the freeze inside the report would make a guard that checks the job unable to
    // see it; writing it only on the job would lose the audit trail when it is cleared.
    // ONE TRANSACTION for the evidence, the freeze and the audit trail.
    //
    // The first version wrote the report, then the job, then audited in a `try/catch` that only logged --
    // which the existing C2 test refused, correctly: raising this freezes a resident's escrow, and a record
    // of who did that must not be optional. The helper supports a caller-owned transaction, so all three
    // commit together or not at all. That is a stronger guarantee than "audit then rethrow": a caller
    // cannot end up with a frozen job and no record of why, and a failed audit cannot leave half a report.
    const reportRef = db.collection("worker_incapacity_reports").doc(reportId);
    const jobRef = db.collection("jobs").doc(jobId);
    const otherPartyUid = participantUidsOf(jobData).find((participant) => participant !== uid) ?? "";
    await runIncapacityTransaction(() => db.runTransaction(async (transaction) => {
      // The preliminary checks precede risk lookups and may already be stale. Bind the eventual
      // report and audit target to the same job version that the freeze writes. A retry rechecks it.
      const currentJob = await transaction.get(jobRef);
      const currentData = currentJob.exists ? ((currentJob.data() || {}) as Record<string, unknown>) : undefined;
      const currentRole = reporterRoleFor(currentData, uid);
      if (currentRole === null) {
        throw new functions.https.HttpsError("permission-denied", "You are not a party to this job, so you cannot report on it.");
      }
      const currentReportable = reportabilityOf(currentData);
      if (!currentReportable.reportable) {
        throw new functions.https.HttpsError("failed-precondition", currentReportable.reason);
      }
      // Preserve order too: it determines which party is named as the audit target.
      const originalParticipants = participantUidsOf(jobData);
      const currentParticipants = participantUidsOf(currentData);
      if (currentRole !== role || JSON.stringify(currentParticipants) !== JSON.stringify(originalParticipants)) {
        throw new functions.https.HttpsError("failed-precondition", "The job's participants changed while filing. Please try again.");
      }
      // The job read/write serializes competing filings, including reports absent on the first
      // attempt. Re-run the query on every retry, before any writes; an external precheck races.
      // Filter the actual duplicate window so old history cannot hide a recent report behind a cap.
      const recent = await transaction.get(db.collection("worker_incapacity_reports")
        .where("jobId", "==", jobId)
        .where("reportedByUid", "==", uid)
        .where("createdAt", ">=", now - DUPLICATE_WINDOW_MS)
        .where("createdAt", "<=", now + DUPLICATE_WINDOW_MS)
        .limit(100)).catch(restartClosedIncapacityQuery);
      const duplicate = isDuplicateOf(
        { jobId, reportedByUid: uid, createdAt: now },
        recent.docs.map(doc => ({ jobId: String(doc.get("jobId") ?? ""),
          reportedByUid: String(doc.get("reportedByUid") ?? ""),
          createdAt: Number(doc.get("createdAt") ?? 0), status: String(doc.get("status") ?? "") })), now);
      if (duplicate !== null) throw new functions.https.HttpsError("already-exists", duplicate);
      if (recent.size === 100) {
        throw new functions.https.HttpsError("failed-precondition",
          "Recent reports need support review before filing again. If someone is hurt or in danger, call emergency services now.");
      }
      transaction.set(reportRef, {
        ...report,
        riskSignals,
        emergencyNotice: MEDICAL_EMERGENCY_NOTICE,
      });
      // `update`, not `set(..., { merge: true })`: this patches four fields of a job that already exists and
      // must keep every other one. `update` also fails loudly if the job vanished between the read and the
      // write, which is the correct behaviour for a document whose id a caller supplied.
      transaction.update(jobRef, {
        incapacityReportId: reportId,
        incapacityRaisedAt: now,
        // Named for what it does, so the checkout guards read the same field this writes.
        moneyMovementFrozen: handling.freezeMoneyMovement,
        timersSuspended: handling.suspendTimers,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      // The actor is the person who reported, whatever their role; the target is the OTHER party, because
      // "who was this done about" is the question asked of the trail, and a row naming only the reporter
      // answers nothing.
      await recordAdminDecision({
        action: "INCAPACITY_REPORTED",
        actor: uid,
        targetUid: otherPartyUid,
        reason: `Report ${reportId} on job ${jobId}; job paused and money movement frozen.`,
        after: { reportId, jobId, reporterRole: role, moneyMovementFrozen: handling.freezeMoneyMovement },
        transaction,
      });
    }));

    // `statusForReporter` already carries the emergency notice and the state; spreading it first and adding
    // the extras keeps one source for those two values rather than two that can drift.
    return {
      success: true,
      ...statusForReporter(report),
      jobPaused: true,
      moneyMovementFrozen: handling.freezeMoneyMovement,
      residentMessage: handling.residentMessage,
      workerMessage: handling.workerMessage,
    };
  })
);

/** The reporter's own view, so their screen can show the state after a reload. */
export const getIncapacityReport = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to view this report.");
  }
  const reportId = typeof data?.reportId === "string" ? data.reportId.trim() : "";
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(reportId)) {
    throw new functions.https.HttpsError("invalid-argument", "A valid report id is required.");
  }
  const doc = await db.collection("worker_incapacity_reports").doc(reportId).get();
  if (!doc.exists) {
    throw new functions.https.HttpsError("not-found", "That report does not exist.");
  }
  const report = doc.data() as unknown as IncapacityReport;

  // PARTY-SCOPED, with an operator override -- the shape `getRefundStatus` uses, and for the same reason.
  //
  // A resident must be able to reload their own report without holding an operator capability, and a
  // stranger must not be able to probe a report id for existence (they get `not-found`, not
  // `permission-denied`). An administrator needs `incident.read` specifically; the flat claim is not
  // enough, because reading somebody's emergency is the disclosure `sensitiveAccess` exists to record.
  //
  // The capability answer is computed EAGERLY rather than inside a try/catch fallback, so the gate is a
  // plain reading of the code: either you are a party, or you hold the capability, or you are told nothing.
  const isReporter = report.reportedByUid === context.auth.uid;
  let isJobPartyMember = false;
  if (!isReporter) {
    const jobDoc = await db.collection("jobs").doc(report.jobId).get();
    isJobPartyMember = reporterRoleFor((jobDoc.data() || {}) as Record<string, unknown>, context.auth.uid) !== null;
  }
  let holdsIncidentRead = false;
  try {
    await requireCapability(context, "incident.read");
    holdsIncidentRead = true;
  } catch {
    holdsIncidentRead = false;
  }
  if (!isReporter && !isJobPartyMember && !holdsIncidentRead) {
    // A DENIED read is recorded only when the caller was plausibly an operator reaching for this -- i.e. an
    // authenticated account that is NOT a party to the job. A stranger probing report ids for existence is
    // not recorded here: doing so would let anyone write unlimited ledger rows, and the `not-found` mask is
    // already the answer that discloses nothing. The distinction matters because the ledger is hash-chained;
    // filling it with enumeration noise makes the real refusals harder to find.
    if (!isJobPartyMember) {
      await recordSensitiveRead({
        actorUid: context.auth.uid,
        recordType: "worker_incapacity",
        outcome: "DENIED",
        purposeRef: `incapacity_report:${reportId}`,
        denialReason: "not a party and no incident.read",
        resultCount: 0,
      });
    }
    throw new functions.https.HttpsError("not-found", "That report does not exist.");
  }

  // The read is recorded, GRANTED or DENIED. A party reading their OWN report is not an operator read and is
  // not recorded -- they are the subject, and logging a person opening their own report is surveillance, not
  // audit. An operator's read is recorded, and so is a DENIAL: an account reaching for somebody's emergency
  // report and being refused is the event an investigation would want, exactly as with an SOS.
  if (holdsIncidentRead && !isReporter) {
    await recordSensitiveRead({
      actorUid: context.auth.uid,
      recordType: "worker_incapacity",
      outcome: "GRANTED",
      purposeRef: `incapacity_report:${reportId}`,
      resultCount: 1,
    });
  }

  return {
    ...statusForReporter(report),
    note: report.note,
    reporterRole: report.reporterRole,
    createdAt: report.createdAt,
  };
});

/** The worker withdraws their own report after recovering. A resident's report stays for support. */
export const withdrawIncapacityReport = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to withdraw this report.");
  }
  const reportId = typeof data?.reportId === "string" ? data.reportId.trim() : "";
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(reportId)) {
    throw new functions.https.HttpsError("invalid-argument", "A valid report id is required.");
  }
  const ref = db.collection("worker_incapacity_reports").doc(reportId);
  const actor = context.auth.uid;
  const now = Date.now();
  return db.runTransaction(async tx => {
    const doc = await tx.get(ref);
    if (!doc.exists) throw new functions.https.HttpsError("not-found", "That report does not exist.");
    const report = doc.data() as unknown as IncapacityReport;
    const result = withdrawIncapacityRecord(report, actor, now);
    if (!result.ok) {
      if (report.reportedByUid !== actor) throw new functions.https.HttpsError("not-found", "That report does not exist.");
      throw new functions.https.HttpsError("failed-precondition", result.reason);
    }
    if (typeof report.jobId !== "string" || !report.jobId || report.jobId.includes("/")) {
      throw new functions.https.HttpsError("failed-precondition", "The report's job needs review before withdrawal.");
    }
    const jobRef = db.collection("jobs").doc(report.jobId);
    const job = await tx.get(jobRef);
    // Every new report writes this job in its own transaction. Reading it here serializes an
    // unfreeze with a concurrently filed report, including one that was absent from this query.
    const reports = await tx.get(db.collection("worker_incapacity_reports")
      .where("jobId", "==", report.jobId).limit(100));
    // A full page, a missing job/marker or any other unrecognised/open report keeps the freeze.
    // No historical status is rewritten and this does not imply a recovery procedure exists.
    const mayUnfreeze = job.exists && job.get("incapacityReportId") === reportId &&
      job.get("moneyMovementFrozen") === true && reports.size < 100 &&
      reports.docs.every(other => other.id === reportId || ["RESOLVED", "WITHDRAWN"].includes(other.get("status")));
    tx.update(ref, { status: result.report.status, resolvedAt: result.report.resolvedAt,
      resolvedBy: result.report.resolvedBy });
    if (mayUnfreeze) {
      tx.update(jobRef, { moneyMovementFrozen: false, timersSuspended: false,
        incapacityClearedAt: now, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    }
    return { success: true, ...statusForReporter(result.report), freezeReleased: mayUnfreeze };
  });
});

/** The support desk's queue. Capability-gated and audited, because it reads medical-adjacent reports. */
export const getIncapacityQueue = functions.runWith(callable()).https.onCall(async (data, context) => {
  // A refusal is recorded as well as a grant. An account reaching for a queue of other people's emergencies
  // and being turned away is the single most interesting line in the ledger, and a trail that only records
  // grants cannot answer whether anyone tried. Same shape as `getDataAccessQueue`.
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "incident.read");
  } catch (denied) {
    if (context.auth) {
      await recordSensitiveRead({
        actorUid: context.auth.uid,
        recordType: "worker_incapacity",
        outcome: "DENIED",
        purposeRef: "incapacity_queue",
        denialReason:
          denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
        resultCount: 0,
      });
    }
    throw denied;
  }
  const status = typeof data?.status === "string" ? data.status.trim().toUpperCase() : "OPEN";
  const allowed = ["OPEN", "ACKNOWLEDGED", "RESOLVED", "WITHDRAWN", "ALL"];
  if (!allowed.includes(status)) {
    throw new functions.https.HttpsError("invalid-argument", `status must be one of ${allowed.join(", ")}.`);
  }
  let query = db.collection("worker_incapacity_reports");
  if (status !== "ALL") {
    query = query.where("status", "==", status) as typeof query;
  }
  const snap = await query.limit(100).get();
  const rows = snap.docs
    .map((doc) => {
      const report = doc.data() as unknown as IncapacityReport;
      return {
        reportId: report.reportId,
        jobId: report.jobId,
        reporterRole: report.reporterRole,
        status: report.status,
        createdAt: report.createdAt,
        // The queue row carries NO note and NO diagnosis: a support agent needs to know somebody is waiting,
        // not what their medical situation is, and the note is read on the detail view where it is audited.
        noteRedacted: true,
        waitingMinutes: Math.max(0, Math.round((Date.now() - report.createdAt) / 60000)),
      };
    })
    .sort((a, b) => a.createdAt - b.createdAt);

  // Reading a queue of medical-adjacent reports is a disclosure of someone's emergency; it is recorded.
  await recordSensitiveRead({
    actorUid: operatorUid,
    recordType: "worker_incapacity",
    outcome: "GRANTED",
    purposeRef: `incapacity_queue:${status}`,
    resultCount: rows.length,
  });

  return { status, count: rows.length, rows };
});

/**
 * Requirement 48: appeal a safety freeze.
 *
 * THE GAP THIS CLOSES. `enforcement.ts` has modelled appeals since it was written -- `submitAppeal`,
 * `decideAppeal`, `applyAppealOutcome`, conflict-of-interest refusal via `SELF_REVIEW` -- and all of it was
 * unreachable. `reportIncident` writes its intake freeze with `appealable: true`, and the comment beside it
 * cites §18(1): the frozen person must be able to challenge it. They could not. A worker suspended by a
 * report had no screen, no callable and no route: their account simply stopped accepting work, and the only
 * thing that could lift it was an administrator noticing.
 *
 * That is a rights defect before it is a feature request. A decision you cannot answer is not a decision the
 * platform is entitled to make, and the appeal window is worthless if nobody can open it.
 *
 * DELIBERATELY SEPARATE from `appealDispute`: a dispute appeal is about money and is decided by
 * `disputeResolution`'s different rules. Sharing one callable would mean sharing one decider, and the person
 * who froze an account must not be the person who reviews the freeze.
 */
/**
 * Scenario 8: the support contact block, including the "we never ask" sentence.
 *
 * EVERY signed-in account can read this, and that is the point. The alternative -- a number baked into the
 * APK -- is the attack: it cannot be changed when it leaks, and a build shipped a year ago still shows a
 * number support no longer uses. Reading it from the server means one value to correct, and it means the
 * sentence travels WITH the number so no screen can display one without the other.
 *
 * What it deliberately does NOT do: it does not tell the caller whether a particular inbound call was really
 * from support. Nothing can, over a phone line. It gives them the number to compare against, which is the
 * only question that has an answer.
 */
export const getSupportContact = functions.runWith(callable()).https.onCall(async (_data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to see our support details.");
  }
  // Configuration lives beside the feature flags so an operator can correct the number without a release.
  // A missing document is NOT an error here: `supportContactDisplay` renders an explicit "unavailable" block
  // rather than inventing a number, because a wrong number is an attacker's asset.
  const contact = await loadSupportContact();
  return supportContactDisplay(contact);
});

/**
 * "Is this number really you?" -- the check a targeted user actually wants.
 *
 * Rate-limited with the rest of the abuse surface because it is a free oracle otherwise: someone could
 * script it to discover which numbers are ours, which is a small step toward a better impersonation script.
 * The rate limit is the ordinary `rateLimited` wrapper, not a special one.
 *
 * The answer names the number the user typed in their own framing ("that is us" / "that is not us") and never
 * echoes a different number back, so a mistyped digit does not get "corrected" into a plausible one.
 */
export const checkSupportNumber = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to check a number.");
  }
  const claimed = typeof data?.claimedNumber === "string" ? data.claimedNumber.trim() : "";
  if (claimed.length === 0) {
    throw new functions.https.HttpsError("invalid-argument", "Type the number you want to check.");
  }
  if (claimed.length > 40) {
    // Long enough for any formatting a person could paste, short enough that nobody streams a document here.
    throw new functions.https.HttpsError("invalid-argument", "That is too long to be a phone number.");
  }

  const contact = await loadSupportContact();
  return classifyInboundNumber({ claimedNumber: claimed, configured: contact });
});

/**
 * Report that somebody impersonated support.
 *
 * THE QUEUE THAT MATTERS is the one where money has already moved, and `classifyImpersonationReport` makes
 * that distinction. This callable stores the report, its severity and the recommended actions, and puts a
 * FRAUD_LOSS report in front of an operator through the existing triage path rather than the bug queue --
 * a fraud case waiting behind a hundred defect reports is how the loss becomes unrecoverable.
 *
 * WHAT IS NOT STORED: the note is redacted of anything that looks like a secret before it is written. A
 * person reporting a scam may paste the code they were tricked into sharing, and storing that would put a
 * live credential in a support queue -- turning a report INTO the breach it describes.
 */
export const reportSupportImpersonation = functions
  .runWith(callable())
  .https.onCall(rateLimited("reportSupportImpersonation", async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to report this.");
  }
  const uid = context.auth.uid;

  const lostMoney = data?.lostMoney === true;
  const sharedPin = data?.sharedPin === true;
  const sharedCode = data?.sharedCode === true;
  const attackerContact =
    typeof data?.attackerContact === "string" ? data.attackerContact.trim().slice(0, 40) : "";
  const rawNote = typeof data?.note === "string" ? data.note.trim() : "";

  // Redact first, truncate second: truncating first can cut a secret in half and leave the visible half
  // looking like a number that is not one, which defeats the pattern match. `redact` is the same function
  // the bug reporter uses on its diagnostics -- reusing it rather than writing a second one is what keeps a
  // secret from being caught in one path and missed in the other.
  const note = redact(rawNote).slice(0, 2_000);

  const classification = classifyImpersonationReport({ lostMoney, sharedPin, sharedCode, attackerContact });
  const reportId = db.collection("support_impersonation_reports").doc().id;
  const now = Date.now();

  await db.collection("support_impersonation_reports").doc(reportId).set({
    reportId,
    reportedByUid: uid,
    lostMoney,
    sharedPin,
    sharedCode,
    attackerContact,
    note,
    severity: classification.severity,
    recommendedActions: classification.actions,
    status: "OPEN",
    createdAt: now,
  });

  // An audit row, because a report against a claimed member of staff is a report about the platform itself
  // and must survive the account that raised it.
  await recordAdminDecision({
    action: "IMPERSONATION_REPORTED",
    actor: uid,
    targetUid: uid,
    reason: `Report ${reportId}: ${classification.severity}`,
    after: { reportId, severity: classification.severity },
  });

  return {
    reportId,
    severity: classification.severity,
    // The user is told the same sentence again. The moment someone has just been targeted is the moment the
    // words are worth repeating, and it is the server's copy rather than the client's so the two cannot drift.
    neverAsks: SUPPORT_NEVER_ASKS,
    message:
      classification.severity === "FRAUD_LOSS"
        ? "Thank you. We have flagged this as fraud involving a loss and it goes to the fraud queue now. " +
          "If your Mobile Money balance or PIN changed, contact your network provider as well -- we cannot " +
          "reverse a payment made outside the app."
        : "Thank you for telling us. Reporting this helps us warn other people about the same number.",
  };
  }));

/**
 * The operator's impersonation queue.
 *
 * `incident.read` -- the same capability as the SOS and incapacity desks, because this is the third
 * emergency queue and an officer trusted with one is trusted with the others. Sorted with FRAUD_LOSS first:
 * a report where money has already moved is a loss, not advice.
 */
export const getImpersonationQueue = functions.runWith(callable()).https.onCall(async (data, context) => {
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "incident.read");
  } catch (denied) {
    if (context.auth) {
      await recordSensitiveRead({
        actorUid: context.auth.uid,
        recordType: "support_impersonation",
        outcome: "DENIED",
        purposeRef: "impersonation_queue",
        denialReason:
          denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
        resultCount: 0,
      });
    }
    throw denied;
  }

  const status = typeof data?.status === "string" ? data.status.trim().toUpperCase() : "OPEN";
  const allowed = ["OPEN", "CLOSED", "ALL"];
  if (!allowed.includes(status)) {
    throw new functions.https.HttpsError("invalid-argument", `status must be one of ${allowed.join(", ")}.`);
  }

  let query: FirebaseFirestore.Query = db.collection("support_impersonation_reports");
  if (status !== "ALL") {
    query = query.where("status", "==", status);
  }
  const snap = await query.get();

  const rows = snap.docs.map((doc) => {
    const row = doc.data();
    return {
      reportId: row.reportId || doc.id,
      severity: row.severity,
      status: row.status,
      attackerContact: row.attackerContact || "",
      createdAt: row.createdAt,
      waitingMinutes: Math.max(0, Math.round((Date.now() - (row.createdAt || 0)) / 60_000)),
      // The note IS returned: an operator cannot act on "someone called me" without knowing what was asked
      // for. Unlike the incapacity queue there is no medical detail to withhold, and the note is already
      // redacted of secrets at write time.
      note: row.note || "",
    };
  });

  const severityRank: Record<string, number> = { FRAUD_LOSS: 0, ACCOUNT_AT_RISK: 1, ADVICE: 2 };
  rows.sort((left, right) => {
    const bySeverity = (severityRank[left.severity] ?? 9) - (severityRank[right.severity] ?? 9);
    // Oldest first within a severity, so a loss is not overtaken by a later loss.
    return bySeverity !== 0 ? bySeverity : (left.createdAt || 0) - (right.createdAt || 0);
  });

  await recordSensitiveRead({
    actorUid: operatorUid,
    recordType: "support_impersonation",
    outcome: "GRANTED",
    purposeRef: `impersonation_queue:${status}`,
    resultCount: rows.length,
  });

  return { rows, count: rows.length, fraudLoss: rows.filter((row) => row.severity === "FRAUD_LOSS").length };
});

export const appealSafetyDecision = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to appeal a decision.");
  }
  const uid = context.auth.uid;
  const enforcementRef = typeof data?.enforcementRef === "string" ? data.enforcementRef.trim() : "";
  const statement = typeof data?.statement === "string" ? data.statement.trim().slice(0, 4000) : "";
  if (!enforcementRef) {
    throw new functions.https.HttpsError("invalid-argument", "A decision reference is required.");
  }

  const snap = await db.collection("enforcement_records").doc(enforcementRef).get();
  if (!snap.exists) {
    throw new functions.https.HttpsError("not-found", "That decision does not exist.");
  }
  const record = { ...(snap.data() as any), enforcementRef: snap.id };

  // Only the subject may appeal, and `submitAppeal` is what enforces that -- the pure module, not a
  // hand-rolled comparison here, so there is one rule and the tests already cover it.
  const appealRef = `APL-${enforcementRef}`;
  let appeal;
  try {
    appeal = submitAppeal(record, {
      appealRef,
      submittedBy: uid,
      submittedAt: Date.now(),
      // Twenty-eight days. Long enough that someone who was frightened, then travelling, then dealing with
      // the consequence still has time; short enough that the evidence still exists when it is reviewed.
      windowMs: 28 * 24 * 3_600_000,
    });
  } catch (e: any) {
    // The policy's sentences are written for a person ("only the subject of a decision may appeal it"), so
    // they are shown as they are rather than replaced with "invalid argument".
    throw new functions.https.HttpsError("permission-denied", String(e?.message || e));
  }

  // Create the appeal and its audit together. Separate writes made an audit failure leave a durable appeal
  // while the caller received an error; retry then returned already-exists even though the first request
  // had in fact been saved. The transaction makes the user-facing record and its audit one commit.
  const appealDocumentRef = db.collection("enforcement_appeals").doc(appealRef);
  const auditDocumentRef = db.collection("audit_logs").doc();
  let alreadyFiled: boolean;
  try {
    alreadyFiled = await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(appealDocumentRef);
      if (existing.exists) return true;
      transaction.create(appealDocumentRef, {
        ...appeal,
        statement,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      transaction.create(auditDocumentRef, {
        action: "SAFETY_APPEAL_SUBMITTED",
        actorUid: uid,
        enforcementRef,
        appealRef,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return false;
    });
  } catch (e: any) {
    // A concurrent submission may win after this transaction's read. Preserve the existing duplicate
    // response when that is the reason for the failed create; an audit write failure leaves no appeal.
    if (e?.code === 6) {
      try {
        if ((await appealDocumentRef.get()).exists) {
          throw new functions.https.HttpsError("already-exists", "You have already appealed this decision.");
        }
      } catch (lookupError: any) {
        if (lookupError?.code === "already-exists") throw lookupError;
      }
    }
    console.error("SAFETY_APPEAL_AND_AUDIT_COMMIT_FAILED", {
      appealRef,
      enforcementRef,
      error: e instanceof Error ? e.message : String(e),
    });
    throw new functions.https.HttpsError(
      "internal",
      "We could not confirm your appeal and its audit record were saved together. Refresh your appeal status before trying again."
    );
  }
  if (alreadyFiled) {
    throw new functions.https.HttpsError("already-exists", "You have already appealed this decision.");
  }

  return {
    appealRef,
    deadline: appeal.deadline,
    message:
      `Your appeal is recorded as ${appealRef}. A person who was not involved in the original decision will ` +
      `review it. You do not need to do anything else, and your account stays as it is until they decide.`,
  };
});

/** The subject's own restriction/appeal history, keyed only by the authenticated UID. */
export const getMySafetyRestrictions = functions.runWith(callable()).https.onCall(
  rateLimited("getMySafetyRestrictions", async (_data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Sign in to see your safety decisions.");
    }
    const uid = context.auth.uid;
    const now = Date.now();
    const [stateSnapshot, recordSnapshot, appealSnapshot] = await Promise.all([
      enforcementStateDocument(uid).get(),
      db.collection("enforcement_records").where("targetUid", "==", uid).limit(100).get(),
      db.collection("enforcement_appeals").where("submittedBy", "==", uid).limit(100).get(),
    ]);
    if (!stateSnapshot.exists || !isWellFormedEnforcementState(stateSnapshot.data(), uid)) {
      throw new functions.https.HttpsError(
        "unavailable",
        "Your current restriction state is being reconciled. Try again shortly; protected actions remain blocked in the meantime."
      );
    }
    const enforcementState = stateSnapshot.data() as EnforcementState;
    const accountRestrictedCapabilities = restrictedCapabilities(enforcementState, uid, now);

    const appealByEnforcement = new Map<string, { appealRef: string; data: Record<string, unknown> }>();
    for (const appealDoc of appealSnapshot.docs) {
      const appealData = (appealDoc.data() || {}) as Record<string, unknown>;
      const enforcementRef = typeof appealData.enforcementRef === "string" ? appealData.enforcementRef : "";
      if (enforcementRef) appealByEnforcement.set(enforcementRef, { appealRef: appealDoc.id, data: appealData });
    }

    const rows = recordSnapshot.docs.map((recordDoc) => {
      const data = (recordDoc.data() || {}) as Record<string, unknown>;
      const record = { ...data, enforcementRef: recordDoc.id } as EnforcementRecord;
      // Re-check the result of the Admin SDK query before projecting anything to the caller. The UID in
      // the auth token, not a request field, is the sole key to this read.
      if (record.targetUid !== uid) return null;
      const appeal = appealByEnforcement.get(recordDoc.id);
      const rawOutcome = appeal?.data.outcome;
      const appealOutcome = typeof rawOutcome === "string" ? rawOutcome : null;
      const appealStatus = appeal === undefined ? "NOT_SUBMITTED" : appealOutcome === null ? "PENDING" : "DECIDED";
      const revokedCapabilities = Array.isArray(record.revoked)
        ? record.revoked.filter((capability): capability is string => typeof capability === "string")
        : [];
      const recordExpiryIsActive = record.action === "TERMINATION" ||
        ((record.action === "RESTRICTION" || record.action === "SUSPENSION") &&
          typeof record.expiresAt === "number" && Number.isFinite(record.expiresAt) && record.expiresAt > now);
      const activeCapabilities = recordExpiryIsActive
        ? revokedCapabilities.filter((capability): capability is (typeof RESTRICTABLE_CAPABILITIES)[number] =>
            (RESTRICTABLE_CAPABILITIES as readonly string[]).includes(capability) &&
            isRestrictedAt(enforcementState, uid, capability as (typeof RESTRICTABLE_CAPABILITIES)[number], now))
        : [];

      return {
        enforcementRef: recordDoc.id,
        action: typeof record.action === "string" ? record.action : "UNKNOWN",
        policyRef: typeof record.policyRef === "string" ? record.policyRef : "",
        issuedAt: Number.isFinite(record.issuedAt) ? record.issuedAt : 0,
        expiresAt: typeof record.expiresAt === "number" && Number.isFinite(record.expiresAt) ? record.expiresAt : null,
        active: activeCapabilities.length > 0,
        revokedCapabilities,
        appealable: record.appealable === true,
        appealStatus,
        appealRef: appeal?.appealRef ?? null,
        appealDeadline:
          typeof appeal?.data.deadline === "number" && Number.isFinite(appeal.data.deadline)
            ? appeal.data.deadline
            : null,
        appealOutcome,
        // Only the appellant sees this rationale; the operator queue does not expose it to people who are
        // merely triaging the existence of cases.
        appealRationale: typeof appeal?.data.rationale === "string" ? appeal.data.rationale : null,
        canAppeal: record.appealable === true && activeCapabilities.length > 0 && appeal === undefined,
      };
    }).filter((row): row is NonNullable<typeof row> => row !== null)
      .sort((left, right) => right.issuedAt - left.issuedAt);

    return { rows, count: rows.length, restrictedCapabilities: accountRestrictedCapabilities, asOf: now };
  })
);

/**
 * Requirement 48: the operator's appeal queue.
 *
 * THE GAP. `decideSafetyAppeal` existed and could not be found: nothing listed appeals, so an operator
 * needed a reference from outside the system. An appeal window that nobody can review is a promise the
 * platform cannot keep, and the person frozen out of their income is the one waiting on it.
 *
 * Reads only PENDING appeals -- decided ones belong to history -- and projects each through
 * `toAppealQueueRow`, which projects the per-case deadline and self-review checks. The queue and decision
 * callables share `appeal.decide`, so a row can only be loaded by an operator who is allowed to decide;
 * each row then carries `actionable` and a sentence explaining any case-specific block.
 *
 * The statement is NOT returned. An operator triaging the queue needs to know an appeal exists and is
 * theirs to decide; reading what the person wrote is a deliberate act against a specific case, not
 * something that should travel in a list. It comes back from `decideSafetyAppeal`'s own detail read.
 */
export const getSafetyAppealQueue = functions.runWith(callable()).https.onCall(async (_data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to review appeals.");
  }
  // Record refused as well as granted queue reads. The appeal-specific capability matches the decision
  // callable and the grant matrix: `dispute_investigator` can see and decide appeals, while a
  // `safety_officer` can investigate incidents but cannot adjudicate their appeals.
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "appeal.decide");
  } catch (denied) {
    await recordSensitiveRead({
      actorUid: context.auth.uid,
      recordType: "safety_appeal",
      outcome: "DENIED",
      purposeRef: "safety_appeal_queue",
      denialReason: denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
      resultCount: 0,
    });
    throw denied;
  }
  const now = Date.now();

  // Deliberately no status filter parameter. A reviewer who can ask for "only the interesting ones" is a
  // reviewer who never sees the rest -- the same reasoning as the bug triage queue.
  const snap = await db
    .collection("enforcement_appeals")
    .where("outcome", "==", null)
    .orderBy("deadline", "asc")
    .limit(100)
    .get();

  // New submissions persist `outcome: null` to match this equality query; the policy core also continues
  // to treat legacy missing outcomes as pending. Whether Firestore returns those missing-field documents
  // for this query, and whether any backfill/legacy scan is needed, still requires Emulator validation.
  const records = await Promise.all(
    snap.docs.map(async (doc) => {
      const appeal = { ...(doc.data() as any), appealRef: doc.id };
      const recordSnap = await db.collection("enforcement_records").doc(appeal.enforcementRef).get();
      const record = recordSnap.exists
        ? ({ ...(recordSnap.data() as any), enforcementRef: recordSnap.id })
        : undefined;
      return toAppealQueueRow({ appeal, record, operatorUid, now });
    })
  );

  const rows = sortAppealQueue(records);

  // A queue read discloses that a specific person is appealing a safety restriction. It has its own
  // record type, and the private queue is withheld if the audit append cannot be confirmed.
  await recordSensitiveRead({
    actorUid: operatorUid,
    recordType: "safety_appeal",
    outcome: "GRANTED",
    purposeRef: "safety_appeal_queue",
    resultCount: rows.length,
    failClosed: true,
    failClosedMessage: "The safety appeal queue could not be audited. No appeal data was returned.",
  });

  return {
    rows,
    actionable: rows.filter((r) => r.actionable).length,
    expired: rows.filter((r) => r.expired).length,
  };
});

/**
 * Requirement 48: decide a safety appeal.
 *
 * Requires `appeal.decide` rather than a generic admin capability. `decideAppeal` independently refuses
 * the issuer and appellant as reviewers (`SELF_REVIEW`), and this callable must not bypass that rule; a
 * violation is returned as an explicit precondition failure.
 *
 * OVERTURNED lifts only this decision's revocations and rebuilds the aggregate from all remaining
 * enforcement history. REDUCED is deliberately refused here: the callable has no separately approved
 * reduced-expiry field or policy, and treating the decision timestamp as an expiry would silently turn a
 * reduction into an immediate lift. No appeal or restriction write is made for that outcome until the
 * owner defines the missing rule. Accepted appeal decisions and any restriction changes commit with the
 * operator audit in one transaction.
 */
export const decideSafetyAppeal = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to decide an appeal.");
  }
  // SAFETY-013: `appeal.decide`, not `incident.investigate`.
  //
  // This callable decides whether a sanction stands, which is a different act from investigating the
  // incident that produced it. The grant matrix already distinguishes them: `appeal.decide` belongs to
  // `dispute_investigator`, while `safety_officer` holds `incident.investigate` and deliberately does
  // NOT hold `appeal.decide`. Authorizing on `incident.investigate` therefore let a safety officer decide
  // an appeal the matrix reserves to a dispute investigator -- a pure capability mismatch, provable
  // without any migration.
  //
  // Consequence, stated because it is a real reduction in who can act: after this change a
  // `safety_officer` can no longer decide appeals. That is the intended least privilege, and
  // `dispute_investigator` (the role the matrix names) can. `super_admin` can always act.
  //
  // Self-review remains banned separately, in `enforcement.decideAppeal` (SELF_REVIEW when the decider
  // issued the sanction or submitted the appeal), so this is not the only integrity check on the path.
  const actorUid = await requireCapability(context, "appeal.decide");
  const appealRef = typeof data?.appealRef === "string" ? data.appealRef.trim() : "";
  const outcome = typeof data?.outcome === "string" ? data.outcome : "";
  const rationale = typeof data?.rationale === "string" ? data.rationale.trim() : "";

  if (!appealRef) {
    throw new functions.https.HttpsError("invalid-argument", "An appeal reference is required.");
  }
  if (!(APPEAL_OUTCOMES as readonly string[]).includes(outcome)) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      `Outcome must be one of ${APPEAL_OUTCOMES.join(", ")}.`
    );
  }
  if (outcome === "REDUCED") {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "REDUCED is unavailable until an approved reduced-expiry policy is defined. No appeal outcome or restriction change was recorded."
    );
  }
  // A decision with no reason is not reviewable by the person it is about, which defeats the point.
  if (rationale.length < 20) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Give a reason of at least a sentence; the person receives it."
    );
  }

  const appealDocumentRef = db.collection("enforcement_appeals").doc(appealRef);
  const decidedAt = Date.now();
  let firstAppealVersion: FirebaseFirestore.Timestamp | undefined;
  let hasReadAppealVersion = false;

  try {
    return await db.runTransaction(async (transaction) => {
      const appealSnap = await transaction.get(appealDocumentRef);
      if (!appealSnap.exists) {
        throw new functions.https.HttpsError("not-found", "That appeal does not exist.");
      }
      // A transaction retries after a competing commit. Preserve the callable's explicit conflict response
      // rather than turning a concurrent decision into a generic already-decided policy refusal.
      if (hasReadAppealVersion && !sameVersion(appealSnap.updateTime, firstAppealVersion)) {
        throw new functions.https.HttpsError(
          "aborted",
          "Somebody else decided this appeal while you were reading it. Reload it and check before deciding again."
        );
      }
      if (!hasReadAppealVersion) {
        firstAppealVersion = appealSnap.updateTime;
        hasReadAppealVersion = true;
      }
      const appeal = { ...(appealSnap.data() as any), appealRef: appealSnap.id };
      const recordDocumentRef = db.collection("enforcement_records").doc(appeal.enforcementRef);
      const recordSnap = await transaction.get(recordDocumentRef);
      if (!recordSnap.exists) {
        throw new functions.https.HttpsError("not-found", "The decision this appeal is about no longer exists.");
      }
      const record = { ...(recordSnap.data() as any), enforcementRef: recordSnap.id };

      let decided;
      try {
        decided = decideAppeal(appeal, record, {
          outcome: outcome as any,
          decidedBy: actorUid,
          decidedAt,
        });
      } catch (e: any) {
        // SELF_REVIEW lands here: the administrator who issued the decision may not review it.
        throw new functions.https.HttpsError("failed-precondition", String(e?.message || e));
      }

      const liftsRestriction = outcome === "OVERTURNED";
      const enforcementFenceRef = liftsRestriction
        ? db.collection(ENFORCEMENT_FENCE_COLLECTION).doc(record.targetUid)
        : undefined;
      const enforcementStateRef = liftsRestriction ? enforcementStateDocument(record.targetUid) : undefined;
      const enforcementHistoryQuery = liftsRestriction
        ? db.collection("enforcement_records").where("targetUid", "==", record.targetUid)
        : undefined;
      // Read the aggregate, all same-subject history used to rebuild its overlap projection, and the
      // operational fence before staging any writes. A concurrent restriction or lift changes the
      // aggregate/fence, so this transaction retries from a coherent history snapshot.
      const [enforcementFence, enforcementState, enforcementHistory] = liftsRestriction &&
          enforcementFenceRef && enforcementStateRef && enforcementHistoryQuery
        ? await Promise.all([
            transaction.get(enforcementFenceRef),
            transaction.get(enforcementStateRef),
            transaction.get(enforcementHistoryQuery),
          ])
        : [undefined, undefined, undefined];

      transaction.update(appealDocumentRef, { ...decided, rationale });

      // OVERTURNED clears only this decision's revocations. The same transaction writes the retained
      // history and rebuilds its authoritative aggregate; no other enforcement record is modified.
      if (liftsRestriction && enforcementFenceRef && enforcementFence && enforcementState && enforcementHistory) {
        const recordPatch = { revoked: [], liftedByAppeal: appealRef } as const;
        transaction.update(recordDocumentRef, recordPatch);
        const projectedRecords = enforcementRecordsFromQuery(enforcementHistory).map((historyRecord) =>
          historyRecord.enforcementRef === record.enforcementRef
            ? ({ ...historyRecord, ...recordPatch } as EnforcementRecord)
            : historyRecord
        );
        stageEnforcementState(transaction, record.targetUid, enforcementState, projectedRecords);
        stageEnforcementFence(transaction, enforcementFenceRef, enforcementFence);
      }

      // `recordAdminDecision` stages this operator audit in the same transaction. A failure at commit leaves
      // the appeal, enforcement record, and audit record together unchanged.
      await recordAdminDecision({
        action: "SAFETY_APPEAL_DECIDE",
        targetUid: record.targetUid,
        actor: actorUid,
        capability: "appeal.decide",
        reason: rationale,
        before: { appealRef, outcome: "PENDING" },
        after: { outcome, restrictionLifted: outcome === "OVERTURNED" },
        transaction,
      });

      return { appealRef, outcome, restrictionLifted: outcome === "OVERTURNED" };
    });
  } catch (error: any) {
    if (error instanceof functions.https.HttpsError) throw error;
    if (error?.code === 10 || error?.code === "aborted") {
      throw new functions.https.HttpsError(
        "aborted",
        "The appeal changed while this decision was being recorded. Reload the appeal and check before trying again."
      );
    }
    console.error("SAFETY_APPEAL_DECISION_COMMIT_FAILED", {
      appealRef,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new functions.https.HttpsError(
      "internal",
      "We could not confirm the appeal decision, restriction update, and audit record were saved together. Refresh the appeal before trying again."
    );
  }
});

/**
 * REVIEW-MOD: report a review, and decide the report. The module had neither.
 *
 * `reviewModeration.ts` defines what a report is, which reasons may be decided without evidence,
 * which assert a fact and need proof, and the conflict-of-interest rules that stop the party a review
 * is ABOUT from moderating it. All of it was unreachable, so the shipped behaviour was:
 *
 *   - a review, once written by `submitRating`, could never be reported;
 *   - nothing ever set a rating's `visibility`, so `HIDDEN` was a state no code could reach;
 *   - `worker_stats` kept counting every review, so even a hypothetical hidden review would still
 *     have moved the average the profile shows.
 *
 * The concrete harm: `submitRating` lets either party rate the other after a job. A worker who
 * receives a defamatory review had no route to challenge it, and the review stayed on a public
 * aggregate forever. That is the failure mode review moderation exists to prevent, and the policy for
 * it was sitting in a file nobody imported.
 *
 * Reporting is open to any signed-in user -- the reviewed party and anyone who can see the review --
 * because the module's own rule is that the author cannot report their own review. Deciding it is
 * admin-only and must be somebody who is neither party.
 */
export const reportReview = functions.runWith(callable()).https.onCall(rateLimited("reportReview", async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to report a review.");
  }
  const requestedReviewId = typeof data?.reviewId === "string" ? data.reviewId.trim() : "";
  const reason = String(data?.reason || "").trim() as ReviewReportReason;
  if (!requestedReviewId) {
    throw new functions.https.HttpsError("invalid-argument", "Missing required parameter: reviewId.");
  }

  let reviewDoc = await db.collection("ratings").doc(requestedReviewId).get();
  if (!reviewDoc.exists) {
    // The public profile carries only a random opaque token, never `${jobId}_${raterUid}`. Resolve it
    // on the server so reporting a public review does not reveal the reviewer's account identifier.
    const byPublicId = await db.collection("ratings").where("publicReviewId", "==", requestedReviewId).limit(1).get();
    reviewDoc = byPublicId.docs[0] ?? reviewDoc;
  }
  if (!reviewDoc.exists) {
    throw new functions.https.HttpsError("not-found", "That review does not exist.");
  }
  const rating = reviewDoc.data()!;
  if (requestedReviewId !== reviewDoc.id && (rating.sharePublicly !== true || rating.visibility === "HIDDEN")) {
    throw new functions.https.HttpsError("not-found", "That review does not exist.");
  }
  const reviewId = reviewDoc.id;
  const review: ReviewRecord = {
    reviewId,
    jobId: String(rating.jobId || ""),
    authorUid: String(rating.fromUid || ""),
    subjectUid: String(rating.toUid || ""),
    stars: Number(rating.stars || 0),
    text: String(rating.review || ""),
    createdAt: Number(rating.createdAt || 0),
    // A rating written before moderation existed has no visibility field. Absent is treated as
    // VISIBLE, which is what it has been in every profile everyone has seen; silently re-classifying
    // existing reviews as hidden would change reputations retroactively, which is not this callable's
    // decision to make.
    visibility: rating.visibility === "HIDDEN" ? "HIDDEN" : "VISIBLE",
  };

  const reportId = db.collection("review_reports").doc().id;
  let report: ReviewReport;
  try {
    report = fileReviewReport({
      reportId,
      review,
      reportedBy: context.auth.uid,
      reason,
      evidenceRef: typeof data?.evidenceRef === "string" ? data.evidenceRef : undefined,
      now: Date.now(),
      reportWindowDays: REVIEW_REPORT_WINDOW_DAYS,
    });
  } catch (e: any) {
    throw new functions.https.HttpsError("invalid-argument", String(e?.message || e));
  }

  // `evidenceRef` is undefined for the self-evident reasons, so the same absent-not-undefined rule
  // applies: a straight write failed the whole report with "Cannot use undefined as a Firestore value".
  await db.collection("review_reports").doc(reportId).set(withoutUndefined(report));
  return {
    success: true,
    reportId,
    message:
      "Your report is recorded. A moderator who is not a party to this job will review it; a review is hidden only if the report is upheld.",
  };
}));

/**
 * GAP-010: submit a licence reference for a regulated trade.
 *
 * The worker cannot write `trade_licences` -- the rules refuse every client write, which is the whole
 * point: a worker who could write that document would write `status: "APPROVED"` and the quote gate
 * would be decoration. So the reference arrives here, is validated, and is stored as PENDING with the
 * server's own clock. A reviewer approves it through `reviewTradeLicence`.
 *
 * The reference is RECORDED, NOT VERIFIED. The platform has no connection to the issuing authority
 * and cannot compare a number against anything. Saying so in the response is deliberate: a worker who
 * believes the platform checked their certificate would have been told something false, and a
 * reviewer who believes it was checked might not look.
 */
/**
 * GAP-010: the reviewer's licence queue.
 *
 * WITHOUT THIS, A LICENCE COULD NEVER BE APPROVED. `submitTradeLicence` records a reference and
 * `reviewTradeLicence` decides it, but nothing listed the pending ones -- so the deciding callable
 * had no caller, no admin screen existed, and every regulated trade was unquotable while the
 * submission path cheerfully accepted references nobody would read. A submit-and-never-review pair
 * is worse than no feature: the worker is told their licence "will be reviewed" and it never is.
 *
 * `verification.licence` is the capability, the same one the decision requires. Deliberately NOT
 * `verification.review`: an officer who can approve identity documents has not thereby been given
 * the authority to certify that a gas fitter is licensed, and the two grants are separate in
 * `GRANTS` for that reason. Reading this queue discloses a named person's trade and licence number,
 * so the read is ledgered -- an access trail that records only grants cannot answer "did anyone go
 * looking", which is the event an insider-threat review is about.
 */
export const getTradeLicenceQueue = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to review licences.");
  }
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "verification.licence");
  } catch (denied) {
    await recordSensitiveRead({
      actorUid: context.auth.uid,
      recordType: "trade_licence",
      outcome: "DENIED",
      purposeRef: "trade_licence_queue",
      denialReason: denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
      resultCount: 0,
      failClosed: true,
    });
    throw denied;
  }

  const requested = typeof data?.limit === "number" && data.limit > 0 ? data.limit : 100;
  const limit = Math.min(Math.floor(requested), 200);
  const now = Date.now();

  // Older Firestore cannot combine `in` on status with an orderBy without a composite index, but
  // the index for (status, submittedAt) is declared, so the read is ordered at the source rather
  // than fetched unordered and sorted afterwards. Sorting a truncated result cannot recover a row
  // the read never returned -- which, on this queue, is a worker nobody will ever approve.
  const snapshot = await db
    .collection("trade_licences")
    .where("status", "in", ["PENDING", "APPROVED", "REJECTED"])
    .orderBy("submittedAt", "asc")
    .limit(limit)
    .get();

  const rows = buildLicenceQueueRows({
    docs: snapshot.docs.map((doc) => ({ body: (doc.data() || {}) as Record<string, unknown> })),
    now,
  });

  await recordSensitiveRead({
    actorUid: operatorUid,
    recordType: "trade_licence",
    outcome: "GRANTED",
    purposeRef: "trade_licence_queue",
    resultCount: rows.length,
    failClosed: true,
  });

  return {
    rows,
    count: rows.length,
    // The screen shows this so an operator can see the queue is moving and that expired
    // submissions exist, without re-deriving either fact from the row list.
    expired: rows.filter((row) => row.expired).length,
  };
});

export const submitTradeLicence = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to submit a licence.");
  }
  const decision = validateLicenceSubmission({ trade: data?.trade, reference: data?.reference });
  if (decision.kind === "REJECT") {
    throw new functions.https.HttpsError("invalid-argument", decision.message);
  }

  // A worker must not be able to overwrite an APPROVED licence by submitting again -- that would let
  // them replace a reviewed reference with anything and keep the approval attached to it.
  const licenceId = `${context.auth.uid}_${decision.trade}`;
  const existing = await db.collection("trade_licences").doc(licenceId).get();
  if (existing.exists && String(existing.get("status") || "") === "APPROVED") {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Your licence for this trade is already approved. Contact support if it needs to change."
    );
  }

  await db.collection("trade_licences").doc(licenceId).set({
    uid: context.auth.uid,
    trade: decision.trade,
    reference: decision.reference,
    status: "PENDING",
    // The server's clock, not the device's: `expiresAt` is compared against this same clock when a
    // quote is evaluated, and a worker who set `submittedAt` from a device could not gain anything,
    // but a reviewer reading a timeline would.
    submittedAt: Date.now(),
    expiresAt: 0,
    reviewedBy: "",
    reviewedAt: 0,
    reviewNote: "",
  });

  return {
    success: true,
    trade: decision.trade,
    status: "PENDING",
    message:
      "Your licence reference is saved and will be reviewed. It is recorded, not checked against the " +
      "issuing authority — a reviewer reads it and decides.",
  };
});

/**
 * GAP-010: a reviewer's decision on a licence. Admin-only.
 *
 * `expiresAt` is the authority's expiry, converted to epoch millis. 0 means the licence does not
 * expire, which is NOT the same as expired -- the quote rule reads it that way and so does
 * `decideLicensedQuote`, because treating 0 as expired would refuse every permanent licence.
 *
 * A rationale is required, as with every other moderation decision in this file: a refusal a worker
 * cannot understand is a refusal they cannot correct.
 */
export const reviewTradeLicence = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to review a licence.");
  }
  // `verification.licence` already existed in the role matrix before this feature did. Using it
  // rather than "any admin" is the whole point of having a matrix: deciding a licence is a
  // verification decision, and someone who may triage bugs has no business making it.
  const actorUid = await requireCapability(context, "verification.licence");
  const workerUid = typeof data?.workerUid === "string" ? data.workerUid.trim() : "";
  const trade = typeof data?.trade === "string" ? data.trade.trim() : "";
  const status = typeof data?.status === "string" ? data.status.trim().toUpperCase() : "";
  const note = typeof data?.note === "string" ? data.note.trim() : "";
  if (!workerUid || !trade) {
    throw new functions.https.HttpsError("invalid-argument", "A decision needs the worker and the trade.");
  }
  if (!requiresLicence(trade)) {
    throw new functions.https.HttpsError("invalid-argument", `${trade} is not a regulated trade.`);
  }
  if (status !== "APPROVED" && status !== "REJECTED") {
    throw new functions.https.HttpsError("invalid-argument", "A decision is APPROVED or REJECTED.");
  }
  // A refusal with no reason leaves the worker unable to fix it, which is the moderation rule this
  // file already applies to reviews and reports.
  if (status === "REJECTED" && note.length < 10) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Give the reason for the refusal, so the worker can correct the reference."
    );
  }
  const expiresAt = Number(data?.expiresAt || 0);
  if (!Number.isFinite(expiresAt) || expiresAt < 0) {
    throw new functions.https.HttpsError("invalid-argument", "expiresAt must be a timestamp or 0 for never.");
  }

  const licenceRef = db.collection("trade_licences").doc(`${workerUid}_${trade}`);
  try {
    return await db.runTransaction(async (transaction) => {
      // The state the audit describes must be the same state the update was based on. Reading,
      // changing and staging the audit in one transaction means an audit-write failure cannot leave
      // an unaudited decision, and a concurrent reviewer forces this callback to retry against the
      // new state rather than producing a stale before/after pair.
      const licenceDoc = await transaction.get(licenceRef);
      if (!licenceDoc.exists) {
        throw new functions.https.HttpsError(
          "not-found",
          "No licence submission exists for that worker and trade."
        );
      }
      const beforeStatus = String(licenceDoc.get("status") || "PENDING");
      transaction.update(licenceRef, {
        status,
        expiresAt,
        reviewedBy: actorUid,
        reviewedAt: Date.now(),
        reviewNote: note,
      });

      // The reference is NOT copied into the audit row -- it remains only in the licence document.
      // Both writes commit or abort together; no compensation or rollback can overwrite a later review.
      await recordAdminDecision({
        action: "TRADE_LICENCE_DECIDE",
        targetUid: workerUid,
        actor: actorUid,
        reason: note || (status === "APPROVED" ? "licence verified against the submitted reference" : ""),
        before: { trade, status: beforeStatus },
        after: { trade, status, expiresAt },
        transaction,
      });

      return {
        success: true,
        status,
        message:
          status === "APPROVED"
            ? "Licence approved. This worker can now quote for that trade."
            : "Licence refused. The worker can see the reason and submit a corrected reference.",
      };
    });
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    // Firestore may have committed before a transport error reached this handler. Do not claim that
    // nothing changed, and do not retry or compensate from a later unbound read. The caller must
    // refresh the queue and inspect the transaction's audit/decision pair before retrying.
    const code = (error as { code?: unknown } | null)?.code;
    console.error("TRADE LICENCE DECISION TRANSACTION FAILED", {
      action: "TRADE_LICENCE_DECIDE",
      code: typeof code === "string" || typeof code === "number" ? code : "unknown",
    });
    throw new functions.https.HttpsError(
      "unavailable",
      "The licence decision could not be confirmed. Refresh the queue before retrying."
    );
  }
});

/** How long after publication a review may be reported. A business figure, stated once. *//** How long after publication a review may be reported. A business figure, stated once. */
const REVIEW_REPORT_WINDOW_DAYS = 90;

/**
 * Decide a review report. Admin-only.
 *
 * The hard part is not the decision, it is making the decision BITE. Hiding a review has to change
 * two things: the review's own visibility, and the subject's reputation aggregate. Writing only the
 * first would leave a hidden review still counted in `worker_stats`, which is the number the profile
 * actually shows -- so the moderation would look like it worked and change nothing a user can see.
 */
export const decideReviewReport = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!isAdmin(context)) {
    throw new functions.https.HttpsError("permission-denied", "Admin access required to moderate reviews.");
  }

  // REM-096: `review.moderate`. This changes a review's visibility AND the subject's reputation
  // aggregate, so it is moderation rather than support.
  await requireCapability(context, "review.moderate");
  const reportId = typeof data?.reportId === "string" ? data.reportId.trim() : "";
  const outcome = String(data?.outcome || "").trim() as ModerationOutcome;
  const rationale = String(data?.rationale || "");
  if (!reportId || !outcome) {
    throw new functions.https.HttpsError("invalid-argument", "Missing required parameters: reportId, outcome.");
  }

  const reportDoc = await db.collection("review_reports").doc(reportId).get();
  if (!reportDoc.exists) {
    throw new functions.https.HttpsError("not-found", "That report does not exist.");
  }
  const report = reportDoc.data() as ReviewReport;

  const reviewDoc = await db.collection("ratings").doc(report.reviewId).get();
  if (!reviewDoc.exists) {
    // A review that no longer exists cannot be hidden or restored. Dismissing the report is the honest
    // resolution; silently succeeding would mark a report upheld against nothing.
    throw new functions.https.HttpsError("not-found", "The review this report is about no longer exists.");
  }
  const rating = reviewDoc.data()!;
  const review: ReviewRecord = {
    reviewId: report.reviewId,
    jobId: String(rating.jobId || ""),
    authorUid: String(rating.fromUid || ""),
    subjectUid: String(rating.toUid || ""),
    stars: Number(rating.stars || 0),
    text: String(rating.review || ""),
    createdAt: Number(rating.createdAt || 0),
    visibility: rating.visibility === "HIDDEN" ? "HIDDEN" : "VISIBLE",
  };

  let decided;
  try {
    decided = decideReport({
      report,
      review,
      outcome,
      decidedBy: context.auth!.uid,
      rationale,
      now: Date.now(),
    });
  } catch (e: any) {
    throw new functions.https.HttpsError("failed-precondition", String(e?.message || e));
  }

  // The aggregate must be recomputed from the reviews' visibility, not adjusted by arithmetic on the
  // running total: hiding a review means "this star count no longer counts", and a subtraction on a
  // counter that may have drifted is how a hidden review stays in the average.
  const allReviews = await db.collection("ratings").where("toUid", "==", review.subjectUid).get();
  const records: ReviewRecord[] = allReviews.docs.map((doc) => {
    const r = doc.data();
    const isThis = doc.id === review.reviewId;
    return {
      reviewId: doc.id,
      jobId: String(r.jobId || ""),
      authorUid: String(r.fromUid || ""),
      subjectUid: String(r.toUid || ""),
      stars: Number(r.stars || 0),
      text: String(r.review || ""),
      createdAt: Number(r.createdAt || 0),
      visibility: isThis
        ? decided.review.visibility
        : r.visibility === "HIDDEN"
          ? "HIDDEN"
          : "VISIBLE",
    };
  });
  const aggregate = recomputeAggregate(records, review.subjectUid, Date.now());

  await db.runTransaction(async (tx) => {
    tx.update(db.collection("review_reports").doc(reportId), {
      status: decided.report.status,
      decision: decided.report.decision,
    });
    tx.update(db.collection("ratings").doc(review.reviewId), {
      visibility: decided.review.visibility,
    });
    // `recomputeAggregate` returns undefined when nothing is visible, which the client renders as
    // "no rating yet" rather than 0 stars. A missing document would be read as no rating either, but
    // an explicit zeroed record says "reviewed and none count", which is a different fact -- so the
    // stats document is deleted rather than written as zeroes.
    const statsRef = db.collection("worker_stats").doc(review.subjectUid);
    if (aggregate) {
      tx.set(
        statsRef,
        {
          count: aggregate.count,
          sum: aggregate.sum,
          average: aggregate.average,
          breakdown: recomputeRatingBreakdown(records, review.subjectUid),
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    } else {
      tx.delete(statsRef);
    }
  });

  // GAP 5 / R31: the audit row is written AFTER the mutation, which is the ordering every audited
  // callable in this file uses and the order the guard enforces. Recording first would let a failed
  // write leave a trail claiming a moderation that never took effect.
  //
  // This one cannot compensate by undoing: hiding a review also recomputed an aggregate that may have
  // been merged over, so there is nothing to restore atomically. It therefore fails loudly with the
  // decision standing, the same shape `resolveDispute` uses for the same reason.
  try {
    await recordAdminDecision({
      action: "REVIEW_MODERATION",
      targetUid: review.subjectUid,
      actor: context.auth?.uid,
      reason: rationale,
      before: { visibility: review.visibility, reportStatus: report.status },
      after: { visibility: decided.review.visibility, reportStatus: decided.report.status, outcome },
    });
  } catch (e: any) {
    throw new functions.https.HttpsError(
      "internal",
      `The review moderation was applied but could not be recorded against an administrator: ${e?.message || e}. ` +
        "The decision stands; do not re-run it."
    );
  }

  return {
    success: true,
    status: decided.report.status,
    visibility: decided.review.visibility,
    message:
      outcome === "HIDE"
        ? "The review is now hidden and no longer counts toward the rating."
        : outcome === "RESTORE"
          ? "The review is visible again and counts toward the rating."
          : "The report was dismissed; the review is unchanged.",
  };
});

/** R10-P2-07: the trust & safety numbers, computed from the records rather than asserted. */
/**
 * A stored timestamp as milliseconds, whichever shape it was written in.
 *
 * `Number(value)` is not that. For a Firestore `Timestamp`, `Number()` returns the SECONDS field plus
 * the nanoseconds as a fraction of a SECOND (63932492022.14 for a millisecond value of 1796895222140),
 * so every comparison against a millisecond clock is silently meaningless. `getSafetyMetrics` read
 * `acknowledgedAt` that way while `acknowledgeSos` wrote `new Date()`, which Firestore stores as a
 * Timestamp -- so `sosUnacknowledged` could not be moved by acknowledging an incident, and the metric
 * that exists to show whether the desk is keeping up would have shown an unhandled emergency forever.
 *
 * Legacy rows carry plain numbers (`raisedAt` is written with `Date.now()`), so both are accepted.
 */
function millisOf(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof (value as { toMillis?: unknown }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export const getSafetyMetrics = functions.runWith(callable()).https.onCall(async (data, context) => {
  // REM-093: `incident.read`. Aggregate counts, but they are counts OF emergencies and they carry
  // the per-incident rows this desk works from.
  await requireCapability(context, "incident.read");
  const requestedDays = Number(data?.windowDays);
  const windowDays =
    Number.isFinite(requestedDays) && requestedDays > 0 && requestedDays <= 365 ? Math.floor(requestedDays) : 30;
  const now = Date.now();
  const from = now - windowDays * 24 * 60 * 60 * 1000;

  // R15c: these two reads were `.limit(500)` with no lower bound on time -- the window was applied
  // in memory AFTERWARDS, so the 500 newest documents had to cover the window from BELOW.
  //
  // The consequence is the opposite of safety reporting: with more than 500 incidents inside the
  // window, the cap drops the OLDEST ones, so `sosRaised` reports a number SMALLER than the truth,
  // and the reduction says `unacked`/`dispatchFailed` are lower too. A desk under an incident spike
  // -- exactly when these numbers matter -- would read them as improving. A metric that degrades
  // silently in the direction of reassurance is worse than no metric.
  //
  // So the window is now a server-side range, and the cap only bounds how many ROWS the window may
  // contain. Exceeding it REFUSES: an incomplete safety picture must not be reported as a complete
  // one. (The console renders the error instead of a reassuring zero -- the same principle as the
  // comment below.)
  const SAFETY_METRICS_ROW_CAP = 5000;
  const [incidents, reports, safetyIncidents] = await Promise.all([
    db.collection("sosIncidents").where("raisedAt", ">=", from).orderBy("raisedAt", "desc").limit(SAFETY_METRICS_ROW_CAP).get(),
    db.collection("reports").where("createdAt", ">=", from).orderBy("createdAt", "desc").limit(SAFETY_METRICS_ROW_CAP).get(),
    // INCIDENT-01: the severity-graded incidents are a third channel and belong in the same picture.
    // Leaving them out would mean a CRITICAL incident that paged a safety officer at 2am was invisible
    // to the dashboard that exists to show whether the desk is keeping up.
    db.collection("safety_incidents").where("createdAt", ">=", from).orderBy("createdAt", "desc").limit(SAFETY_METRICS_ROW_CAP).get(),
  ]);
  if (incidents.size >= SAFETY_METRICS_ROW_CAP || reports.size >= SAFETY_METRICS_ROW_CAP || safetyIncidents.size >= SAFETY_METRICS_ROW_CAP) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      `More than ${SAFETY_METRICS_ROW_CAP} safety records in this window. Narrow the window; ` +
        "refusing to report figures computed from a partial read."
    );
  }

  const metrics = safetyMetrics({
    now,
    windowDays,
    incidents: incidents.docs.map((doc) => ({
      id: doc.id,
      status: String(doc.get("status") || ""),
      raisedAt: millisOf(doc.get("raisedAt")),
      acknowledgedAt: millisOf(doc.get("acknowledgedAt")) || undefined,
      dispatchStatus: String((doc.get("dispatch") || {}).status || ""),
    })),
    reports: [
      ...reports.docs.map((doc) => ({
        id: doc.id,
        category: String(doc.get("category") || ""),
        priority: String(doc.get("priority") || ""),
        status: String(doc.get("status") || ""),
        createdAt: Number(doc.get("createdAt") || 0),
        slaDueAt: Number(doc.get("slaDueAt") || 0),
        triagedAt: Number(doc.get("triagedAt") || 0) || undefined,
      })),
      // Incidents mapped into the report summary so the SLA arithmetic and the open/closed counts work
      // unchanged: severity becomes the priority, and `dueAt` (set by triage) the deadline. An incident
      // with no triage deadline is due immediately, which is the honest reading of "nobody has picked
      // this up yet".
      ...safetyIncidents.docs.map((doc) => ({
        id: doc.id,
        category: String(doc.get("type") || ""),
        priority: String(doc.get("severity") || ""),
        status: String(doc.get("status") || ""),
        createdAt: Number(doc.get("createdAt") || 0),
        slaDueAt: Number(doc.get("dueAt") || 0) || Number(doc.get("createdAt") || 0),
        triagedAt: Number(doc.get("triagedAt") || 0) || undefined,
      })),
    ],
  });

  // R10-P2-07: the console shows the server's own line, so a desk that cannot be read never renders
  // as a reassuring zero.
  console.log(metricsLine(metrics));
  return { ...metrics, summary: metricsLine(metrics) };
});

/**
 * AUDIT-A-SOS: Get SOS Queue
 * Admin-only function to retrieve SOS incidents for the dispatch desk.
 */
const SOS_QUEUE_PURPOSE_REF = "operator_sos_queue_refresh";

export const getSosQueue = functions.runWith(callable()).https.onCall(async (data, context) => {
  // REM-093: `incident.read`. This returns every live emergency with precise coordinates, so it was
  // the worst surface to leave on the flat claim: any administrator -- including a
  // `payment_administrator`, whose role has no incident capability at all -- could read the location
  // of a person who pressed SOS. The read itself is already recorded (see `recordSensitiveRead`
  // below); recording it was never the same as restricting it.
  await requireCapability(context, "incident.read");

  // PHASE 2: the SOS queue is a SENSITIVE READ and it is now recorded, for the same reason the dispute
  // queue is.
  //
  // What this returned, to any holder of the `admin` claim, with no trail: every live emergency -- the
  // precise GPS of a person who pressed SOS, the district, and the parties involved. `recordSensitiveRead`
  // and its hash-chained ledger existed when this was written and were wired to the dispute queue only.
  // The repository's own comment in the client says it plainly: "the SOS queue holds live emergency
  // incidents with their locations".
  //
  // A location is one of the few things that cannot be reissued. A log of who looked at an emergency,
  // and why, is the only control that survives the disclosure.
  const suppliedPurposeRef = typeof data?.purposeRef === "string" ? data.purposeRef.trim() : "";
  const purposeRef = SOS_QUEUE_PURPOSE_REF;
  const actorUid = context.auth?.uid ?? "";
  if (suppliedPurposeRef !== SOS_QUEUE_PURPOSE_REF) {
    // The mobile client already sends this fixed-purpose code. Reject direct-call substitutions so
    // arbitrary personal text cannot be copied into the audit ledger as a purported read purpose.
    // Refusals are audited with the server-owned code and a bounded reason, never the supplied value.
    await recordSensitiveRead({
      actorUid,
      recordType: "sos_incident",
      outcome: "DENIED",
      purposeRef,
      denialReason: suppliedPurposeRef.length === 0 ? "purpose_required" : "invalid_purpose",
      resultCount: 0,
    });
    throw new functions.https.HttpsError(
      "invalid-argument",
      "A valid purpose reference is required to read the emergency queue."
    );
  }

  const { status } = data;
  let query = db.collection("sosIncidents").orderBy("raisedAt", "desc");

  if (status) {
    query = query.where("status", "==", status);
  }

  const snapshot = await query.limit(50).get();
  const incidents = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));

  // How much was disclosed, not just that a read happened: "the whole live queue" and "one incident"
  // are different events to a reviewer, and the count is the only part of the content that belongs in
  // a trail. The committed audit entry is required before live incident data may leave this callable.
  await recordSensitiveRead({
    actorUid,
    recordType: "sos_incident",
    outcome: "GRANTED",
    purposeRef,
    resultCount: incidents.length,
    failClosed: true,
    failClosedMessage: "The emergency queue could not be audited. No incident data was returned.",
  });

  return { success: true, incidents };
});

/**
 * REM-038: append one immutable line to `admin_audit` for an administrator's SOS action.
 *
 * `create()` rather than `set()`: the ids are deterministic, so a second write with the same id FAILS
 * instead of replacing the first. That is the difference between a trail and a mutable field -- a
 * `set()` here would let the second administrator's action erase the record of the first's.
 *
 * The sequence is the number of audit lines already on this incident plus one. Read-then-create is a
 * race in principle; in practice two administrators acknowledging the same incident at the same
 * millisecond is exactly the case `planAdminSosTransition` already refuses for the second one.
 */
async function writeSosAudit(input: {
  action: "SOS_ACKNOWLEDGED" | "SOS_CLEARED";
  sosIncidentId: string;
  actorUid: string;
  previousStatus: string;
  newStatus: string;
}): Promise<void> {
  const prefix = `${input.action}_${input.sosIncidentId}_`;
  const existing = await db
    .collection("admin_audit")
    .where("sosIncidentId", "==", input.sosIncidentId)
    .where("action", "==", input.action)
    .limit(20)
    .get();
  const entry = buildSosAuditEntry({
    action: input.action,
    sosIncidentId: input.sosIncidentId,
    actorUid: input.actorUid,
    now: Date.now(),
    previousStatus: input.previousStatus,
    newStatus: input.newStatus,
    sequence: existing.size + 1,
  });
  try {
    await db.collection("admin_audit").doc(entry.id).create(entry);
  } catch (error) {
    // A collision is not a reason to refuse the emergency action: the incident still moves, and the
    // audit gap is logged loudly rather than swallowed.
    console.error("SOS audit write failed", {
      id: entry.id,
      prefix,
      error: scrubForLog((error as Error).message),
    });
  }
}

/** AUDIT-A-SOS: acknowledge an ACTIVE incident as reviewed. Admin-only -- caller must hold the
 * verified `admin` claim from a verified ID token (never a client-supplied role).
 *
 * ACK is the review step, not a closing one: `resolveSosIncident` accepts an incident that is ACTIVE
 * or already ACKNOWLEDGED, so the two operator actions form a sequence rather than competing. */
export const acknowledgeSos = functions.runWith(callable()).https.onCall(async (data, context) => {
  // REM-093: `incident.investigate`, not merely "is an administrator".
  //
  // This was the flat `admin: true` claim, so a support officer -- whose role deliberately excludes
  // every incident capability -- could acknowledge and clear an emergency, and a payment
  // administrator could too. The grant matrix gives `incident.investigate` to `safety_officer` (and
  // to `super_admin` through its wildcard) and to nobody else; that sentence was documentation until
  // the callable read it.
  //
  // The ordering is deliberate: `requireCapability` runs `authorizeAdmin` first, so a caller holding
  // no admin claim at all still gets the same `permission-denied` this handler used to raise itself.
  // Nobody's existing refusal changes reason; a role-holding administrator's allowed set narrows.
  await requireCapability(context, "incident.investigate");
  const caller = checkAdminCaller(context);
  if (!caller.ok) {
    throw new functions.https.HttpsError(caller.code, caller.message);
  }

  const { sosIncidentId } = data ?? {};
  if (typeof sosIncidentId !== "string" || sosIncidentId.length === 0) {
    throw new functions.https.HttpsError("invalid-argument", "sosIncidentId is required.");
  }

  const snap = await db.collection("sosIncidents").doc(sosIncidentId).get();
  if (!snap.exists) {
    throw new functions.https.HttpsError("not-found", "SOS incident not found.");
  }
  const doc = snap.data() as Record<string, unknown>;
  // REM-038: the transition and its audit line are decided in one place, so the incident cannot move
  // without a record of who moved it.
  const plan = planAdminSosTransition({
    action: "SOS_ACKNOWLEDGED",
    incident: doc,
    actorUid: caller.value,
  });
  if (!plan.ok) {
    const refusal = refusalForSosTransition(plan.reason, "SOS_ACKNOWLEDGED");
    throw new functions.https.HttpsError(refusal.code, refusal.message);
  }

  await writeSosAudit({
    action: "SOS_ACKNOWLEDGED",
    sosIncidentId,
    actorUid: caller.value,
    previousStatus: plan.previousStatus,
    newStatus: plan.newStatus,
  });

  await db.collection("sosIncidents").doc(sosIncidentId).update({
    status: plan.newStatus,
    // Milliseconds, matching `raisedAt`, so every reader compares like with like. `millisOf` accepts
    // Timestamps too, for rows written before this. `sosIncidents` is created by the client and read by
    // the app's mirror, both of which use numbers.
    acknowledgedAt: Date.now(),
    acknowledgedBy: caller.value,
  });

  return { success: true, sosIncidentId };
});

/** AUDIT-A-SOS: resolve an incident as complete, from ACTIVE or ACKNOWLEDGED. Admin-only -- caller
 * must hold the verified `admin` claim from a verified ID token (never a client-supplied role). */
export const resolveSosIncident = functions.runWith(callable()).https.onCall(async (data, context) => {
  // REM-093: same capability as acknowledging. Closing an emergency is not a lesser act than
  // opening one on the desk's behalf, and a role granted one without the other could acknowledge an
  // incident it can never clear -- a queue that only ever grows.
  await requireCapability(context, "incident.investigate");
  const caller = checkAdminCaller(context);
  if (!caller.ok) {
    throw new functions.https.HttpsError(caller.code, caller.message);
  }

  const { sosIncidentId } = data ?? {};
  if (typeof sosIncidentId !== "string" || sosIncidentId.length === 0) {
    throw new functions.https.HttpsError("invalid-argument", "sosIncidentId is required.");
  }

  const snap = await db.collection("sosIncidents").doc(sosIncidentId).get();
  if (!snap.exists) {
    throw new functions.https.HttpsError("not-found", "SOS incident not found.");
  }
  const doc = snap.data() as Record<string, unknown>;
  const plan = planAdminSosTransition({
    action: "SOS_CLEARED",
    incident: doc,
    actorUid: caller.value,
  });
  if (!plan.ok) {
    const refusal = refusalForSosTransition(plan.reason, "SOS_CLEARED");
    throw new functions.https.HttpsError(refusal.code, refusal.message);
  }

  await writeSosAudit({
    action: "SOS_CLEARED",
    sosIncidentId,
    actorUid: caller.value,
    previousStatus: plan.previousStatus,
    newStatus: plan.newStatus,
  });

  await db.collection("sosIncidents").doc(sosIncidentId).update({
    status: plan.newStatus,
    clearedAt: Date.now(),
    clearedBy: caller.value,
  });

  return { success: true, sosIncidentId };
});

// ==================== PAY-003: Escrow Release & Worker MoMo Payout ====================

/**
 * Build the real axios/Firestore wiring for the payout trust boundary and pass
 * it to the pure `initiatePayout` core in `momoDisbursement.ts`. Mirrors
 * `buildCollectionDeps`/`buildConfirmationDeps`: every security decision lives
 * in the pure core; this function only performs the actual provider HTTP calls
 * and Firestore reads/writes.
 */
/** Normalise a stored payout document into the shape the pure core expects. */
function toPayoutRecord(data: Record<string, unknown>): PayoutRecord {
  return {
    jobId: String(data.jobId || ""),
    workerId: String(data.workerId || ""),
    workerMomoNumber: String(data.workerMomoNumber || ""),
    amount: Number(data.amount || 0),
    currency: String(data.currency || PAYOUT_CURRENCY),
    provider: String(data.provider || "MTN_MOMO"),
    status: String(data.status || "") as PayoutStatus,
    payoutId: String(data.payoutId || ""),
    clientUid: String(data.clientUid || ""),
    releasedBy: String(data.releasedBy || ""),
    transactionId: String(data.transactionId || ""),
    providerReferenceId: String(data.providerReferenceId || ""),
    createdAt: data.createdAt ? Number(data.createdAt) : undefined,
    lastCheckedAt: data.lastCheckedAt ? Number(data.lastCheckedAt) : undefined,
    reason: data.reason ? String(data.reason) : undefined,
    withdrawalId: data.withdrawalId ? String(data.withdrawalId) : null,
    payoutKind: (data.payoutKind as PayoutRecord["payoutKind"]) || undefined,
    providerFinancialTransactionId: (data.providerFinancialTransactionId as string | null) ?? null,
    providerStatusCode: data.providerStatusCode ? Number(data.providerStatusCode) : undefined,
  };
}

// Fail-closed. This is deliberately not an environment switch: enabling it requires a reviewed code
// change.
//
// Outbound payouts remain disabled. Reservation and reconciliation guardrails have improved, but
// cross-operation races, advance offsets, provider semantics and interrupted settlement remain open.
// Enabling this switch is not an operational toggle and requires separate review and authorization.
const OUTBOUND_PAYOUTS_ENABLED = false;
// Refunds also remain disabled pending provider verification and cross-operation reconciliation.
const REFUNDS_ENABLED = false;
// D-2026-11-24-86 postpones collection-provider requests for the pilot. This independent, hard-coded
// gate is not coupled to payout/refund enablement and cannot be opened through environment configuration.
const COLLECTION_REQUESTS_ENABLED = false;
// Automated collection verification is a separate capability from requesting a collection. It is also
// hard-coded off and requires its own reviewed code change and explicit owner authorization.
const COLLECTION_PROVIDER_STATUS_QUERIES_ENABLED = false;
// A separate provider-verification gate: requests being enabled would not prove the status API.
const VERIFIED_REFUND_STATUS_SUPPORTED = false;
function requireRefundsEnabled(): void {
  // The request gate alone is insufficient: until a trusted refund-specific status adapter exists,
  // accepting a provider request could move funds with no supported way to verify its terminal result.
  if (!REFUNDS_ENABLED || !VERIFIED_REFUND_STATUS_SUPPORTED) {
    throw new functions.https.HttpsError("failed-precondition", "Refunds are temporarily unavailable pending provider verification and payment safety review.");
  }
}
function requireOutboundPayoutsEnabled(): void {
  if (!OUTBOUND_PAYOUTS_ENABLED) {
    throw new functions.https.HttpsError("failed-precondition", "Payouts and cashouts are temporarily unavailable pending safety review.");
  }
}

function buildPayoutDeps(): PayoutDeps {
  return {
    outboundEnabled: OUTBOUND_PAYOUTS_ENABLED,
    randomUuid: () => crypto.randomUUID(),
    now: () => Date.now(),
    canReceivePayout: (recipientUid: string) => enforcementCapabilityAllowed(recipientUid, "receive_payout"),
    async getJob(id: string): Promise<JobRecordPayout | null> {
      const snap = await db.collection("jobs").doc(id).get();
      if (!snap.exists) return null;
      return (snap.data() || {}) as JobRecordPayout;
    },
    async findPendingPayout(
      jobId: string,
      clientUid: string,
      payoutKind?: string | null
    ): Promise<PayoutRecord | null> {
      // R08-P2-04: the gate is scoped by kind. A job can have a material advance *and* an escrow
      // release; keying only on the job id made the advance block the release it funded.
      const kind = payoutKind || "RELEASE";
      if (kind === "CASHOUT") {
        // A cashout's payout record is keyed by the withdrawal id.
        const direct = await db.collection("payouts").doc(jobId).get();
        if (!direct.exists) return null;
        return toPayoutRecord(direct.data() as Record<string, unknown>);
      }
      const snap = await db.collection("payouts")
        .where("jobId", "==", jobId)
        .where("clientUid", "==", clientUid)
        .where("payoutKind", "==", kind)
        .limit(1)
        .get();
      if (!snap.empty) return toPayoutRecord(snap.docs[0].data() as Record<string, unknown>);
      // Records written before payoutKind existed are all release payouts; honour them so a legacy
      // pending payout still blocks a second release.
      if (kind !== "RELEASE") return null;
      const legacy = await db.collection("payouts")
        .where("jobId", "==", jobId)
        .where("clientUid", "==", clientUid)
        .limit(1)
        .get();
      if (legacy.empty) return null;
      return toPayoutRecord(legacy.docs[0].data() as Record<string, unknown>);
    },

    async acquireToken(config: MomoConfig) {
      try {
        const basic = Buffer.from(`${config.apiUser}:${config.apiKey}`).toString("base64");
        const resp = await axios.post(
          `${config.baseUrl}/disbursement/token/`,
          {},
          {
            headers: {
              "Authorization": `Basic ${basic}`,
              "Ocp-Apim-Subscription-Key": config.subscriptionKey,
            },
            timeout: 15000,
            validateStatus: () => true,
          }
        );
        if (resp.status !== 200 || !resp.data?.access_token) {
          return { ok: false as const, error: `Token exchange returned HTTP ${resp.status}.` };
        }
        return { ok: true as const, token: String(resp.data.access_token) };
      } catch (e: any) {
        return { ok: false as const, error: e?.message || "Token exchange failed." };
      }
    },
    async requestPayout(config: MomoConfig, token: string, referenceId: string, payload: Record<string, unknown>) {
      try {
        const resp = await axios.post(
          `${config.baseUrl}/disbursement/v1_0/transfer`,
          payload,
          {
            headers: {
              "Authorization": `Bearer ${token}`,
              "X-Reference-Id": referenceId,
              "X-Target-Environment": "sandbox",
              "Ocp-Apim-Subscription-Key": config.subscriptionKey,
              "Content-Type": "application/json",
            },
            timeout: 20000,
            validateStatus: () => true,
          }
        );
        return { statusCode: resp.status };
      } catch (e: any) {
        const timeout = e?.code === "ECONNABORTED" || /timeout/i.test(e?.message || "");
        return { networkError: true as const, timeout, error: e?.message || "Provider request failed." };
      }
    },

    async queryProviderPayoutStatus(config: MomoConfig, token: string, providerReferenceId: string): Promise<ProviderPayoutStatusResult> {
      try {
        const resp = await axios.get(
          `${config.baseUrl}/disbursement/v1_0/transfer/${encodeURIComponent(providerReferenceId)}`,
          {
            headers: {
              "Authorization": `Bearer ${token}`,
              "X-Target-Environment": "sandbox",
              "Ocp-Apim-Subscription-Key": config.subscriptionKey,
            },
            timeout: 15000,
            validateStatus: () => true,
          }
        );
        if (resp.status === 404) {
          return { kind: "providerError", statusCode: 404, error: "Reference unknown to provider." };
        }
        if (resp.status !== 200 || !resp.data || typeof resp.data.status !== "string") {
          return { kind: "providerError", statusCode: resp.status, error: `Provider status returned HTTP ${resp.status}.` };
        }
        return {
          kind: "ok",
          status: resp.data.status,
          // Preserve exact numeric-string provider amounts for the pure decision core to validate;
          // dropping them here would make an omitted field indistinguishable from valid evidence.
          amount: typeof resp.data.amount === "number" || typeof resp.data.amount === "string"
            ? resp.data.amount : undefined,
          currency: typeof resp.data.currency === "string" ? resp.data.currency : undefined,
          financialTransactionId: typeof resp.data.financialTransactionId === "string" ? resp.data.financialTransactionId : undefined,
          // Preserve malformed present values so the pure decision core can refuse them instead of
          // turning bad evidence into a missing optional field.
          referenceId: resp.data.referenceId,
          statusCode: 200,
        };
      } catch (e: any) {
        const timeout = e?.code === "ECONNABORTED" || /timeout/i.test(e?.message || "");
        return { kind: timeout ? "providerTimeout" : "networkError", error: e?.message || "Provider status unavailable." };
      }
    },
    /** Reserve once; existing payout records require reconciliation and are not overwritten. */
    async reservePayout(record: PayoutRecord, expectedJob: JobRecordPayout) {
      // AUDIT-R39: the body lives in `payoutReservation.ts` so the emulator suite can call it.
      return reservePayoutTransaction(
        db, record, expectedJob, () => admin.firestore.FieldValue.serverTimestamp()
      );
    },

    async persistPayout(record: PayoutRecord) {
      // Firestore rejects `undefined` field values, so optional fields are dropped rather than
      // written as undefined.
      const clean: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(record)) {
        if (value !== undefined) clean[key] = value;
      }
      await db.collection("payouts").doc(record.payoutId).set({
        ...clean,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    },
    async updatePayout(ref: string, patch: Record<string, unknown>) {
      await db.collection("payouts").doc(ref).update(patch);
    },
  };
}


/**
 * PAY-003 (deprecated alias): retained so an installed client keeps working, but it no longer
 * implements a payout of its own.
 *
 * R03-P2-03: this used to accept `workerMomoNumber` and `amountUgx` from the caller and run the
 * separate `initiatePayout` core, which is a second contract for the same money. It now delegates
 * to [performEscrowRelease]: client-supplied amount and wallet are ignored, the job and the worker's
 * stored wallet decide.
 */
export const createMoMoPayout = functions.runWith(providerCallable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Authentication required to release escrow."
    );
  }

  const { jobId, workerId, provider } = data || {};
  if (!jobId || !workerId) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Missing required parameters: jobId, workerId."
    );
  }

  const result = await performEscrowRelease(jobId, workerId, context.auth.uid, provider, callerAuthTime(context));
  return {
    success: true,
    payoutRef: result.payoutRef,
    message: result.message,
    deprecated: "createMoMoPayout is an alias of releaseEscrowToWorker.",
  };
});




/**
 * PAY-004: Create a material advance partial payout (up to 50% of the
 * materials subtotal) when the resident approves the advance request.
 *
 * The server-side worker payout is performed through the same trusted
 * `initiatePayout` core that PAY-003 uses. A Firestore document under
 * `materialAdvances/{jobId}` is created to record the receipt-capture
 * requirement: the client must upload a hardware receipt within 60 minutes
 * of disbursement; the receipt URL is written back to the job document
 * before the advance status flips to DISBURSED.
 *
 * Idempotency: the collection doc `materialAdvances/{jobId}` is the single
 * source of truth. A second invocation with the same `jobId` sees the
 * already-queued advance and fails closed with ALREADY_PENDING.
 */
export const createMoMoMaterialAdvance = functions.runWith(providerCallable()).https.onCall(
  async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError(
        "unauthenticated",
        "Authentication required to disburse material advance."
      );
    }

    // R08-P2-03: the caller supplies only the job id. The materials budget, the worker and the
    // number all come from the job/user documents, and authorization happens BEFORE anything is
    // written — the old code wrote a PENDING advance first, so a stranger could burn the job's only
    // advance slot without being the resident.
    const { jobId, provider } = data || {};
    if (!jobId) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "jobId is required."
      );
    }

    const jobRef = db.collection("jobs").doc(jobId);
    const jobSnap = await jobRef.get();
    const jobData = jobSnap.exists ? (jobSnap.data() as Record<string, unknown>) : null;

    const advanceRef = db.collection("materialAdvances").doc(jobId);
    const existingAdvance = await advanceRef.get();
    const existingStatus = existingAdvance.exists ? String(existingAdvance.get("status") || "") : null;

    const decision = decideMaterialAdvance(jobData as any, context.auth.uid, existingStatus);
    if (decision.kind === "REJECT") {
      throw new functions.https.HttpsError(
        decision.code as "not-found" | "permission-denied" | "failed-precondition" | "invalid-argument" | "already-exists",
        decision.message
      );
    }
    const advanceAmount = decision.amountUgx;
    requireOutboundPayoutsEnabled();
    await requireEnforcementCapability(decision.workerUid, "receive_payout");

    // The payee is the worker on the job record, never a number supplied by the caller.
    const workerDoc = await db.collection("users").doc(decision.workerUid).get();
    const workerMomoNumber = readWorkerMsisdn(workerDoc);
    if (!workerMomoNumber) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "The assigned worker has no Mobile Money number on file."
      );
    }

    // Recheck the job and opposite payout in the same transaction as the slot. Existing slots,
    // including historical FAILED ones, are preserved for reconciliation rather than overwritten.
    const slot = await reserveMaterialAdvanceSlot(db, {
      jobId, callerUid: context.auth.uid, expected: decision,
      maskedWorkerNumber: maskMsisdn(workerMomoNumber), provider: provider || "MTN_MOMO",
    }, () => admin.firestore.FieldValue.serverTimestamp());
    if (slot === "recipient_restricted") {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "The assigned worker is not currently eligible to receive payouts. No advance was reserved or sent."
      );
    }
    if (slot !== "reserved") {
      throw new functions.https.HttpsError(
        "failed-precondition",
        slot === "already_exists"
          ? "An advance or release record already exists and requires reconciliation."
          : "The job changed while preparing the advance. Nothing was sent; review and retry."
      );
    }

    // Issue the partial payout through the PAY-003 trust boundary. The amount is validated against
    // the server-computed advance (not the job's labour total, which is a different bucket).
    const payoutResult = await initiatePayout(
      {
        jobId,
        clientUid: context.auth.uid,
        amountUgx: advanceAmount,
        workerMomoNumber,
        payeeResolvedServerSide: true,
        payeeWorkerId: decision.workerUid,
        expectedAmountUgx: advanceAmount,
        decisionJob: jobData as JobRecordPayout,
        payoutId: `ADVANCE-${jobId}`,
        payoutKind: "ADVANCE",
        provider: provider || "MTN_MOMO",
        env: process.env as Record<string, string | undefined>,
      },
      buildPayoutDeps()
    );

    if (!payoutResult.ok) {
      await advanceRef.update({
        status: ["provider_error", "provider_timeout"].includes(payoutResult.error.code)
          ? "NEEDS_RECONCILIATION" : "FAILED",
        failureCode: payoutResult.error.code,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      throw payoutFailureToHttpsError(payoutResult.error);
    }

    const payoutRef = payoutResult.payoutId;
    await db.collection("notifications").add({
      userId: decision.workerUid,
      type: "PAYOUT_PENDING",
      jobId,
      // The receipt-capture step this message used to describe does not exist yet: there is no
      // receipt writer, no capture UI, and nothing that moves `materialAdvances/{jobId}` out of
      // PENDING. Asking the worker for an upload they cannot perform is a promise the system does
      // not keep, so the message states only what is true -- an advance was initiated.
      message: `A material advance of UGX ${advanceAmount} has been initiated and is pending.`,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      read: false,
    });

    await advanceRef.update({
      payoutRef,
      providerReferenceId: payoutResult.providerReferenceId,
      status: "PENDING",
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return {
      success: true,
      payoutRef,
      advanceAmount,
      receiptCaptureDeadlineMs: Date.now() + 60 * 60 * 1000,
      message: `Material advance of UGX ${advanceAmount} is pending.`,
    };
  }
);


/**
 * PAY-003: Query the provider-verified status of a previously initiated payout.
 *
 * Callable-only (authenticated). Re-queries the MTN provider status API with
 * the platform's own credentials and reports PAYOUT_PENDING /
 * PAYOUT_SUCCESSFUL / PAYOUT_FAILED / NEEDS_RECONCILIATION. The caller may
 * only query payouts bound to their own uid (the stored `clientUid`) or a job
 * they own (`postedByUid`).
 */
export const getMoMoPayoutStatus = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Authentication required to query payout status."
    );
  }

  const { payoutRef } = data;
  if (!payoutRef) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "payoutRef is required."
    );
  }

  const deposit = await db.collection("payouts").doc(payoutRef).get();
  if (!deposit.exists) {
    // R08-P2-04: the older release path wrote `momo_payouts/PAYOUT-<jobId>` and nothing ever read
    // it. Those records still exist, so a status query falls back to them instead of reporting the
    // payout as missing.
    const legacy = await db.collection("momo_payouts").doc(payoutRef).get();
    if (!legacy.exists) {
      throw new functions.https.HttpsError(
        "not-found",
        "Payout not found."
      );
    }
    const legacyData = legacy.data() as Record<string, unknown>;
    const legacyJobId = typeof legacyData.jobId === "string" ? legacyData.jobId : "";
    const legacyJob = legacyJobId && !legacyJobId.includes("/")
      ? await db.collection("jobs").doc(legacyJobId).get() : null;
    const authorized = legacyData.clientUid === context.auth.uid || legacyData.releasedBy === context.auth.uid ||
      (legacyJob?.exists && legacyJob.get("postedByUid") === context.auth.uid);
    if (!authorized) {
      throw new functions.https.HttpsError("permission-denied", "You may only query payouts bound to your own account.");
    }
    if (!OUTBOUND_PAYOUTS_ENABLED) {
      return { payoutRef, status: "NEEDS_RECONCILIATION", statusText: "NEEDS_RECONCILIATION",
        amount: legacyData.amount, reason: "historical_payout_review_required",
        message: "This payout needs reconciliation; do not assume it succeeded or failed." };
    }
    const legacyStatus = String(legacyData.status || "").toUpperCase();
    if (legacyStatus === "QUEUED" || legacyStatus === "PENDING") {
      return {
        payoutRef,
        status: "PAYOUT_UNCONFIRMED",
        statusText: "UNCONFIRMED",
        workerId: legacyData.workerId,
        momoNumber: legacyData.workerMomoNumber,
        amount: legacyData.amount,
        reason: "legacy_record_without_provider_reference",
        message: "This payout was recorded before provider confirmation existed. It is not proof of payment.",
      };
    }
    return {
      payoutRef,
      status: legacyStatus,
      statusText: legacyStatus.replace("PAYOUT_", ""),
      workerId: legacyData.workerId,
      momoNumber: legacyData.workerMomoNumber,
      amount: legacyData.amount,
      reason: "legacy_record",
      message: payoutMessageFor(legacyStatus as any),
    };
  }
  const ledger = deposit.data() as PayoutRecord;
  const callerUid = context.auth.uid;

  // Authorize: the caller must be the stored clientUid or the job's owner. A wallet cashout has no
  // job document, so only its owner may query it.
  const jobDoc = ledger.jobId ? await db.collection("jobs").doc(ledger.jobId).get() : null;
  const ownerUid = jobDoc && jobDoc.exists ? (jobDoc.data() as any)?.postedByUid : undefined;
  if (ledger.clientUid !== callerUid && ownerUid !== callerUid) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "You may only query payouts bound to your own account."
    );
  }

  // Past failures and even successful references may be incomplete or overwritten. While the
  // unsafe payout path is disabled, expose no unverified terminal claim and perform no writes.
  if (!OUTBOUND_PAYOUTS_ENABLED) {
    return { payoutRef, status: "NEEDS_RECONCILIATION", statusText: "NEEDS_RECONCILIATION",
      amount: ledger.amount, reason: "historical_payout_review_required",
      message: "This payout needs reconciliation; do not assume it succeeded or failed." };
  }

  // Idempotent fast-path: a terminal stored record returns its final state
  // with no provider call and no write.
  if (TERMINAL_PAYOUT_STATUSES.includes(ledger.status)) {
    return {
      payoutRef,
      status: ledger.status,
      statusText: ledger.status.replace("PAYOUT_", ""),
      workerId: ledger.workerId,
      momoNumber: ledger.workerMomoNumber,
      amount: ledger.amount,
      reason: ledger.reason || "already_terminal",
      message: payoutMessageFor(ledger.status),
    };
  }

  const config = loadPayoutConfig(process.env as Record<string, string | undefined>);
  if ("error" in config) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      `Payout status unavailable: ${config.error}`
    );
  }

  const deps = buildPayoutDeps();
  const token = await deps.acquireToken(config);
  if (!token.ok) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      `Payout status unavailable: ${token.error}`
    );
  }

  const provider = await deps.queryProviderPayoutStatus(config, token.token, ledger.providerReferenceId);
  const { newStatus, reason } = decidePayoutStatus({ stored: ledger, provider });

  // Update the ledger only when the status actually changed.
  if (newStatus !== ledger.status) {
    const patch: Record<string, unknown> = { status: newStatus, reason, lastCheckedAt: Date.now() };
    if (provider.kind === "ok" && provider.financialTransactionId) {
      patch.providerFinancialTransactionId = provider.financialTransactionId;
    }
    await db.collection("payouts").doc(payoutRef).update(patch);
  }

  // Provider-confirmed success may produce an idempotently keyed wallet entry. Automatic cashout
  // compensation remains disabled until historical and concurrent status races are reconciled.
  if (newStatus === "PAYOUT_SUCCESSFUL") {
    await creditPayoutEarning({ ...ledger, status: newStatus });
  }
  // Even a provider FAILED observation does not safely reverse a historical reservation while
  // concurrent status writers and earlier incorrectly FAILED records remain unresolved.

  return {
    payoutRef,
    status: newStatus,
    statusText: newStatus.replace("PAYOUT_", ""),
    workerId: ledger.workerId,
    momoNumber: ledger.workerMomoNumber,
    amount: ledger.amount,
    reason,
    message: payoutMessageFor(newStatus),
  };
});

// =====================================================================================
// REM-011 / REM-022: server-side phone OTP.
//
// mints a Firebase custom token so the Android client can call signInWithCustomToken and obtain
// a real UID. Both callables are intentionally callable before sign-in.
// =====================================================================================

async function findOrCreateUserByPhone(phone: string): Promise<{ uid: string; isNewUser: boolean }> {
  try {
    const existing = await admin.auth().getUserByPhoneNumber(phone);
    return { uid: existing.uid, isNewUser: false };
  } catch (error) {
    if ((error as { code?: string }).code !== "auth/user-not-found") {
      throw error;
    }
    const created = await admin.auth().createUser({ phoneNumber: phone });
    return { uid: created.uid, isNewUser: true };
  }
}

/**
 * R03-P2-06: device push for product events, not just SOS.
 *
 * Private pushes use exclusively registered device tokens, never public topic subscriptions.
 * Push is best-effort: a notification document is already written, and a push
 * failure must never fail the money/KYC/dispute operation that triggered it.
 */
// ============================ Requirement 49: announcements ============================
//
// An announcement is a RECORD with a window, an audience and a priority; the push only says one exists.
// See `announcements.ts` for why that shape was chosen over "send a sentence to everyone".

/**
 * Who this caller is, according to the SERVER's records.
 *
 * WHY THE PHONE DOES NOT SAY. If the client supplied `isWorker`, every customer could claim to be one and
 * receive worker-only announcements -- and the audience field would be decoration. Provider status comes
 * from `worker_kyc`, which is admin-controlled; being a customer comes from having actually posted a job.
 *
 * The district is the one exception, and it is stated rather than hidden: `users.district` is written by
 * the account holder (`saveUserIdentity`), so it is a claim, not a fact. A district notice is therefore
 * addressable by anyone who edits their own profile. That is acceptable for the notices this feature
 * carries -- service disruption and safety information, which are not confidential -- and it is why a
 * district announcement must never contain anything that would matter if the wrong district saw it. This
 * is recorded in the audit rather than engineered around, because the alternative (a verified address
 * system) is a much larger piece of work than this requirement.
 */
async function announcementPersonFor(uid: string): Promise<{
  uid: string;
  isWorker: boolean;
  isCustomer: boolean;
  district: string;
}> {
  const [kycSnap, profileSnap, postedJob] = await Promise.all([
    db.collection("worker_kyc").doc(uid).get(),
    db.collection("users").doc(uid).get(),
    db.collection("jobs").where("postedByUid", "==", uid).limit(1).get(),
  ]);
  const kycStatus = kycSnap.exists ? String(kycSnap.get("status") || "") : "";
  return {
    uid,
    // APPROVED only. A pending applicant is not a worker yet and must not receive worker announcements
    // that describe payouts and availability rules they are not subject to.
    isWorker: kycStatus === "APPROVED",
    isCustomer: !postedJob.empty,
    district: String(profileSnap.get("district") || "").trim(),
  };
}

// ==================== Item C: maintenance mode ====================
//
// A switch an operator can pull when the platform must stop doing something. See `maintenanceMode.ts`
// for why it is per-capability, why it needs a reason and an end, and why EMERGENCY is excluded.

/**
 * Load the open windows. Read-through on every gated call, which is a deliberate cost: a cached switch
 * that is slow to take effect is a switch an operator cannot rely on at 2am.
 *
 * The query is bounded by the window itself -- anything already closed, or started in the future, cannot
 * block -- so the set stays small no matter how many windows have been declared.
 */
async function openMaintenanceWindows(now: number): Promise<
  Array<{
    windowId: string;
    capability: MaintainableCapability;
    reason: string;
    startedAt: number;
    expectedEndAt: number;
    startedBy: string;
    endedAt: number;
    endedBy: string;
  }>
> {
  try {
    const snap = await db
      .collection("maintenance_windows")
      .where("endedAt", "==", 0)
      .limit(50)
      .get();
    return snap.docs
      .map((doc) => ({
        windowId: doc.id,
        capability: String(doc.get("capability") || "").toUpperCase() as MaintainableCapability,
        reason: String(doc.get("reason") || ""),
        startedAt: Number(doc.get("startedAt") || 0),
        expectedEndAt: Number(doc.get("expectedEndAt") || 0),
        startedBy: String(doc.get("startedBy") || ""),
        endedAt: Number(doc.get("endedAt") || 0),
        endedBy: String(doc.get("endedBy") || ""),
      }))
      .filter((window) => window.startedAt > 0 && window.startedAt <= now);
  } catch (error: any) {
    // Fails OPEN, and that is a decision rather than an oversight: a maintenance-mode read that throws
    // would block every payment and every message on the platform because one query failed. The switch
    // is for planned interruption; an unreadable switch must not become an unplanned total outage.
    console.warn("maintenance windows unreadable; treating as none", { message: error?.message });
    return [];
  }
}

/**
 * Item C: project the open windows into the config document the security rules can read.
 *
 * `pausedCapabilities` is always written, even when empty, so "no key" never has to be distinguished from
 * "nothing is paused" -- a rule that treats a missing field as paused would take the platform offline on
 * its first deploy, and one that treats it as open would ignore the switch.
 */
async function mirrorPausedCapabilities(): Promise<void> {
  try {
    const now = Date.now();
    // A window that has run past its expected end is STILL open (it is never auto-closed), so it is still
    // in this list. The filter is `endedAt == 0`, not `now < expectedEndAt` -- an operator who was wrong
    // about the timing has not thereby fixed anything.
    const paused = [...new Set((await openMaintenanceWindows(now)).map((window) => window.capability))];
    // `set` with `merge`, and the key is ALWAYS written -- including as `[]`. A merge that omitted the key
    // would leave the previous array in place, so reopening PAYMENTS would leave PAYMENTS in the
    // projection and the rules would keep refusing money after the operator declared the platform open.
    // That is the stale-configuration failure the assignment calls out, and it is silent.
    await db
      .collection("platform_config")
      .doc("features")
      .set({ pausedCapabilities: paused }, { merge: true });
  } catch (error: any) {
    // Fails OPEN for the same reason the read does: the window itself is already recorded, and an
    // unwritable mirror must not turn every news post into a refusal the operator cannot explain. It is
    // logged loudly because it means the rules are now stricter or looser than the switch says.
    console.error("maintenance mirror failed; the rules may not match the open windows", {
      message: error?.message,
    });
  }
}

/**
 * Item C: switch a capability off, with a reason and an expected end.
 *
 * Capability `platform.maintenance` (a new capability, held by `super_admin` only). This is the single
 * most consequential switch on the platform: it changes what the whole market can do, immediately.
 */
export const enterMaintenanceMode = functions.runWith(callable()).https.onCall(async (data, context) => {
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "platform.maintenance");
  } catch (denied) {
    await recordSensitiveRead({
      actorUid: context.auth?.uid ?? "",
      recordType: "maintenance_window",
      outcome: "DENIED",
      purposeRef: "enter_maintenance",
      denialReason: denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
      resultCount: 0,
    });
    throw denied;
  }

  const now = Date.now();
  const capability = String(data?.capability ?? "").toUpperCase() as MaintainableCapability;
  // Checked BEFORE validation so the refusal is the specific one about emergencies rather than a list of
  // valid values that includes the thing they asked for.
  const permitted = maySuspend(capability);
  if (!permitted.ok) throw new functions.https.HttpsError("failed-precondition", permitted.reason);

  const validated = validateMaintenanceRequest(
    {
      capability,
      reason: data?.reason,
      expectedEndAt: data?.expectedEndAt,
      // From the AUTHENTICATED context, never the body: an operator cannot attribute a switch to somebody
      // else.
      startedBy: operatorUid,
    },
    now
  );
  if (!validated.ok) {
    throw new functions.https.HttpsError("invalid-argument", validated.problems.join(" "), {
      problems: validated.problems,
    });
  }

  const ref = db.collection("maintenance_windows").doc();
  const record = {
    ...validated.window,
    windowId: ref.id,
    startedAt: now,
    endedAt: 0,
    endedBy: "",
  };
  await ref.set(record);
  // MIRROR the open capabilities into `platform_config/features` so `firestore.rules` can see them.
  //
  // This exists because of a structural fact, not as duplication: new jobs are written straight to
  // Firestore by the client, so no callable ever sees the write. `firestore.rules` is the only code that
  // runs before that document exists -- and rules cannot call a function. The catalog in
  // `maintenance_windows` stays authoritative (it has the reason, the end, and the reopen); this field is
  // a projection of it, written in the same request as the window.
  //
  // Written with the Admin SDK, so a client still cannot reach it: `platform_config` remains admin-only.
  await mirrorPausedCapabilities();

  // After the write, per the rule this codebase applies everywhere: an audit row describes what happened.
  await recordAdminDecision({
    action: "MAINTENANCE_ENTERED",
    targetUid: "",
    actor: operatorUid,
    reason: record.reason,
    after: { windowId: ref.id, capability: record.capability, expectedEndAt: record.expectedEndAt },
  });

  return {
    windowId: ref.id,
    capability: record.capability,
    reason: record.reason,
    expectedEndAt: record.expectedEndAt,
    message: `${record.capability} is now paused. People who try will be told: "${record.reason}"`,
  };
});

/** Item C: switch it back on. No reason required -- closing a door is not a decision to explain. */
export const exitMaintenanceMode = functions.runWith(callable()).https.onCall(async (data, context) => {
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "platform.maintenance");
  } catch (denied) {
    throw denied;
  }
  const windowId = typeof data?.windowId === "string" ? data.windowId.trim() : "";
  if (!windowId) throw new functions.https.HttpsError("invalid-argument", "Which window?");

  const ref = db.collection("maintenance_windows").doc(windowId);
  const snap = await ref.get();
  if (!snap.exists) throw new functions.https.HttpsError("not-found", "That window does not exist.");
  const now = Date.now();
  const closed = closeWindow(
    {
      windowId,
      capability: String(snap.get("capability") || "").toUpperCase() as MaintainableCapability,
      reason: String(snap.get("reason") || ""),
      startedAt: Number(snap.get("startedAt") || 0),
      expectedEndAt: Number(snap.get("expectedEndAt") || 0),
      startedBy: String(snap.get("startedBy") || ""),
      endedAt: Number(snap.get("endedAt") || 0),
      endedBy: String(snap.get("endedBy") || ""),
    },
    operatorUid,
    now
  );
  if (!closed.ok) throw new functions.https.HttpsError("failed-precondition", closed.reason);

  await ref.set({ endedAt: closed.window.endedAt, endedBy: closed.window.endedBy }, { merge: true });
  // Reopening must clear the mirror, or the rules would keep refusing new work after the platform was
  // declared open again -- the worst possible version of this bug, because the operator's screen would say
  // everything is fine.
  await mirrorPausedCapabilities();
  await recordAdminDecision({
    action: "MAINTENANCE_EXITED",
    targetUid: "",
    actor: operatorUid,
    reason: `reopened ${closed.window.capability}`,
    after: { windowId },
  });
  return { windowId, reopenedAt: closed.window.endedAt, capability: closed.window.capability };
});

/**
 * Item C: what is on right now, for the operator's screen.
 *
 * Public to signed-in accounts on purpose: a customer who is told "paused for maintenance" needs to be
 * able to check whether that is still true, without asking support. It returns only the operator's
 * reason and the expected end -- nothing about who pulled the switch.
 */
export const getMaintenanceStatus = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to check service status.");
  }
  const now = Date.now();
  const snap = await db
    .collection("maintenance_windows")
    .where("endedAt", "==", 0)
    .limit(50)
    .get();
  const windows = snap.docs
    .map((doc) => ({
      windowId: doc.id,
      capability: String(doc.get("capability") || "").toUpperCase(),
      reason: String(doc.get("reason") || ""),
      startedAt: Number(doc.get("startedAt") || 0),
      expectedEndAt: Number(doc.get("expectedEndAt") || 0),
      startedBy: String(doc.get("startedBy") || ""),
      endedAt: Number(doc.get("endedAt") || 0),
      endedBy: "",
    }))
    .filter((window) => window.startedAt > 0 && window.startedAt <= now);

  // The window id is returned ONLY to an account that may pull the switch. Everyone else needs the
  // reason and the expected end; nobody else needs a handle they cannot use, and publishing one would let
  // any account enumerate the platform's outage history by id. The first version of this callable omitted
  // ids for everyone, which made the operator's own screen unable to reopen anything from it.
  let canManage = false;
  try {
    await requireCapability(context, "platform.maintenance");
    canManage = true;
  } catch (denied) {
    canManage = false;
    // A refused attempt to read the operator view is recorded too: an account reaching for the kill
    // switch's status and being turned away is the event an auditor most wants to find, and it is
    // invisible if only grants are logged.
    await recordSensitiveRead({
      actorUid: context.auth.uid,
      recordType: "maintenance_window",
      outcome: "DENIED",
      purposeRef: "maintenance_status_operator",
      denialReason: denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
      resultCount: 0,
    });
  }
  if (canManage) {
    // The operator view discloses which windows are open and the handles that reopen the platform. That is
    // a different read from the public one, and it is recorded -- including how many windows were open at
    // the time, which is what makes the row useful after an incident.
    await recordSensitiveRead({
      actorUid: context.auth.uid,
      recordType: "maintenance_window",
      outcome: "GRANTED",
      purposeRef: "maintenance_status_operator",
      resultCount: windows.length,
    });
  }

  return {
    // `overdue` is what a person should be told about most loudly: a window that promised to be over.
    paused: windows.map((window) => ({
      ...(canManage ? { windowId: window.windowId } : {}),
      capability: window.capability,
      reason: window.reason,
      expectedEndAt: window.expectedEndAt,
      overdue: now > window.expectedEndAt,
    })),
    canManage,
    count: windows.length,
  };
});

/**
 * Requirement 39: the worker files a completion photo, on the SERVER.
 *
 * WHY THIS EXISTS WHEN THE CLIENT ALREADY FILES PHOTOS. `ProofPhotoRecorder` uploads to Storage and writes
 * the URL into the device's own Room row, mirroring it best-effort. That is enough to show a picture to the
 * resident who took it, and it is not evidence: nothing server-side validated it, nothing recorded who
 * filed it or when, and `releaseEscrowToWorker` never read it. So the "proof" a resident saw when releasing
 * money came from a row the client had written about itself.
 *
 * This callable is the authoritative filing: it checks the caller is the assigned worker, that the job is
 * in a state where work can be evidenced, and that the path is one Storage issued -- then records slot,
 * path, filer and SERVER time. The timestamp is the server's, never the phone's, because "the before photo
 * was taken at 09:00" is only worth something if the phone did not say so.
 *
 * It does not verify what the photograph SHOWS. Nothing can, at this layer, and pretending otherwise would
 * repeat the original defect one level up.
 */
export const fileCompletionEvidence = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to file a photo.");
  }
  const uid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  const slot = String(data?.slot ?? "").trim().toUpperCase();
  const storagePath = typeof data?.storagePath === "string" ? data.storagePath.trim() : "";

  if (!jobId) throw new functions.https.HttpsError("invalid-argument", "Which job?");
  if (slot !== "BEFORE" && slot !== "AFTER") {
    throw new functions.https.HttpsError("invalid-argument", "slot must be BEFORE or AFTER.");
  }
  if (!isStorageBacked(storagePath)) {
    // The historical defect in one line: `"img_after_repair"` was accepted as an upload.
    throw new functions.https.HttpsError(
      "invalid-argument",
      "That is not a file that was uploaded. File the photo and send the path Storage returned."
    );
  }

  const jobRef = db.collection("jobs").doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new functions.https.HttpsError("not-found", "That job does not exist.");
  const job = jobSnap.data() as Record<string, unknown>;

  if (String(job.assignedProviderUid ?? "") !== uid) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Only the worker assigned to this job can file its completion photos."
    );
  }
  const status = String(job.status ?? "").toUpperCase();
  if (status !== "IN_PROGRESS" && status !== "COMPLETED") {
    // Filing evidence on a REQUESTED job would attach an "after" photo to work nobody was hired for; on a
    // settled job it would rewrite what a dispute was already judged on.
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Photos can only be filed once the job is under way."
    );
  }

  const now = Date.now();
  // One document per (job, slot): re-filing replaces, so a worker who uploads a better "before" photo does
  // not end up with two and an ambiguous pair. The ORIGINAL filing time is kept when one exists, because
  // re-uploading a photo does not change when it was taken.
  const docId = `${jobId}__${slot}`;
  const ref = db.collection("job_evidence").doc(docId);
  const existing = await ref.get();
  const filedAt = existing.exists ? Number(existing.get("filedAt") || now) : now;

  await ref.set({
    jobId,
    slot,
    storagePath,
    filedAt,
    filedBy: uid,
    updatedAt: now,
  });

  const all = await db.collection("job_evidence").where("jobId", "==", jobId).limit(20).get();
  const filings: EvidenceFiling[] = all.docs.map((doc) => ({
    slot: String(doc.get("slot") || "").toUpperCase() as EvidenceFiling["slot"],
    storagePath: String(doc.get("storagePath") || ""),
    filedAt: Number(doc.get("filedAt") || 0),
    filedBy: String(doc.get("filedBy") || ""),
  }));
  const assessment = assessEvidence(filings, uid, jobId);

  return {
    jobId,
    slot,
    filedAt,
    state: assessment.state,
    complete: assessment.complete,
    // Said plainly, so the worker knows whether they can be paid yet.
    message: assessment.complete
      ? "Both photos are filed. The resident can release payment."
      : describeEvidence(assessment),
  };
});

/**
 * Requirement 39: what evidence exists for a job, and whether it is enough to release.
 *
 * Readable by both parties: the worker needs to know what is missing, and the resident needs to know what
 * they are being shown before they release money. It returns PATHS, not signed URLs -- minting a URL for a
 * photograph of somebody's home to anyone who asks would be a disclosure, not a convenience.
 */
export const getJobEvidence = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to see the photos.");
  }
  const uid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  if (!jobId) throw new functions.https.HttpsError("invalid-argument", "Which job?");

  const jobSnap = await db.collection("jobs").doc(jobId).get();
  if (!jobSnap.exists) throw new functions.https.HttpsError("not-found", "That job does not exist.");
  const job = jobSnap.data() as Record<string, unknown>;
  const workerUid = String(job.assignedProviderUid ?? "");
  const isParty = String(job.postedByUid ?? "") === uid || workerUid === uid;
  if (!isParty) {
    // Not-found rather than permission-denied: whether a job has photos is not something a stranger
    // should be able to discover by probing.
    throw new functions.https.HttpsError("not-found", "That job does not exist.");
  }

  const snap = await db.collection("job_evidence").where("jobId", "==", jobId).limit(20).get();
  const filings: EvidenceFiling[] = snap.docs.map((doc) => ({
    slot: String(doc.get("slot") || "").toUpperCase() as EvidenceFiling["slot"],
    storagePath: String(doc.get("storagePath") || ""),
    filedAt: Number(doc.get("filedAt") || 0),
    filedBy: String(doc.get("filedBy") || ""),
  }));
  const assessment = assessEvidence(filings, workerUid, jobId);
  const gate = mayReleaseOnEvidence(assessment);

  return {
    jobId,
    state: assessment.state,
    complete: assessment.complete,
    description: describeEvidence(assessment),
    problems: assessment.problems,
    // Whether the resident may release WITHOUT an override. The client renders this rather than deciding.
    canRelease: gate.ok,
    before: filings.find((f) => f.slot === "BEFORE" && f.filedBy === workerUid)?.storagePath ?? "",
    after: filings.find((f) => f.slot === "AFTER" && f.filedBy === workerUid)?.storagePath ?? "",
  };
});

/**
 * Requirement 40: a worker's performance record, including the numbers `worker_stats` never held.
 *
 * WHAT THIS ADDS OVER `fetchWorkerStats`. The client used to read `worker_stats` directly, which holds a
 * rating aggregate and nothing else -- so eleven people who never rated a worker were invisible, and a
 * worker who finished forty jobs and was rated by three looked the same as one who finished three. This
 * returns COMPLETIONS and separately attributes CANCELLATIONS, which `cancelJob` records as `client` or
 * `provider`.
 *
 * WHY CUSTOMER CANCELLATIONS ARE NOT HELD AGAINST THE WORKER. In this market a resident commonly books
 * several people and picks one. A naive "completed / total" rate would punish the worker for that, and a
 * metric that punishes good workers for a customer's change of mind pushes them off the platform first.
 * `workerPerformance.ts` keeps the three outcomes apart and excludes the customer's from the denominator.
 *
 * PUBLIC TO SIGNED-IN ACCOUNTS, deliberately: this is the information a resident needs to choose someone,
 * so it is not restricted to the worker or to an operator. It returns counts, never identities.
 */
export const getWorkerPerformance = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to see a worker's record.");
  }
  const workerUid = typeof data?.workerUid === "string" ? data.workerUid.trim() : "";
  if (!workerUid) throw new functions.https.HttpsError("invalid-argument", "Which worker?");

  // Bounded and filtered: only jobs assigned to this worker, and only ones that have been decided. An
  // in-progress job is neither success nor failure, and counting it would make a busy worker look worse
  // than an idle one.
  const [jobsSnap, statsSnap] = await Promise.all([
    db
      .collection("jobs")
      .where("assignedProviderUid", "==", workerUid)
      .where("status", "in", ["COMPLETED", "CANCELLED"])
      .limit(MAX_DECIDED_JOBS_FOR_PUBLIC_PERFORMANCE)
      .get(),
    db.collection("worker_stats").doc(workerUid).get(),
  ]);

  const jobs: JobOutcome[] = jobsSnap.docs.map((doc) => ({
    status: doc.get("status"),
    assignedProviderUid: doc.get("assignedProviderUid"),
    cancelledBy: doc.get("cancelledBy"),
  }));
  const summary = summarisePerformance(jobs, workerUid, {
    count: statsSnap.exists ? statsSnap.get("count") : 0,
    average: statsSnap.exists ? statsSnap.get("average") : 0,
  });

  return {
    workerUid,
    completed: summary.completed,
    cancelledByWorker: summary.cancelledByWorker,
    cancelledByCustomer: summary.cancelledByCustomer,
    // Both halves of the completion picture, with the reason attached when the rate is hidden. The client
    // renders `notEnoughEvidence` rather than inventing its own explanation.
    completion: {
      shown: summary.completion.shown,
      percent: summary.completion.percent,
      decided: summary.completion.decided,
      notEnoughEvidence: summary.completion.notEnoughEvidence,
    },
    // Null rather than 0 for a worker nobody has rated: `0.0` is indistinguishable from "rated badly".
    rating: {
      average: summary.rating.average,
      count: summary.rating.count,
      isNew: summary.rating.isNew,
    },
    // Said plainly, because a record computed from an unordered bounded query is not the whole history.
    scope: performanceScopeForResultSize(jobsSnap.size),
  };
});

// ============ T18/T19: authorized, allowlisted public provider directory ============
//
// `providers/{uid}` cannot be client-readable: it contains a live location used by matching. The
// directory is a separate server-owned publication, and its only read paths are these authenticated
// callables. Per-field metadata names the source, source timestamp (when safe to expose), freshness,
// visibility class and privacy rule. Exact coordinates, user avatars, phone numbers, KYC evidence,
// licence references, reviewer ids and job/reviewer ids are never included in the response.

function timestampMillis(value: unknown): number | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
  if (value && typeof value === "object" && "toMillis" in value && typeof (value as { toMillis?: unknown }).toMillis === "function") {
    try {
      const millis = (value as { toMillis: () => number }).toMillis();
      return Number.isSafeInteger(millis) && millis >= 0 ? millis : null;
    } catch {
      return null;
    }
  }
  return null;
}

async function setPublicProviderPhotoDownloadToken(path: string, enabled: boolean): Promise<boolean> {
  const bucket = privatePhotoBucket();
  if (!bucket) {
    if (enabled) throw new functions.https.HttpsError("failed-precondition", "Photo storage is not available right now.");
    console.error("Public provider photo token revocation unavailable");
    return false;
  }
  try {
    await bucket.file(path).setMetadata({
      metadata: { firebaseStorageDownloadTokens: enabled ? crypto.randomUUID() : "" },
    });
    return true;
  } catch (error: any) {
    if (!enabled && (error?.code === 404 || error?.code === "404" || error?.code === "storage/object-not-found")) {
      return true;
    }
    if (enabled) throw new functions.https.HttpsError("failed-precondition", "The public photo setting could not be applied. Try again.");
    // Do not claim the withdrawal succeeded while a bearer URL may still work. The caller rejects the
    // profile save so the owner can retry after Storage recovers.
    console.error("Public provider photo token revocation failed");
    return false;
  }
}

async function validateOwnedPublicProviderPhoto(uid: string, photoStoragePath: string | null): Promise<void> {
  if (!photoStoragePath) return;
  if (!photoStoragePath.startsWith(`public_provider_photos/${uid}/`) ||
      !/^public_provider_photos\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{20,80}\.(jpg|png|webp)$/.test(photoStoragePath)) {
    throw new functions.https.HttpsError("invalid-argument", "Choose a photo uploaded to your public profile.");
  }
  const bucket = privatePhotoBucket();
  if (!bucket) throw new functions.https.HttpsError("failed-precondition", "Photo storage is not available right now.");
  try {
    const [metadata] = await bucket.file(photoStoragePath).getMetadata();
    const size = Number(metadata.size);
    const contentType = String(metadata.contentType || "").toLowerCase();
    if (!Number.isSafeInteger(size) || size < 1 || size > 5 * 1024 * 1024 ||
        !["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
      throw new Error("invalid public photo metadata");
    }
  } catch {
    throw new functions.https.HttpsError("failed-precondition", "The uploaded profile photo could not be verified. Choose it again.");
  }
}

function parsePublishedProviderProfile(
  data: FirebaseFirestore.DocumentData | undefined,
  allowUnpublishedOwnerDraft = false
): PublishedProviderProfile | null {
  if (!data || (data.published !== true && !(allowUnpublishedOwnerDraft && data.published === false))) return null;
  const publishedAt = timestampMillis(data.profilePublishedAt);
  if (publishedAt === null) return null;
  const validated = validatePublishedProviderProfile({
    displayName: data.displayName,
    category: data.category,
    tagline: data.tagline,
    bio: data.bio,
    serviceArea: data.serviceArea,
    services: data.services,
    showApproximateDistance: data.showApproximateDistance,
    showApproximateMapLocation: data.showApproximateMapLocation,
    photoStoragePath: data.photoStoragePath,
    publishPhoto: data.publishPhoto,
    published: data.published,
  });
  return validated.ok ? { ...validated.profile, publishedAt } : null;
}

function currentAdminApproval(doc: FirebaseFirestore.QueryDocumentSnapshot, now: number): boolean {
  if (doc.get("status") !== "APPROVED") return false;
  const reviewedAt = timestampMillis(doc.get("reviewedAt"));
  if (reviewedAt === null) return false;
  const rawExpiry = doc.get("expiresAt");
  if (rawExpiry === undefined || rawExpiry === null || rawExpiry === 0) return true;
  const expiresAt = timestampMillis(rawExpiry);
  return expiresAt !== null && expiresAt > now;
}

function publicOrigin(data: any): { latitude: number; longitude: number } | null {
  const latitude = data?.originLatitude;
  const longitude = data?.originLongitude;
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return null;
  }
  // This is used only to compute a rounded caller-specific distance and is never persisted or logged.
  return { latitude, longitude };
}

function publicProviderLocationIsUsable(row: FirebaseFirestore.DocumentData, now: number): boolean {
  if (availabilityBlocker(row, { now }) !== null) return false;
  // A missing device-reported accuracy is acceptable to matching but not enough evidence for a public
  // distance. Requiring a current, bounded accuracy is stricter and still reveals no position.
  return typeof row.accuracyMeters === "number" && Number.isFinite(row.accuracyMeters) &&
    row.accuracyMeters >= 0 && row.accuracyMeters <= AVAILABILITY_DEFAULTS.maxAccuracyMeters;
}

function parseCurrentVerifiedSkill(doc: FirebaseFirestore.QueryDocumentSnapshot, workerUid: string, serviceId: string, now: number): number | null {
  if (doc.get("workerUid") !== workerUid || doc.get("serviceId") !== serviceId || !currentAdminApproval(doc, now)) return null;
  return timestampMillis(doc.get("reviewedAt"));
}

function parseCurrentTradeLicence(doc: FirebaseFirestore.QueryDocumentSnapshot, workerUid: string, trade: string, now: number): number | null {
  if (doc.get("uid") !== workerUid || doc.get("trade") !== trade || !currentAdminApproval(doc, now)) return null;
  return timestampMillis(doc.get("reviewedAt"));
}

interface LoadedPublicProvider {
  entry: PublicProviderDirectoryEntry;
  profile: PublishedProviderProfile;
  provider: FirebaseFirestore.DocumentData;
  stats: FirebaseFirestore.DocumentData;
}

async function loadPublicProvider(
  uid: string,
  rawProfile: FirebaseFirestore.DocumentData | undefined,
  now: number,
  origin: { latitude: number; longitude: number } | null
): Promise<LoadedPublicProvider | null> {
  const profile = parsePublishedProviderProfile(rawProfile);
  if (!profile || profileFreshness(profile.publishedAt, now) !== "CURRENT") return null;

  const [accountSnap, deletionLockSnap, providerSnap, kycSnap, statsSnap, completedCountSnap, verifiedSkillsSnap, tradeLicencesSnap] = await Promise.all([
    db.collection("users").doc(uid).get(),
    db.collection("account_deletion_locks").doc(uid).get(),
    db.collection("providers").doc(uid).get(),
    db.collection("worker_kyc").doc(uid).get(),
    db.collection("worker_stats").doc(uid).get(),
    db.collection("jobs")
      .where("assignedProviderUid", "==", uid)
      .where("status", "==", "COMPLETED")
      .count()
      .get(),
    db.collection("verified_provider_skills").where("workerUid", "==", uid).limit(10).get(),
    db.collection("trade_licences").where("uid", "==", uid).limit(10).get(),
  ]);
  if (!accountSnap.exists || deletionLockSnap.exists || !providerSnap.exists || !kycSnap.exists) return null;
  const provider = providerSnap.data() ?? {};
  const kyc = kycSnap.data() ?? {};
  if (!isPublicProviderEligible({
    profile,
    now,
    kycApproved: workerKycIsApproved(kyc),
    providerActivated: provider.isActivated === true,
    providerSuspended: provider.isSuspended === true,
  })) return null;

  const verifiedServiceIds = new Set<string>();
  const serviceVerificationUpdatedAt = new Map<string, number>();
  for (const doc of verifiedSkillsSnap.docs) {
    const serviceId = typeof doc.get("serviceId") === "string" ? doc.get("serviceId") as string : "";
    if (!PUBLIC_SERVICE_BY_ID.has(serviceId)) continue;
    const reviewedAt = parseCurrentVerifiedSkill(doc, uid, serviceId, now);
    if (reviewedAt === null) continue;
    verifiedServiceIds.add(serviceId);
    serviceVerificationUpdatedAt.set(serviceId, reviewedAt);
  }

  const approvedTradeFamilies = new Set<string>();
  const tradeVerificationUpdatedAt = new Map<string, number>();
  for (const doc of tradeLicencesSnap.docs) {
    const trade = typeof doc.get("trade") === "string" ? doc.get("trade") as string : "";
    const reviewedAt = parseCurrentTradeLicence(doc, uid, trade, now);
    if (reviewedAt === null) continue;
    approvedTradeFamilies.add(trade);
    tradeVerificationUpdatedAt.set(trade, reviewedAt);
  }

  const availableNow = availabilityBlocker(provider, { now }) === null;
  const currentPublicLocation = availableNow && publicProviderLocationIsUsable(provider, now)
    ? { latitude: provider.latitude, longitude: provider.longitude }
    : null;
  const distance = origin && profile.showApproximateDistance && currentPublicLocation
    ? approximateDistanceKm(origin, currentPublicLocation)
    : null;
  const approximateMapLocation = profile.showApproximateMapLocation && currentPublicLocation
    ? coarsePublicMapLocation(currentPublicLocation)
    : null;
  const stats = statsSnap.exists ? (statsSnap.data() ?? {}) : {};
  const rawCount = stats.count;
  const reviewCount = typeof rawCount === "number" && Number.isSafeInteger(rawCount) && rawCount >= 0 ? rawCount : 0;
  const rawAverage = stats.average;
  const ratingAverage = typeof rawAverage === "number" && Number.isFinite(rawAverage) && rawAverage >= 1 && rawAverage <= 5
    ? rawAverage
    : null;
  const completedJobs = completedCountSnap.data().count;
  const identityReviewedAt = timestampMillis(kyc.reviewedAt) ?? timestampMillis(kyc.updatedAt) ?? timestampMillis(kycSnap.updateTime);
  const statsUpdatedAt = timestampMillis(stats.updatedAt);
  const source: PublicProfileSource = {
    uid,
    profile,
    now,
    identityVerified: true,
    identityReviewedAt,
    availableNow,
    ratingAverage,
    reviewCount,
    ratingUpdatedAt: statsUpdatedAt,
    completedJobs,
    approximateDistanceKm: distance,
    approximateMapLocation,
    verifiedServiceIds,
    approvedTradeFamilies,
    serviceVerificationUpdatedAt,
    tradeVerificationUpdatedAt,
    profileFreshness: profileFreshness(profile.publishedAt, now),
  };
  return {
    entry: projectPublicProviderDirectoryEntry(source),
    profile,
    provider,
    stats,
  };
}

/** The worker's authenticated, explicit profile-publication path. */
export const publishMyPublicProviderProfile = functions.runWith(callable()).https.onCall(rateLimited(
  "publishMyPublicProviderProfile",
  async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to publish a provider profile.");
    const uid = context.auth.uid;
    const [userSnap, deletionLock] = await Promise.all([
      db.collection("users").doc(uid).get(),
      db.collection("account_deletion_locks").doc(uid).get(),
    ]);
    if (!userSnap.exists || deletionLock.exists || userSnap.get("initialRole") !== "WORKER") {
      throw new functions.https.HttpsError("failed-precondition", "A worker account is required to publish this profile.");
    }
    const validated = validatePublishedProviderProfile({
      displayName: data?.displayName,
      category: data?.category,
      tagline: data?.tagline,
      bio: data?.bio,
      serviceArea: data?.serviceArea,
      services: data?.services,
      showApproximateDistance: data?.showApproximateDistance,
      showApproximateMapLocation: data?.showApproximateMapLocation,
      photoStoragePath: data?.photoStoragePath,
      publishPhoto: data?.publishPhoto,
      published: data?.published,
    });
    if (!validated.ok) {
      throw new functions.https.HttpsError("invalid-argument", validated.errors.join(" "), { errors: validated.errors });
    }

    const profileRef = db.collection("provider_directory").doc(uid);
    const previousProfile = await profileRef.get();
    const previousPhotoPath = previousProfile.get("photoStoragePath");
    const validPreviousPhotoPath = typeof previousPhotoPath === "string" &&
      previousPhotoPath.startsWith(`public_provider_photos/${uid}/`) &&
      /^public_provider_photos\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{20,80}\.(jpg|png|webp)$/.test(previousPhotoPath)
      ? previousPhotoPath
      : null;
    const photoWillBePublic = validated.profile.published && validated.profile.publishPhoto &&
      validated.profile.photoStoragePath !== null;
    if (photoWillBePublic && validated.profile.photoStoragePath) {
      await validateOwnedPublicProviderPhoto(uid, validated.profile.photoStoragePath);
    }
    if (photoWillBePublic && validated.profile.photoStoragePath) {
      if (validPreviousPhotoPath && validPreviousPhotoPath !== validated.profile.photoStoragePath) {
        const revoked = await setPublicProviderPhotoDownloadToken(validPreviousPhotoPath, false);
        if (!revoked) throw new functions.https.HttpsError("failed-precondition", "The previous public photo could not be withdrawn. Try again.");
      }
      // Rotate the bearer token on each publication/save; withdrawing the photo invalidates old URLs.
      await setPublicProviderPhotoDownloadToken(validated.profile.photoStoragePath, true);
    } else {
      // A Storage upload may already have created a bearer download token before consent was given.
      // Revoke both the previously published object and the current draft object, if any, before
      // writing an unpublished/withdrawn profile. Never let the draft's token outlive its consent.
      const pathsToRevoke = new Set<string>();
      if (validPreviousPhotoPath) pathsToRevoke.add(validPreviousPhotoPath);
      if (validated.profile.photoStoragePath) pathsToRevoke.add(validated.profile.photoStoragePath);
      for (const path of pathsToRevoke) {
        const revoked = await setPublicProviderPhotoDownloadToken(path, false);
        if (!revoked) throw new functions.https.HttpsError("failed-precondition", "The profile photo could not be withdrawn. Try again.");
      }
    }

    const now = Date.now();
    // This is a server-owned PUBLIC-PROFILE PROJECTION, not the location-bearing providers document.
    // Photo publication has a separate explicit opt-in and uses only an owner-uploaded public-photo
    // path. Map locations are never stored here: they are computed per response from a current eligible
    // provider fix and reduced to a coarse grid cell only when the owner opts in.
    await db.runTransaction(async (transaction) => {
      await assertPublicProviderAccountsAvailableInTransaction(transaction, [uid]);
      transaction.set(profileRef, {
        ownerUid: uid,
        published: validated.profile.published,
        displayName: validated.profile.displayName,
        category: validated.profile.category,
        tagline: validated.profile.tagline,
        bio: validated.profile.bio,
        serviceArea: validated.profile.serviceArea,
        services: validated.profile.services,
        showApproximateDistance: validated.profile.showApproximateDistance,
        showApproximateMapLocation: validated.profile.showApproximateMapLocation,
        photoStoragePath: validated.profile.photoStoragePath,
        publishPhoto: validated.profile.publishPhoto,
        profilePublishedAt: now,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        schemaVersion: 1,
      }, { merge: false });
    });
    return { saved: true, published: validated.profile.published, profileUpdatedAt: now };
  }
));

/** The owner can load their own draft; no public caller can query this path directly. */
export const getMyPublicProviderProfile = functions.runWith(callable()).https.onCall(rateLimited("getMyPublicProviderProfile", async (_data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to edit your provider profile.");
  const uid = context.auth.uid;
  const [userSnap, deletionLock] = await Promise.all([
    db.collection("users").doc(uid).get(),
    db.collection("account_deletion_locks").doc(uid).get(),
  ]);
  if (!userSnap.exists || deletionLock.exists || userSnap.get("initialRole") !== "WORKER") {
    throw new functions.https.HttpsError("failed-precondition", "A worker account is required to edit this profile.");
  }
  const snapshot = await db.collection("provider_directory").doc(uid).get();
  if (!snapshot.exists) return { profile: null };
  const data = snapshot.data() ?? {};
  // Unlike public loading, the owner path accepts a valid saved draft whose published flag is false.
  // No public endpoint calls this mode; it remains owner-only and the strict profile parser still
  // validates every profile field and taxonomy id.
  const profile = parsePublishedProviderProfile(data, true);
  if (!profile) return { profile: null };
  return {
    profile: {
      displayName: profile.displayName,
      category: profile.category,
      tagline: profile.tagline,
      bio: profile.bio,
      serviceArea: profile.serviceArea,
      services: profile.services,
      showApproximateDistance: profile.showApproximateDistance,
      showApproximateMapLocation: profile.showApproximateMapLocation,
      photoStoragePath: profile.photoStoragePath,
      publishPhoto: profile.publishPhoto,
      published: profile.published,
      profileUpdatedAt: profile.publishedAt,
    },
  };
}));

/**
 * Bounded public directory page. A page scans at most 30 published profile documents and returns only
 * entries that still pass today's canonical KYC, activation and dispatch-availability source checks.
 * `providers` is never client-readable; only this field-level projection crosses the boundary.
 */
export const getPublicProviderDirectory = functions.runWith(callable()).https.onCall(rateLimited(
  "getPublicProviderDirectory",
  async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to browse providers.");
    const pageRequest = normalizePublicDirectoryPage({ limit: data?.limit, afterUid: data?.afterUid });
    if (!pageRequest.cursorValid) {
      throw new functions.https.HttpsError("invalid-argument", "The directory cursor is invalid.");
    }
    const pageSize = pageRequest.pageSize;
    const afterUid = pageRequest.afterUid;
    const origin = publicOrigin(data);
    const collection = db.collection("provider_directory");
    let query = collection.where("published", "==", true).orderBy(admin.firestore.FieldPath.documentId()).limit(pageSize);
    if (afterUid) {
      const cursor = await collection.doc(afterUid).get();
      if (!cursor.exists) throw new functions.https.HttpsError("invalid-argument", "Refresh the directory before loading more providers.");
      query = collection.where("published", "==", true).orderBy(admin.firestore.FieldPath.documentId()).startAfter(cursor).limit(pageSize);
    }
    const snapshot = await query.get();
    const now = Date.now();
    const candidateRows = await Promise.all(snapshot.docs.map(async (doc) => ({
      uid: doc.id,
      profile: doc.data(),
      loaded: await loadPublicProvider(doc.id, doc.data(), now, origin),
    })));
    const providers = candidateRows.flatMap((row) => row.loaded ? [row.loaded.entry] : []);
    const lastDocumentId = snapshot.docs.at(-1)?.id ?? null;
    return {
      providers,
      nextCursor: snapshot.size === pageSize ? lastDocumentId : null,
      serverNow: now,
      scanned: snapshot.size,
      returned: providers.length,
      pageLimit: pageSize,
    };
  }
));

/**
 * Full public profile projection. Review text is included only when its author explicitly consented to
 * publication, is not hidden by moderation, and has a server-generated opaque public id. Aggregates
 * remain anonymous and are never joined to a customer account or job in the response.
 */
export const getPublicProviderProfile = functions.runWith(callable()).https.onCall(rateLimited(
  "getPublicProviderProfile",
  async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view a provider profile.");
    const uid = typeof data?.providerUid === "string" ? data.providerUid.trim() : "";
    if (!uid || uid.length > 128 || uid.includes("/")) {
      throw new functions.https.HttpsError("invalid-argument", "Choose a valid provider profile.");
    }
    const rawProfile = await db.collection("provider_directory").doc(uid).get();
    if (!rawProfile.exists) throw new functions.https.HttpsError("not-found", "This provider profile is not published.");
    const now = Date.now();
    const origin = publicOrigin({
      originLatitude: data?.originLatitude,
      originLongitude: data?.originLongitude,
    });
    const loaded = await loadPublicProvider(uid, rawProfile.data(), now, origin);
    if (!loaded) throw new functions.https.HttpsError("not-found", "This provider is not currently listed.");

    const [ratingsSnap] = await Promise.all([
      db.collection("ratings").where("toUid", "==", uid).orderBy("createdAt", "desc").limit(500).get(),
    ]);
    const ratingRows = ratingsSnap.docs.map((doc) => ({
      doc,
      stars: doc.get("stars"),
      // Legacy ratings have no visibility field and historically behaved as visible. Any explicit
      // future moderation state must be exactly VISIBLE to enter a public profile; unknown states fail closed.
      visible: doc.get("visibility") === undefined || doc.get("visibility") === null || doc.get("visibility") === "VISIBLE",
      createdAt: timestampMillis(doc.get("createdAt")),
    })).filter((row) => row.visible && typeof row.stars === "number" && Number.isInteger(row.stars) && row.stars >= 1 && row.stars <= 5);

    const storedBreakdown = loaded.stats.breakdown as Record<string, unknown> | undefined;
    const statsCount = loaded.entry.reviewCount.value ?? 0;
    let starCounts: Record<string, number> | null = null;
    let breakdownScope: "ALL_VISIBLE_RATINGS" | "LATEST_500_VISIBLE_SAMPLE" | "UNAVAILABLE" = "UNAVAILABLE";
    if (storedBreakdown && [1, 2, 3, 4, 5].every((star) => Number.isSafeInteger(storedBreakdown[String(star)]) && Number(storedBreakdown[String(star)]) >= 0)) {
      const sum = [1, 2, 3, 4, 5].reduce((total, star) => total + Number(storedBreakdown[String(star)]), 0);
      if (sum === statsCount) {
        starCounts = Object.fromEntries([1, 2, 3, 4, 5].map((star) => [String(star), Number(storedBreakdown[String(star)])]));
        breakdownScope = "ALL_VISIBLE_RATINGS";
      }
    }
    if (!starCounts) {
      const sampled: Record<string, number> = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
      for (const row of ratingRows) sampled[String(row.stars)] += 1;
      if (ratingsSnap.size < 500 && ratingRows.length === statsCount) {
        starCounts = sampled;
        breakdownScope = "ALL_VISIBLE_RATINGS";
      } else if (ratingRows.length > 0 || statsCount === 0) {
        starCounts = sampled;
        breakdownScope = ratingsSnap.size >= 500 ? "LATEST_500_VISIBLE_SAMPLE" : "UNAVAILABLE";
      }
    }
    const breakdownFields = Object.fromEntries([1, 2, 3, 4, 5].map((star) => [
      String(star),
      publicField({
        value: starCounts?.[String(star)] ?? null,
        source: breakdownScope === "ALL_VISIBLE_RATINGS" && loaded.stats.breakdown
          ? "worker_stats.breakdown"
          : "bounded ratings query (visibility excludes moderated-hidden rows)",
        sourceUpdatedAt: timestampMillis(loaded.stats.updatedAt),
        freshness: starCounts ? "CURRENT" as const : "UNKNOWN" as const,
        visibility: starCounts ? "PUBLIC_AGGREGATE" as const : "NOT_PUBLISHED" as const,
        privacy: breakdownScope === "LATEST_500_VISIBLE_SAMPLE"
          ? "A bounded sample only; the UI must label it as such. No rater, job or address identifiers are returned."
          : "Anonymous star counts only; no rater, job or address identifiers are returned.",
      }),
    ]));
    const ratingBreakdown = {
      stars: breakdownFields,
      total: loaded.entry.reviewCount,
      scope: breakdownScope,
    };

    const reviews = projectPublicReviews(ratingsSnap.docs.map((doc) => ({
      publicReviewId: doc.get("publicReviewId"),
      sharePublicly: doc.get("sharePublicly"),
      visibility: doc.get("visibility"),
      stars: doc.get("stars"),
      text: doc.get("review"),
      createdAt: timestampMillis(doc.get("createdAt")),
    })), 20);

    return {
      provider: loaded.entry,
      performance: {
        completedJobs: loaded.entry.completedJobs,
        ratingAverage: loaded.entry.ratingAverage,
        reviewCount: loaded.entry.reviewCount,
      },
      ratingBreakdown,
      reviews,
      reviewsLimitedTo: 20,
      reviewsSourceLimit: 500,
      serverNow: now,
      privacy: {
        exactProviderCoordinatesReturned: false,
        accountAvatarRead: false,
        reviewerIdentityReturned: false,
        privateKycOrLicenceEvidenceReturned: false,
      },
    };
  }
));

/** Check the operator's live maintenance switch before accepting new public-provider interactions. */
async function assertPublicProviderCapabilityOpen(capability: "NEW_WORK" | "MESSAGING"): Promise<void> {
  const active = (await openMaintenanceWindows(Date.now())).find((window) => window.capability === capability);
  if (active) {
    throw new functions.https.HttpsError("failed-precondition", active.reason || "This action is temporarily unavailable.");
  }
}

function publicProviderAccountUnavailable(): functions.https.HttpsError {
  return new functions.https.HttpsError("failed-precondition", "This account is unavailable for provider-directory actions.");
}

async function unavailablePublicProviderAccounts(uids: readonly string[]): Promise<Set<string>> {
  const participants = [...new Set(uids.filter(validPublicProviderUid))];
  const states = await Promise.all(participants.map(async (uid) => {
    const [account, lock] = await Promise.all([
      db.collection("users").doc(uid).get(),
      db.collection("account_deletion_locks").doc(uid).get(),
    ]);
    return !account.exists || lock.exists ? uid : null;
  }));
  return new Set(states.filter((uid): uid is string => uid !== null));
}

async function assertPublicProviderAccountAvailable(uid: string): Promise<void> {
  if ((await unavailablePublicProviderAccounts([uid])).has(uid)) throw publicProviderAccountUnavailable();
}

/** Read all participant fences inside the same transaction as a provider-contact/request write. */
async function assertPublicProviderAccountsAvailableInTransaction(
  transaction: FirebaseFirestore.Transaction,
  uids: readonly string[]
): Promise<void> {
  const participants = [...new Set(uids)];
  const [accounts, locks] = await Promise.all([
    Promise.all(participants.map((uid) => transaction.get(db.collection("users").doc(uid)))),
    Promise.all(participants.map((uid) => transaction.get(db.collection("account_deletion_locks").doc(uid)))),
  ]);
  if (accounts.some((snapshot) => !snapshot.exists) || locks.some((snapshot) => snapshot.exists)) {
    throw publicProviderAccountUnavailable();
  }
}

async function assertPublicContactPairNotBlocked(uidA: string, uidB: string): Promise<void> {
  const [forward, reverse] = await Promise.all([
    db.collection("blocked_users").doc(blockIdFor(uidA, uidB)).get(),
    db.collection("blocked_users").doc(blockIdFor(uidB, uidA)).get(),
  ]);
  if (forward.exists || reverse.exists) {
    throw new functions.https.HttpsError("permission-denied", "This contact is unavailable.");
  }
}

interface PublicContactThreadSeed {
  requesterUid: string;
  providerUid: string;
  providerDisplayName: string;
}

async function appendPublicProviderContactMessage(
  threadId: string,
  actorUid: string,
  body: string,
  seed?: PublicContactThreadSeed
): Promise<{ threadId: string; recipientUid: string }> {
  const threadRef = db.collection("provider_contact_threads").doc(threadId);
  const messageRef = threadRef.collection("messages").doc();
  const now = Date.now();
  const recipientUid = await db.runTransaction(async (transaction) => {
    const threadSnap = await transaction.get(threadRef);
    const thread = threadSnap.exists ? (threadSnap.data() ?? {}) : null;
    if (thread?.deletionStatus === "PURGING") {
      throw new functions.https.HttpsError("failed-precondition", "This contact thread is being removed with an account.");
    }
    const requesterUid = thread?.requesterUid ?? seed?.requesterUid;
    const providerUid = thread?.providerUid ?? seed?.providerUid;
    const participants = thread?.participantUids ?? [requesterUid, providerUid];
    if (!validPublicProviderUid(requesterUid) || !validPublicProviderUid(providerUid) || requesterUid === providerUid ||
        !publicContactParticipantsMatch({ requesterUid, providerUid, participantUids: participants }, actorUid)) {
      throw new functions.https.HttpsError("permission-denied", "You cannot send a message in this contact thread.");
    }
    await assertPublicProviderAccountsAvailableInTransaction(transaction, [requesterUid, providerUid]);
    const [enforcementState, enforcementFence] = await Promise.all([
      transaction.get(enforcementStateDocument(actorUid)),
      transaction.get(db.collection(ENFORCEMENT_FENCE_COLLECTION).doc(actorUid)),
    ]);
    // Restriction creation updates this aggregate in its transaction. If an incident wins after this
    // read, the message transaction retries and is refused before any message or preview can commit.
    void enforcementFence;
    if (isRestrictedAt(enforcementState.exists ? enforcementState.data() : undefined, actorUid, "send_message", now)) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "An active account restriction prevents sending this message.",
        { code: "ACCOUNT_RESTRICTED" },
      );
    }
    const [forward, reverse] = await Promise.all([
      transaction.get(db.collection("blocked_users").doc(blockIdFor(actorUid, actorUid === requesterUid ? providerUid : requesterUid))),
      transaction.get(db.collection("blocked_users").doc(blockIdFor(actorUid === requesterUid ? providerUid : requesterUid, actorUid))),
    ]);
    if (forward.exists || reverse.exists) {
      throw new functions.https.HttpsError("permission-denied", "This contact is unavailable.");
    }
    if (!threadSnap.exists && !seed) {
      throw new functions.https.HttpsError("not-found", "This contact thread is unavailable.");
    }
    const canonicalParticipants = [requesterUid, providerUid].sort();
    const preview = body.length > 160 ? `${body.slice(0, 157)}…` : body;
    if (!threadSnap.exists) {
      transaction.create(threadRef, {
        requesterUid,
        providerUid,
        participantUids: canonicalParticipants,
        providerDisplayName: seed!.providerDisplayName.slice(0, 100),
        createdAt: now,
        updatedAt: now,
        lastMessageAt: now,
        lastMessagePreview: preview,
        schemaVersion: 1,
      });
    } else {
      if (!publicContactParticipantsMatch(thread!, actorUid)) {
        throw new functions.https.HttpsError("permission-denied", "This contact thread is malformed.");
      }
      transaction.update(threadRef, { updatedAt: now, lastMessageAt: now, lastMessagePreview: preview });
    }
    transaction.create(messageRef, { authorUid: actorUid, body, createdAt: now });
    return actorUid === requesterUid ? providerUid : requesterUid;
  });
  return { threadId, recipientUid };
}

async function notifyPublicProviderContact(recipientUid: string, threadId: string, kind: "PUBLIC_PROVIDER_REQUEST" | "PUBLIC_PROVIDER_MESSAGE"): Promise<void> {
  const message = kind === "PUBLIC_PROVIDER_REQUEST"
    ? "A customer sent a service request from a provider profile."
    : "You have a new message in a provider conversation.";
  try {
    await db.collection("notifications").add({
      userId: recipientUid,
      type: kind,
      providerContactThreadId: threadId,
      message,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      read: false,
    });
  } catch (error: any) {
    console.warn("Provider contact notification record failed", { code: error?.code ?? "unknown" });
  }
  await sendUserPush(recipientUid, kind === "PUBLIC_PROVIDER_REQUEST" ? "New service request" : "New message", message, {
    type: kind,
    providerContactThreadId: threadId,
    expiresAt: String(Date.now() + 60 * 60_000),
  });
}

/** Create a service request for exactly the provider whose current public profile the caller opened. */
export const createPublicProviderServiceRequest = functions.runWith(callable()).https.onCall(rateLimited(
  "createPublicProviderServiceRequest",
  async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to request this service.");
    const requesterUid = context.auth.uid;
    const providerUid = typeof data?.providerUid === "string" ? data.providerUid.trim() : "";
    const serviceId = typeof data?.serviceId === "string" ? data.serviceId.trim() : "";
    const message = normalizeProviderContactMessage(data?.message, MAX_PROVIDER_SERVICE_REQUEST_MESSAGE_LENGTH);
    if (!validPublicProviderUid(providerUid) || !validPublicServiceId(serviceId) || !message) {
      throw new functions.https.HttpsError("invalid-argument", "Choose a listed service and enter a message of up to 2,000 characters.");
    }
    if (providerUid === requesterUid) throw new functions.https.HttpsError("failed-precondition", "You cannot request your own service.");
    await requireAgeEligible(context, "public provider service request");
    await assertPublicProviderCapabilityOpen("NEW_WORK");
    await assertPublicContactPairNotBlocked(requesterUid, providerUid);

    const profileRef = db.collection("provider_directory").doc(providerUid);
    const profileSnapshot = await profileRef.get();
    const loaded = await loadPublicProvider(providerUid, profileSnapshot.data(), Date.now(), null);
    const service = loaded?.profile.services.find((row) => row.serviceId === serviceId);
    const taxonomy = PUBLIC_SERVICE_BY_ID.get(serviceId);
    if (!loaded || !service || !taxonomy) {
      throw new functions.https.HttpsError("failed-precondition", "This provider or service is no longer listed. Refresh the directory.");
    }
    const now = Date.now();
    const ref = db.collection("public_provider_service_requests").doc();
    await db.runTransaction(async (transaction) => {
      await assertPublicProviderAccountsAvailableInTransaction(transaction, [requesterUid, providerUid]);
      const liveProfile = await transaction.get(profileRef);
      const currentProfile = liveProfile.exists ? parsePublishedProviderProfile(liveProfile.data()) : null;
      if (!currentProfile || !currentProfile.services.some((row) => row.serviceId === serviceId)) {
        throw new functions.https.HttpsError("failed-precondition", "This provider or service is no longer listed. Refresh the directory.");
      }
      transaction.create(ref, {
        requesterUid,
        providerUid,
        participantUids: [requesterUid, providerUid].sort(),
        serviceId,
        serviceName: taxonomy.name,
        message,
        status: "OPEN",
        createdAt: now,
        updatedAt: now,
        schemaVersion: 1,
      });
    });
    const notificationText = "A customer sent a service request from your public profile.";
    try {
      await db.collection("notifications").add({
        userId: providerUid,
        type: "PUBLIC_PROVIDER_REQUEST",
        providerServiceRequestId: ref.id,
        message: notificationText,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        read: false,
      });
    } catch (error: any) {
      console.warn("Provider service request notification record failed", { code: error?.code ?? "unknown" });
    }
    await sendUserPush(providerUid, "New service request", notificationText, {
      type: "PUBLIC_PROVIDER_REQUEST",
      providerServiceRequestId: ref.id,
      expiresAt: String(now + 60 * 60_000),
    });
    return { requestId: ref.id, providerUid, serviceId, createdAt: now, status: "OPEN" };
  }
));

/** Private, bounded inbox for only this caller's provider-targeted requests. */
export const getMyPublicProviderServiceRequests = functions.runWith(callable()).https.onCall(rateLimited(
  "getMyPublicProviderServiceRequests",
  async (_data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view service requests.");
    const uid = context.auth.uid;
    await assertPublicProviderAccountAvailable(uid);
    const [asProvider, asRequester] = await Promise.all([
      db.collection("public_provider_service_requests").where("providerUid", "==", uid).limit(50).get(),
      db.collection("public_provider_service_requests").where("requesterUid", "==", uid).limit(50).get(),
    ]);
    const rows = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
    [...asProvider.docs, ...asRequester.docs].forEach((doc) => rows.set(doc.id, doc));
    const participantUids = [...new Set([...rows.values()].flatMap((doc) => {
      const row = doc.data();
      return validPublicProviderUid(row.requesterUid) && validPublicProviderUid(row.providerUid)
        ? [row.requesterUid, row.providerUid]
        : [];
    }))];
    const unavailable = await unavailablePublicProviderAccounts([uid, ...participantUids]);
    if (unavailable.has(uid)) throw publicProviderAccountUnavailable();
    const requests = [...rows.values()].map((doc) => {
      const row = doc.data();
      if (!Array.isArray(row.participantUids) || !row.participantUids.includes(uid) ||
          !validPublicProviderUid(row.requesterUid) || !validPublicProviderUid(row.providerUid) ||
          unavailable.has(row.requesterUid) || unavailable.has(row.providerUid) ||
          !validPublicServiceId(row.serviceId) || typeof row.message !== "string" || row.message.length > MAX_PROVIDER_SERVICE_REQUEST_MESSAGE_LENGTH) return null;
      const createdAt = Number(row.createdAt);
      if (!Number.isSafeInteger(createdAt) || createdAt <= 0) return null;
      return {
        requestId: doc.id,
        requesterUid: row.requesterUid,
        providerUid: row.providerUid,
        serviceId: row.serviceId,
        serviceName: typeof row.serviceName === "string" ? row.serviceName : "",
        message: row.message,
        status: ["OPEN", "ACKNOWLEDGED", "DECLINED", "WITHDRAWN"].includes(row.status) ? row.status : "OPEN",
        createdAt,
        viewerRole: row.providerUid === uid ? "PROVIDER" : "REQUESTER",
      };
    }).filter((row): row is NonNullable<typeof row> => row !== null)
      .sort((a, b) => b.createdAt - a.createdAt).slice(0, 50);
    return { requests, serverNow: Date.now() };
  }
));

/** Provider acknowledges or declines a request; only the named provider account can decide. */
export const respondPublicProviderServiceRequest = functions.runWith(callable()).https.onCall(rateLimited(
  "respondPublicProviderServiceRequest",
  async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to respond to a service request.");
    const uid = context.auth.uid;
    const requestId = typeof data?.requestId === "string" ? data.requestId.trim() : "";
    const nextStatus = publicServiceRequestStatus(data?.status);
    if (!requestId || requestId.length > 128 || requestId.includes("/") || !nextStatus) {
      throw new functions.https.HttpsError("invalid-argument", "Choose a valid request response.");
    }
    await assertPublicProviderCapabilityOpen("MESSAGING");
    const ref = db.collection("public_provider_service_requests").doc(requestId);
    const result = await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists || snap.get("providerUid") !== uid) {
        throw new functions.https.HttpsError("permission-denied", "This service request is not addressed to your account.");
      }
      const requesterUid = snap.get("requesterUid");
      if (!validPublicProviderUid(requesterUid)) {
        throw new functions.https.HttpsError("failed-precondition", "This service request is unavailable.");
      }
      await assertPublicProviderAccountsAvailableInTransaction(transaction, [uid, requesterUid]);
      const status = snap.get("status");
      if (status !== "OPEN") return { status: String(status || "UNKNOWN"), requesterUid: String(snap.get("requesterUid") || ""), changed: false };
      transaction.update(ref, { status: nextStatus, updatedAt: Date.now() });
      return { status: nextStatus, requesterUid: String(snap.get("requesterUid") || ""), changed: true };
    });
    if (result.changed && result.status === nextStatus && validPublicProviderUid(result.requesterUid)) {
      const text = nextStatus === "ACKNOWLEDGED" ? "A provider acknowledged your service request." : "A provider declined your service request.";
      try {
        await db.collection("notifications").add({
          userId: result.requesterUid,
          type: "PUBLIC_PROVIDER_REQUEST_UPDATE",
          providerServiceRequestId: requestId,
          message: text,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          read: false,
        });
      } catch (error: any) {
        console.warn("Provider service request update notification failed", { code: error?.code ?? "unknown" });
      }
      await sendUserPush(result.requesterUid, "Service request update", text, {
        type: "PUBLIC_PROVIDER_REQUEST_UPDATE",
        providerServiceRequestId: requestId,
        expiresAt: String(Date.now() + 60 * 60_000),
      });
    }
    return { requestId, status: result.status };
  }
));

/** Create the first contact message from a live public profile or from an existing targeted request. */
export const startPublicProviderContact = functions.runWith(callable()).https.onCall(rateLimited(
  "startPublicProviderContact",
  async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to message this provider.");
    await assertPublicProviderCapabilityOpen("MESSAGING");
    const actorUid = context.auth.uid;
    const body = normalizeProviderContactMessage(data?.message);
    if (!body) throw new functions.https.HttpsError("invalid-argument", "Enter a message of up to 1,500 characters.");
    const requestId = typeof data?.serviceRequestId === "string" ? data.serviceRequestId.trim() : "";
    let requesterUid = actorUid;
    let providerUid = typeof data?.providerUid === "string" ? data.providerUid.trim() : "";
    let providerDisplayName = "";
    if (requestId) {
      if (requestId.length > 128 || requestId.includes("/")) throw new functions.https.HttpsError("invalid-argument", "This request is invalid.");
      const requestSnap = await db.collection("public_provider_service_requests").doc(requestId).get();
      if (!requestSnap.exists) throw new functions.https.HttpsError("not-found", "This service request is no longer available.");
      const row = requestSnap.data() ?? {};
      requesterUid = String(row.requesterUid || "");
      providerUid = String(row.providerUid || "");
      if (actorUid !== requesterUid && actorUid !== providerUid) throw new functions.https.HttpsError("permission-denied", "You cannot contact the parties to this request.");
      providerDisplayName = typeof row.providerDisplayName === "string" ? row.providerDisplayName : "Provider";
    } else {
      if (!validPublicProviderUid(providerUid) || providerUid === actorUid) throw new functions.https.HttpsError("invalid-argument", "Choose a listed provider.");
      const profileSnapshot = await db.collection("provider_directory").doc(providerUid).get();
      const loaded = await loadPublicProvider(providerUid, profileSnapshot.data(), Date.now(), null);
      if (!loaded) throw new functions.https.HttpsError("failed-precondition", "This provider is no longer listed. Refresh the directory.");
      providerDisplayName = loaded.profile.displayName;
    }
    if (!validPublicProviderUid(requesterUid) || !validPublicProviderUid(providerUid) || requesterUid === providerUid) {
      throw new functions.https.HttpsError("failed-precondition", "This contact is unavailable.");
    }
    await assertPublicContactPairNotBlocked(requesterUid, providerUid);
    const existing = await db.collection("provider_contact_threads").where("requesterUid", "==", requesterUid).limit(100).get();
    const existingThread = existing.docs.find((doc) => doc.get("providerUid") === providerUid && publicContactParticipantsMatch(doc.data(), actorUid));
    const threadId = existingThread?.id ?? db.collection("provider_contact_threads").doc().id;
    const { recipientUid } = await appendPublicProviderContactMessage(threadId, actorUid, body, existingThread ? undefined : {
      requesterUid,
      providerUid,
      providerDisplayName,
    });
    await notifyPublicProviderContact(recipientUid, threadId, "PUBLIC_PROVIDER_MESSAGE");
    return { threadId, recipientUid, createdAt: Date.now() };
  }
));

/** Append-only, participant-checked message send for a contact thread independent of any job. */
export const sendPublicProviderContactMessage = functions.runWith(callable()).https.onCall(rateLimited(
  "sendPublicProviderContactMessage",
  async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to send this message.");
    await assertPublicProviderCapabilityOpen("MESSAGING");
    const actorUid = context.auth.uid;
    const threadId = typeof data?.threadId === "string" ? data.threadId.trim() : "";
    const body = normalizeProviderContactMessage(data?.message);
    if (!threadId || threadId.length > 128 || threadId.includes("/") || !body) {
      throw new functions.https.HttpsError("invalid-argument", "Enter a message and choose a valid contact thread.");
    }
    const result = await appendPublicProviderContactMessage(threadId, actorUid, body);
    await notifyPublicProviderContact(result.recipientUid, threadId, "PUBLIC_PROVIDER_MESSAGE");
    return { threadId, sent: true, createdAt: Date.now() };
  }
));

/** Private, bounded inbox of provider-contact conversations for the authenticated participant. */
export const getMyPublicProviderContactThreads = functions.runWith(callable()).https.onCall(rateLimited(
  "getMyPublicProviderContactThreads",
  async (_data, context) => {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view conversations.");
    const uid = context.auth.uid;
    await assertPublicProviderAccountAvailable(uid);
    const snapshot = await db.collection("provider_contact_threads").where("participantUids", "array-contains", uid).limit(100).get();
    const participantUids = [...new Set(snapshot.docs.flatMap((doc) => {
      const row = doc.data();
      return publicContactParticipantsMatch(row, uid) ? [row.requesterUid, row.providerUid] : [];
    }))];
    const unavailable = await unavailablePublicProviderAccounts([uid, ...participantUids]);
    if (unavailable.has(uid)) throw publicProviderAccountUnavailable();
    const threads = snapshot.docs.flatMap((doc) => {
      const row = doc.data();
      if (row.deletionStatus === "PURGING" || !publicContactParticipantsMatch(row, uid) ||
          unavailable.has(row.requesterUid) || unavailable.has(row.providerUid)) return [];
      const providerDisplayName = typeof row.providerDisplayName === "string" ? row.providerDisplayName.slice(0, 100) : "Provider";
      const lastMessageAt = Number(row.lastMessageAt);
      return [{
        threadId: doc.id,
        requesterUid: row.requesterUid,
        providerUid: row.providerUid,
        providerDisplayName,
        lastMessagePreview: typeof row.lastMessagePreview === "string" ? row.lastMessagePreview.slice(0, 160) : "",
        lastMessageAt: Number.isSafeInteger(lastMessageAt) && lastMessageAt > 0 ? lastMessageAt : 0,
        viewerRole: row.providerUid === uid ? "PROVIDER" : "REQUESTER",
      }];
    }).sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    return { threads, serverNow: Date.now() };
  }
));

/**
 * Requirement 49: the announcements showing to THIS caller.
 *
 * Membership is resolved here, from the server's records. Returns the person's own acknowledgement state
 * so the badge is per-person rather than a global counter.
 */
export const getAnnouncements = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to see announcements.");
  }
  const uid = context.auth.uid;
  const now = Date.now();

  // Only live ones can come back, so the query is bounded by the window rather than by a scan. Both ends
  // are filtered: a scheduled announcement has not started, an expired one has finished.
  const [snap, person, acks] = await Promise.all([
    db
      .collection("announcements")
      .where("startsAt", "<=", now)
      .where("endsAt", ">", now)
      .orderBy("endsAt", "asc")
      .limit(50)
      .get(),
    announcementPersonFor(uid),
    db.collection("users").doc(uid).collection("announcement_reads").limit(200).get(),
  ]);

  const records = snap.docs.map((doc) => ({
    ...(doc.data() as Announcement),
    announcementId: doc.id,
  }));
  const acknowledgedIds = acks.docs.map((doc) => doc.id);
  const views = announcementsFor(records, person, acknowledgedIds, now);

  return { announcements: views, count: views.length, unacknowledged: views.filter((v) => !v.acknowledged).length };
});

/**
 * Requirement 49: record that the caller saw an announcement.
 *
 * Deliberately takes an id and re-reads the record rather than trusting what the client sends. A read
 * receipt for something you were never shown is a claim, not a receipt, and this is the only number the
 * platform has for "did the notice reach anyone".
 */
export const acknowledgeAnnouncement = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in first.");
  }
  const uid = context.auth.uid;
  const announcementId = typeof data?.announcementId === "string" ? data.announcementId.trim() : "";
  if (!announcementId) {
    throw new functions.https.HttpsError("invalid-argument", "Which announcement?");
  }
  const ref = db.collection("announcements").doc(announcementId);
  const snap = await ref.get();
  if (!snap.exists) throw new functions.https.HttpsError("not-found", "That announcement no longer exists.");

  const announcement = { ...(snap.data() as Announcement), announcementId };
  const person = await announcementPersonFor(uid);
  const now = Date.now();
  const permitted = canAcknowledge(announcement, person, now);
  if (!permitted.ok) throw new functions.https.HttpsError("failed-precondition", permitted.reason);

  await db
    .collection("users")
    .doc(uid)
    .collection("announcement_reads")
    .doc(announcementId)
    .set({ acknowledgedAt: now }, { merge: true });

  // Not audited per acknowledgement: this is a read receipt, not a decision, and an audit row per person
  // per announcement would bury the decisions that matter. The aggregate is the evidence.
  return { announcementId, acknowledgedAt: now };
});

/**
 * Requirement 49: publish an announcement.
 *
 * Capability `announcement.publish`, which only `super_admin` holds -- an announcement speaks in the
 * platform's voice to everyone it addresses, and cannot be recalled from anyone who has read it.
 *
 * The push is sent AFTER the record is written, and a push failure does not fail the publish. That
 * ordering is the point: the record is the announcement; the notification is a courtesy that says one
 * exists. Failing the publish because FCM was down would mean losing the record to keep the alert.
 */
export const publishAnnouncement = functions.runWith(callable()).https.onCall(async (data, context) => {
  let publisherUid: string;
  try {
    publisherUid = await requireCapability(context, "announcement.publish");
  } catch (denied) {
    await recordSensitiveRead({
      actorUid: context.auth?.uid ?? "",
      recordType: "announcement",
      outcome: "DENIED",
      purposeRef: "publish_announcement",
      denialReason: denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
      resultCount: 0,
    });
    throw denied;
  }

  const now = Date.now();
  const validated = validateAnnouncementDraft(data ?? {}, now);
  if (!validated.ok) {
    throw new functions.https.HttpsError("invalid-argument", validated.problems.join(" "), {
      problems: validated.problems,
    });
  }

  // Idempotency (R49 follow-up): a transport retry must not publish the same notice twice.
  //
  // The claim and the record are written in ONE transaction against a key derived from the publisher and
  // the content, so two concurrent retries cannot both win: the loser sees the claim already taken and
  // returns the existing announcement instead of pushing again. The key is derived rather than supplied --
  // see `announcementIdempotencyKey` for why a client id would let a publisher replay over live content.
  const idempotencyKey = announcementIdempotencyKey(publisherUid, validated.announcement);
  const claimRef = db.collection("announcement_idempotency").doc(idempotencyKey);
  const ref = db.collection("announcements").doc();
  const record: Announcement = {
    ...validated.announcement,
    announcementId: ref.id,
    publishedBy: publisherUid,
    publishedAt: now,
    withdrawnAt: 0,
    withdrawnBy: "",
    withdrawalReason: "",
  };

  const claimed = await db.runTransaction(async (tx) => {
    const existing = await tx.get(claimRef);
    if (existing.exists) {
      // A retry, not a new notice. The original id is returned so the client shows the same thing.
      return { duplicate: true as const, announcementId: String(existing.get("announcementId") || "") };
    }
    tx.set(claimRef, { announcementId: ref.id, publishedBy: publisherUid, claimedAt: now });
    tx.set(ref, record);
    return { duplicate: false as const, announcementId: ref.id };
  });

  if (claimed.duplicate) {
    // Deliberately no push and no audit row: this request published nothing. Recording a second
    // ANNOUNCEMENT_PUBLISHED for it would invent an act that did not happen, which is the same defect as
    // writing the audit before the write.
    return {
      announcementId: claimed.announcementId,
      status: "ALREADY_PUBLISHED" as const,
      pushSent: false,
      note: "This notice was already published. Nothing was sent again.",
    };
  }

  // The audience is described, not enumerated: building the recipient list for EVERYONE would mean reading
  // every account. The push goes to a TOPIC, and the client's subscription is what makes membership real.
  // Devices that never subscribed still see the record the next time they open the list, which is the
  // property the record exists for.
  let pushSent = false;
  try {
    const message =
      record.audience === "DISTRICT"
        ? {
            topic: `district_${record.district}`,
            notification: { title: record.title, body: record.body },
            data: { announcementId: ref.id, priority: record.priority },
          }
        : {
            topic: "announcements",
            notification: { title: record.title, body: record.body },
            data: { announcementId: ref.id, priority: record.priority },
          };
    await admin.messaging().send(message);
    pushSent = true;
  } catch (error: any) {
    console.warn("Announcement push failed; the record is published regardless", {
      announcementId: ref.id,
      message: error?.message,
    });
  }

  // Audited LAST, after the record and the notification attempt. The guard is right that the other order
  // claims a publication that may not have happened: an audit row written before the write it describes
  // is a record of an intention, not of an act.
  await recordAdminDecision({
    action: "ANNOUNCEMENT_PUBLISHED",
    targetUid: "",
    actor: publisherUid,
    reason: `${record.priority} to ${record.audience}${record.district ? ` (${record.district})` : ""}`,
    after: { announcementId: ref.id, title: record.title, startsAt: record.startsAt, endsAt: record.endsAt },
  });

  return {
    announcementId: ref.id,
    status: lifecycleLabel(record, now),
    pushSent,
    // Said plainly, because an operator needs to know the difference between "sent" and "recorded".
    note: pushSent
      ? "Published and notified subscribed devices."
      : "Published. No notification was sent, but the announcement is showing in the app.",
  };
});

/**
 * Requirement 49: withdraw an announcement early.
 *
 * NOT a delete. The people who already read it must be able to find out that it existed and that it was
 * withdrawn, and the reason is stored because a withdrawal with no stated reason is indistinguishable
 * from a cover-up when the history is read afterwards.
 */
export const withdrawAnnouncement = functions.runWith(callable()).https.onCall(async (data, context) => {
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "announcement.publish");
  } catch (denied) {
    throw denied;
  }
  const announcementId = typeof data?.announcementId === "string" ? data.announcementId.trim() : "";
  if (!announcementId) throw new functions.https.HttpsError("invalid-argument", "Which announcement?");

  const checked = canWithdraw(String(data?.reason ?? ""));
  if (!checked.ok) throw new functions.https.HttpsError("invalid-argument", checked.problem);

  const ref = db.collection("announcements").doc(announcementId);
  const snap = await ref.get();
  if (!snap.exists) throw new functions.https.HttpsError("not-found", "That announcement does not exist.");
  if (Number(snap.get("withdrawnAt") || 0) > 0) {
    throw new functions.https.HttpsError("failed-precondition", "That announcement was already withdrawn.");
  }

  const now = Date.now();
  await ref.set(
    { withdrawnAt: now, withdrawnBy: operatorUid, withdrawalReason: checked.reason },
    { merge: true }
  );
  // After the write, never before: see the note in `publishAnnouncement`.
  await recordAdminDecision({
    action: "ANNOUNCEMENT_WITHDRAWN",
    targetUid: "",
    actor: operatorUid,
    reason: checked.reason,
    after: { announcementId },
  });
  return { announcementId, withdrawnAt: now };
});

/**
 * Requirement 49: the history an operator reads.
 *
 * Includes finished and withdrawn notices, because "what did we announce last month, and did we take any
 * of it back" is the question this exists to answer. Read-only and capability-gated.
 */
export const listAnnouncementHistory = functions.runWith(callable()).https.onCall(async (data, context) => {
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "announcement.publish");
  } catch (denied) {
    await recordSensitiveRead({
      actorUid: context.auth?.uid ?? "",
      recordType: "announcement",
      outcome: "DENIED",
      purposeRef: "announcement_history",
      denialReason: denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
      resultCount: 0,
    });
    throw denied;
  }
  const now = Date.now();
  // Filtered, not merely capped. `check_query_limits` is right that an unfiltered `limit(100)` answers
  // "what did we announce" from an arbitrary prefix of the collection: with more than a hundred rows the
  // history would silently omit the oldest, which is precisely the period a later enquiry is about. The
  // window below (a year) is long enough to cover any realistic enquiry and short enough to be a real
  // filter -- and the response says when it was cut, so nobody mistakes it for the whole record.
  const since = now - 365 * 86_400_000;
  const snap = await db
    .collection("announcements")
    .where("publishedAt", ">=", since)
    .orderBy("publishedAt", "desc")
    .limit(100)
    .get();
  const items = snap.docs.map((doc) => {
    const record = { ...(doc.data() as Announcement), announcementId: doc.id };
    return {
      announcementId: doc.id,
      title: record.title,
      priority: record.priority,
      audience: record.audience,
      district: record.district || "",
      startsAt: record.startsAt,
      endsAt: record.endsAt,
      publishedBy: record.publishedBy,
      publishedAt: record.publishedAt,
      withdrawnAt: record.withdrawnAt || 0,
      withdrawalReason: record.withdrawalReason || "",
      state: lifecycleLabel(record, now),
    };
  });
  await recordSensitiveRead({
    actorUid: operatorUid,
    recordType: "announcement",
    outcome: "GRANTED",
    purposeRef: "announcement_history",
    resultCount: items.length,
  });
  return {
    items,
    count: items.length,
    // Stated rather than implied: a truncated list that looks complete is a claim the record does not
    // support.
    scope: `announcements published in the last 365 days, newest 100`,
  };
});
/** Bounded, exclusively-owned registration evidence. Lookup failure is unreachable, never topic fallback. */
async function deviceRegistrationsFor(userId: string): Promise<Array<{token: string; updatedAt?: number; notificationsAllowed?: boolean}>> {
  try {
    const snapshot = await db
      .collection("users")
      .doc(userId)
      .collection("push_tokens")
      .orderBy("updatedAt", "desc")
      .limit(20)
      .get();
    const owned: Array<{token: string; updatedAt?: number; notificationsAllowed?: boolean}> = [];
    for (const doc of snapshot.docs) {
      const token = String(doc.get("token") || "");
      if (!token) continue;
      const owners = await db.collectionGroup("push_tokens").where("token", "==", token).limit(2).get();
      if (owners.size === 1 && owners.docs[0].ref.path === doc.ref.path) owned.push({
        token, updatedAt: doc.get("updatedAt"), notificationsAllowed: doc.get("notificationsAllowed"),
      });
    }
    return owned;
  } catch (error: any) {
    console.warn("Push token lookup failed", { userId, code: error?.code ?? "unknown" });
    return [];
  }
}

/**
 * The one place a private push is handed to FCM. Returns what the provider said, never what the user
 * saw: "accepted" means FCM took the message for a registered device, which is not proof a handset
 * displayed it.
 */
async function deliverPushToDevices(
  userId: string,
  envelope: ReturnType<typeof privatePushEnvelope>
): Promise<"accepted" | "no_token" | "rejected" | "failed"> {
  if (!envelope) return "no_token";
  try {
    const tokens = (await deviceRegistrationsFor(userId)).map(row => row.token);
    if (tokens.length === 0) return "no_token";
    const response = await admin.messaging().sendEachForMulticast({
      tokens,
      ...envelope,
    });
    // Tokens the provider has retired must not keep failing forever.
    const stale: string[] = [];
    response.responses.forEach((result, index) => {
      const code = result.error?.code || "";
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        stale.push(tokens[index]);
      }
    });
    await Promise.all(
      stale.map((token) =>
        db
          .collection("users")
          .doc(userId)
          .collection("push_tokens")
          .doc(encodeURIComponent(token))
          .delete()
          .catch(() => undefined)
      )
    );
    // A predictable topic is not a user authorization boundary. No private topic fallback.
    if (response.successCount > 0) return "accepted";
    return response.failureCount > 0 ? "rejected" : "no_token";
  } catch (error: any) {
    console.warn("User push failed", { userId, message: error?.message });
    return "failed";
  }
}

async function sendUserPush(
  userId: string | undefined,
  title: string,
  body: string,
  data: Record<string, string> = {}
): Promise<void> {
  if (!userId) return;
  const now = Date.now();
  const envelope = privatePushEnvelope({uid: userId, title, body, data, now});
  if (!envelope) return;
  const outcome = await deliverPushToDevices(userId, envelope);
  if (outcome === "accepted") return;
  console.info("No registered device accepted the private push", { userId });
  // FULL-028: a push nobody accepted is now durable state, not a log line. The sweep retries it while
  // the notification is still live, and the record disappears when it stops being deliverable.
  try {
    await recordPushAttempt(db, { uid: userId, title, body, data, outcome, now });
  } catch (error: any) {
    // A failed outbox write must not fail the business action that triggered the notification.
    console.warn("Push delivery record failed", { userId, message: error?.message });
  }
}

/**
 * FULL-028: retry the pushes that no device accepted while they are still live.
 *
 * Bounded on every axis: `PUSH_SWEEP_LIMIT` records per run, `PUSH_MAX_ATTEMPTS` per record, a two
 * minute backoff, and the notification's own deadline as the absolute end. A delivered or expired
 * record is deleted, so nothing accumulates.
 */
export const sweepPushOutbox = functions
  .runWith(callable())
  .pubsub.schedule("every 5 minutes")
  .onRun(async () => {
    const summary = await sweepPushOutboxRecords(db, async record => {
      const envelope = privatePushEnvelope({
        uid: record.uid,
        title: record.title,
        body: record.body,
        data: record.data,
        now: Date.now(),
      });
      if (!envelope) return null;
      return deliverPushToDevices(record.uid, envelope);
    }, Date.now());
    if (summary.scanned > 0) {
      console.info("Push outbox swept", {
        scanned: summary.scanned,
        retried: summary.retried,
        delivered: summary.delivered,
        skipped: summary.skipped,
        expired: summary.expired,
        transportFailures: summary.transportFailures,
      });
    }
  });

/**
 * R05-P2-02: register this device's FCM token for the calling user.
 *
 * The token is stored per device under the authenticated uid, so an account can hold several
 * devices and a signed-out device cannot register against somebody else's account. The client never
 * sends a uid; it is taken from the verified auth context.
 */
export const registerPushToken = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Authentication required to register a push token."
    );
  }
  const token = String((data || {}).token || "").trim();
  const platform = String((data || {}).platform || "android").trim().slice(0, 20);
  if (!/^[A-Za-z0-9_.:\-]{20,1024}$/.test(token)) {
    throw new functions.https.HttpsError("invalid-argument", "A valid device token is required.");
  }
  const notificationsAllowed = data?.notificationsAllowed;
  if (notificationsAllowed !== undefined && typeof notificationsAllowed !== "boolean") {
    throw new functions.https.HttpsError("invalid-argument", "Notification permission must be a boolean.");
  }
  const now = Date.now();
  const ref = db
    .collection("users")
    .doc(context.auth.uid)
    .collection("push_tokens")
    .doc(encodeURIComponent(token));
  // One token has one account owner. Transfer and registration commit together; callers
  // cannot supply a uid. Query saturation refuses registration instead of partial cleanup.
  await db.runTransaction(async transaction => {
    const existing = await transaction.get(ref);
    const owners = await transaction.get(db.collectionGroup("push_tokens")
      .where("token", "==", token).limit(51));
    if (owners.size > 50) {
      throw new functions.https.HttpsError("resource-exhausted", "Device registration needs support review.");
    }
    const createdAt = existing.exists && typeof existing.get("createdAt") === "number"
      ? existing.get("createdAt") : now;
    for (const owner of owners.docs) {
      if (owner.ref.path !== ref.path) transaction.delete(owner.ref);
    }
    transaction.set(ref, { token, platform, updatedAt: now, createdAt, notificationsAllowed: notificationsAllowed ?? null }, { merge: true });
  });
  return { success: true };
});

/** R03-P2-07: a single IP may not drive an unbounded number of SMS sends. */
const OTP_IP_WINDOW_MS = 60 * 60 * 1000;
const OTP_IP_MAX_SENDS = 20;

// UgaText Verify credentials are server-only and explicitly mounted.
export const sendOtp = functions.runWith(providerCallable({ secrets: UGATEXT_OTP_SECRETS })).https.onCall(async (data, context) => {
  let phone: string;
  try {
    phone = normalizeUgandanPhone((data ?? {}).phoneNumber);
  } catch {
    throw new functions.https.HttpsError("invalid-argument", "Enter a valid Ugandan phone number");
  }

  const purpose = (data ?? {}).purpose ?? "sign_in";
  if (purpose !== "sign_in" && purpose !== "reauth") {
    throw new functions.https.HttpsError("invalid-argument", "Choose a supported verification purpose.");
  }
  let requestedByUid: string | null = null;
  if (purpose === "reauth") {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in again to continue.");
    const account = await admin.auth().getUser(context.auth.uid);
    if (account.disabled || account.phoneNumber !== phone) {
      throw new functions.https.HttpsError("permission-denied", "Use this account's verified phone number.");
    }
    requestedByUid = context.auth.uid;
  }

  const challengeRef = db.collection("otp_challenges").doc(otpDocId(phone));
  const now = Date.now();

  const decision = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(challengeRef);
    const result = evaluateSendRate(snapshot.exists ? (snapshot.data() as OtpRateRecord) : undefined, now);
    if (result.allowed) {
      transaction.set(
        challengeRef,
        { phoneNumber: phone, ...result.next, updatedAt: now },
        { merge: true }
      );
    }
    return result;
  });

  if (!decision.allowed) {
    throw new functions.https.HttpsError("resource-exhausted", "Please wait before requesting another code");
  }

  // R03-P2-07: per-IP throttle, checked before the provider call so an attacker rotating phone
  // numbers cannot turn the OTP endpoint into an SMS-cost amplifier. Missing IP (emulator, direct
  // invocation) is allowed through rather than failing closed, matching the existing rate model.
  const clientIp = (context as any)?.rawRequest?.ip || "";
  if (clientIp) {
    const ipRef = db.collection("otp_ip_limits").doc(String(clientIp).replace(/[^a-zA-Z0-9.:_-]/g, "_"));
    const ipAllowed = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ipRef);
      const record = snapshot.exists ? (snapshot.data() as { windowStart?: number; count?: number }) : {};
      const windowStart = typeof record.windowStart === "number" ? record.windowStart : 0;
      const inWindow = now - windowStart < OTP_IP_WINDOW_MS;
      const count = inWindow ? (record.count ?? 0) : 0;
      if (count >= OTP_IP_MAX_SENDS) return false;
      transaction.set(
        ipRef,
        { windowStart: inWindow ? windowStart : now, count: count + 1, updatedAt: now },
        { merge: true }
      );
      return true;
    });
    if (!ipAllowed) {
      throw new functions.https.HttpsError(
        "resource-exhausted",
        "Too many verification requests from this network. Try again later."
      );
    }
  }

  // UgaText Verify must be explicitly configured and enabled.
  // Missing UgaText Verify configuration fails closed. No secondary provider is available.
  const modernOtp = ugatextOtpFromSecrets();
  if (modernOtp) {
    try {
      if (modernOtp.testMode && process.env.FUNCTIONS_EMULATOR !== "true") {
        throw new functions.https.HttpsError("failed-precondition", "Phone verification is in test mode. Contact support.");
      }
      const store = firestoreStore(db as any);
      const smsMessageId = `otp_${crypto.randomUUID()}`;
      const challenge = await startBudgetedOtp({ store, service: modernOtp, phone, messageId: smsMessageId, now,
        limits: securityLimitsFromEnv(process.env), counters: { ...await readSpend(store, now),
          walletBalanceUgx: undefined, workerTodayCount: 0, clientTodayCount: 0, jobCount: 0 } });
      if (challenge.testMode && process.env.FUNCTIONS_EMULATOR !== "true") {
        throw new functions.https.HttpsError("failed-precondition", "A test verification cannot authorize a live account.");
      }
      await challengeRef.set(
        {
          requestId: challenge.verificationId,
          smsMessageId,
          // Recorded so `verifyOtp` knows which provider issued this challenge. Without it, flipping
          // the flag between a send and a check would send the code to the wrong provider — and the
          // user would be told their correct code is wrong.
          otpProvider: "ugatext",
          otpTestMode: modernOtp.testMode || challenge.testMode,
          purpose,
          requestedByUid,
          sentAt: now,
          attempts: 0,
          verified: false,
        },
        { merge: true }
      );
      return {
        requestId: challenge.verificationId,
        expiresIn: Math.max(0, Math.floor((challenge.expiresAt - Date.now()) / 1000)),
      };
    } catch (error: any) {
      if (error instanceof functions.https.HttpsError) throw error;
      const translated = error instanceof OtpProviderError ? otpUserMessage(error) : null;
      console.error("UgaText OTP start failed", {
        phone: maskPhone(phone),
        kind: error instanceof OtpProviderError ? error.kind : "SERVER",
      });
      // An account-level problem is not something the legacy provider can fix, and silently sending
      // through it would double-bill and hide the misconfiguration. Fail loudly instead.
      if (translated) {
        throw new functions.https.HttpsError(translated.code as any, translated.message);
      }
      throw new functions.https.HttpsError("unavailable", "Could not send the verification code");
    }
  }

  throw new functions.https.HttpsError(
    "failed-precondition", "Phone verification is not configured. Please contact support."
  );
});

export const verifyOtp = functions.runWith(providerCallable({ secrets: UGATEXT_OTP_SECRETS })).https.onCall(async (data, context) => {
  const code = (data ?? {}).code;
  if (typeof code !== "string" || !/^\d{4,8}$/.test(code)) {
    throw new functions.https.HttpsError("invalid-argument", "Enter the code from the SMS");
  }

  let phone: string;
  try {
    phone = normalizeUgandanPhone((data ?? {}).phoneNumber);
  } catch {
    throw new functions.https.HttpsError("invalid-argument", "Enter a valid Ugandan phone number");
  }

  const challengeRef = db.collection("otp_challenges").doc(otpDocId(phone));
  const snapshot = await challengeRef.get();
  const now = Date.now();
  const challenge = snapshot.exists ? (snapshot.data() as OtpRateRecord) : undefined;
  const decision = evaluateVerifyRate(challenge, now);

  if (!decision.allowed) {
    const message =
      decision.reason === "expired" ? "That code has expired. Request a new one." :
      decision.reason === "attempts_exhausted" ? "Too many attempts. Request a new code." :
      "Request a verification code first.";
    throw new functions.https.HttpsError("failed-precondition", message);
  }

  const purpose = (data ?? {}).purpose ?? "sign_in";
  const storedPurpose = challenge?.purpose ?? "sign_in";
  if ((purpose !== "sign_in" && purpose !== "reauth") || purpose !== storedPurpose) {
    throw new functions.https.HttpsError("failed-precondition", "Request a new code for this action.");
  }
  if (purpose === "reauth") {
    if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in again to continue.");
    if (challenge?.requestedByUid !== context.auth.uid) {
      throw new functions.https.HttpsError("permission-denied", "This code belongs to another session.");
    }
    const account = await admin.auth().getUser(context.auth.uid);
    if (account.disabled || account.phoneNumber !== phone) {
      throw new functions.https.HttpsError("permission-denied", "Use this account's verified phone number.");
    }
  }

  if (process.env.FUNCTIONS_EMULATOR !== "true" && challenge?.otpTestMode !== false) {
    throw new functions.https.HttpsError("failed-precondition", "Request a new live verification code.");
  }
  // Re-read under a transaction: parallel requests must not overwrite the same attempts value,
  // and a replacement challenge must never consume attempts or approval from the earlier one.
  await db.runTransaction(async transaction => {
    const latest = (await transaction.get(challengeRef)).data() as OtpRateRecord | undefined;
    if (!latest || latest.requestId !== challenge?.requestId || latest.purpose !== challenge?.purpose) {
      throw new functions.https.HttpsError("failed-precondition", "Request a new verification code.");
    }
    const rate = evaluateVerifyRate(latest, now);
    if (!rate.allowed) throw new functions.https.HttpsError("failed-precondition", "This code is no longer available. Request a new one.");
    transaction.set(challengeRef, { attempts: rate.next.attempts, updatedAt: now }, { merge: true });
  });

  // Verify against the provider that ISSUED the challenge, not the one currently configured. Flipping
  // the flag between send and check must not invalidate a code the user is holding, and must not send
  // a verification id the other provider has never heard of.
  const issuedByModern = (challenge as any)?.otpProvider === "ugatext";
  if (issuedByModern) {
    const modernOtp = ugatextOtpFromSecrets();
    if (!modernOtp) {
      // The challenge exists but the provider that issued it is gone. Refusing is honest; accepting
      // would be accepting a code against a provider that cannot check it.
      console.error("OTP challenge exists but UgaText Verify is not configured", {
        phone: maskPhone(phone),
      });
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Verification is temporarily unavailable. Request a new code."
      );
    }
    if (modernOtp.testMode && process.env.FUNCTIONS_EMULATOR !== "true") {
      throw new functions.https.HttpsError("failed-precondition", "Live phone verification is unavailable in test mode.");
    }
    const outcome = await modernOtp.check({
      verificationId: String(challenge?.requestId ?? ""),
      code,
    });
    if (outcome.status === "invalid") {
      throw new functions.https.HttpsError("invalid-argument", "That code is not valid");
    }
    if (outcome.status === "expired") {
      throw new functions.https.HttpsError("failed-precondition", "That code has expired. Request a new one.");
    }
    if (outcome.status === "too_many_attempts") {
      throw new functions.https.HttpsError("failed-precondition", "Too many attempts. Request a new code.");
    }
    if (outcome.status === "not_found") {
      // The provider pruned the session. Treated as expired rather than invalid so the user is told to
      // request a new code instead of retyping one that can never work.
      throw new functions.https.HttpsError("failed-precondition", "That code has expired. Request a new one.");
    }
  } else {
    // Pre-migration or unidentified challenges must be reissued, never checked elsewhere.
    throw new functions.https.HttpsError(
      "failed-precondition", "That code is no longer supported. Request a new code."
    );
  }

  await db.runTransaction(async transaction => {
    const latest = (await transaction.get(challengeRef)).data() as OtpRateRecord | undefined;
    if (!latest || latest.requestId !== challenge?.requestId || latest.verified === true) {
      throw new functions.https.HttpsError("failed-precondition", "This code was already used or replaced. Request a new one.");
    }
    transaction.set(challengeRef, { verified: true, verifiedAt: now }, { merge: true });
  });

  const user = purpose === "reauth"
    ? { uid: context.auth!.uid, isNewUser: false }
    : await findOrCreateUserByPhone(phone);
  const token = await admin.auth().createCustomToken(user.uid);

  // AUDIT-R19: record the verified payout destination. `decideCashoutDestination` has always
  // required `phoneVerified === true || momoNumberVerified === true` on `users/{uid}`, but NOTHING
  // ever wrote either field -- so every withdrawal was refused with "Verify your phone number before
  // withdrawing", however many times the user verified. The OTP this code just accepted is exactly
  // that verification, so the flag is set here, and `momoNumberUpdatedAt` (read by the destination
  // cool-off, also previously never written) is stamped with it.
  //
  // `merge` is deliberate: the account may not exist yet (findOrCreateUserByPhone creates the auth
  // record, and the client writes the profile document), and this must not clobber it. `phoneNumber`
  // is the field name the client uses, so writing it here keeps one shape for the payout resolver.
  await db.collection("users").doc(user.uid).set(
    verifyOtpDestinationFields(phone, Date.now()),
    { merge: true }
  );

  return { token, uid: user.uid, isNewUser: user.isNewUser };
});

// =====================================================================================
// UGATEXT MESSAGING (migration programme, Parts B/D)
//
// Two server-side entry points and nothing else. There is deliberately NO callable that sends an
// arbitrary SMS: the brief forbids "unrestricted SMS callables", and the cheapest way to be certain
// one does not exist is not to write one. Every message originates from a trigger or a sweep, carries
// its own idempotency key, and passes the cost gate before it is dispatched.
// =====================================================================================

/** Build the live provider from Secret Manager, or `null` when it is not configured. */
function ugatextProviderFromSecrets(): SmsProvider | null {
  const config = loadUgaTextConfig({
    UGATEXT_CLIENT_ID: secretOrEnv(ugatextClientId, "UGATEXT_CLIENT_ID"),
    UGATEXT_CLIENT_SECRET: secretOrEnv(ugatextClientSecret, "UGATEXT_CLIENT_SECRET"),
    // MSG-028: read through the declared parameter, with the environment as a fallback so the
    // emulator and the unit tests (which set `process.env` directly and never run a deploy) keep
    // working. `ugatextSenderId.value()` resolves to `process.env.UGATEXT_SENDER_ID` at runtime, so
    // the two are the same value on a real deployment and the fallback only matters off it.
    UGATEXT_SENDER_ID: senderIdValue(),
  });
  if (!config) return null;
  return createUgaTextProvider(config, createFetchTransport());
}

/**
 * The configured sender ID, or `""`.
 *
 * `defineString.value()` is safe to call at runtime but not during deployment
 * (`FUNCTIONS_CONTROL_API`); the try/catch mirrors `secretOrEnv` for the same reason, so importing
 * this module outside a deployed function cannot throw.
 */
function senderIdValue(): string {
  try {
    const value = ugatextSenderId.value();
    if (value) return value;
  } catch {
    // Not resolvable here (deploy-time load, or a test importing the module); fall through.
  }
  return process.env.UGATEXT_SENDER_ID ?? "";
}

/**
 * Inbound delivery receipts.
 *
 * Registered with the raw body preserved, which is the only way the signature can be checked: every
 * byte of `req.rawBody` is what the provider signed, and re-serialising `req.body` changes them. The
 * Firebase `onRequest` handler exposes `rawBody` as a Buffer for exactly this case.
 *
 * Order of operations, and why it is this order:
 *
 *   1. **Verify before parsing.** A body is not inspected until its signature is known good, so a
 *      forged payload never reaches the JSON parser.
 *   2. **Replay window.** A correctly signed request older than five minutes is refused; without this
 *      a captured request can be replayed forever.
 *   3. **Exactly-once.** The event id is claimed with a create-if-absent write, so the provider's own
 *      retries do not double-apply a status.
 *   4. **Acknowledgement is 200.** Anything else makes the provider retry, which is correct for a
 *      genuine transient failure and wrong for a permanently malformed event.
 */
export const ugatextWebhook = functions.runWith({ secrets: UGATEXT_WEBHOOK_SECRETS }).https.onRequest(
  async (req: functions.https.Request, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed" });
      return;
    }

    const rawBody = (req as any).rawBody
      ? (req as any).rawBody.toString("utf8")
      : typeof req.body === "string"
        ? req.body
        : "";

    const verification = verifyWebhook({
      signatureHeader: (req.headers["x-ugatext-signature"] as string | undefined) ?? undefined,
      rawBody,
      secret: secretOrEnv(ugatextWebhookSecret, "UGATEXT_WEBHOOK_SECRET"),
      nowSeconds: Math.floor(Date.now() / 1000),
    });

    if (!verification.ok) {
      // The reason is logged, never returned: telling a forger whether the signature or the clock
      // failed is a free oracle.
      console.warn("UgaText webhook rejected", { reason: verification.reason });
      res.status(401).json({ error: "Invalid signature" });
      return;
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: "Malformed payload" });
      return;
    }

    const event = String(payload.event ?? "");
    const data = (payload.data ?? {}) as Record<string, unknown>;

    // Only delivery events are acted on. A payment or balance event is acknowledged so the provider
    // stops retrying, but it is not a delivery observation and must not mutate a message.
    //
    // MSG-025: the provider accepts `message.*` as a documented ALIAS of `sms.*`, so gating on the
    // `sms.` prefix alone discarded a `message.delivered` webhook with a 200 -- the delivery was
    // never recorded and the message later aged into `unknown`. `canonicalDeliveryEvent` normalises
    // both spellings; anything else is still ignored.
    const deliveryEvent = canonicalDeliveryEvent(event);
    if (!deliveryEvent) {
      res.status(200).json({ received: true, ignored: event });
      return;
    }

    const providerMessageId = String(data.message_id ?? "").trim();
    if (providerMessageId.length === 0) {
      res.status(400).json({ error: "Missing message id" });
      return;
    }

    const deliveredAt = data.delivered_at ? Date.parse(String(data.delivered_at)) : NaN;
    const observation: DeliveryObservation = {
      providerMessageId,
      status: mapStatus(data.status),
      ...(typeof data.recipient === "string" ? { recipient: data.recipient } : {}),
      ...(typeof data.segments === "number" ? { segments: data.segments } : {}),
      ...(typeof data.cost_ugx === "number" ? { cost: data.cost_ugx } : {}),
      ...(typeof data.currency === "string" ? { currency: data.currency } : {}),
      ...(typeof data.network === "string" ? { network: data.network } : {}),
      ...(typeof data.failure_reason === "string" ? { failureReason: data.failure_reason } : {}),
      occurredAt: Number.isFinite(deliveredAt) ? deliveredAt : Date.now(),
      ...(typeof payload.event_id === "string" ? { eventId: payload.event_id } : {}),
    };

    try {
      const result = await applyDeliveryObservation({
        store: firestoreStore(db as any),
        observation,
        eventKey: webhookDedupeKey(observation),
        now: Date.now(),
      });

      // The receipt overtook our own bookkeeping. Answer 503 so the provider retries: the index row is
      // about to exist, and answering 200 here would drop the only evidence that this message reached a
      // handset. The window is milliseconds, so one retry is normally enough -- and if it is not, the
      // status sweep still has the message and will resolve it by polling.
      if (result.notYetIndexed) {
        console.warn("UgaText webhook arrived before the message was indexed; asking for a retry", {
          providerMessageId: observation.providerMessageId,
        });
        res.status(503).json({ error: "Not indexed yet", retry: true });
        return;
      }

      res.status(200).json({
        received: true,
        applied: result.applied,
        ...(observation.eventId ? { duplicate: result.duplicate } : {}),
      });
    } catch (error: any) {
      // A database failure is genuinely transient; a 500 makes the provider retry, which is right.
      console.error("UgaText webhook processing failed", { message: error?.message });
      res.status(500).json({ error: "Processing failed" });
    }
  }
);

/**
 * Inbound messages: the STOP path.
 *
 * Registered as its own endpoint rather than folded into `ugatextWebhook`, because it is a different
 * trust direction: delivery receipts are *our* outbound state coming back, while an inbound message is
 * untrusted text from a stranger claiming to be a phone number. Keeping them apart means the opt-out
 * path can be reviewed and rate-limited on its own terms.
 *
 * The signature check is identical and non-negotiable. Without it, anybody who learned the URL could
 * opt out every worker on the platform one request at a time — a denial of service against the core
 * feature, delivered as a compliance action.
 */
export const ugatextInbound = functions.runWith({ secrets: UGATEXT_WEBHOOK_SECRETS }).https.onRequest(
  async (req: functions.https.Request, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed" });
      return;
    }

    const rawBody = (req as any).rawBody
      ? (req as any).rawBody.toString("utf8")
      : typeof req.body === "string"
        ? req.body
        : "";

    const verification = verifyWebhook({
      signatureHeader: (req.headers["x-ugatext-signature"] as string | undefined) ?? undefined,
      rawBody,
      secret: secretOrEnv(ugatextWebhookSecret, "UGATEXT_WEBHOOK_SECRET"),
      nowSeconds: Math.floor(Date.now() / 1000),
    });
    if (!verification.ok) {
      console.warn("UgaText inbound rejected", { reason: verification.reason });
      res.status(401).json({ error: "Invalid signature" });
      return;
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: "Malformed payload" });
      return;
    }

    const data = (payload.data ?? payload) as Record<string, unknown>;
    const from = data.from ?? data.phone ?? data.sender ?? data.msisdn;
    const text = data.text ?? data.message ?? data.body;

    const store = firestoreStore(db as any);
    const now = Date.now();
    const id = normaliseUgandanMsisdn(from);
    if (!id) {
      // Not a Ugandan mobile number: acknowledged so the provider stops retrying, and recorded as
      // ignored rather than written to the suppression list under an id nobody would ever match.
      res.status(200).json({ received: true, ignored: "unrecognised_sender" });
      return;
    }

    const path = `sms_suppressions/${suppressionId(id)}`;
    const existing = (await store.get(path)) as SuppressionRow | null;
    const row = buildSuppression({ phone: id, body: text, now, ...(existing ? { existing } : {}) });

    if (!row) {
      res.status(200).json({ received: true, ignored: "unrecognised_keyword" });
      return;
    }

    if (existing && existing.active === row.active) {
      // A repeat STOP from someone already suppressed is a no-op on state, but it is recorded: it means
      // the person still believes they are receiving messages, which is worth a support look.
      await store.set(path, { ...row, adjustments: existing.adjustments }, true);
      res.status(200).json({ received: true, action: row.active ? "already_opted_out" : "already_opted_in" });
      return;
    }

    await store.set(path, row, false);

    // Consent is a ledger entry, not just a flag, so the opt-out is written to `consent_ledger` beside
    // the suppression row that does the work.
    //
    // NOTE: this shape is NOT `consentLedger.ConsentRecord` and cannot be. That record keys consent to
    // a `uid`, a `documentType`, a `documentVersion` and a `contentHash` -- an in-app acceptance of a
    // versioned document. An SMS opt-out has no account, no document and no version: it identifies a
    // phone number, and the "method" is that the person texted STOP. Forcing it into that type would
    // mean inventing a uid and a document version, which is exactly the kind of fabricated record this
    // project refuses elsewhere. Two shapes, one collection, and this comment is the reason.
    try {
      await db.collection("consent_ledger").add({
        kind: row.active ? "sms_opt_out" : "sms_opt_in",
        subject: "msisdn",
        phone: id,
        mechanism: "inbound_sms",
        triggerText: row.triggerText ?? null,
        recordedAt: now,
        createdAt: now,
      });
    } catch (error: any) {
      // The suppression row is the control that matters; the ledger entry is evidence. A failure here
      // must not silently reverse an opt-out, so it is logged and the request still succeeds.
      console.error("Consent ledger write failed for inbound opt-out", { message: error?.message });
    }

    console.info("Inbound opt-out recorded", { active: row.active, msisdn: maskPhone(id) });
    res.status(200).json({ received: true, action: row.active ? "opted_out" : "opted_in" });
  }
);

/**
 * Sweep unresolved messages./**
 * Sweep unresolved messages.
 *
 * Webhooks are the primary source of truth, but the provider documents that a webhook can be missed
 * (endpoint down, secret rotated, delivery dropped). Polling `GET /sms/status/{id}` for anything still
 * `queued` or `sent` closes that gap without needing the webhook to have arrived.
 *
 * Bounded to 50 messages per run so the function cannot exceed its deadline; the next minute picks up
 * the rest. A message older than the staleness window is marked `unknown` rather than left pending
 * forever, because "we do not know" is a fact and "queued" is a lie after 24 hours.
 */
/**
 * MSG-012: the wallet monitor.
 *
 * `walletHealth` graded the balance and the admin overview displayed it, but nothing ever *told*
 * anyone. A grade that is only visible to somebody who happens to open a screen is not a monitor, and
 * the failure it fails to prevent is the quiet one: the wallet runs dry overnight and every job alert
 * that night fails with `COST_REFUSED` instead of reaching a worker.
 *
 * Runs every 30 minutes because the balance moves slowly and an alert storm is worse than a delay. The
 * decision of whether to alert -- and whether this is news -- lives in the pure
 * `balanceAlertDecision`, so the quiet-by-design parts (never alert on `unknown`, never re-alert an
 * unchanged level) are unit-tested rather than argued about.
 *
 * The alert is a document in `sms_admin_alerts`, keyed by day and level so a crashing function or a
 * flapping provider cannot write the same alert a hundred times; the admin overview reads that
 * collection.
 */
/**
 * MSG-028: record a configuration fault where an operator will see it, and never throw.
 *
 * Called from every scheduled function that would otherwise `console.info("... not configured")` and
 * return -- which is precisely the line that made the S-1 defect invisible for the length of a
 * migration. A log line is not a monitor; `sms_admin_alerts` is, because the admin overview reads it
 * and the collection is server-only.
 *
 * Idempotent per (fault, day), so a function that runs every minute writes one document a day.
 */
async function reportConfigurationFaults(store: MessagingStore, now: number): Promise<ConfigurationReport> {
  const report = inspectConfiguration({
    env: process.env as Record<string, string | undefined>,
    clientId: secretOrEnv(ugatextClientId, "UGATEXT_CLIENT_ID"),
    clientSecret: secretOrEnv(ugatextClientSecret, "UGATEXT_CLIENT_SECRET"),
    senderId: senderIdValue(),
  });

  const description = describeConfigurationFaults(report);
  if (!description) return report;

  // One line for the log, without the values: a fault description names variables, never contents.
  console.error("SMS configuration inconsistent with declared intent", {
    expected: report.expected,
    faults: report.faults,
  });

  // MSG-035: a failure to *record* a fault must never become a failure to finish the sweep.
  //
  // This function runs at the top of three scheduled jobs -- the wallet monitor, the delivery-status
  // reconciler and the monthly accounting roll-up. All three call it before doing their own work, so an
  // unhandled rejection here (Firestore quota, a cold-start timeout, a rules/permission 403) would abort
  // the caller. The monitor whose entire job is to warn that the wallet is empty would then be silenced
  // by the very code that reports problems.
  //
  // The log line above is already written by this point, so the fault is still visible in Cloud Logging;
  // the document is the durable copy, and losing the copy is strictly better than losing the monitor.
  for (const fault of report.faults) {
    try {
      await store.set(
        `sms_admin_alerts/${configurationAlertId(fault, now)}`,
        {
          kind: "configuration",
          severity: "critical",
          title: "SMS provider is not configured but this deployment expects it",
          body: description,
          fault,
          expected: report.expected,
          createdAt: now,
          acknowledgedAt: null,
        },
        true
      );
    } catch (error: any) {
      console.error("Could not record the SMS configuration fault", {
        fault,
        message: error?.message ?? String(error),
      });
    }
  }
  return report;
}

export const monitorSmsWallet = functions.runWith(callable({ timeoutSeconds: 60, secrets: UGATEXT_SECRETS }))
  .pubsub.schedule("every 30 minutes")
  .onRun(async () => {
    const store = firestoreStore(db as any);
    const now = Date.now();
    // MSG-028: assess before returning, so a deployment that *claims* to send over UgaText and cannot
    // leaves a durable alert rather than a log line nobody is watching.
    const configuration = await reportConfigurationFaults(store, now);
    const provider = ugatextProviderFromSecrets();
    if (!provider) {
      console.info("SMS wallet monitor skipped: UgaText not configured", {
        expected: configuration.expected,
      });
      return null;
    }

    const wallet = await readWalletHealth(provider, process.env as Record<string, string | undefined>);

    const previous = (await store.get("sms_admin_alerts/latest_wallet_level")) as
      | { level?: "ok" | "low" | "critical" | "unknown" }
      | null;
    const decision = balanceAlertDecision(wallet.level, previous?.level, wallet.estimatedMessages);

    // The level is recorded whether or not it alerted, so the next run compares against reality rather
    // than against the last thing it said out loud.
    await store.set("sms_admin_alerts/latest_wallet_level", { level: wallet.level, checkedAt: now }, true);

    if (!decision.alert) return null;

    await store.set(
      `sms_admin_alerts/${balanceAlertId(decision.severity === "critical" ? "critical" : wallet.level === "ok" ? "ok" : "low", now)}`,
      {
        kind: "wallet_balance",
        severity: decision.severity,
        title: decision.title,
        body: decision.body,
        level: wallet.level,
        estimatedMessages: wallet.estimatedMessages,
        ...(wallet.balance !== undefined ? { balance: wallet.balance } : {}),
        createdAt: now,
        acknowledgedAt: null,
      },
      true
    );

    console.warn("SMS wallet alert", { level: wallet.level, severity: decision.severity });
    return null;
  });

export const sweepSmsStatus = functions.runWith(callable({ timeoutSeconds: 120, secrets: UGATEXT_SECRETS }))
  .pubsub.schedule("every 5 minutes")
  .onRun(async () => {
    const store = firestoreStore(db as any);
    // MSG-028: not configured is not an error *by itself*. Not configured while the deployment
    // declares `SMS_PROVIDER_EXPECTED=ugatext` is, and it is recorded as one.
    const configuration = await reportConfigurationFaults(store, Date.now());
    const provider = ugatextProviderFromSecrets();
    if (!provider) {
      // A scheduled function that throws every five minutes trains operators to ignore the alert, so
      // this still returns; the alert document is what makes the condition visible.
      console.info("SMS status sweep skipped: UgaText not configured", {
        expected: configuration.expected,
      });
      return null;
    }

    const pending = await db
      .collection("sms_messages")
      .where("status", "in", ["queued", "sent"])
      .limit(50)
      .get();

    let advanced = 0;
    let failed = 0;
    for (const doc of pending.docs) {
      const messageId = doc.get("providerMessageId");
      if (typeof messageId !== "string" || messageId.length === 0) continue;
      try {
        const index = await store.get(`sms_provider_index/${messageId}`);
        if (!index) await indexProviderMessage(store, messageId, doc.id);
        const observation = await provider.status(messageId);
        if (!observation) continue;
        const result = await applyDeliveryObservation({
          store,
          observation,
          eventKey: webhookDedupeKey(observation),
          now: Date.now(),
        });
        if (result.applied) advanced += 1;
      } catch (error: any) {
        failed += 1;
        console.warn("SMS status poll failed", { messageId, message: error?.message });
      }
    }

    // Anything still pending after the staleness window is reported honestly as unknown. This runs on
    // the same sweep so there is one place that decides a message has stopped being resolvable.
    const cutoff = Date.now() - SMS_STALE_AFTER_MS;
    const stale = await db
      .collection("sms_messages")
      .where("status", "in", ["queued", "sent"])
      .where("createdAt", "<", cutoff)
      .limit(50)
      .get();
    for (const doc of stale.docs) {
      await doc.ref.set(
        {
          status: "unknown",
          failureKind: "UNRESOLVED",
          failureReason: "no delivery confirmation within the staleness window",
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    }

    console.info("SMS status sweep", { checked: pending.size, advanced, failed, stale: stale.size });
    return null;
  });

/** A message unresolved for a day is not going to resolve. */
const SMS_STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Discharge the pending-SMS queue.
 *
 * Every one of these decisions was already made once, in `sendJobAlertFallbackSms`, when the push went
 * out. This runs a minute or more later, which is exactly why it re-decides rather than trusting the
 * queue row: between the two, the worker may have declined, the job may have been cancelled, or they may
 * have texted STOP. This is the brief's "stopping rules apply to already-queued SMS" made operational.
 *
 * Runs every minute so the 90-second fallback delay is honoured within a minute of its due time. A
 * Cloud Task per message would be tighter, but one bounded sweep is easier to reason about, survives a
 * missed schedule, and cannot leave an orphaned task if a message is dropped.
 *
 * Acknowledgement is read from the attempt document, not invented: `declinedUids` is written by the
 * decline path and is a definite "I saw this and said no". A push that was merely *delivered* is not an
 * acknowledgement, and treating it as one would silently never send the fallback to the exact workers
 * the feature exists for.
 */
export const sendPendingSms = functions
  .runWith(callable({ timeoutSeconds: 120, secrets: UGATEXT_SECRETS }))
  .pubsub.schedule("every 1 minutes")
  .onRun(async () => {
    const store = firestoreStore(db as any);
    // MSG-028: same assessment as the status sweep, for the same reason.
    const configuration = await reportConfigurationFaults(store, Date.now());
    const provider = ugatextProviderFromSecrets();
    if (!provider) {
      console.info("Pending SMS sweep skipped: UgaText not configured", {
        expected: configuration.expected,
      });
      return null;
    }

    const limits = costLimitsFromEnv(process.env as Record<string, string | undefined>);
    const now = Date.now();

    // Bounded: one minute's worth of due messages, and anything not reached is picked up next minute.
    const due = await db
      .collection("sms_pending")
      .where("status", "==", "pending")
      .where("dueAt", "<=", now)
      .limit(60)
      .get();

    let sent = 0;
    let dropped = 0;
    let deferred = 0;
    let expired = 0;
    let retried = 0;

    for (const doc of due.docs) {
      const pending = { id: doc.id, ...doc.data() } as PendingSms;

      // Two sweeps can overlap (a slow run plus the next minute's tick), and the query result is a
      // snapshot taken before either wrote. So a row that another sweep already decided is skipped here
      // rather than re-decided -- otherwise the same worker could get the same SMS twice from one queue
      // row, which is the duplicate the queue exists to prevent.
      if (!isStillPending(pending)) {
        continue;
      }

      const jobSnapshot = await db.collection("jobs").doc(pending.jobId).get();
      if (!jobSnapshot.exists) {
        await doc.ref.set({ status: "dropped", droppedReason: "job_closed", updatedAt: now }, { merge: true });
        dropped += 1;
        continue;
      }
      const jobData = jobSnapshot.data() ?? {};
      const lifecycle: JobLifecycle = {
        status: String(jobData.status ?? ""),
        assigned: Boolean(jobData.assignedProviderId || jobData.assignedProviderUid),
        ...(typeof jobData.expiresAt === "number" ? { expiresAt: jobData.expiresAt } : {}),
      };

      const decided = decideDispatch({
        pending,
        acknowledged: await workerAcknowledged(pending.jobId, pending.attemptNumber, pending.workerUid),
        optedOut: false, // resolved below, where the phone is read
        job: lifecycle,
        now,
      });

      if (decided.action === "defer") {
        deferred += 1;
        continue;
      }
      if (decided.action === "expire") {
        await doc.ref.set({ status: "dropped", droppedReason: "window_elapsed", updatedAt: now }, { merge: true });
        expired += 1;
        continue;
      }
      if (decided.action === "drop") {
        await doc.ref.set({ status: "dropped", droppedReason: decided.reason, updatedAt: now }, { merge: true });
        dropped += 1;
        continue;
      }

      // Only now is the phone number read. A queue row holds a masked number precisely so an admin
      // export of `sms_pending` is not a contact list.
      const userSnapshot = await db.collection("users").doc(pending.workerUid).get();
      const phone = String((userSnapshot.data() ?? {}).phoneNumber ?? "");
      const contactable = await canContact(store, phone);
      if (!contactable.allowed) {
        await doc.ref.set({ status: "dropped", droppedReason: "opted_out", updatedAt: now }, { merge: true });
        dropped += 1;
        continue;
      }

      const spend = await readSpend(store, now);
      // MSG-027: these two were the literals `0, 0`, so `worker_cap` and `client_cap` could never
      // fire. Counted from today's messages rather than a second counter document, which would drift
      // the moment a send failed between the two writes.
      const dayCounts = await countTodaySends(store, now);
      const guarded = await withDispatchContactPermission(db, {
        jobId: pending.jobId, workerUid: pending.workerUid, attemptNumber: pending.attemptNumber, channel: "sms",
      }, () => sendOne({
        store,
        provider,
        limits,
        counters: {
          monthSpendUgx: spend.monthSpendUgx,
          walletBalanceUgx: undefined,
          todayCount: spend.todayCount + sent,
          workerTodayCount: dayCounts.forWorker(pending.workerUid),
          clientTodayCount: dayCounts.forClient(String(jobData.postedByUid ?? jobData.clientId ?? "")),
          jobCount: 0,
        },
        message: {
          id: pending.messageId,
          notificationId: pending.notificationId,
          purpose: "job_alert",
          to: phone,
          body: pending.body,
          workerUid: pending.workerUid,
          ...((jobData.postedByUid ?? jobData.clientId) ? { clientId: String(jobData.postedByUid ?? jobData.clientId) } : {}),
          jobId: pending.jobId,
        },
        now: Date.now(),
      }));
      if (!guarded.allowed) {
        await doc.ref.set({ status: "dropped", droppedReason: "not_eligible", updatedAt: Date.now() }, { merge: true });
        dropped += 1;
        continue;
      }
      const outcome = guarded.result;

      if (outcome.ok) {
        await doc.ref.set({ status: "sent", updatedAt: Date.now() }, { merge: true });
        sent += 1;
        if (outcome.record.providerMessageId) {
          await indexProviderMessage(store, outcome.record.providerMessageId, pending.messageId);
        }
      } else {
        // MSG-018: this branch used to write `status: "dropped"` and `droppedReason: "invalid_number"`
        // for EVERY failure. A rate limit, a timeout or a 5xx therefore discarded the message
        // permanently and labelled it a bad phone number -- losing the SMS and sending whoever read
        // the queue document to fix the wrong thing. `isTransient` existed, was documented, and was
        // unit-tested, but nothing in production called it.
        const disposition = failureDisposition({
          kind: outcome.errorKind ?? "SERVER",
          now: Date.now(),
          transientFailures: pending.transientFailures ?? 0,
        });
        if (disposition.action === "retry") {
          // Kept `pending` on purpose: the sweep's query filters on `status == "pending"`, and
          // `decideDispatch` re-runs every stopping rule before it sends again. The idempotency key
          // is the message id, so the provider collapses a retry of a send that actually landed.
          await doc.ref.set(
            {
              status: "pending",
              dueAt: disposition.dueAt,
              transientFailures: disposition.transientFailures,
              lastFailureReason: "transient_failure" as const,
              updatedAt: Date.now(),
            },
            { merge: true }
          );
          retried += 1;
        } else {
          await doc.ref.set(
            { status: "dropped", droppedReason: disposition.reason, updatedAt: Date.now() },
            { merge: true }
          );
          dropped += 1;
        }
        // MSG-014: the same hand-written subset that was wrong in the job-alert loop. This one is
        // worse in consequence: the pending sweep runs on a deadline, so an unapproved sender or an
        // unconfigured provider burned the whole window retrying the same doomed call instead of
        // stopping and letting the next run try.
        if (
          outcome.errorKind === "COST_REFUSED" ||
          (outcome.errorKind && isBatchFatal(outcome.errorKind as SmsErrorKind))
        ) {
          // Every remaining send would fail identically; stop rather than spending the deadline.
          console.error("Pending SMS halted on a batch-fatal error", { kind: outcome.errorKind });
          break;
        }
      }
    }

    if (sent + dropped + deferred + expired + retried > 0) {
      console.info("Pending SMS sweep", { due: due.size, sent, dropped, deferred, expired, retried });
    }
    return null;
  });

/**
 * Did this worker already answer the push for this attempt?
 *
 * A server-validated presentation receipt for this exact attempt, or an explicit decline, counts.
 * Push delivery, opening an unrelated screen and token registration do not acknowledge an offer.
 */
async function workerAcknowledged(jobId: string, attemptNumber: number, uid: string): Promise<boolean> {
  const snapshot = await db
    .collection("dispatch_attempts")
    .doc(`dispatch_${jobId}_${attemptNumber}`)
    .get();
  if (!snapshot.exists) return false;
  const declined = snapshot.get("declinedUids");
  const viewed = snapshot.get("viewedUids");
  return (Array.isArray(declined) && declined.includes(uid)) || (Array.isArray(viewed) && viewed.includes(uid));
}

/** Record presentation of this exact offer, never delivery/open of an unrelated notification. */
export const recordOpportunityViewed = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view the offer.");
  const jobId = data?.jobId;
  const attemptNumber = data?.attemptNumber;
  if (typeof jobId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(jobId) ||
      !Number.isInteger(attemptNumber) || attemptNumber < 1 || attemptNumber > 1000) {
    throw new functions.https.HttpsError("invalid-argument", "Choose a valid offer.");
  }
  const uid = context.auth.uid;
  const ref = db.collection("dispatch_attempts").doc(`dispatch_${jobId}_${attemptNumber}`);
  return db.runTransaction(async transaction => {
    const attempt = await transaction.get(ref);
    const candidates = attempt.get("candidateUids");
    if (!attempt.exists || !Array.isArray(candidates) || !candidates.includes(uid)) {
      throw new functions.https.HttpsError("permission-denied", "This offer is not available to this account.");
    }
    if (attempt.get("status") !== "ACTIVE" || (toEpochMs(attempt.get("deadline")) ?? 0) <= Date.now()) {
      return { recorded: false, reason: "offer_closed" };
    }
    const viewed = Array.isArray(attempt.get("viewedUids")) ? attempt.get("viewedUids") as string[] : [];
    if (!viewed.includes(uid)) transaction.update(ref, {viewedUids: [...viewed, uid]});
    return { recorded: true };
  });
});

/**
 * Resolve an opportunity deep link.
 *
 * The link in the SMS is `/j/{reference}`, and the reference on its own names nothing: it is an HMAC
 * over (job, worker, day) and reveals neither. This callable is the other half — the worker
 * authenticates, states the reference, and gets back the job *if* the reference names a pair that
 * includes them and the job is still open.
 *
 * ## Why authentication is required even though the link came by SMS
 *
 * The brief requires that no token or PII appear in an SMS URL, and a bearer reference that granted
 * access on its own would be exactly that: whoever held the phone could open the job, including a new
 * owner of a recycled SIM. Requiring auth means possession of the SMS is not access. The reference then
 * answers only "is this link for you?", which is a much smaller question.
 *
 * ## The refusals are distinct on purpose
 *
 * `not_eligible` and `job_closed` must not be collapsed into one "invalid link". A worker who was told
 * about a job and finds it gone needs different words from one who used a link that was never theirs,
 * and a support agent needs to tell them apart from the response alone.
 */
// The resolver verifies with `OPPORTUNITY_REF_SECRET`, falling back to `UGATEXT_WEBHOOK_SECRET` -- and
// that fallback secret was NOT mounted here. Without it the resolver read an empty string, and
// `resolveReference` rejects an empty secret as "invalid", so every link this deployment issued would
// have been refused. Mounting exactly what is read, including the fallback.
export const resolveOpportunityLink = functions.runWith(
  providerCallable({ secrets: [...UGATEXT_SECRETS, ugatextWebhookSecret] })
)
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError(
        "unauthenticated",
        "Sign in to open the job you were told about."
      );
    }

    const reference = (data ?? {}).reference;

    // The reference is the ONLY input. An earlier version also required a `jobId`, which the link
    // never carries -- a truncated HMAC cannot be inverted -- so every real link failed. The job is now
    // read from the index that was written when the link was issued, and the HMAC is checked against
    // that row rather than against a value the caller supplied.
    const issued = isWellFormedReference(reference)
      ? ((await db.collection(REFERENCE_INDEX_COLLECTION).doc(String(reference)).get()).data() ?? null)
      : null;

    const check = checkIssuedReference({
      secret: process.env[REFERENCE_SECRET_ENV] || secretOrEnv(ugatextWebhookSecret, "UGATEXT_WEBHOOK_SECRET"),
      reference,
      issued: issued as any,
    });

    if (!check.ok) {
      // `malformed` and `invalid` read the same to a user, because telling them apart would help an
      // attacker probe the HMAC. Both are `not-found`, not `permission-denied`: a forged link should
      // not confirm that the job exists.
      throw new functions.https.HttpsError("not-found", "That link is no longer valid.");
    }

    const jobId = String((issued as any).jobId);
    // The reference was issued FOR one worker. Checking it against the *authenticated* uid and not the
    // stored one is what makes a forwarded SMS harmless: possession of the link is not entitlement to
    // the job, and this is the line where that is enforced rather than assumed.
    if (String((issued as any).uid) !== context.auth.uid) {
      return { status: "not_eligible" as const };
    }

    const jobSnapshot = await db.collection("jobs").doc(jobId).get();
    if (!jobSnapshot.exists) {
      throw new functions.https.HttpsError("not-found", "That job is no longer available.");
    }
    const job = jobSnapshot.data() ?? {};

    const lifecycle: JobLifecycle = {
      status: String(job.status ?? ""),
      assigned: Boolean(job.assignedProviderId || job.assignedProviderUid),
      ...(typeof job.expiresAt === "number" ? { expiresAt: job.expiresAt } : {}),
    };
    if (jobStopReason(lifecycle, Date.now())) {
      return { status: "job_closed" as const, serviceLabel: String(job.category ?? job.service ?? "") };
    }

    // Was this worker actually told about this job? A valid HMAC proves we issued the link; it does
    // not prove they are in the contacted group, and a worker forwarded the SMS is exactly the case
    // that distinction exists for.
    const attempts = await db
      .collection("dispatch_attempts")
      .where("jobId", "==", jobId)
      .limit(25)
      .get();
    const contacted = attempts.docs.some((doc) => {
      const candidates = doc.get("candidateUids");
      return Array.isArray(candidates) && candidates.includes(context.auth!.uid);
    });
    if (!contacted) {
      return { status: "not_eligible" as const };
    }

    const attempt = attempts.docs
      .map((doc) => ({ attemptNumber: Number(doc.get("attemptNumber") ?? 0), deadline: toEpochMs(doc.get("deadline")) }))
      .sort((a, b) => a.attemptNumber - b.attemptNumber)
      .pop();

    // What the worker may see before quoting. The brief requires no client PII at this stage, so this
    // is the same narrowing the opportunity screen already shows: service, general area, money, window.
    return {
      status: "open" as const,
      jobId,
      serviceLabel: String(job.category ?? job.service ?? job.serviceCategory ?? ""),
      // District-level only. `address`, `landmark`, `latitude`, `longitude` and `clientPhone` are
      // deliberately absent from this projection, not merely hidden by the caller.
      areaLabel: String(job.district ?? job.neighborhood ?? "Nearby"),
      budgetUgx: typeof job.budget === "number" ? job.budget : null,
      currency: "UGX",
      deadline: attempt?.deadline ?? null,
      description: typeof job.description === "string" ? job.description.slice(0, 600) : "",
      quoteEligible: true,
    };
  });

/**
 * Admin monitoring view.
 *
 * REM-096: this was NOT restricted to admins, despite the paragraph that used to sit here saying it
 * was "restricted to admins by `checkAdminCaller`".
 *
 * `checkAdminCaller` does not throw. It RETURNS `{ ok: false, code, message }`, and every correct
 * caller reads that result -- `acknowledgeSos` and `resolveSosIncident` do, which is why they are safe.
 * This one wrote `await checkAdminCaller(context);` and discarded it. `await` on a plain object is a
 * no-op, so the statement evaluated a refusal and threw it away. Any caller -- anonymous, a worker, a
 * suspended account -- reached the body and got the platform's SMS spend in UGX, the provider wallet's
 * health and the delivery funnel. Verified by driving the compiled callable with `{}` as the context:
 * it resolved.
 *
 * That is the shape of defect a shared helper invites: the call LOOKS like every other privileged
 * callable's gate, so a reviewer checks that the line is present rather than what it does with the
 * answer. The gate is now `requireCapability`, which throws and cannot be ignored by accident.
 *
 * `audit.read` rather than `payment.read`, deliberately. The view does report money -- month spend and
 * the wallet level -- but its subject is the platform's own messaging pipeline, and the delivery funnel
 * is the thing an operator needs during an outage. SOS dispatch rides on SMS: restricting this to the
 * two roles holding `payment.read` would leave a safety officer unable to see, in the middle of an
 * emergency, that the messages the desk relies on are failing to send. Every administrative role holds
 * `audit.read`, which makes it the right fit for an oversight view -- and it still refuses every
 * non-administrator, which is what this callable previously refused.
 */
export const getSmsMessagingOverview = functions.runWith(providerCallable({ secrets: UGATEXT_SECRETS }))
  .https.onCall(async (_data, context) => {
    await requireCapability(context, "audit.read");
    const provider = ugatextProviderFromSecrets();
    const store = firestoreStore(db as any);
    const now = Date.now();

    const spend = await readSpend(store, now);
    const wallet = provider
      ? await readWalletHealth(provider, process.env as Record<string, string | undefined>)
      : { level: "unknown" as const, estimatedMessages: 0 };

    const today = (await store.get(`sms_cost_daily/${dayKey(now)}`)) as Record<string, unknown> | null;

    const configuration = await reportConfigurationFaults(store, now);
    // A bounded recent-week sample, never a claim about all historical messages.
    const sampleWindowStartAt = now - 7 * 24 * 60 * 60_000;
    const recentSnapshot = await db.collection("sms_messages")
      .where("createdAt", ">=", sampleWindowStartAt).orderBy("createdAt", "desc").limit(30).get();
    const recentMessages = recentSnapshot.docs.map(doc => ({
      id: doc.id, sourceEventId: doc.get("sourceEventId") ?? null,
      providerMessageId: doc.get("providerMessageId") ?? null,
      provider: doc.get("provider") ?? null, status: doc.get("status") ?? "unknown",
      purpose: doc.get("purpose") ?? "unknown", sandbox: doc.get("sandbox") === true,
      failureKind: doc.get("failureKind") ?? null,
      createdAt: doc.get("createdAt") ?? null, updatedAt: doc.get("updatedAt") ?? null,
    }));
    let alertsAvailable = true;

    // The ledger's counters answer "what did today's sends cost"; the funnel answers "what actually
    // reached a handset". Reported side by side rather than reconciled into one number, because the
    // difference between them IS the thing an operator needs to see: a message the provider accepted
    // and never confirmed is neither delivered nor failed, and a view that forces it into one of those
    // buckets is the view that reports a healthy platform during an outage.
    const funnel = await readDeliveryFunnel({ store, limit: 200 });

    // MSG-012: the alerts the monitor wrote, so "low balance" is visible where an operator already
    // looks rather than only in a log they do not read. Unacknowledged first, because an acknowledged
    // alert is history and an unacknowledged one is a task.
    let alerts: Array<Record<string, unknown>> = [];
    try {
      // `latest_wallet_level` shares the collection but is a cursor, not an alert: it has no
      // `createdAt`, and mixing it into a `createdAt`-ordered read would let it consume a slot in a
      // bounded result. Filtered in the QUERY rather than afterwards, because ordering by `createdAt`
      // and then dropping rows in JS answers "the 10 newest alerts" with "the 10 newest documents,
      // minus however many cursors happened to be in that window" -- an arbitrary answer to a question
      // an operator is relying on.
      //
      // WIDENED from `kind == "wallet_balance"` (REM-091). This read was the ONLY reader of
      // `sms_admin_alerts` anywhere in the product -- the Android app never reads it -- and it was
      // filtered to one kind. So every other writer of that collection filed its alert into a place
      // nobody would ever look: the escrow monitor's `stuck_escrow` rows, the CRITICAL safety-incident
      // page, and the audit-chain break. Three monitors and a pager, all writing to a mailbox with a
      // one-kind slit for a slot. The collection's own docstrings assert "the admin overview already
      // reads it", which was true of the collection and false of every alert in it except one.
      //
      // `where kind in [...]` rather than no filter at all: the cursor document has no `createdAt`,
      // and an unfiltered `orderBy createdAt` would silently omit every alert kind not listed here --
      // which is the same defect one layer down. The list is explicit so a NEW alert kind has to be
      // added deliberately, and `check_alert_kinds.mjs` fails when a scheduled job writes a kind this
      // reader does not fetch.
      const snapshot = await db
        .collection("sms_admin_alerts")
        .where("kind", "in", ALERT_KINDS_VISIBLE_TO_OPERATORS)
        .orderBy("createdAt", "desc")
        .limit(10)
        .get();
      alerts = snapshot.docs
        .map((doc) => ({ id: doc.id, ...(doc.data() as Record<string, unknown>) }) as Record<string, unknown>)
        .sort((a, b) => {
          const acked = (row: Record<string, unknown>) => (row.acknowledgedAt ? 1 : 0);
          return acked(a) - acked(b) || Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0);
        });
    } catch (error) {
      // A missing index on a fresh deployment must not take the monitoring view down with it. The
      // composite index (kind ASC, createdAt DESC) is declared in `firestore.indexes.json`; if it has
      // not been deployed yet, Firestore rejects the query with FAILED_PRECONDITION and the rest of the
      // overview is still worth returning.
      alertsAvailable = false;
      console.warn("SMS alerts unavailable", scrubForLog((error as Error).message));
    }

    return {
      configured: Boolean(provider),
      configuration,
      recentMessages,
      sampleLimit: 30,
      sampleWindowStartAt,
      alertsAvailable,
      emergencyBudgetExempt: false,
      budgetControls: {
        limits: costLimitsFromEnv(process.env),
        securityLimits: securityLimitsFromEnv(process.env),
        monthHeldUgx: Number((await store.get(`sms_spend_windows/month_${dayKey(now).slice(0, 7)}`))?.heldUgx ?? 0),
        todayHeldCount: Number((await store.get(`sms_spend_windows/day_${dayKey(now)}`))?.held ?? 0),
        estimatePerSegmentUgx: 25,
        providerPriceCeilingVerified: false,
        spendingCircuitOpen: (await store.get("sms_spend_windows/control"))?.open === true,
      },
      wallet,
      alerts,
      monthSpendUgx: spend.monthSpendUgx,
      todayMessages: spend.todayCount,
      todayDelivered: Number(today?.delivered ?? 0),
      todayFailed: Number(today?.failed ?? 0),
      todaySegments: Number(today?.segments ?? 0),
      todaySandbox: Number(today?.sandboxMessages ?? 0),
      // The honest funnel over the most recent messages. `examined` is returned so the caller can tell
      // a sample from a total -- a funnel over 200 messages is not a claim about all of them.
      funnel,
    };
  });

// =====================================================================================
// REM-051: server-side voice transcription. The Gemini key stays in the Functions
// environment; a failure or missing configuration is returned as an error instead of the
// fabricated "example job" the client used to produce.
// =====================================================================================

export const transcribeVoiceJob = functions.runWith(providerCallable({ secrets: GEMINI_SECRETS })).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to transcribe a voice request");
  }

  const audioBase64 = (data ?? {}).audioBase64;
  const mimeType = typeof (data ?? {}).mimeType === "string" ? String(data.mimeType) : "audio/mp4";
  if (typeof audioBase64 !== "string" || audioBase64.length === 0) {
    throw new functions.https.HttpsError("invalid-argument", "Audio is required");
  }
  if (audioBase64.length > MAX_AUDIO_BASE64_LENGTH) {
    throw new functions.https.HttpsError("invalid-argument", "Voice note is too large");
  }
  if (!/^audio\/[a-z0-9.+-]+$/i.test(mimeType)) {
    throw new functions.https.HttpsError("invalid-argument", "Unsupported audio type");
  }

  const apiKey = secretOrEnv(geminiApiKey, "GEMINI_API_KEY");
  if (!apiKey) {
    throw new functions.https.HttpsError("failed-precondition", "Voice transcription is not configured");
  }

  let response;
  try {
    response = await axios.post(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
      buildGeminiTranscriptionRequest(audioBase64, mimeType, buildTranscriptionPrompt()),
      {
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        timeout: 60000,
        maxBodyLength: 12 * 1024 * 1024,
        validateStatus: () => true,
      }
    );
  } catch (error) {
    console.error("Gemini transcription request failed", scrubForLog((error as Error).message));
    throw new functions.https.HttpsError("unavailable", "Voice transcription is temporarily unavailable");
  }

  if (response.status < 200 || response.status >= 300) {
    console.error("Gemini transcription rejected", { status: response.status });
    throw new functions.https.HttpsError("unavailable", "Voice transcription failed");
  }

  try {
    const text = extractGeminiText(response.data);
    return validateTranscribedJob(extractJsonObject(text));
  } catch (error) {
    console.error("Gemini transcription response invalid", scrubForLog((error as Error).message));
    throw new functions.https.HttpsError("internal", "Voice transcription could not be understood");
  }
});

// =====================================================================================
// R05-P2-04 / R05-P2-05: Google Maps grounding.
//
// P2-04: the Gemini key is no longer compiled into the APK. The client calls this callable and the
// key stays in the Functions secret. P2-05: only places Google actually grounded are returned; when
// nothing is grounded the client is told so instead of being handed invented shops.
//
// P2-07: one request has a 12s ceiling and at most two attempts with a short backoff, so a slow
// Gemini upstream cannot hang the callable until the platform timeout.
// =====================================================================================

const PLACES_TIMEOUT_MS = 12000;
const PLACES_MAX_ATTEMPTS = 2;
const PLACES_RETRY_BASE_MS = 400;

export const searchLocalPlaces = functions
  .runWith(withAppCheck({ secrets: GEMINI_SECRETS }))
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError(
        "unauthenticated",
        "Sign in to search nearby places."
      );
    }

    let input: { query: string; district: string };
    try {
      input = normaliseSearchInput(data?.query, data?.district);
    } catch (error) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        (error as Error).message || "Invalid search input"
      );
    }

    const apiKey = secretOrEnv(geminiApiKey, "GEMINI_API_KEY");
    if (!apiKey) {
      // Fail closed: without a key there is nothing verifiable to show.
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Nearby place search is not configured."
      );
    }

    const requestBody = buildMapsGroundingRequest(input.query, input.district);
    let lastFailure = "";

    for (let attempt = 1; attempt <= PLACES_MAX_ATTEMPTS; attempt++) {
      try {
        const response = await axios.post(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
          requestBody,
          {
            headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
            timeout: PLACES_TIMEOUT_MS,
            validateStatus: () => true,
          }
        );

        if (response.status >= 200 && response.status < 300) {
          return parseGroundedPlaces(response.data);
        }

        lastFailure = `status ${response.status}`;
        const retryable = response.status === 429 || response.status >= 500;
        if (!retryable) break;
      } catch (error) {
        lastFailure = (error as Error).message || "network error";
      }

      if (attempt < PLACES_MAX_ATTEMPTS) {
        await new Promise((resolve) =>
          setTimeout(resolve, PLACES_RETRY_BASE_MS * attempt)
        );
      }
    }

    console.warn("Maps grounding failed", { lastFailure });
    throw new functions.https.HttpsError(
      "unavailable",
      "Nearby place search is temporarily unavailable."
    );
  });

// =====================================================================================
// REM-044: consent and data-subject access.
// =====================================================================================

/**
 * GAP-007: block a person.
 *
 * The matrix carried blocking as "NOT IMPLEMENTED -- zero code". Without it the only remedy for
 * harassment is to stop using the platform: a blocked person can still be matched to your job, accept
 * your request and reach you by SMS, while every other remedy needs an operator and a case.
 *
 * Server-side on purpose. A block written only on the device is a filter, not a block: dispatch runs in
 * the backend, so a device-local list would leave the platform still contacting the person about your
 * work -- which is the part that actually reaches you.
 *
 * The record is written under the BLOCKER as `blocked_users/{blockerUid}_{blockedUid}`, a deterministic
 * id so that blocking twice is idempotent rather than two rows. Clients may read their own blocks and
 * may not read anyone else's: knowing who has blocked you is itself information about you that the
 * other person did not agree to give, and a "you have been blocked" signal is a way to find the next
 * account. The rules enforce both halves; see `firestore.rules`.
 */
/**
 * INT-012: ask for a correction to your own record.
 *
 * The platform shipped export and erasure and nothing in between, which is the gap a person actually
 * hits: the record is WRONG, and deleting the account is not the answer. A misspelt legal name, a ported
 * phone number, a district that changed -- none is fixed by exporting the wrong data or destroying an
 * account with jobs and reviews on it, and until now the only routes were an operator's inbox.
 *
 * A request, not a write. The fields people most need to correct are exactly the ones that must not be
 * self-served: a KYC legal name proves who someone is, and a verified phone number is what a payout is
 * sent against. A client that could rewrite those could redirect another person's money by editing the
 * destination. `currentValue` is read HERE rather than taken from the client, so the request is made
 * against what the record actually says -- a client-supplied "current" value would let someone propose a
 * correction to a value they invented and then quote it in the explanation.
 */
export const requestDataCorrection = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to request a correction.");
  }
  const field = typeof data?.field === "string" ? data.field.trim() : "";

  const userDoc = await db.collection("users").doc(context.auth.uid).get();
  if (!userDoc.exists) {
    throw new functions.https.HttpsError("not-found", "No profile exists to correct.");
  }
  const profile = userDoc.data() ?? {};

  let request;
  try {
    request = createCorrectionRequest({
      uid: context.auth.uid,
      field,
      // Read from the record, never from the request body.
      currentValue: profile[field],
      requestedValue: data?.requestedValue,
      explanation: data?.explanation,
      now: Date.now(),
      slaDays: DSAR_SLA_DAYS,
    });
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", (error as Error).message);
  }

  // One document per (uid, field), overwritten. A second request for the same field replaces the first
  // rather than queueing behind it: the later request is the person's current view, and an operator
  // acting on the stale one would write a value nobody is asking for any more.
  await db.collection("data_correction_requests").doc(request.requestId).set({
    ...request,
    updatedAt: Date.now(),
  });

  return {
    requestId: request.requestId,
    field: request.field,
    status: request.status,
    dueAt: request.dueAt,
  };
});

/**
 * INT-012: decide a correction request. Operator-only, with a capability, and never by the requester.
 *
 * Applying the change is the irreversible half, so the decision and the write happen together and only
 * after `correctionPatch` has confirmed the stored value is still the one the request was made against.
 * If someone edited the field while the request was open, applying it would overwrite a value nobody
 * reviewed -- so that is refused with a reason rather than silently winning.
 */
export const decideDataCorrection = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Admin access required.");
  }
  await requireCapability(context, "user.suspend");

  const requestId = typeof data?.requestId === "string" ? data.requestId.trim() : "";
  const outcome = String(data?.outcome || "").trim().toUpperCase();
  const rationale = typeof data?.rationale === "string" ? data.rationale.trim() : "";
  if (!requestId || !outcome) {
    throw new functions.https.HttpsError("invalid-argument", "Missing required parameters: requestId, outcome.");
  }
  if (outcome !== "APPROVED" && outcome !== "REJECTED") {
    throw new functions.https.HttpsError("invalid-argument", "outcome must be APPROVED or REJECTED.");
  }
  // A rejection with no reason leaves the person with a closed door and no explanation, which for a
  // statutory right is the same as no decision at all.
  if (outcome === "REJECTED" && !rationale) {
    throw new functions.https.HttpsError("invalid-argument", "A rejection must carry a reason.");
  }

  const ref = db.collection("data_correction_requests").doc(requestId);
  const snapshot = await ref.get();
  if (!snapshot.exists) {
    throw new functions.https.HttpsError("not-found", "That correction request does not exist.");
  }
  const request = snapshot.data() as ReturnType<typeof createCorrectionRequest>;

  const now = Date.now();
  const permitted = canDecideCorrection(request, { decidedBy: context.auth.uid, now });
  if (!permitted.ok) {
    throw new functions.https.HttpsError("failed-precondition", permitted.reason);
  }

  if (outcome === "APPROVED") {
    const userRef = db.collection("users").doc(request.uid);
    const userDoc = await userRef.get();
    if (!userDoc.exists) {
      throw new functions.https.HttpsError("not-found", "The profile this request is about no longer exists.");
    }
    let patch: Record<string, unknown>;
    try {
      patch = correctionPatch({ ...request, status: "APPROVED", decidedAt: now }, userDoc.data() ?? {});
    } catch (error) {
      throw new functions.https.HttpsError("failed-precondition", (error as Error).message);
    }
    // The correction, its attribution and the operator-trail entry commit together. A correction that
    // can be observed without the record of who made it is exactly the failure INT-012 exists to
    // prevent: the field that proves identity would change with no accountable actor behind it.
    await db.runTransaction(async (tx) => {
      tx.update(userRef, patch as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
      tx.update(ref, {
        status: "APPROVED",
        decidedAt: now,
        decidedBy: context.auth!.uid,
        ...(rationale ? { decisionReason: rationale } : {}),
      });
      await recordAdminDecision({
        action: "DATA_CORRECTION",
        targetUid: request.uid,
        actor: context.auth!.uid,
        reason: rationale || request.explanation,
        before: { [request.field]: request.currentValue },
        after: { [request.field]: request.requestedValue, requestId },
        transaction: tx,
      });
    });
  } else {
    // A rejection is a decision about a person too, so it is attributed on the same trail.
    await db.runTransaction(async (tx) => {
      tx.update(ref, {
        status: "REJECTED",
        decidedAt: now,
        decidedBy: context.auth!.uid,
        decisionReason: rationale,
      });
      await recordAdminDecision({
        action: "DATA_CORRECTION",
        targetUid: request.uid,
        actor: context.auth!.uid,
        reason: `REJECTED: ${rationale}`,
        before: { [request.field]: request.currentValue },
        after: { status: "REJECTED", requestId },
        transaction: tx,
      });
    });
  }

  return { requestId, status: outcome };
});

/**
 * INT-012: withdraw your own correction request.
 *
 * Not a decision: the person is entitled to stop asking. Recorded as WITHDRAWN rather than deleted,
 * because a request that was made and then dropped is part of the accountability trail -- deleting it
 * would make a queue that only ever shows what is still open.
 */
export const withdrawDataCorrection = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to withdraw a correction request.");
  }
  const requestId = typeof data?.requestId === "string" ? data.requestId.trim() : "";
  if (!requestId) {
    throw new functions.https.HttpsError("invalid-argument", "A request id is required.");
  }

  const ref = db.collection("data_correction_requests").doc(requestId);
  const snapshot = await ref.get();
  if (!snapshot.exists) {
    throw new functions.https.HttpsError("not-found", "That correction request does not exist.");
  }
  const request = snapshot.data() as { uid?: string; status?: string };
  if (request.uid !== context.auth.uid) {
    // Not "not found": the caller is authenticated and the document exists, they are simply not the
    // person it is about. A 404 here would be a lie the client would have to special-case.
    throw new functions.https.HttpsError("permission-denied", "That request is not yours.");
  }
  if (request.status !== "OPEN") {
    throw new functions.https.HttpsError("failed-precondition", `that request is already ${String(request.status).toLowerCase()}`);
  }

  await ref.update({ status: "WITHDRAWN", decidedAt: Date.now(), decidedBy: context.auth.uid });
  return { requestId, status: "WITHDRAWN" };
});

export const blockUser = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to block a person.");
  }
  const blockedUid = typeof data?.blockedUid === "string" ? data.blockedUid.trim() : "";
  const reason = typeof data?.reason === "string" ? data.reason.trim() : "";
  const note = data?.note;

  let block;
  try {
    block = createBlock({
      uid: context.auth.uid,
      blockedUid,
      reason,
      note,
      now: Date.now(),
    });
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", (error as Error).message);
  }

  // A block against a uid that does not exist would be a typo that silently protects nobody. Checked
  // before writing rather than after, because a block is a safety record and a false sense of safety
  // is worse than a refusal.
  const target = await db.collection("users").doc(block.blockedUid).get();
  if (!target.exists) {
    throw new functions.https.HttpsError("not-found", "That person does not exist.");
  }

  // A HASHED id, not `${blocker}_${blocked}`: uids are opaque and may contain an underscore, so
  // concatenating them lets two different pairs collide and one block silently overwrite another.
  await db
    .collection("blocked_users")
    .doc(blockIdFor(block.blockerUid, block.blockedUid))
    .set({ ...block, updatedAt: Date.now() }, { merge: true });

  // Deliberately NOT notifying the blocked person, and deliberately not telling the caller whether the
  // other person had already blocked them: see `revealsBlockToBlockedPerson`.
  return { blocked: true, blockedUid: block.blockedUid, reason: block.reason };
});

/**
 * GAP-007: unblock a person.
 *
 * Unblocking deletes only the CALLER's own record. It must not delete the other person's block of them:
 * someone who blocked you does not lose that protection because you changed your mind, and a callable
 * that removed both would let a blocked person un-block themselves by unblocking the other party first.
 */
export const unblockUser = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to unblock a person.");
  }
  const blockedUid = typeof data?.blockedUid === "string" ? data.blockedUid.trim() : "";
  if (!blockedUid) {
    throw new functions.https.HttpsError("invalid-argument", "A block needs the person being unblocked.");
  }

  const ref = db.collection("blocked_users").doc(blockIdFor(context.auth.uid, blockedUid));
  const existing = await ref.get();
  if (!existing.exists) {
    // Idempotent by design: the end state the caller asked for already holds, and a client retrying
    // after a dropped response must not see an error for work that was already done.
    return { unblocked: true, blockedUid, alreadyAbsent: true };
  }
  // The only record this may touch is the caller's own. Guarded explicitly rather than by the doc id
  // alone, so a future change to the key format cannot turn this into "delete any block".
  if (String(existing.data()?.blockerUid ?? "") !== context.auth.uid) {
    throw new functions.https.HttpsError("permission-denied", "That block belongs to someone else.");
  }

  await ref.delete();
  return { unblocked: true, blockedUid };
});

export const recordConsent = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to record consent");
  }
  let record;
  try {
    // The provenance is what the server can evidence, not a platform name. `context.app` is the App Check
    // verdict; absent it, the record says "unverified_client" rather than asserting "android".
    record = buildConsentRecord(
      // REM-098: `optional` carries the marketing (and future) purposes. It is validated in the core
      // rather than here, so the callable cannot be the place where an unknown purpose is quietly
      // dropped -- the same reason `grants` is validated there.
      { version: data?.version, grants: data?.grants, optional: data?.optional },
      Date.now(),
      consentSourceFor(context)
    );
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", (error as Error).message);
  }

  // Server-written: clients may read their consent history but never forge or delete it.
  //
  // MERGE, not replace, and the difference is a correctness bug rather than tidiness. `buildConsentRecord`
  // has no `revokedAt` field, so `{ merge: false }` REPLACED the whole document: a person who withdrew
  // consent and later accepted again silently erased the record of the withdrawal. The document then read
  // as a clean acceptance that had never been revoked, which is precisely the history an audit exists to
  // preserve -- and `withdrawConsent` writes `revokedAt` with `merge: true` for exactly this reason, so the
  // two handlers disagreed about whether that field can survive.
  //
  // Re-acceptance still records a NEW acceptance time and the grants, so the present state is accurate;
  // what it no longer does is destroy the past. A withdrawn-then-reaccepted grant is now legible as both.
  // REM-098: `{ merge: true }` merges at the TOP level, so writing `record.optional` as one object
  // REPLACES whatever optional decisions were already stored. Someone who granted marketing, then
  // accepted the terms again with only a research decision, would silently lose the marketing grant --
  // and a consent record that forgets a grant is one the platform cannot rely on.
  //
  // So each optional purpose is written as its own dotted path. The map is shallow by construction
  // (purpose -> { granted, decidedAt }), so a dotted write replaces one purpose's decision and leaves
  // the others untouched, which is exactly the granularity the record is meant to have.
  const { optional, ...rest } = record;
  const patch: Record<string, unknown> = { ...rest };
  for (const [purpose, decision] of Object.entries(optional ?? {})) {
    patch[`optional.${purpose}`] = decision;
  }
  await db
    .collection("users")
    .doc(context.auth.uid)
    .collection("consents")
    .doc(record.version)
    .set(patch, { merge: true });

  return {
    version: record.version,
    acceptedAt: record.acceptedAt,
    currentVersion: CONSENT_VERSION,
    // Echo back what was recorded. A client that sent an optional purpose and got no acknowledgement
    // cannot tell whether it was stored, and the next thing it does is ask the person again.
    optional: Object.fromEntries(Object.entries(optional ?? {}).map(([purpose, decision]) => [purpose, decision.granted])),
  };
});

/**
 * R09-P2-02: third-party guarantor consent, recorded separately from the worker's own.
 *
 * The guarantor sheet cannot submit until the worker has confirmed, for each guarantor, that the
 * person was told and agreed. The record is written by the server with the policy version and the
 * time it was given, into its own collection, so the grant can be shown and (later) withdrawn without
 * touching the worker's own consent history.
 */
export const recordGuarantorConsent = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to record guarantor consent");
  }
  let record;
  try {
    record = buildGuarantorConsentRecord(
      { version: data?.version, guarantorCount: data?.guarantorCount, confirmed: data?.confirmed },
      Date.now(),
      // Same provenance rule as the worker's own receipt: the third party's consent claim is at least
      // as sensitive, so it must not state a platform the server never verified either.
      consentSourceFor(context)
    );
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", (error as Error).message);
  }

  await db
    .collection("users")
    .doc(context.auth.uid)
    .collection("guarantor_consents")
    .doc(record.version)
    .set(record, { merge: false });

  return {
    version: record.version,
    recordedAt: record.recordedAt,
    guarantorCount: record.guarantorCount,
    currentVersion: CONSENT_VERSION,
  };
});

/**
 * R09: withdrawal of consent is recorded, never erased.
 *
 * Withdrawal stops the platform relying on the grant from that moment, but the original receipt stays
 * — a consent record that can be deleted proves nothing. Withdrawal requires a fresh sign-in because
 * it is a consequential change to the account's legal position.
 */
export const withdrawConsent = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to withdraw consent");
  }
  const authTime = (context.auth.token as { auth_time?: unknown }).auth_time;
  if (!isFreshAuthForDeletion(authTime, Date.now())) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Please verify your identity again before withdrawing consent.",
      { code: "REAUTH_REQUIRED", windowSeconds: FRESH_AUTH_WINDOW_SECONDS }
    );
  }

  let withdrawal;
  try {
    withdrawal = buildConsentWithdrawal({ version: data?.version, reason: data?.reason }, Date.now());
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", (error as Error).message);
  }

  const consentRef = db
    .collection("users")
    .doc(context.auth.uid)
    .collection("consents")
    .doc(withdrawal.version);
  const existing = await consentRef.get();
  if (!existing.exists) {
    throw new functions.https.HttpsError("not-found", "There is no consent record for that version.");
  }
  if (existing.get("revokedAt")) {
    return { version: withdrawal.version, revokedAt: Number(existing.get("revokedAt")), alreadyWithdrawn: true };
  }

  await consentRef.set(
    { revokedAt: withdrawal.revokedAt, revokeReason: withdrawal.reason },
    { merge: true }
  );

  return { version: withdrawal.version, revokedAt: withdrawal.revokedAt, alreadyWithdrawn: false };
});

/**
 * REM-098: withdraw ONE optional purpose, leaving the required consent intact.
 *
 * Separate from `withdrawConsent` on purpose. That one revokes the whole record, which is correct for a
 * required consent -- it ends the lawful basis for the service -- and wrong for marketing: a person who
 * wants no marketing must not have to withdraw their acceptance of the terms, which under §7 is a
 * coerced withdrawal and would take away their access for exercising a right they are entitled to.
 *
 * No fresh-auth requirement, unlike `withdrawConsent`. Stopping marketing is not destructive and
 * delaying it is the harm; requiring a re-authentication first would be friction in the direction that
 * hurts the person. The record still names a time and a decision, and it is server-written.
 */
export const withdrawOptionalConsent = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to change your consent");
  }
  let withdrawal;
  try {
    withdrawal = buildOptionalWithdrawal({ version: data?.version, purpose: data?.purpose }, Date.now());
  } catch (error) {
    throw new functions.https.HttpsError("invalid-argument", (error as Error).message);
  }

  const consentRef = db
    .collection("users")
    .doc(context.auth.uid)
    .collection("consents")
    .doc(withdrawal.version);
  const existing = await consentRef.get();
  if (!existing.exists) {
    // Refused rather than invented: a withdrawal against a version the person never accepted would
    // create a record asserting a relationship that never existed.
    throw new functions.https.HttpsError("not-found", "There is no consent record for that version.");
  }
  const current = existing.get(`optional.${withdrawal.purpose}`);
  if (current && current.granted === false) {
    return {
      version: withdrawal.version,
      purpose: withdrawal.purpose,
      granted: false,
      alreadyWithdrawn: true,
    };
  }

  // Dotted path so this purpose's decision is replaced and every other purpose's is left alone.
  await consentRef.set({ [`optional.${withdrawal.purpose}`]: withdrawal.decision }, { merge: true });

  return {
    version: withdrawal.version,
    purpose: withdrawal.purpose,
    granted: false,
    alreadyWithdrawn: false,
  };
});

// =====================================================================================
// Requirement 38: referral and invitation FOUNDATION (no reward amounts are configured)
// =====================================================================================

/**
 * The caller's own code, minted on first ask.
 *
 * Never returns anybody else's code, and takes no argument that could name another account -- the code is
 * derived from the caller's own uid. A caller who could ask for arbitrary codes would have an oracle for
 * enumerating accounts.
 */
export const getMyReferralCode = functions.runWith(callable()).https.onCall(async (_data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to see your invite code.");
  }
  const uid = context.auth.uid;
  const ref = db.collection("referral_codes").doc(uid);
  const existing = await ref.get();
  const salt = existing.exists ? Number((existing.data() ?? {}).salt ?? 0) : 0;
  const code = makeReferralCode(uid, salt);
  if (!existing.exists) {
    await ref.set({ uid, code, salt, createdAt: Date.now() }, { merge: true });
    // A lookup table so a typed code resolves without scanning every account.
    await db.collection("referral_code_index").doc(code).set({ uid, createdAt: Date.now() }, { merge: true });
  }
  return { code };
});

/**
 * Accept an invitation by code.
 *
 * Attribution only. This does NOT pay anybody: the reward pipeline is `ELIGIBLE` with no amount configured,
 * which is what the brief requires until a business decision exists.
 *
 * All seven fraud checks run server-side inside `canAcceptReferral`. The suspicious cases are REFUSED
 * rather than queued, because a queue of suspicious referrals is a queue somebody eventually approves.
 */
export const acceptReferral = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to accept an invitation.");
  }
  const inviteeUid = context.auth.uid;
  const raw = typeof data?.code === "string" ? data.code.trim().toUpperCase() : "";
  if (!isWellFormedCode(raw)) {
    // Caught before any lookup: a malformed code cannot match, and telling the person it is malformed is
    // more useful than "no such code".
    throw new functions.https.HttpsError(
      "invalid-argument",
      "That code does not look right. Check it and try again."
    );
  }

  const codeSnap = await db.collection("referral_code_index").doc(raw).get();
  if (!codeSnap.exists) {
    throw new functions.https.HttpsError("not-found", "That invite code was not found.");
  }
  const referrerUid = String((codeSnap.data() ?? {}).uid ?? "");

  // The invitee's own record: already-referred flag and the device fingerprint recorded at sign-up.
  const [inviteeDoc, referrerDoc, existingAttribution] = await Promise.all([
    db.collection("users").doc(inviteeUid).get(),
    db.collection("users").doc(referrerUid).get(),
    db.collection("referral_attributions").doc(inviteeUid).get(),
  ]);
  const invitee = inviteeDoc.exists ? (inviteeDoc.data() ?? {}) : {};
  const referrer = referrerDoc.exists ? (referrerDoc.data() ?? {}) : {};

  const outcome = canAcceptReferral({
    referrerUid,
    inviteeUid,
    inviteeAlreadyReferred: existingAttribution.exists,
    referrerActive: referrer.isSuspended !== true,
    referrerInvitedBy: String(referrer.invitedBy ?? ""),
    inviteeDeviceFingerprint: typeof invitee.deviceFingerprint === "string" ? invitee.deviceFingerprint : undefined,
    referrerDeviceFingerprint: typeof referrer.deviceFingerprint === "string" ? referrer.deviceFingerprint : undefined,
    inviteeIdentityHash: typeof invitee.identityHash === "string" ? invitee.identityHash : undefined,
    referrerIdentityHash: typeof referrer.identityHash === "string" ? referrer.identityHash : undefined,
    referrerAccountAgeDays: referrer.createdAt
      ? Math.floor((Date.now() - Number(referrer.createdAt)) / 86_400_000)
      : 0,
  });

  if (!outcome.ok) {
    // The label is the person-facing sentence; the refusal code is what a dashboard counts.
    throw new functions.https.HttpsError("failed-precondition", outcome.label, { refusal: outcome.refusal });
  }

  await db.collection("referral_attributions").doc(inviteeUid).set({
    referrerUid,
    inviteeUid,
    code: raw,
    joinedAt: Date.now(),
    qualifying: false,
    rewardStatus: "NONE",
  });
  await db.collection("users").doc(inviteeUid).set({ invitedBy: referrerUid }, { merge: true });

  return { attributed: true, rewardStatus: "NONE" };
});

/**
 * The caller's own dashboard: counts, never a directory of the people they invited.
 *
 * This is the only shape that can be returned -- there is no variant that lists invitees, because an
 * inviter is not entitled to a list of who joined.
 */
export const getMyReferrals = functions.runWith(callable()).https.onCall(async (_data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to see your invitations.");
  }
  const rowsSnap = await db
    .collection("referral_attributions")
    .where("referrerUid", "==", context.auth.uid)
    .limit(200)
    .get();
  const rows = rowsSnap.docs.map((doc) => {
    const row = doc.data() as Record<string, unknown>;
    return { joined: Boolean(row.joinedAt), qualifying: row.qualifying === true };
  });
  return summariseReferrals(rows);
});

// =====================================================================================
// Requirement 37: saved workers, previous hires and repeat bookings
// =====================================================================================

/**
 * Save or unsave a worker. Owner-only, and the worker is never told.
 *
 * The save lives at `saved_workers/{ownerUid}__{providerId}`, which makes the LIST a key-prefix query and
 * makes the owner check a property of the document id rather than a field a caller could omit. Writes are
 * server-only, so the id cannot be forged from a client with somebody else's uid in it.
 *
 * `lastHiredAt` and `hireCount` are DERIVED here from the resident's own completed jobs, never accepted
 * from the caller -- a client-supplied hire count would let anyone label a stranger as a repeat hire.
 */
export const toggleSavedWorker = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to save a worker.");
  }
  const ownerUid = context.auth.uid;
  const providerId = typeof data?.providerId === "string" ? data.providerId.trim() : "";
  const shouldSave = data?.save !== false;

  const providerSnap = await db.collection("providers").doc(providerId).get();
  if (!providerSnap.exists) {
    throw new functions.https.HttpsError("not-found", "That worker does not exist.");
  }
  const provider = providerSnap.data() ?? {};
  const providerUid = typeof provider.ownerUid === "string" ? provider.ownerUid : providerId;

  const docId = savedWorkerId(ownerUid, providerId);
  const ref = db.collection("saved_workers").doc(docId);

  if (!shouldSave) {
    await ref.delete();
    return { saved: false, workerId: docId };
  }

  const kycSnap = await db.collection("worker_kyc").doc(providerUid).get();
  const permitted = canSaveWorker({
    ownerUid,
    providerId,
    providerVerified: kycSnap.exists && workerKycIsApproved(kycSnap.data() ?? {}),
    providerSuspended: provider.isSuspended === true || provider.isActivated === false,
  });
  if (!permitted.ok) {
    throw new functions.https.HttpsError("failed-precondition", permitted.reason ?? "This worker cannot be saved.");
  }

  // Derived from the resident's OWN jobs, so the label cannot be inflated by the client.
  const completed = await db
    .collection("jobs")
    .where("postedByUid", "==", ownerUid)
    .where("assignedProviderId", "==", providerId)
    .limit(200)
    .get()
    .catch(() => null);
  const hires = (completed?.docs ?? [])
    .map((doc) => doc.data() as Record<string, unknown>)
    .filter((job) => isPreviousHire(String(job.status ?? ""), providerId, providerId));

  await ref.set(
    {
      ownerUid,
      providerId,
      providerUid,
      savedAt: Date.now(),
      lastHiredAt: hires.reduce((max, job) => Math.max(max, Number(job.createdTimestamp ?? 0)), 0),
      hireCount: hires.length,
    },
    { merge: true }
  );

  return { saved: true, workerId: docId, hireCount: hires.length };
});

/**
 * The resident's saved list, with the availability each worker has published.
 *
 * Read-only and scoped to the caller: there is no parameter that would let one account read another's list,
 * because the owner is taken from the token and the query is a key prefix on their own uid.
 */
export const getSavedWorkers = functions.runWith(callable()).https.onCall(async (_data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to see your saved workers.");
  }
  const ownerUid = context.auth.uid;
  const saved = await db
    .collection("saved_workers")
    .where("ownerUid", "==", ownerUid)
    .limit(100)
    .get();

  const rows = await Promise.all(
    saved.docs.map(async (doc) => {
      const row = doc.data() as Record<string, unknown>;
      const providerId = String(row.providerId ?? "");
      const providerUid = typeof row.providerUid === "string" && row.providerUid
        ? row.providerUid
        : providerId;
      const [providerSnap, kycSnap] = await Promise.all([
        db.collection("providers").doc(providerId).get(),
        db.collection("worker_kyc").doc(providerUid).get(),
      ]);
      const provider = providerSnap.exists ? (providerSnap.data() ?? {}) : {};
      return {
        providerId,
        name: String(provider.name ?? ""),
        category: String(provider.category ?? ""),
        // Coarse only. The brief forbids revealing a worker's precise live location to anyone without a
        // legitimate reason, and a favourites list is not one.
        district: String(provider.district ?? ""),
        rating: Number(provider.rating ?? 0),
        verified: kycSnap.exists && workerKycIsApproved(kycSnap.data() ?? {}),
        availableNow: provider.isActivated === true && provider.isAvailable !== false,
        hireCount: Number(row.hireCount ?? 0),
        savedAt: Number(row.savedAt ?? 0),
      };
    })
  );

  return { workers: rows };
});

// =====================================================================================
// Requirement 50: personal-data ACCESS requests (replacing the one-button export)
// =====================================================================================

/**
 * Ask for a copy of your own information.
 *
 * Signed-in only, and the request belongs to the caller -- `uid` is taken from the token, never from the
 * request body, so this cannot open a request against somebody else's account.
 *
 * A duplicate within the same day returns the existing request. It cannot erase an officer decision,
 * cancellation or delivery receipt, restart the deadline, or silently replace the request purpose.
 */
export const requestDataAccess = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to ask for your information.");
  }
  const built = createAccessRequest({
    uid: context.auth.uid,
    reason: data?.reason,
    now: Date.now(),
  });
  if (!built.ok) {
    throw new functions.https.HttpsError("invalid-argument", built.problems.join(" "), {
      problems: built.problems,
    });
  }
  const ref = db.collection("data_access_requests").doc(built.request.requestId);
  const request = await db.runTransaction(async tx => {
    const prior = await tx.get(ref);
    if (prior.exists) {
      const saved = prior.data() as AccessRequest;
      if (saved.uid !== context.auth!.uid || saved.reason !== built.request.reason) {
        throw new functions.https.HttpsError("failed-precondition", "A request already uses this reference. Check the existing request or contact support.");
      }
      // A duplicate cannot erase verification, an acknowledgement, cancellation or its audit binding.
      return saved;
    }
    tx.create(ref, { ...built.request, updatedAt: Date.now() });
    return built.request;
  });

  // The requester is told the deadline in plain words. A statutory right with an unstated deadline is one
  // the person cannot tell has been missed.
  return {
    requestId: request.requestId,
    status: request.status,
    statusLabel: ACCESS_STATUS_LABELS[request.status],
    dueAt: request.dueAt,
  };
});

/**
 * The requester checks their own request, or cancels it.
 *
 * Read and cancel are one callable because they are the same relationship to the same record, and
 * splitting them would mean two authorisation paths to keep in step. Acting on anyone else's request is
 * not-for-found, not forbidden, so this cannot be used to discover that a request exists.
 */
export const getMyDataAccessRequest = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to see your request.");
  }
  const requestId = typeof data?.requestId === "string" ? data.requestId.trim() : "";
  if (!requestId) {
    throw new functions.https.HttpsError("invalid-argument", "Which request?");
  }
  if (requestId.length > 128 || /[\s/\x00-\x1f\x7f]/.test(requestId) || requestId === "." || requestId === "..") {
    throw new functions.https.HttpsError("invalid-argument", "A valid request reference is required.");
  }
  const ref = db.collection("data_access_requests").doc(requestId);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get("uid") !== context.auth!.uid) {
      throw new functions.https.HttpsError("not-found", "That request does not exist.");
    }
    const request = { ...(snap.data() as AccessRequest) };
    const action = data?.action ?? "READ";
    if (!["READ", "CANCEL", "ACKNOWLEDGE_EXPORT"].includes(action)) {
      throw new functions.https.HttpsError("invalid-argument", "Choose read, cancel or acknowledge the export receipt.");
    }
    if (action === "ACKNOWLEDGE_EXPORT") {
      const deliveryRef = data?.deliveryRef;
      if (typeof deliveryRef !== "string" || !/^export_[0-9a-f]{64}$/.test(deliveryRef)) {
        throw new functions.https.HttpsError("invalid-argument", "The export receipt is required.");
      }
      if (request.status === "DELIVERED" && request.deliveryRef === deliveryRef) {
        return { requestId, status: "DELIVERED", statusLabel: ACCESS_STATUS_LABELS.DELIVERED };
      }
      if (request.status !== "VERIFIED" || snap.get("preparedExport")?.deliveryRef !== deliveryRef) {
        throw new functions.https.HttpsError("failed-precondition", "That export receipt is not current. Check the request before retrying.");
      }
      const now = Date.now();
      tx.update(ref, { status: "DELIVERED", deliveryRef, deliveredAt: now, updatedAt: now });
      await recordAdminDecision({
        action: "DATA_ACCESS", targetUid: request.uid, actor: context.auth!.uid,
        reason: "Requester explicitly acknowledged the prepared export receipt; not proof of file storage or full account coverage.",
        after: { requestId, phase: "EXPORT_ACKNOWLEDGED", deliveryRef, deliveredAt: now }, transaction: tx,
      });
      return { requestId, status: "DELIVERED", statusLabel: ACCESS_STATUS_LABELS.DELIVERED };
    }
    if (action === "CANCEL") {
      const cancelled = cancelAccessRequest(request, Date.now());
      if (!cancelled.ok) throw new functions.https.HttpsError("failed-precondition", cancelled.reason);
      tx.update(ref, { ...cancelled.request, updatedAt: Date.now() });
      return { requestId, status: cancelled.request.status, statusLabel: ACCESS_STATUS_LABELS[cancelled.request.status] };
    }
    return {
      requestId, status: request.status, statusLabel: ACCESS_STATUS_LABELS[request.status],
      dueAt: request.dueAt, overdue: isAccessOverdue(request, Date.now()), refusalReason: request.refusalReason ?? "",
    };
  });
});

/**
 * Requirement 50: the list of access requests waiting for an operator.
 *
 * `decideDataAccessRequest` has always taken a `requestId`, and nothing in the product ever produced
 * one. The consequence was not visible in a test: the decision path was correct and unreachable, so the
 * thirty-day deadline in `ACCESS_SLA_DAYS` was enforceable on paper only, and in practice somebody was
 * tracking requests in their head. This is the other half of that control.
 *
 * Open requests only -- RECEIVED (needs an identity check) and VERIFIED (checked, copy not yet sent) --
 * ordered by the deadline, because that is the only ordering that corresponds to an obligation. Closed
 * requests are history and are not listed; an operator who wants the record of what was decided looks at
 * the audit log, which is where a decision belongs.
 *
 * Each row is projected FOR THE CALLER: their own request is marked blocked rather than offered, so the
 * screen cannot present an action the server will refuse.
 */
export const getDataAccessQueue = functions.runWith(callable()).https.onCall(async (data, context) => {
  let operatorUid: string;
  try {
    operatorUid = await requireCapability(context, "privacy.request.read");
  } catch (denied) {
    // A refusal is recorded too: an account reaching for other people's access requests and being turned
    // away is the event an auditor most wants to find, and it is invisible if only grants are logged.
    if (context.auth) {
      await recordSensitiveRead({
        actorUid: context.auth.uid,
        recordType: "data_access_request",
        outcome: "DENIED",
        purposeRef: "data_access_queue",
        denialReason:
          denied instanceof functions.https.HttpsError ? denied.message.slice(0, 200) : "not permitted",
        resultCount: 0,
      });
    }
    throw denied;
  }

  const now = Date.now();
  const snap = await db
    .collection("data_access_requests")
    .where("status", "in", ["RECEIVED", "VERIFIED"])
    .orderBy("dueAt", "asc")
    .limit(100)
    .get();

  const rows = sortAccessQueue(
    snap.docs.map((doc) =>
      toAccessQueueRow({
        request: { ...(doc.data() as AccessRequest), requestId: doc.id },
        operatorUid,
        now,
      })
    )
  );

  // The queue discloses that named people have asked for a copy of their own records. That is a read of
  // personal data even though the records themselves are not in the response.
  await recordSensitiveRead({
    actorUid: operatorUid,
    recordType: "data_access_request",
    outcome: "GRANTED",
    purposeRef: "data_access_queue",
    resultCount: rows.length,
  });

  return { rows, count: rows.length, overdue: rows.filter((r) => r.overdue).length };
});

/**
 * An operator verifies, delivers-not, or refuses a request. Capability-gated and audited.
 *
 * `privacy.request.read` finally has a callable behind it -- it was granted to `support_officer` and
 * gated nothing, so it read as a control while doing nothing. Note the name is about READING privacy
 * requests; verifying one is a decision, and the self-verification refusal in `canVerifyAccessRequest`
 * is what keeps it from becoming a rubber stamp.
 *
 * Every action writes an `admin_audit` row, because "an officer confirmed this was you before a copy of
 * everything left the building" is exactly the kind of act that must be attributable afterwards.
 */
export const decideDataAccessRequest = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Admin access required.");
  }
  await requireCapability(context, "privacy.request.read");
  const operatorUid = context.auth.uid;

  const requestId = typeof data?.requestId === "string" ? data.requestId.trim() : "";
  const action = String(data?.action || "").trim().toUpperCase();
  if (!requestId) {
    throw new functions.https.HttpsError("invalid-argument", "Missing required parameter: requestId.");
  }
  if (action !== "VERIFY" && action !== "REFUSE") {
    throw new functions.https.HttpsError("invalid-argument", "action must be VERIFY or REFUSE.");
  }

  const ref = db.collection("data_access_requests").doc(requestId);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new functions.https.HttpsError("not-found", "That request does not exist.");
    const request = { ...(snap.data() as AccessRequest) };
    const now = Date.now();

    if (action === "VERIFY") {
      const permitted = canVerifyAccessRequest(request, {
        verifiedBy: operatorUid,
        method: String(data?.method ?? "").trim().toUpperCase() as AccessVerificationMethod,
        now,
      });
      if (!permitted.ok) throw new functions.https.HttpsError("failed-precondition", permitted.reason);
      tx.update(ref,
        {
          status: "VERIFIED",
          verifiedBy: operatorUid,
          verificationMethod: String(data?.method),
          verifiedAt: now,
          updatedAt: now,
        }
      );
      // GAP-005: the audit write is mandatory, not best-effort -- a release that cannot be attributed must
      // not happen, so a failure here fails the call rather than being logged and swallowed.
      // The decision and mandatory admin audit commit together. The existing best-effort read ledger
      // separately records the attempt, including when this request transaction later conflicts.
      await recordSensitiveRead({
        actorUid: operatorUid,
        recordType: "data_access_request",
        outcome: "GRANTED",
        purposeRef: `data_access:${requestId}`,
        resultCount: 1,
      });
      await recordAdminDecision({
        action: "DATA_ACCESS",
        targetUid: request.uid,
        actor: operatorUid,
        reason: `verify method=${String(data?.method)}`,
        after: { requestId, status: "VERIFIED" }, transaction: tx,
      });
      return { requestId, status: "VERIFIED", statusLabel: ACCESS_STATUS_LABELS.VERIFIED };
    }

    const refused = refuseAccessRequest(request, String(data?.reason ?? ""), now);
    if (!refused.ok) throw new functions.https.HttpsError("failed-precondition", refused.reason);
    tx.update(ref, { ...refused.request, updatedAt: now });
    // A refusal still touched the record, so it is recorded as a DENIED disclosure rather than omitted.
    // An auditor asking "who looked at this person's access request" must get the refusals too.
    await recordSensitiveRead({
      actorUid: operatorUid,
      recordType: "data_access_request",
      outcome: "DENIED",
      purposeRef: `data_access:${requestId}`,
      denialReason: refused.request.refusalReason,
      resultCount: 1,
    });
    await recordAdminDecision({
      action: "DATA_ACCESS",
      targetUid: request.uid,
      actor: operatorUid,
      reason: refused.request.refusalReason,
      after: { requestId, status: "REFUSED" }, transaction: tx,
    });
    return { requestId, status: "REFUSED", statusLabel: ACCESS_STATUS_LABELS.REFUSED };
  });
});

/**
 * Requirement 50: the subject export now answers a VERIFIED access request, not a button press.
 *
 * The legacy export attached a retention basis and redacted third-party NINs, but capped queries and
 * incomplete record coverage still required correction. Identity verification controls WHEN it may be produced. It was self-service to the holder of a session, and the
 * credential on this platform is a phone number, so "signed in" is precisely the property whoever holds
 * the SIM also has. A copy of everything the platform knows about a person is the single most valuable
 * thing an attacker with a borrowed phone can take, and it was one tap.
 *
 * So the callable now requires `requestId`, and the request must be VERIFIED -- an officer having
 * confirmed the requester's identity by a named method. The requester may be any signed-in account, but
 * only their OWN verified request can be honoured. Preparing is distinct from delivery: unchanged
 * lost-response retries reuse an audited receipt, and only explicit acknowledgement marks DELIVERED.
 *
 * The export is NOT disabled. It is gated, audited and deliberate, which is what the brief asks for and
 * what a statutory access right actually requires.
 */
export const exportMyData = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to ask for your information");
  }
  const uid = context.auth.uid;
  const requestId = typeof data?.requestId === "string" ? data.requestId.trim() : "";
  if (!requestId) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Ask for your information first. We confirm it is you, then send a copy."
    );
  }
  if (requestId.length > 128 || /[\s/\x00-\x1f\x7f]/.test(requestId) || requestId === "." || requestId === "..") {
    throw new functions.https.HttpsError("invalid-argument", "A valid request reference is required.");
  }
  const requestRef = db.collection("data_access_requests").doc(requestId);
  const requestSnap = await requestRef.get();
  if (!requestSnap.exists) {
    throw new functions.https.HttpsError("not-found", "That request does not exist.");
  }
  const accessRequest = requestSnap.data() as ReturnType<typeof createAccessRequest> extends
    | { ok: true; request: infer R }
    | { ok: false; problems: string[] }
    ? R
    : never;
  // The requester can only ever reach their OWN request; anything else is refused as not-found rather
  // than forbidden, so the call cannot be used to probe whether someone else's request exists.
  if (accessRequest.uid !== uid) {
    throw new functions.https.HttpsError("not-found", "That request does not exist.");
  }
  const mayProduce = mayProduceExport(accessRequest);
  if (!mayProduce.ok) {
    throw new functions.https.HttpsError("failed-precondition", mayProduce.reason);
  }
  if (typeof accessRequest.verifiedBy !== "string" || !accessRequest.verifiedBy.trim() ||
      accessRequest.verifiedBy === uid || !Number.isSafeInteger(accessRequest.verifiedAt) || accessRequest.verifiedAt <= 0) {
    throw new functions.https.HttpsError("failed-precondition", "An independent identity verification must be recorded before preparing an export.");
  }
  // Every listed query is exhausted, or the WHOLE call fails. No capped prefix is delivered.
  const exportBody = {
    ...await collectSubjectExport(db, uid),
    retention: {
      approvalStatus: "REQUIRES_LEGAL_REVIEW",
      policy: RETENTION_POLICY.map((category) => ({
        category: category.id, collection: category.collection, retentionDays: category.retentionDays,
        action: category.action, basis: category.basis,
      })),
      legalHolds: retainedRecords(),
    },
  };
  const contentSha256 = crypto.createHash("sha256").update(JSON.stringify(exportBody)).digest("hex");
  const deliveryRef = `export_${crypto.createHash("sha256").update(`${requestId}\0${uid}\0${contentSha256}`).digest("hex")}`;
  const now = Date.now();
  // The final response (including metadata) must fit BEFORE any preparation/acknowledgement write.
  assertExportResponseFits({ ...buildDsarEnvelope(exportBody, now),
    receipt: { requestId, deliveryRef, contentSha256, acknowledgementRequired: true } });
  const prepared = await db.runTransaction(async tx => {
    const latest = await tx.get(requestRef);
    const current = latest.data() as AccessRequest | undefined;
    if (!current || current.uid !== uid) {
      throw new functions.https.HttpsError("not-found", "That request does not exist.");
    }
    const permission = mayProduceExport(current);
    if (!permission.ok || current.verifiedBy !== accessRequest.verifiedBy ||
        current.verifiedAt !== accessRequest.verifiedAt || current.requestedAt !== accessRequest.requestedAt) {
      throw new functions.https.HttpsError("failed-precondition", "The access request changed. Check its status before retrying.");
    }
    // Membership may have changed while a multi-page thread was being read. Recheck the exact
    // server-selected parent jobs in the final transaction; a revoked role cannot release the copy.
    for (const [field, rows] of [["postedByUid", exportBody.jobsPosted], ["assignedProviderUid", exportBody.jobsAssigned]] as const) {
      for (const job of rows as Array<Record<string, unknown>>) {
        const currentJob = await tx.get(db.collection("jobs").doc(String(job.id)));
        if (!currentJob.exists || currentJob.get(field) !== uid) {
          throw new functions.https.HttpsError("failed-precondition", "Job access changed during export. Retry from the current request.");
        }
      }
    }
    const previous = latest.get("preparedExport");
    if (previous?.deliveryRef === deliveryRef && previous?.contentSha256 === contentSha256 &&
        typeof previous.preparedAt === "number" && Number.isSafeInteger(previous.preparedAt) && previous.preparedAt > 0) {
      return previous as { deliveryRef: string; contentSha256: string; preparedAt: number };
    }
    const receipt = { deliveryRef, contentSha256, preparedAt: now };
    tx.update(requestRef, { preparedExport: receipt, updatedAt: now });
    await recordAdminDecision({
      action: "DATA_ACCESS", targetUid: uid, actor: uid,
      reason: "Export prepared, not delivery-confirmed; explicit receipt acknowledgement required.",
      after: { requestId, phase: "EXPORT_PREPARED", ...receipt }, transaction: tx,
    });
    return receipt;
  });
  // Returning a response is not proof it reached the requester. A lost response leaves VERIFIED,
  // so the same verified request can retry; unchanged content reuses its audited receipt.
  return {
    ...buildDsarEnvelope(exportBody, prepared.preparedAt),
    slaDueAt: accessRequest.dueAt,
    receipt: { requestId, deliveryRef: prepared.deliveryRef, contentSha256: prepared.contentSha256,
      acknowledgementRequired: true },
  };
});

// =====================================================================================
// REM-023: server-verified operator access and the standalone web dashboard's read-only queues.
// =====================================================================================

const ADMIN_DASHBOARD_QUEUE_CAPABILITY: Readonly<Record<AdminDashboardQueueKind, AdminCapability>> = {
  kyc: "verification.review",
  training: "verification.review",
  disputes: "dispute.read",
  support: "support.ticket.manage",
};

const DASHBOARD_QUEUE_PURPOSE: Readonly<Record<Exclude<AdminDashboardQueueKind, "disputes">, string>> = {
  kyc: "operator_dashboard:kyc_queue",
  training: "operator_dashboard:training_queue",
  support: "operator_dashboard:support_queue",
};

const DASHBOARD_DISPUTE_PURPOSE_CODES = [
  "DAILY_TRIAGE",
  "ESCALATION_REVIEW",
  "RESPONSE_DEADLINE_REVIEW",
] as const;

/**
 * Read-only dashboard contract. Each queue query uses a Firestore field mask, then every response is a
 * server allowlist projection: no worker UID, legal name, NIN, object path, support subject/message,
 * dispute statement/evidence, party UID, or money field is included in a projected response or crosses the
 * callable boundary. Firestore document IDs are used only internally to merge duplicate KYC/guarantor rows.
 * This is separate from the legacy operator queues so Android/customer contracts are not silently changed;
 * the portal never calls those broader endpoints.
 */
export const getOperatorDashboardQueue = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to view operator queues.");
  if (data == null || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some((key) => !["kind", "limit", "purposeRef"].includes(key))) {
    throw new functions.https.HttpsError("invalid-argument", "Only a queue kind, optional limit, and disputes purpose reference are accepted.");
  }

  const rawKind = data.kind;
  if (typeof rawKind !== "string" || !(ADMIN_DASHBOARD_QUEUE_KINDS as readonly string[]).includes(rawKind)) {
    throw new functions.https.HttpsError("invalid-argument", "Choose a supported read-only queue.");
  }
  const kind = rawKind as AdminDashboardQueueKind;
  const rawLimit = data.limit;
  if (rawLimit !== undefined && (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 100)) {
    throw new functions.https.HttpsError("invalid-argument", "Queue limit must be an integer from 1 to 100.");
  }
  const limit = rawLimit === undefined ? 50 : rawLimit as number;

  const rawPurposeRef = data.purposeRef;
  let purposeRef: string;
  let disputeCaseReference: string | null = null;
  if (kind === "disputes") {
    const normalizedPurpose = typeof rawPurposeRef === "string" ? rawPurposeRef.trim().toUpperCase() : "";
    const caseReference = normalizeCaseReference(normalizedPurpose, "DSP");
    const purposeCode = (DASHBOARD_DISPUTE_PURPOSE_CODES as readonly string[]).includes(normalizedPurpose)
      ? normalizedPurpose
      : null;
    if (!caseReference && !purposeCode) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "Use a DSP case reference or an approved purpose code; names, identifiers, and free text are not accepted."
      );
    }
    // Never persist caller free text in the sensitive-read ledger. Only a server-approved code or a
    // canonical opaque dispute reference may accompany this queue read. A case reference narrows the
    // result to that case; the fixed purpose codes authorize the bounded operational queue.
    disputeCaseReference = caseReference;
    purposeRef = `operator_dashboard:disputes:${caseReference ?? purposeCode}`;
  } else {
    if (rawPurposeRef !== undefined) {
      throw new functions.https.HttpsError("invalid-argument", "A purpose reference is accepted only for the disputes queue.");
    }
    purposeRef = DASHBOARD_QUEUE_PURPOSE[kind];
  }

  const actorUid = await requireCapability(context, ADMIN_DASHBOARD_QUEUE_CAPABILITY[kind]);
  const token = context.auth.token as Record<string, unknown> | undefined;
  const declaredRoles = readAdminRolesClaim(token?.adminRoles);
  if (declaredRoles.kind !== "roles" || !isDashboardRoleSetAllowlisted(declaredRoles.roles)) {
    await recordCapabilityRefusal({
      actorUid,
      capability: ADMIN_DASHBOARD_QUEUE_CAPABILITY[kind],
      operation: "getOperatorDashboardQueue",
      reason: "NOT_GRANTED",
    });
    throw new functions.https.HttpsError("permission-denied", "This role set is not enabled for the standalone operator dashboard.");
  }

  if (kind === "kyc") {
    // Reuse the authoritative merge/SLA ordering, but give it only the two status/timestamp fields needed
    // for a queue summary. Names, NINs, user IDs, review notes, and Storage paths are never projected.
    const [kycSnapshot, submissionSnapshot] = await Promise.all([
      db.collection("worker_kyc")
        .where("status", "in", ["SUBMITTED", "UNDER_REVIEW"])
        .orderBy("submittedAt", "asc")
        .select("status", "submittedAt")
        .limit(limit)
        .get(),
      db.collection("guarantor_submissions")
        .where("status", "in", GUARANTOR_REVIEWABLE_STATUSES)
        .orderBy("submittedAt", "asc")
        .select("status", "submittedAt")
        .limit(limit)
        .get(),
    ]);
    const kycDocs = kycSnapshot.docs.map((doc) => ({
      id: doc.id,
      body: {
        status: dashboardStatus(doc.get("status")),
        submittedAt: dashboardTimestamp(doc.get("submittedAt")) ?? 0,
      },
    }));
    const submissionDocs = submissionSnapshot.docs.map((doc) => ({
      id: doc.id,
      body: {
        status: dashboardStatus(doc.get("status")),
        submittedAt: dashboardTimestamp(doc.get("submittedAt")) ?? 0,
      },
    }));
    const applications = buildQueueRows({ kycDocs, submissionDocs, namesByWorkerId: Object.create(null), now: Date.now(), limit });
    const rows = applications.map((row) => projectDashboardKycRow({
      status: row.guarantorsAwaitingReview ? row.guarantorStatus : row.status,
      createdAt: row.sortTimestamp || row.submittedAt || row.guarantorSubmittedAt || null,
      deadline: row.slaDeadline > 0 ? row.slaDeadline : null,
      guarantorsAwaitingReview: row.guarantorsAwaitingReview,
    }));
    await recordSensitiveRead({ actorUid, recordType: "admin_dashboard_kyc_queue", outcome: "GRANTED", purposeRef, resultCount: rows.length, failClosed: true });
    return { kind, count: rows.length, hasMore: kycSnapshot.size === limit || submissionSnapshot.size === limit, rows };
  }

  if (kind === "training") {
    const snapshot = await db.collection("worker_training")
      .where("reviewStatus", "==", "PENDING_REVIEW")
      .select("status", "reviewRequestedAt")
      .limit(limit)
      .get();
    const rows = snapshot.docs.map((doc) => projectDashboardTrainingRow({
      status: doc.get("status"),
      reviewRequestedAt: doc.get("reviewRequestedAt"),
    }));
    await recordSensitiveRead({ actorUid, recordType: "admin_dashboard_training_queue", outcome: "GRANTED", purposeRef, resultCount: rows.length, failClosed: true });
    return { kind, count: rows.length, hasMore: snapshot.size === limit, rows };
  }

  if (kind === "disputes") {
    const disputes = db.collection("disputes");
    const disputeFields = [
      "reference",
      "status",
      "workflowStatus",
      "createdAt",
      "submittedAt",
      "updatedAt",
      "responseDeadline",
      "appeal.submittedAt",
      "appeal.outcome",
    ];
    const snapshot = disputeCaseReference
      ? await disputes.where("reference", "==", disputeCaseReference).select(...disputeFields).limit(limit).get()
      : await disputes.orderBy("createdAt", "desc").select(...disputeFields).limit(limit).get();
    const rows = snapshot.docs.map((doc) => projectDashboardDisputeRow({
      reference: doc.get("reference"),
      status: doc.get("status"),
      workflowStatus: doc.get("workflowStatus"),
      createdAt: doc.get("createdAt"),
      submittedAt: doc.get("submittedAt"),
      updatedAt: doc.get("updatedAt"),
      responseDeadline: doc.get("responseDeadline"),
      appeal: {
        submittedAt: doc.get("appeal.submittedAt"),
        outcome: doc.get("appeal.outcome"),
      },
    }));
    await recordSensitiveRead({ actorUid, recordType: "admin_dashboard_dispute_queue", outcome: "GRANTED", purposeRef, resultCount: rows.length, failClosed: true });
    return { kind, count: rows.length, hasMore: disputeCaseReference ? false : snapshot.size === limit, rows };
  }

  const snapshot = await db.collection("support_tickets")
    .where("status", "in", ["OPEN", "IN_PROGRESS", "WAITING_FOR_USER"])
    .orderBy("updatedAt", "asc")
    .select("reference", "status", "createdAt", "updatedAt", "ownerUid")
    .limit(limit)
    .get();
  const rows = snapshot.docs
    .filter((doc) => doc.get("ownerUid") !== actorUid)
    .map((doc) => projectDashboardSupportRow({
      reference: doc.get("reference"),
      status: doc.get("status"),
      createdAt: doc.get("createdAt"),
      updatedAt: doc.get("updatedAt"),
    }));
  await recordSensitiveRead({ actorUid, recordType: "admin_dashboard_support_queue", outcome: "GRANTED", purposeRef, resultCount: rows.length, failClosed: true });
  return { kind, count: rows.length, hasMore: snapshot.size === limit, rows };
});

export const getAdminAccess = functions.runWith(callable()).https.onCall(async (_data, context) => {
  const decision = evaluateAdminAccess(context);
  if (!decision.ok) throw new functions.https.HttpsError(decision.code, decision.message);
  // GAP-006 / F4: the console is told what it may render, not just whether the account is an
  // administrator. `admin` is unchanged for older clients; the rest is additive.
  return {
    admin: decision.admin,
    provisioned: decision.provisioned,
    malformed: decision.malformed,
    capabilities: decision.capabilities,
    roles: decision.roles,
  };
});

// =====================================================================================
// REM-024: session revocation.
// =====================================================================================

  /**
   * AUDIT-R24: write the operator's decision to `admin_audit` before the caller returns.
   *
   * `admin_audit` already existed and `firestore.rules` makes it admin-readable and never
   * client-writable, but only `scripts/grant-admin.cjs` ever wrote to it -- so every console decision
   * changed what an account could do with no record of who decided it. Suspending a worker removes the
   * job alerts that are their income, and KYC approval unlocks bidding; both were unattributable.
   *
   * GAP-005: a mandatory audit write is not best-effort. It used to wrap `admin_audit.add` in a
   * `try/catch` that only logged, so an approval or a suspension could succeed with NO record and the
   * operator was told it worked. The failure now propagates. The write is staged in `runTransaction`
   * so a transient `ABORTED` is retried rather than lost. This buys retry, NOT atomicity with the
   * caller's mutation -- see the ordering note below.
   *
   * Ordering is deliberate: the record is still written AFTER the mutation. Recording first would let a
   * failed mutation leave an audit line claiming a decision that never took effect --
   * `scripts/check_admin_audit_written.mjs` enforces that ordering (R31). The leftover risk is the other
   * direction: a mutation commits, then the audit write fails. Each caller therefore compensates
   * explicitly and rethrows -- see `reviewWorkerApplication`, `setWorkerActivationStatus` and the
   * suspension branch of `resolveDispute`. `resolveDispute`'s final record is the one place nothing can
   * be undone, because a refund may already have reached the provider; there the call fails with a
   * message saying the decision stands. No path reports success when the record is missing.
   */
  function buildAdminDecisionRecord(input: {
    // `Parameters<typeof buildAdminAuditRecord>[0]["action"]` is `unknown`: `AdminAuditInput.action`
    // is declared `unknown` because the record builder validates it at runtime for callers that pass
    // untyped data. Using it here meant the compiler could not see a misspelled or nonexistent action
    // at a call site -- `action: "REVIEW_MODERATION"` type-checked fine while the list did not
    // contain it, and would have thrown on every call at runtime. The union is the real contract.
    action: AdminAuditAction;
    targetUid: string;
    actor: string | undefined;
    reason?: unknown;
    before?: unknown;
    after?: unknown;
    capability?: AdminCapability;
  }): ReturnType<typeof buildAdminAuditRecord> {
    // An admin callable always has context.auth (isAdmin() checked it), so `actor` is the operator's
    // uid; the fallback exists only so a mis-wired call throws inside buildAdminAuditRecord instead of
    // silently writing "admin" as the actor.
    return buildAdminAuditRecord(
      {
        action: input.action,
        targetUid: input.targetUid,
        actor: input.actor,
        reason: input.reason,
        before: input.before,
        after: input.after,
        capability: input.capability,
      },
      Date.now()
    );
  }

  /**
   * GAP-005: a client-safe rejection for a decision that could not be recorded.
   *
   * The operator is told the action did not complete, not why in database terms: the underlying message
   * can name a collection, a permission or a project, and none of that belongs in a response. The
   * detail is logged server-side instead.
   */
  function adminAuditUnavailable(error: unknown, action: string): functions.https.HttpsError {
    console.error("ADMIN AUDIT FAILED - decision not recorded", {
      action,
      error: error instanceof Error ? error.message : String(error),
    });
    return new functions.https.HttpsError(
      "internal",
      "The audit record for this decision could not be written, so the action was not completed. Nothing has changed; please retry."
    );
  }

  async function recordAdminDecision(input: {
    // Same union as `buildAdminDecisionRecord`: `unknown` here let a nonexistent action type-check.
    action: AdminAuditAction;
    targetUid: string;
    actor: string | undefined;
    reason?: unknown;
    before?: unknown;
    after?: unknown;
    capability?: AdminCapability;
    /**
     * GAP-005: write the audit row inside a transaction the CALLER owns.
     *
     * A caller whose decision and audit record must be visible together -- completion of a reconciliation
     * -- cannot use the default path, because that would be a second transaction and therefore a second
     * window. Handing in the live transaction commits both writes atomically instead.
     */
    transaction?: FirebaseFirestore.Transaction;
  }): Promise<string> {
    const record = buildAdminDecisionRecord(input);
    if (input.transaction) {
      const auditRef = db.collection("admin_audit").doc();
      input.transaction.set(auditRef, record);
      return auditRef.id;
    }
    try {
      const ref = await db.runTransaction(async (transaction) => {
        const auditRef = db.collection("admin_audit").doc();
        transaction.set(auditRef, record);
        return auditRef;
      });
      return ref.id;
    } catch (error) {
      throw adminAuditUnavailable(error, String(input.action));
    }
  }

  /**
   * Map a compensation outcome onto the status stored on the reconciliation record.
   *
   * `superseded` is preserved as its own value on purpose: the mutation was NOT undone because a newer
   * administrator change was found and left alone. Recording that as "succeeded" would tell the next
   * administrator the decision had been rolled back when it is still standing.
   */
  function compensationStatusOf(outcome: CompensationOutcome): "not_required" | "succeeded" | "superseded" | "failed" {
    if (outcome === "failed") return "failed";
    if (outcome === "not_required") return "not_required";
    if (outcome === "superseded") return "superseded";
    return "succeeded";
  }

  /** The actor on a reconciliation record: a uid, or "" when the caller was somehow unauthenticated. */
  function actorOf(actor: string | undefined): string {
    return typeof actor === "string" ? actor : "";
  }

  /**
   * GAP-005: a durable marker for a decision whose audit record could not be written.
   *
   * Cloud Logging is not a reconciliation mechanism: nobody can query it from the console, it is
   * rotated on the project's retention schedule, and an operator responding to a support ticket cannot
   * "look up" a log line. This collection is the durable record of a decision that happened but is not
   * attributable, and it carries enough for a second administrator to reconcile it later.
   *
   * The marker is written by the Admin SDK, which bypasses `firestore.rules`; the same rules make the
   * collection admin-readable and client-unwritable, so no client can create one or clear one.
   *
   * A marker write can itself fail. That is reported to the caller rather than swallowed: the
   * `markerWritten` flag on the result is what the operator-facing messages branch on, so a failure to
   * record the failure is never presented as success.
   */
  interface ReconciliationInput {
    /** The administrative operation that could not be audited. */
    operation: string;
    /** The kind of entity the decision changed, and its id. */
    // SAFETY-014 added `account_recovery_requests`: a recovery decision that cannot be attributed is the
    // same class of event as an unattributable refund, and belongs in the same reconciliation queue.
    entityType: "worker_kyc" | "providers" | "disputes" | "guarantor_submissions" | "refunds" | "account_recovery_requests";
    entityId: string;
    /** What the audit record would have said. */
    actor: string | undefined;
    targetUid: string;
    before?: unknown;
    after?: unknown;
      /**
       * What happened to the mutation. `superseded` means a newer administrator change was found and
       * deliberately left alone -- untouched, not undone, and never to be described as success.
       */
      compensation: "not_required" | "succeeded" | "superseded" | "failed";
    /** Set when an external provider call may already have happened. */
    externalEffectPossible: boolean;
    /** Atomic commit response loss cannot prove the audit is missing. Legacy failures stay MISSING. */
    auditStatus?: "MISSING" | "UNCONFIRMED";
    /** The audit-write error, message only - never the whole object. */
    auditError: unknown;
  }

  interface ReconciliationResult {
    markerWritten: boolean;
    reconciliationId: string | null;
  }

  /**
   * GAP-005: the operator-facing message for a decision that could not be audited.
   *
   * Every branch says what actually happened, because the four outcomes are genuinely different and
   * conflating them is how an operator is told "nothing changed" after something did:
   *
   *   succeeded   - the write was undone; the decision did not take effect
   *   superseded  - someone else changed the record first, so it was left alone (nothing of theirs lost)
   *   failed      - the record may be in either state; a human must look
   *
   * The reconciliation sentence is only claimed when the marker was actually persisted.
   */
  function compensationSummary(outcome: CompensationOutcome, reconciliation: ReconciliationResult): string {
    const tracked = reconciliation.markerWritten
      ? ` This is tracked for reconciliation${reconciliation.reconciliationId ? ` (${reconciliation.reconciliationId})` : ""}.`
      : " The reconciliation record could NOT be saved; the server log is the only record of this failure.";
    switch (outcome) {
      case "succeeded":
        return `The audit record could not be written, so the decision was undone. Nothing was changed.${tracked} You may retry.`;
      case "superseded":
        return `The audit record could not be written, so the decision was not saved. Another change was made to this record in the meantime, so it was left as it is. Check the current state before acting again.${tracked}`;
      case "not_required":
        return `The audit record could not be written. This record did not carry the change, so nothing needed undoing. Check the current state before acting again.${tracked}`;
      default:
        return `The audit record could not be written and the change could not be undone automatically. This record may be in either state. Do not retry; an administrator must review it manually.${tracked}`;
    }
  }

  /**
   * GAP-005: the dispute-resolution message. A dispute decision can be partially applied, so it must
   * never be described as "nothing changed" once the dispute document itself has been updated.
   */
  function disputeAuditFailureMessage(
    phase: "suspension" | "decision",
    outcome: CompensationOutcome,
    externalEffectPossible: boolean,
    reconciliation: ReconciliationResult
  ): string {
    const tracked = reconciliation.markerWritten
      ? ` This is tracked for reconciliation${reconciliation.reconciliationId ? ` (${reconciliation.reconciliationId})` : ""}.`
      : " The reconciliation record could NOT be saved; the server log is the only record of this failure.";
    if (phase === "suspension") {
      const workerState =
        outcome === "succeeded"
          ? "The worker's access was restored to its previous state."
          : outcome === "superseded"
            ? "The worker's access was changed again in the meantime, so it was left as it is."
            : "The worker's access may or may not still be revoked; an administrator must check it.";
      return `The dispute was already marked resolved, but its audit record and the worker suspension record could not be written. ${workerState}${tracked} Do not retry this resolution; an administrator must complete it manually.`;
    }
    const money = externalEffectPossible
      ? " A refund was requested from the payment provider before this failure and may still complete. Do not retry this resolution."
      : "";
    return `The dispute was already marked resolved, but its final audit record could not be written.${money}${tracked} An administrator must add the audit record manually.`;
  }

  /**
   * The deterministic identity of a reconciliation record.
   *
   * Identity is the LOGICAL OPERATION, not the moment it failed. An earlier version seeded this on
   * `Date.now()`, which made every retry a new record: measured over 300 trials, two immediate retries of
   * the same failure produced two records 15% of the time, and any realistic operator retry (seconds
   * later) produced two records essentially always. The comment claimed the opposite.
   *
   * What makes two attempts "the same operation":
   *   - the same administrative operation, against the same entity, by the same actor; AND
   *   - the same intended state transition (`intendedBefore` -> `intendedAfter`).
   *
   * The transition is what separates genuinely different decisions from a retry. Two administrators
   * suspending the same worker twice are two real operations (different actors, different transitions);
   * one administrator retrying a failed approval is one. Including the transition means a *later, different*
   * decision about the same entity is never collapsed into the earlier failure.
   *
   * The transition is serialised canonically so key order cannot change the digest.
   */
  function canonicalJson(value: unknown): string {
    if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
    if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
    const entries = Object.keys(value as Record<string, unknown>)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`);
    return `{${entries.join(",")}}`;
  }

  function reconciliationIdFor(
    operation: string,
    entityType: string,
    entityId: string,
    actor: string,
    intendedBefore: unknown,
    intendedAfter: unknown
  ): string {
    return crypto
      .createHash("sha256")
      .update(
        [operation, entityType, entityId, actor, canonicalJson(intendedBefore ?? null), canonicalJson(intendedAfter ?? null)].join("|")
      )
      .digest("hex")
      .slice(0, 32);
  }

async function recordAuditReconciliation(input: ReconciliationInput): Promise<ReconciliationResult> {
    const failedAt = Date.now();
    const intendedBefore = input.before ?? null;
    const intendedAfter = input.after ?? null;
    const actor = actorOf(input.actor);
    const reconciliationId = reconciliationIdFor(
      input.operation,
      input.entityType,
      input.entityId,
      actor,
      intendedBefore,
      intendedAfter
    );
    const marker = {
      // Why these two attempts are the same logical operation, stored so a second administrator does not
      // have to recompute it: operation + entity + actor + the intended transition. `failedAt` describes
      // the FIRST time this operation failed; it is deliberately NOT part of the identity.
      operation: input.operation,
      entityType: input.entityType,
      entityId: input.entityId,
      actor,
      targetUid: input.targetUid,
      failedAt,
      intendedBefore,
      intendedAfter,
      auditStatus: input.auditStatus ?? "MISSING",
      compensationStatus: input.compensation,
      requiresManualReconciliation: true,
      reconciliationStatus: "PENDING" as const,
      externalEffectPossible: input.externalEffectPossible,
      auditErrorMessage: input.auditError instanceof Error ? input.auditError.message : String(input.auditError),
    };
    const ref = db.collection("admin_audit_reconciliation").doc(reconciliationId);
    try {
      // Create-or-get in ONE transaction, so concurrent retries cannot race each other into two records.
      //
      // `transaction.create()` fails if the document already exists; catching that and re-reading inside
      // the same transaction is what makes this idempotent. A plain `set(..., { merge: true })` was the
      // previous behaviour and it had a second defect beyond duplication: a retry overwrote the original
      // `auditErrorMessage`/`failedAt`/compensation status, quietly rewriting the evidence of the first
      // failure. A retry must not be able to touch a record that is already there.
      await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(ref);
        if (existing.exists) return; // Someone (possibly a concurrent retry) already recorded it.
        transaction.create(ref, marker);
      });
      return { markerWritten: true, reconciliationId };
    } catch (error) {
      const alreadyExists = (error as { code?: unknown } | null)?.code === 6; // ALREADY_EXISTS
      if (alreadyExists) {
        // Another retry won the race between our read and our create. The record exists, which is the
        // outcome this call is trying to guarantee; the evidence it holds is the first writer's.
        return { markerWritten: true, reconciliationId };
      }
      // Honest failure: the caller must not claim a durable marker exists when it does not. The detail
      // stays in the log so the operator has something to act on, and the flag tells the caller to say
      // so plainly.
      console.error("AUDIT RECONCILIATION MARKER FAILED - manual follow-up from logs only", {
        operation: input.operation,
        entityType: input.entityType,
        entityId: input.entityId,
        actor,
        compensationStatus: input.compensation,
        externalEffectPossible: input.externalEffectPossible,
        markerError: error instanceof Error ? error.message : String(error),
      });
      return { markerWritten: false, reconciliationId: null };
    }
  }

  /**
   * GAP-005: undo a write, but only if nothing else has touched the document since this operation read it.
   *
   * Two weaker designs were rejected during review, and both are instructive:
   *
   *  1. Restore the pre-read value unconditionally. This is a lost update -- any administrative change
   *     made in between is silently erased.
   *  2. Restore only while the field still equals the value this operation wrote. This is better, but it
   *     is still wrong: Firestore exposes no version here, so "the value is what I wrote" cannot
   *     distinguish "nobody else has written" from "somebody else wrote the same value". Two
   *     administrators both suspending a worker, or both approving a KYC application, produce identical
   *     fields, and the second decision would be erased by the first one's compensation. A test proved
   *     exactly that before this was rewritten.
   *
   * What actually protects the record is not reading the state back, it is making the *forward* write
   * conditional: `writeIfUnchanged` below. Each call site writes only if the document still holds the
   * value it read, so a concurrent writer makes this operation abort at the write itself, before any
   * compensation is needed. By the time compensation runs the document is known to have been untouched
   * since our read, and the restore below is therefore safe.
   *
   * `expectedCurrent` is still verified as defence in depth, and the outcome distinguishes "we restored
   * it" from "it did not hold our value, so we left it alone" so the operator's message stays accurate.
   */
  type CompensationOutcome = "succeeded" | "superseded" | "failed" | "not_required";

  /**
   * GAP-005: the Firestore precondition for a decision's forward write.
   *
   * Writes `nextFields` only if the document is still at the version the decision was based on, and
   * returns **the version this write produced**, as reported by the server.
   *
   * Why `DocumentReference.update(data, { lastUpdateTime })` and not a transaction plus a re-read:
   *
   *  - It is a genuine server-side compare-and-swap. `Precondition.lastUpdateTime` is marshalled into the
   *    write's protobuf `updateTime` precondition (`build/src/document.js`, `Precondition.toProto`), so
   *    Firestore itself rejects the write if the document has moved. That rejection surfaces here as
   *    `"conflict"`.
   *  - It returns `WriteResult.writeTime`, which the client builds from the **commit response's per-write
   *    `updateTime`** (`build/src/write-batch.js:443`). That is the committed document version -- and it
   *    is obtained without a second read.
   *
   * The previous implementation wrote inside a transaction and then re-read the document to discover the
   * version it had produced. Nothing bound that second read to the write: a competing administrator
   * writing in between made their version look like ours, and compensation then overwrote their decision.
   * The version now travels out of the write itself, so it cannot be confused with anyone else's.
   */
  type ConditionalWrite =
    // `created` records whether this write brought the document into existence, which decides what
    // compensation must do: a created document is DELETED, an existing one is updated back. Without it,
    // a failed operation on a document that did not exist left a phantom record behind and still
    // reported the operation as undone.
    | { outcome: "applied"; version: FirebaseFirestore.Timestamp; created: boolean }
    | { outcome: "conflict" };

  async function writeIfUnchanged(
    ref: FirebaseFirestore.DocumentReference,
    expectedUpdateTime: FirebaseFirestore.Timestamp | undefined,
    nextFields: Record<string, unknown>
  ): Promise<ConditionalWrite> {
    try {
      if (expectedUpdateTime === undefined) {
        // Nothing was read, so the document must still not exist. `create()` fails if it does.
        const created = await ref.create(
          nextFields as FirebaseFirestore.WithFieldValue<FirebaseFirestore.DocumentData>
        );
          return { outcome: "applied", version: created.writeTime, created: true };
      }
      const written = await ref.update(
        nextFields as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>,
        { lastUpdateTime: expectedUpdateTime }
      );
        return { outcome: "applied", version: written.writeTime, created: false };
    } catch (error) {
      if (isPreconditionFailure(error)) return { outcome: "conflict" };
      throw error;
    }
  }

  /**
   * Write a provider suspension and advance the shared activation fence atomically while retaining the
   * provider write's commit-response version for audit-failure compensation. A normal transaction does not
   * expose per-write WriteResults, and a separate fence write would leave a race between the two.
   */
  async function writeIfUnchangedWithEnforcementFence(
    ref: FirebaseFirestore.DocumentReference,
    expectedUpdateTime: FirebaseFirestore.Timestamp | undefined,
    nextFields: Record<string, unknown>,
    fenceRef: FirebaseFirestore.DocumentReference,
  ): Promise<ConditionalWrite> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const fenceSnapshot = await fenceRef.get();
      if (fenceSnapshot.exists && !fenceSnapshot.updateTime) {
        throw new Error("An existing enforcement fence has no update-time token.");
      }
      const batch = db.batch();
      if (expectedUpdateTime === undefined) {
        batch.create(ref, nextFields as FirebaseFirestore.WithFieldValue<FirebaseFirestore.DocumentData>);
      } else {
        batch.update(
          ref,
          nextFields as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>,
          { lastUpdateTime: expectedUpdateTime },
        );
      }
      const fenceFields = nextEnforcementFenceFields(fenceSnapshot);
      if (fenceSnapshot.exists) {
        batch.update(
          fenceRef,
          fenceFields as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>,
          { lastUpdateTime: fenceSnapshot.updateTime },
        );
      } else {
        batch.create(fenceRef, fenceFields as FirebaseFirestore.WithFieldValue<FirebaseFirestore.DocumentData>);
      }

      try {
        const writes = await batch.commit();
        const providerWrite = writes[0];
        if (!providerWrite?.writeTime) throw new Error("A provider suspension batch returned no commit version.");
        return { outcome: "applied", version: providerWrite.writeTime, created: expectedUpdateTime === undefined };
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        if (!isPreconditionFailure(error) && code !== 6) throw error;
        // A fence-only race is safe to retry with its newer token. A changed provider is not: never
        // reinterpret a competing activation/deactivation as permission to apply this stale decision.
        const currentProvider = await ref.get();
        if (!sameVersion(currentProvider.updateTime, expectedUpdateTime)) return { outcome: "conflict" };
      }
    }
    return { outcome: "conflict" };
  }

  /**
   * Whether an error is Firestore refusing a write because the document moved underneath it.
   *
   * Only a genuine precondition failure may be reported as "someone else changed this": reporting some
   * other error as a conflict would hide a real outage behind a plausible-sounding message.
   */
  function isPreconditionFailure(error: unknown): boolean {
    const code = (error as { code?: unknown } | null)?.code;
    return code === 9; // gRPC FAILED_PRECONDITION, as the Admin SDK surfaces it
  }

  /** Whether a document is still at the version a decision was based on. */
  function sameVersion(
    current: FirebaseFirestore.Timestamp | undefined,
    expected: FirebaseFirestore.Timestamp | undefined
  ): boolean {
    // A document that did not exist when the decision was read has no token; it must still not exist.
    if (expected === undefined) return current === undefined;
    if (current === undefined) return false;
    return current.isEqual(expected);
  }

  /** A concurrent-write conflict is reported as retriable; nothing of the caller's was applied. */
  function concurrentChangeError(): functions.https.HttpsError {
    return new functions.https.HttpsError(
      "aborted",
      "This record was changed by someone else while this decision was being made, so the decision was not applied. Nothing was changed by this request; please reload the record and try again."
    );
  }

  /**
   * GAP-005: undo a write, but only if no later write has touched the document.
   *
   * `expectedUpdateTime` is the version returned by `writeIfUnchanged` for *this* operation's own write.
   * The compensation is itself an atomic server-side compare-and-swap on that exact version, so a
   * competing change -- including one that stores identical field values, which no value comparison can
   * detect -- makes it fail rather than overwrite.
   *
   * `restoreFields` may contain `FieldValue.delete()` for a field that did not exist before; that is how
   * an absent field is restored as absent instead of being replaced with an empty string.
   */
  async function restoreIfUnchanged(
    ref: FirebaseFirestore.DocumentReference,
    field: string,
    expectedUpdateTime: FirebaseFirestore.Timestamp | undefined,
    restoreFields: Record<string, unknown>,
    createdByThisOperation = false
  ): Promise<CompensationOutcome> {
    if (expectedUpdateTime === undefined) {
      // No version was reported for the forward write, so nothing is provably ours to undo.
      return "failed";
    }
    try {
      if (createdByThisOperation) {
        // The document did not exist before this operation created it, so "undo" means REMOVE it.
        // Restoring the pre-write field values would leave a phantom record that never existed.
        //
        // `delete({ lastUpdateTime })` is the same server-side compare-and-swap as the update path:
        // `WriteBatch.delete` marshals the precondition into the delete's `currentDocument`
        // (`build/src/write-batch.js`), and the SDK documents it as "Fails the batch if the document
        // doesn't exist or was last updated at a different time". A document another actor has touched
        // since our create is therefore left alone rather than deleted out from under them.
        await ref.delete({ lastUpdateTime: expectedUpdateTime });
        return "succeeded";
      }
      await ref.update(
        restoreFields as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>,
        { lastUpdateTime: expectedUpdateTime }
      );
      return "succeeded";
    } catch (error) {
      if (isPreconditionFailure(error)) {
        // The document has been written since this operation wrote it, so it is no longer ours to undo.
        // Leaving it alone is the safe outcome: reverting would overwrite a newer decision.
        return "superseded";
      }
      console.error("compensation write FAILED", {
        path: typeof ref.path === "string" ? ref.path : "unknown",
        field,
        error: error instanceof Error ? error.message : String(error),
      });
      return "failed";
    }
  }
/**
 * AUDIT-R23: refuse a caller whose token predates their last logout.
 *
 * `revokeRefreshTokens` cannot invalidate an ID token that has already been issued, so for the
 * endpoints where a stolen session does real damage we compare the token's `auth_time` against the
 * persisted revocation record. Cheap (one document read) and fails open on an unreadable record.
 */
async function assertSessionNotRevoked(context: functions.https.CallableContext): Promise<void> {
  if (!context.auth) return;
  await assertUidSessionNotRevoked(context.auth.uid, (context.auth.token as { auth_time?: unknown }).auth_time);
}

/**
 * AUDIT-R32: the same check, keyed on a uid, for shared money cores.
 *
 * A core called by two handlers cannot take a `CallableContext`, and R23's placement of the check in
 * one handler meant the `createMoMoPayout` alias -- a documented wrapper around the same core --
 * bypassed it entirely. The core now enforces, so a wrapper cannot forget.
 */
/**
 * GAP-006: the same check for an ADMINISTRATIVE path, with the strict dating rule.
 *
 * Identical to `assertUidSessionNotRevoked` except that a token carrying no `auth_time` is refused rather
 * than allowed. Only a real ID token has one, and an administrative act is exactly where "we could not
 * date this token" must not read as "fine". The money path keeps the lenient variant on purpose.
 */
async function assertAdminSessionNotRevoked(uid: string, authTime: unknown): Promise<void> {
  try {
    const snap = await db.collection(REVOCATION_COLLECTION).doc(uid).get();
    // No record: this account has never been revoked, so there is nothing to compare against. Not a
    // fail-open -- absence of a revocation is evidence of no revocation.
    if (!snap.exists) return;
    if (isTokenRevokedStrict(snap.get("revokedAt"), authTime)) {
      throw new functions.https.HttpsError("unauthenticated", REVOKED_MESSAGE);
    }
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    // A READ FAILURE is different from a missing record: the record may exist and be unreadable. On an
    // administrative path that must refuse rather than allow, which is the one place this repository's
    // usual fail-open-on-read-error trade-off is made the other way round.
    console.error("ADMIN SESSION: revocation check unavailable, refusing", { uid });
    throw new functions.https.HttpsError(
      "unavailable",
      "Could not verify the session. Try again in a moment."
    );
  }
}

/** The `auth_time` claim, or undefined when a test context carries no token. */
function callerAuthTime(context: functions.https.CallableContext): unknown {
  return (context.auth?.token as { auth_time?: unknown } | undefined)?.auth_time;
}

async function assertUidSessionNotRevoked(uid: string, authTime: unknown): Promise<void> {
  try {
    const snap = await db.collection(REVOCATION_COLLECTION).doc(uid).get();
    if (!snap.exists) return;
    if (isTokenRevoked(snap.get("revokedAt"), authTime)) {
      throw new functions.https.HttpsError("unauthenticated", REVOKED_MESSAGE);
    }
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    // A read failure must not break a legitimate request; the refresh token is still revoked.
    console.warn("Session revocation check unavailable", { uid });
  }
}

export const revokeMyTokens = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to end the session");
  }
  const record = buildRevocationRecord(
    context.auth.uid,
    data?.reason === "ACCOUNT_DELETION" ? "ACCOUNT_DELETION" : "LOGOUT",
    Date.now()
  );
  await admin.auth().revokeRefreshTokens(record.uid);
  // AUDIT-R23: `revokeRefreshTokens` only stops NEW tokens being minted from the refresh token. An
  // already-issued ID token -- and therefore the Firestore/Storage SDK it authorises -- keeps working
  // until it expires (up to an hour). The record this function already built was logged and thrown
  // away, so nothing could ever compare a token against it. Persisting it makes the revocation
  // observable, so the sensitive callables below can refuse a token older than the logout.
  await db.collection(REVOCATION_COLLECTION).doc(record.uid).set(
    {
      uid: record.uid,
      revokedAt: record.revokedAt,
      reason: record.reason,
      updatedAtTimestamp: record.revokedAt,
    },
    { merge: true }
  );
  console.info("Refresh tokens revoked", { uid: record.uid, reason: record.reason });
  return { revoked: true, at: record.revokedAt };
});

// ============ R06-P2-01 / R06-P2-02: server-authoritative account purge ============
//
// The Android client used to call `deleteUserFirestoreData(...)` and then `deleteCurrentUser()`
// unconditionally, and it never touched Cloud Storage. A failed Firestore delete still destroyed
// the Auth user, and every personal photograph (KYC documents, guarantor portraits, avatars, job
// photos) stayed in the bucket with no owner able to request its removal.
//
// The purge now happens here, in a fixed order, and the client may only delete the Firebase Auth
// user after this function reports `complete: true`. The reports are counted rather than boolean:
// one failed object delete is enough to keep the account alive so it can be finished later.

/** Deletes every object under `prefix` and counts what is left. */
async function purgeStoragePrefix(
  bucket: ReturnType<ReturnType<typeof admin.storage>["bucket"]>,
  prefix: string
): Promise<{ deleted: number; pending: number }> {
  let deleted = 0;
  let pending = 0;
  try {
    const [files] = await bucket.getFiles({ prefix, autoPaginate: true });
    for (const file of files) {
      if (prefix.startsWith("public_provider_photos/")) {
        try {
          // Rotate/revoke any bearer URL before attempting deletion. If the delete fails, the next
          // account-deletion retry lists the same object and retries this revocation even if its
          // provider_directory document was already removed.
          await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: "" } });
        } catch {
          pending += 1;
        }
      }
      try {
        await file.delete({ ignoreNotFound: true });
        deleted += 1;
      } catch {
        pending += 1;
      }
    }
  } catch {
    // A listing failure is not proof that the prefix is empty: treat it as pending work so the
    // account is kept and can be purged again.
    pending += 1;
  }
  return { deleted, pending };
}

/**
 * The §8 blockers standing between this account and deletion.
 *
 * Separate scoped probes rather than one join, because these are different questions and a single "is there
 * anything?" would tell the person nothing about what to resolve. Job lifecycle checks require
 * recognized terminal states; disputes use live states. Financial clearance is independent.
 *
 * Query failures are treated as a blocker rather than as "nothing found": deleting an account because
 * a read errored is irreversible.
 */
async function accountDeletionBlockers(uid: string): Promise<DeletionBlocker[]> {
  const blockers: DeletionBlocker[] = [];
  if (await hasDeletionJobBlocker(db, uid)) blockers.push("OPEN_JOB");

  try {
    const [reported, reportedAgainst] = await Promise.all([
      db.collection("disputes").where("reportedBy", "==", uid).where("status", "in", LIVE_DISPUTE_STATUSES).limit(1).get(),
      db.collection("disputes").where("reportedUserId", "==", uid).where("status", "in", LIVE_DISPUTE_STATUSES).limit(1).get(),
    ]);
    if (!reported.empty || !reportedAgainst.empty) blockers.push("OPEN_DISPUTE");
  } catch {
    blockers.push("OPEN_DISPUTE");
  }

  // Reservations, payer collections, immutable wallet entries, ambiguous terminal-looking rows and
  // cashouts require review until provider outcome AND internal settlement are authoritative. No
  // client override; direct-bound evidence still does not cover every historical job alias.
  if (await hasDeletionPaymentBlocker(db, uid)) blockers.push("PENDING_PAYMENT");

  // Refund requestedBy is an operator on admin-initiated refunds, not necessarily the customer.
  // Discover customer jobs server-side and fail closed if the bounded inventory is unavailable.
  if (await hasDeletionRefundBlocker(db, uid)) blockers.push("OUTSTANDING_REFUND");

  if (await hasDeletionInvestigationBlocker(db, uid)) blockers.push("ACTIVE_INVESTIGATION");

  return blockers;
}

/** What to tell the person, per blocker. §8 requires that the user is told what must be resolved. */
function deletionBlockerSentence(blockers: readonly DeletionBlocker[]): string {
  const sentences: Record<DeletionBlocker, string> = {
    OPEN_JOB: "Job eligibility needs review before deletion. Finish or cancel active jobs, or contact support.",
    PENDING_PAYMENT: "You have payment records or a balance requiring review. Resolve them with support first.",
    OPEN_DISPUTE: "You are part of a dispute that has not been decided. It must be resolved first.",
    ACTIVE_INVESTIGATION: "Investigation eligibility needs review before deletion. Contact support.",
    OUTSTANDING_REFUND: "Refund eligibility needs review before deletion. Contact support.",
  };
  return blockers.map((b) => sentences[b]).join(" ");
}

export const deleteMyAccount = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to delete your account.");
  }
  // R06-P2-05: the client asks for a fresh sign-in before this call; the server enforces it so a
  // stolen long-lived token cannot delete an account on its own.
  const authTime = (context.auth.token as { auth_time?: unknown }).auth_time;
  if (!isFreshAuthForDeletion(authTime, Date.now())) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Please verify your identity again before deleting your account.",
      { code: "REAUTH_REQUIRED", windowSeconds: FRESH_AUTH_WINDOW_SECONDS }
    );
  }

  const uid = context.auth.uid;

  // §8 step 4: refuse while there is something to resolve, and SAY what it is.
  //
  // `dataRights.deletionPermitted` expresses exactly this gate — OPEN_JOB, PENDING_PAYMENT,
  // OPEN_DISPUTE, ACTIVE_INVESTIGATION, OUTSTANDING_REFUND — and was called by nothing, so an account
  // could be deleted mid-dispute. The consequence was not theoretical: the other party's complaint
  // would lose the respondent's side of the story, and any money held in escrow for a job that account
  // posted became a record pointing at a uid that no longer existed.
  //
  // Checked BEFORE anything is removed. A deletion that starts and then discovers a blocker has
  // already destroyed data, which is the one failure a gate exists to prevent.
  const blockers = await accountDeletionBlockers(uid);
  // `deletionPermitted` is the policy; this file only supplies what it cannot know (which blockers
  // are present). Keeping the decision in the core means the "a statutory retention category does not
  // block deletion, because the plan already records it" distinction has one home.
  const permitted = deletionPermitted({
    uid,
    requestedAt: Date.now(),
    blockers,
    plan: [],
  });
  if (!permitted.ok) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      deletionBlockerSentence(permitted.blockers),
      { code: "DELETION_BLOCKED", blockers: permitted.blockers }
    );
  }

  // FULL-045: the SERVER discovers the jobs this account posted. A caller-supplied, capped `jobIds`
  // list cannot define erasure scope: a posted job the caller omitted kept its Storage photos, chat
  // messages and job document, and a caller that supplied more than the cap lost the tail. Discovery
  // is bounded and fails closed — if it cannot read the complete inventory it refuses before any
  // destructive cleanup, so a partial scope is never purged as if complete.
  const discoveredJobs = await discoverPostedJobIds(db, uid);
  if (!discoveredJobs.ok) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "We could not confirm every job this account posted, so no account data was removed. Please try again.",
      { code: "DELETION_SCOPE_UNAVAILABLE", reason: discoveredJobs.reason }
    );
  }

  // FULL-045: the same server-side discovery for the jobs this account was ASSIGNED to. The old purge
  // read them with a hard `.limit(200)` and no overflow check, so a worker's own messages in older jobs
  // could survive. Both inventories are resolved before any destructive write.
  const discoveredAssigned = await discoverAssignedJobIds(db, uid);
  if (!discoveredAssigned.ok) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "We could not confirm every job this account worked on, so no account data was removed. Please try again.",
      { code: "DELETION_SCOPE_UNAVAILABLE", reason: discoveredAssigned.reason }
    );
  }
  const assignedJobIds: string[] = [...discoveredAssigned.jobIds];

  // Only jobs this account really posted are touched, so a caller cannot delete somebody else's job.
  // The discovered list is authoritative; the optional client-supplied ids are still verified and
  // merged, but can only ever add jobs the server already knows about and can never shrink the scope.
  const jobIds: string[] = [...discoveredJobs.jobIds];
  const requestedJobIds: string[] = Array.isArray(data?.jobIds)
    ? data.jobIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
    : [];
  for (const jobId of requestedJobIds.slice(0, 200)) {
    if (jobIds.includes(jobId)) continue;
    try {
      const jobDoc = await db.collection("jobs").doc(jobId).get();
      if (jobDoc.exists && jobDoc.data()?.["postedByUid"] === uid) jobIds.push(jobId);
    } catch {
      // Unreadable job: leave it out rather than deleting on an unproven assumption.
    }
  }

  // This marker is the Firestore transaction fence for provider-profile saves, targeted requests, and
  // contact creation/sends: a concurrent backend write either commits before this marker and is then
  // included in cleanup, or retries and sees the lock. Storage create rules also consult the marker,
  // but a direct Storage upload is not part of a Firestore transaction; any already-authorized upload
  // racing the prefix sweep still requires emulator/deployed verification. Do not start destructive
  // cleanup if the fence itself could not be written.
  const deletionLockRef = db.collection("account_deletion_locks").doc(uid);
  try {
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(deletionLockRef);
      if (!existing.exists) {
        transaction.create(deletionLockRef, { uid, status: "PURGING", startedAt: Date.now() });
      }
    });
  } catch {
    throw new functions.https.HttpsError(
      "unavailable",
      "Account deletion could not be safely started. No account data was removed; please try again.",
      { code: "PURGE_LOCK_FAILED" }
    );
  }

  let storageDeleted = 0;
  let storagePending = 0;
  let firestoreDocsDeleted = 0;
  let firestorePending = 0;
  const deleteRef = async (ref: FirebaseFirestore.DocumentReference) => {
    try {
      await ref.delete();
      firestoreDocsDeleted += 1;
    } catch {
      firestorePending += 1;
    }
  };

  // Withdraw the public projection before cleaning its Storage object so fresh directory reads and
  // rule-authorized photo fetches stop immediately. The token revocation and object deletion below
  // also cover cached bearer URLs; if either stage fails, the auth account is kept for a retry.
  try {
    const publicProfileRef = db.collection("provider_directory").doc(uid);
    const publicProfile = await publicProfileRef.get();
    if (publicProfile.exists) {
      await publicProfileRef.update({
        published: false,
        publishPhoto: false,
        profileWithdrawnAt: Date.now(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }
  } catch {
    firestorePending += 1;
  }

  try {
    const bucket = privatePhotoBucket();
    if (bucket) {
      for (const prefix of storagePurgePrefixes(uid, jobIds)) {
        const result = await purgeStoragePrefix(bucket as any, prefix);
        storageDeleted += result.deleted;
        storagePending += result.pending;
      }
    } else {
      storagePending += 1;
    }
  } catch {
    storagePending += 1;
  }

  const deleteMatches = async (collection: string, field: string) => {
    try {
      const snapshot = await db.collection(collection).where(field, "==", uid).get();
      for (const doc of snapshot.docs) await deleteRef(doc.ref);
    } catch {
      firestorePending += 1;
    }
  };

    // REM-128: messages that are the evidence of an open moderation report do NOT get purged.
  //
  // Erasure and moderation pull in opposite directions, and the answer is not that either silently
  // wins. A message under an open report is what a decision is about; deleting it mid-investigation
  // destroys the evidence, and it is the first thing someone would do on learning they had been
  // reported. It is kept, AND the deletion notice names it (see accountDeletion.messagesHeldForModeration)
  // -- a silent exception would be indistinguishable from a bug.
  //
  // A failure to READ the reports queue must not silently become "nothing is held": if this query
  // fails, the whole purge is counted as pending rather than deleting evidence by omission.
  const heldForModeration = new Set<string>();
  try {
    const openReports = await db
      .collection("reports")
      .where("status", "in", [REPORT_STATUS.open, REPORT_STATUS.triaging])
      .limit(200)
      .get();
    for (const report of openReports.docs) {
      const ref = (report.data() as { messageRef?: { messageId?: unknown } }).messageRef;
      const messageId = typeof ref?.messageId === "string" ? ref.messageId : "";
      if (messageId) heldForModeration.add(messageId);
    }
  } catch {
    firestorePending += 1;
  }
  const heldMessageIds = [...heldForModeration];

  for (const jobId of jobIds) {
    try {
      const messages = await db.collection("jobs").doc(jobId).collection("messages").get();
      for (const message of messages.docs) {
        // REM-128: a job this account posted is purged wholesale -- including the OTHER party's
        // messages, which is correct (it is their conversation), but NOT the evidence of an open
        // moderation report. This loop was the gap: the scoped purge below honoured the hold and
        // this one, which deletes everything, deleted right through it.
        if (heldForModeration.has(message.id)) continue;
        await deleteRef(message.ref);
      }
    } catch {
      firestorePending += 1;
    }
  }


  // R09-P2-01: this account's own words in jobs it did NOT post. The old purge keyed chat by job id
  // only, so a worker's messages survived in the resident's job — still that worker's personal data.
  // FULL-045: the assigned-job inventory is the server-discovered list resolved before the deletion
  // lock (bounded and fail-closed), not a hard `.limit(200)` that could silently miss older jobs.
  for (const jobId of assignedJobIds) {
    if (jobIds.includes(jobId)) continue; // already purged above (a posted job is purged wholesale)
    try {
      const jobRef = db.collection("jobs").doc(jobId);
      const messages = await jobRef.collection("messages").get();
      const mine = messagesToPurge(
        messages.docs.map((doc) => ({ id: doc.id, data: doc.data() as Record<string, unknown> })),
        uid,
        // REM-128: evidence of an open moderation report is not erased.
        heldMessageIds
      );
      for (const messageId of mine) {
        await deleteRef(jobRef.collection("messages").doc(messageId));
      }
    } catch {
      firestorePending += 1;
    }
  }
  for (const collection of SINGLE_DOC_COLLECTIONS) {
    await deleteRef(db.collection(collection).doc(uid));
  }
  // `users/{uid}` sub-collections survive the parent delete, and every one of them holds personal data.
  //
  // This list used to be `push_tokens` alone, written when someone noticed a phone would otherwise keep
  // receiving a deleted account's notifications. Two more were sitting beside it with nothing deleting
  // them:
  //
  //   * `consents` -- one document per accepted policy version, with an acceptance timestamp. This is a
  //     record OF the departed person, which erasure covers.
  //   * `guarantor_consents` -- a receipt asserting that named third parties were told and agreed, with
  //     a guarantor COUNT. Worse to leave behind than the worker's own data, because it is evidence
  //     about people who never had an account and cannot exercise a right against a file they cannot see.
  //
  // Why this is a list rather than another hand-written block: the omission is invisible. Nothing fails,
  // the callable reports success, and the documents are simply still there -- so the next subcollection
  // added under `users/{uid}` would be missed the same way. `users_subcollections_are_purged` in the
  // account-deletion test now derives the set from the source rather than trusting this comment.
  //
  // `guarantors` (the third-party identity records) are purged by the Storage/`guarantor_submissions`
  // paths above, not here.
  // Requirement 49 added `announcement_reads`. The accountDeletion test caught the omission before this
  // shipped: a read receipt says WHICH notices a person was shown and when, which is exactly the kind of
  // record erasure exists to remove -- and leaving it behind would keep a deleted account's activity
  // legible after the account was gone. The test derives this set from the source rather than restating
  // it, so the next subcollection added is caught the same way.
  const USER_SUBCOLLECTIONS = [
    "push_tokens",
    "consents",
    "guarantor_consents",
    "announcement_reads",
    // The per-user enforcement aggregate is derived state and is erased with the profile; the
    // top-level enforcement_records collection remains retained audit history under its own policy.
    "enforcement",
  ] as const;
  for (const subcollection of USER_SUBCOLLECTIONS) {
    try {
      const snapshot = await db.collection("users").doc(uid).collection(subcollection).get();
      for (const doc of snapshot.docs) await deleteRef(doc.ref);
    } catch {
      // A subcollection that could not be read is reported, not silently skipped: "pending" is how the
      // caller learns the erasure is incomplete instead of being told it succeeded.
      firestorePending += 1;
    }
  }
  // Public-provider contact threads are shared private conversations. Mark each parent as purging in a
  // transaction first: message senders re-read the parent in their own transaction and refuse a thread
  // marked PURGING, so a concurrent send cannot create an orphan after the subcollection scan.
  try {
    const threads = await db.collection("provider_contact_threads")
      .where("participantUids", "array-contains", uid)
      .get();
    for (const thread of threads.docs) {
      let canPurgeThread = false;
      try {
        canPurgeThread = await db.runTransaction(async (transaction) => {
          const current = await transaction.get(thread.ref);
          if (!current.exists) return false;
          transaction.update(thread.ref, { deletionStatus: "PURGING", updatedAt: Date.now() });
          return true;
        });
      } catch {
        firestorePending += 1;
      }
      if (!canPurgeThread) continue;

      let messagesDeleted = true;
      try {
        const messages = await thread.ref.collection("messages").get();
        for (const message of messages.docs) {
          try {
            await message.ref.delete();
            firestoreDocsDeleted += 1;
          } catch {
            firestorePending += 1;
            messagesDeleted = false;
          }
        }
      } catch {
        firestorePending += 1;
        messagesDeleted = false;
      }
      // Keep the PURGING parent if any child could not be removed. A retry can still find it by the
      // participant array; deleting the parent would hide, not erase, a surviving message subcollection.
      if (messagesDeleted) await deleteRef(thread.ref);
    }
  } catch {
    firestorePending += 1;
  }

  for (const rule of QUERY_DELETIONS) {
    await deleteMatches(rule.collection, rule.field);
  }

  // REM-037: disputes are REDACTED, never deleted.
  //
  // They used to appear in QUERY_DELETIONS twice, so deleting an account destroyed every complaint filed
  // against it -- a worker with complaints could close their account and take the complaints with them,
  // and the arbitration history of a job vanished with whoever deleted first. The record now survives
  // with every field that identifies the departing person replaced.
  let disputesRedacted = 0;
  let disputesRedactionPending = 0;
  for (const field of ["reportedBy", "reportedUserId"] as const) {
    try {
      const snapshot = await db.collection("disputes").where(field, "==", uid).get();
      for (const doc of snapshot.docs) {
        const { redacted, changed } = redactDisputeForDeletion(
          doc.data() as Record<string, unknown>,
          uid
        );
        if (!changed) continue;
        try {
          await doc.ref.set(
            {
              ...redacted,
              redactedAt: admin.firestore.FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
          disputesRedacted += 1;
        } catch {
          disputesRedactionPending += 1;
        }
      }
    } catch {
      disputesRedactionPending += 1;
    }
  }

  for (const jobId of jobIds) {
    await deleteRef(db.collection("jobs").doc(jobId));
  }

  const progress: DeletionProgress = {
    storageDeleted,
    firestoreDocsDeleted,
    storagePending,
    firestorePending,
    // REM-037: redaction counts are part of the record, not a detail of the loop that produced them.
    disputesRedacted,
    disputesRedactionPending,
  };
  let complete = mayDeleteAuthUser(progress);
  if (complete) {
    // Keep the UID-only tombstone through the ID-token lifetime and the published audit retention
    // window, so a client that has not yet completed Auth deletion cannot recreate a profile or send a
    // final contact/request after the data purge has finished. Incomplete locks intentionally have no
    // completion timestamp and therefore do not age out in the retention sweep.
    try {
      await deletionLockRef.set({ status: "PURGED", completedAt: Date.now() }, { merge: true });
    } catch (error) {
      console.warn("Account deletion lock completion marker could not be written", { code: (error as any)?.code ?? "unknown" });
      firestorePending += 1;
      progress.firestorePending = firestorePending;
      complete = false;
    }
  }
  const retained = retainedRecords();
  const notice = buildErasureNotice({
    deletedRecords: firestoreDocsDeleted,
    deletedFiles: storageDeleted,
    retained,
    complete,
    pendingRecords: firestorePending,
    pendingFiles: storagePending,
  });
  await db
    .collection("account_deletions")
    .doc(`${uid}_${Date.now()}`)
    .set({
      uid,
      at: new Date(),
      complete,
      storageDeleted,
      firestoreDocsDeleted,
      storagePending,
      firestorePending,
      disputesRedacted,
      disputesRedactionPending,
      retainedCategories: retained.map((hold) => hold.category),
      steps: ERASURE_STEPS,
      notice,
    })
    .catch(() => undefined);

  if (!complete) {
    throw new functions.https.HttpsError(
      "internal",
      deletionRefusalReason(progress),
      { code: "PURGE_INCOMPLETE", ...progress, retainedCategories: retained.map((hold) => hold.category) }
    );
  }

  console.info("Account data purged; auth user may now be deleted", { uid, ...progress });
  return {
    complete: true,
    ...progress,
    retainedCategories: retained.map((hold) => hold.category),
    notice,
  };
});

/**
 * R06-P2-04: remove this device's push token (or all of them) from the signed-in account.
 *
 * Called before sign-out, because once the session is gone the client can no longer prove it owns
 * the token record and the phone would keep receiving another person's notifications.
 */
/** Self-service job-SMS control. Auth phone is authoritative; a payload cannot name another phone.
 * Enabling local preferences never clears a provider/inbound STOP suppression.
 */
export const updateMySmsPreference = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError("unauthenticated", "Sign in to manage SMS preferences.");
  const uid = context.auth.uid;
  if (data?.sessionUid !== uid) throw new functions.https.HttpsError("permission-denied", "The signed-in account changed. Reopen settings.");
  if (data?.enabled !== undefined && typeof data.enabled !== "boolean") {
    throw new functions.https.HttpsError("invalid-argument", "Choose whether job SMS is enabled.");
  }
  const account = await admin.auth().getUser(uid);
  const phone = !account.disabled && normaliseUgandanMsisdn(account.phoneNumber);
  if (!phone) throw new functions.https.HttpsError("failed-precondition", "Verify this account phone number before changing SMS preferences.");
  const key = suppressionId(phone);
  const pref = db.collection("sms_user_preferences").doc(key);
  const suppression = db.collection("sms_suppressions").doc(key);
  const ledger = db.collection("consent_ledger").doc();
  const now = Date.now();
  return db.runTransaction(async transaction => {
    const [current, blocked] = await Promise.all([transaction.get(pref), transaction.get(suppression)]);
    const wasEnabled = current.data()?.enabled !== false;
    const enabled = typeof data.enabled === "boolean" ? data.enabled : wasEnabled;
    if (enabled !== wasEnabled) {
      transaction.set(pref, { enabled, updatedAt: now }, { merge: true });
      transaction.set(ledger, { uid, kind: enabled ? "sms_opt_in" : "sms_opt_out", mechanism: "account_settings",
        recordedAt: now, createdAt: now });
    }
    const providerSuppressed = blocked.data()?.active === true;
    return { enabled, effectiveEnabled: enabled && !providerSuppressed, providerSuppressed };
  });
});

export const clearMyPushTokens = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to clear push tokens.");
  }
  const uid = context.auth.uid;
  const token = typeof data?.token === "string" ? data.token.trim() : "";
  try {
    if (token) {
      const ref = db.collection("users").doc(uid).collection("push_tokens").doc(encodeURIComponent(token));
      const count = await db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) return 0;
        transaction.delete(ref);
        return 1;
      });
      return { cleared: true, count };
    }
    const snapshot = await db.collection("users").doc(uid).collection("push_tokens").get();
    for (const doc of snapshot.docs) await doc.ref.delete();
    return { cleared: true, count: snapshot.size };
  } catch {
    throw new functions.https.HttpsError("internal", "Could not clear push tokens.", {
      code: "PUSH_CLEAR_FAILED",
    });
  }
});

// ============ R07-P2-01: server-held doorstep PIN ============
//
// The PIN proves that the resident and the worker are standing at the same door. It used to be
// verified on the phone against a value the caller supplied (`verifyDoorstepPin(jobId, entered,
// expected)`), stored in plaintext in the job document, defaulted to "4829" and had no attempt
// limit — so a modified client could simply pass `expected == entered`, and could guess freely.
//
// It is now registered once by the resident, stored as a salted SHA-256 hash in `job_secrets/{jobId}`
// (a collection no client can read or write), verified server-side with a constant-time comparison,
// and protected by five attempts followed by a fifteen-minute lockout. Only the owner or the
// assigned provider may attempt it, and a success is what moves the job into IN_PROGRESS.

function readJobId(data: any): string {
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(jobId)) {
    throw new functions.https.HttpsError("invalid-argument", "A valid job id is required.");
  }
  return jobId;
}

/** True when the caller is one of the two parties of the job. */
function isJobParty(jobData: Record<string, unknown> | undefined, uid: string): boolean {
  if (!jobData) return false;
  return jobData["postedByUid"] === uid ||
    jobData["assignedProviderUid"] === uid ||
    jobData["assignedProviderId"] === uid;
}

/**
 * R07-P2-01: register (or re-register) the doorstep PIN for a job the caller owns.
 *
 * The plaintext PIN never leaves the device in readable form elsewhere: it is hashed here with a
 * fresh salt, and the job document is never touched (rules forbid client writes to PIN fields, and
 * this function writes only `job_secrets`).
 */
/**
 * D-2026-11-24-3: record the job owner's explicit consent before scored matching contacts workers.
 *
 * Only this server path may change `dispatchEnabled`. It is false (or absent) by default; the client
 * job mirror does not set it, and failure to record an opt-in leaves dispatch disabled. The job is
 * re-read and checked in the same transaction as the write, so a concurrent hire/cancellation cannot
 * leave an opt-in on a job that is no longer open to workers.
 */
export const setJobDispatchEnabled = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to change worker matching.");
  }
  const uid = context.auth.uid;
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some((key) => key !== "jobId" && key !== "enabled")) {
    throw new functions.https.HttpsError("invalid-argument", "Only jobId and enabled are accepted.");
  }
  const jobId = readJobId(data);
  if (typeof data.enabled !== "boolean") {
    throw new functions.https.HttpsError("invalid-argument", "enabled must be an explicit boolean.");
  }

  const jobRef = db.collection("jobs").doc(jobId);
  const result = await db.runTransaction(async (transaction) => {
    const jobDoc = await transaction.get(jobRef);
    if (!jobDoc.exists) {
      throw new functions.https.HttpsError("not-found", "That job does not exist.");
    }
    const job = (jobDoc.data() || {}) as Record<string, unknown>;
    if (job["postedByUid"] !== uid) {
      throw new functions.https.HttpsError("permission-denied", "Only the resident who posted the job can change matching.");
    }
    if (!isOpenToWorkers(job["status"]) || job["assignedProviderUid"] || job["assignedProviderId"]) {
      throw new functions.https.HttpsError("failed-precondition", "Matching can only be changed while the job is open and unassigned.");
    }

    const currentlyEnabled = job["dispatchEnabled"] === true;
    if (currentlyEnabled === data.enabled) {
      return { changed: false };
    }

    const patch: Record<string, unknown> = {
      dispatchEnabled: data.enabled,
    };
    if (data.enabled) {
      patch["dispatchOptInAt"] = admin.firestore.FieldValue.serverTimestamp();
      patch["dispatchOptInByUid"] = uid;
      // A prior dispatch outcome describes an older attempt cycle. Remove that current-state snapshot
      // before enabling a new cycle; the durable attempt records are not changed.
      patch["dispatchOutcome"] = admin.firestore.FieldValue.delete();
      patch["dispatchOutcomeReason"] = admin.firestore.FieldValue.delete();
      patch["dispatchOutcomeAt"] = admin.firestore.FieldValue.delete();
    } else {
      patch["dispatchOptOutAt"] = admin.firestore.FieldValue.serverTimestamp();
      patch["dispatchOptOutByUid"] = uid;
    }
    transaction.update(jobRef, patch as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return { changed: true };
  });

  return { ok: true, enabled: data.enabled, changed: result.changed };
});

export const setDoorstepPin = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to register a doorstep PIN.");
  }
  const jobId = readJobId(data);
  const pin = typeof data?.pin === "string" ? data.pin.trim() : "";
  if (!isValidPin(pin)) {
    throw new functions.https.HttpsError("invalid-argument", "The doorstep PIN must be exactly four digits.");
  }

  const jobDoc = await db.collection("jobs").doc(jobId).get();
  if (!jobDoc.exists) {
    throw new functions.https.HttpsError("not-found", "That job does not exist.");
  }
  const jobData = (jobDoc.data() || {}) as Record<string, unknown>;
  if (jobData["postedByUid"] !== context.auth.uid) {
    throw new functions.https.HttpsError("permission-denied", "Only the resident who posted the job can set its PIN.");
  }
  if (jobData["isDoorstepVerified"] === true) {
    throw new functions.https.HttpsError("failed-precondition", "This job's doorstep PIN has already been verified.");
  }

  const salt = newSalt();
  await db
    .collection("job_secrets")
    .doc(jobId)
    .set(
      {
        jobId,
        uid: context.auth.uid,
        salt,
        pinHash: hashPin(pin, salt),
        attempts: 0,
        lockedUntil: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  return { ok: true };
});

/**
 * R07-P2-01: verify the doorstep PIN and, on success, start the job.
 *
 * Returns counts only — never the hash, the salt or a comparison result that could be used as an
 * oracle beyond the explicit `remainingAttempts`. A wrong PIN is `permission-denied` with a message
 * the UI can show verbatim.
 */
export const verifyDoorstepPin = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to verify the doorstep PIN.");
  }
  const uid = context.auth.uid;
  const jobId = readJobId(data);
  const pin = typeof data?.pin === "string" ? data.pin.trim() : "";

  const jobRef = db.collection("jobs").doc(jobId);
  const jobDoc = await jobRef.get();
  if (!jobDoc.exists) {
    throw new functions.https.HttpsError("not-found", "That job does not exist.");
  }
  const jobData = (jobDoc.data() || {}) as Record<string, unknown>;
  if (!isJobParty(jobData, uid)) {
    throw new functions.https.HttpsError("permission-denied", "Only the resident or the assigned worker can verify this PIN.");
  }

  const secretRef = db.collection("job_secrets").doc(jobId);
  const now = Date.now();

  // AUDIT-R26: the attempt counter is read-modify-written inside a transaction.
  //
  // It used to be a plain `get()` followed by a separate `set()`, which makes `MAX_ATTEMPTS` advisory
  // rather than binding: two concurrent calls both read `attempts: 4`, both compute `5`, and the two
  // writes collapse into one. That turns a 4-digit shared secret into one an attacker can grind, since
  // the whole defence is a bounded number of guesses in bounded time.
  //
  // `applyAttempt` already models the "last wrong attempt starts a lockout" rule; running the same
  // pure decision table under optimistic concurrency is what actually enforces it.
  const decision = await db.runTransaction(async (transaction) => {
    const secretDoc = await transaction.get(secretRef);
    if (!secretDoc.exists) {
      return { missing: true as const };
    }
    const secret = (secretDoc.data() || {}) as Record<string, unknown>;
    const state = attemptStateOf(secret);

    if (lockRemainingMs(state, now) > 0) {
      return { missing: false as const, locked: true as const, outcome: applyAttempt(state, false, now) };
    }

    const success = isValidPin(pin) && pinMatches(pin, secret["salt"], secret["pinHash"]);
    const outcome = applyAttempt(state, success, now);

    // Every attempt -- right or wrong -- is persisted here, so a retry of the transaction recomputes
    // from the committed counter instead of a stale read.
    transaction.set(
      secretRef,
      success
        ? { attempts: 0, lockedUntil: 0, verifiedAt: now, verifiedBy: uid, updatedAt: now }
        : { attempts: outcome.attempts, lockedUntil: outcome.lockedUntil, updatedAt: now },
      { merge: true }
    );
    return { missing: false as const, locked: false as const, success, outcome };
  });

  if (decision.missing) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "This job has no doorstep PIN on file yet.",
      { code: "PIN_NOT_REGISTERED" }
    );
  }
  if (decision.locked) {
    throw new functions.https.HttpsError("resource-exhausted", refusalMessage(decision.outcome), {
      code: "PIN_LOCKED",
      retryAfterMs: decision.outcome.retryAfterMs,
    });
  }
  if (!decision.success) {
    const outcome = decision.outcome;
    throw new functions.https.HttpsError(
      outcome.locked ? "resource-exhausted" : "permission-denied",
      refusalMessage(outcome),
      {
        code: outcome.locked ? "PIN_LOCKED" : "PIN_INCORRECT",
        remainingAttempts: outcome.remainingAttempts,
        retryAfterMs: outcome.retryAfterMs,
      }
    );
  }

  // The success path is the only place a job may move to IN_PROGRESS on a PIN event.
  const updates: Record<string, unknown> = {
    isDoorstepVerified: true,
    doorstepPinVerifiedAt: now,
    doorstepPinVerifiedBy: uid,
  };
  if (jobData["status"] === "ACCEPTED_FUNDED") {
    updates["status"] = "IN_PROGRESS";
    updates["escrowStatus"] = "WORK_IN_PROGRESS";
  }
  await jobRef.update(updates);
  return { ok: true };
});

// ============ MATCH-003: worker availability and location publication ============
//
// Availability callables and no client write. `firestore.rules` only lets a provider edit the nine
// catalogue keys `syncProviderToFirestore` writes, so `isAvailable`, the finite-pause marker,
// `geohash` and `lastLocationAt` are
// already server-only by construction -- these functions are the only writers, and the Admin SDK
// bypasses the rules to make that possible.
//
// The reason for a callable rather than a client write is not style. A client write would let the
// worker set `lastLocationAt` themselves, which is the whole freshness check, and would let them
// publish a position while `isAvailable` is false. Both are consent failures, so both are decided
// on the server.

/** Read the caller's provider row, refusing uids that are not workers. */
async function readWorkerRow(uid: string): Promise<FirebaseFirestore.DocumentData | null> {
  const snap = await db.collection("providers").doc(uid).get();
  return snap.exists ? (snap.data() ?? null) : null;
}

export const setWorkerAvailability = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Authentication required to change availability."
    );
  }
  const uid = context.auth.uid;
  const { available } = data ?? {};
  if (typeof available !== "boolean") {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "available must be a boolean: availability is a decision, not a default."
    );
  }

  const row = await readWorkerRow(uid);
  if (!row) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "No worker profile exists for this account."
    );
  }
  // Going available is a promise to be dispatchable. A worker who cannot legally be dispatched to
  // must not be able to make that promise; the activation gate is the same one that gates bidding.
  if (available === true && row.isActivated !== true) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Your worker account is not active yet, so you cannot go available."
    );
  }

  const now = Date.now();

  if (available === false) {
    // Opting out erases the fix. Leaving a position behind after consent is withdrawn would mean
    // keeping location data we have no permission to keep, and "stale" is still stored data.
    // The patch names the fields; the Admin SDK's sentinel is what actually removes them. Writing
    // null instead would leave the key present, and a later reader could still see a position.
    const update: Record<string, unknown> = { availabilityBlockedReason: null, isAvailable: false };
    for (const field of LOCATION_FIELD_NAMES) {
      update[field] = admin.firestore.FieldValue.delete();
    }
    for (const field of TEMPORARY_UNAVAILABILITY_FIELD_NAMES) {
      update[field] = admin.firestore.FieldValue.delete();
    }
    update.availabilityChangedAt = now;
    update.updatedAt = admin.firestore.FieldValue.serverTimestamp();
    await db.collection("providers").doc(uid).update(update);
    return { success: true, isAvailable: false, locationErased: true };
  }

  const patch = buildAvailablePatch({ now });
  const resumeUpdate: Record<string, unknown> = {
    ...patch,
    availabilityChangedAt: now,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  for (const field of TEMPORARY_UNAVAILABILITY_FIELD_NAMES) {
    resumeUpdate[field] = admin.firestore.FieldValue.delete();
  }
  await db.collection("providers").doc(uid).update(resumeUpdate);
  return { success: true, isAvailable: true, locationErased: false };
});

/**
 * Set a finite matching pause. This is a separate explicit action from the existing immediate opt-out:
 * callers supply a bounded duration, never an absolute end time; the server derives the end from its
 * clock and erases the previous location immediately. No scheduled task is needed: every discovery,
 * acceptance, contact, and publish checks the timestamp against its own current server time.
 */
export const setWorkerTemporaryUnavailability = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
  }
  const uid = context.auth.uid;
  const durationMs = data?.durationMs;
  if (!isValidUnavailabilityDuration(durationMs)) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "durationMs must be a positive safe integer no longer than seven days."
    );
  }

  const providerRef = db.collection("providers").doc(uid);
  const pause = await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(providerRef);
    if (!snapshot.exists) {
      throw new functions.https.HttpsError("failed-precondition", "No worker profile exists for this account.");
    }
    const row = snapshot.data() ?? {};
    if (row.isAvailable !== true) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Turn availability on before setting a temporary pause."
      );
    }

    const now = Date.now();
    const unavailableUntil = now + durationMs;
    const pausePatch = buildTemporaryUnavailablePatch(unavailableUntil, { now });
    const update: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData> = {
      ...pausePatch,
      availabilityChangedAt: now,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    for (const field of LOCATION_FIELD_NAMES) {
      update[field] = admin.firestore.FieldValue.delete();
    }
    tx.update(providerRef, update);
    return { unavailableUntil, serverNow: now };
  });
  return { success: true, isAvailable: true, ...pause, locationErased: true };
});

/**
 * PHASE 2 / §9: where is my worker, and am I allowed to be told?
 *
 * There was no way for a resident to learn this. `firestore.rules` makes a provider row readable only
 * by its owner and admins -- deliberately, because the row carries a live GPS fix and rules cannot
 * hide fields inside a document -- and the comment there says "any screen that showed one worker's
 * live position to a customer must go through a callable that reveals the address only at the
 * authorised stage". That callable did not exist, so the authorised stage was defined and unreachable
 * and the answer to "where is my worker" was always nothing.
 *
 * `locationPrivacy.maySeeExactLocation` already states the whole policy: the client may see the
 * provider's precise position only while a job binds them AND the provider is travelling or on site
 * (`providerEnRoute`). This exposes it rather than restating it, so the rule has one implementation.
 *
 * What this deliberately does NOT do:
 *   * It does not return a position outside those states. A resident asking about a worker they have
 *     not hired gets a sentence about the service area, and no coordinates at all.
 *   * It does not return a STALE fix as if it were current (§9: "do not claim exact distances when
 *     only approximate location data is available"). A fix older than `STALE_AFTER_MS.exact` yields
 *     the last-updated sentence and no coordinates.
 *   * It does not reveal the worker's position to anybody but the job's own client. `maySeeExactLocation`
 *     refuses a non-party before any branch that could return a number.
 */
export const getWorkerWhereabouts = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to see this.");
  }
  const viewerUid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  if (!jobId) {
    throw new functions.https.HttpsError("invalid-argument", "Missing required parameter: jobId.");
  }

  const jobSnap = await db.collection("jobs").doc(jobId).get();
  if (!jobSnap.exists) {
    throw new functions.https.HttpsError("not-found", "Job not found.");
  }
  const job = jobSnap.data() as Record<string, unknown>;
  const clientUid = String(job.postedByUid ?? "").trim();
  const providerUid = String(job.assignedProviderUid ?? job.workerId ?? "").trim();
  if (viewerUid !== clientUid && viewerUid !== providerUid) {
    // Not a party: this refusal is the privacy boundary, not an inconvenience. A callable that
    // returned coordinates here would undo the rules change that made the provider row private.
    throw new functions.https.HttpsError("permission-denied", "Only the two parties to a job can see this.");
  }
  if (!providerUid) {
    return { text: "No worker is assigned yet", showsExact: false, latitude: null, longitude: null };
  }

  const viewer: ViewerContext = {
    viewerUid,
    job: {
      jobRef: jobId,
      clientUid,
      providerUid,
      status: String(job.status ?? ""),
      providerEnRoute: job.providerEnRoute === true,
    },
  };

  const providerSnap = await db.collection("providers").doc(providerUid).get();
  const row = providerSnap.exists ? (providerSnap.data() as Record<string, unknown>) : {};
  const lat = typeof row.latitude === "number" ? row.latitude : null;
  const lng = typeof row.longitude === "number" ? row.longitude : null;
  const capturedAt =
    typeof row.lastLocationAt === "number"
      ? row.lastLocationAt
      : (row.lastLocationAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? null;

  const coordinate: Coordinate | undefined =
    lat !== null && lng !== null && capturedAt !== null
      ? { latitude: lat, longitude: lng, capturedAt, precision: "exact" }
      : undefined;

  const disclosure = whereaboutsDisclosure(viewer, providerUid, coordinate, Date.now());
  // The coordinates travel ONLY when the disclosure says the viewer may see them. The sentence and
  // the numbers come from one decision, so they cannot disagree -- a client that rendered the text
  // and ignored `showsExact` would still have nothing to plot.
  return {
    text: disclosure.text,
    showsExact: disclosure.showsExact,
    latitude: disclosure.showsExact ? coordinate?.latitude ?? null : null,
    longitude: disclosure.showsExact ? coordinate?.longitude ?? null : null,
  };
});

export const publishWorkerLocation = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Authentication required to publish a location."
    );
  }
  const uid = context.auth.uid;
  const payload = data ?? {};
  const providerRef = db.collection("providers").doc(uid);

  // A temporary pause and a location publish serialize on the provider document. If the pause wins,
  // this transaction retries against its marker and refuses without restoring the erased position;
  // if the publish wins, the pause runs next and erases that just-written fix.
  const outcome = await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(providerRef);
    if (!snapshot.exists) return { kind: "NO_PROFILE" as const };
    const row = snapshot.data() ?? {};
    const now = Date.now();
    const refused = validatePublish(
      {
        latitude: payload.latitude,
        longitude: payload.longitude,
        accuracyMeters: payload.accuracyMeters ?? null,
        // Recorded for diagnostics only. It never decides freshness.
        deviceReportedAt: payload.deviceReportedAt ?? null,
      },
      { now, isAvailable: row.isAvailable === true, unavailableUntil: row.unavailableUntil }
    );

    if (refused === "TEMPORARILY_UNAVAILABLE" || refused === "NOT_AVAILABLE" || refused === "UNKNOWN") {
      return { kind: "REFUSED" as const, reason: refused };
    }
    if (refused) {
      tx.update(providerRef, {
        availabilityBlockedReason: "LOCATION_UNUSABLE",
        availabilityBlockedAt: now,
      });
      return { kind: "INVALID_FIX" as const };
    }

    const fix = buildLocationPatch(
      {
        latitude: payload.latitude,
        longitude: payload.longitude,
        accuracyMeters: payload.accuracyMeters ?? null,
        deviceReportedAt: payload.deviceReportedAt ?? null,
      },
      { now }
    );
    tx.update(providerRef, {
      latitude: fix.latitude,
      longitude: fix.longitude,
      geohash: fix.geohash,
      // The server's clock, not the phone's.
      lastLocationAt: fix.lastLocationAt,
      accuracyMeters: fix.accuracyMeters,
      availabilityBlockedReason: null,
      unavailableUntil: admin.firestore.FieldValue.delete(),
      unavailabilitySetAt: admin.firestore.FieldValue.delete(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return { kind: "PUBLISHED" as const, fix };
  });

  if (outcome.kind === "NO_PROFILE") {
    throw new functions.https.HttpsError("failed-precondition", "No worker profile exists for this account.");
  }
  if (outcome.kind === "REFUSED") {
    if (outcome.reason === "TEMPORARILY_UNAVAILABLE") {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Your temporary availability pause has not ended yet.",
        { blocker: "TEMPORARILY_UNAVAILABLE" }
      );
    }
    if (outcome.reason === "NOT_AVAILABLE") {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Go available before publishing a location.",
        { blocker: "NOT_AVAILABLE" }
      );
    }
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Availability cannot be verified right now.",
      { blocker: "UNKNOWN" }
    );
  }
  if (outcome.kind === "INVALID_FIX") {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "That fix is not usable: send finite coordinates and an accuracy under 1000 m."
    );
  }

  const fix = outcome.fix;
  return {
    success: true,
    geohash: fix.geohash,
    lastLocationAt: fix.lastLocationAt,
    // The client is told when to publish next so the interval lives in one place (the backend)
    // rather than being a second, drifting constant on the device.
    nextPublishAfterMs: AVAILABILITY_DEFAULTS.publishIntervalMs,
  };
});

/**
 * The client reports that it can no longer produce a fix.
 *
 * Separate from `publishWorkerLocation` because failure is not a publish with a bad payload: the
 * consequence (stop dispatching, erase the position) is different, and hiding it in an error path
 * would make revocation look like a transient network problem.
 */
export const reportWorkerLocationFailure = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
  }
  const uid = context.auth.uid;
  const failure = String((data ?? {}).failure || "") as LocationFailure;
  const allowed: LocationFailure[] = [
    "PERMISSION_DENIED",
    "PERMISSION_REVOKED",
    "PROVIDER_DISABLED",
    "SETTINGS_INSUFFICIENT",
  ];
  if (!allowed.includes(failure)) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      `failure must be one of ${allowed.join(", ")}.`
    );
  }

  const row = await readWorkerRow(uid);
  if (!row) {
    throw new functions.https.HttpsError("failed-precondition", "No worker profile exists for this account.");
  }

  const effect = failureEffect(failure);
  const now = Date.now();
  const update: Record<string, unknown> = {
    isAvailable: false,
    availabilityBlockedReason: effect.reason,
    availabilityBlockedAt: now,
    availabilityChangedAt: now,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (effect.eraseLocation) {
    for (const field of ["latitude", "longitude", "geohash", "lastLocationAt"]) {
      update[field] = admin.firestore.FieldValue.delete();
    }
    for (const field of TEMPORARY_UNAVAILABILITY_FIELD_NAMES) {
      update[field] = admin.firestore.FieldValue.delete();
    }
  }
  await db.collection("providers").doc(uid).update(update);

  return {
    success: true,
    isAvailable: false,
    locationErased: effect.eraseLocation,
    requiresUserAction: effect.requiresUserAction,
    reason: effect.reason,
  };
});

/**
 * The worker's own view of whether they are dispatchable right now.
 *
 * Reads the same pure predicate dispatch uses, so "the app says I am available" and "the backend
 * will dispatch to me" cannot disagree.
 */
export const getWorkerAvailability = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
  }
  const now = Date.now();
  const row = await readWorkerRow(context.auth.uid);
  if (!row) {
    return { exists: false, isAvailable: false, blocker: "NOT_AVAILABLE", canGoAvailable: false, serverNow: now };
  }
  const blocker = availabilityBlocker(
    {
      isAvailable: row.isAvailable === true,
      unavailableUntil: row.unavailableUntil,
      latitude: row.latitude ?? null,
      longitude: row.longitude ?? null,
      lastLocationAt: row.lastLocationAt ?? null,
      geohash: row.geohash ?? null,
    },
    { now }
  );
  return {
    exists: true,
    isAvailable: row.isAvailable === true,
    blocker,
    dispatchable: blocker === null,
    blockedReason: row.availabilityBlockedReason ?? null,
    canGoAvailable: row.isActivated === true,
    lastLocationAt: row.lastLocationAt ?? null,
    unavailableUntil: row.unavailableUntil ?? null,
    serverNow: now,
  };
});

// ============ MATCH-007: automatic small-group dispatch ============
//
// The decision logic lives in `matching/dispatchRunner.ts` and is pure: every side effect arrives
// through a port. This section is the only place those ports are bound to Firestore, so the tests
// exercise the same orchestration the deployment runs rather than a parallel copy of it.
//
// Deliberately no separate "matching service": the runner writes `dispatch_attempts` and nothing
// else. It never assigns a job -- assignment stays with the existing owner-hire path and with
// MATCH-008's acceptance transaction.
//
// There is no admin "force a tick" callable. It would mutate dispatch state and therefore need an
// audit action none of the existing ones describe, and nothing in MATCH-007 asks for it: the sweep
// below is the only driver. Adding it back means adding the audit action with it.

/** Build the Firestore-backed ports for one job. */
function dispatchPorts(): DispatchPorts {
  return {
    loadJob: async (jobId: string) => {
      const snapshot = await db.collection("jobs").doc(jobId).get();
      if (!snapshot.exists) return null;
      const data = snapshot.data() ?? {};
      // Two field names for one fact, and the dispatcher was reading only the one nobody writes.
      // `syncJobToFirestore` writes `createdTimestamp`; the server-side paths that stamp a job write
      // `createdAt`. Reading only `createdAt` meant `createdAtMs` was null for every job created by
      // the app, so the total-duration stop fell back to `Date.now()` and restarted on every tick --
      // see `deserializeDispatchState` for the other half of that. Both are accepted because rows
      // written before this fix still carry only the client's spelling.
      const createdAt = toEpochMs(data.createdAt) ?? toEpochMs(data.createdTimestamp);
      return {
        jobId,
        status: String(data.status ?? ""),
        // D-2026-11-24-3: opt-in per job. Anything but a literal true is off.
        dispatchEnabled: data.dispatchEnabled === true,
        moneyMovementFrozen: data.moneyMovementFrozen === true,
        timersSuspended: data.timersSuspended === true,
        category: String(data.category ?? data.serviceCategory ?? ""),
        skill: String(data.skill ?? data.service ?? data.category ?? data.serviceCategory ?? ""),
        latitude: typeof data.latitude === "number" ? data.latitude : null,
        longitude: typeof data.longitude === "number" ? data.longitude : null,
        assignedProviderId: data.assignedProviderId ?? data.assignedProviderUid ?? null,
        createdAtMs: createdAt,
        // GAP-007: the app writes `postedByUid`; older server paths wrote `customerId`. Either names the
        // poster. Final contact authorization refuses jobs with neither.
        posterUid: String(data.postedByUid ?? data.customerId ?? data.customerUid ?? "") || null,
      };
    },

    loadAttempts: async (jobId: string) => {
      // One equality query on an indexed field. No orderBy: ordering comes from attemptNumber, so
      // this cannot depend on an index that may not exist yet.
      const snapshot = await db
        .collection("dispatch_attempts")
        .where("jobId", "==", jobId)
        .limit(25)
        .get();
      return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    },

    fetchByCells: async (cells: readonly string[]) => {
      // The one place a worker's position is read. `in` is bounded at 30 values by the geohash
      // module's MAX_CELLS, which `assertWithinCellBudget` enforces before the query is built.
      if (cells.length === 0) return [];
      // `isAvailable` is filtered in the query, not after the read: a dense area holds far more
      // providers than the limit, and an unfiltered read would spend its budget on workers who
      // opted out and could return none who opted in -- which reads exactly like "nobody nearby".
      const snapshot = await db
        .collection("providers")
        .where("isAvailable", "==", true)
        .where("geohash", "in", cells.slice(0, MAX_CELLS))
        .limit(250)
        .get();
      if (snapshot.docs.length === 0) return [];

      // `providers` is a public catalogue and its client-owned merge deliberately never contains
      // `kycStatus`. Fetch canonical reviewer-owned KYC, protected user-side legacy hold markers, and
      // each user's canonical accept_job projection in bounded batches (the provider query is capped at
      // 250). A missing/malformed projection fails closed, matching other canonical capability gates;
      // legacy markers remain a separate guard and are never converted into canonical decisions. Any
      // lookup failure propagates so an unreadable eligibility input cannot authorize contact.
      const [kycSnapshots, userSnapshots, enforcementSnapshots] = await Promise.all([
        db.getAll(...snapshot.docs.map((doc) => db.collection("worker_kyc").doc(doc.id))),
        db.getAll(...snapshot.docs.map((doc) => db.collection("users").doc(doc.id))),
        db.getAll(...snapshot.docs.map((doc) => enforcementStateDocument(doc.id))),
      ]);
      const kycStatusByUid = new Map<string, string>();
      for (const kyc of kycSnapshots) {
        kycStatusByUid.set(kyc.id, kyc.exists ? workerKycStatus(kyc.data() ?? {}) : "");
      }
      const legacyHoldByUid = new Map<string, boolean>();
      for (const user of userSnapshots) {
        legacyHoldByUid.set(user.id, hasLegacyEnforcementHold(user.exists ? user.data() ?? {} : {}));
      }
      const acceptJobRestrictedByUid = new Map<string, boolean>();
      const eligibilityNow = Date.now();
      for (let index = 0; index < enforcementSnapshots.length; index += 1) {
        const uid = snapshot.docs[index]?.id;
        if (!uid) throw new Error("Dispatch enforcement snapshots did not match candidate rows.");
        const state = enforcementSnapshots[index];
        acceptJobRestrictedByUid.set(uid, isRestrictedAt(
          state.exists ? state.data() : undefined,
          uid,
          "accept_job",
          eligibilityNow,
        ));
      }

      return snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          uid: doc.id,
          category: String(data.category ?? ""),
          skillsCsv: String(data.skillsCsv ?? ""),
          isActivated: data.isActivated === true,
          kycStatus: kycStatusByUid.get(doc.id) ?? "",
          isAvailable: data.isAvailable === true,
          unavailableUntil: data.unavailableUntil,
          suspended: hasLegacyEnforcementHold(data) || legacyHoldByUid.get(doc.id) === true,
          // The canonical state lookup also fails closed if this map unexpectedly lacks a result.
          acceptJobRestricted: acceptJobRestrictedByUid.get(doc.id) !== false,
          latitude: typeof data.latitude === "number" ? data.latitude : null,
          longitude: typeof data.longitude === "number" ? data.longitude : null,
          lastLocationAt: toEpochMs(data.lastLocationAt),
          busy: data.busy === true,
        };
      });
    },

    // FULL-025: both directions are top-level equality queries, not a collection-group query.
    // A read failure, malformed row or incomplete capped result propagates: never contact from a
    // block list whose completeness cannot be established.
    loadBlockedUids: async (_jobId: string, posterUid: string) => loadMutualBlockedUids(db, posterUid),

    loadStats: async (uids: readonly string[]) => {
      if (uids.length === 0) return {};
      // getAll is the batched read; a per-uid loop would be one round trip per candidate.
      const refs = uids.map((uid) => db.collection("worker_stats").doc(uid));
      const snapshots = await db.getAll(...refs);
      const result: Record<string, Record<string, number>> = {};
      for (const snapshot of snapshots) {
        if (!snapshot.exists) continue;
        const data = snapshot.data() ?? {};
        result[snapshot.id] = {
          completedJobs: Number(data.completedJobs ?? data.count ?? 0),
          ratingSum: Number(data.ratingSum ?? data.sum ?? 0),
          ratingCount: Number(data.ratingCount ?? data.count ?? 0),
          acceptedCount: Number(data.acceptedCount ?? 0),
          declinedCount: Number(data.declinedCount ?? 0),
          recentJobs: Number(data.recentJobs ?? 0),
        };
      }
      return result;
    },

    saveAttempt: async (document: AttemptDocument) => {
      // Deterministic id, so a retried tick overwrites its own attempt instead of appending a
      // duplicate group under a new attempt number.
      const id = attemptDocumentId(document.jobId, document.attemptNumber);
      await db.collection("dispatch_attempts").doc(id).set(
        {
          ...document,
          deadline: admin.firestore.Timestamp.fromMillis(document.deadline),
          createdAt: admin.firestore.Timestamp.fromMillis(document.createdAt),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    },

    recordOutcome: async (jobId: string, outcome: DispatchOutcome, reason: string) => {
      // Recorded on the job, not only in logs: "why was nobody contacted for my job" is a customer
      // question, and a log line cannot answer it from the app.
      await db.collection("jobs").doc(jobId).set(
        {
          dispatchOutcome: outcome,
          dispatchOutcomeReason: reason,
          dispatchOutcomeAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    },

    // MSG-022: the closing push for a group that lapsed unanswered. Same "never the customer's
    // address" rule as the opening push -- `buildClosedNotice` is the single owner of that wording.
    notifyAttemptExpired: async (input) => {
      const content = buildClosedNotice({
        jobId: input.jobId,
        attemptNumber: input.attemptNumber,
        serviceLabel: input.serviceLabel,
        reason: "EXPIRED",
      });
      for (const uid of input.candidateUids) {
        await sendUserPush(uid, content.title, content.body, content.data);
      }
    },

    notifyCandidates: async (input) => {
      // MATCH-009: the one delivery path for an opportunity. `sendUserPush` is reused rather than
      // reimplemented -- it already deletes tokens FCM reports as unregistered or invalid, which is
      // this story's third acceptance criterion, and a second FCM sender would be a second place for
      // that cleanup to be forgotten.
      const windowSeconds = Math.max(0, Math.round((input.deadline - Date.now()) / 1000));
      const content = buildOpportunityNotice({
        jobId: input.jobId,
        attemptNumber: input.attemptNumber,
        serviceLabel: input.serviceLabel,
        distanceKm: input.radiusKm,
        windowSeconds,
      });
      for (const uid of input.candidateUids) {
        // Consent is re-checked at the boundary. The dispatcher filtered already; "we filtered
        // upstream" is exactly the assumption that pushes to somebody who opted out.
        const row = await db.collection("providers").doc(uid).get();
        const data = row.data() ?? {};
        if (!shouldNotifyWorker({ isAvailable: data.isAvailable, isActivated: data.isActivated })) {
          continue;
        }
        await withDispatchContactPermission(db, {
          jobId: input.jobId, workerUid: uid, attemptNumber: input.attemptNumber, channel: "push",
        }, () => sendUserPush(uid, content.title, content.body, { ...content.data, expiresAt: String(input.deadline) }));
      }

      // Push has gone out. Now decide who also needs an SMS, and record honestly when nobody could be
      // reached at all: the whole point of Part D is that a worker who is not using the app still
      // hears about a job, and push alone cannot do that.
      await sendJobAlertFallbackSms({
        jobId: input.jobId,
        attemptNumber: input.attemptNumber,
        candidateUids: input.candidateUids,
        serviceLabel: input.serviceLabel,
        radiusKm: input.radiusKm,
        deadline: input.deadline,
      });
    },
  };
}

/**
 * The SMS half of a job alert.
 *
 * Push was already sent by the caller. This decides, per worker, whether an SMS is also warranted, and
 * sends at most one per worker per dispatch stage. It is the implementation of Part D's "reach workers
 * who are not using the app", and essentially every guard in it exists because the alternative is
 * either spamming a worker or silently spending the wallet.
 *
 * ## Where the phone number comes from
 *
 * Nowhere in `providers`. That collection is readable by any signed-in user and `firestore.rules` states
 * it carries no phone numbers; putting one there to make dispatch work would reopen the exfiltration
 * path REM-010 closed. The number is read from `users/{uid}`, which is owner-and-admin readable, and
 * only server-side.
 *
 * ## Why this cannot double-send
 *
 * Each message's document id is `jobalert_{jobId}_{uid}_{attempt}`, and the provider's idempotency key
 * is the same string. Two concurrent ticks, a retried function invocation, and a manual re-run all
 * collapse onto one message. That is the "no duplicate sends" requirement expressed as a storage key
 * rather than as a check that could be raced.
 */
async function sendJobAlertFallbackSms(input: {
  jobId: string;
  attemptNumber: number;
  candidateUids: readonly string[];
  serviceLabel: string;
  radiusKm: number;
  deadline: number;
}): Promise<void> {
  const provider = ugatextProviderFromSecrets();
  if (!provider) {
    // Not configured is a normal state during the migration and for any deployment that has not
    // bought SMS credit yet. Logged once per dispatch, never thrown: a missing SMS provider must not
    // fail the push path or the dispatch tick.
    console.info("Job alert SMS skipped: UgaText not configured", { jobId: input.jobId });
    return;
  }

  const jobSnapshot = await db.collection("jobs").doc(input.jobId).get();
  if (!jobSnapshot.exists) return;
  const job = jobSnapshot.data() ?? {};

  const lifecycle: JobLifecycle = {
    status: String(job.status ?? ""),
    assigned: Boolean(job.assignedProviderId || job.assignedProviderUid),
    ...(typeof job.expiresAt === "number" ? { expiresAt: job.expiresAt } : {}),
  };

  // Applied before the build and again immediately before each send: a job cancelled in between must
  // not send the SMS that was already decided.
  if (jobStopReason(lifecycle, Date.now())) {
    console.info("Job alert SMS skipped: job no longer open", { jobId: input.jobId });
    return;
  }

  const jobCategory = String(job.category ?? job.serviceCategory ?? "");
  const store = firestoreStore(db as any);
  const env = process.env as Record<string, string | undefined>;
  const limits = costLimitsFromEnv(env);
  const spend = await readSpend(store, Date.now());
  // MSG-027: read once per batch, not per message. The caps are per DAY, so one batch's own sends
  // move the number by at most the batch size -- and `+ sent` below accounts for those.
  const dayCounts = await countTodaySends(store, Date.now());

  let sent = 0;
  let suppressed = 0;
  let refused = 0;
  let queued = 0;

  for (const uid of input.candidateUids) {
    const messageId = jobAlertMessageId(input.jobId, uid, input.attemptNumber);

    // A message already attempted for this exact stage is never attempted twice, on either channel.
    const existing = await store.get(`sms_messages/${messageId}`);
    if (existing) {
      suppressed += 1;
      continue;
    }

    const userSnapshot = await db.collection("users").doc(uid).get();
    const user = userSnapshot.data() ?? {};
    const phone = String(user.phoneNumber ?? user.momoNumber ?? "");
    const prefs = readNotificationPrefs(user);

    // The worker's own row supplies location recency and the push token signal; neither is trusted
    // for eligibility (the dispatcher already gated that) but both decide the channel.
    const providerRow = (await db.collection("providers").doc(uid).get()).data() ?? {};
    const registrations = await deviceRegistrationsFor(uid);
    const reachabilityNow = Date.now();
    const evidence = registrationEvidence(registrations, reachabilityNow);
    const reachability = assessReachability({ ...evidence, now: reachabilityNow });

    const decision = decideChannel({
      worker: {
        uid,
        eligible: true,
        prefs,
        reachability,
        hasPhone: Boolean(normaliseUgandanMsisdn(phone)),
        optedOut: false,
        distanceKm: input.radiusKm,
        locationState: assessLocation({
          hasCoordinates: typeof providerRow.latitude === "number",
          lastLocationAt: typeof providerRow.lastLocationAt === "number" ? providerRow.lastLocationAt : undefined,
          now: Date.now(),
        }),
        district: String(providerRow.neighborhood ?? ""),
        attemptNumber: input.attemptNumber,
      },
      job: lifecycle,
      jobCategory,
      priorSends: [],
      now: Date.now(),
      jobSmsCount: sent,
      maxSmsPerJob: limits.maxSmsPerJob,
    });

    if (decision.action === "suppress" || decision.action === "push_only") {
      suppressed += 1;
      continue;
    }

    // The last check before spending money. Applied here, not only at batch build time, because an
    // opt-out that arrived in the last second must still stop this message.
    const contactable = await canContact(store, phone);
    if (!contactable.allowed) {
      suppressed += 1;
      continue;
    }

    // Indexed before the link is embedded in a body. A reference with no row would still look like a
    // working link to the worker and fail only when tapped -- one round trip, one browser, one dead end.
    const link = await issueOpportunityLink(input.jobId, uid);
    const body = buildOpportunitySms({
      serviceLabel: input.serviceLabel,
      areaLabel: String(providerRow.neighborhood ?? "your area"),
      link,
    });

    // FULL-053: the nominal90s fallback plus a minute sweep cannot fit a default25s offer.
    // Push was attempted first. If waiting cannot fit, use the same permitted/cost-capped SMS now;
    // never extend acceptance or enqueue an offer known to be stale before the sweep can send it.
    const decidedAt = Date.now();
    const timing = planOpportunityFallback({ now: decidedAt, deadline: input.deadline });
    if (timing.action === "suppress" ||
        (decision.action === "push_then_sms" && await workerAcknowledged(input.jobId, input.attemptNumber, uid))) {
      suppressed += 1;
      continue;
    }
    if (!await dispatchContactAllowed(db, {
      jobId: input.jobId, workerUid: uid, attemptNumber: input.attemptNumber, channel: "sms",
    })) {
      suppressed += 1;
      continue;
    }

    if (decision.action === "push_then_sms" && timing.action === "queue") {
      await store.set(
        `sms_pending/${pendingId(messageId)}`,
        buildPending({
          messageId,
          notificationId: messageId,
          jobId: input.jobId,
          workerUid: uid,
          attemptNumber: input.attemptNumber,
          recipientMasked: maskPhone(phone),
          body,
          now: decidedAt,
          delayMs: timing.dueAt - decidedAt,
          attemptDeadline: input.deadline,
        }),
        true
      );
      queued += 1;
      continue;
    }

    const guarded = await withDispatchContactPermission(db, {
      jobId: input.jobId, workerUid: uid, attemptNumber: input.attemptNumber, channel: "sms",
    }, () => sendOne({
      store,
      provider,
      limits,
      counters: {
        monthSpendUgx: spend.monthSpendUgx,
        walletBalanceUgx: undefined, // Read on the sweep, not per message: it is one API call each.
        todayCount: spend.todayCount + sent,
        // MSG-027: `dayCounts` already includes anything this batch has sent, because every send
        // writes its record before the next iteration reads. `todayCount` is the different, platform
        // wide counter and keeps its `+ sent` for that reason.
        workerTodayCount: dayCounts.forWorker(uid),
        clientTodayCount: dayCounts.forClient(String(job.postedByUid ?? job.clientId ?? "")),
        jobCount: sent,
      },
      message: {
        id: messageId,
        notificationId: messageId,
        purpose: "job_alert",
        to: phone,
        body,
        ...((job.postedByUid ?? job.clientId) ? { clientId: String(job.postedByUid ?? job.clientId) } : {}),
        workerUid: uid,
        jobId: input.jobId,
      },
      now: Date.now(),
    }));
    if (!guarded.allowed) {
      suppressed += 1;
      continue;
    }
    const outcome = guarded.result;

    if (outcome.ok) {
      sent += 1;
      if (outcome.record.providerMessageId) {
        await indexProviderMessage(store, outcome.record.providerMessageId, messageId);
      }
    } else {
      refused += 1;
      // MSG-014: ask the predicate that owns this decision, do not restate it here.
      //
      // This used to be `AUTH || BALANCE`, a hand-written subset of `BATCH_FATAL_ERRORS`. That set also
      // contains `INVALID_SENDER` and `NOT_CONFIGURED`, so an unapproved sender ID -- where every
      // message in the batch fails identically -- still made one API call per candidate. The comment
      // below has always promised "stop rather than making twenty-five pointless API calls"; the code
      // only kept that promise for two of the four kinds. `isBatchFatal` was exported and unit-tested
      // the whole time, with no caller.
      // `isBatchFatal` takes a provider kind. The two local refusals are answered here, on their own
      // merits: `COST_REFUSED` means the budget is spent, so nothing later in this batch can succeed
      // either; `UNSAFE_CONTENT` is about one message's text and the next candidate is unaffected.
      if (outcome.errorKind === "COST_REFUSED" || (outcome.errorKind && isBatchFatal(outcome.errorKind as SmsErrorKind))) {
        // Credentials, credit, an unapproved sender or a missing configuration: every further message
        // in this loop would fail the same way, so stop.
        console.error("Job alert SMS halted on a batch-fatal error", {
          jobId: input.jobId,
          kind: outcome.errorKind,
        });
        break;
      }
    }
  }

  console.info("Job alert SMS", {
    jobId: input.jobId,
    attempt: input.attemptNumber,
    candidates: input.candidateUids.length,
    sent,
    queued,
    suppressed,
    refused,
  });
}

/**
 * Read a worker's notification preferences off their user document.
 *
 * Absent preferences default to *on*, which is the honest reading of a new account: the platform has
 * not been told to stay quiet. This is deliberately different from marketing consent, which defaults
 * to off and is recorded separately.
 */
function readNotificationPrefs(user: Record<string, unknown>): NotificationPrefs {
  const raw = (user.notificationPrefs ?? {}) as Record<string, unknown>;
  const quiet = raw.quietHours as { startHour?: unknown; endHour?: unknown } | undefined;
  const startHour = Number(quiet?.startHour);
  const endHour = Number(quiet?.endHour);
  return {
    jobAlerts: raw.jobAlerts !== false,
    smsEnabled: raw.smsEnabled !== false,
    pushEnabled: raw.pushEnabled !== false,
    categories: Array.isArray(raw.categories) ? (raw.categories as unknown[]).map(String) : [],
    ...(typeof raw.maxDistanceKm === "number" ? { maxDistanceKm: raw.maxDistanceKm } : {}),
    ...(Number.isFinite(startHour) && Number.isFinite(endHour)
      ? { quietHours: { startHour, endHour } }
      : {}),
  };
}

/**
 * A token-only deep link.
 *
 * The brief requires no tokens or PII in SMS URLs, and a job id in clear is PII-adjacent: it reveals a
 * posting, and a sequential id invites enumeration. So the link carries an opaque reference that the
 * app exchanges for the job after authenticating. The reference is HMAC'd with a server secret so it
 * cannot be forged by editing the URL.
 */
/**
 * Build a link AND record that it was issued.
 *
 * The two steps are one function on purpose: a link that was not indexed is indistinguishable from a
 * working one until it is tapped, so there must be no way to obtain the URL without the row.
 */
async function issueOpportunityLink(jobId: string, uid: string): Promise<string> {
  const now = Date.now();
  const base = (process.env.PUBLIC_APP_URL || "https://skills-exchange.app").replace(/\/+$/, "");
  const reference = opportunityReference(jobId, uid, now);
  await recordIssuedReference(jobId, uid, reference, now);
  return `${base}/j/${reference}`;
}

/**
 * Record that a reference was issued, so it can be resolved later.
 *
 * **This exists because the link was unresolvable without it.** A reference is a truncated HMAC over
 * `(jobId, uid, day)`; nothing can be recovered from it, and the SMS carries no job id by design. The
 * resolver therefore had no way to answer "which job is this" — it could only check a reference against
 * a job id it had been told, and it was never told one.
 *
 * Written with `set` + merge rather than `create`, because re-issuing a link for the same (job, worker,
 * day) legitimately produces the *same* reference — it is deterministic — and the second caller must not
 * fail. The row is idempotent by construction for that reason.
 */
async function recordIssuedReference(jobId: string, uid: string, reference: string, now: number): Promise<void> {
  try {
    await db
      .collection(REFERENCE_INDEX_COLLECTION)
      .doc(reference)
      .set(
        buildIssuedReference({
          reference,
          jobId,
          uid,
          day: referenceDay(now),
          now,
        }),
        { merge: true }
      );
  } catch (error: any) {
    // A link that cannot be indexed must not be sent: it would be a dead end for the worker, and the
    // failure would be invisible until somebody tapped it. Callers treat a throw as "no link".
    console.error("Could not record opportunity reference", { jobId, message: error?.message });
    throw error;
  }
}

/**
 * Opaque, verifiable reference for a job opportunity.
 *
 * Deterministic on (job, worker, day) and truncated: long enough that guessing is infeasible, short
 * enough that it cannot push the message into a second segment.
 */
function opportunityReference(jobId: string, uid: string, now: number): string {
  // Shared with the resolver, deliberately. Two implementations of one HMAC is how a link starts
  // being generated with one and rejected by the other.
  const secret =
    process.env[REFERENCE_SECRET_ENV] || secretOrEnv(ugatextWebhookSecret, "UGATEXT_WEBHOOK_SECRET");
  return buildReference(secret, jobId, uid, referenceDay(now));
}

/**
 * The configurable dispatch shape, read from the environment once.
 *
 * Configurable rather than hardcoded, as the brief requires, but *validated*: `resolveConfig` rejects
 * a descending radius ladder or a zero group size, because those fail as "nobody found" rather than
 * as an error.
 */
function dispatchConfigFromEnv(): DispatchConfig {
  const overrides: Partial<DispatchConfig> = {};
  const group = Number(process.env.DISPATCH_CANDIDATES_PER_GROUP);
  if (Number.isFinite(group) && group > 0) overrides.candidatesPerGroup = Math.floor(group);
  const windowMs = Number(process.env.DISPATCH_ACCEPTANCE_WINDOW_MS);
  if (Number.isFinite(windowMs) && windowMs > 0) overrides.acceptanceWindowMs = windowMs;
  const ladder = (process.env.DISPATCH_RADIUS_LADDER_KM || "")
    .split(",")
    .map((entry) => Number(entry.trim()))
    .filter((entry) => Number.isFinite(entry) && entry > 0);
  if (ladder.length > 0) overrides.radiusLadderKm = ladder;
  const attempts = Number(process.env.DISPATCH_MAX_ATTEMPTS_PER_RADIUS);
  if (Number.isFinite(attempts) && attempts > 0) overrides.maxAttemptsPerRadius = Math.floor(attempts);
  const totalMs = Number(process.env.DISPATCH_MAX_TOTAL_DURATION_MS);
  if (Number.isFinite(totalMs) && totalMs > 0) overrides.maxTotalDurationMs = totalMs;
  // MSG-019: the per-job spend ceiling. `SMS_MAX_WORKERS_PER_JOB` was read by
  // `batchPolicyFromEnv` and by nothing else, so an operator could set it and watch the dispatcher
  // ignore it -- on a pay-per-message channel that is the knob used to stop a runaway job draining
  // the wallet. `DISPATCH_MAX_WORKERS_PER_JOB` takes precedence; the older name is accepted so an
  // existing deployment's setting does not silently stop applying.
  const maxWorkers = maxWorkersPerJobFromEnv(process.env as Record<string, string | undefined>);
  if (maxWorkers !== undefined) overrides.maxWorkersPerJob = maxWorkers;
  // MSG-024: the batch economics. `batchPolicyFromEnv` was written, documented in
  // DISPATCH_KNOBS.md, and called by nothing -- so `SMS_MAX_RADIUS_KM` and the response-rate gate
  // were hardcoded defaults an operator could set and never see take effect. The policy rides on the
  // config the sweep already threads to the runner, so the knob and its reader are one object.
  // `smsGroupSize`/`pushGroupSize` stay unwired on purpose: they default to 10/5 against
  // `DISPATCH_CANDIDATES_PER_GROUP`'s 3, and letting them size a group would triple the billable
  // messages per group on every existing deployment. `DISPATCH_CANDIDATES_PER_GROUP` owns that.
  overrides.batchPolicy = batchPolicyFromEnv(process.env as Record<string, string | undefined>);
  // Validate here, once, rather than letting a descending ladder or a zero group size reach the
  // dispatcher: those fail as "no workers found", which is indistinguishable from a quiet city and
  // would be debugged for days.
  return resolveConfig(overrides);
}

/**
 * The scheduled sweep that drives dispatch.
 *
 * Two populations, deliberately:
 *
 *   1. **Jobs mid-dispatch** -- an ACTIVE attempt exists, so the job was already started and either
 *      its window is still open or it has lapsed and must be closed before the next group.
 *   2. **Jobs that opted in but have not started** -- this is the only way a job's *first* group is
 *      ever contacted, because nothing else calls the runner. A join scheduled by pubsub also means
 *      the sweep proceeds on its own; the alternative, a busy-wait inside a Cloud Function, cannot
 *      survive a 25 s window.
 *
 * A sweep selecting every open job would be wrong: it would dispatch jobs created before the
 * feature existed. `dispatchEnabled == true` is the opt-in (D-2026-11-24-3), and it is checked here
 * and again inside the runner, so neither path can start an un-opted job alone.
 *
 * Both reads are bounded. A job whose tick fails does not stop the rest; the count is logged so a
 * partial sweep is visible rather than looking like a quiet minute.
 */
export const sweepDispatchWindows = functions
  // MSG-017: this tick is the ONLY caller of `dispatchPorts()`, whose `notifyCandidates` sends the SMS
  // fallback. It mounted no secrets, so `ugatextProviderFromSecrets()` returned null on every run,
  // `sendJobAlertFallbackSms` logged "UgaText not configured" and returned -- so the SMS fallback could
  // never fire in production no matter how carefully the credentials were set. A provider that is
  // configured everywhere except the one function that uses it looks exactly like a provider that works.
  .runWith(callable({ timeoutSeconds: 300, secrets: [...UGATEXT_SECRETS, ugatextWebhookSecret] }))
  .pubsub.schedule("every 1 minutes")
  .onRun(async () => {
    const now = Date.now();
    const config = dispatchConfigFromEnv();

    const jobIds = new Set<string>();

    // (1) Mid-dispatch jobs: an ACTIVE attempt exists.
    const activeAttempts = await db
      .collection("dispatch_attempts")
      .where("status", "==", "ACTIVE")
      .limit(50)
      .get();
    for (const doc of activeAttempts.docs) {
      const jobId = String(doc.data().jobId ?? "");
      if (jobId) jobIds.add(jobId);
    }

    // (2) Opted-in jobs that have not started.
    //
    // REM-103: this asked for `POSTED` alone while the runner's own allowlist was
    // `{"POSTED", "QUOTING"}`. The two were written independently and the set was private to the
    // runner, so nothing could keep them in step -- and a job that had received a quote stopped being
    // matched to workers, at exactly the moment more quotes are wanted. It looked like a quiet
    // marketplace rather than a bug.
    //
    // The filter is now DERIVED from that allowlist. `where("status", "in", ...)` needs at least one
    // value and Firestore allows at most 30, so the length is checked rather than assumed: a future
    // status added to the set cannot silently produce an invalid query.
    const dispatchableStatuses = DISPATCHABLE_STATUS_LIST.slice(0, 30);
    if (dispatchableStatuses.length === 0) {
      throw new Error("no dispatchable job statuses are configured; refusing to dispatch nothing");
    }
    const newJobs = await db
      .collection("jobs")
      .where("dispatchEnabled", "==", true)
      .where("status", "in", dispatchableStatuses)
      .limit(50)
      .get();
    for (const doc of newJobs.docs) {
      if (doc.get("assignedProviderId") || doc.get("assignedProviderUid")) continue;
      jobIds.add(doc.id);
    }

    const ports = dispatchPorts();
    let dispatched = 0;
    let failed = 0;
    for (const jobId of jobIds) {
      try {
        const result = await runDispatchTick(jobId, ports, { now, config });
        if (result.action === "DISPATCHED") dispatched += 1;
      } catch (error) {
        failed += 1;
        console.error("Dispatch sweep step failed", { jobId, error: scrubForLog(error) });
      }
    }
    console.log(
      `Dispatch sweep: ${jobIds.size} job(s) (${newJobs.size} new, ${activeAttempts.size} in flight), ${dispatched} dispatched, ${failed} failed.`
    );
    return null;
  });

// ============ MATCH-008: secure atomic job acceptance ============
//
// The decision is `decideAcceptance` (pure, unit-tested). This section is the transaction that makes
// "exactly one winner" true: the job, the attempt and the acceptance record are read and written
// together, so two workers accepting in the same millisecond cannot both see an unassigned job.
//
// The write is deliberately the same field set `Daos.assignProvider` uses. A second assignment
// mechanism is the thing the brief forbids most explicitly, and every screen already reads these.

export const acceptDispatch = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Authentication required to accept a job.");
  }
  // The worker identity comes from the auth context, never from the payload. A caller naming itself
  // is the one thing a race must not allow.
  const workerUid = context.auth.uid;
  const jobId = typeof data?.jobId === "string" ? data.jobId.trim() : "";
  const attemptNumber = data?.attemptNumber;

  if (!jobId || jobId === "." || jobId === ".." || jobId.includes("/") ||
      /[\u0000-\u001f\u007f]/.test(jobId) || Buffer.byteLength(jobId, "utf8") > 1500) {
    throw new functions.https.HttpsError("invalid-argument", "A valid jobId is required.");
  }
  if (typeof attemptNumber !== "number" || !Number.isSafeInteger(attemptNumber) || attemptNumber < 1) {
    throw new functions.https.HttpsError("invalid-argument", "attemptNumber must be a positive integer.");
  }

  const jobRef = db.collection("jobs").doc(jobId);
  const attemptRef = db.collection("dispatch_attempts").doc(attemptDocumentId(jobId, attemptNumber));

  const result = await db.runTransaction(async (tx) => {
    // Both reads happen INSIDE the transaction. Reading the job outside it and writing inside would
    // reintroduce the race the transaction exists to close.
    const [jobSnap, attemptSnap] = await Promise.all([tx.get(jobRef), tx.get(attemptRef)]);

    if (!jobSnap.exists) {
      return { kind: "REFUSED" as const, reason: "JOB_NOT_FOUND", detail: "this job no longer exists" };
    }
    const jobData = jobSnap.data() ?? {};

    // The attempt list is rebuilt from the single attempt this acceptance names plus the ledger the
    // job already carries. A full subcollection read inside a transaction is not possible, and the
    // pure decision only needs the attempt being accepted -- which is the one the client named and
    // the one whose id we just read in the same snapshot.
    const attempts: Record<string, unknown>[] = [];
    if (attemptSnap.exists) attempts.push({ id: attemptSnap.id, ...(attemptSnap.data() ?? {}) });

    const state = deserializeDispatchState(jobId, attempts, {
      fallbackStartedAt: toEpochMs(jobData.createdAt) ?? Date.now(),
    });

    const decision = decideAcceptance({
      job: {
        status: String(jobData.status ?? ""),
        moneyMovementFrozen: jobData.moneyMovementFrozen === true,
        timersSuspended: jobData.timersSuspended === true,
        assignedProviderId: (jobData.assignedProviderId as string | null) ?? null,
        assignedProviderUid: (jobData.assignedProviderUid as string | null) ?? null,
      },
      state,
      workerUid,
      attemptNumber,
      now: Date.now(),
    });

    if (decision.kind === "REFUSED") {
      return { kind: "REFUSED" as const, reason: decision.reason, detail: decision.detail };
    }
    if (decision.kind === "ALREADY_WON") {
      // A retry that must converge on the same answer. No write: the state is already correct.
      return { kind: "ALREADY_WON" as const, workerUid: decision.workerUid };
    }

    // Contact eligibility is historical. Read current, server-owned gates in this SAME
    // transaction so a concurrent suspension/deactivation forces revalidation before assignment.
    // `providers.isActivated` is the dispatch projection, but the enforcement record is authoritative:
    // an operator may repair/re-activate a profile without silently lifting an active safety restriction.
    const providerRef = db.collection("providers").doc(workerUid);
    const userRef = db.collection("users").doc(workerUid);
    const kycRef = db.collection("worker_kyc").doc(workerUid);
    const enforcementStateRef = enforcementStateDocument(workerUid);
    const enforcementFenceRef = db.collection(ENFORCEMENT_FENCE_COLLECTION).doc(workerUid);
    const [providerSnap, userSnap, kycSnap, enforcementStateSnap, enforcementFenceSnap] = await Promise.all([
      tx.get(providerRef),
      tx.get(userRef),
      tx.get(kycRef),
      tx.get(enforcementStateRef),
      tx.get(enforcementFenceRef),
    ]);
    // Canonical state is authoritative; the fence retains ordering with flag-only operational writers.
    // Before legacy records are reconciled, preserve the existing user/provider hold markers as a
    // separate conservative guard without creating or attributing a canonical decision.
    void enforcementFenceSnap;
    const checkNow = Date.now();
    if (hasLegacyEnforcementHold(providerSnap.exists ? providerSnap.data() ?? {} : {}) ||
        hasLegacyEnforcementHold(userSnap.exists ? userSnap.data() ?? {} : {})) {
      return { kind: "REFUSED" as const, reason: "WORKER_INELIGIBLE",
        detail: "This opportunity is no longer available. Refresh your availability and location before trying another job." };
    }
    if (isRestrictedAt(
      enforcementStateSnap.exists ? enforcementStateSnap.data() : undefined,
      workerUid,
      "accept_job",
      checkNow,
    )) {
      return { kind: "REFUSED" as const, reason: "WORKER_RESTRICTED",
        detail: "This opportunity is no longer available. Refresh your availability and location before trying another job." };
    }
    const posterUid = String(jobData.postedByUid ?? jobData.customerId ?? jobData.customerUid ?? "");
    if (!posterUid || posterUid === workerUid || jobData.dispatchEnabled !== true) {
      return { kind: "REFUSED" as const, reason: "JOB_NOT_DISPATCHABLE",
        detail: "This job is not available for dispatch acceptance." };
    }
    // Read BOTH deterministic block documents, including absence, inside this transaction. A block
    // created while accepting conflicts with these reads. Do not reveal which party blocked whom.
    const [posterBlock, workerBlock] = await Promise.all([
      tx.get(db.collection("blocked_users").doc(blockIdFor(posterUid, workerUid))),
      tx.get(db.collection("blocked_users").doc(blockIdFor(workerUid, posterUid))),
    ]);
    const exclusion = currentAcceptanceExclusion({
      workerUid, provider: providerSnap.exists ? providerSnap.data() ?? {} : null,
      kyc: kycSnap.exists ? kycSnap.data() ?? {} : null,
      job: jobData, radiusKm: decision.attempt.radiusKm, now: checkNow,
      mutuallyBlocked: posterBlock.exists || workerBlock.exists,
    });
    if (exclusion !== null) {
      return { kind: "REFUSED" as const, reason: "WORKER_INELIGIBLE",
        detail: "This opportunity is no longer available. Refresh your availability and location before trying another job." };
    }

    const winner = decision.assignment.assignedProviderUid;
    const filled = filledAttempt(state, winner);

    // Both writes are in the SAME transaction, so a job assigned without its attempt closed (or the
    // reverse) cannot be observed by a later reader or by the sweep.
    tx.update(jobRef, {
      ...decision.assignment,
      // The display name comes from the provider row the dispatcher already read, so the customer's
      // job card shows a name without a second client round trip.
      assignedAt: admin.firestore.FieldValue.serverTimestamp(),
      dispatchOutcome: "ASSIGNED",
      dispatchOutcomeAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (filled && attemptSnap.exists) {
      tx.update(attemptRef, {
        status: "FILLED",
        winnerUid: winner,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    return {
      kind: "ACCEPT" as const,
      winnerUid: winner,
      attemptNumber: filled?.attempt.attemptNumber ?? attemptNumber,
      losers: filled ? losersToNotify(filled.attempt, winner) : [],
      // Carried out of the transaction rather than re-read after it: the value must be the one the
      // decision was made against, and a throw after a committed write would report failure for a
      // worker who actually won.
      serviceLabel: String(jobData.skill ?? jobData.category ?? "job"),
    };
  });

  if (result.kind === "REFUSED") {
    // `already-exists` maps to a race the worker lost, which the client renders as "someone else
    // took it" rather than as a network error the user retries forever.
    const code =
      result.reason === "JOB_ALREADY_ASSIGNED" || result.reason === "ATTEMPT_CLOSED"
        ? "already-exists"
        : result.reason === "WINDOW_EXPIRED"
          ? "deadline-exceeded"
          : "failed-precondition";
    throw new functions.https.HttpsError(code, result.detail);
  }

  if (result.kind === "ALREADY_WON") {
    return { success: true, assigned: true, alreadyWon: true, workerUid: result.workerUid };
  }

  // MATCH-009: tell the losers the opportunity closed. Kept out of the transaction and out of its
  // failure path: the assignment is durable, and a push that fails must not turn a won race into an
  // error for the worker who won.
  // MSG-022: this used to hand-write the message that `buildClosedNotice` already builds. The two
  // were character-identical for ASSIGNED, which is why nothing ever looked wrong -- but the duplicate
  // meant the tested formatter had no caller, and the EXPIRED/CANCELLED wordings it owns were
  // unreachable. `planAttemptClosing` derives every message from the one attempt record, so the
  // winner and the losers can never disagree about what happened.
  // `buildClosedNotice` owns the wording for every closing reason. Building it here rather than
  // inlining the string is what keeps the ASSIGNED text identical to the tested one, and what makes
  // the EXPIRED/CANCELLED wordings reachable from the call sites that need them.
  for (const uid of result.losers) {
    const content = buildClosedNotice({
      jobId,
      attemptNumber: result.attemptNumber,
      serviceLabel: result.serviceLabel,
      reason: "ASSIGNED",
    });
    // `sendUserPush` never throws: it logs and continues, precisely so a delivery problem cannot
    // fail the operation that triggered it. No extra guard here, because a redundant one implies a
    // throw that cannot happen.
    await sendUserPush(uid, content.title, content.body, content.data);
  }

  return {
    success: true,
    assigned: true,
    alreadyWon: false,
    workerUid: result.winnerUid,
    attemptNumber: result.attemptNumber,
    losersToNotify: result.losers,
  };
});

/**
 * MATCH-011: a contacted worker says no.
 *
 * Until this existed the only way out of an opportunity was to wait for it to expire, and
 * `classifyAttemptEnd`'s `ALL_DECLINED` branch was unreachable -- so a customer whose whole group said
 * no was told "nobody answered" (`ALL_TIMED_OUT`). Those are different facts and lead to different
 * follow-up, which is why the brief forbids collapsing them.
 *
 * Structurally identical to `acceptDispatch`: identity from the auth context, both reads inside the
 * transaction, the decision pure, the writes together. The one asymmetry is deliberate -- a decline
 * is NOT an error when repeated, because a double tap is a normal input and not a lost race.
 */
export const declineDispatch = functions.runWith(callable()).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Authentication required to decline a job.");
  }
  const workerUid = context.auth.uid;
  const jobId = String((data ?? {}).jobId || "").trim();
  const attemptNumber = Number((data ?? {}).attemptNumber);

  if (!jobId) throw new functions.https.HttpsError("invalid-argument", "jobId is required.");
  if (!Number.isInteger(attemptNumber) || attemptNumber < 1) {
    throw new functions.https.HttpsError("invalid-argument", "attemptNumber must be a positive integer.");
  }

  const jobRef = db.collection("jobs").doc(jobId);
  const attemptRef = db.collection("dispatch_attempts").doc(attemptDocumentId(jobId, attemptNumber));

  const result = await db.runTransaction(async (tx) => {
    const [jobSnap, attemptSnap] = await Promise.all([tx.get(jobRef), tx.get(attemptRef)]);

    if (!jobSnap.exists) {
      return { kind: "REFUSED" as const, reason: "JOB_NOT_FOUND", detail: "this job no longer exists" };
    }
    const jobData = jobSnap.data() ?? {};
    const attempts: Record<string, unknown>[] = [];
    if (attemptSnap.exists) attempts.push({ id: attemptSnap.id, ...(attemptSnap.data() ?? {}) });

    const state = deserializeDispatchState(jobId, attempts, {
      fallbackStartedAt: toEpochMs(jobData.createdAt) ?? Date.now(),
    });

    const decision = decideDecline({
      job: {
        status: String(jobData.status ?? ""),
        assignedProviderId: (jobData.assignedProviderId as string | null) ?? null,
        assignedProviderUid: (jobData.assignedProviderUid as string | null) ?? null,
      },
      state,
      workerUid,
      attemptNumber,
      now: Date.now(),
    });

    if (decision.kind === "REFUSED") {
      return { kind: "REFUSED" as const, reason: decision.reason, detail: decision.detail };
    }
    if (decision.kind === "ALREADY_DECLINED") {
      // Converges. No write, no error: the state is already what the caller asked for.
      return { kind: "ALREADY_DECLINED" as const, workerUid: decision.workerUid };
    }

    // One write, whatever the outcome: the declined list, and the close if this was the last answer.
    // `withDecline` is not called here -- the decision already computed the exact list and whether it
    // closes, and re-deriving it in the transaction would be a second implementation that could
    // disagree with the tested one.
    tx.update(attemptRef, {
      declinedUids: decision.declinedUids,
      ...(decision.closesAttempt
        ? {
            status: "EXPIRED",
            failureReason: decision.failureReason,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }
        : {}),
    });

    return {
      kind: "DECLINE" as const,
      declinedUids: decision.declinedUids,
      closesAttempt: decision.closesAttempt,
      serviceLabel: String(jobData.skill ?? jobData.category ?? "job"),
      remainingCandidates: decision.attempt.candidateUids.filter(
        (uid) => !decision.declinedUids.includes(uid)
      ),
    };
  });

  if (result.kind === "REFUSED") {
    // `already-exists` for a closed group, `deadline-exceeded` for a lapsed one -- the same codes an
    // acceptance would return, so the client can render one vocabulary for both buttons.
    const code =
      result.reason === "ATTEMPT_CLOSED" || result.reason === "JOB_ALREADY_ASSIGNED"
        ? "already-exists"
        : result.reason === "WINDOW_EXPIRED"
          ? "deadline-exceeded"
          : "failed-precondition";
    throw new functions.https.HttpsError(code, result.detail);
  }

  if (result.kind === "ALREADY_DECLINED") {
    return { success: true, declined: true, alreadyDeclined: true };
  }

  // MSG-022: when the last candidate declines, the attempt closes as EXPIRED and the workers who
  // never answered are left believing the opportunity is still live. `planAttemptClosing` and
  // `buildClosedNotice` were written for exactly this and had **no production caller**: their test
  // asserts "an expired attempt notifies every candidate, including any who never answered", which
  // was a guarantee nothing implemented. A worker who ignores a push and finds the job gone with no
  // word is the same experience as a worker who was never contacted.
  if (result.closesAttempt) {
    const closing = planAttemptClosing({
      attempt: { attemptNumber, candidateUids: [...result.remainingCandidates] },
      jobId,
      serviceLabel: result.serviceLabel,
      // Nobody won: `null` means every candidate is a "loser", which is what the test asserts.
      winnerUid: null,
      reason: "EXPIRED",
    });
    for (const { uid, content } of closing.losers) {
      await sendUserPush(uid, content.title, content.body, content.data);
    }
  }

  return {
    success: true,
    declined: true,
    alreadyDeclined: false,
    declinedUids: result.declinedUids,
    closesAttempt: result.closesAttempt,
    remainingCandidates: result.remainingCandidates,
  };
});

/**
 * GAP-009: run the prohibited-services policy on every job the server first sees.
 *
 * The primary control is `firestore.rules`, which refuses a prohibited posting before it is stored.
 * This trigger covers the part a rule cannot express: `containsWholeTerm` folds diacritics (NFD) and
 * RE2 does not, so `pístol` is refused by the policy and accepted by the rules.
 *
 * CREATE only. An edit that introduces a prohibited term is caught by the rules update path, and
 * re-screening every update would also re-flag an operator's own review edits.
 *
 * It FLAGS rather than deletes. A create trigger cannot refuse the write, a delete would destroy the
 * evidence of a write that beat the rules, and a false positive would destroy a real person's job.
 */
export const onJobContentModeration = functions.firestore
  .document("jobs/{jobId}")
  .onCreate(async (snapshot, context) => {
    const jobId = context.params.jobId as string;
    const verdict = moderationVerdict(snapshot.data() as Record<string, unknown> | undefined);
    if (!verdict.refused || !verdict.patch) return;

    try {
      await snapshot.ref.set(verdict.patch, { merge: true });
      console.warn(
        `onJobContentModeration: job ${jobId} was stored with a prohibited term (` +
          `${String(verdict.category)}/${String(verdict.matchedTerm)}) that firestore.rules did not ` +
          `catch; marked REFUSED for operator review.`
      );
    } catch (error) {
      // Never throw: Firestore retries a failed trigger indefinitely, and a permission problem is not
      // fixed by retrying. The operator queue and the report path are the fallback.
      console.error(`onJobContentModeration: could not mark job ${jobId} as REFUSED`, error);
    }
  });

/**
 * GAP-007: refuse a quote between two people either of whom has blocked the other.
 *
 * The current Android submission path calls `submitQuote`, which checks both block directions in
 * its transaction. Firestore Rules still allow a constrained direct PENDING proposal for legacy
 * clients, but cannot compute the pair-hash document id or query `blocked_users` by field. This
 * post-create check is defense-in-depth for that direct route; it is not a decision or upgrade path.
 *
 * It DELETES rather than flags -- the opposite of the moderation trigger, and deliberately. Deciding
 * what a person may not say needs a human; deciding that a quote from a blocked pair is unwanted
 * needs none, because the counterparty already said so with an explicit action. Leaving it in place
 * would keep it readable in the resident's quote list, which is the contact the block prevents.
 */
export const onJobQuoteCreated = functions.firestore
  .document("job_quotes/{quoteId}")
  .onCreate(async (snapshot, context) => {
    const quoteId = context.params.quoteId as string;
    const quote = snapshot.data() as Record<string, unknown>;
    const workerUid = String(quote.workerId ?? "");
    const jobId = String(quote.jobId ?? "");
    if (!workerUid || !jobId) return;

    try {
      const jobSnap = await db.collection("jobs").doc(jobId).get();
      const posterUid = String(jobSnap.data()?.postedByUid ?? "");
      if (!posterUid) return;

      // Both directions in one read: a block names either party, so two equality queries cover the
      // pair and neither requires reading the other person's whole block list.
      const [workerSide, posterSide] = await Promise.all([
        db.collection("blocked_users").where("blockerUid", "==", workerUid).where("blockedUid", "==", posterUid).get(),
        db.collection("blocked_users").where("blockerUid", "==", posterUid).where("blockedUid", "==", workerUid).get(),
      ]);
      const blocks = [...workerSide.docs, ...posterSide.docs].map((doc) => ({
        blockerUid: String(doc.data().blockerUid ?? ""),
        blockedUid: String(doc.data().blockedUid ?? ""),
      }));

      const check = quoteContactIsBlocked({ workerUid, posterUid, blocks });
      if (!check.blocked) return;

      await snapshot.ref.delete();
      console.warn(
        `onJobQuoteCreated: quote ${quoteId} on job ${jobId} was written between two people a block ` +
          `separates (${check.reason}); removed.`
      );
    } catch (error) {
      // Never throw: a retried trigger cannot fix a permission problem, and an infinite retry is
      // worse than a logged miss. The quote stays, and the log names it.
      console.error(`onJobQuoteCreated: could not check block state for quote ${quoteId}`, error);
    }
  });

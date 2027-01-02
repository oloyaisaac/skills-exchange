import { createHash } from "node:crypto";
import { hasRecordedEscrowApplication, hasVerifiedCollectionSuccess } from "./collectionEvidence";
import { isSafeIdentifier } from "./paymentContract";
import { workerDeductionAtBps } from "./workerDeductedQuote";

export interface CollectionReceiptPricingSnapshot {
  version: string | null;
  source: string | null;
  policyVersion: string | null;
  laborUgx: number | null;
  materialsUgx: number | null;
  additionalChargesUgx: number | null;
  customerTotalUgx: number | null;
  commissionUgx: number | null;
  maintenanceUgx: number | null;
  platformFeeUgx: number | null;
  workerNetEarningsUgx: number | null;
  commissionBps: number | null;
  maintenanceBps: number | null;
}

export interface CollectionReceiptContext {
  version: 1;
  payerUid: string;
  jobId: string;
  amountUgx: number;
  workerUid: string | null;
  pricingSnapshot: CollectionReceiptPricingSnapshot;
  pricingStatus: "VERIFIED" | "REQUIRES_RECONCILIATION";
}

export interface CollectionPaymentReceipt {
  schemaVersion: 1;
  receiptType: "COLLECTION";
  payerUid: string;
  jobId: string;
  collectionTransactionId: string;
  refundId: null;
  reference: string;
  providerReferenceId: string;
  providerExternalId: string;
  providerFinancialTransactionId: string | null;
  successEvidenceVersion: 1;
  jobReferenceEvidenceVersion: 1;
  amountUgx: number;
  /** The provider-confirmed amount, independently named for the customer receipt. */
  providerAmountUgx: number;
  currency: "UGX";
  /** Present only when snapshot provenance, stamped-rate arithmetic, and exact totals verify. */
  platformFeeUgx: number | null;
  pricingSnapshot: CollectionReceiptPricingSnapshot;
  pricingStatus: "VERIFIED" | "REQUIRES_RECONCILIATION";
  provider: "MTN_MOMO";
  method: "MTN_MOMO";
  status: "SUCCESSFUL";
  escrowStatus: "LOCKED" | "REQUIRES_RECONCILIATION";
  escrowLockReason: string;
  initiatedAtMillis: number;
  confirmedAtMillis: number;
  historyAtMillis: number;
  parties: { payerUid: string; workerUid: string | null };
}

function safeUgx(value: unknown, allowZero = true): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && (allowZero ? value >= 0 : value > 0);
}

function safeRate(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 10_000;
}

function optionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 && value === value.trim() ? value : null;
}

function optionalAmount(value: unknown): number | null {
  return safeUgx(value) ? value : null;
}

function optionalRate(value: unknown): number | null {
  return safeRate(value) ? value : null;
}

export function collectionReceiptDocumentId(transactionId: string): string {
  if (!isSafeIdentifier(transactionId)) throw new TypeError("Receipt transaction id is invalid.");
  return `rcpt_col_${createHash("sha256").update(transactionId).digest("hex")}`;
}

function pricingSnapshotFromJob(job: Record<string, unknown>): CollectionReceiptPricingSnapshot {
  return {
    version: optionalText(job.pricingSnapshotVersion),
    source: optionalText(job.pricingSnapshotSource),
    policyVersion: optionalText(job.pricingPolicyVersion),
    laborUgx: optionalAmount(job.laborTotal),
    materialsUgx: optionalAmount(job.materialsSubtotal),
    additionalChargesUgx: optionalAmount(job.additionalChargesUgx),
    customerTotalUgx: optionalAmount(job.customerTotalUgx),
    commissionUgx: optionalAmount(job.commissionUgx),
    maintenanceUgx: optionalAmount(job.maintenanceUgx),
    platformFeeUgx: optionalAmount(job.platformFeeUgx),
    workerNetEarningsUgx: optionalAmount(job.workerNetEarningsUgx),
    commissionBps: optionalRate(job.pricingCommissionBps),
    maintenanceBps: optionalRate(job.pricingMaintenanceBps),
  };
}

function isVerifiedPricingSnapshot(snapshot: CollectionReceiptPricingSnapshot, amountUgx: number): boolean {
  const requiredAmounts = [
    snapshot.laborUgx,
    snapshot.materialsUgx,
    snapshot.additionalChargesUgx,
    snapshot.customerTotalUgx,
    snapshot.commissionUgx,
    snapshot.maintenanceUgx,
    snapshot.platformFeeUgx,
    snapshot.workerNetEarningsUgx,
  ];
  if (snapshot.version !== "worker-deducted-v1" ||
      (snapshot.source !== "job-quote-accepted" && snapshot.source !== "job-agreement-bound") ||
      snapshot.policyVersion !== "worker-deducted-v1" ||
      snapshot.commissionBps === null || snapshot.maintenanceBps === null ||
      !requiredAmounts.every(value => value !== null) || snapshot.laborUgx! <= 0) {
    return false;
  }

  // Validate against the rates pinned on THIS snapshot, not today's policy constants. A receipt must
  // not certify arbitrary sums or an unrecognized writer, but a legitimate older rate remains a
  // record of what was agreed rather than being silently repriced.
  let expectedFees: { commissionUgx: number; maintenanceUgx: number; platformFeeUgx: number };
  try {
    expectedFees = workerDeductionAtBps(snapshot.laborUgx, snapshot.commissionBps, snapshot.maintenanceBps);
  } catch {
    // Malformed or over-100% stamped rates make this historical evidence unavailable; receipt
    // creation must continue with REQUIRES_RECONCILIATION rather than throwing/reconstructing.
    return false;
  }

  return snapshot.commissionUgx === expectedFees.commissionUgx &&
    snapshot.maintenanceUgx === expectedFees.maintenanceUgx &&
    snapshot.platformFeeUgx === expectedFees.platformFeeUgx &&
    snapshot.commissionUgx! <= Number.MAX_SAFE_INTEGER - snapshot.maintenanceUgx! &&
    snapshot.commissionUgx! + snapshot.maintenanceUgx! === snapshot.platformFeeUgx &&
    snapshot.workerNetEarningsUgx! <= Number.MAX_SAFE_INTEGER - snapshot.platformFeeUgx! &&
    snapshot.workerNetEarningsUgx! + snapshot.platformFeeUgx! === amountUgx &&
    snapshot.customerTotalUgx === amountUgx &&
    snapshot.laborUgx! <= Number.MAX_SAFE_INTEGER - snapshot.materialsUgx! &&
    snapshot.laborUgx! + snapshot.materialsUgx! <= Number.MAX_SAFE_INTEGER - snapshot.additionalChargesUgx! &&
    snapshot.laborUgx! + snapshot.materialsUgx! + snapshot.additionalChargesUgx! === amountUgx;
}

/**
 * Pin the payer, worker reference and exact server-written pricing fields at collection reservation.
 * No fee, payout or collection amount is set here; stamped fee arithmetic is checked only to decide
 * whether the snapshot can be verified. Incomplete or inconsistent legacy snapshots stay unavailable
 * rather than being reconstructed from today's policy.
 */
export function buildCollectionReceiptContext(
  jobValue: unknown,
  payerUid: string,
  jobId: string,
  amountUgx: number,
): CollectionReceiptContext {
  if (!isSafeIdentifier(payerUid) || !isSafeIdentifier(jobId) || !safeUgx(amountUgx, false)) {
    throw new TypeError("Receipt context needs a bound payer, job and positive whole-UGX amount.");
  }
  const job = jobValue !== null && typeof jobValue === "object" && !Array.isArray(jobValue)
    ? jobValue as Record<string, unknown>
    : {};
  // Match escrowRelease's assignment contract: an available canonical Firebase UID is authoritative,
  // even when older catalogue/provider aliases differ. Any malformed present canonical value (including
  // false/0) stays unresolved rather than falling back to an alias. Only undefined, null, and the
  // explicit empty-string legacy marker permit alias lookup. Because a receipt has one worker slot,
  // conflicting legacy aliases remain null instead of guessing which assignment the payout path accepts.
  const canonicalWorkerUid = job.assignedProviderUid;
  const canonicalWorkerUidMissing = canonicalWorkerUid === undefined ||
    canonicalWorkerUid === null || canonicalWorkerUid === "";
  let workerUid: string | null = null;
  if (!canonicalWorkerUidMissing) {
    workerUid = isSafeIdentifier(canonicalWorkerUid) ? canonicalWorkerUid : null;
  } else {
    const workerAliases = [job.assignedProvider, job.assignedWorkerId, job.assignedProviderId]
      .filter(value => value !== undefined && value !== null && value !== "");
    const validWorkerAliases = workerAliases.filter(isSafeIdentifier);
    workerUid = workerAliases.length > 0 && validWorkerAliases.length === workerAliases.length &&
      new Set(validWorkerAliases).size === 1
      ? validWorkerAliases[0]
      : null;
  }
  const pricingSnapshot = pricingSnapshotFromJob(job);
  return {
    version: 1,
    payerUid,
    jobId,
    amountUgx,
    workerUid,
    pricingSnapshot,
    pricingStatus: isVerifiedPricingSnapshot(pricingSnapshot, amountUgx)
      ? "VERIFIED"
      : "REQUIRES_RECONCILIATION",
  };
}

function receiptContextMatches(
  context: unknown,
  payment: Record<string, unknown>,
): context is CollectionReceiptContext {
  if (context === null || typeof context !== "object" || Array.isArray(context)) return false;
  const row = context as Record<string, unknown>;
  if (row.version !== 1 || row.payerUid !== payment.clientUid || row.jobId !== payment.jobId ||
      row.amountUgx !== payment.amount ||
      !(row.workerUid === null || isSafeIdentifier(row.workerUid)) ||
      (row.pricingStatus !== "VERIFIED" && row.pricingStatus !== "REQUIRES_RECONCILIATION") ||
      row.pricingSnapshot === null || typeof row.pricingSnapshot !== "object" || Array.isArray(row.pricingSnapshot)) {
    return false;
  }
  const snapshot = row.pricingSnapshot as Record<string, unknown>;
  const textKeys = ["version", "source", "policyVersion"];
  const amountKeys = ["laborUgx", "materialsUgx", "additionalChargesUgx", "customerTotalUgx",
    "commissionUgx", "maintenanceUgx", "platformFeeUgx", "workerNetEarningsUgx"];
  const rateKeys = ["commissionBps", "maintenanceBps"];
  return textKeys.every(key => snapshot[key] === null || optionalText(snapshot[key]) !== null) &&
    amountKeys.every(key => snapshot[key] === null || safeUgx(snapshot[key])) &&
    rateKeys.every(key => snapshot[key] === null || safeRate(snapshot[key]));
}

function deepEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (left === null || right === null || typeof left !== "object" || typeof right !== "object") return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => deepEqual(value, right[index]));
  }
  const leftObject = left as Record<string, unknown>;
  const rightObject = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftObject).sort();
  const rightKeys = Object.keys(rightObject).sort();
  return leftKeys.length === rightKeys.length && leftKeys.every((key, index) =>
    key === rightKeys[index] && deepEqual(leftObject[key], rightObject[key]));
}

/**
 * Build a payer receipt only from the exact verified provider success evidence already being committed.
 * Failed, pending, legacy-unverified and mismatched external-job rows never produce a collection receipt.
 */
export function buildCollectionPaymentReceipt(
  payment: Record<string, unknown>,
  input: { confirmedAtMillis: number; escrowLocked: boolean; escrowLockReason: string },
): CollectionPaymentReceipt | null {
  if (!hasVerifiedCollectionSuccess(payment) || payment.status !== "SUCCESSFUL" ||
      payment.provider !== "MTN_MOMO" ||
      !isSafeIdentifier(payment.transactionId) || !isSafeIdentifier(payment.jobId) ||
      !isSafeIdentifier(payment.clientUid) || !isSafeIdentifier(payment.providerReferenceId) ||
      payment.providerExternalId !== payment.jobId ||
      !safeUgx(payment.amount, false) || payment.currency !== "UGX" ||
      !safeUgx(payment.createdAt, false) || !safeUgx(input.confirmedAtMillis, false) ||
      typeof input.escrowLocked !== "boolean" || typeof input.escrowLockReason !== "string") {
    return null;
  }

  const rawContext = payment.receiptContext;
  const contextPresent = rawContext !== undefined && rawContext !== null;
  if (contextPresent && !receiptContextMatches(rawContext, payment)) return null;
  const context = contextPresent ? rawContext as CollectionReceiptContext : null;
  const pricingSnapshot = context ? context.pricingSnapshot : pricingSnapshotFromJob({});
  const pricingStatus = context?.pricingStatus === "VERIFIED" &&
      isVerifiedPricingSnapshot(pricingSnapshot, payment.amount)
    ? "VERIFIED"
    : "REQUIRES_RECONCILIATION";
  const providerFinancialTransactionId = optionalText(payment.providerFinancialTransactionId);
  const receipt: CollectionPaymentReceipt = {
    schemaVersion: 1,
    receiptType: "COLLECTION",
    payerUid: payment.clientUid,
    jobId: payment.jobId,
    collectionTransactionId: payment.transactionId,
    refundId: null,
    reference: payment.providerReferenceId,
    providerReferenceId: payment.providerReferenceId,
    providerExternalId: payment.providerExternalId as string,
    providerFinancialTransactionId,
    successEvidenceVersion: 1,
    jobReferenceEvidenceVersion: 1,
    amountUgx: payment.amount,
    // The success marker is only written by `decideConfirmation` after the authenticated provider's
    // exact amount and currency match this server-reserved amount; no second amount is guessed here.
    providerAmountUgx: payment.amount,
    currency: "UGX",
    platformFeeUgx: pricingStatus === "VERIFIED" ? pricingSnapshot.platformFeeUgx : null,
    pricingSnapshot,
    pricingStatus,
    provider: "MTN_MOMO",
    method: "MTN_MOMO",
    status: "SUCCESSFUL",
    escrowStatus: input.escrowLocked ? "LOCKED" : "REQUIRES_RECONCILIATION",
    escrowLockReason: input.escrowLocked ? "locked" : input.escrowLockReason,
    initiatedAtMillis: payment.createdAt,
    confirmedAtMillis: input.confirmedAtMillis,
    historyAtMillis: input.confirmedAtMillis,
    parties: { payerUid: payment.clientUid, workerUid: context ? context.workerUid : null },
  };
  return receipt;
}

export type RefundReceiptStatus =
  | "REQUESTED"
  | "PENDING"
  | "PROVIDER_CONFIRMED"
  | "FAILED"
  | "REVERSED"
  | "NEEDS_RECONCILIATION";

export interface VerifiedRefundProviderEvidence {
  /** Set only by an authenticated, exact-refund provider status adapter. */
  evidenceVersion: 1;
  provider: "MTN_MOMO";
  operation: "REFUND_STATUS";
  operationReference: string;
  jobId: string;
  amountUgx: number;
  currency: "UGX";
  providerStatus: "SUCCESSFUL" | "FAILED" | "REVERSED" | "PENDING";
  verifiedAtMillis: number;
}

/** Stored labels alone are never provider evidence. An unverified terminal label is reconciliation-required. */
export function refundReceiptStatus(
  refund: Record<string, unknown>,
  evidence?: VerifiedRefundProviderEvidence | null,
): RefundReceiptStatus {
  const stored = typeof refund.status === "string" ? refund.status.trim().toUpperCase() : "";
  if (evidence) {
    if (evidence.evidenceVersion !== 1 || evidence.provider !== "MTN_MOMO" ||
        evidence.operation !== "REFUND_STATUS" || evidence.operationReference !== refund.refundRef ||
        evidence.jobId !== refund.jobId || evidence.amountUgx !== refund.amount ||
        evidence.currency !== refund.currency || evidence.currency !== "UGX" ||
        !safeUgx(evidence.amountUgx, false) || !safeUgx(evidence.verifiedAtMillis, false)) {
      return "NEEDS_RECONCILIATION";
    }
    if (evidence.providerStatus === "SUCCESSFUL") return "PROVIDER_CONFIRMED";
    if (evidence.providerStatus === "FAILED") return "FAILED";
    if (evidence.providerStatus === "REVERSED") return "REVERSED";
    if (evidence.providerStatus === "PENDING") return "PENDING";
    return "NEEDS_RECONCILIATION";
  }
  if (stored === "RESERVED" || stored === "REQUESTED") return "REQUESTED";
  if (stored === "PENDING" && refund.initiationEvidenceVersion === 1) return "PENDING";
  // A stored SUCCESS/FAILED label is not the authenticated, amount-bound provider evidence itself.
  return "NEEDS_RECONCILIATION";
}

export interface RefundPaymentReceipt {
  schemaVersion: 1;
  receiptType: "REFUND";
  payerUid: string;
  jobId: string;
  collectionTransactionId: string;
  refundId: string;
  reference: string;
  amountUgx: number;
  /** Exact amount from refund-specific provider evidence, not the stored refund label. */
  providerAmountUgx: number;
  currency: "UGX";
  /** Original collection fee is shown only when that pricing snapshot is independently valid. */
  platformFeeUgx: number | null;
  pricingStatus: "VERIFIED" | "REQUIRES_RECONCILIATION";
  provider: "MTN_MOMO";
  method: "MTN_MOMO";
  status: "PROVIDER_CONFIRMED";
  occurredAtMillis: number;
  historyAtMillis: number;
  parties: { payerUid: string; workerUid: string | null };
}

export function refundReceiptDocumentId(refundRef: string): string {
  if (!isSafeIdentifier(refundRef)) throw new TypeError("Refund receipt id is invalid.");
  return `rcpt_ref_${createHash("sha256").update(refundRef).digest("hex")}`;
}

/** Only exact provider-confirmed refund evidence can produce a customer refund receipt. */
export function buildRefundPaymentReceipt(
  refund: Record<string, unknown>,
  evidence: VerifiedRefundProviderEvidence,
  collection: Record<string, unknown>,
): RefundPaymentReceipt | null {
  if (refundReceiptStatus(refund, evidence) !== "PROVIDER_CONFIRMED" ||
      typeof refund.refundRef !== "string" || !isSafeIdentifier(refund.refundRef) ||
      typeof refund.jobId !== "string" || !isSafeIdentifier(refund.jobId) ||
      typeof refund.payerUid !== "string" || !isSafeIdentifier(refund.payerUid) ||
      typeof refund.collectionTransactionId !== "string" || !isSafeIdentifier(refund.collectionTransactionId) ||
      typeof refund.providerReferenceId !== "string" || !isSafeIdentifier(refund.providerReferenceId) ||
      !safeUgx(refund.amount, false) || refund.currency !== "UGX" ||
      collection.transactionId !== refund.collectionTransactionId || collection.jobId !== refund.jobId ||
      collection.clientUid !== refund.payerUid || collection.provider !== "MTN_MOMO" ||
      collection.providerReferenceId !== refund.providerReferenceId ||
      !hasRecordedEscrowApplication(collection) ||
      collection.currency !== "UGX" || !safeUgx(collection.amount, false) ||
      evidence.operationReference !== refund.refundRef || evidence.jobId !== refund.jobId ||
      evidence.amountUgx !== refund.amount || evidence.verifiedAtMillis <= 0) {
    return null;
  }
  const rawContext = collection.receiptContext;
  const context = receiptContextMatches(rawContext, collection) ? rawContext : null;
  const pricingStatus = context?.pricingStatus === "VERIFIED" &&
      isVerifiedPricingSnapshot(context.pricingSnapshot, collection.amount)
    ? "VERIFIED"
    : "REQUIRES_RECONCILIATION";
  return {
    schemaVersion: 1,
    receiptType: "REFUND",
    payerUid: refund.payerUid,
    jobId: refund.jobId,
    collectionTransactionId: refund.collectionTransactionId,
    refundId: refund.refundRef,
    reference: evidence.operationReference,
    amountUgx: refund.amount,
    providerAmountUgx: evidence.amountUgx,
    currency: "UGX",
    platformFeeUgx: pricingStatus === "VERIFIED" ? context!.pricingSnapshot.platformFeeUgx : null,
    pricingStatus,
    provider: "MTN_MOMO",
    method: "MTN_MOMO",
    status: "PROVIDER_CONFIRMED",
    occurredAtMillis: evidence.verifiedAtMillis,
    historyAtMillis: evidence.verifiedAtMillis,
    parties: { payerUid: refund.payerUid, workerUid: context?.workerUid ?? null },
  };
}

/** Existing deterministic receipt ids must match the complete immutable candidate, not just the amount. */
export function sameCollectionReceiptBinding(
  existing: Record<string, unknown>,
  candidate: CollectionPaymentReceipt,
): boolean {
  return deepEqual(existing, candidate);
}

/**
 * A refund receipt may be replayed only for the same provider operation and money bindings.
 * `occurredAtMillis`/`historyAtMillis` are local verification times (not provider event times), so
 * concurrent status polls can differ there without making the deterministic receipt id collide.
 */
export function sameRefundReceiptBinding(
  existing: Record<string, unknown>,
  candidate: RefundPaymentReceipt,
): boolean {
  if (!safeUgx(existing.occurredAtMillis, false) ||
      existing.occurredAtMillis !== existing.historyAtMillis) return false;
  const withoutVerificationTime = (value: Record<string, unknown>) => {
    const { occurredAtMillis: _occurredAt, historyAtMillis: _historyAt, ...binding } = value;
    return binding;
  };
  return deepEqual(
    withoutVerificationTime(existing),
    withoutVerificationTime(candidate as unknown as Record<string, unknown>),
  );
}

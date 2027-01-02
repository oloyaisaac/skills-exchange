// R08-P2-07: a refund has a status, and a partial refund has an effect.
//
// Two gaps: the refund record was written as PENDING and then never polled, so a refund that the
// provider rejected stayed PENDING for ever; and a partial refund flipped the job to REFUND_PENDING
// without changing anything, so the escrow still looked fully funded while part of it had gone back
// to the resident.
//
// The decision table is pure. `applyRefundToEscrow` computes the escrow that remains after a
// provider-confirmed refund, which is what the release, the advance and the ledger must work from.

import { hasEscrowApplicationTimestamp, hasRecordedEscrowApplication, type CollectionEvidenceView } from "./collectionEvidence";
import { summariseRefundHistory } from "./refund";

export type RefundFundingFailure =
  | "invalid_job_binding"
  | "collection_binding_missing"
  | "collection_missing"
  | "collection_binding_mismatch"
  | "collection_provider_invalid"
  | "collection_job_reference_unverified"
  | "job_escrow_application_missing"
  | "collection_success_unverified"
  | "collection_currency_invalid"
  | "collection_amount_invalid";

export type RefundFundingResolution =
  | { kind: "VERIFIED"; collectionId: string; fundedUgx: number }
  | { kind: "RECONCILIATION_REQUIRED"; reason: RefundFundingFailure };

export interface RefundEffectHistoryRow {
  id: unknown;
  amount?: unknown;
  status?: unknown;
}

export type RefundEffectHistoryResolution =
  | { kind: "VERIFIED"; previouslyRefundedUgx: number }
  | {
      kind: "RECONCILIATION_REQUIRED";
      reason: "invalid_refund_reference" | "invalid_history" | "failed_history_requires_reconciliation";
    };

function isSafeRefundDocumentId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.trim() === value && !value.includes("/");
}

/**
 * Resolve the prior refund amount used by the escrow-effect reader.
 *
 * Every refund state other than FAILED is conservatively counted against the remaining balance,
 * including RESERVED, PENDING, NEEDS_RECONCILIATION, and previously unknown states. FAILED is not
 * proof that no money moved, so any prior positive FAILED row requires reconciliation rather than a
 * guessed payable balance. Malformed rows and unsafe totals also remain review-only. The current
 * provider-confirmed operation is excluded by its immutable document id and is added exactly once by
 * `applyRefundToEscrow`, even when another status writer has left that same row with a conflicting label.
 */
export function resolveRefundEffectHistory(
  rows: unknown,
  currentRefundRef: unknown,
): RefundEffectHistoryResolution {
  if (!isSafeRefundDocumentId(currentRefundRef)) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "invalid_refund_reference" };
  }
  if (!Array.isArray(rows)) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "invalid_history" };
  }

  const seen = new Set<string>();
  const priorRows: Array<{ amount: unknown; status: unknown }> = [];
  for (const row of rows) {
    if (row === null || typeof row !== "object" || Array.isArray(row) ||
        !isSafeRefundDocumentId(row.id) || seen.has(row.id)) {
      return { kind: "RECONCILIATION_REQUIRED", reason: "invalid_history" };
    }
    seen.add(row.id);
    if (row.id !== currentRefundRef) priorRows.push({ amount: row.amount, status: row.status });
  }

  let summary: ReturnType<typeof summariseRefundHistory>;
  try {
    summary = summariseRefundHistory(priorRows);
  } catch {
    return { kind: "RECONCILIATION_REQUIRED", reason: "invalid_history" };
  }
  if (summary.failedUgx > 0) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "failed_history_requires_reconciliation" };
  }
  return { kind: "VERIFIED", previouslyRefundedUgx: summary.settledOrInFlightUgx };
}

/**
 * Reconcile the funded-amount reader used after a provider-confirmed refund.
 *
 * A job price is not evidence of money received, and an unordered `status == SUCCESS` scan can select
 * a different legacy attempt (or miss current `SUCCESSFUL` rows). Refund arithmetic may use only the
 * exact collection document both job markers name, bound to this job and payer, with MTN provider
 * identity, a persisted exact external job id, independent versioned success, job and payment escrow
 * application timestamps, and an exact positive UGX amount. This does not migrate or certify historical
 * collection rows; absent or contradictory evidence requires operator reconciliation.
 */
export function resolveRefundFunding(
  jobId: unknown,
  job: unknown,
  collectionId: unknown,
  payment: unknown,
): RefundFundingResolution {
  const validId = (value: unknown): value is string =>
    typeof value === "string" && value.length > 0 && value.trim() === value && !value.includes("/");
  if (!validId(jobId) || job === null || typeof job !== "object" || Array.isArray(job)) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "invalid_job_binding" };
  }
  const jobData = job as Record<string, unknown>;
  if (!validId(collectionId) || jobData.activeCollectionId !== collectionId ||
      jobData.escrowLockedByTransactionId !== collectionId) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_binding_missing" };
  }
  if (!hasEscrowApplicationTimestamp(jobData.escrowLockedAt)) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "job_escrow_application_missing" };
  }
  if (payment === null || typeof payment !== "object" || Array.isArray(payment)) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_missing" };
  }
  const paymentData = payment as Record<string, unknown>;
  const ownerUid = jobData.postedByUid;
  if (!validId(ownerUid) || paymentData.jobId !== jobId || paymentData.clientUid !== ownerUid ||
      (paymentData.transactionId !== undefined && paymentData.transactionId !== collectionId)) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_binding_mismatch" };
  }
  if (paymentData.provider !== "MTN_MOMO") {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_provider_invalid" };
  }
  if (paymentData.jobReferenceEvidenceVersion !== 1 || paymentData.providerExternalId !== jobId) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_job_reference_unverified" };
  }
  if (!hasRecordedEscrowApplication(paymentData as CollectionEvidenceView)) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_success_unverified" };
  }
  if (paymentData.currency !== "UGX") {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_currency_invalid" };
  }
  if (typeof paymentData.amount !== "number" || !Number.isSafeInteger(paymentData.amount) || paymentData.amount <= 0) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_amount_invalid" };
  }
  return { kind: "VERIFIED", collectionId, fundedUgx: paymentData.amount };
}

export type RefundStatus = "PENDING" | "SUCCESS" | "FAILED";

export interface RefundView {
  refundRef?: string | null;
  jobId?: string | null;
  amount?: number | null;
  currency?: string | null;
  status?: string | null;
  providerReferenceId?: string | null;
}

/**
 * A parsed refund-specific response is distinct from a collection-status response.
 * Internal provenance is NOT trusted from a callback. Tags alone are not provider authentication;
 * only an adapter that verifies its authenticated response and binds it to this exact refund request
 * may construct the `kind: "ok"` variant.
 */
export type ProviderRefundView =
  | {
      kind: "ok";
      operation: "REFUND_STATUS";
      operationReference: string;
      status?: string | null;
      /** Refund-specific adapter output; decimal strings are allowed, booleans and empty strings are not. */
      amount?: number | string | null;
      currency?: string | null;
    }
  | {
      /** A collection query is never refund settlement evidence, even if it reports terminal success. */
      kind: "collection_status";
      operationReference: string;
      status?: string | null;
      amount?: number | string | null;
      currency?: string | null;
    }
  | {
      kind: "provider_error" | "provider_timeout" | "not_found" | "malformed";
      error?: string;
    };

export type RefundAction =
  | { kind: "SETTLE"; status: RefundStatus; note: string }
  | { kind: "FLAG"; status: "NEEDS_RECONCILIATION"; note: string }
  | { kind: "NOOP"; note: string };

const TERMINAL: readonly string[] = ["SUCCESS", "FAILED"];

/**
 * Decide what a pending refund needs given the provider's report.
 *
 * A terminal refund is never re-opened; unavailable or uncertain evidence requires reconciliation;
 * a provider amount that differs from the stored amount is flagged for a human instead of accepted.
 */
export function decideRefundStatus(refund: RefundView, provider: ProviderRefundView): RefundAction {
  const stored = String(refund.status || "").trim().toUpperCase();
  if (TERMINAL.includes(stored)) return { kind: "NOOP", note: "already terminal" };

  const providerStatus = provider.kind === "ok" || provider.kind === "collection_status"
    ? String(provider.status || "").trim().toUpperCase() : "";
  const hasExactRefundEvidence = provider.kind === "ok" &&
    provider.operation === "REFUND_STATUS" &&
    Boolean(refund.refundRef) &&
    provider.operationReference === refund.refundRef;
  if (["SUCCESSFUL", "SUCCESS", "FAILED", "REJECTED"].includes(providerStatus) && !hasExactRefundEvidence) {
    return { kind: "FLAG", status: "NEEDS_RECONCILIATION", note: "refund-specific provider reference evidence is unavailable" };
  }
  if (provider.kind === "collection_status") {
    if (providerStatus === "PENDING") return { kind: "NOOP", note: "collection is pending; it is not refund evidence" };
    return { kind: "FLAG", status: "NEEDS_RECONCILIATION", note: "collection status cannot establish a refund outcome" };
  }
  if (provider.kind !== "ok") {
    return {
      kind: "FLAG",
      status: "NEEDS_RECONCILIATION",
      note: `refund status evidence is unavailable: provider ${provider.kind}`,
    };
  }
  if (providerStatus === "SUCCESSFUL" || providerStatus === "SUCCESS") {
    // A success label without the exact monetary evidence does not prove a refund. In particular
    // Number(null), Number("") and Number(true) must not turn missing evidence into money.
    const providerAmount = typeof provider.amount === "number" ? provider.amount
      : typeof provider.amount === "string" && /^[0-9]+(?:\.0+)?$/.test(provider.amount)
        ? Number(provider.amount) : NaN;
    if (typeof refund.amount !== "number" || !Number.isSafeInteger(refund.amount) || refund.amount <= 0 ||
        !Number.isSafeInteger(providerAmount) || providerAmount <= 0 || providerAmount !== refund.amount) {
      return {
        kind: "FLAG",
        status: "NEEDS_RECONCILIATION",
        note: `refund amount mismatch: provider ${providerAmount}, stored ${refund.amount}`,
      };
    }
    if (refund.currency !== "UGX" || typeof provider.currency !== "string" || provider.currency.trim().toUpperCase() !== "UGX") {
      return { kind: "FLAG", status: "NEEDS_RECONCILIATION", note: "refund currency evidence is missing or mismatched" };
    }
    return { kind: "SETTLE", status: "SUCCESS", note: "provider confirmed the refund" };
  }
  if (providerStatus === "FAILED" || providerStatus === "REJECTED") {
    return { kind: "SETTLE", status: "FAILED", note: "provider rejected the refund" };
  }
  if (providerStatus === "PENDING") return { kind: "NOOP", note: "provider still pending" };
  return { kind: "FLAG", status: "NEEDS_RECONCILIATION", note: `unknown provider status '${providerStatus}'` };
}

export interface EscrowAfterRefund {
  /** Recorded remainder before release, or null when a payout makes the balance unknown. */
  remainingEscrowUgx: number | null;
  /** Total refunded across every successful refund for the job, including this one. */
  refundedTotalUgx: number;
  /** Fully refunded, so the escrow is no longer payable. */
  fullyRefunded: boolean;
  /**
   * A terminal status stays terminal; otherwise a partial refund leaves a funded state whose
   * remaining balance is still subject to payout validation and settlement review.
   */
  escrowStatus: "REFUNDED" | "RELEASED_TO_WORKER" | "FUNDS_LOCKED_IN_ESCROW";
}

/** A release reference is evidence of an initiated payout, not proof of provider settlement. */
export function hasReleaseEvidence(status: unknown, releasePayoutRef: unknown): boolean {
  return status === "RELEASED_TO_WORKER" || (typeof releasePayoutRef === "string" && releasePayoutRef.trim().length > 0);
}

/** Starting a refund must not reopen either terminal escrow state. */
export function refundPendingEscrowStatus(status: unknown, releasePayoutRef: unknown): string {
  if (status === "REFUNDED") return "REFUNDED";
  if (hasReleaseEvidence(status, releasePayoutRef)) return "RELEASED_TO_WORKER";
  return "REFUND_PENDING";
}

/**
 * The escrow left after a refund completes.
 *
 * `fundedUgx` is the amount the resident actually paid into escrow (the stored collection amount, or
 * the job's grand total when the collection record is unavailable). A refund larger than what is
 * funded never drives the escrow below zero: the excess is a discrepancy for reconciliation, not a
 * credit the worker can claim.
 */
export function applyRefundToEscrow(input: {
  fundedUgx: unknown;
  previouslyRefundedUgx?: unknown;
  refundAmountUgx: unknown;
  currentEscrowStatus?: unknown;
  releasePayoutRef?: unknown;
}): EscrowAfterRefund {
  const funded = Math.max(0, Math.round(Number(input.fundedUgx) || 0));
  const previouslyRefunded = Math.max(0, Math.round(Number(input.previouslyRefundedUgx) || 0));
  const amount = Math.max(0, Math.round(Number(input.refundAmountUgx) || 0));
  // Preserve the observed total even when it exceeds funding; clamping would hide an over-refund.
  const refundedTotal = previouslyRefunded + amount;
  const remaining = Math.max(0, funded - refundedTotal);
  const fullyRefunded = remaining === 0;
  const released = hasReleaseEvidence(input.currentEscrowStatus, input.releasePayoutRef);
  const alreadyRefunded = input.currentEscrowStatus === "REFUNDED";
  return {
    // Collection minus refunds does not establish the balance after an initiated payout.
    remainingEscrowUgx: released || (alreadyRefunded && !fullyRefunded) ? null : remaining,
    refundedTotalUgx: refundedTotal,
    fullyRefunded,
    escrowStatus: alreadyRefunded ? "REFUNDED" : released ? "RELEASED_TO_WORKER" : fullyRefunded ? "REFUNDED" : "FUNDS_LOCKED_IN_ESCROW",
  };
}

/**
 * Resolve the committed customer-price field for legacy pricing/display readers.
 *
 * IMPORTANT: this is not payment evidence. A job price, escrow label, or value returned here does not
 * prove provider success or escrow application. Cancellation/refund funding must use an exact applied
 * collection with versioned provider evidence; settlement code must not use this helper as a fallback.
 *
 * WHY THIS EXISTS. Legacy invoice and monitoring readers used different field chains, and some omitted
 * `customerTotalUgx`, which is the committed customer total for jobs priced under D-2026-11-24-48.
 * This helper centralizes that pricing-field precedence for those non-settlement readers. The cancellation
 * and refund funding paths are separately bound to exact collection evidence.
 *
 * ZERO IS AN ANSWER for price resolution: a whole number 0 is returned rather than treated as missing.
 * Only `undefined`, a non-number, a non-integer or a negative is skipped. This distinction must never
 * be used to infer that zero money was collected; callers making settlement decisions need payment proof.
 *
 * The order parameter remains closed and caller-specific to preserve legacy pricing/display semantics.
 */
export type CustomerPaidField = "customerTotalUgx" | "grandTotal" | "escrowAmount" | "budget" | "laborTotal";

export function customerPaidUgx(
  job: {
    customerTotalUgx?: unknown;
    grandTotal?: unknown;
    escrowAmount?: unknown;
    budget?: unknown;
    laborTotal?: unknown;
  },
  /**
   * The legacy pricing-field precedence for this reader, after `customerTotalUgx` which is always first.
   * Defaults to `escrowAmount` before `grandTotal` to preserve historical display behavior.
   */
  legacyOrder: readonly CustomerPaidField[] = ["escrowAmount", "grandTotal", "budget", "laborTotal"],
): number | undefined {
  for (const field of ["customerTotalUgx", ...legacyOrder] as readonly CustomerPaidField[]) {
    const candidate = job[field];
    if (typeof candidate === "number" && Number.isSafeInteger(candidate) && candidate >= 0) {
      return candidate;
    }
  }
  return undefined;
}

/** Whether a material advance may still be paid out of a partially refunded escrow. */
export function advanceStillFunded(remainingEscrowUgx: unknown, advanceRequestedUgx: unknown): boolean {
  const remaining = Math.max(0, Math.round(Number(remainingEscrowUgx) || 0));
  const requested = Math.round(Number(advanceRequestedUgx) || 0);
  return requested > 0 && requested <= remaining;
}

/**
 * Cancellation needs collection evidence, not just an agreed price. A quoted amount does not mean
 * money moved. `undefined` means an in-flight or inconsistent collection needs operator review.
 */
export function cancellationCollectedUgx(
  job: {
    escrowStatus?: unknown; activeCollectionId?: unknown; escrowLockedByTransactionId?: unknown;
    escrowLockedAt?: unknown; releasePayoutRef?: unknown; releaseProviderReferenceId?: unknown;
    releasedAt?: unknown; releasedBy?: unknown;
    materialAdvanceStatus?: unknown; materialAdvanceAmount?: unknown;
    refundedUgx?: unknown; remainingEscrowUgx?: unknown; lastRefundRef?: unknown;
    refundEscrowReconciliationRequired?: unknown;
    refundOwedUgx?: unknown; providerOwedUgx?: unknown; splitSettlementRequired?: unknown;
    cancellationCase?: unknown; cancellationPolicyVersion?: unknown; cancelledAt?: unknown;
    cancelledByUid?: unknown; cancelledByRole?: unknown;
  },
  verifiedCollectionAmountUgx?: unknown,
): number | undefined {
  const present = (value: unknown): boolean => value !== undefined && value !== null;
  // A gross collection is not the refundable balance after a prior refund. Until cancellation
  // settlement is integrated with the refund ledger, route any financial or cancellation history to review.
  if ((job.refundedUgx !== undefined && job.refundedUgx !== 0) ||
      job.remainingEscrowUgx !== undefined || present(job.lastRefundRef) ||
      present(job.refundEscrowReconciliationRequired) || present(job.refundOwedUgx) ||
      present(job.providerOwedUgx) || present(job.splitSettlementRequired) ||
      present(job.cancellationCase) || present(job.cancellationPolicyVersion) || present(job.cancelledAt) ||
      present(job.cancelledByUid) || present(job.cancelledByRole) || present(job.releasePayoutRef) ||
      present(job.releaseProviderReferenceId) || present(job.releasedAt) || present(job.releasedBy) ||
      (job.materialAdvanceStatus !== undefined && job.materialAdvanceStatus !== "NONE") ||
      (job.materialAdvanceAmount !== undefined && job.materialAdvanceAmount !== 0)) {
    return undefined;
  }
  const state = String(job.escrowStatus ?? "").trim().toUpperCase();
  if (state === "QUOTE_PENDING") {
    if (job.activeCollectionId != null || job.escrowLockedByTransactionId != null || job.escrowLockedAt != null) return undefined;
    return 0;
  }
  if (state !== "FUNDS_LOCKED_IN_ESCROW" && state !== "WORK_IN_PROGRESS") return undefined;
  if (!hasEscrowApplicationTimestamp(job.escrowLockedAt)) return undefined;

  // The job price/escrow labels describe an agreement, not collected money. Cancellation may report
  // an amount only from the exact applied collection validated by resolveRefundFunding; requiring the
  // two job pointers here keeps this pure helper fail-closed if a caller bypasses that resolver.
  const activeCollectionId = job.activeCollectionId;
  const appliedCollectionId = job.escrowLockedByTransactionId;
  if (typeof activeCollectionId !== "string" || !activeCollectionId || activeCollectionId.trim() !== activeCollectionId ||
      typeof appliedCollectionId !== "string" || appliedCollectionId !== activeCollectionId ||
      activeCollectionId.includes("/")) return undefined;
  if (typeof verifiedCollectionAmountUgx !== "number" ||
      !Number.isSafeInteger(verifiedCollectionAmountUgx) || verifiedCollectionAmountUgx <= 0) return undefined;
  return verifiedCollectionAmountUgx;
}

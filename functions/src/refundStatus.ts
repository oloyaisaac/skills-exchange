// R08-P2-07: a refund has a status, and a partial refund has an effect.
//
// Two gaps: the refund record was written as PENDING and then never polled, so a refund that the
// provider rejected stayed PENDING for ever; and a partial refund flipped the job to REFUND_PENDING
// without changing anything, so the escrow still looked fully funded while part of it had gone back
// to the resident.
//
// The decision table is pure. `applyRefundToEscrow` computes the escrow that remains after a
// provider-confirmed refund, which is what the release, the advance and the ledger must work from.

import { hasRecordedEscrowApplication, type CollectionEvidenceView } from "./collectionEvidence";

export type RefundFundingFailure =
  | "invalid_job_binding"
  | "collection_binding_missing"
  | "collection_missing"
  | "collection_binding_mismatch"
  | "collection_success_unverified"
  | "collection_currency_invalid"
  | "collection_amount_invalid";

export type RefundFundingResolution =
  | { kind: "VERIFIED"; collectionId: string; fundedUgx: number }
  | { kind: "RECONCILIATION_REQUIRED"; reason: RefundFundingFailure };

/**
 * Reconcile the funded-amount reader used after a provider-confirmed refund.
 *
 * A job price is not evidence of money received, and an unordered `status == SUCCESS` scan can select
 * a different legacy attempt (or miss current `SUCCESSFUL` rows). Refund arithmetic may use only the
 * exact collection document both job markers name, bound to this job and payer, with versioned provider
 * success, a recorded escrow application, and an exact positive UGX amount. This does not migrate or
 * certify historical collection rows; absent or contradictory evidence requires operator reconciliation.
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
  if (payment === null || typeof payment !== "object" || Array.isArray(payment)) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_missing" };
  }
  const paymentData = payment as Record<string, unknown>;
  const ownerUid = jobData.postedByUid;
  if (!validId(ownerUid) || paymentData.jobId !== jobId || paymentData.clientUid !== ownerUid ||
      (paymentData.transactionId !== undefined && paymentData.transactionId !== collectionId)) {
    return { kind: "RECONCILIATION_REQUIRED", reason: "collection_binding_mismatch" };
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
 * What the CUSTOMER paid into escrow for this job, from whichever field priced it.
 *
 * WHY THIS EXISTS. Four readers each wrote their own chain, and each omitted `customerTotalUgx` --
 * the ONLY field a job priced under D-2026-11-24-48 carries. Measured before this function existed:
 *
 *   `cancelJob`      read `escrowAmount ?? grandTotal`              -> 0, so `refundOwedUgx` was 0
 *                    for a resident who had paid 150,000.
 *   the refund path  read `grandTotal ?? laborTotal ?? budget`     -> 100,000 on a 150,000 job, so a
 *                    100,000 partial refund recorded `fullyRefunded: true` with 50,000 still owed.
 *   `escrowAlerting` read `grandTotal ?? escrowAmount`              -> undefined, so a funded job graded
 *                    UNREADABLE and the sweep reported `atRiskUgx: 0`.
 *   the two invoice readers read `grandTotal` alone                 -> an invoice of 0.
 *
 * One function, so the next reader does not write a fifth chain -- the rule `D-2026-11-24-50` set for
 * mappings from a stored row to a money figure.
 *
 * ORDER, AND WHY IT IS NOT ONE FIXED ORDER. The legacy chains disagreed with each other, and each
 * was written for a reason: `cancelJob` reads `escrowAmount` FIRST because that is the field that
 * says how much is actually held, and a legacy never-funded row carries `escrowAmount: 0` next to a
 * quoted `grandTotal`. Flattening the three chains into one order silently made such a row refund
 * its full quote -- which is how this function's first version broke the cancellation handler test.
 * So each caller keeps its OWN legacy order; this function only puts `customerTotalUgx` in front of
 * it, because a job priced under the policy has that field and no other.
 *
 * ZERO IS AN ANSWER. A whole number of 0 means "nothing was collected" and is returned as 0, not
 * treated as missing. Only `undefined`, a non-number, a non-integer or a negative is skipped.
 *
 * `undefined` is returned only when no candidate is readable at all -- never 0, because 0 reads as
 * "nothing owed", which is the fail-open direction this whole area exists to avoid.
 *
 * The order parameter is a closed list of the chains that actually exist in the codebase, spelled
 * out at each call site so a reader can see its precedence without opening this file.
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
   * The legacy precedence for this caller, after `customerTotalUgx` which is always first.
   * Defaults to the `cancelJob` order -- `escrowAmount` before `grandTotal` -- because that is the
   * one that understands a legacy `escrowAmount: 0` as "never funded".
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
export function cancellationCollectedUgx(job: {
  escrowStatus?: unknown; activeCollectionId?: unknown; escrowLockedByTransactionId?: unknown;
  escrowLockedAt?: unknown; releasePayoutRef?: unknown; customerTotalUgx?: unknown;
  grandTotal?: unknown; escrowAmount?: unknown; budget?: unknown; laborTotal?: unknown;
  refundedUgx?: unknown; remainingEscrowUgx?: unknown; lastRefundRef?: unknown;
  refundEscrowReconciliationRequired?: unknown;
}): number | undefined {
  // A gross collection is not the refundable balance after a prior refund. Until cancellation
  // settlement is integrated with the refund ledger, route such records to review.
  if ((job.refundedUgx !== undefined && job.refundedUgx !== 0) ||
      job.remainingEscrowUgx !== undefined || job.lastRefundRef || job.refundEscrowReconciliationRequired) {
    return undefined;
  }
  const state = String(job.escrowStatus ?? "").trim().toUpperCase();
  if (state === "QUOTE_PENDING") {
    if (job.activeCollectionId || job.escrowLockedByTransactionId || job.escrowLockedAt || job.releasePayoutRef) return undefined;
    return 0;
  }
  if (state !== "FUNDS_LOCKED_IN_ESCROW" && state !== "WORK_IN_PROGRESS") return undefined;
  if (job.releasePayoutRef) return undefined;
  return customerPaidUgx(job);
}

import { hasVerifiedCollectionSuccess, hasRecordedEscrowApplication, type CollectionEvidenceView } from "./collectionEvidence";

// REM-027: refund policy. Pure functions only; the provider call lives in index.ts.
//
// The server reservation binds the request to the exact settled collection and job. This policy then
// requires exact whole-UGX amounts, caps every request at the verified remaining balance, and refuses
// malformed, failed, or otherwise unresolved history until an operator reconciles it.

export interface SettledTransactionView extends CollectionEvidenceView {
  jobId?: unknown;
  amount?: unknown;
  currency?: unknown;
  status?: unknown;
  providerReferenceId?: unknown;
}

export type RefundDecision =
  | { kind: "REJECT"; message: string }
  | { kind: "REFUND"; amount: number; providerReferenceId: string; currency: string };

/** What has already been committed against one settled collection. */
export interface RefundHistory {
  /** Conservatively committed amount; RESERVED, PENDING and unknown states count against the balance. */
  settledOrInFlightUgx?: unknown;
  /**
   * Amounts labelled FAILED. A status alone is not independent proof that the provider moved no money,
   * so any positive failed total requires reconciliation before another refund is permitted.
   */
  failedUgx?: unknown;
}

function isNonNegativeSafeUgx(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function decideRefund(
  transaction: SettledTransactionView | undefined,
  requestedAmount: unknown,
  alreadyRefunded = false,
  history: RefundHistory = {}
): RefundDecision {
  // NOTE (AUDIT-R39c): this flag is kept even though `performEscrowRefund` no longer passes it. The
  // duplicate defence moved to a `create()` claim on `refunds`, which is stronger -- it is atomic,
  // where this read was not -- but this predicate is still the right answer for any caller that can
  // cheaply tell whether a refund already exists, and deleting it would make the pure function
  // quietly more permissive. `refund.test.mjs` still exercises it.
  if (!transaction) {
    return { kind: "REJECT", message: "No settled payment exists for this job." };
  }
  if (alreadyRefunded) {
    return { kind: "REJECT", message: "This payment was already refunded." };
  }
  if (!hasVerifiedCollectionSuccess(transaction) || !hasRecordedEscrowApplication(transaction)) {
    return { kind: "REJECT", message: "Collection success or escrow application is unverified; reconcile before refunding." };
  }
  if (typeof transaction.jobId !== "string" || !transaction.jobId || transaction.jobId.trim() !== transaction.jobId ||
      transaction.jobId.includes("/") || transaction.providerExternalId !== transaction.jobId) {
    return { kind: "REJECT", message: "Collection provider job reference does not match the stored job; reconcile before refunding." };
  }
  if (transaction.currency !== "UGX") {
    return { kind: "REJECT", message: "Collection currency requires reconciliation." };
  }
  const settled = transaction.amount as number;
  const requested = requestedAmount as number;
  if (!Number.isSafeInteger(settled) || settled <= 0) {
    return { kind: "REJECT", message: "Settled amount is invalid." };
  }
  if (!Number.isSafeInteger(requested) || requested <= 0) {
    return { kind: "REJECT", message: "Refund amount must be a positive whole number of shillings." };
  }
  // A caller-supplied history is financial evidence, not an optional hint. Do not coerce malformed
  // values to zero: doing so can turn an unreadable prior refund into permission to return the full
  // collection again. `undefined` means no history was supplied; every explicit value must be exact.
  if (history === null || typeof history !== "object" || Array.isArray(history)) {
    return { kind: "REJECT", message: "Refund history is invalid; reconcile before refunding." };
  }
  const committedValue = history.settledOrInFlightUgx === undefined ? 0 : history.settledOrInFlightUgx;
  const failedValue = history.failedUgx === undefined ? 0 : history.failedUgx;
  if (!isNonNegativeSafeUgx(committedValue) || !isNonNegativeSafeUgx(failedValue)) {
    return { kind: "REJECT", message: "Refund history contains an invalid amount; reconcile before refunding." };
  }
  if (failedValue > 0) {
    return { kind: "REJECT", message: "A failed refund record needs reconciliation before another refund." };
  }

  // REM-027: the cap is the MONEY LEFT, not the settled amount. `requested <= settled` alone let a
  // 20,000 refund be followed by a 50,000 refund on the same 50,000 collection -- 70,000 returned for
  // 50,000 collected. The per-job claim in `refundReservation` serializes concurrent requests; this
  // cumulative amount check prevents later requests from exceeding the settled collection.
  const alreadyCommitted = committedValue;
  const remaining = settled - alreadyCommitted;
  if (remaining <= 0) {
    return { kind: "REJECT", message: "Nothing left to refund: the settled amount has been fully refunded." };
  }
  if (requested > remaining) {
    return {
      kind: "REJECT",
      message: `Refund amount exceeds what is left to refund (UGX ${remaining} of UGX ${settled} remains).`,
    };
  }
  const providerReferenceId = String(transaction.providerReferenceId || "").trim();
  if (!providerReferenceId) {
    return { kind: "REJECT", message: "Settled payment has no provider reference." };
  }
  return {
    kind: "REFUND",
    amount: requested,
    providerReferenceId,
    currency: String(transaction.currency || "UGX"),
  };
}

/** Refund states; none alone establishes a verified provider outcome. */
export type RefundStateKind =
  | "RESERVED"
  | "PENDING"
  | "SUCCESS"
  | "FAILED"
  | "NEEDS_RECONCILIATION"
  | "UNKNOWN";

export interface RefundRecordView {
  amount?: unknown;
  status?: unknown;
}

/**
 * Summarise exact whole-shilling refund records without coercion or truncation.
 *
 * RESERVED, PENDING, SUCCESS, NEEDS_RECONCILIATION and unknown states count against the balance:
 * they are not evidence that no money moved. FAILED rows are tallied separately for diagnostics,
 * but `decideRefund` refuses a positive failed total because that status alone is not independent
 * proof of non-payment. Malformed amounts and unsafe totals throw so callers must reconcile rather
 * than treating unreadable history as zero.
 */
export function summariseRefundHistory(rows: readonly RefundRecordView[]): {
  settledOrInFlightUgx: number;
  failedUgx: number;
} {
  if (!Array.isArray(rows)) throw new TypeError("Refund history rows are invalid; reconcile manually.");
  let settledOrInFlightUgx = 0;
  let failedUgx = 0;
  for (const row of rows) {
    const amount = row?.amount;
    if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0) {
      throw new RangeError("Refund history contains an invalid amount; reconcile manually.");
    }
    const status = String(row?.status || "").trim().toUpperCase();
    if (status === "FAILED") {
      failedUgx += amount;
      if (!Number.isSafeInteger(failedUgx)) {
        throw new RangeError("Refund history failed total exceeds the safe integer range; reconcile manually.");
      }
    } else {
      settledOrInFlightUgx += amount;
      if (!Number.isSafeInteger(settledOrInFlightUgx)) {
        throw new RangeError("Refund history committed total exceeds the safe integer range; reconcile manually.");
      }
    }
  }
  return { settledOrInFlightUgx, failedUgx };
}

export interface RefundPayload {
  amount: string;
  currency: string;
  externalId: string;
  payerMessage: string;
  payeeNote: string;
}

export function buildRefundPayload(
  amount: number,
  currency: string,
  jobId: string
): RefundPayload {
  return {
    amount: String(amount),
    currency,
    externalId: jobId,
    payerMessage: "Skills Exchange escrow refund",
    payeeNote: "Refund for a cancelled or disputed job",
  };
}

/** Non-acceptance is not evidence of non-payment; only verified provider outcomes can release risk. */
export function refundRequestDisposition(status: number): "ACCEPTED" | "RECONCILE" {
  return [200, 201, 202].includes(status) ? "ACCEPTED" : "RECONCILE";
}

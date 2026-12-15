import { hasVerifiedCollectionSuccess, hasRecordedEscrowApplication, type CollectionEvidenceView } from "./collectionEvidence";

// REM-027: refund policy. Pure functions only; the provider call lives in index.ts.
//
// A refund is allowed only against a settled, successful collection for the same job, for an amount
// no larger than the settled amount, and never twice for the same transaction.

export interface SettledTransactionView extends CollectionEvidenceView {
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
  /** Conservatively committed amount; RESERVED and PENDING do not prove money moved. */
  settledOrInFlightUgx?: unknown;
  /**
   * Amounts independently established as not paid. Historical FAILED alone is not evidence;
   * the production reservation blocks such rows before using this helper.
   */
  failedUgx?: unknown;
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
  // REM-027: the cap is the MONEY LEFT, not the settled amount. `requested <= settled` alone let a
  // 20,000 refund be followed by a 50,000 refund on the same 50,000 collection -- 70,000 returned for
  // 50,000 collected. The per-job claim in `refundReservation` does not catch this: it refuses the
  // second refund outright (so the resident's remaining 30,000 was stranded), and it is released when
  // the provider FAILS a refund, which re-opens the job with no cumulative record at all.
  const alreadyCommitted = Math.max(0, Math.round(Number(history.settledOrInFlightUgx) || 0));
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
 * Split a job's refund rows into money that is committed and money that is still available.
 *
 * Two states are deliberately treated as committed, and both are a judgement call:
 *
 *  * `RESERVED` -- a claim exists but the provider was never asked. This function is called BEFORE a
 *    new claim is taken, so a row it can see belongs to a DIFFERENT, concurrent attempt that has not
 *    decided yet. Counting it refuses the second attempt, which is what the per-job claim does today
 *    and is the safe answer.
 *  * `NEEDS_RECONCILIATION` -- the provider's answer could not be verified, so money may or may not
 *    have moved. Refusing is the safe answer; refunding on top of it risks paying twice.
 *
 * `FAILED` is excluded by this arithmetic helper only if its caller has established non-payment.
 * A historical FAILED status alone is not that evidence: the production reservation refuses it
 * for reconciliation before calling this helper.
 *
 * An unrecognised status counts as committed for the same reason -- an unknown row is not evidence
 * that money did not move.
 */
export function summariseRefundHistory(rows: readonly RefundRecordView[]): {
  settledOrInFlightUgx: number;
  failedUgx: number;
} {
  let settledOrInFlightUgx = 0;
  let failedUgx = 0;
  for (const row of rows) {
    const amount = Math.max(0, Math.round(Number(row?.amount) || 0));
    const status = String(row?.status || "").trim().toUpperCase();
    if (status === "FAILED") failedUgx += amount;
    else settledOrInFlightUgx += amount;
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

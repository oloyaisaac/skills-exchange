// R08-P2-07: a refund has a status, and a partial refund has an effect.
//
// Two gaps: the refund record was written as PENDING and then never polled, so a refund that the
// provider rejected stayed PENDING for ever; and a partial refund flipped the job to REFUND_PENDING
// without changing anything, so the escrow still looked fully funded while part of it had gone back
// to the resident.
//
// The decision table is pure. `applyRefundToEscrow` computes the escrow that remains after a
// provider-confirmed refund, which is what the release, the advance and the ledger must work from.

export type RefundStatus = "PENDING" | "SUCCESS" | "FAILED";

export interface RefundView {
  refundRef?: string | null;
  jobId?: string | null;
  amount?: number | null;
  currency?: string | null;
  status?: string | null;
  providerReferenceId?: string | null;
}

export interface ProviderRefundView {
  /** Only `"ok"` means the provider answered; every other kind is an unreachable or failed query. */
  kind: string;
  status?: string | null;
  /** The provider may report the amount as a string, so it is coerced before comparison. */
  amount?: number | string | null;
  currency?: string | null;
}

export type RefundAction =
  | { kind: "SETTLE"; status: RefundStatus; note: string }
  | { kind: "FLAG"; status: "NEEDS_RECONCILIATION"; note: string }
  | { kind: "NOOP"; note: string };

const TERMINAL: readonly string[] = ["SUCCESS", "FAILED"];

/**
 * Decide what a pending refund needs given the provider's report.
 *
 * A terminal refund is never re-opened; an unreachable provider settles nothing; a provider amount
 * that differs from the stored amount is flagged for a human instead of being accepted.
 */
export function decideRefundStatus(refund: RefundView, provider: ProviderRefundView): RefundAction {
  const stored = String(refund.status || "").trim().toUpperCase();
  if (TERMINAL.includes(stored)) return { kind: "NOOP", note: "already terminal" };
  if (provider.kind !== "ok") return { kind: "NOOP", note: `provider ${provider.kind}` };

  const providerStatus = String(provider.status || "").trim().toUpperCase();
  if (providerStatus === "SUCCESSFUL" || providerStatus === "SUCCESS") {
    const providerAmount = provider.amount === undefined || provider.amount === null
      ? null
      : Number(provider.amount);
    if (providerAmount !== null && Number.isFinite(providerAmount) && providerAmount !== Number(refund.amount ?? 0)) {
      return {
        kind: "FLAG",
        status: "NEEDS_RECONCILIATION",
        note: `refund amount mismatch: provider ${providerAmount}, stored ${refund.amount}`,
      };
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
  /** Escrow that remains locked for the worker after this refund. */
  remainingEscrowUgx: number;
  /** Total refunded across every successful refund for the job, including this one. */
  refundedTotalUgx: number;
  /** Fully refunded, so the escrow is no longer payable. */
  fullyRefunded: boolean;
  /**
   * The escrow status the job document should carry. A partial refund leaves the *remaining* money
   * locked and still payable (`FUNDS_LOCKED_IN_ESCROW`); it must not invent a status the payout path
   * does not recognise, or the worker could never be paid what is still owed.
   */
  escrowStatus: "REFUNDED" | "FUNDS_LOCKED_IN_ESCROW";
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
}): EscrowAfterRefund {
  const funded = Math.max(0, Math.round(Number(input.fundedUgx) || 0));
  const previouslyRefunded = Math.max(0, Math.round(Number(input.previouslyRefundedUgx) || 0));
  const amount = Math.max(0, Math.round(Number(input.refundAmountUgx) || 0));
  const refundedTotal = Math.min(funded, previouslyRefunded + amount);
  const remaining = Math.max(0, funded - refundedTotal);
  const fullyRefunded = remaining === 0;
  return {
    remainingEscrowUgx: remaining,
    refundedTotalUgx: refundedTotal,
    fullyRefunded,
    escrowStatus: fullyRefunded ? "REFUNDED" : "FUNDS_LOCKED_IN_ESCROW",
  };
}

/**
 * What the CUSTOMER paid into escrow for this job, from whichever field priced it.
 *
 * WHY THIS EXISTS. Three readers each wrote their own chain, and all three omitted
 * `customerTotalUgx` -- the ONLY field a job priced under D-2026-11-24-48 carries. Measured before
 * this function existed:
 *
 *   `cancelJob`      read `escrowAmount ?? grandTotal`              -> 0, so `refundOwedUgx` was 0
 *                    for a resident who had paid 150,000.
 *   the refund path  read `grandTotal ?? laborTotal ?? budget`     -> 100,000 on a 150,000 job, so a
 *                    100,000 partial refund recorded `fullyRefunded: true` with 50,000 still owed.
 *   `escrowAlerting` read `grandTotal ?? escrowAmount`              -> undefined, so a funded job graded
 *                    UNREADABLE and the sweep reported `atRiskUgx: 0`.
 *
 * One function, one order, so the next reader does not write a fourth chain -- the rule
 * `D-2026-11-24-50` set for mappings from a stored row to a money figure.
 *
 * ORDER. `customerTotalUgx` (the committed price under the current policy), then `grandTotal` (the
 * retired surcharge model's customer total), then `escrowAmount` (the reserved amount), then
 * `budget` (the earliest field) and last `laborTotal`. Each is the same thing -- what the customer
 * paid -- under a different field name, so this picks between names, not between meanings.
 *
 * A value that is not a whole non-negative UGX number is SKIPPED rather than coerced, and a job
 * with none of the fields returns `undefined` rather than 0: a 0 would read as "nothing at risk",
 * which is the fail-open direction this whole area exists to avoid.
 */
export function customerPaidUgx(job: {
  customerTotalUgx?: unknown;
  grandTotal?: unknown;
  escrowAmount?: unknown;
  budget?: unknown;
  laborTotal?: unknown;
}): number | undefined {
  for (const candidate of [
    job.customerTotalUgx,
    job.grandTotal,
    job.escrowAmount,
    job.budget,
    job.laborTotal,
  ]) {
    if (typeof candidate === "number" && Number.isSafeInteger(candidate) && candidate > 0) {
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

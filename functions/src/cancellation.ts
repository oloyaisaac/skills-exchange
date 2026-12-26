// PHASE 6 / brief §12: cancellation policy, cases A-G.
//
// The repository had no cancellation policy at all. A job could reach a terminal state only through the
// status machine; nothing computed what a cancellation costs, and nothing distinguished "client
// withdrew before anyone was hired" (free) from "provider did not turn up" (the client should not pay).
//
// Pure core. The brief is emphatic about one thing and this module obeys it literally:
//
//   "Do not invent cancellation penalties or automatic forfeiture percentages. Create configurable
//    business policies for values that require company decisions and legal approval."
//
// So there is no percentage anywhere in this file. A `CancellationPolicy` supplies the numbers, the
// policy is refused if it is internally incoherent, and the engine only applies an approved policy.
// An operator who wants a 15% late-cancellation fee configures 1500 basis points after a business
// decision; the code does not contain the number 15.
//
// The seven cases map to `cancelScene()`; each returns the same shape so a UI and an audit log can
// render any of them without a special case.

import { platformFeeFromBps } from "./platformFee";

export const CANCELLATION_CASES = ["A", "B", "C", "D", "E", "F", "G"] as const;
export type CancellationCase = (typeof CANCELLATION_CASES)[number];

/**
 * The configurable policy. Every money value is whole UGX and every rate is basis points, so nothing
 * here is a float and nothing here is a decision this code made on the company's behalf.
 */
export interface CancellationPolicy {
  policyVersion: string;
  /** False until a business decision and legal review recorded it. */
  approvedForProduction: boolean;
  /**
   * Retained from the client when they cancel after acceptance but before work starts. Basis points
   * of the labour total. 0 means "no fee", which is a valid approved policy.
   */
  clientLateCancellationBps: number;
  /**
   * Paid to the client - not retained by the platform - as a good-faith contribution when a provider
   * cancels or fails to attend, if the business offers one. Basis points of the labour total.
   */
  providerNoShowCompensationBps: number;
  /** Whether the platform may keep any part of a late cancellation. */
  platformMayRetainCancellationFee: boolean;
}

export const MAX_BPS = 10_000;

export function validatePolicy(policy: CancellationPolicy): CancellationPolicy {
  if (typeof policy.policyVersion !== "string" || policy.policyVersion.trim() === "") {
    throw new Error("policyVersion is required");
  }
  for (const field of ["clientLateCancellationBps", "providerNoShowCompensationBps"] as const) {
    const v = policy[field];
    if (!Number.isInteger(v) || v < 0 || v > MAX_BPS) {
      throw new Error(`${field} must be an integer number of basis points in 0..${MAX_BPS}`);
    }
  }
  if (policy.clientLateCancellationBps > 0 && !policy.platformMayRetainCancellationFee) {
    throw new Error(
      "clientLateCancellationBps is set but platformMayRetainCancellationFee is false; one of the " +
        "two is wrong, and guessing would either overcharge a client or silently waive a fee",
    );
  }
  return policy;
}

/** The facts a cancellation decision needs. Unknowns are explicit rather than defaulted. */
export interface CancellationFacts {
  cancelledBy: "client" | "provider" | "system";
  /** Which of the brief's seven cases applies. */
  scenario: CancellationCase;
  /** Whole UGX already collected from the client for this job. */
  collectedUgx: number;
  /** Whole UGX of the labour component, the base all rates apply to. */
  laborTotalUgx: number;
  /** Non-refundable costs the provider already incurred and the client agreed to. */
  agreedNonRefundableCostsUgx: number;
  /** Whether work had physically started. */
  workStarted: boolean;
  /** Fraction of the work the client confirms as completed, basis points. */
  completedBps: number;
  /** For case G: the duplicate transaction references detected by the provider. */
  duplicateTransactionRefs?: readonly string[];
  /** For case D: whether the client reported non-attendance with evidence attached. */
  nonAttendanceEvidenceRef?: string;
}

export interface CancellationOutcome {
  case: CancellationCase;
  policyVersion: string;
  /** Money returned to the client. */
  refundUgx: number;
  /** Money retained by the provider for work done or costs incurred. */
  providerReceivesUgx: number;
  /** Money retained by the platform under an approved policy. */
  platformRetainsUgx: number;
  /** Compensation the platform pays the client out of its own funds, if the policy offers it. */
  compensationUgx: number;
  /** Whether a human must look at this before money moves. */
  requiresReview: boolean;
  /** A sentence the client can read. Never a percentage that was not configured. */
  explanation: string;
  /** What must happen next, operationally. */
  nextAction: string;
}

function requireWholeUgx(value: number, field: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${field} must be a whole number of UGX >= 0`);
  return value;
}

/**
 * A rate of an amount, rounded half-up to a whole shilling.
 *
 * Delegates to the shared calculator: this was a SEVENTH copy of the same rounding rule, and it was
 * missed by `check_platform_fee_single_source.mjs` because it divides by the named constant `MAX_BPS`
 * rather than a literal. The platform fee and a cancellation rate are different money decisions, but
 * the rounding is not a decision -- two roundings that disagree by a shilling produce two totals that
 * do not reconcile, and the ledger check downstream cannot tell which one lied.
 */
function bps(amount: number, rateBps: number): number {
  return platformFeeFromBps(amount, rateBps);
}

/**
 * Decide a cancellation.
 *
 * Every branch balances: `refund + providerReceives + platformRetains === collected` for cases where
 * money was already collected, and the tests assert that identity for every case. A branch that does
 * not balance is how money vanishes from a ledger.
 */
export function cancelJob(
  facts: CancellationFacts,
  policy: CancellationPolicy,
): CancellationOutcome {
  validatePolicy(policy);
  const collected = requireWholeUgx(facts.collectedUgx, "collectedUgx");
  const labor = requireWholeUgx(facts.laborTotalUgx, "laborTotalUgx");
  const costs = requireWholeUgx(facts.agreedNonRefundableCostsUgx, "agreedNonRefundableCostsUgx");
  const completed = requireWholeUgx(facts.completedBps, "completedBps");
  if (completed > MAX_BPS) throw new Error("completedBps must be <= 10000");
  if (costs > collected) {
    throw new Error("agreed non-refundable costs exceed what was collected; a review is required");
  }

  const header = { case: facts.scenario, policyVersion: policy.policyVersion };

  // Case A / F / G are structural rather than proportional.
  if (facts.scenario === "A") {
    if (facts.cancelledBy !== "client") {
      throw new Error("case A is a client cancellation before provider acceptance");
    }
    return {
      ...header,
      refundUgx: collected,
      providerReceivesUgx: 0,
      platformRetainsUgx: 0,
      compensationUgx: 0,
      requiresReview: false,
      explanation: "Cancelled before any provider accepted. You are refunded in full.",
      nextAction: "Release the payment authorisation and notify the client.",
    };
  }

  if (facts.scenario === "F") {
    return {
      ...header,
      refundUgx: 0,
      providerReceivesUgx: 0,
      platformRetainsUgx: 0,
      compensationUgx: 0,
      requiresReview: false,
      explanation: "The payment did not complete, so the job is not marked paid.",
      nextAction:
        "Do not record a payment. Allow a safe retry with the same idempotency key; never retry blindly.",
    };
  }

  if (facts.scenario === "G") {
    const dupes = facts.duplicateTransactionRefs ?? [];
    const duplicateAmount = collected > labor ? collected - labor : 0;
    return {
      ...header,
      refundUgx: duplicateAmount,
      providerReceivesUgx: labor,
      platformRetainsUgx: 0,
      compensationUgx: 0,
      // A duplicate payment is always reviewed: the ledger tells us what *should* be there, and only
      // a human can confirm the provider actually received the second credit.
      requiresReview: true,
      explanation:
        dupes.length > 0
          ? `A duplicate payment was detected (${dupes.length} matching transaction reference(s)) and the extra amount will be refunded.`
          : "A possible duplicate payment was detected and will be refunded once confirmed.",
      nextAction:
        "Create a refund for the duplicate amount and an investigation record. Never credit or settle twice.",
    };
  }

  if (facts.scenario === "D") {
    if (facts.cancelledBy === "client" && !facts.nonAttendanceEvidenceRef) {
      throw new Error("a non-attendance claim requires an evidence reference before money moves");
    }
    const compensation = bps(labor, policy.providerNoShowCompensationBps);
    return {
      ...header,
      refundUgx: collected,
      providerReceivesUgx: 0,
      platformRetainsUgx: 0,
      compensationUgx: compensation,
      requiresReview: true,
      explanation:
        compensation > 0
          ? "The provider did not attend. You are refunded in full and the platform adds a goodwill credit."
          : "The provider did not attend. You are refunded in full.",
      nextAction:
        "Refund in full, record the non-attendance against the provider, and review repeat occurrences.",
    };
  }

  if (facts.scenario === "E") {
    // Work started but not finished: pay for what was done and the agreed costs, refund the rest.
    const earnedByWork = bps(labor, completed);
    const providerReceives = Math.min(collected, earnedByWork + costs);
    const refund = collected - providerReceives;
    return {
      ...header,
      refundUgx: refund,
      providerReceivesUgx: providerReceives,
      platformRetainsUgx: 0,
      compensationUgx: 0,
      requiresReview: true,
      explanation:
        "Work was partly completed. The completed portion and any agreed costs are paid to the provider; the remainder is refunded to you.",
      nextAction:
        "Review the completion evidence, then release the partial amount and refund the remainder. Open a dispute if the parties disagree.",
    };
  }

  // Case B: client cancels after acceptance, before work starts.
  if (facts.scenario === "B") {
    if (facts.cancelledBy !== "client") {
      throw new Error("case B is a client cancellation after acceptance");
    }
    if (facts.workStarted) {
      throw new Error("case B applies only before work starts; use case E once work has begun");
    }
    const lateFee = bps(labor, policy.clientLateCancellationBps);
    const platformRetains = policy.platformMayRetainCancellationFee ? Math.min(lateFee, collected) : 0;
    const providerReceives = Math.min(collected - platformRetains, costs);
    const refund = collected - platformRetains - providerReceives;
    return {
      ...header,
      refundUgx: refund,
      providerReceivesUgx: providerReceives,
      platformRetainsUgx: platformRetains,
      compensationUgx: 0,
      requiresReview: false,
      explanation:
        lateFee > 0
          ? "Cancelled after a provider accepted. The agreed late-cancellation terms apply and the balance is refunded."
          : "Cancelled after a provider accepted. No cancellation fee applies and you are refunded in full.",
      nextAction: "Refund the balance and notify both parties with the breakdown.",
    };
  }

  // Case C: the provider cancels. The client pays nothing for it.
  if (facts.scenario === "C") {
    if (facts.cancelledBy !== "provider") {
      throw new Error("case C is a provider cancellation");
    }
    const compensation = bps(labor, policy.providerNoShowCompensationBps);
    return {
      ...header,
      refundUgx: collected,
      providerReceivesUgx: 0,
      platformRetainsUgx: 0,
      compensationUgx: compensation,
      requiresReview: false,
      explanation:
        "The provider cancelled, so you are refunded in full and can request another provider.",
      nextAction:
        "Refund in full, release the provider, record the cancellation against them, and offer reassignment.",
    };
  }

  throw new Error(`unhandled cancellation case: ${String(facts.scenario)}`);
}

/** Whether a policy may be used in production at all. A draft policy can compute but must be reviewed. */
export function policyUsableInProduction(policy: CancellationPolicy): { ok: boolean; reason?: string } {
  if (!policy.approvedForProduction) {
    return {
      ok: false,
      reason:
        "this cancellation policy has not been approved by a business decision and legal review; it may " +
        "compute what the terms *would* be, but must not be applied to real money",
    };
  }
  return { ok: true };
}

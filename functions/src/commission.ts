// PHASE 5 / brief §13: "Do not hardcode a commission percentage without an approved business
// decision." When this header was written the live rate was a literal in `pricing.ts`. NEITHER OF
// THOSE IS TRUE ANY MORE and the sentences below are kept because they explain why this module exists,
// not to describe the present state.
//
// WHAT IS TRUE NOW (D-2026-11-24-48): the approved rate IS a decision that has been made -- 5% worker
// commission plus 5% maintenance, both on labour -- and it lives in `workerDeductedQuote.ts` as two
// basis-point constants, enforced at import time by `assertPolicyRatesReconcile`. `pricing.ts` is the
// retired customer-surcharge model and is unreachable. A rate change is now an OWNER DECISION recorded
// in DECISIONS.md, not a configurability problem waiting for a resolver.
//
// This module is the configurable, auditable replacement. It is pure (no Firestore, no clock) so the
// policy can be executed and tested here; the caller supplies the effective date.
//
// REM-099 changed what remains true of the original complaint. "Nothing records which rate was in force
// when a given job was priced" was true when this header was written and is no longer: `pricing.ts` now
// has `computeStampedQuote`, which writes `platformFeePolicyVersion` and `platformFeeBps` onto the quote
// itself, and `validateStoredQuote` honours that stamp instead of re-deriving the fee from the constant
// in force today. So a job priced under any rate remains valid when the rate changes.
//
// What is still true, and is why this module remains UNWIRED: no stored fee POLICY wins over that stamp.
// The stamp records the rate a job was priced at; this module is what would let an operator PUBLISH a
// new rate with an effective date and an approval. Until a rate is approved, `pricing.ts` prices every
// job at the legacy constant and stamps it as such, so there is exactly one rate in force and nothing
// for a policy resolver to choose between.
//
// Design rules, each chosen to prevent a specific failure:
//
//   1. A rate change takes effect on a date, never retroactively. A job priced on Monday cannot be
//      re-priced by a rate announced on Tuesday. `effectiveFrom` is compared, not "latest wins".
//   2. Every resolved rate carries the `policyVersion` that produced it, so a receipt can state the
//      exact policy a customer agreed to rather than "the platform fee".
//   3. An out-of-range rate is refused at construction, not clamped. Silently clamping a mistyped
//      10 -> 100 would take 100% of a worker's labour; refusing throws at config time where a human
//      sees it.
//   4. An unknown/absent policy is an error, never a default. A missing fee schedule must not
//      silently price at zero, which would under-collect, or at the old constant, which would lie.

import { platformFeeFromBps } from "./platformFee";

/** Whole-percent bounds a platform fee may take. A business decision sets the value *inside* these. */
export const MIN_PLATFORM_FEE_BPS = 0;
export const MAX_PLATFORM_FEE_BPS = 5_000;

export interface FeePolicy {
  /** Stable identifier recorded on every priced job and receipt. */
  policyVersion: string;
  /** Basis points (1 bps = 0.01%). 1000 bps = 10%. Integer, so no float drift. */
  platformFeeBps: number;
  /** ISO-8601 date (YYYY-MM-DD). The policy governs jobs priced on or after this day. */
  effectiveFrom: string;
  /**
   * False until a business decision records the rate and who approved it.
   *
   * OPTIONAL, and that is deliberate rather than lax. `D-2026-11-24-37` says a rate is a business
   * decision, and `cancellation.ts` already models that with a REQUIRED `approvedForProduction` flag:
   * an unapproved policy may compute what the terms would be but must not touch real money. This module
   * had no such concept, so a caller that wired it up would have charged whatever number happened to be
   * in the config with nothing recording that anyone approved it -- the exact failure the ADR names.
   *
   * Undefined means "the caller did not state approval", which is refused for charging and accepted for
   * computing, because every existing 10% call site predates this flag and must keep producing the same
   * quote. Legacy behaviour is preserved; the gate only ever REFUSES, never re-prices.
   */
  approvedForProduction?: boolean;
}

export interface ResolvedFeePolicy {
  policyVersion: string;
  platformFeeBps: number;
  effectiveFrom: string;
  /** Carried through from the policy that won, so the gate can be applied to what was resolved. */
  approvedForProduction: boolean;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A day is a string, not a Date: timezone-free and compares lexicographically. */
function requireIsoDay(value: unknown, field: string): string {
  if (typeof value !== "string" || !ISO_DAY.test(value)) {
    throw new Error(`${field} must be an ISO date (YYYY-MM-DD)`);
  }
  // Reject 2026-02-31 style values that pass the shape but are not real days.
  const [y, m, d] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() !== m - 1 ||
    probe.getUTCDate() !== d
  ) {
    throw new Error(`${field} is not a real calendar day: ${value}`);
  }
  return value;
}

/** Refuse, never clamp. See design rule 3. */
export function validateFeePolicy(policy: FeePolicy): FeePolicy {
  if (typeof policy.policyVersion !== "string" || policy.policyVersion.trim() === "") {
    throw new Error("policyVersion must be a non-empty string");
  }
  const bps = policy.platformFeeBps;
  if (!Number.isInteger(bps)) {
    throw new Error("platformFeeBps must be an integer number of basis points");
  }
  if (bps < MIN_PLATFORM_FEE_BPS || bps > MAX_PLATFORM_FEE_BPS) {
    throw new Error(
      `platformFeeBps ${bps} is outside the permitted range ` +
        `${MIN_PLATFORM_FEE_BPS}..${MAX_PLATFORM_FEE_BPS}; a fee is a business decision and must be ` +
        `approved, not clamped`,
    );
  }
  requireIsoDay(policy.effectiveFrom, "effectiveFrom");
  return policy;
}

/**
 * The policy in force on `pricedOn`.
 *
 * The most recent policy whose `effectiveFrom` is on or before the pricing day wins. If two policies
 * share a day, the later entry in the list wins, so a same-day correction is possible but explicit.
 * An empty schedule, or a day before every policy, throws: see design rule 4.
 */
export function resolveFeePolicy(policies: readonly FeePolicy[], pricedOn: string): ResolvedFeePolicy {
  const day = requireIsoDay(pricedOn, "pricedOn");
  if (!Array.isArray(policies) || policies.length === 0) {
    throw new Error("no fee policy is configured; refusing to price a job");
  }

  let best: FeePolicy | undefined;
  for (const candidate of policies) {
    const policy = validateFeePolicy(candidate);
    if (policy.effectiveFrom > day) continue;
    if (!best || policy.effectiveFrom >= best.effectiveFrom) best = policy;
  }

  if (!best) {
    throw new Error(
      `no fee policy was in force on ${day}; the earliest policy takes effect on ` +
        `${policies.map((p) => p.effectiveFrom).sort()[0]}. Refusing to price, because pricing at a ` +
        `guessed rate would charge a customer something no one approved`,
    );
  }

  return {
    policyVersion: best.policyVersion,
    platformFeeBps: best.platformFeeBps,
    effectiveFrom: best.effectiveFrom,
    approvedForProduction: isApproved(best),
  };
}

/**
 * The fee in whole UGX for a given labour total, using the policy in force.
 *
 * Half-up rounding, matching `pricing.ts` (R05-P2-03) so the configured path and the legacy constant
 * path cannot disagree by a shilling. Integer arithmetic throughout: `bps` and `labor` are integers,
 * so the only rounding point is the single division.
 */
export function platformFeeUgx(laborTotal: number, bps: number): number {
  // The rounding lives in `platformFee.ts`, so there is one implementation rather than a fifth.
  // The policy bounds stay here: a policy rate is constrained to the agreed business range, while
  // the shared calculator accepts any chargeable rate so it can also serve the legacy path.
  if (!Number.isInteger(bps) || bps < MIN_PLATFORM_FEE_BPS || bps > MAX_PLATFORM_FEE_BPS) {
    throw new Error(`bps must be an integer in ${MIN_PLATFORM_FEE_BPS}..${MAX_PLATFORM_FEE_BPS}`);
  }
  return platformFeeFromBps(laborTotal, bps);
}

/** The approval recorded on a policy, as a fact rather than a coercion of whatever was passed. */
function isApproved(policy: FeePolicy): boolean {
  return policy.approvedForProduction === true;
}

/**
 * Whether a resolved rate may be used to charge real money.
 *
 * The same contract as `cancellation.policyUsableInProduction`: an unapproved policy may compute what
 * the fee *would* be so it can be reviewed, quoted to a stakeholder or tested, but it must not price a
 * payment. This is the check that was missing, and its absence is why `commission.ts` could not be wired
 * to the money path without charging a rate nobody had approved.
 *
 * Returns the reason rather than a bare boolean, because "refused" without a reason gets retried.
 */
export function policyUsableInProduction(resolved: ResolvedFeePolicy): { ok: boolean; reason?: string } {
  if (!resolved.approvedForProduction) {
    return {
      ok: false,
      reason:
        `fee policy ${resolved.policyVersion} (${resolved.platformFeeBps} bps from ` +
        `${resolved.effectiveFrom}) has not been recorded as approved by a business decision; it may ` +
        `compute what the fee would be, but must not price a real job`,
    };
  }
  return { ok: true };
}

/**
 * The disclosure a customer may be SHOWN as a charge, or a refusal.
 *
 * `commissionDisclosure` is pure arithmetic: it computes what a receipt would say, and that is what the
 * arithmetic tests exercise with plainly-unapproved fixtures. This is the entry point a money path must
 * call instead, because it applies `policyUsableInProduction` first and refuses to put a figure no one
 * approved in front of a paying customer with the authority of a receipt.
 *
 * Two functions rather than one with a flag: a boolean parameter at a call site is a decision someone
 * can pass wrongly, and the difference between "compute" and "charge" is the most expensive one in this
 * module. The name of the function is the check.
 */
export function discloseApprovedCommission(
  laborTotal: number,
  policies: readonly FeePolicy[],
  pricedOn: string,
): { ok: true; disclosure: CommissionDisclosure } | { ok: false; reason: string } {
  const resolved = resolveFeePolicy(policies, pricedOn);
  const usable = policyUsableInProduction(resolved);
  if (!usable.ok) return { ok: false, reason: usable.reason as string };
  return { ok: true, disclosure: commissionDisclosure(laborTotal, policies, pricedOn) };
}

/** Everything a receipt needs to state which policy the customer was charged under. */
export interface CommissionDisclosure {
  policyVersion: string;
  platformFeeBps: number;
  effectiveFrom: string;
  laborTotal: number;
  platformFee: number;
  workerReceives: number;
}

/**
 * The disclosure printed on a receipt. `workerReceives` plus `platformFee` must reconstruct
 * `laborTotal` exactly; a caller that cannot balance these is charging someone money that vanishes.
 */
export function commissionDisclosure(
  laborTotal: number,
  policies: readonly FeePolicy[],
  pricedOn: string,
): CommissionDisclosure {
  const resolved = resolveFeePolicy(policies, pricedOn);
  const platformFee = platformFeeUgx(laborTotal, resolved.platformFeeBps);
  if (platformFee > laborTotal) {
    throw new Error(
      `platformFee ${platformFee} exceeds laborTotal ${laborTotal}; the policy ${resolved.policyVersion} ` +
        `would take more than the worker earns`,
    );
  }
  return {
    policyVersion: resolved.policyVersion,
    platformFeeBps: resolved.platformFeeBps,
    effectiveFrom: resolved.effectiveFrom,
    laborTotal,
    platformFee,
    workerReceives: laborTotal - platformFee,
  };
}

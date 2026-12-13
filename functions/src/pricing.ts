import {
  LEGACY_PLATFORM_FEE_BPS,
  LEGACY_PLATFORM_FEE_POLICY_VERSION,
  legacyPlatformFee,
  platformFeeFromBps,
} from "./platformFee";

// REM-029: the platform fee and grand total are a server calculation.
//
// The Android client still displays a locally computed estimate for offline use, but the stored
// quote is validated here before any money moves. A modified APK cannot lower its fee or total.

// The rate is a basis-point constant from the shared module, not a second literal. Until now
// `PLATFORM_FEE_RATE` was DECORATIVE: it appeared in one error string and one test, and no
// computation read it. A reader who changed 0.1 to 0.2 would have changed a message and nothing else.
// `legacyPlatformFee` is the single implementation; this constant is derived from the same number
// so the two cannot disagree in a comment, a message or a calculation.
export const PLATFORM_FEE_BPS = LEGACY_PLATFORM_FEE_BPS;
export const PLATFORM_FEE_RATE = PLATFORM_FEE_BPS / 10_000;

export interface QuoteInput {
  laborTotal?: unknown;
  materialsSubtotal?: unknown;
  platformFee?: unknown;
  grandTotal?: unknown;
  /**
   * The fee policy this quote was priced under, stamped at pricing time (REM-099).
   *
   * Absent on every job created before the stamp existed, and on those the legacy constant is still the
   * only rate that can be applied. Present means "this job's rate is a fact about the past": it must be
   * verified against the policy it names, never re-derived from whatever constant is in force today.
   */
  platformFeePolicyVersion?: unknown;
  /** Basis points recorded with the stamp, so a rate can be re-derived without a policy lookup. */
  platformFeeBps?: unknown;
}

export interface Quote {
  laborTotal: number;
  materialsSubtotal: number;
  platformFee: number;
  grandTotal: number;
  /** REM-099: present on a quote priced after the stamp existed. */
  platformFeePolicyVersion?: string;
  platformFeeBps?: number;
}

/** Money is whole Uganda shillings: a fractional shilling cannot be collected by the provider. */
const requireWholeShillings = (value: number, field: string): number => {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${field} must be a whole number of UGX within the safe integer range`);
  }
  return value;
};

export function computeQuote(laborTotal: unknown, materialsSubtotal: unknown): Quote {
  if (typeof laborTotal !== "number" || typeof materialsSubtotal !== "number") {
    throw new Error("Quote components must be numeric UGX amounts");
  }
  const labor = laborTotal;
  const materials = materialsSubtotal;
  if (!Number.isFinite(labor) || labor <= 0) throw new Error("laborTotal must be positive");
  if (!Number.isFinite(materials) || materials < 0) throw new Error("materialsSubtotal must be >= 0");
  requireWholeShillings(labor, "laborTotal");
  requireWholeShillings(materials, "materialsSubtotal");
  // R05-P2-03: the fee is rounded ONCE, to a whole shilling, with the same half-up rule the client
  // uses (`CurrencyRegion.roundToWholeShillings`). The total is then the sum of whole components, so
  // it is always collectable and the two sides can never disagree by a shilling.
  const platformFee = legacyPlatformFee(labor);
  const grandTotal = labor + materials + platformFee;
  requireWholeShillings(grandTotal, "grandTotal");
  return {
    laborTotal: labor,
    materialsSubtotal: materials,
    platformFee,
    grandTotal,
  };
}

/** The fee policy a quote was priced under, with the rate it implies, or `undefined` if unstamped. */
export function stampedFeePolicy(
  job: QuoteInput | undefined,
): { policyVersion: string; platformFeeBps?: number } | undefined {
  const version = job?.platformFeePolicyVersion;
  if (version === undefined || version === null) return undefined;
  if (typeof version !== "string" || version.trim() === "") {
    throw new Error("platformFeePolicyVersion must be a non-empty string when present");
  }
  const bps = job?.platformFeeBps;
  if (bps === undefined || bps === null) return { policyVersion: version };
  if (typeof bps !== "number" || !Number.isInteger(bps) || bps < 0 || bps > 10_000) {
    // The job's own record of what it charged is corrupt; refusing beats inventing a rate.
    throw new Error(`platformFeeBps must be an integer between 0 and 10000; received ${String(bps)}`);
  }
  return { policyVersion: version, platformFeeBps: bps };
}

/**
 * The quote recomputed under the rate its OWN stamp names.
 *
 * Shared by `validateStoredQuote` so there is one implementation of "which rate applies to this job",
 * rather than the validator and any future reconciler disagreeing.
 */
export function quoteUnderStampedPolicy(job: QuoteInput): Quote {
  const stamped = stampedFeePolicy(job);
  if (!stamped) return computeQuote(job.laborTotal, job.materialsSubtotal);
  if (stamped.platformFeeBps === undefined) {
    throw new Error(
      `quote is stamped with fee policy '${stamped.policyVersion}' but carries no platformFeeBps; ` +
        `refusing to re-derive the rate from the current constant, which would re-price a completed sale`
    );
  }
  const labor = job.laborTotal as number;
  const materials = job.materialsSubtotal as number;
  if (typeof labor !== "number" || typeof materials !== "number") {
    throw new Error("Quote components must be numeric UGX amounts");
  }
  return quoteWithBps(labor, materials, stamped.platformFeeBps);
}

/**
 * Price a NEW job, stamping the policy in force.
 *
 * Separate from `computeQuote` rather than a flag on it: `computeQuote` has callers that price under the
 * legacy constant and must keep doing so, while anything creating a job from today onwards should stamp.
 * The stamp is written on the quote itself so it cannot be separated from the numbers it explains.
 */
export function computeStampedQuote(
  laborTotal: unknown,
  materialsSubtotal: unknown,
  policy: { policyVersion: string; platformFeeBps: number },
): Quote {
  if (typeof policy?.policyVersion !== "string" || policy.policyVersion.trim() === "") {
    throw new Error("a priced quote must record the policy version that produced it");
  }
  if (!Number.isInteger(policy.platformFeeBps) || policy.platformFeeBps < 0 || policy.platformFeeBps > 10_000) {
    throw new Error("platformFeeBps must be an integer between 0 and 10000");
  }
  if (typeof laborTotal !== "number" || typeof materialsSubtotal !== "number") {
    throw new Error("Quote components must be numeric UGX amounts");
  }
  const quote = quoteWithBps(laborTotal, materialsSubtotal, policy.platformFeeBps);
  return {
    ...quote,
    platformFeePolicyVersion: policy.policyVersion,
    platformFeeBps: policy.platformFeeBps,
  } as Quote;
}

/** The arithmetic, shared so the legacy and stamped paths round identically. */
function quoteWithBps(laborTotal: number, materialsSubtotal: number, bps: number): Quote {
  const labor = laborTotal;
  const materials = materialsSubtotal;
  if (!Number.isFinite(labor) || labor <= 0) throw new Error("laborTotal must be positive");
  if (!Number.isFinite(materials) || materials < 0) throw new Error("materialsSubtotal must be >= 0");
  requireWholeShillings(labor, "laborTotal");
  requireWholeShillings(materials, "materialsSubtotal");
  const platformFee = platformFeeFromBps(labor, bps);
  const grandTotal = labor + materials + platformFee;
  requireWholeShillings(grandTotal, "grandTotal");
  return { laborTotal: labor, materialsSubtotal: materials, platformFee, grandTotal };
}

export type QuoteCheck = { ok: true; quote: Quote } | { ok: false; message: string };

/**
 * Validate a complete customer-surcharge quote. Missing fields are not a zero-value quote: callers need
 * a real persisted split before they can record a fee. This formula is legacy and does not implement the
 * owner's worker-deducted fee policy or authorize payment execution.
 *
 * REM-099: THE STAMPED RATE WINS.
 *
 * This re-derived the expected fee from `computeQuote`, i.e. from the constant in force *today*. The day
 * an approved rate replaces 10%, every job already priced under 10% -- including in-flight jobs with
 * money escrowed -- would fail this check with "platform fee mismatch", and `recordPlatformFee` skips a
 * failed validation, so those fees would silently never be recorded. The migration path this module
 * has always described (item 3 of the gap matrix: "a stored `policyVersion` on every job so an old job
 * keeps its old rate") did not exist; a rate change was a re-pricing of history.
 *
 * So when a quote carries a stamp, the fee is computed from the STAMPED rate. Refusing to honour it and
 * recomputing from today's constant is the bug, not the safe choice: the customer was quoted a number,
 * and a later policy change cannot retroactively alter a completed sale.
 *
 * Three states, and the difference between the last two is the whole point:
 *
 *   1. No stamp        -> pre-stamp job, verified against the legacy constant. Unchanged behaviour, so
 *                         nothing that worked yesterday stops working.
 *   2. Stamp + rate    -> verified against the stamped rate.
 *   3. Stamp, no rate  -> REFUSED. A stamp naming a policy but carrying no rate cannot be verified
 *                         without a lookup this pure module cannot do, and guessing (today's constant)
 *                         is exactly the re-pricing this change exists to prevent.
 */
export function validateStoredQuote(job: QuoteInput | undefined): QuoteCheck {
  if (!job || job.laborTotal == null || job.materialsSubtotal == null ||
      job.platformFee == null || job.grandTotal == null) {
    return { ok: false, message: "Stored quote is incomplete; fee recording needs reconciliation." };
  }
  let expected: Quote;
  try {
    expected = quoteUnderStampedPolicy(job);
  } catch (e: any) {
    return { ok: false, message: `Stored quote is invalid: ${e?.message || e}` };
  }
  if (typeof job.platformFee !== "number" || typeof job.grandTotal !== "number") {
    return { ok: false, message: "Stored quote amounts must be numeric UGX values." };
  }
  const stored = { platformFee: job.platformFee, grandTotal: job.grandTotal };
  if (stored.platformFee !== expected.platformFee) {
    return {
      ok: false,
      message: `Platform fee mismatch: expected ${expected.platformFee}, stored ${stored.platformFee}.`,
    };
  }
  if (stored.grandTotal !== expected.grandTotal) {
    return {
      ok: false,
      message: `Grand total mismatch: expected ${expected.grandTotal}, stored ${stored.grandTotal}.`,
    };
  }
  return { ok: true, quote: expected };
}

// ==================== REM-099 / GAP-026: the policy stamp ====================

/**
 * The stamp every newly priced job must carry, unless a policy row says otherwise.
 *
 * `LEGACY_PLATFORM_FEE_POLICY_VERSION` is a deliberately honest name: it says the job was priced under
 * the customer-surcharge model at the legacy rate, which is what every live path does today. Naming it
 * for the MODEL rather than for "10%" is what makes the eventual switch to worker-deducted pricing
 * separable -- after it, the two populations of jobs are distinguishable by this string rather than by
 * an archaeology of dates.
 */
export const DEFAULT_FEE_POLICY = {
  policyVersion: LEGACY_PLATFORM_FEE_POLICY_VERSION,
  platformFeeBps: LEGACY_PLATFORM_FEE_BPS,
} as const;

export type FeeStampDecision =
  | { kind: "ALLOW"; policyVersion: string; platformFeeBps: number }
  | { kind: "REFUSE"; reason: "UNSTAMPABLE" | "FEE_MISMATCH" | "UNKNOWN_POLICY"; message: string };

/**
 * May this job be stamped with `policy`?
 *
 * THE DEFECT THIS CLOSES. `computeStampedQuote` has existed since REM-099 and **no production code
 * ever called it**, so `platformFeePolicyVersion` was written on no job at all. Then
 * `quoteUnderStampedPolicy` throws for a stamped job that carries a version but no basis points --
 * which is the shape any client could produce, because the two fields were not in
 * `serverOwnedJobFieldsTouched()`. A worker could therefore add a version string to their own job and
 * make `validateStoredQuote` fail permanently, which means `recordPlatformFee` refuses to record the
 * fee and the platform collects nothing on that job. Refusing the write is the fix; this decision is
 * the part of it that can be tested without an emulator.
 *
 * THE RATE IS NOT TAKEN FROM THE CALLER'S WORD. `platformFeeBps` is accepted only if it agrees with
 * the arithmetic the stored amounts already imply. That is what stops "stamp your own job at 0 bps"
 * from being a way to reduce a fee: a 0-bps stamp on a quote whose stored fee is 10% is a REFUSAL, not
 * an instruction to re-price.
 */
export function decideFeeStamp(input: {
  laborTotal: unknown;
  materialsSubtotal: unknown;
  platformFee: unknown;
  grandTotal: unknown;
  policy: { policyVersion: unknown; platformFeeBps: unknown };
  /** True when the caller used the platform default rather than naming a stored policy row. */
  isDefaultPolicy: boolean;
}): FeeStampDecision {
  const { laborTotal, materialsSubtotal, platformFee, grandTotal } = input;

  // The stamp cannot be written onto figures that do not add up. `validateStoredQuote` would refuse
  // the job later and the fee would never be recorded, so allowing the stamp here would create a job
  // whose stamp points at a policy that does not describe it.
  const check = validateStoredQuote({
    laborTotal,
    materialsSubtotal,
    platformFee,
    grandTotal,
  });
  if (!check.ok) {
    return { kind: "REFUSE", reason: "FEE_MISMATCH", message: check.message };
  }

  const version = input.policy?.policyVersion;
  const bps = input.policy?.platformFeeBps;
  if (typeof version !== "string" || version.trim() === "") {
    return {
      kind: "REFUSE",
      reason: "UNSTAMPABLE",
      message: "a priced job must record the policy version that produced it",
    };
  }
  if (!Number.isInteger(bps) || (bps as number) < 0 || (bps as number) > 10_000) {
    return {
      kind: "REFUSE",
      reason: "UNSTAMPABLE",
      message: "platformFeeBps must be an integer between 0 and 10000",
    };
  }

  // The rate the stamp names must be the rate the stored fee was actually computed at. Without this,
  // a caller could pair today's 10% fee with a 0-bps version and the two records would disagree
  // forever -- `quoteUnderStampedPolicy` would then refuse the job and no fee would be collected.
  //
  // VERIFIED FORWARD, NOT INVERTED. The first version of this derived the rate back out of the stored
  // fee, and that is ambiguous under rounding: a 50 UGX job at 1000 bps yields 5, and so does every
  // rate from 900 to 1099 bps, so a scan for "the" rate returns 900 and REFUSES a perfectly correct
  // 1000-bps stamp. Applying the claimed rate to the labour and comparing is exact and unambiguous:
  // either this policy produces this amount, or it does not.
  const expectedFee = platformFeeFromBps(laborTotal as number, bps as number);
  if (expectedFee !== platformFee) {
    return {
      kind: "REFUSE",
      reason: "FEE_MISMATCH",
      message:
        `the policy names ${String(bps)} bps, which charges ${expectedFee} on ${String(laborTotal)} ` +
        `of labour, but ${String(platformFee)} is stored; stamping it would record a rate that does ` +
        `not describe the amount charged`,
    };
  }

  if (!input.isDefaultPolicy) {
    // A named policy row must have been resolved from a stored schedule. This module is pure and
    // cannot read one, so a caller that says "not the default" without a resolver is refused rather
    // than trusted -- see `resolveFeePolicy` in `commission.ts` for the only legitimate source.
    return {
      kind: "REFUSE",
      reason: "UNKNOWN_POLICY",
      message:
        "no stored fee policy was resolved; price under the default stamp or resolve a policy row first",
    };
  }

  return { kind: "ALLOW", policyVersion: version.trim(), platformFeeBps: bps as number };
}


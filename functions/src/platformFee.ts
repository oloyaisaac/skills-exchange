/**
 * The platform fee, computed in exactly one place.
 *
 * Before this module there were FOUR copies of the same rounding rule:
 *
 *   pricing.ts              Math.floor(labor / 10) + (labor % 10 >= 5 ? 1 : 0)
 *   feeLedger.ts            Math.floor(entry.laborUgx / 10) + (entry.laborUgx % 10 >= 5 ? 1 : 0)
 *   momoCollection.ts       Math.floor(labor / 10) + (labor % 10 >= 5 ? 1 : 0)
 *   workerDeductedQuote.ts  Math.floor(laborUgx / 10) + (laborUgx % 10 >= 5 ? 1 : 0)
 *
 * plus a fifth, general implementation in `commission.ts` that takes a rate in basis points.
 * Four copies of a money rule is not a style problem: each one is a place where a rate change
 * silently does half its job, and the copies had already drifted in what they ACCEPT (pricing
 * refuses labour <= 0, feeLedger accepts 0 but not negative, momoCollection refuses 0 but allows
 * `materials` to be 0, workerDeductedQuote refuses 0). The arithmetic agreed; the contracts did not.
 *
 * The rule itself is the draft's half-up rounding to a whole shilling, chosen in D-2026-11-19-3.
 * It is expressed here over basis points so that a policy change is a number, not an edit to four
 * files, and it is expressed in integer arithmetic so no float rounding can move a shilling.
 */

/** The legacy customer-surcharge rate: 10%, as a basis-point constant rather than a bare 0.1. */
export const LEGACY_PLATFORM_FEE_BPS = 1_000;

/**
 * Which policy a fee was computed under, recorded on every ledger entry (§13: "every resolved rate
 * carries the policyVersion that produced it, so a receipt can state the exact policy a customer
 * agreed to rather than 'the platform fee'").
 *
 * Names the MODEL, not just the rate, because the two models that exist in this repository are
 * different products and one of them is not what the code does:
 *
 *   * `legacy-customer-surcharge-v1` -- what `pricing.ts`, `momoCollection.ts` and `feeLedger.ts`
 *     implement today: the customer pays `labour + materials + fee`, the worker receives full labour,
 *     and the fee is added on top. It is the model the Android client mirrors in `JobMoney`.
 *
 *   * `worker-deducted-v1` -- the owner's stated choice (`workerDeductedQuote.ts`): the customer pays
 *     `labour + materials`, and the fee comes OUT of the worker's labour. At 100,000 labour that is
 *     90,000 to the worker rather than 100,000.
 *
 * Both are implemented and tested. The server authorizes the first. Moving to the second changes what
 * every worker is paid and what every customer is charged, so it is a business decision with a
 * migration for jobs priced under the old model -- not something a fee-ledger change may do on its
 * own. Recording which model produced each entry is the part that unblocks that decision, because
 * after the switch the two populations of jobs are distinguishable.
 */
export const LEGACY_PLATFORM_FEE_POLICY_VERSION = "legacy-customer-surcharge-v1";
export const LEGACY_PLATFORM_FEE_MODEL = "customer_surcharge";

/**
 * Half-up platform fee for a labour amount, in whole UGX.
 *
 * `Math.floor(labor * bps / 10_000 + 0.5)` is the obvious form and is correct for every value this
 * application can hold, but it multiplies before dividing in floating point. This version stays in
 * integers: `labor * bps` is exact only while it is under 2^53, so the multiplication is done as
 * `(labor * bps)` when that is safe and as a quotient/remainder split when it is not. Both branches
 * produce the same answer; the split exists so a large input cannot silently round.
 *
 * Deliberately NOT tolerant: a caller that passes a non-integer, a negative, or an out-of-range rate
 * gets an exception, not a clamped result. A mistyped bps of 10000 is 100% of a worker's labour and
 * must fail where a human sees it.
 */
export function platformFeeFromBps(laborUgx: number, bps: number): number {
  if (!Number.isSafeInteger(laborUgx) || laborUgx < 0) {
    throw new Error("platformFeeFromBps: laborUgx must be a non-negative whole number of UGX");
  }
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10_000) {
    throw new Error(`platformFeeFromBps: bps must be a whole number in 0..10000, got ${bps}`);
  }
  // Exact half-up on (labor * bps) / 10_000 without ever leaving the safe integer range:
  //   q = floor(labor * bps / 10_000), r = (labor * bps) mod 10_000, round up iff r >= 5_000.
  // Computed as labor * bps when that product is safe, otherwise split it:
  //   labor = q*10_000 + r  =>  labor*bps = (q*bps)*10_000 + r*bps
  if (Number.isSafeInteger(laborUgx * bps)) {
    const product = laborUgx * bps;
    const whole = Math.floor(product / 10_000);
    const remainder = product - whole * 10_000;
    return remainder >= 5_000 ? whole + 1 : whole;
  }
  const high = Math.floor(laborUgx / 10_000);
  const low = laborUgx - high * 10_000;
  const highProduct = high * bps;
  const lowProduct = low * bps;
  const whole = highProduct + Math.floor(lowProduct / 10_000);
  const remainder = lowProduct % 10_000;
  return remainder >= 5_000 ? whole + 1 : whole;
}

/** The 10% legacy fee, in whole UGX. Every existing path now calls this. */
export function legacyPlatformFee(laborUgx: number): number {
  return platformFeeFromBps(laborUgx, LEGACY_PLATFORM_FEE_BPS);
}

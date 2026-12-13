// R08-P2-05: the platform fee, ledgered and split.
//
// The resident pays `grandTotal = labour + materials + fee` into the platform's collection account in
// one movement, but nothing recorded how that total was later divided: the fee was computed in the
// Android client (an estimate, editable in a modified APK) and never written anywhere, so the books
// could not answer "how much of this collection was ours?".
//
// The legacy release path attempts to write `platform_fees/{FEE-<jobId>}` after payout initiation.
// Its arithmetic validation cannot prove a provider collection or payout happened, and that write is
// not atomic with provider calls. New outbound payouts are suspended pending a safe redesign. This
// legacy formula adds the fee to the customer total; it does not implement the product decision to
// deduct the fee from worker labour. Do not use this validation to enable payments.

import {
  LEGACY_PLATFORM_FEE_BPS,
  platformFeeFromBps,
  LEGACY_PLATFORM_FEE_MODEL,
  LEGACY_PLATFORM_FEE_POLICY_VERSION,
  legacyPlatformFee,
} from "./platformFee";

export const FEE_LEDGER_CURRENCY = "UGX";

export interface FeeQuote {
  laborTotal: number;
  materialsSubtotal: number;
  platformFee: number;
  grandTotal: number;
  /**
   * REM-099's stamp, carried THROUGH to the ledger.
   *
   * This interface deliberately did not have these fields, and that omission was the defect: a
   * `pricing.Quote` stamped at 800 bps was assignable to `FeeQuote` and the stamp was silently
   * dropped, so `buildFeeLedger` wrote `legacy-customer-surcharge-v1` on every entry regardless of
   * the rate that actually priced it, and `validateFeeLedger` then re-derived the fee with the
   * hardcoded 10% constant and refused the entry. `recordPlatformFee` treats a refused entry as a
   * `console.warn` and returns, so the platform recorded NO revenue for that job and every test was
   * green. Undefined means "priced before the stamp existed", which is legacy and stays accepted.
   */
  platformFeePolicyVersion?: string;
  platformFeeBps?: number;
}

export interface FeeLedgerEntry {
  /** Deterministic: one fee entry per job, so a retried release cannot double-count revenue. */
  id: string;
  jobId: string;
  currency: string;
  laborUgx: number;
  materialsUgx: number;
  platformFeeUgx: number;
  grandTotalUgx: number;
  /** What the worker is paid out of escrow (labour only). */
  workerPayoutUgx: number;
  /** Provider collection reference that funded this escrow, when known. */
  collectionTransactionId: string | null;
  /** Payout record created for the worker release, when known. */
  payoutId: string | null;
  /**
   * §13: which fee policy produced these numbers.
   *
   * Absent from every entry until now, which made the ledger unable to answer the question a rate
   * change makes urgent: was this job priced under the old model or the new one? The two models in
   * this repository charge different people -- `customer_surcharge` adds 10% to what the resident pays
   * and pays the worker full labour; `worker_deducted` takes 10% out of the worker's labour. Without
   * this field, a receipt cannot state what was agreed and a migration cannot tell its two
   * populations apart.
   *
   * The RATE alone is not enough: 10% surcharged and 10% deducted are both "1000 bps" and differ by
   * 20,000 UGX on a 100,000-labour job.
   */
  platformFeePolicyVersion: string;
  /**
   * The rate this entry was actually charged at, in basis points.
   *
   * Recorded beside the version because the version alone cannot be checked against the arithmetic
   * unless a reader also holds the policy schedule that version belongs to. `validateFeeLedger` is a
   * pure function over one entry, so without this field it had exactly one rate it could verify
   * against -- the compiled-in constant -- and every other rate was rejected as "not the quoted 10%".
   *
   * Absent on entries written before this field existed; those fall back to the legacy constant,
   * which is what they were written under.
   */
  platformFeeBps?: number;
  /** The model, named separately from the version, so a query can group by it without parsing. */
  platformFeeModel: string;
  /**
   * WHO authorised the money movement that this entry books.
   *
   * The job document already carries `releasedBy`, but the ledger is the financial record -- the one
   * a dispute, an audit or a reconciliation reads -- and until now it could say how much moved and
   * under which policy, and not who said it could. That is the first question asked when a payout is
   * contested: not "what was paid" (the amount is arithmetic) but "who authorised it".
   *
   * Derived from the authenticated server context by the caller, never from a client field.
   */
  authorisedBy: string;
  /**
   * How the authorisation came about.
   *
   *   `RESIDENT_RELEASE`   -- the job's own owner released their escrow. The ordinary path.
   *   `EVIDENCE_OVERRIDE`  -- the same owner released WITHOUT complete completion evidence, and
   *                           gave a reason. Distinguished because it is the release a dispute is
   *                           most likely to challenge, and because an override that reads exactly
   *                           like a normal release is an override nobody can audit.
   *
   * An operator-initiated payout is a different callable with its own capability check; it does not
   * reach this builder today, and when it does it must add its own value here rather than reusing
   * one of these.
   */
  authorisationBasis: FeeLedgerAuthorisationBasis;
  /** The stated reason, when the basis requires one. Empty string on the ordinary path. */
  authorisationReason: string;
  recordedAt: number;
}

export type FeeLedgerAuthorisationBasis = "RESIDENT_RELEASE" | "EVIDENCE_OVERRIDE";

export function feeLedgerId(jobId: string): string {
  return `FEE-${jobId}`;
}

export function buildFeeLedger(input: {
  jobId: string;
  quote: FeeQuote;
  collectionTransactionId?: string | null;
  payoutId?: string | null;
  /** From the authenticated context. Required: an unattributed money entry is not acceptable. */
  authorisedBy: string;
  authorisationBasis?: FeeLedgerAuthorisationBasis;
  authorisationReason?: string;
  now: number;
}): FeeLedgerEntry {
  const { laborTotal, materialsSubtotal, platformFee, grandTotal } = input.quote;
  return {
    id: feeLedgerId(input.jobId),
    jobId: input.jobId,
    currency: FEE_LEDGER_CURRENCY,
    laborUgx: laborTotal,
    materialsUgx: materialsSubtotal,
    platformFeeUgx: platformFee,
    grandTotalUgx: grandTotal,
    workerPayoutUgx: laborTotal,
    collectionTransactionId: input.collectionTransactionId ?? null,
    payoutId: input.payoutId ?? null,
    // The quote's own stamp, not a hardcoded "legacy". A quote that was priced under a recorded
    // policy must be written down under that policy, or the ledger cannot answer the one question a
    // rate change makes urgent: which rate did this job actually pay?
    platformFeePolicyVersion: input.quote.platformFeePolicyVersion ?? LEGACY_PLATFORM_FEE_POLICY_VERSION,
    ...(input.quote.platformFeeBps === undefined ? {} : { platformFeeBps: input.quote.platformFeeBps }),
    platformFeeModel: LEGACY_PLATFORM_FEE_MODEL,
    authorisedBy: input.authorisedBy,
    authorisationBasis: input.authorisationBasis ?? "RESIDENT_RELEASE",
    authorisationReason: input.authorisationReason ?? "",
    recordedAt: input.now,
  };
}

export type FeeLedgerCheck = { ok: true } | { ok: false; message: string };

/**
 * The split must be internally consistent and must not invent or lose a shilling.
 *
 * The legacy writer calls this before writing, but it does not verify provider results, establish
 * historical completeness or itself reconcile hand-edited documents.
 */
export function validateFeeLedger(entry: FeeLedgerEntry): FeeLedgerCheck {
  const parts = [entry.laborUgx, entry.materialsUgx, entry.platformFeeUgx, entry.grandTotalUgx, entry.workerPayoutUgx];
  if (entry.currency !== FEE_LEDGER_CURRENCY) {
    return { ok: false, message: "Fee ledger currency must be UGX." };
  }
  // §13: an entry that cannot name the policy that priced it is the defect this field exists to
  // prevent. Checked before the arithmetic because a wrong-model entry can add up perfectly -- the
  // surcharge and deduction models both produce internally consistent totals and differ only in who
  // bears the 10%.
  if (typeof entry.platformFeePolicyVersion !== "string" || entry.platformFeePolicyVersion.trim() === "") {
    return { ok: false, message: "Fee ledger entry does not record which fee policy priced it." };
  }
  if (entry.platformFeeModel !== LEGACY_PLATFORM_FEE_MODEL) {
    return {
      ok: false,
      message:
        `Fee ledger entry claims policy model "${entry.platformFeeModel}", but this writer implements ` +
        `"${LEGACY_PLATFORM_FEE_MODEL}" (the customer surcharge). A worker-deducted entry must be ` +
        `written by a worker-deducted writer, not relabelled here.`,
    };
  }
  // GAP-004: an unattributed money entry is not a financial record. Checked with the policy
  // fields, before the arithmetic, because "it adds up" says nothing about who authorised it.
  if (typeof entry.authorisedBy !== "string" || entry.authorisedBy.trim() === "") {
    return { ok: false, message: "Fee ledger entry does not record who authorised the money movement." };
  }
  if (entry.authorisationBasis !== "RESIDENT_RELEASE" && entry.authorisationBasis !== "EVIDENCE_OVERRIDE") {
    return { ok: false, message: `Fee ledger entry has an unknown authorisation basis: ${String(entry.authorisationBasis)}.` };
  }
  if (entry.authorisationBasis === "EVIDENCE_OVERRIDE" && entry.authorisationReason.trim().length === 0) {
    // An override with no reason is indistinguishable from an ordinary release that lost its
    // evidence, which is the distinction the field exists to preserve.
    return { ok: false, message: "An evidence override must record the reason it was granted." };
  }
  if (parts.some((value) => !Number.isSafeInteger(value) || value < 0)) {
    return { ok: false, message: "Fee ledger amounts must be nonnegative whole shillings within the safe integer range." };
  }
  if (entry.laborUgx <= 0) {
    return { ok: false, message: "Fee ledger has no labour amount." };
  }
  if (entry.materialsUgx > Number.MAX_SAFE_INTEGER - entry.laborUgx ||
      entry.platformFeeUgx > Number.MAX_SAFE_INTEGER - entry.laborUgx - entry.materialsUgx ||
      entry.laborUgx + entry.materialsUgx + entry.platformFeeUgx !== entry.grandTotalUgx) {
    return {
      ok: false,
      message: `Fee ledger does not add up: ${entry.laborUgx} + ${entry.materialsUgx} + ${entry.platformFeeUgx} != ${entry.grandTotalUgx}.`,
    };
  }
  // Verify against the rate this entry RECORDS, not against a compiled-in constant.
  //
  // The constant was the only rate this function could check, so it silently defined the ledger's
  // admissible rate set as exactly {1000 bps}. Any job priced under a different (equally valid)
  // policy produced an entry that failed here and was therefore never written at all -- and because
  // the failure path is a warning, not an exception, the loss was invisible.
  //
  // Being explicit about the two shapes:
  //   * `platformFeeBps` present  -> the entry states its rate; check the arithmetic against it.
  //   * absent                    -> a pre-field entry, written under the legacy rate; check that.
  // A version with no rate is NOT treated as legacy-by-default: that would let a writer label an
  // arbitrary fee with an arbitrary version string and have it accepted because the rate was missing.
  let expectedFee: number;
  if (entry.platformFeeBps === undefined) {
    if (entry.platformFeePolicyVersion !== LEGACY_PLATFORM_FEE_POLICY_VERSION) {
      return {
        ok: false,
        message:
          `Fee ledger entry names policy "${entry.platformFeePolicyVersion}" but records no rate; ` +
          `only the legacy policy may omit it, because that is the one rate older entries were written under.`,
      };
    }
    expectedFee = legacyPlatformFee(entry.laborUgx);
  } else {
    if (!Number.isSafeInteger(entry.platformFeeBps) || entry.platformFeeBps < 0 || entry.platformFeeBps > 10_000) {
      return { ok: false, message: `Fee ledger records an impossible rate: ${String(entry.platformFeeBps)} bps.` };
    }
    expectedFee = platformFeeFromBps(entry.laborUgx, entry.platformFeeBps);
  }
  if (entry.platformFeeUgx !== expectedFee) {
    const rate = entry.platformFeeBps === undefined ? `${LEGACY_PLATFORM_FEE_BPS / 100}%` : `${entry.platformFeeBps / 100}%`;
    return {
      ok: false,
      message:
        `Platform fee ${entry.platformFeeUgx} is not ${rate} of labour ${entry.laborUgx} ` +
        `(expected ${expectedFee} under policy "${entry.platformFeePolicyVersion}").`,
    };
  }
  if (entry.workerPayoutUgx !== entry.laborUgx) {
    return { ok: false, message: "The worker payout must equal the labour component." };
  }
  return { ok: true };
}

/** Platform revenue in the ledger; the fee bucket is never disbursed. */
export function platformRevenueUgx(entries: FeeLedgerEntry[]): number {
  return entries.reduce((total, entry) => total + (Number(entry.platformFeeUgx) || 0), 0);
}

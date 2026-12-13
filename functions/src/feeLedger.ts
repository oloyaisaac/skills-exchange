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

import { WORKER_DEDUCTED_FEE_MODEL } from "./workerDeductedQuote";
import type { WorkerDeductedQuote } from "./workerDeductedQuote";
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
  /** Which model priced this quote; see `platformFee.ts`. Defaults to the legacy surcharge. */
  platformFeeModel?: string;
  /** The two revenue streams, when the pricing policy produced them separately. */
  commissionUgx?: number;
  maintenanceUgx?: number;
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
   * D-2026-11-24-48: the two revenue streams, recorded SEPARATELY.
   *
   * The owner's policy is 5% commission + 5% maintenance, and the brief requires the two to remain
   * identifiable in the database, the ledger, reports and the admin dashboard. A single `platformFeeUgx`
   * total cannot answer "how much commission did we earn" without re-deriving it, and re-deriving is how
   * reports drift from the ledger.
   *
   * Absent on legacy entries (which recorded one undifferentiated fee). When present they MUST sum to
   * `platformFeeUgx`; the validator enforces that, so a writer cannot report a split that does not add up.
   */
  commissionUgx?: number;
  maintenanceUgx?: number;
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
    platformFeeModel: input.quote.platformFeeModel ?? LEGACY_PLATFORM_FEE_MODEL,
    // The split is carried through from the quote when the quote knows it. A worker-deducted quote
    // always does (see `workerDeductedQuote.ts`); a legacy surcharge quote does not, and those entries
    // keep a single undifferentiated fee exactly as they were written.
    ...(input.quote.commissionUgx === undefined ? {} : { commissionUgx: input.quote.commissionUgx }),
    ...(input.quote.maintenanceUgx === undefined ? {} : { maintenanceUgx: input.quote.maintenanceUgx }),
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
  // The model must be one this validator can audit. It used to accept only the legacy surcharge,
  // because only the surcharge was implemented; the approved worker-deducted policy is now the one the
  // platform charges under, so both are accepted and each is checked against its OWN arithmetic below.
  // An unknown model is still refused: an entry nobody can audit is worse than one that fails.
  if (entry.platformFeeModel !== LEGACY_PLATFORM_FEE_MODEL && entry.platformFeeModel !== WORKER_DEDUCTED_FEE_MODEL) {
    return {
      ok: false,
      message:
        `Fee ledger entry claims an unknown pricing model "${String(entry.platformFeeModel)}"; ` +
        `expected "${LEGACY_PLATFORM_FEE_MODEL}" or "${WORKER_DEDUCTED_FEE_MODEL}".`,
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
  // WHICH MODEL PRICED THIS ENTRY, and therefore which identity the totals must satisfy.
  //
  //   customer_surcharge (legacy):  customer pays labour + materials + fee. Worker gets labour.
  //   worker_deducted    (current): customer pays labour + materials.        Worker gets gross - fee.
  //
  // The two cannot share one equation. Enforcing the surcharge form on a worker-deducted entry would
  // reject every correct entry under the approved policy -- which is precisely the class of silent
  // refusal that made the previous milestone's ledger discard revenue. So the model is read from the
  // record and each is checked against its own arithmetic. An UNKNOWN model is refused rather than
  // guessed, because guessing is how a surcharge entry gets audited as if it were a deduction.
  const isWorkerDeducted = entry.platformFeeModel === WORKER_DEDUCTED_FEE_MODEL;
  if (isWorkerDeducted) {
    // The customer pays the agreed price and nothing more.
    if (entry.laborUgx + entry.materialsUgx !== entry.grandTotalUgx) {
      return {
        ok: false,
        message:
          `Worker-deducted entry does not add up: the customer must pay labour ${entry.laborUgx} + ` +
          `materials ${entry.materialsUgx} = ${entry.laborUgx + entry.materialsUgx}, but ${entry.grandTotalUgx} is recorded. ` +
          `Under this policy the customer is never charged the platform fee.`,
      };
    }
    // The worker receives gross less the fee.
    if (entry.workerPayoutUgx !== entry.laborUgx + entry.materialsUgx - entry.platformFeeUgx) {
      return {
        ok: false,
        message:
          `Worker payout ${entry.workerPayoutUgx} must equal labour + materials ${entry.laborUgx + entry.materialsUgx} ` +
          `less the fee ${entry.platformFeeUgx} = ${entry.laborUgx + entry.materialsUgx - entry.platformFeeUgx}.`,
      };
    }
  } else if (entry.materialsUgx > Number.MAX_SAFE_INTEGER - entry.laborUgx ||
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
  // The two revenue streams, when recorded, must reconstruct the single fee total. This is the one
  // assertion that keeps "commission" and "maintenance" from becoming two numbers that drift from the
  // amount actually deducted.
  if (entry.commissionUgx !== undefined || entry.maintenanceUgx !== undefined) {
    if (entry.commissionUgx === undefined || entry.maintenanceUgx === undefined) {
      return {
        ok: false,
        message: "Fee ledger records one fee component without the other; both must be present or neither.",
      };
    }
    if (
      !Number.isSafeInteger(entry.commissionUgx) ||
      !Number.isSafeInteger(entry.maintenanceUgx) ||
      entry.commissionUgx < 0 ||
      entry.maintenanceUgx < 0
    ) {
      return { ok: false, message: "Fee ledger components must be nonnegative whole shillings." };
    }
    if (entry.commissionUgx + entry.maintenanceUgx !== entry.platformFeeUgx) {
      return {
        ok: false,
        message:
          `Fee ledger components do not reconcile: commission ${entry.commissionUgx} + maintenance ` +
          `${entry.maintenanceUgx} != fee ${entry.platformFeeUgx}.`,
      };
    }
  }
  if (!isWorkerDeducted && entry.workerPayoutUgx !== entry.laborUgx) {
    return { ok: false, message: "The worker payout must equal the labour component." };
  }
  return { ok: true };
}

/** Platform revenue in the ledger; the fee bucket is never disbursed. */
export function platformRevenueUgx(entries: FeeLedgerEntry[]): number {
  return entries.reduce((total, entry) => total + (Number(entry.platformFeeUgx) || 0), 0);
}

/**
 * Build a ledger entry for a job priced under the APPROVED worker-deducted policy (D-2026-11-24-48).
 *
 * This is a separate builder rather than a flag on `buildFeeLedger` because the two models record
 * different facts. A surcharge entry's `grandTotalUgx` is what the customer was asked for including
 * the fee; a worker-deducted entry's `grandTotalUgx` is what the customer was asked for and does NOT
 * include it. One function that produced both, from the same argument names, would be a function whose
 * caller has to remember which meaning it has today — the exact ambiguity that let a whole class of
 * entries be validated against the wrong arithmetic.
 *
 * The quote is taken from `calculateWorkerDeductedQuote`, so the amounts and the two components cannot
 * disagree with the policy: they are fields of the same computation.
 */
export function buildWorkerDeductedFeeLedger(input: {
  jobId: string;
  quote: WorkerDeductedQuote;
  collectionTransactionId?: string | null;
  payoutId?: string | null;
  authorisedBy: string;
  authorisationBasis?: FeeLedgerAuthorisationBasis;
  authorisationReason?: string;
  now: number;
}): FeeLedgerEntry {
  const q = input.quote;
  return {
    id: feeLedgerId(input.jobId),
    jobId: input.jobId,
    currency: FEE_LEDGER_CURRENCY,
    laborUgx: q.laborUgx,
    materialsUgx: q.materialsPayableUgx,
    platformFeeUgx: q.platformFeeUgx,
    // What the CUSTOMER pays: labour + materials, no fee. This is the field whose meaning differs
    // between the two models, which is why the builder is separate.
    grandTotalUgx: q.customerTotalUgx,
    // What the WORKER receives: gross less the fee.
    workerPayoutUgx: q.workerEntitlementUgx,
    collectionTransactionId: input.collectionTransactionId ?? null,
    payoutId: input.payoutId ?? null,
    platformFeePolicyVersion: q.policyVersion,
    platformFeeBps: q.totalFeeBps,
    platformFeeModel: WORKER_DEDUCTED_FEE_MODEL,
    // The two revenue streams, kept apart so reporting does not have to re-derive them.
    commissionUgx: q.commissionUgx,
    maintenanceUgx: q.maintenanceUgx,
    authorisedBy: input.authorisedBy,
    authorisationBasis: input.authorisationBasis ?? "RESIDENT_RELEASE",
    authorisationReason: input.authorisationReason ?? "",
    recordedAt: input.now,
  };
}

/**
 * Revenue by stream, for reporting and the admin dashboard.
 *
 * The brief requires the two fees to be distinguishable. Reviewers of the old single figure had to
 * reconstruct this by halving a total, which silently assumed a 50/50 split — true today, and not a
 * property anything enforced, so a future policy with a different split would have mis-reported
 * revenue without failing.
 *
 * Legacy entries record no split and are counted as `unsplitUgx` rather than being guessed into one
 * bucket: a report that invents an allocation is worse than one that says "these predate the split".
 */
export function platformRevenueByStream(entries: FeeLedgerEntry[]): {
  commissionUgx: number;
  maintenanceUgx: number;
  unsplitUgx: number;
  totalUgx: number;
} {
  let commissionUgx = 0;
  let maintenanceUgx = 0;
  let unsplitUgx = 0;
  for (const entry of entries) {
    const fee = Number(entry.platformFeeUgx) || 0;
    if (entry.commissionUgx === undefined || entry.maintenanceUgx === undefined) {
      unsplitUgx += fee;
      continue;
    }
    commissionUgx += Number(entry.commissionUgx) || 0;
    maintenanceUgx += Number(entry.maintenanceUgx) || 0;
  }
  return { commissionUgx, maintenanceUgx, unsplitUgx, totalUgx: commissionUgx + maintenanceUgx + unsplitUgx };
}

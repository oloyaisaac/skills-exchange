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
import { hasExistingSnapshotEvidence } from "./pricingSnapshot";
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
  /** Exact `momo_transactions` document id bound to this escrow, when canonical evidence is available. */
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
   * Separately identified non-labour charges paid to the worker in full (transport, call-outs).
   *
   * D-2026-11-24-48: these are OUTSIDE the fee base and are never deducted from, but the worker does
   * receive them, so they are part of both what the customer pays and what the worker is paid. Without
   * this field the ledger could not state what was actually committed on a job that carries them: a
   * 100,000-labour job with 7,500 of agreed extras paid 97,500 while the ledger recorded a payout of
   * 90,000 and a customer total of 100,000.
   *
   * Optional and absent when zero, so every entry written before this field existed is unchanged.
   */
  additionalChargesUgx?: number;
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

export interface WorkerDeductedFeeSnapshot {
  laborTotal: number;
  materialsSubtotal: number;
  additionalChargesUgx?: number;
  customerTotalUgx: number;
  commissionUgx: number;
  maintenanceUgx: number;
  platformFeeUgx: number;
  workerNetEarningsUgx: number;
  pricingCommissionBps: number;
  pricingMaintenanceBps: number;
  pricingPolicyVersion?: string;
}

export type FeeLedgerAuthorisationBasis = "RESIDENT_RELEASE" | "EVIDENCE_OVERRIDE";

function safeSnapshotUgx(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/**
 * Read the committed worker-deduction snapshot for the fee ledger.
 *
 * A truly legacy job with no snapshot evidence and no recorded nonzero/malformed extra returns null,
 * preserving the documented quote fallback. Once snapshot evidence or separate charges exist, an
 * incomplete/malformed value returns an intentionally invalid candidate (NaN sentinel) so the ledger
 * validator creates a reconciliation marker instead of silently re-pricing the released job.
 */
export function workerDeductedFeeSnapshotFromJob(
  jobData: Record<string, unknown>
): WorkerDeductedFeeSnapshot | null {
  const rawAdditional = jobData.additionalChargesUgx;
  const additional = rawAdditional === undefined || rawAdditional === null
    ? 0
    : safeSnapshotUgx(rawAdditional);
  const additionalNeedsReview = additional === null || additional > 0;
  if (!hasExistingSnapshotEvidence(jobData) && !additionalNeedsReview) return null;

  const laborTotal = safeSnapshotUgx(jobData.laborTotal);
  const materialsSubtotal = safeSnapshotUgx(jobData.materialsSubtotal ?? 0);
  const customerTotalUgx = safeSnapshotUgx(jobData.customerTotalUgx);
  const commissionUgx = safeSnapshotUgx(jobData.commissionUgx);
  const maintenanceUgx = safeSnapshotUgx(jobData.maintenanceUgx);
  const platformFeeUgx = safeSnapshotUgx(jobData.platformFeeUgx);
  const workerNetEarningsUgx = safeSnapshotUgx(jobData.workerNetEarningsUgx);
  const pricingCommissionBps = safeSnapshotUgx(jobData.pricingCommissionBps);
  const pricingMaintenanceBps = safeSnapshotUgx(jobData.pricingMaintenanceBps);
  const pricingPolicyVersion = typeof jobData.pricingPolicyVersion === "string"
    ? jobData.pricingPolicyVersion
    : undefined;
  const malformedPolicyVersion = pricingPolicyVersion !== "worker-deducted-v1";
  const hasSnapshotVersion = Object.prototype.hasOwnProperty.call(jobData, "pricingSnapshotVersion");
  const malformedSnapshotVersion = hasSnapshotVersion && jobData.pricingSnapshotVersion !== "worker-deducted-v1";
  // Older committed snapshots may predate the provenance field; if present, however, it must name one
  // of the actual server writers. Do not let an unknown/null source pass the ledger when payout would
  // refuse the same record.
  const hasSnapshotSource = Object.prototype.hasOwnProperty.call(jobData, "pricingSnapshotSource");
  const malformedSnapshotSource = hasSnapshotSource &&
    jobData.pricingSnapshotSource !== "job-quote-accepted" &&
    jobData.pricingSnapshotSource !== "job-agreement-bound";

  const numericValues = [
    laborTotal,
    materialsSubtotal,
    additional,
    customerTotalUgx,
    commissionUgx,
    maintenanceUgx,
    platformFeeUgx,
    workerNetEarningsUgx,
    pricingCommissionBps,
    pricingMaintenanceBps,
  ];
  const complete = numericValues.every(value => value !== null) &&
    !malformedPolicyVersion && !malformedSnapshotVersion && !malformedSnapshotSource;
  if (complete) {
    return {
      laborTotal: laborTotal as number,
      materialsSubtotal: materialsSubtotal as number,
      additionalChargesUgx: additional as number,
      customerTotalUgx: customerTotalUgx as number,
      commissionUgx: commissionUgx as number,
      maintenanceUgx: maintenanceUgx as number,
      platformFeeUgx: platformFeeUgx as number,
      workerNetEarningsUgx: workerNetEarningsUgx as number,
      pricingCommissionBps: pricingCommissionBps as number,
      pricingMaintenanceBps: pricingMaintenanceBps as number,
      pricingPolicyVersion,
    };
  }

  // The validator will reject at least one of these non-finite values before a ledger write. Keep
  // valid fields intact for diagnostics; do not substitute current policy values for missing stamps.
  const invalidSnapshotContractStamp = malformedPolicyVersion || malformedSnapshotVersion || malformedSnapshotSource;
  return {
    laborTotal: laborTotal ?? Number.NaN,
    materialsSubtotal: materialsSubtotal ?? Number.NaN,
    additionalChargesUgx: additional ?? Number.NaN,
    customerTotalUgx: customerTotalUgx ?? Number.NaN,
    commissionUgx: commissionUgx ?? Number.NaN,
    maintenanceUgx: maintenanceUgx ?? Number.NaN,
    platformFeeUgx: platformFeeUgx ?? Number.NaN,
    workerNetEarningsUgx: workerNetEarningsUgx ?? Number.NaN,
    pricingCommissionBps: invalidSnapshotContractStamp ? Number.NaN : pricingCommissionBps ?? Number.NaN,
    pricingMaintenanceBps: invalidSnapshotContractStamp ? Number.NaN : pricingMaintenanceBps ?? Number.NaN,
    pricingPolicyVersion,
  };
}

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
  // Separately identified non-labour charges: paid to the worker in full, outside the fee base.
  // Absent means zero (every entry written before the field existed carries none), so the identities
  // below reduce to the two-component form for those records.
  const extra = entry.additionalChargesUgx ?? 0;
  if (!Number.isSafeInteger(extra) || extra < 0) {
    return { ok: false, message: "Fee ledger additional charges must be a nonnegative whole number of shillings." };
  }
  if (isWorkerDeducted) {
    // The customer pays the agreed price and nothing more: labour + materials + the agreed extras.
    const customerOwes = entry.laborUgx + entry.materialsUgx + extra;
    if (!Number.isSafeInteger(customerOwes) || customerOwes !== entry.grandTotalUgx) {
      return {
        ok: false,
        message:
          `Worker-deducted entry does not add up: the customer must pay labour ${entry.laborUgx} + ` +
          `materials ${entry.materialsUgx}` +
          `${extra > 0 ? ` + additional charges ${extra}` : ""} = ${customerOwes}, but ${entry.grandTotalUgx} is recorded. ` +
          `Under this policy the customer is never charged the platform fee.`,
      };
    }
    // The worker receives gross less the fee (the extras are gross, and are not in the fee base).
    if (entry.workerPayoutUgx !== customerOwes - entry.platformFeeUgx) {
      return {
        ok: false,
        message:
          `Worker payout ${entry.workerPayoutUgx} must equal labour + materials` +
          `${extra > 0 ? " + additional charges" : ""} ${customerOwes} ` +
          `less the fee ${entry.platformFeeUgx} = ${customerOwes - entry.platformFeeUgx}.`,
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
  /**
   * The committed snapshot's own figures, when the job carries one.
   *
   * WHY THE SNAPSHOT WINS. This builder can derive every number from `quote`, and it does when no
   * snapshot is supplied. But the payout did NOT necessarily use `quote`: `escrowRelease` pays the
   * snapshot's `workerNetEarningsUgx` verbatim, and the snapshot may carry
   *   * additional non-labour charges (`additionalChargesUgx`) that are paid to the worker in full and
   *     are outside the fee base, and
   *   * rates stamped when the job was priced (`pricingCommissionBps` / `pricingMaintenanceBps`) that
   *     are no longer today's rates.
   *
   * Measured before this argument existed, on a 100,000-labour job with 7,500 of agreed additional
   * charges: the release paid 97,500, the ledger recorded `workerPayoutUgx: 90,000` and validated ok,
   * and the customer was recorded as paying 100,000 where the snapshot said 107,500. The ledger is the
   * record a dispute reads, and it disagreed with the money that moved by the whole of the extra
   * charge -- in the direction that understates what the worker received.
   *
   * Passing it is optional so the existing callers and tests are unchanged; when it is passed, the
   * entry records what was COMMITTED rather than what today's constants would produce.
   */
  snapshot?: WorkerDeductedFeeSnapshot | null;
}): FeeLedgerEntry {
  const q = input.quote;
  const snap = input.snapshot ?? null;
  // The snapshot's figures, when present, ARE the committed price; `quote` is the fallback for a job
  // priced before a snapshot existed (and for callers that have no job document to read).
  const laborUgx = snap ? snap.laborTotal : q.laborUgx;
  const materialsUgx = snap ? snap.materialsSubtotal : q.materialsPayableUgx;
  const platformFeeUgx = snap ? snap.platformFeeUgx : q.platformFeeUgx;
  const commissionUgx = snap ? snap.commissionUgx : q.commissionUgx;
  const maintenanceUgx = snap ? snap.maintenanceUgx : q.maintenanceUgx;
  const grandTotalUgx = snap ? snap.customerTotalUgx : q.customerTotalUgx;
  const workerPayoutUgx = snap ? snap.workerNetEarningsUgx : q.workerEntitlementUgx;
  const snapshotExtra = snap?.additionalChargesUgx;
  const malformedSnapshotExtra = snap !== null && snapshotExtra !== undefined &&
    (typeof snapshotExtra !== "number" || !Number.isSafeInteger(snapshotExtra) || snapshotExtra < 0);
  // Do not normalize a malformed durable currency field into a valid ledger amount. Carry an invalid
  // sentinel into the entry so validateFeeLedger refuses it and recordPlatformFee can mark the
  // discrepancy for operator reconciliation. Missing remains the legacy zero default.
  const extra = malformedSnapshotExtra ? Number.NaN : snap ? snapshotExtra ?? 0 : 0;
  return {
    id: feeLedgerId(input.jobId),
    jobId: input.jobId,
    currency: FEE_LEDGER_CURRENCY,
    laborUgx,
    materialsUgx,
    platformFeeUgx,
    // What the CUSTOMER pays: labour + materials (+ agreed extra charges), no fee. This is the field
    // whose meaning differs between the two models, which is why the builder is separate.
    grandTotalUgx,
    // What the WORKER receives: gross less the fee.
    workerPayoutUgx,
    collectionTransactionId: input.collectionTransactionId ?? null,
    payoutId: input.payoutId ?? null,
    platformFeePolicyVersion: snap?.pricingPolicyVersion || q.policyVersion,
    platformFeeBps: snap
      ? Number(snap.pricingCommissionBps) + Number(snap.pricingMaintenanceBps)
      : q.totalFeeBps,
    platformFeeModel: WORKER_DEDUCTED_FEE_MODEL,
    // The two revenue streams, kept apart so reporting does not have to re-derive them.
    commissionUgx,
    maintenanceUgx,
    ...(malformedSnapshotExtra ? { additionalChargesUgx: extra } : extra > 0 ? { additionalChargesUgx: extra } : {}),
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

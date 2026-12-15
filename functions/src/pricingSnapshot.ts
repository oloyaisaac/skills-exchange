/**
 * D-2026-11-24-48: the price a job is agreed at, committed once and never recomputed.
 *
 * `escrowRelease` has always had a branch that pays `job.workerNetEarningsUgx` verbatim, and its own
 * comment explains why: a job priced under a policy must be paid under that policy even if the rate
 * changes before the money moves. Nothing ever wrote that field, so the branch was unreachable and the
 * only path was to recompute at release time -- which is exactly the failure the branch exists to
 * prevent. This module builds the record and `acceptJobAgreement` writes it at the moment both parties
 * are bound, because that is when the price stops being a proposal.
 *
 * ============================ WHAT COUNTS AS LABOUR ============================
 *
 * The approved policy charges 5% + 5% on LABOUR ONLY. An agreement's `terms` already separates the
 * three amounts, and `agreementTotal` adds them:
 *
 *     servicePrice       -> LABOUR. This is the only fee base.
 *     materialsCost      -> parts and equipment. Never charged.
 *     additionalCharges  -> reimbursable extras (transport, call-outs). Never charged.
 *
 * Using `agreementTotal` as the base would charge commission on materials and reimbursables, which the
 * policy forbids. That is the specific mistake this module exists to make impossible: `labourUgx` is
 * `servicePrice` and nothing else. Where an amount could be either, the caller must say -- there is no
 * branch here that falls back to a combined total.
 *
 * Legacy jobs have no such terms. They keep their existing path (`escrowAmount`/`budget` paid in full)
 * and are never given a snapshot, so nothing historical is silently repriced under a policy it was not
 * priced under.
 */
import { calculateWorkerDeductedQuote } from "./workerDeductedQuote";

/** Field names the release path and the ledger already read. Not a new vocabulary. */
export interface PricingSnapshot {
  /** LABOUR ONLY. The commission and maintenance base. */
  laborTotal: number;
  /** Parts and equipment, paid to the worker in full. */
  materialsSubtotal: number;
  /** Reimbursable extras, paid to the worker in full, outside the fee base. */
  additionalChargesUgx: number;
  /** labour + materials + additional charges: what the customer owes. */
  customerTotalUgx: number;
  commissionUgx: number;
  maintenanceUgx: number;
  /** commission + maintenance. The platform's total revenue on this job. */
  platformFeeUgx: number;
  /** labour + materials + additional charges, less the two deductions. */
  workerNetEarningsUgx: number;
  policyVersion: string;
  commissionBps: number;
  maintenanceBps: number;
}

export interface AgreementAmounts {
  /** `AgreementTerms.servicePrice` -- LABOUR. */
  servicePrice: number;
  /** `AgreementTerms.materialsCost` -- parts and equipment. */
  materialsCost: number;
  /** `AgreementTerms.additionalCharges` -- reimbursables, outside the fee base. */
  additionalCharges?: number;
}

/**
 * Build the committed snapshot from an agreement's terms.
 *
 * Throws on anything that is not a whole, non-negative UGX amount, and on a non-positive labour base:
 * a job whose labour is zero has nothing to charge a percentage of, and defaulting the base to the
 * combined total would quietly reintroduce commission on materials.
 */
export function buildPricingSnapshot(amounts: AgreementAmounts): PricingSnapshot {
  const labour = amounts.servicePrice;
  const materials = amounts.materialsCost;
  const additional = amounts.additionalCharges === undefined ? 0 : amounts.additionalCharges;

  for (const [name, value] of [
    ["servicePrice", labour],
    ["materialsCost", materials],
    ["additionalCharges", additional],
  ] as const) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${name} must be a non-negative whole UGX amount.`);
    }
  }
  if (labour <= 0) {
    throw new Error("servicePrice must be greater than zero: there is no labour to charge a percentage of.");
  }

  // ONE implementation of the approved policy, shared with `priceJobQuote`, `escrowRelease` and the
  // ledger. Writing the percentages a second time here is the defect
  // `check_platform_fee_single_source` exists to refuse. The quote is computed on labour and materials
  // because that is what the worker is paid for; the reimbursable is added afterwards so it can never
  // enter the fee base.
  const quote = calculateWorkerDeductedQuote(labour, materials);
  if (additional > Number.MAX_SAFE_INTEGER - quote.customerTotalUgx) {
    throw new Error("Customer total including additional charges exceeds the safe whole UGX range.");
  }
  const customerTotalUgx = quote.customerTotalUgx + additional;

  return {
    laborTotal: quote.laborUgx,
    materialsSubtotal: quote.materialsPayableUgx,
    additionalChargesUgx: additional,
    customerTotalUgx,
    commissionUgx: quote.commissionUgx,
    maintenanceUgx: quote.maintenanceUgx,
    platformFeeUgx: quote.platformFeeUgx,
    workerNetEarningsUgx: quote.workerEntitlementUgx + additional,
    policyVersion: quote.policyVersion,
    commissionBps: quote.commissionBps,
    maintenanceBps: quote.maintenanceBps,
  };
}

/**
 * The `jobs/{id}` fields a committed snapshot writes.
 *
 * Kept as a separate mapping so the document shape is one decision rather than a spread of literals at
 * the call site, and so a test can assert the field set without going through Firestore.
 */
export function pricingSnapshotJobFields(snapshot: PricingSnapshot): Record<string, number | string> {
  return {
    laborTotal: snapshot.laborTotal,
    materialsSubtotal: snapshot.materialsSubtotal,
    additionalChargesUgx: snapshot.additionalChargesUgx,
    customerTotalUgx: snapshot.customerTotalUgx,
    commissionUgx: snapshot.commissionUgx,
    maintenanceUgx: snapshot.maintenanceUgx,
    platformFeeUgx: snapshot.platformFeeUgx,
    workerNetEarningsUgx: snapshot.workerNetEarningsUgx,
    pricingPolicyVersion: snapshot.policyVersion,
    pricingCommissionBps: snapshot.commissionBps,
    pricingMaintenanceBps: snapshot.maintenanceBps,
    // Stamped so a reader can tell a committed price from a pre-policy job without inferring it from
    // which fields happen to be present.
    pricingSnapshotVersion: "worker-deducted-v1",
    // WHERE this snapshot came from. Two writers produce snapshots -- `acceptJobAgreement` when a formal
    // agreement binds, and `onJobPricedByQuote` when an accepted quote prices the job -- and a reader
    // reconstructing how a payout was decided needs to know which one it was. The trigger overrides this
    // value; the agreement path uses the default below.
    pricingSnapshotSource: "job-agreement-bound",
  };
}

/**
 * A second pricing writer may coexist with a committed snapshot only when its monetary fields and
 * stamped rates exactly agree. In that case the existing snapshot, including its provenance, stays
 * untouched. Partial/unknown snapshots require review rather than being repaired by overwriting them.
 */
export function decideAgreementSnapshotWrite(
  job: Record<string, unknown>,
  desired: Record<string, number | string>,
): "WRITE" | "KEEP" | "CONFLICT" {
  if (!hasExistingSnapshotEvidence(job)) return "WRITE";
  if (job.pricingSnapshotSource !== "job-quote-accepted" && job.pricingSnapshotSource !== "job-agreement-bound") {
    return "CONFLICT";
  }
  const keys = [
    "laborTotal", "materialsSubtotal", "customerTotalUgx", "workerNetEarningsUgx", "commissionUgx",
    "maintenanceUgx", "platformFeeUgx", "pricingPolicyVersion", "pricingCommissionBps",
    "pricingMaintenanceBps", "pricingSnapshotVersion",
  ];
  if (keys.some(key => !Object.is(job[key], desired[key]))) return "CONFLICT";
  // Quote snapshots omit this field when no extra charge exists. Do not coerce null or other types.
  const additional = job.additionalChargesUgx === undefined ? 0 : job.additionalChargesUgx;
  return Object.is(additional, desired.additionalChargesUgx) ? "KEEP" : "CONFLICT";
}

/** Partial server-owned snapshot fields are evidence, even without a version marker. */
export function hasExistingSnapshotEvidence(job: Record<string, unknown>): boolean {
  const evidence = [
    "pricingSnapshotVersion", "pricingSnapshotSource", "customerTotalUgx", "workerNetEarningsUgx",
    "commissionUgx", "maintenanceUgx", "platformFeeUgx", "pricingPolicyVersion",
    "pricingCommissionBps", "pricingMaintenanceBps", "agreementBindingVersion", "agreementContentHash",
  ];
  return evidence.some(key => Object.prototype.hasOwnProperty.call(job, key));
}

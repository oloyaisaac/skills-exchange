/**
 * THE APPROVED PLATFORM PRICING POLICY: the worker pays, the customer does not.
 *
 * This file was a draft for several milestones -- "NOT connected to job creation, payment
 * authorization, cash fee collection, fee ledgers or payouts". As of D-2026-11-24-48 it is the
 * authoritative policy, and the integration that connects it is no longer absent by design.
 *
 * THE POLICY (owner-approved, final):
 *
 *   Customer pays:            labour + materials + other agreed non-labour charges. No platform fee.
 *   Worker gross entitlement: labour + materials payable to the worker.
 *   Worker commission:        5% of LABOUR (500 bps)
 *   App maintenance fee:      5% of LABOUR (500 bps)
 *   Total worker deduction:  10% of LABOUR (1000 bps)
 *   Worker net:               gross entitlement - total deduction
 *
 * The two components are computed from a SINGLE rounded total and then split, which is what makes
 * `commissionUgx + maintenanceUgx === platformFeeUgx` exact rather than approximately true. Rounding
 * each 5% separately would let a 5-UGX job charge 1 shilling of fee and let `5% + 5%` disagree with
 * the 10% the customer-facing policy states. D-2026-11-19-3 chose half-up on the total and gave an
 * odd shilling to maintenance; that rule is preserved here unchanged because tests and the owner's
 * worked example both depend on it.
 *
 * LABOUR ONLY. The fee is a percentage of `laborUgx` and nothing else. Materials, parts, transport
 * and reimbursable expenses pass through to the worker undeducted. `calculateWorkerDeductedQuote`
 * therefore takes the two buckets separately and never takes a combined total -- a caller that only
 * has a job total cannot accidentally charge commission on materials, because there is no parameter
 * for it.
 *
 * WHAT THIS FILE DOES NOT DO. It does not de-duplicate, refund, prorate or approve anything. Those
 * decisions belong to the ledger, refund and release paths, which consume the numbers computed here.
 */
import { platformFeeFromBps } from "./platformFee";

export const WORKER_DEDUCTED_QUOTE_POLICY = "worker-deducted-v1" as const;

/**
 * The model name recorded on ledger entries, jobs and receipts priced under this policy.
 *
 * Distinct from `LEGACY_PLATFORM_FEE_MODEL` (`customer_surcharge`) because the two charge DIFFERENT
 * PEOPLE. A 10% surcharge and a 10% deduction are both "1000 bps" and differ by 20,000 UGX on a
 * 100,000-labour job, so a record that stores only the rate cannot say who paid.
 */
export const WORKER_DEDUCTED_FEE_MODEL = "worker_deducted" as const;

/** Worker commission: 5% of labour. Basis points, so the rate is a number and not a magic 0.05. */
export const WORKER_COMMISSION_BPS = 500;
/** Application maintenance fee: 5% of labour. Recorded separately from commission, always. */
export const WORKER_MAINTENANCE_BPS = 500;
/**
 * The combined worker deduction, 10% of labour.
 *
 * Defined as the sum rather than as a third literal so it cannot drift from its parts. A reader who
 * changes one 5% must change the other in the same place, and `assertPolicyRatesReconcile` refuses a
 * build where they no longer add up.
 */
export const WORKER_TOTAL_DEDUCTION_BPS = WORKER_COMMISSION_BPS + WORKER_MAINTENANCE_BPS;

export interface WorkerDeductedQuote {
  policyVersion: typeof WORKER_DEDUCTED_QUOTE_POLICY;
  laborUgx: number;
  materialsPayableUgx: number;
  /** What the CUSTOMER pays. Never includes a platform fee -- that is the policy. */
  customerTotalUgx: number;
  /** Total deducted from the worker: commissionUgx + maintenanceUgx, exactly. */
  platformFeeUgx: number;
  /** Total deduction as basis points of labour, so a stored record states its own rate. */
  totalFeeBps: typeof WORKER_TOTAL_DEDUCTION_BPS;
  commissionUgx: number;
  maintenanceUgx: number;
  commissionBps: typeof WORKER_COMMISSION_BPS;
  maintenanceBps: typeof WORKER_MAINTENANCE_BPS;
  /** Gross worker entitlement before deduction: labour + materials payable to the worker. */
  workerGrossUgx: number;
  /** What the worker actually receives: workerGrossUgx - platformFeeUgx. */
  workerEntitlementUgx: number;
  /** The customer's platform fee. Zero by policy, and stated so a receipt can print it. */
  customerPlatformFeeUgx: 0;
}

export function calculateWorkerDeductedQuote(laborUgx: unknown, materialsPayableUgx: unknown): WorkerDeductedQuote {
  if (typeof laborUgx !== "number" || !Number.isSafeInteger(laborUgx) || laborUgx <= 0) {
    throw new Error("Labour must be a positive safe integer in whole UGX.");
  }
  if (typeof materialsPayableUgx !== "number" || !Number.isSafeInteger(materialsPayableUgx) || materialsPayableUgx < 0) {
    throw new Error("Materials payable must be a nonnegative safe integer in whole UGX.");
  }
  if (materialsPayableUgx > Number.MAX_SAFE_INTEGER - laborUgx) {
    throw new Error("Customer total exceeds the safe integer range.");
  }
  // The fee is a percentage of LABOUR. `materialsPayableUgx` is deliberately not read here; a future
  // reader must not "improve" this by folding it into the base.
  const platformFeeUgx = platformFeeFromBps(laborUgx, WORKER_TOTAL_DEDUCTION_BPS);
  const customerTotalUgx = laborUgx + materialsPayableUgx;
  // Split the single rounded total. Commission takes the lower half and maintenance the remainder
  // (D-2026-11-19-3), so the two always reconstruct the total exactly and the odd shilling lands on
  // maintenance.
  const commissionUgx = Math.floor(platformFeeUgx / 2);
  const maintenanceUgx = platformFeeUgx - commissionUgx;
  const workerGrossUgx = customerTotalUgx;
  return {
    policyVersion: WORKER_DEDUCTED_QUOTE_POLICY,
    laborUgx,
    materialsPayableUgx,
    customerTotalUgx,
    platformFeeUgx,
    totalFeeBps: WORKER_TOTAL_DEDUCTION_BPS,
    commissionUgx,
    maintenanceUgx,
    commissionBps: WORKER_COMMISSION_BPS,
    maintenanceBps: WORKER_MAINTENANCE_BPS,
    workerGrossUgx,
    workerEntitlementUgx: workerGrossUgx - platformFeeUgx,
    customerPlatformFeeUgx: 0,
  };
}

/**
 * The policy's own arithmetic, asserted at load time.
 *
 * `WORKER_TOTAL_DEDUCTION_BPS` is the sum of the two components, so this can only fail if someone
 * writes a literal back in. It exists anyway because the failure it prevents is silent: a build where
 * the stated total is 10% but the code deducts 5% would under-charge every worker by half and every
 * existing test would still pass, because they read the same constant they are checking.
 */
export function assertPolicyRatesReconcile(): void {
  if (WORKER_COMMISSION_BPS + WORKER_MAINTENANCE_BPS !== WORKER_TOTAL_DEDUCTION_BPS) {
    throw new Error("Platform policy rates do not reconcile: commission + maintenance != total deduction");
  }
  if (WORKER_TOTAL_DEDUCTION_BPS !== 1_000) {
    throw new Error(`Platform policy changed: total worker deduction is ${WORKER_TOTAL_DEDUCTION_BPS} bps, expected 1000. A rate change is an owner decision and must update D-2026-11-24-48.`);
  }
  // The worked example from the approved policy, executed rather than described. If a future edit
  // changes the arithmetic, this throws at import time in every entry point that uses the module.
  const example = calculateWorkerDeductedQuote(100_000, 0);
  if (
    example.commissionUgx !== 5_000 ||
    example.maintenanceUgx !== 5_000 ||
    example.platformFeeUgx !== 10_000 ||
    example.workerEntitlementUgx !== 90_000 ||
    example.customerTotalUgx !== 100_000 ||
    example.customerPlatformFeeUgx !== 0
  ) {
    throw new Error("Platform policy example failed: 100,000 labour must yield 5,000 + 5,000 fees and 90,000 net");
  }
}

assertPolicyRatesReconcile();

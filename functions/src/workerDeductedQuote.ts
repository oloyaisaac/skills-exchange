/**
 * Draft arithmetic for the owner's worker-deducted platform fee policy.
 *
 * This pure function is NOT connected to job creation, payment authorization, cash fee collection,
 * fee ledgers or payouts. It is not a payment workflow. Only agreed whole-UGX labour and materials
 * payable to the worker belong here; customer-supplied materials must be excluded by the caller.
 * Provider charges, inspections, revisions, disputes and partial refunds are not modeled.
 *
 * The owner chose the recommended total-fee rounding and assigned an odd shilling to maintenance.
 * We interpret the recommended rule as the draft's existing half-up whole-UGX rounding. Compute the
 * combined 10% once, then split it: commission gets the lower half and maintenance gets the rest.
 * This policy identifier does not version or migrate any persisted agreement.
 */
import { legacyPlatformFee } from "./platformFee";

export const WORKER_DEDUCTED_QUOTE_POLICY = "worker-deducted-v1" as const;

export interface WorkerDeductedQuote {
  policyVersion: typeof WORKER_DEDUCTED_QUOTE_POLICY;
  laborUgx: number;
  materialsPayableUgx: number;
  customerTotalUgx: number;
  platformFeeUgx: number;
  commissionUgx: number;
  maintenanceUgx: number;
  workerEntitlementUgx: number;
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
  const platformFeeUgx = legacyPlatformFee(laborUgx);
  const customerTotalUgx = laborUgx + materialsPayableUgx;
  const commissionUgx = Math.floor(platformFeeUgx / 2);
  const maintenanceUgx = platformFeeUgx - commissionUgx;
  return {
    policyVersion: WORKER_DEDUCTED_QUOTE_POLICY,
    laborUgx,
    materialsPayableUgx,
    customerTotalUgx,
    platformFeeUgx,
    commissionUgx,
    maintenanceUgx,
    workerEntitlementUgx: customerTotalUgx - platformFeeUgx,
  };
}

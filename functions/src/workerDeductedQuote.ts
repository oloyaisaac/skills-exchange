/**
 * Draft arithmetic for the owner's worker-deducted platform fee policy.
 *
 * This pure function is NOT connected to job creation, payment authorization, cash fee collection,
 * fee ledgers or payouts. It is not a payment workflow. Only agreed whole-UGX labour and materials
 * payable to the worker belong here; customer-supplied materials must be excluded by the caller.
 * Provider charges, inspections, revisions, disputes and partial refunds are not modeled.
 *
 * Until the owner approves a rounding policy, half-up rounding of the total 10% fee is provisional
 * and mirrors the existing whole-UGX quote convention. No 5%+5% allocation is computed: dividing an
 * odd shilling between those buckets requires a separate accounting decision.
 */
export interface WorkerDeductedQuote {
  laborUgx: number;
  materialsPayableUgx: number;
  customerTotalUgx: number;
  platformFeeUgx: number;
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
  const platformFeeUgx = Math.floor(laborUgx / 10) + (laborUgx % 10 >= 5 ? 1 : 0);
  const customerTotalUgx = laborUgx + materialsPayableUgx;
  return {
    laborUgx,
    materialsPayableUgx,
    customerTotalUgx,
    platformFeeUgx,
    workerEntitlementUgx: customerTotalUgx - platformFeeUgx,
  };
}

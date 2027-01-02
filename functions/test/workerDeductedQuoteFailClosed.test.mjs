// PAY-005 — "Job Payment Fees & Platform Deductions": worker-side 5% commission + 5% app/platform fee,
// conceptually distinct, on agreed labour with materials excluded.
//
// SCOPE AND SAFETY. D-2026-11-24-86 postpones provider APIs, escrow/fund holding, automated collection
// verification, refunds and payouts, and it permits exactly one kind of payment work in the meantime:
// "safe local contract review, documentation or tests that preserve disabled/fail-closed behavior".
// That is the entire scope of this file. It exercises the module's REFUSALS and its arithmetic contract.
// It moves no money, calls no provider, and enables no capability.
//
// `workerDeductedQuote.test.mjs` already executes the approved policy including the owner's worked
// example (100,000 labour -> 5,000 + 5,000, 90,000 net), materials exclusion, half-up-on-total rounding
// and the absence of any customer-fee field. A targeted branch-coverage run showed the fail-closed paths
// of `workerDeductionAtBps` (the stored-record rate path) were the unreached branches, at 77.27% branch
// coverage. This file closes them.
//
// NO PRODUCTION CODE WAS CHANGED FOR THIS FILE.

import test from "node:test";
import assert from "node:assert/strict";

import {
  WORKER_COMMISSION_BPS,
  WORKER_DEDUCTED_FEE_MODEL,
  WORKER_DEDUCTED_QUOTE_POLICY,
  WORKER_MAINTENANCE_BPS,
  WORKER_TOTAL_DEDUCTION_BPS,
  assertPolicyRatesReconcile,
  calculateWorkerDeductedQuote,
  workerDeductionAtBps,
} from "../lib/workerDeductedQuote.js";

// --- the rates themselves -------------------------------------------------------------------------

test("PAY-005: the two 5% charges stay conceptually distinct and sum to the stated 10%", () => {
  assert.equal(WORKER_COMMISSION_BPS, 500);
  assert.equal(WORKER_MAINTENANCE_BPS, 500);
  assert.equal(WORKER_TOTAL_DEDUCTION_BPS, 1_000);
  // Defined as the sum, so the total cannot drift from its parts.
  assert.equal(WORKER_TOTAL_DEDUCTION_BPS, WORKER_COMMISSION_BPS + WORKER_MAINTENANCE_BPS);
  // The quote reports the two charges through two separate fields and two separate recorded rates, so a
  // receipt can name them apart and an owner could change one without the other. Asserting the field
  // pair (rather than the constants, which are equal numerically) is what proves they stay distinct.
  const quote = calculateWorkerDeductedQuote(100_000, 0);
  assert.equal(quote.commissionBps, WORKER_COMMISSION_BPS);
  assert.equal(quote.maintenanceBps, WORKER_MAINTENANCE_BPS);
  assert.equal(typeof quote.commissionUgx, "number");
  assert.equal(typeof quote.maintenanceUgx, "number");
  assert.equal(WORKER_DEDUCTED_QUOTE_POLICY, "worker-deducted-v1");
  // The fee model is recorded because 10% deducted from a worker and a 10% surcharge on a customer are
  // both "1000 bps" and charge different people.
  assert.equal(WORKER_DEDUCTED_FEE_MODEL, "worker_deducted");
});

test("PAY-005: the load-time policy assertion is idempotent and does not throw on the shipped rates", () => {
  // It already ran at import; calling it again must be safe, because every entry point that imports the
  // module depends on it having passed.
  assert.doesNotThrow(() => assertPolicyRatesReconcile());
  assert.doesNotThrow(() => assertPolicyRatesReconcile());
});

// --- the fail-closed paths of the stored-record rate calculation -----------------------------------

test("PAY-005: a stored-record deduction refuses malformed labour rather than clamping it", () => {
  // This is the path a persisted job uses: it passes the rate the job was priced at rather than the
  // current constants, so history is not re-priced. A corrupt labour base must fail where a human sees
  // it — clamping would silently under- or over-charge every worker on that record.
  for (const labour of [0, -1, -100_000, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "100000", null, undefined]) {
    assert.throws(
      () => workerDeductionAtBps(labour, 500, 500),
      /Labour must be a positive safe integer/,
      `labour=${String(labour)}`,
    );
  }
  // The maximum safe integer is accepted: refusing it would break legitimate large jobs.
  assert.doesNotThrow(() => workerDeductionAtBps(Number.MAX_SAFE_INTEGER, 0, 0));
});

test("PAY-005: a stored-record deduction refuses a malformed rate by name", () => {
  // The error names the offending parameter, because a rate is read from a stored record and the
  // message is the only clue to which field was corrupted.
  for (const [field, value] of [
    ["commissionBps", -1],
    ["commissionBps", 1.5],
    ["commissionBps", Number.NaN],
    ["commissionBps", "500"],
    ["commissionBps", null],
    ["maintenanceBps", -1],
    ["maintenanceBps", 1.5],
    ["maintenanceBps", Number.NaN],
    ["maintenanceBps", "500"],
    ["maintenanceBps", null],
  ]) {
    const args = field === "commissionBps" ? [100_000, value, 500] : [100_000, 500, value];
    assert.throws(
      () => workerDeductionAtBps(...args),
      new RegExp(`${field} must be a non-negative whole number of basis points`),
      `${field}=${String(value)}`,
    );
  }
});

test("PAY-005: a stored record claiming to deduct more than 100% of labour is refused, not capped", () => {
  // Above 100% the worker would owe the platform money for working. Capping at 100% would hide a
  // corrupt record behind a payable-looking number, so the module refuses.
  assert.throws(() => workerDeductionAtBps(100_000, 6_000, 5_000), /exceeds 100% of labour/);
  assert.throws(() => workerDeductionAtBps(100_000, 20_000, 0), /exceeds 100% of labour/);
  // Exactly 100% is legal arithmetic (the worker nets zero) and must not be refused.
  const all = workerDeductionAtBps(100_000, 5_000, 5_000);
  assert.equal(all.platformFeeUgx, 100_000);
});

test("PAY-005: the stored-record rate path reproduces the approved 5% + 5% split exactly", () => {
  // The strongest available check that the historical-record path and the current policy agree: feed
  // today's constants through the record path and require the owner's approved example to come out.
  const record = workerDeductionAtBps(100_000, WORKER_COMMISSION_BPS, WORKER_MAINTENANCE_BPS);
  const policy = calculateWorkerDeductedQuote(100_000, 0);

  assert.equal(record.platformFeeUgx, 10_000);
  assert.equal(record.commissionUgx, 5_000);
  assert.equal(record.maintenanceUgx, 5_000);
  // The two paths must not drift: the record path is what re-reads a settled job.
  assert.equal(record.commissionUgx, policy.commissionUgx);
  assert.equal(record.maintenanceUgx, policy.maintenanceUgx);
  assert.equal(record.platformFeeUgx, policy.platformFeeUgx);
  // And the split is exact, not approximately equal.
  assert.equal(record.commissionUgx + record.maintenanceUgx, record.platformFeeUgx);
});

test("PAY-005: a stored-record split is exact for every amount, with the odd shilling to maintenance", () => {
  // Rounding each 5% separately would let the components disagree with the 10% the policy states.
  // Assert the invariant across a range rather than at one example.
  for (let labour = 1; labour <= 400; labour += 1) {
    const split = workerDeductionAtBps(labour, WORKER_COMMISSION_BPS, WORKER_MAINTENANCE_BPS);
    assert.equal(split.commissionUgx + split.maintenanceUgx, split.platformFeeUgx, `labour=${labour}`);
    assert.ok(split.commissionUgx >= 0 && split.maintenanceUgx >= 0, `labour=${labour}`);
    // Half-up on the total, the odd shilling going to maintenance: commission never exceeds maintenance.
    assert.ok(split.commissionUgx <= split.maintenanceUgx, `labour=${labour}`);
    assert.ok(split.maintenanceUgx - split.commissionUgx <= 1, `labour=${labour}`);
  }
});

test("PAY-005: a historical rate is honoured from the record, not re-priced from today's constants", () => {
  // A job priced under a different rate must keep its own rate. Re-deriving from the current constants
  // would re-price history the moment an owner changes a rate.
  const historical = workerDeductionAtBps(100_000, 300, 200);
  assert.equal(historical.platformFeeUgx, 5_000);
  assert.equal(historical.commissionUgx + historical.maintenanceUgx, 5_000);

  const zeroRated = workerDeductionAtBps(100_000, 0, 0);
  assert.deepEqual(zeroRated, { commissionUgx: 0, maintenanceUgx: 0, platformFeeUgx: 0 });
});

// --- the boundary this file must not cross --------------------------------------------------------

test("PAY-005: the quote carries no field a caller could use to claim a customer fee", () => {
  // The customer pays labour + materials and no platform fee. This is asserted on every key so a later
  // "convenience" field cannot reintroduce a customer surcharge through the back door.
  const quote = calculateWorkerDeductedQuote(100_000, 40_000);
  assert.equal(quote.customerPlatformFeeUgx, 0);
  assert.equal(quote.customerTotalUgx, 140_000);
  // Materials are handed to the worker undeducted: the fee is on labour only.
  assert.equal(quote.platformFeeUgx, 10_000);
  assert.equal(quote.workerGrossUgx, 140_000);
  assert.equal(quote.workerEntitlementUgx, 130_000);
  // Exactly two customer-facing fields are permitted: the total they pay and the platform fee, which
  // must be the literal zero. Any third customer field would be a new charge and fails here.
  const customerFields = Object.keys(quote).filter((key) => key.toLowerCase().includes("customer")).sort();
  assert.deepEqual(customerFields, ["customerPlatformFeeUgx", "customerTotalUgx"]);
});

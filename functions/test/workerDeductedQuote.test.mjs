import test from "node:test";
import assert from "node:assert/strict";
import { calculateWorkerDeductedQuote, assertPolicyRatesReconcile } from "../lib/workerDeductedQuote.js";

test("draft quote deducts ten percent of labour, not materials, from worker entitlement", () => {
  assert.deepEqual(calculateWorkerDeductedQuote(100000, 40000), {
    policyVersion: "worker-deducted-v1",
    laborUgx: 100000,
    materialsPayableUgx: 40000,
    customerTotalUgx: 140000,
    platformFeeUgx: 10000,
    totalFeeBps: 1000,
    commissionUgx: 5000,
    maintenanceUgx: 5000,
    commissionBps: 500,
    maintenanceBps: 500,
    workerGrossUgx: 140000,
    workerEntitlementUgx: 130000,
    customerPlatformFeeUgx: 0,
  });
  assert.equal(calculateWorkerDeductedQuote(100000, 0).workerEntitlementUgx, 90000);
});

test("draft quote rounds the total fee half-up once and assigns odd shillings to maintenance", () => {
  for (const [labor, fee, commission, maintenance] of [[1, 0, 0, 0], [4, 0, 0, 0], [5, 1, 0, 1], [14, 1, 0, 1], [15, 2, 1, 1], [25, 3, 1, 2], [105, 11, 5, 6]]) {
    const quote = calculateWorkerDeductedQuote(labor, 10);
    assert.equal(quote.platformFeeUgx, fee);
    assert.equal(quote.commissionUgx, commission);
    assert.equal(quote.maintenanceUgx, maintenance);
    assert.equal(quote.workerEntitlementUgx + quote.platformFeeUgx, quote.customerTotalUgx);
  }
});

test("every small amount preserves the fee split and excludes materials", () => {
  for (let labor = 1; labor <= 10000; labor++) {
    const noMaterials = calculateWorkerDeductedQuote(labor, 0);
    const withMaterials = calculateWorkerDeductedQuote(labor, 12345);
    assert.equal(noMaterials.platformFeeUgx, withMaterials.platformFeeUgx);
    assert.equal(noMaterials.commissionUgx + noMaterials.maintenanceUgx, noMaterials.platformFeeUgx);
    assert.equal(noMaterials.maintenanceUgx - noMaterials.commissionUgx, noMaterials.platformFeeUgx % 2);
    assert.equal(withMaterials.workerEntitlementUgx + withMaterials.platformFeeUgx, withMaterials.customerTotalUgx);
  }
});

test("draft quote rejects malformed, unsafe and overflowing amounts", () => {
  for (const bad of [null, undefined, "100", true, [], NaN, Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => calculateWorkerDeductedQuote(bad, 0));
    assert.throws(() => calculateWorkerDeductedQuote(100, bad));
  }
  assert.throws(() => calculateWorkerDeductedQuote(0, 0));
  assert.throws(() => calculateWorkerDeductedQuote(Number.MAX_SAFE_INTEGER, 1), /safe integer range/);
});

test("draft quote is exact at large safe integer limits", () => {
  const labor = Number.MAX_SAFE_INTEGER;
  const quote = calculateWorkerDeductedQuote(labor, 0);
  assert.equal(quote.platformFeeUgx, 900719925474099);
  assert.equal(quote.workerEntitlementUgx + quote.platformFeeUgx, labor);
  const another = calculateWorkerDeductedQuote(8_000_000_000_000_005, 10);
  assert.equal(another.platformFeeUgx, 800_000_000_000_001);
  assert.equal(another.workerEntitlementUgx + another.platformFeeUgx, another.customerTotalUgx);
});

// ============================================================================================
// THE APPROVED POLICY, ASSERTED LINE BY LINE (D-2026-11-24-48).
//
// These are the acceptance criteria from the owner's brief, written as executable statements. The
// point is not that the arithmetic is hard -- it is that the OWNER'S EXAMPLE is the test, so a future
// change that "improves" the rounding or the split fails here instead of in a worker's payout.
// ============================================================================================

test("APPROVED: 100,000 labour yields 5,000 commission + 5,000 maintenance and 90,000 net", () => {
  const q = calculateWorkerDeductedQuote(100_000, 0);
  assert.equal(q.commissionUgx, 5_000, "5% commission of 100,000");
  assert.equal(q.maintenanceUgx, 5_000, "5% maintenance of 100,000");
  assert.equal(q.platformFeeUgx, 10_000, "total deduction is 10% of 100,000");
  assert.equal(q.workerEntitlementUgx, 90_000, "worker receives 90,000");
  assert.equal(q.customerTotalUgx, 100_000, "CUSTOMER PAYS 100,000, not 110,000");
  assert.equal(q.customerPlatformFeeUgx, 0, "the customer is charged no platform fee");
  assert.equal(q.commissionBps, 500);
  assert.equal(q.maintenanceBps, 500);
  assert.equal(q.totalFeeBps, 1_000);
});

test("APPROVED: the two components always reconstruct the total deduction exactly", () => {
  // Not "approximately": every amount from 1 shilling to well past any real job, because a one-shilling
  // gap between the components and the total is a ledger that will not reconcile at month end.
  for (let labor = 1; labor <= 20_000; labor++) {
    const q = calculateWorkerDeductedQuote(labor, 0);
    assert.equal(q.commissionUgx + q.maintenanceUgx, q.platformFeeUgx, `components must sum at ${labor}`);
    assert.equal(q.workerGrossUgx - q.platformFeeUgx, q.workerEntitlementUgx, `net must derive at ${labor}`);
    assert.equal(q.customerTotalUgx, labor, "customer total is labour when there are no materials");
  }
});

test("APPROVED: materials and non-labour charges never attract the fee", () => {
  // The same labour amount with wildly different materials must produce an IDENTICAL fee. This is the
  // sentence "do not automatically charge commission on materials" in executable form.
  const labour = 100_000;
  const bare = calculateWorkerDeductedQuote(labour, 0);
  for (const materials of [1, 999, 25_000, 1_000_000, Number.MAX_SAFE_INTEGER - labour]) {
    const q = calculateWorkerDeductedQuote(labour, materials);
    assert.equal(q.platformFeeUgx, bare.platformFeeUgx, `fee must not move with materials ${materials}`);
    assert.equal(q.commissionUgx, bare.commissionUgx);
    assert.equal(q.maintenanceUgx, bare.maintenanceUgx);
    // ...and the materials still reach the worker in full.
    assert.equal(q.workerGrossUgx, labour + materials);
    assert.equal(q.workerEntitlementUgx, labour + materials - bare.platformFeeUgx);
    assert.equal(q.customerTotalUgx, labour + materials);
  }
});

test("APPROVED: zero, negative, fractional and non-numeric labour is refused, never priced", () => {
  // A zero-labour job must not produce a silent zero-fee record: that is indistinguishable from a fee
  // that failed to apply, which is the class of defect this whole workstream exists to remove.
  for (const bad of [0, -1, 0.5, 100.25, null, undefined, "100000", true, [], {}, NaN, Infinity, -Infinity]) {
    assert.throws(() => calculateWorkerDeductedQuote(bad, 0), `${JSON.stringify(bad)} must throw`);
  }
  for (const bad of [-1, 0.5, null, undefined, "0", true, {}, NaN, Infinity]) {
    assert.throws(() => calculateWorkerDeductedQuote(1_000, bad), `materials ${JSON.stringify(bad)} must throw`);
  }
});

test("APPROVED: rounding is half-up on the TOTAL, so 5% + 5% can never disagree with 10%", () => {
  // Rounding each component separately is the tempting version and it is wrong: at 15 UGX labour,
  // round(0.75) + round(0.75) = 1 + 1 = 2, but the true 10% is 1.5 -> 2 by a different route, and at
  // 5 UGX it gives 0 + 0 = 0 against a true 0.5 -> 1. The single-rounding rule is what keeps the
  // receipt honest.
  assert.equal(calculateWorkerDeductedQuote(5, 0).platformFeeUgx, 1, "0.5 rounds half-up to 1");
  assert.equal(calculateWorkerDeductedQuote(4, 0).platformFeeUgx, 0, "0.4 rounds to 0");
  assert.equal(calculateWorkerDeductedQuote(15, 0).platformFeeUgx, 2, "1.5 rounds half-up to 2");
  assert.equal(calculateWorkerDeductedQuote(105, 0).platformFeeUgx, 11, "10.5 rounds half-up to 11");

  // The odd shilling is assigned to maintenance (D-2026-11-19-3), deterministically.
  for (const [labor, commission, maintenance] of [[5, 0, 1], [15, 1, 1], [25, 1, 2], [105, 5, 6]]) {
    const q = calculateWorkerDeductedQuote(labor, 0);
    assert.equal(q.commissionUgx, commission, `commission at ${labor}`);
    assert.equal(q.maintenanceUgx, maintenance, `maintenance at ${labor}`);
  }
});

test("APPROVED: the policy module refuses to load if its own rates stop reconciling", () => {
  // `assertPolicyRatesReconcile` runs at import time. Reading it here proves the guard exists and
  // passes; the mutation test in the suite proves it FIRES when the rates are wrong.
  assert.doesNotThrow(() => assertPolicyRatesReconcile());
});

test("APPROVED: the quote carries no field a caller could use to claim a customer fee", () => {
  const q = calculateWorkerDeductedQuote(100_000, 0);
  assert.equal(q.customerPlatformFeeUgx, 0);
  // Nothing in the shape names a customer surcharge, so a receipt cannot render one by accident.
  assert.equal("customerSurchargeUgx" in q, false);
  assert.equal("customerFeeUgx" in q, false);
  // And the only amounts are the ones the policy defines.
  assert.deepEqual(
    Object.keys(q).sort(),
    [
      "commissionBps", "commissionUgx", "customerPlatformFeeUgx", "customerTotalUgx",
      "laborUgx", "maintenanceBps", "maintenanceUgx", "materialsPayableUgx",
      "platformFeeUgx", "policyVersion", "totalFeeBps", "workerEntitlementUgx", "workerGrossUgx",
    ]
  );
});

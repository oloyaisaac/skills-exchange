import test from "node:test";
import assert from "node:assert/strict";
import { calculateWorkerDeductedQuote } from "../lib/workerDeductedQuote.js";

test("draft quote deducts ten percent of labour, not materials, from worker entitlement", () => {
  assert.deepEqual(calculateWorkerDeductedQuote(100000, 40000), {
    policyVersion: "worker-deducted-v1",
    laborUgx: 100000,
    materialsPayableUgx: 40000,
    customerTotalUgx: 140000,
    platformFeeUgx: 10000,
    commissionUgx: 5000,
    maintenanceUgx: 5000,
    workerEntitlementUgx: 130000,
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

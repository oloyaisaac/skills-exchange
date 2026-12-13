/**
 * GAP-026 / D-2026-11-24-48: the authoritative server price, under the APPROVED worker-only policy.
 *
 * Until this callable existed, nothing on the server priced a job. The Android client computed the
 * fee in `JobMoney.kt` and the backend only validated the stored result, so the number the customer
 * was charged originated on the device.
 *
 * These tests assert the owner's policy directly: the WORKER pays 5% + 5% of LABOUR, the CUSTOMER
 * pays labour + materials and no platform fee, and nothing the caller sends can change either.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const USER = { auth: { uid: "resident_1", token: { uid: "resident_1" } } };

async function quote(caller, data) {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  return lib.priceJobQuote.run(data, caller);
}

const refused = (promise) => promise.then(() => null, (error) => error);

test("priceJobQuote: 100,000 labour yields the approved policy's worked example exactly", async () => {
  const result = await quote(USER, { laborTotal: 100_000, materialsSubtotal: 0 });
  assert.deepEqual(result, {
    policyVersion: "worker-deducted-v1",
    laborAmount: 100_000,
    materialsAmount: 0,
    customerTotal: 100_000,
    customerPlatformFee: 0,
    commissionBps: 500,
    maintenanceBps: 500,
    totalFeeBps: 1_000,
    commissionAmount: 5_000,
    maintenanceAmount: 5_000,
    totalWorkerDeduction: 10_000,
    workerGrossEarnings: 100_000,
    workerNetEarnings: 90_000,
  });
});

test("priceJobQuote: the CUSTOMER pays no surcharge -- 100,000 is 100,000, not 110,000", async () => {
  const result = await quote(USER, { laborTotal: 100_000, materialsSubtotal: 0 });
  assert.equal(result.customerTotal, 100_000);
  assert.equal(result.customerPlatformFee, 0);
  // The old model's total was labour + materials + fee. Asserting the absence explicitly, because a
  // silent return to it would still satisfy `customerTotal === labour` whenever materials are zero.
  assert.notEqual(result.customerTotal, 110_000);
  assert.equal(result.customerTotal, result.laborAmount + result.materialsAmount);
});

test("priceJobQuote: materials reach the worker in full and are never charged commission", async () => {
  const result = await quote(USER, { laborTotal: 100_000, materialsSubtotal: 40_000 });
  assert.equal(result.customerTotal, 140_000, "customer pays labour + materials");
  assert.equal(result.customerPlatformFee, 0);
  assert.equal(result.commissionAmount, 5_000, "commission is 5% of LABOUR only");
  assert.equal(result.maintenanceAmount, 5_000, "maintenance is 5% of LABOUR only");
  assert.equal(result.totalWorkerDeduction, 10_000);
  assert.equal(result.workerGrossEarnings, 140_000);
  assert.equal(result.workerNetEarnings, 130_000, "materials pass through undeducted");
});

test("priceJobQuote: every caller-supplied financial value is IGNORED", async () => {
  // The point of a server price. Each of these is a field a client could send hoping the server trusts
  // it; none may move a shilling.
  const hostile = {
    laborTotal: 100_000,
    materialsSubtotal: 0,
    commissionBps: 0,
    maintenanceBps: 0,
    totalFeeBps: 0,
    commissionAmount: 0,
    maintenanceAmount: 0,
    totalWorkerDeduction: 0,
    workerNetEarnings: 100_000,
    customerPlatformFee: 10_000,
    customerTotal: 110_000,
    policyVersion: "made-up-0pct",
    platformFee: 0,
    platformFeeBps: 0,
  };
  const result = await quote(USER, hostile);
  assert.equal(result.commissionAmount, 5_000);
  assert.equal(result.maintenanceAmount, 5_000);
  assert.equal(result.totalWorkerDeduction, 10_000);
  assert.equal(result.workerNetEarnings, 90_000);
  assert.equal(result.customerTotal, 100_000);
  assert.equal(result.customerPlatformFee, 0);
  assert.equal(result.policyVersion, "worker-deducted-v1");
});

test("priceJobQuote: half-up rounding, and the components always reconstruct the total", async () => {
  for (const [labour, fee, commission, maintenance, net] of [
    [5, 1, 0, 1, 4],
    [15, 2, 1, 1, 13],
    [105, 11, 5, 6, 94],
    [1, 0, 0, 0, 1],
  ]) {
    const result = await quote(USER, { laborTotal: labour, materialsSubtotal: 0 });
    assert.equal(result.totalWorkerDeduction, fee, `total at ${labour}`);
    assert.equal(result.commissionAmount, commission, `commission at ${labour}`);
    assert.equal(result.maintenanceAmount, maintenance, `maintenance at ${labour}`);
    assert.equal(result.workerNetEarnings, net, `net at ${labour}`);
    assert.equal(result.commissionAmount + result.maintenanceAmount, result.totalWorkerDeduction);
  }
});

test("priceJobQuote: zero, negative, fractional, string and unsafe amounts are refused", async () => {
  for (const data of [
    { laborTotal: 0 },
    { laborTotal: -100 },
    { laborTotal: 1_000.5 },
    { laborTotal: "1000" },
    {},
    { laborTotal: null },
    { laborTotal: 100, materialsSubtotal: -1 },
    { laborTotal: 100, materialsSubtotal: 0.5 },
    { laborTotal: 100, materialsSubtotal: "0" },
    // Overflow is only an error when the CUSTOMER TOTAL leaves the safe range: labour alone at
    // MAX_SAFE_INTEGER is a valid (if absurd) amount, so the hostile case needs materials to push it
    // over. My first version listed MAX_SAFE_INTEGER on its own and failed for the right reason --
    // the code was correct and the test case was wrong.
    { laborTotal: Number.MAX_SAFE_INTEGER, materialsSubtotal: 1 },
  ]) {
    const error = await refused(quote(USER, data));
    assert.ok(error, `${JSON.stringify(data)} must be refused`);
    assert.match(errorCodeAndDetails(error).code, /invalid-argument/);
  }
});

test("priceJobQuote: an unauthenticated caller is refused", async () => {
  const error = await refused(quote({ auth: undefined }, { laborTotal: 100_000 }));
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /unauthenticated/);
});

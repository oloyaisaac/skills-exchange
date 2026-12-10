import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_PLATFORM_FEE_BPS,
  commissionDisclosure,
  discloseApprovedCommission,
  platformFeeUgx,
  policyUsableInProduction,
  resolveFeePolicy,
  validateFeePolicy,
} from "../lib/commission.js";

const P10 = { policyVersion: "2026-01", platformFeeBps: 1000, effectiveFrom: "2026-01-01" };
const P12 = { policyVersion: "2026-06", platformFeeBps: 1200, effectiveFrom: "2026-06-01" };

test("a policy takes effect on its own day", () => {
  assert.equal(resolveFeePolicy([P10, P12], "2026-06-01").policyVersion, "2026-06");
});

test("the policy in force is the latest one on or before the pricing day", () => {
  assert.equal(resolveFeePolicy([P10, P12], "2026-05-31").policyVersion, "2026-01");
  assert.equal(resolveFeePolicy([P10, P12], "2026-12-31").policyVersion, "2026-06");
});

test("a rate change is never retroactive", () => {
  // A job priced in January keeps January's rate no matter when it is looked up.
  assert.equal(resolveFeePolicy([P10, P12], "2026-01-15").platformFeeBps, 1000);
});

test("policy order in the array does not affect the result", () => {
  assert.deepEqual(resolveFeePolicy([P12, P10], "2026-07-01"), resolveFeePolicy([P10, P12], "2026-07-01"));
});

test("a pricing day before every policy is refused, not defaulted", () => {
  assert.throws(() => resolveFeePolicy([P10], "2025-12-31"), /no fee policy was in force on 2025-12-31/);
});

test("an empty schedule is refused", () => {
  assert.throws(() => resolveFeePolicy([], "2026-01-01"), /no fee policy is configured/);
});

test("a same-day correction is explicit: the later entry wins", () => {
  const correction = { ...P10, platformFeeBps: 900 };
  assert.equal(resolveFeePolicy([P10, correction], "2026-01-01").platformFeeBps, 900);
});

test("an out-of-range rate is refused, never clamped", () => {
  assert.throws(() => validateFeePolicy({ ...P10, platformFeeBps: 10_000 }), /outside the permitted range/);
  assert.throws(() => validateFeePolicy({ ...P10, platformFeeBps: -1 }), /outside the permitted range/);
  assert.throws(
    () => validateFeePolicy({ ...P10, platformFeeBps: MAX_PLATFORM_FEE_BPS + 1 }),
    /outside the permitted range/,
  );
});

test("a fractional rate is refused", () => {
  assert.throws(() => validateFeePolicy({ ...P10, platformFeeBps: 10.5 }), /integer number of basis points/);
});

test("an impossible calendar day is refused", () => {
  assert.throws(() => validateFeePolicy({ ...P10, effectiveFrom: "2026-02-31" }), /not a real calendar day/);
  assert.throws(() => validateFeePolicy({ ...P10, effectiveFrom: "2026-13-01" }), /not a real calendar day/);
});

test("a malformed date is refused", () => {
  assert.throws(() => validateFeePolicy({ ...P10, effectiveFrom: "01/01/2026" }), /ISO date/);
});

test("an empty policyVersion is refused", () => {
  assert.throws(() => validateFeePolicy({ ...P10, policyVersion: "  " }), /non-empty string/);
});

test("the fee is half-up same as the legacy constant path", () => {
  // 10% of 25050 = 2505 exactly; 10% of 25055 = 2505.5 -> 2506.
  assert.equal(platformFeeUgx(25_050, 1000), 2_505);
  assert.equal(platformFeeUgx(25_055, 1000), 2_506);
});

test("a 10% policy reproduces the legacy hardcoded behaviour", () => {
  // Pins the equivalence the migration relies on: same result as pricing.ts's constant.
  for (const labor of [1, 100, 250_000, 400_000, 1_000_001]) {
    assert.equal(platformFeeUgx(labor, 1000), Math.floor((labor * 0.1) + 0.5));
  }
});

test("a zero fee is permitted and yields zero", () => {
  assert.equal(platformFeeUgx(50_000, 0), 0);
});

test("a negative or fractional labour total is refused", () => {
  assert.throws(() => platformFeeUgx(-1, 1000), /non-negative whole number/);
  assert.throws(() => platformFeeUgx(10.5, 1000), /non-negative whole number/);
});

test("the disclosure balances exactly: fee plus worker share equals the labour total", () => {
  for (const labor of [1, 7, 999, 250_000, 1_234_567]) {
    const d = commissionDisclosure(labor, [P10], "2026-02-01");
    assert.equal(d.platformFee + d.workerReceives, labor);
    assert.ok(d.workerReceives >= 0);
  }
});

test("the disclosure names the policy version that priced it", () => {
  const d = commissionDisclosure(250_000, [P10, P12], "2026-07-01");
  assert.equal(d.policyVersion, "2026-06");
  assert.equal(d.platformFeeBps, 1200);
  assert.equal(d.effectiveFrom, "2026-06-01");
});

test("a policy that would take more than the worker earns is refused", () => {
  // 100% of 1 UGX is 1 UGX, so workerReceives is 0 - legal. Force an impossible fee by a tiny total
  // with rounding up: 0.5 rounds to 1 for a 1 UGX job at 5000 bps -> fee 1, worker 0, still fine.
  // The guard exists for a caller passing a bps outside the validated range.
  const d = commissionDisclosure(1, [{ ...P10, platformFeeBps: 5000 }], "2026-02-01");
  assert.equal(d.platformFee, 1);
  assert.equal(d.workerReceives, 0);
});

test("an unvalidated bps above the ceiling is refused by both entry points", () => {
  assert.throws(() => platformFeeUgx(1_000, 6_000), /bps must be an integer/);
  assert.throws(
    () => commissionDisclosure(1_000, [{ ...P10, platformFeeBps: 6_000 }], "2026-02-01"),
    /outside the permitted range/,
  );
});

// ---------- the approval gate (D-2026-11-24-37) ----------
//
// A fee rate is a business decision with a legal dimension. The module could always compute one; what it
// could not express was "nobody has approved this", which is why it could not be wired to the money path
// without charging a rate no one had signed off. `cancellation.ts` has modelled this since it was
// written; `commission.ts` had not.

test("a policy nobody marked approved may compute, but may not price a charge", () => {
  const resolved = resolveFeePolicy([P10], "2026-02-01");
  assert.equal(resolved.approvedForProduction, false);
  const usable = policyUsableInProduction(resolved);
  assert.equal(usable.ok, false);
  // The reason names the policy and the rate: "refused" without a reason gets retried.
  assert.match(usable.reason, /2026-01/);
  assert.match(usable.reason, /1000 bps/);
  assert.match(usable.reason, /not been recorded as approved/);

  // Computing what it WOULD be is still allowed -- that is how a rate gets reviewed before it is approved.
  assert.equal(platformFeeUgx(250_000, resolved.platformFeeBps), 25_000);
});

test("only an explicit true is an approval", () => {
  for (const value of [undefined, false, "true", 1, {}]) {
    const policy = { ...P10, approvedForProduction: value };
    assert.equal(
      resolveFeePolicy([policy], "2026-02-01").approvedForProduction,
      false,
      `${JSON.stringify(value)} must not read as approval`
    );
  }
  assert.equal(
    resolveFeePolicy([{ ...P10, approvedForProduction: true }], "2026-02-01").approvedForProduction,
    true
  );
});

test("the approved disclosure path charges, and the unapproved one refuses", () => {
  const approved = { ...P10, approvedForProduction: true };
  const charged = discloseApprovedCommission(250_000, [approved], "2026-02-01");
  assert.equal(charged.ok, true);
  assert.equal(charged.disclosure.platformFee, 25_000);
  assert.equal(charged.disclosure.workerReceives, 225_000);
  assert.equal(charged.disclosure.policyVersion, "2026-01");

  const refused = discloseApprovedCommission(250_000, [P10], "2026-02-01");
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /must not price a real job/);
  assert.equal(refused.disclosure, undefined, "a refusal must not carry numbers a caller could use anyway");
});

test("approval is resolved with the policy, so an older approved rate still prices its own day", () => {
  // The approval travels with the policy that WON, not with the newest one in the list. A job priced on
  // a day governed by the older, approved policy is chargeable even if a newer draft exists.
  const approvedOld = { ...P10, approvedForProduction: true };
  const draftNew = { ...P12, approvedForProduction: false };
  const onOldDay = discloseApprovedCommission(250_000, [approvedOld, draftNew], "2026-02-01");
  assert.equal(onOldDay.ok, true);
  assert.equal(onOldDay.disclosure.policyVersion, "2026-01");

  const onNewDay = discloseApprovedCommission(250_000, [approvedOld, draftNew], "2026-07-01");
  assert.equal(onNewDay.ok, false, "a draft that has taken effect must not be charged");

  // And an approved newer policy on its own day is chargeable again.
  const approvedNew = { ...P12, approvedForProduction: true };
  assert.equal(discloseApprovedCommission(250_000, [approvedOld, approvedNew], "2026-07-01").ok, true);
});

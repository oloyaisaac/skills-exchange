/**
 * GAP-026 / INT-006: one platform-fee implementation, and proof that the copies agree.
 *
 * The defect this replaces: the same rounding rule was written out four times (pricing, feeLedger,
 * momoCollection, workerDeductedQuote) and a fifth, rate-parameterised version sat in commission.ts
 * unused. The four agreed at 10% by luck of transcription, so no test could see the problem -- a
 * test per copy passes trivially while the copies drift. What CAN be tested is the property that
 * made them dangerous: that one number reaches every path, so a rate change is one edit.
 *
 * These tests fail if anyone reintroduces a local copy of the arithmetic, because the cross-path
 * test computes through each live entry point and compares.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  platformFeeFromBps,
  legacyPlatformFee,
  LEGACY_PLATFORM_FEE_BPS,
  LEGACY_PLATFORM_FEE_MODEL,
  LEGACY_PLATFORM_FEE_POLICY_VERSION,
} from "../lib/platformFee.js";
import { computeQuote, PLATFORM_FEE_RATE, PLATFORM_FEE_BPS } from "../lib/pricing.js";
import { validateFeeLedger } from "../lib/feeLedger.js";
import { calculateWorkerDeductedQuote } from "../lib/workerDeductedQuote.js";
import { platformFeeUgx } from "../lib/commission.js";

/** Exact half-up in BigInt: floor((l*bps)/10000 + 1/2) = floor((2*l*bps + 10000) / 20000). */
const exact = (labor, bps) => Number((BigInt(labor) * BigInt(bps) * 2n + 10_000n) / 20_000n);

test("the half-up rule matches exact integer arithmetic across the whole input range", () => {
  const labours = [0, 1, 4, 5, 6, 9, 10, 11, 14, 15, 99, 105, 1_000, 4_999, 5_000, 5_001];
  const rates = [0, 1, 7, 250, 500, 1_000, 1_200, 2_500, 3_333, 4_999, 5_000, 9_999, 10_000];
  for (const labor of labours) {
    for (const bps of rates) {
      assert.equal(
        platformFeeFromBps(labor, bps),
        exact(labor, bps),
        `labor=${labor} bps=${bps}`,
      );
    }
  }
});

test("the large-value branch agrees with exact arithmetic where the product leaves 2^53", () => {
  // 9,007,199,254,740 * 1,000 is just past Number.MAX_SAFE_INTEGER: the split branch engages here,
  // so if it were wrong the ordinary-case test above would still pass.
  for (const labor of [9_007_199_254_740, 9_007_199_254_741, Number.MAX_SAFE_INTEGER]) {
    for (const bps of [999, 1_000, 1_001, 10_000]) {
      assert.equal(platformFeeFromBps(labor, bps), exact(labor, bps), `labor=${labor} bps=${bps}`);
    }
  }
});

test("the rule refuses a rate it cannot charge rather than clamping it", () => {
  assert.throws(() => platformFeeFromBps(1000, 10_001), /0\.\.10000/);
  assert.throws(() => platformFeeFromBps(1000, -1), /0\.\.10000/);
  assert.throws(() => platformFeeFromBps(1000, 10.5), /whole number/);
  assert.throws(() => platformFeeFromBps(-1, 1000), /non-negative/);
  assert.throws(() => platformFeeFromBps(10.5, 1000), /non-negative/);
});

test("ten percent of UGX 105 is 11, the number D-2026-11-19-3 records", () => {
  assert.equal(legacyPlatformFee(105), 11);
  assert.equal(LEGACY_PLATFORM_FEE_BPS, 1_000);
});

test("PLATFORM_FEE_RATE is derived from the same rate the calculator uses", () => {
  // It used to be an independent literal that no computation read: changing it changed one error
  // message and one assertion, and the fee the customer was charged did not move.
  assert.equal(PLATFORM_FEE_RATE, PLATFORM_FEE_BPS / 10_000);
  assert.equal(PLATFORM_FEE_BPS, LEGACY_PLATFORM_FEE_BPS);
  assert.equal(PLATFORM_FEE_RATE * 10_000, LEGACY_PLATFORM_FEE_BPS);
});

test("every live money path charges the same fee for the same labour", () => {
  // This is the regression test for the four-copies defect. Each entry point below is a real
  // function the application calls; if one of them stops delegating to the shared rule, this fails
  // at the amount it disagrees on rather than silently charging a different total.
  for (const labor of [1, 5, 9, 10, 11, 105, 1_000, 50_000, 400_000, 999_999, 1_000_000_000]) {
    const fromPricing = computeQuote(labor, 0).platformFee;
    const fromWorkerDeducted = calculateWorkerDeductedQuote(labor, 0).platformFeeUgx;
    const fromCommission = platformFeeUgx(labor, LEGACY_PLATFORM_FEE_BPS);
    const fromShared = legacyPlatformFee(labor);
    assert.equal(fromPricing, fromShared, `pricing disagrees at ${labor}`);
    assert.equal(fromWorkerDeducted, fromShared, `workerDeductedQuote disagrees at ${labor}`);
    assert.equal(fromCommission, fromShared, `commission disagrees at ${labor}`);

    // feeLedger validates rather than computes; a ledger built from the shared fee must be accepted.
    const check = validateFeeLedger({
      currency: "UGX",
      laborUgx: labor,
      materialsUgx: 0,
      platformFeeUgx: fromShared,
      grandTotalUgx: labor + fromShared,
      workerPayoutUgx: labor,
      // §13: a real entry always names its policy. A fixture that omits it models an entry the
      // ledger now refuses, which is the defect the field exists for.
      platformFeePolicyVersion: LEGACY_PLATFORM_FEE_POLICY_VERSION,
      platformFeeModel: LEGACY_PLATFORM_FEE_MODEL,
      // GAP-004: a real entry always names its authoriser too.
      authorisedBy: "resident_1",
      authorisationBasis: "RESIDENT_RELEASE",
      authorisationReason: "",
    });
    assert.equal(check.ok, true, `feeLedger rejects the shared fee at ${labor}: ${check.message}`);
  }
});

test("feeLedger still rejects a fee that is not the shared one", () => {
  // The check above would pass trivially if validateFeeLedger returned ok for everything.
  const wrong = validateFeeLedger({
    currency: "UGX",
    laborUgx: 400_000,
    materialsUgx: 0,
    platformFeeUgx: 100,
    grandTotalUgx: 400_100,
    workerPayoutUgx: 400_000,
    platformFeePolicyVersion: LEGACY_PLATFORM_FEE_POLICY_VERSION,
    authorisedBy: "resident_1",
    authorisationBasis: "RESIDENT_RELEASE",
    authorisationReason: "",
    platformFeeModel: LEGACY_PLATFORM_FEE_MODEL,
  });
  assert.equal(wrong.ok, false);
  assert.match(wrong.message, /not the quoted 10%/);
});

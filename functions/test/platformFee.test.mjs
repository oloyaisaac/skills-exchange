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
import {
  computeQuote,
  PLATFORM_FEE_RATE,
  PLATFORM_FEE_BPS,
  DEFAULT_FEE_POLICY,
  decideFeeStamp,
} from "../lib/pricing.js";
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
  // The message now names the policy and the two amounts rather than a bare "not the quoted 10%":
  // GAP-026 made the admissible rate a property of the entry, so the refusal has to say WHICH rate
  // it checked and what that rate yields. The assertion still pins that a wrong fee is refused.
  assert.match(wrong.message, /is not 10% of labour 400000 \(expected 40000 under policy "legacy-customer-surcharge-v1"\)/);
});

// ==================== GAP-026: the policy stamp on a new job ====================
// `computeStampedQuote` has existed since REM-099 and no production code called it, so no job ever
// carried a stamp. These cover the decision that gates writing one.

test("a job priced at the legacy rate is stamped with the legacy policy", () => {
  const labor = 100_000;
  const fee = platformFeeFromBps(labor, LEGACY_PLATFORM_FEE_BPS);
  const decision = decideFeeStamp({
    laborTotal: labor,
    materialsSubtotal: 0,
    platformFee: fee,
    grandTotal: labor + fee,
    policy: DEFAULT_FEE_POLICY,
    isDefaultPolicy: true,
  });
  assert.equal(decision.kind, "ALLOW");
  assert.equal(decision.policyVersion, LEGACY_PLATFORM_FEE_POLICY_VERSION);
  assert.equal(decision.platformFeeBps, LEGACY_PLATFORM_FEE_BPS);
});

test("THE ATTACK: a job cannot be stamped at a rate other than the fee it actually charges", () => {
  // The obvious way to reduce a fee: leave the amount alone and label it 0 bps. If that were allowed,
  // `quoteUnderStampedPolicy` would later recompute 0 and refuse the job -- so the platform would
  // record no fee at all, which is worse than the fee being wrong.
  const labor = 100_000;
  const decision = decideFeeStamp({
    laborTotal: labor,
    materialsSubtotal: 0,
    platformFee: platformFeeFromBps(labor, LEGACY_PLATFORM_FEE_BPS),
    grandTotal: labor + platformFeeFromBps(labor, LEGACY_PLATFORM_FEE_BPS),
    policy: { policyVersion: "free-market-v1", platformFeeBps: 0 },
    isDefaultPolicy: true,
  });
  assert.equal(decision.kind, "REFUSE");
  assert.equal(decision.reason, "FEE_MISMATCH");
  // ...and the message names the claimed rate and the amount it would have charged, so an operator
  // reading the log can see what was attempted without re-deriving it.
  assert.match(decision.message, /0 bps/);
  assert.match(decision.message, /10000 is stored/);
});

test("a stamp cannot be attached to figures that do not add up", () => {
  // Stamping a job `validateStoredQuote` would refuse creates a job whose stamp points at a policy
  // that does not describe it. Refusing here means the bad job is never written.
  const decision = decideFeeStamp({
    laborTotal: 100_000,
    materialsSubtotal: 0,
    platformFee: 1,          // not the fee this labour implies
    grandTotal: 100_001,
    policy: DEFAULT_FEE_POLICY,
    isDefaultPolicy: true,
  });
  assert.equal(decision.kind, "REFUSE");
  assert.equal(decision.reason, "FEE_MISMATCH");
});

test("an empty or missing policy version is refused", () => {
  const labor = 100_000;
  const fee = platformFeeFromBps(labor, LEGACY_PLATFORM_FEE_BPS);
  for (const version of ["", "   ", undefined, null, 42]) {
    const decision = decideFeeStamp({
      laborTotal: labor, materialsSubtotal: 0, platformFee: fee, grandTotal: labor + fee,
      policy: { policyVersion: version, platformFeeBps: LEGACY_PLATFORM_FEE_BPS },
      isDefaultPolicy: true,
    });
    assert.equal(decision.kind, "REFUSE", `version=${String(version)} must refuse`);
  }
});

test("an out-of-range basis-point rate is refused, never clamped", () => {
  const labor = 100_000;
  const fee = platformFeeFromBps(labor, LEGACY_PLATFORM_FEE_BPS);
  for (const bps of [-1, 10_001, 1.5, "1000", null]) {
    const decision = decideFeeStamp({
      laborTotal: labor, materialsSubtotal: 0, platformFee: fee, grandTotal: labor + fee,
      policy: { policyVersion: "p", platformFeeBps: bps },
      isDefaultPolicy: true,
    });
    assert.equal(decision.kind, "REFUSE", `bps=${String(bps)} must refuse`);
  }
});

test("a policy row that was never resolved is refused rather than trusted", () => {
  // This module cannot read a stored schedule. A caller claiming "a policy just chose this rate"
  // without resolving one is the exact shape a wiring bug would take, so it is refused.
  const labor = 100_000;
  const fee = platformFeeFromBps(labor, LEGACY_PLATFORM_FEE_BPS);
  const decision = decideFeeStamp({
    laborTotal: labor, materialsSubtotal: 0, platformFee: fee, grandTotal: labor + fee,
    policy: DEFAULT_FEE_POLICY,
    isDefaultPolicy: false,
  });
  assert.equal(decision.kind, "REFUSE");
  assert.equal(decision.reason, "UNKNOWN_POLICY");
});

test("a SMALL job stamps cleanly at the true rate, even though its fee is ambiguous", () => {
  // The first version of this decision derived the rate back out of the stored fee, and that is
  // ambiguous under rounding: 10% of 50 UGX is 5, and so is every rate from 900 to 1099 bps. A scan
  // for "the" rate returns 900 and picks it, then REFUSES a correct 1000-bps stamp -- so no small job
  // could ever have been stamped, which is the opposite of the point.
  //
  // Applying the claimed rate forward is exact: 1000 bps of 50 is 5, so the stamp is accepted, and
  // 900 bps of 50 is also 5, so that is accepted too -- correctly, because the amount charged is
  // genuinely consistent with both. The record states which policy was applied; the amount is the
  // same either way, so nothing is misrepresented.
  const labor = 50;
  const fee = platformFeeFromBps(labor, LEGACY_PLATFORM_FEE_BPS);
  const decision = decideFeeStamp({
    laborTotal: labor,
    materialsSubtotal: 0,
    platformFee: fee,
    grandTotal: labor + fee,
    policy: DEFAULT_FEE_POLICY,
    isDefaultPolicy: true,
  });
  assert.equal(decision.kind, "ALLOW", "a small job must be stampable at its real rate");
  assert.equal(decision.platformFeeBps, LEGACY_PLATFORM_FEE_BPS);
});

test("a rate that does not produce the stored amount is still refused", () => {
  // The forward check is not toothless: 0 bps produces 0, and 0 is not what is stored.
  const labor = 100_000;
  const fee = platformFeeFromBps(labor, LEGACY_PLATFORM_FEE_BPS);
  const decision = decideFeeStamp({
    laborTotal: labor,
    materialsSubtotal: 0,
    platformFee: fee,
    grandTotal: labor + fee,
    policy: { policyVersion: "free-market-v1", platformFeeBps: 0 },
    isDefaultPolicy: true,
  });
  assert.equal(decision.kind, "REFUSE");
  assert.equal(decision.reason, "FEE_MISMATCH");
});

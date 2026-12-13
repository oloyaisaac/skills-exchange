/** REM-029: server-side platform fee and total. */
import test from "node:test";
import assert from "node:assert/strict";
import {
  computeQuote,
  validateStoredQuote,
  computeStampedQuote,
  stampedFeePolicy,
  quoteUnderStampedPolicy,
  PLATFORM_FEE_RATE,
} from "../lib/pricing.js";

test("the platform fee is ten percent of labour and the total includes materials", () => {
  assert.equal(PLATFORM_FEE_RATE, 0.1);
  assert.deepEqual(computeQuote(50000, 15000), {
    laborTotal: 50000,
    materialsSubtotal: 15000,
    platformFee: 5000,
    grandTotal: 70000,
  });
});

test("R05-P2-03: every quote component is a whole shilling", () => {
  const quote = computeQuote(33333, 0);
  assert.deepEqual(quote, {
    laborTotal: 33333,
    materialsSubtotal: 0,
    platformFee: 3333,
    grandTotal: 36666,
  });
  // A tie rounds half-up, exactly like `CurrencyRegion.roundToWholeShillings` on Android.
  const tie = computeQuote(25005, 0);
  assert.equal(tie.platformFee, 2501);
  assert.equal(tie.grandTotal, 27506);
  for (const value of [quote.laborTotal, quote.platformFee, quote.grandTotal]) {
    assert.equal(Number.isInteger(value), true);
  }
});

test("a fractional shilling is refused instead of being collected", () => {
  assert.throws(() => computeQuote(333.33, 0), /whole number of UGX/);
  assert.throws(() => computeQuote(50000, 0.5), /whole number of UGX/);
});

test("a stored quote that matches the server calculation is accepted", () => {
  const quote = computeQuote(50000, 15000);
  assert.equal(validateStoredQuote(quote).ok, true);
});

test("a lowered fee or total is rejected", () => {
  const fee = validateStoredQuote({
    laborTotal: 50000, materialsSubtotal: 15000, platformFee: 1, grandTotal: 70000,
  });
  assert.equal(fee.ok, false);
  assert.match(fee.message, /fee mismatch/i);

  const total = validateStoredQuote({
    laborTotal: 50000, materialsSubtotal: 15000, platformFee: 5000, grandTotal: 1000,
  });
  assert.equal(total.ok, false);
  assert.match(total.message, /total mismatch/i);

});

test("missing quote components never fabricate a fee ledger quote", () => {
  const quote = computeQuote(50000, 15000);
  for (const job of [undefined, {}, ...Object.keys(quote).map(key => {
    const incomplete = { ...quote };
    delete incomplete[key];
    return incomplete;
  }), { ...quote, materialsSubtotal: null }]) {
    const result = validateStoredQuote(job);
    assert.equal(result.ok, false);
    assert.match(result.message, /incomplete.*reconciliation/i);
  }
});

test("stored quote values cannot be manufactured through type coercion", () => {
  const quote = computeQuote(10, 0);
  for (const job of [
    { ...quote, laborTotal: "10" }, { ...quote, materialsSubtotal: false },
    { ...quote, platformFee: true }, { ...quote, grandTotal: "11" },
    { ...quote, materialsSubtotal: [] },
  ]) assert.equal(validateStoredQuote(job).ok, false);
  assert.throws(() => computeQuote("10", 0), /numeric UGX/);
  assert.throws(() => computeQuote(10, null), /numeric UGX/);
});

test("unsafe integer components and overflow totals are rejected", () => {
  assert.throws(() => computeQuote(Number.MAX_SAFE_INTEGER + 1, 0), /safe integer range/);
  assert.throws(() => computeQuote(Number.MAX_SAFE_INTEGER, 0), /safe integer range/);
  assert.deepEqual(computeQuote(25, 0), {
    laborTotal: 25, materialsSubtotal: 0, platformFee: 3, grandTotal: 28,
  });
});

// ---------------------------------------------------------------------------------------------
// REM-099: the stamped rate. Until this, a quote's fee was RE-DERIVED from the constant in force
// today, so changing the rate re-priced every job already sold.
//
// These tests say what the matrix's item 3 asked for ("a stored `policyVersion` on every job so an
// old job keeps its old rate") and what happens at the boundary where a job predates the stamp.
// ---------------------------------------------------------------------------------------------

test("REM-099: a quote stamped at a rate the constant no longer agrees with still validates", () => {
  // THE regression this change exists for, and the fixture has to DIVERGE from the constant to test it.
  //
  // The first version of this test stamped 1000 bps -- the legacy constant itself -- so re-deriving the
  // fee from the constant gave the same answer and the test passed against the broken implementation
  // too. It claimed to be the regression test for a bug it could not see. The probe caught it.
  //
  // A stamp of 1500 bps represents the real scenario exactly: a job was priced at 15%, and the constant
  // in force today is 10%. Under the old code `validateStoredQuote` recomputed at 10%, reported
  // "platformFee mismatch", and `recordPlatformFee` SKIPS a failed validation -- so that fee would
  // silently never be recorded. (The constant is frozen at 10% in this repository, so any stamped rate
  // other than 1000 stands for "the rate moved after this job was sold".)
  const stamped = computeStampedQuote(100_000, 20_000, {
    policyVersion: "commission-2026-01-01",
    platformFeeBps: 1_500,
  });
  assert.equal(stamped.platformFee, 15_000);
  assert.equal(stamped.platformFeePolicyVersion, "commission-2026-01-01");
  assert.equal(stamped.platformFeeBps, 1_500);

  // The stored numbers are accepted because the stamp says which rate produced them: a sale is not
  // re-priced by a policy announced afterwards.
  const check = validateStoredQuote({ ...stamped });
  assert.equal(check.ok, true, check.ok ? "" : check.message);
  assert.equal(check.quote.platformFee, 15_000);
  assert.equal(check.quote.grandTotal, 135_000);
});

test("REM-099: the stamped rate wins over the current constant, not merely tolerated", () => {
  // A stamp of 5% on a job whose fee is 5% must validate even though `computeQuote` would say 10%.
  const fivePercent = computeStampedQuote(100_000, 0, { policyVersion: "commission-low", platformFeeBps: 500 });
  assert.equal(fivePercent.platformFee, 5_000);
  assert.equal(validateStoredQuote({ ...fivePercent }).ok, true);

  // And a job whose fee does NOT match its own stamp is still refused: honouring the stamp is not the
  // same as trusting whatever number is stored.
  const tampered = { ...fivePercent, platformFee: 9_000, grandTotal: 109_000 };
  const check = validateStoredQuote(tampered);
  assert.equal(check.ok, false);
  assert.match(check.message, /fee mismatch/);
});

test("REM-099: an unstamped quote still validates against the legacy constant", () => {
  // Every job created before the stamp existed. Their behaviour must not change, or the migration
  // breaks the things it was meant to protect.
  const legacy = computeQuote(100_000, 20_000);
  assert.equal("platformFeePolicyVersion" in legacy, false);
  const check = validateStoredQuote({ ...legacy });
  assert.equal(check.ok, true);
});

test("REM-099: a stamp with no rate is refused rather than re-derived", () => {
  // The dangerous middle state. Falling back to the current constant here would be exactly the
  // re-pricing the change prevents, and it would look correct in every test written before it.
  const quote = computeQuote(100_000, 0);
  const check = validateStoredQuote({ ...quote, platformFeePolicyVersion: "commission-2027-01-01" });
  assert.equal(check.ok, false);
  assert.match(check.message, /carries no platformFeeBps/);
});

test("REM-099: a corrupt stamp is refused, not ignored", () => {
  const quote = computeQuote(100_000, 0);
  for (const bad of ["", 42, "   "]) {
    const check = validateStoredQuote({ ...quote, platformFeePolicyVersion: bad });
    assert.equal(check.ok, false, `accepted ${JSON.stringify(bad)} as a policy version`);
  }
  for (const bad of [12.5, -1, 10_001, "1000"]) {
    const check = validateStoredQuote({ ...quote, platformFeePolicyVersion: "v", platformFeeBps: bad });
    assert.equal(check.ok, false, `accepted ${JSON.stringify(bad)} as bps`);
  }
});

test("REM-099: stamped and legacy rounding agree at the half-shilling boundary", () => {
  // Two implementations of "compute a fee" that round differently would produce the same number for
  // every test with a round labour total and disagree by a shilling on real ones.
  for (const labor of [1, 3, 5, 15, 25, 999, 100_001, 123_457]) {
    const legacy = computeQuote(labor, 0);
    const stamped = computeStampedQuote(labor, 0, { policyVersion: "legacy", platformFeeBps: 1_000 });
    assert.equal(stamped.platformFee, legacy.platformFee, `labour ${labor}`);
    assert.equal(stamped.grandTotal, legacy.grandTotal, `labour ${labor}`);
  }
});

test("REM-099: a stamped quote refuses a policy with no version or an out-of-range rate", () => {
  assert.throws(() => computeStampedQuote(1000, 0, { policyVersion: "", platformFeeBps: 1000 }), /policy version/);
  assert.throws(() => computeStampedQuote(1000, 0, { policyVersion: "v", platformFeeBps: 10_001 }), /between 0 and 10000/);
  assert.throws(() => computeStampedQuote(1000, 0, { policyVersion: "v", platformFeeBps: 1.5 }), /between 0 and 10000/);
});

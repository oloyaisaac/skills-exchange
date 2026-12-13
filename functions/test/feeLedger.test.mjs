/**
 * R08-P2-05: the platform fee is ledgered and the split must add up.
 *
 * Before this, the fee was computed in the Android client, never written anywhere, and the whole
 * `grandTotal` arrived in one platform account with no record of how much of it was the platform's.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { calculateWorkerDeductedQuote } from "../lib/workerDeductedQuote.js";

import { buildFeeLedger, validateFeeLedger, feeLedgerId, platformRevenueUgx } from "../lib/feeLedger.js";
import { computeQuote } from "../lib/pricing.js";

const QUOTE = computeQuote(120000, 40000); // fee 12000, total 172000

test("fee ledger: one deterministic entry per job", () => {
  const entry = buildFeeLedger({ jobId: "job-1", quote: QUOTE, authorisedBy: "resident_1", now: 1 });
  assert.equal(entry.id, "FEE-job-1");
  assert.equal(feeLedgerId("job-1"), "FEE-job-1");
  assert.equal(entry.currency, "UGX");
  assert.equal(entry.laborUgx, 120000);
  assert.equal(entry.materialsUgx, 40000);
  assert.equal(entry.platformFeeUgx, 12000);
  assert.equal(entry.grandTotalUgx, 172000);
  assert.equal(entry.workerPayoutUgx, 120000, "the worker is paid the labour bucket only");
  assert.equal(entry.payoutId, null);
  assert.equal(entry.collectionTransactionId, null);
});

test("fee ledger: a consistent split validates", () => {
  const entry = buildFeeLedger({ jobId: "job-1", quote: QUOTE, collectionTransactionId: "TXN-1", payoutId: "PAYOUT-1", authorisedBy: "resident_1", now: 1 });
  assert.equal(validateFeeLedger(entry).ok, true);
});

test("fee ledger: a tampered total, fee or payout is rejected", () => {
  const base = buildFeeLedger({ jobId: "job-1", quote: QUOTE, authorisedBy: "resident_1", now: 1 });

  const smuggled = validateFeeLedger({ ...base, grandTotalUgx: base.grandTotalUgx + 1 });
  assert.equal(smuggled.ok, false);
  assert.match(smuggled.message, /does not add up/);

  const cheapFee = validateFeeLedger({ ...base, platformFeeUgx: 1, grandTotalUgx: base.grandTotalUgx - 11999 });
  assert.equal(cheapFee.ok, false);
  assert.match(cheapFee.message, /10%/);

  const overpaidWorker = validateFeeLedger({ ...base, workerPayoutUgx: base.grandTotalUgx });
  assert.equal(overpaidWorker.ok, false);

  const fractional = validateFeeLedger({ ...base, laborUgx: 120000.5 });
  assert.equal(fractional.ok, false);

  const noLabour = validateFeeLedger({ ...buildFeeLedger({ jobId: "j", quote: computeQuote(1, 0), authorisedBy: "resident_1", now: 1 }), laborUgx: 0 });
  assert.equal(noLabour.ok, false);
});

test("fee ledger: rejects negative, unsafe, overflowed and wrong-currency amounts", () => {
  const base = buildFeeLedger({ jobId: "j", quote: QUOTE, authorisedBy: "resident_1", now: 1 });
  for (const bad of [
    { ...base, currency: "USD" },
    { ...base, materialsUgx: -1, grandTotalUgx: base.grandTotalUgx - base.materialsUgx - 1 },
    { ...base, workerPayoutUgx: -1 },
    { ...base, laborUgx: Number.MAX_SAFE_INTEGER + 1 },
    { ...base, materialsUgx: Number.MAX_SAFE_INTEGER },
    { ...base, platformFeeUgx: Infinity },
  ]) assert.equal(validateFeeLedger(bad).ok, false);
});

test("fee ledger: large odd labour uses the same integer rounding as pricing", () => {
  const quote = computeQuote(8_000_000_000_000_005, 0);
  assert.equal(quote.platformFee, 800_000_000_000_001);
  assert.equal(validateFeeLedger(buildFeeLedger({ jobId: "large", quote, authorisedBy: "resident_1", now: 1 })).ok, true);
});

test("fee ledger: platform revenue is the sum of the fee buckets", () => {
  const entries = [
    buildFeeLedger({ jobId: "a", quote: computeQuote(100000, 0), authorisedBy: "resident_1", now: 1 }),
    buildFeeLedger({ jobId: "b", quote: computeQuote(200000, 50000), now: 2 }),
  ];
  assert.equal(platformRevenueUgx(entries), 10000 + 20000);
});

// §13: "every resolved rate carries the policyVersion that produced it, so a receipt can state the
// exact policy a customer agreed to rather than 'the platform fee'."
//
// Nothing recorded this, and the two fee MODELS in this repository differ by 20,000 UGX on a
// 100,000-labour job while both being "10%":
//
//   customer surcharge (what the server authorizes): resident pays 110,000, worker receives 100,000
//   worker deducted   (the owner's stated choice)  : resident pays 100,000, worker receives  90,000
//
// A ledger that records only "1000 bps" cannot tell those apart, which is the whole reason a rate
// change needs the provenance written down BEFORE it happens.

test("fee ledger: every entry names the policy that priced it", () => {
  const entry = buildFeeLedger({ jobId: "p1", quote: computeQuote(100000, 0), authorisedBy: "resident_1", now: 1 });
  assert.equal(entry.platformFeePolicyVersion, "legacy-customer-surcharge-v1");
  assert.equal(entry.platformFeeModel, "customer_surcharge");
  assert.equal(validateFeeLedger(entry).ok, true);
});

test("fee ledger: an entry with no policy is refused, even when the arithmetic is right", () => {
  // The arithmetic being correct is exactly the trap: a surcharge entry and a deduction entry both
  // add up. Only the model distinguishes them.
  const entry = buildFeeLedger({ jobId: "p2", quote: computeQuote(100000, 0), authorisedBy: "resident_1", now: 1 });
  const { platformFeePolicyVersion, ...withoutPolicy } = entry;
  assert.equal(validateFeeLedger(withoutPolicy).ok, false);
  assert.equal(validateFeeLedger({ ...entry, platformFeePolicyVersion: "  " }).ok, false);
});

test("fee ledger: a worker-deducted entry cannot be relabelled as a surcharge", () => {
  // `workerDeductedQuote` is a real, tested policy the owner chose. If somebody wrote its numbers
  // through this builder they would record a worker entitlement of 90,000 while this writer's
  // invariant asserts the worker receives the full labour component -- the entry would claim a model
  // whose arithmetic it does not follow. Refused rather than silently accepted.
  const entry = buildFeeLedger({ jobId: "p3", quote: computeQuote(100000, 0), authorisedBy: "resident_1", now: 1 });
  const check = validateFeeLedger({ ...entry, platformFeeModel: "worker_deducted" });
  assert.equal(check.ok, false);
  assert.match(check.message, /worker-deducted|worker_deducted/i);
});

test("fee ledger: the two models really do differ in who bears the fee", () => {
  // Pinned as a fact rather than a comment, so the size of the decision is visible in the suite. If
  // somebody later wires worker-deducted pricing, this test is what tells them the payout changed.
  const labor = 100000;
  const surcharge = buildFeeLedger({ jobId: "m1", quote: computeQuote(labor, 0), authorisedBy: "resident_1", now: 1 });
  const deducted = calculateWorkerDeductedQuote(labor, 0);

  assert.equal(surcharge.platformFeeUgx, deducted.platformFeeUgx, "the fee itself is the same 10%");
  assert.equal(surcharge.workerPayoutUgx, 100000, "surcharge: worker receives full labour");
  assert.equal(deducted.workerEntitlementUgx, 90000, "deducted: worker receives labour minus fee");
  assert.equal(surcharge.grandTotalUgx, 110000, "surcharge: resident pays labour + fee");
  assert.equal(deducted.customerTotalUgx, 100000, "deducted: resident pays labour only");
});

// ---------------------------------------------------------------------------------------------
// GAP-004: the financial record must name who authorised the movement.
//
// The job document already carried `releasedBy`, but the LEDGER is what a dispute, an audit or a
// reconciliation reads -- and it could say how much moved and under which policy, and not who said
// it could. These tests pin the field and the two bases that must stay distinguishable.
// ---------------------------------------------------------------------------------------------

test("GAP-004: an entry records the authorising actor from the caller's context", () => {
  const entry = buildFeeLedger({ jobId: "j-auth", quote: QUOTE, authorisedBy: "resident_42", now: 1 });
  assert.equal(entry.authorisedBy, "resident_42");
  assert.equal(validateFeeLedger(entry).ok, true);
});

test("GAP-004: an unattributed entry is REJECTED, whatever the arithmetic says", () => {
  // The point of the field is that "it adds up" is not an answer to "who authorised it".
  for (const authorisedBy of ["", "   ", undefined, null, 42]) {
    const entry = { ...buildFeeLedger({ jobId: "j", quote: QUOTE, authorisedBy: "x", now: 1 }), authorisedBy };
    const check = validateFeeLedger(entry);
    assert.equal(check.ok, false, `authorisedBy=${JSON.stringify(authorisedBy)} must be rejected`);
    assert.match(check.message, /who authorised/);
  }
});

test("GAP-004: an evidence override is distinguishable from an ordinary release", () => {
  const ordinary = buildFeeLedger({ jobId: "j", quote: QUOTE, authorisedBy: "resident_1", now: 1 });
  assert.equal(ordinary.authorisationBasis, "RESIDENT_RELEASE");
  assert.equal(ordinary.authorisationReason, "");

  const override = buildFeeLedger({
    jobId: "j",
    quote: QUOTE,
    authorisedBy: "resident_1",
    authorisationBasis: "EVIDENCE_OVERRIDE",
    authorisationReason: "worker's camera was broken, I saw the work myself",
    now: 1,
  });
  assert.equal(validateFeeLedger(override).ok, true);
  assert.equal(override.authorisationBasis, "EVIDENCE_OVERRIDE");
  assert.notEqual(override.authorisationBasis, ordinary.authorisationBasis, "an override must not read as a normal release");
});

test("GAP-004: an override with no reason is rejected -- it is indistinguishable from a lost record", () => {
  const entry = buildFeeLedger({
    jobId: "j",
    quote: QUOTE,
    authorisedBy: "resident_1",
    authorisationBasis: "EVIDENCE_OVERRIDE",
    authorisationReason: "   ",
    now: 1,
  });
  const check = validateFeeLedger(entry);
  assert.equal(check.ok, false);
  assert.match(check.message, /override must record the reason/);
});

test("GAP-004: an unknown authorisation basis is rejected rather than treated as the default", () => {
  const entry = { ...buildFeeLedger({ jobId: "j", quote: QUOTE, authorisedBy: "r", now: 1 }), authorisationBasis: "OPERATOR_OVERRIDE" };
  const check = validateFeeLedger(entry);
  assert.equal(check.ok, false, "a basis this writer does not implement must not silently pass");
  assert.match(check.message, /unknown authorisation basis/);
});

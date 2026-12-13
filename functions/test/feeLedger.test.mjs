/**
 * R08-P2-05: the platform fee is ledgered and the split must add up.
 *
 * Before this, the fee was computed in the Android client, never written anywhere, and the whole
 * `grandTotal` arrived in one platform account with no record of how much of it was the platform's.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { calculateWorkerDeductedQuote } from "../lib/workerDeductedQuote.js";
import { buildFeeLedger, buildWorkerDeductedFeeLedger, validateFeeLedger, feeLedgerId, platformRevenueUgx, platformRevenueByStream } from "../lib/feeLedger.js";
import { computeQuote, computeStampedQuote } from "../lib/pricing.js";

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

// ============================================================================================
// GAP-026 / INT-006: the ledger must record the rate a job was actually charged at.
//
// THE DEFECT THESE PIN. `buildFeeLedger` hardcoded `platformFeePolicyVersion` to the legacy
// version and never carried the quote's rate, and `validateFeeLedger` re-derived the expected fee
// with `legacyPlatformFee` -- the 10% constant. So every entry was checked against 10% no matter
// what rate had priced it, and a job priced under any other policy produced an entry that failed
// validation. `recordPlatformFee` treated a failed validation as `console.warn` + `return`, so the
// platform recorded NO revenue for that job while every test stayed green.
//
// The reproduction, before the fix, on a 100,000-labour job correctly priced at 800 bps:
//   validateStoredQuote -> ok (stamped rates are honoured)
//   validateFeeLedger   -> { ok: false, "Platform fee is not the quoted 10% of labour." }
// ============================================================================================

const ledgerFor = (laborUgx, quote) => buildFeeLedger({
  jobId: "job_gap026",
  quote: { laborTotal: laborUgx, materialsSubtotal: 0, ...quote },
  collectionTransactionId: null,
  payoutId: "payout_1",
  authorisedBy: "admin_1",
  now: 1_700_000_000_000,
});

test("GAP-026: a job priced at a NON-10% rate records its own rate, not the legacy one", () => {
  const quote = computeStampedQuote(100_000, 0, { policyVersion: "owner-8pct-2027", platformFeeBps: 800 });
  assert.equal(quote.platformFee, 8_000);

  const entry = ledgerFor(100_000, quote);
  // The stamp is CARRIED THROUGH, not replaced by the legacy constant.
  assert.equal(entry.platformFeePolicyVersion, "owner-8pct-2027");
  assert.equal(entry.platformFeeBps, 800);
  assert.equal(entry.platformFeeUgx, 8_000);
  assert.deepEqual(validateFeeLedger(entry), { ok: true });
});

test("GAP-026: changing the policy changes the fee the ledger records and validates", () => {
  // The property the story exists for, stated as one test: the SAME labour amount under three
  // policies produces three different recorded fees, each of which validates against its own rate.
  // A ledger that still re-derived 10% would fail the 500 and 800 cases (and, before the fix,
  // accepted only the 1000 one).
  const rates = [500, 800, 1_000, 1_200];
  const fees = rates.map((bps) => {
    const quote = computeStampedQuote(200_000, 0, { policyVersion: `policy-${bps}`, platformFeeBps: bps });
    const entry = ledgerFor(200_000, quote);
    assert.deepEqual(validateFeeLedger(entry), { ok: true }, `policy at ${bps} bps must record cleanly`);
    assert.equal(entry.platformFeePolicyVersion, `policy-${bps}`);
    return entry.platformFeeUgx;
  });
  // 200,000 at 5 / 8 / 10 / 12 per cent exactly -- and strictly increasing, so no rate collapsed
  // onto another.
  assert.deepEqual(fees, [10_000, 16_000, 20_000, 24_000]);
});

test("GAP-026: an entry whose fee does not match its OWN recorded rate is refused", () => {
  const quote = computeStampedQuote(100_000, 0, { policyVersion: "owner-8pct-2027", platformFeeBps: 800 });
  const entry = ledgerFor(100_000, quote);

  // Understated fee. The components must still add up, or the arithmetic check fires first and the
  // rate check is never reached -- so the total is moved with the fee to isolate the rate rule.
  const understated = { ...entry, platformFeeUgx: 5_000, grandTotalUgx: 105_000 };
  const under = validateFeeLedger(understated);
  assert.equal(under.ok, false);
  assert.match(under.message, /is not 8% of labour 100000 \(expected 8000 under policy "owner-8pct-2027"\)/);

  // Overstated, likewise.
  const overstated = { ...entry, platformFeeUgx: 20_000, grandTotalUgx: 120_000 };
  const over = validateFeeLedger(overstated);
  assert.equal(over.ok, false);
  assert.match(over.message, /expected 8000/);
});

test("GAP-026: a non-legacy policy version may not omit its rate", () => {
  // Otherwise a writer could label any fee with any version string and have it accepted because the
  // rate was simply missing -- the exact laundering the old code allowed by defaulting to 10%.
  const entry = ledgerFor(100_000, { platformFee: 8_000, grandTotal: 108_000 });
  const laundered = { ...entry, platformFeePolicyVersion: "made-up-0pct", platformFeeUgx: 0, grandTotalUgx: 100_000 };
  const check = validateFeeLedger(laundered);
  assert.equal(check.ok, false);
  assert.match(check.message, /records no rate/);
});

test("GAP-026: an impossible recorded rate is refused, not coerced", () => {
  const entry = ledgerFor(100_000, computeStampedQuote(100_000, 0, { policyVersion: "p", platformFeeBps: 1_000 }));
  for (const bps of [20_000, -5, 800.5]) {
    const check = validateFeeLedger({ ...entry, platformFeeBps: bps });
    assert.equal(check.ok, false, `${bps} must be refused`);
    assert.match(check.message, /impossible rate/);
  }
});

test("GAP-026: a pre-stamp entry still validates against the legacy rate", () => {
  // Every platform_fees document written before the rate field existed. Their behaviour must not
  // change, or the migration breaks the records it was meant to protect.
  const entry = ledgerFor(100_000, { platformFee: 10_000, grandTotal: 110_000 });
  assert.equal(entry.platformFeePolicyVersion, "legacy-customer-surcharge-v1");
  assert.equal(entry.platformFeeBps, undefined);
  assert.deepEqual(validateFeeLedger(entry), { ok: true });

  // ...and a wrong fee on a pre-stamp entry is still refused, so the fallback is not a hole.
  const wrong = { ...entry, platformFeeUgx: 100, grandTotalUgx: 100_100 };
  assert.equal(validateFeeLedger(wrong).ok, false);
});

// ============================================================================================
// D-2026-11-24-48: the ledger under the APPROVED worker-deducted policy.
//
// The legacy tests above still pass unchanged, which is the point: historical surcharge entries stay
// readable and reconcilable. These cover the model the platform now charges under.
// ============================================================================================

const workerEntry = (laborUgx, materialsUgx = 0) => buildWorkerDeductedFeeLedger({
  jobId: "job_approved",
  quote: calculateWorkerDeductedQuote(laborUgx, materialsUgx),
  authorisedBy: "resident_1",
  now: 1_700_000_000_000,
});

test("APPROVED: a worker-deducted entry records both fees separately and reconciles", () => {
  const entry = workerEntry(100_000);
  assert.equal(entry.laborUgx, 100_000);
  assert.equal(entry.materialsUgx, 0);
  assert.equal(entry.commissionUgx, 5_000, "5% commission recorded on its own");
  assert.equal(entry.maintenanceUgx, 5_000, "5% maintenance recorded on its own");
  assert.equal(entry.platformFeeUgx, 10_000);
  assert.equal(entry.grandTotalUgx, 100_000, "the CUSTOMER paid 100,000, not 110,000");
  assert.equal(entry.workerPayoutUgx, 90_000, "the worker received gross less the fee");
  assert.equal(entry.platformFeeModel, "worker_deducted");
  assert.equal(entry.platformFeeBps, 1_000);
  assert.deepEqual(validateFeeLedger(entry), { ok: true });
});

test("APPROVED: materials pass through to the worker and are never fee-bearing", () => {
  const entry = workerEntry(100_000, 40_000);
  assert.equal(entry.commissionUgx, 5_000);
  assert.equal(entry.maintenanceUgx, 5_000);
  assert.equal(entry.grandTotalUgx, 140_000, "customer pays labour + materials");
  assert.equal(entry.workerPayoutUgx, 130_000, "materials reach the worker undeducted");
  assert.deepEqual(validateFeeLedger(entry), { ok: true });
});

test("APPROVED: an entry that charges the CUSTOMER the fee is refused", () => {
  // The regression that matters most. If a writer ever produces the old surcharged total on a
  // worker-deducted entry, the customer is charged 110,000 AND the worker is deducted 10,000 -- the
  // platform is paid twice. The validator has to refuse that shape, not merely prefer the right one.
  const entry = workerEntry(100_000);
  const surcharged = { ...entry, grandTotalUgx: 110_000 };
  const check = validateFeeLedger(surcharged);
  assert.equal(check.ok, false);
  assert.match(check.message, /never charged the platform fee/);
});

test("APPROVED: a worker payout that ignores the deduction is refused", () => {
  const entry = workerEntry(100_000);
  // Full labour paid to the worker: the platform's revenue never arrives.
  const full = validateFeeLedger({ ...entry, workerPayoutUgx: 100_000 });
  assert.equal(full.ok, false);
  assert.match(full.message, /less the fee/);
  // Net computed off labour only, ignoring materials, is also wrong.
  const materials = workerEntry(100_000, 40_000);
  const forgotMaterials = validateFeeLedger({ ...materials, workerPayoutUgx: 90_000 });
  assert.equal(forgotMaterials.ok, false);
});

test("APPROVED: components that do not reconstruct the fee are refused", () => {
  const entry = workerEntry(100_000);
  for (const broken of [
    { ...entry, commissionUgx: 4_000, maintenanceUgx: 5_000 },
    { ...entry, commissionUgx: -5_000, maintenanceUgx: 15_000 },
    { ...entry, commissionUgx: 5_000, maintenanceUgx: undefined },
    { ...entry, commissionUgx: undefined, maintenanceUgx: 5_000 },
  ]) {
    assert.equal(validateFeeLedger(broken).ok, false, JSON.stringify(broken));
  }
});

test("APPROVED: an unknown model is refused rather than audited by guesswork", () => {
  const entry = workerEntry(100_000);
  const check = validateFeeLedger({ ...entry, platformFeeModel: "someone-elses-model" });
  assert.equal(check.ok, false);
  assert.match(check.message, /unknown pricing model/);
});

test("APPROVED: revenue is reported per stream, and legacy entries are not guessed into one", () => {
  const current = [workerEntry(100_000), workerEntry(200_000)];
  const legacy = ledgerFor(100_000, { platformFee: 10_000, grandTotal: 110_000 });
  const totals = platformRevenueByStream([...current, legacy]);
  assert.equal(totals.commissionUgx, 5_000 + 10_000);
  assert.equal(totals.maintenanceUgx, 5_000 + 10_000);
  // The legacy entry recorded one undifferentiated fee. Halving it would invent a split that was never
  // decided, so it is reported as unsplit.
  assert.equal(totals.unsplitUgx, 10_000);
  assert.equal(totals.totalUgx, 40_000);
});

test("APPROVED: the same job priced twice yields an identical entry, so a retry cannot double-book", () => {
  // Idempotency at the builder level. The document id is derived from the job, and every field is a
  // pure function of the quote, so two runs produce byte-identical records and the second write is a
  // no-op rather than a second fee.
  const a = workerEntry(100_000, 25_000);
  const b = workerEntry(100_000, 25_000);
  assert.deepEqual(a, b);
  assert.equal(a.id, b.id);
  assert.equal(a.id, "FEE-job_approved");
});

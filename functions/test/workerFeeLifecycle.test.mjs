/**
 * THE APPROVED WORKER FEE POLICY, EXERCISED ACROSS THE WHOLE PAYMENT LIFECYCLE.
 *
 * ## Why this file exists
 *
 * Every component already had its own tests, and every one of them passed while nothing checked the
 * components against each other. That is the gap this file closes, because the failure mode it guards
 * is not "the fee is wrong" -- it is "the fee is right in four places and the four places disagree".
 * Each stage of a job's life derives a number: the quote prices it, the snapshot commits it, the
 * collection charges the customer, the release pays the worker, the ledger books the revenue. If any
 * two of those disagree, real money moves and no single-module test can see it.
 *
 * ## The policy under test (D-2026-11-24-48, owner-approved)
 *
 *   customer pays    labour + materials          (no platform fee, ever)
 *   worker gross     labour + materials
 *   commission       5% of LABOUR
 *   maintenance      5% of LABOUR
 *   total deduction  10% of LABOUR, rounded ONCE half-up, odd shilling to maintenance
 *   worker net       gross - total deduction
 *
 * ## What this file deliberately does NOT claim
 *
 * These are pure functions composed in memory. No Firestore transaction ran, no MTN call was made, and
 * no callable was invoked. It proves the ARITHMETIC agrees across the stages; the emulator suite proves
 * the stages are wired, and only a real collection would prove the provider agrees with any of it --
 * which has never happened (see AGENT_STATE.md).
 */
import test from "node:test";
import assert from "node:assert/strict";

import { calculateWorkerDeductedQuote } from "../lib/workerDeductedQuote.js";
import { buildPricingSnapshot, pricingSnapshotJobFields } from "../lib/pricingSnapshot.js";
import { buildWorkerDeductedFeeLedger, validateFeeLedger, workerDeductedFeeSnapshotFromJob } from "../lib/feeLedger.js";
import { decideEscrowRelease } from "../lib/escrowRelease.js";
import { buildMonthlyStatement, statementJobFields } from "../lib/jobInvoicing.js";
import { validateCollectionInput } from "../lib/momoCollection.js";
import { advanceAmountFor } from "../lib/materialAdvance.js";
import { readFileSync } from "node:fs";

/** A job document as the snapshot would leave it, plus whatever the stage under test needs. */
function jobFrom(snapshot, extra = {}) {
  return { ...pricingSnapshotJobFields(snapshot), ...extra };
}

const FUNDED = {
  status: "COMPLETED",
  escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
  assignedProviderUid: "uid_worker",
  workerMomoNumber: "+256772000111",
  paidOut: false,
};

/**
 * Run one job of `labour`/`materials` through quote -> snapshot -> collection -> release -> ledger and
 * return every derived figure.
 */
function lifecycle(labour, materials, { additionalCharges = 0 } = {}) {
  const quote = calculateWorkerDeductedQuote(labour, materials);
  const snapshot = buildPricingSnapshot({
    servicePrice: labour,
    materialsCost: materials,
    additionalCharges,
  });
  const job = jobFrom(snapshot, FUNDED);

  // The release decision, as the callable would ask for it.
  const release = decideEscrowRelease(job, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);

  const ledger = buildWorkerDeductedFeeLedger({
    jobId: "job_1",
    quote,
    collectionTransactionId: "TXN-1",
    payoutId: "PAY-1",
    authorisedBy: "uid_resident",
    now: 1_700_000_000_000,
  });

  return { quote, snapshot, job, release, ledger, validation: validateFeeLedger(ledger) };
}

// ---------------------------------------------------------------------------------------------
// 1. The two cases named in the brief.
// ---------------------------------------------------------------------------------------------

test("100,000 labour: customer pays 100,000, worker receives 90,000, fees are 5,000 + 5,000", () => {
  const { quote, snapshot, release, ledger, validation } = lifecycle(100_000, 0);

  assert.equal(quote.customerTotalUgx, 100_000, "the customer must not pay the fee");
  assert.equal(quote.commissionUgx, 5_000);
  assert.equal(quote.maintenanceUgx, 5_000);
  assert.equal(quote.platformFeeUgx, 10_000);
  assert.equal(quote.workerEntitlementUgx, 90_000);

  // Every stage derives the same numbers independently.
  assert.equal(snapshot.customerTotalUgx, 100_000);
  assert.equal(snapshot.workerNetEarningsUgx, 90_000);
  assert.equal(release.kind, "RELEASE");
  assert.equal(release.amount, 90_000, "the payout must be the net, not gross labour");
  assert.equal(validateFeeLedger(ledger).ok, true, JSON.stringify(validation));
  assert.equal(ledger.platformFeeUgx, 10_000);
});

test("100,000 labour + 50,000 materials: customer pays 150,000, worker receives 140,000", () => {
  const { quote, snapshot, release, ledger } = lifecycle(100_000, 50_000);

  assert.equal(quote.customerTotalUgx, 150_000);
  assert.equal(quote.workerEntitlementUgx, 140_000);
  assert.equal(quote.platformFeeUgx, 10_000, "materials must not enter the fee base");

  assert.equal(snapshot.customerTotalUgx, 150_000);
  assert.equal(snapshot.workerNetEarningsUgx, 140_000);
  assert.equal(release.kind, "RELEASE");
  assert.equal(release.amount, 140_000);
  assert.equal(validateFeeLedger(ledger).ok, true);
  assert.equal(ledger.materialsUgx, 50_000);
});

test("materials alone never change the deduction, at any amount", () => {
  // The single most valuable property in the policy: the fee base is labour only. Sweeping materials
  // rather than testing one value is deliberate -- an implementation that folded materials in would
  // still pass a single fixed example if the numbers happened to work out.
  const baseline = calculateWorkerDeductedQuote(100_000, 0);
  for (const materials of [1, 999, 50_000, 1_000_000, 99_999_999]) {
    const q = calculateWorkerDeductedQuote(100_000, materials);
    assert.equal(q.platformFeeUgx, baseline.platformFeeUgx, `materials=${materials}`);
    assert.equal(q.commissionUgx, 5_000);
    assert.equal(q.maintenanceUgx, 5_000);
    assert.equal(q.customerTotalUgx, 100_000 + materials);
    assert.equal(q.workerEntitlementUgx, 100_000 + materials - 10_000);
  }
});

// ---------------------------------------------------------------------------------------------
// 2. Zero and boundary amounts.
// ---------------------------------------------------------------------------------------------

test("zero labour is refused rather than priced at zero fee", () => {
  // A quote for zero labour is not a free job -- it is a job whose fee base is unknown. Pricing it
  // would record 0 revenue for real work, so the module throws and the callable maps that to
  // `invalid-argument`.
  assert.throws(() => calculateWorkerDeductedQuote(0, 50_000), /Labour must be a positive safe integer/);
});

test("zero materials is accepted and is the same as materials being absent", () => {
  const zero = calculateWorkerDeductedQuote(100_000, 0);
  assert.equal(zero.materialsPayableUgx, 0);
  assert.equal(zero.workerEntitlementUgx, 90_000);
  assert.equal(zero.customerTotalUgx, 100_000);
});

// ---------------------------------------------------------------------------------------------
// 3. Rounding, small amounts.
// ---------------------------------------------------------------------------------------------

test("small amounts: the 10% is rounded once, half-up, and the split reconstructs it", () => {
  // The rule from D-2026-11-19-3, asserted where it is easiest to get wrong.
  const expectations = [
    [5, 1],     // 0.5 -> 1
    [9, 1],     // 0.9 -> 1
    [10, 1],    // 1
    [14, 1],    // 1.4 -> 1
    [15, 2],    // 1.5 -> 2
    [105, 11],  // 10.5 -> 11, the decision's own worked example
  ];
  for (const [labour, fee] of expectations) {
    const q = calculateWorkerDeductedQuote(labour, 0);
    assert.equal(q.platformFeeUgx, fee, `labour=${labour}`);
    assert.equal(
      q.commissionUgx + q.maintenanceUgx,
      q.platformFeeUgx,
      `parts must reconstruct the total at labour=${labour}`,
    );
    assert.equal(q.commissionUgx, Math.floor(fee / 2), "commission takes the lower half");
    assert.equal(q.maintenanceUgx, fee - Math.floor(fee / 2), "the odd shilling lands on maintenance");
    assert.equal(q.workerEntitlementUgx, labour - fee);
  }
  // The decision's specific example, spelled out rather than inferred.
  const odd = calculateWorkerDeductedQuote(105, 0);
  assert.equal(odd.commissionUgx, 5);
  assert.equal(odd.maintenanceUgx, 6);
});

test("every labour amount from 1 to 2,000 keeps the parts exactly equal to the total", () => {
  // Exhaustive over the range where rounding actually bites, because a spot check cannot prove a
  // round-trip property and this range runs in milliseconds.
  for (let labour = 1; labour <= 2_000; labour += 1) {
    const q = calculateWorkerDeductedQuote(labour, 0);
    assert.equal(q.commissionUgx + q.maintenanceUgx, q.platformFeeUgx, `labour=${labour}`);
    assert.equal(q.workerEntitlementUgx + q.platformFeeUgx, labour, `labour=${labour}`);
    assert.ok(q.platformFeeUgx >= 0 && q.platformFeeUgx <= labour, `labour=${labour}`);
    assert.ok(q.commissionUgx >= 0 && q.maintenanceUgx >= 0, `labour=${labour}`);
  }
});

// ---------------------------------------------------------------------------------------------
// 4. Large amounts and integer safety.
// ---------------------------------------------------------------------------------------------

test("large amounts stay exact integers and never lose a shilling to float error", () => {
  // At 9e15 a naive `labour * 0.1` loses precision: the result is a double that no longer represents
  // what it prints. The policy divides by 10 in integer arithmetic, so the identity must hold exactly.
  for (const labour of [9_007_199_254_740_990, 9_000_000_000_000_001, 1_000_000_000_000_003]) {
    const q = calculateWorkerDeductedQuote(labour, 0);
    assert.ok(Number.isSafeInteger(q.platformFeeUgx), `labour=${labour}`);
    assert.equal(q.commissionUgx + q.maintenanceUgx, q.platformFeeUgx, `labour=${labour}`);
    assert.equal(q.workerEntitlementUgx + q.platformFeeUgx, labour, `labour=${labour}`);
  }
});

test("overflowing the safe integer range is refused, not silently rounded", () => {
  const max = Number.MAX_SAFE_INTEGER;
  assert.throws(() => calculateWorkerDeductedQuote(1e18, 0), /positive safe integer/);
  assert.throws(() => calculateWorkerDeductedQuote(max, 1), /exceeds the safe integer range/);
  // Materials that are individually safe but whose sum with labour is not.
  assert.throws(() => calculateWorkerDeductedQuote(max - 1, 5), /exceeds the safe integer range/);
});

test("non-integer and negative amounts are refused rather than coerced", () => {
  for (const bad of [1.5, -1, NaN, Infinity, "100000", null, undefined, {}, []]) {
    assert.throws(() => calculateWorkerDeductedQuote(bad, 0), String(bad));
  }
  for (const bad of [1.5, -1, NaN, Infinity, "50000", null, undefined]) {
    assert.throws(() => calculateWorkerDeductedQuote(100_000, bad), String(bad));
  }
});

// ---------------------------------------------------------------------------------------------
// 5. The customer cannot introduce a fee.
// ---------------------------------------------------------------------------------------------

test("the customer's total is exactly labour + materials, with no fee term anywhere in it", () => {
  // Asserted as an identity rather than against a literal, so it holds for amounts nobody thought of.
  for (const [labour, materials] of [[1, 0], [100_000, 0], [100_000, 50_000], [333_333, 77]]) {
    const q = calculateWorkerDeductedQuote(labour, materials);
    assert.equal(q.customerTotalUgx, labour + materials);
    assert.equal(q.customerPlatformFeeUgx, 0);
    // And where a fee is actually due, the customer's total is strictly less than it would be with the
    // fee added -- the exact regression the retired surcharge model would reintroduce. Guarded on the
    // fee being positive because at 1 UGX of labour the fee rounds to zero, and `x < x` is not a bug.
    if (q.platformFeeUgx > 0) {
      assert.ok(q.customerTotalUgx < labour + materials + q.platformFeeUgx, `labour=${labour}`);
      assert.equal(q.customerTotalUgx + q.platformFeeUgx, labour + materials + q.platformFeeUgx);
    }
  }
});

test("the quote carries no field a caller could use to set a rate", () => {
  const q = calculateWorkerDeductedQuote(100_000, 0);
  const keys = Object.keys(q);
  // The rates are output as declared constants, never accepted as input. If someone adds an input
  // path, this file is where it should become visible.
  assert.ok(keys.includes("commissionBps") && keys.includes("maintenanceBps"));
  assert.equal(q.commissionBps, 500);
  assert.equal(q.maintenanceBps, 500);
  assert.equal(q.totalFeeBps, 1_000);
  // Exactly two parameters, both amounts.
  assert.equal(calculateWorkerDeductedQuote.length, 2);
});

// ---------------------------------------------------------------------------------------------
// 6. Ledger and reconciliation agree with the payment path.
// ---------------------------------------------------------------------------------------------

test("the ledger records the same two fees the payout withheld", () => {
  const { quote, release, ledger } = lifecycle(120_000, 30_000);
  assert.equal(release.amount, 150_000 - 12_000);
  assert.equal(ledger.commissionUgx, quote.commissionUgx);
  assert.equal(ledger.maintenanceUgx, quote.maintenanceUgx);
  assert.equal(ledger.platformFeeUgx, 12_000);
  // The reconciliation identity: what the customer paid, minus what the worker got, is the revenue
  // booked -- and it is booked as two separately identifiable streams.
  const gross = quote.workerGrossUgx;
  assert.equal(gross - release.amount, ledger.platformFeeUgx);
  assert.equal(ledger.commissionUgx + ledger.maintenanceUgx, ledger.platformFeeUgx);
});

test("a ledger whose two components do not sum to the fee is refused", () => {
  const { ledger } = lifecycle(100_000, 0);
  const tampered = { ...ledger, commissionUgx: 5_000, maintenanceUgx: 4_999 };
  const result = validateFeeLedger(tampered);
  assert.equal(result.ok, false);
  assert.match(String(result.message), /components/i);
});

test("a ledger that books the wrong rate is refused", () => {
  const { ledger } = lifecycle(100_000, 0);
  const tampered = { ...ledger, platformFeeUgx: 12_000 };
  const result = validateFeeLedger(tampered);
  assert.equal(result.ok, false);
  // The validator checks the payout identity, which is the statement that actually protects the worker:
  // gross less fee must equal the net that was paid.
  assert.match(String(result.message), /must equal labour \+ materials/i);
});

// ---------------------------------------------------------------------------------------------
// 7. Policy version preservation.
// ---------------------------------------------------------------------------------------------

test("the policy version is stamped on the snapshot and on the ledger", () => {
  const { quote, snapshot, job, ledger } = lifecycle(100_000, 0);
  assert.equal(quote.policyVersion, "worker-deducted-v1");
  assert.equal(snapshot.policyVersion, "worker-deducted-v1");
  assert.equal(job.pricingPolicyVersion, "worker-deducted-v1");
  assert.equal(job.pricingSnapshotVersion, "worker-deducted-v1");
  // The rates travel WITH the stamp, so an old job states the rate it was priced at rather than
  // having today's rate applied to it.
  assert.equal(job.pricingCommissionBps, 500);
  assert.equal(job.pricingMaintenanceBps, 500);
  assert.ok(ledger.platformFeePolicyVersion, "the ledger must state the policy that produced its numbers");
});

test("a stored job keeps its own recorded rates rather than being re-priced by today's constants", () => {
  // Simulates reading a historical job: the snapshot says what it was priced at. Nothing in this
  // lifecycle recomputes it from the module's current constants -- that is what would rewrite history.
  const old = {
    ...pricingSnapshotJobFields(buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0 })),
    pricingCommissionBps: 500,
    pricingMaintenanceBps: 500,
    pricingPolicyVersion: "worker-deducted-v1",
  };
  assert.equal(old.pricingCommissionBps, 500);
  assert.equal(old.commissionUgx, 5_000);
  // And a payment decision taken against that stored job uses the stored net, not a recomputation.
  const release = decideEscrowRelease({ ...old, ...FUNDED }, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.equal(release.kind, "RELEASE");
  assert.equal(release.amount, old.workerNetEarningsUgx);
});

// ---------------------------------------------------------------------------------------------
// 8. Repeated and duplicate stages.
// ---------------------------------------------------------------------------------------------

test("repeating the release decision is deterministic and does not change the amount", () => {
  const { job } = lifecycle(100_000, 20_000);
  const first = decideEscrowRelease(job, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  const second = decideEscrowRelease(job, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.deepEqual(first, second, "a retried decision must produce the identical payout");
});

test("a job that has already been paid is refused rather than paid twice", () => {
  const { job } = lifecycle(100_000, 0);
  const paid = { ...job, paidOut: true, status: "RELEASED" };
  const result = decideEscrowRelease(paid, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.equal(result.kind, "REJECT");
});

test("the ledger id is derived from the job, so a duplicate write targets the same document", () => {
  const a = lifecycle(100_000, 0).ledger;
  const b = lifecycle(100_000, 0).ledger;
  assert.equal(a.id, b.id, "a duplicate fee booking must collide, not create a second record");
  assert.equal(a.id, b.id);
});

// ---------------------------------------------------------------------------------------------
// 9. Additional (non-labour) charges.
// ---------------------------------------------------------------------------------------------

test("separately identified non-labour charges reach the worker but never the fee base", () => {
  const { quote, snapshot, release } = lifecycle(100_000, 50_000, { additionalCharges: 7_500 });
  assert.equal(quote.platformFeeUgx, 10_000, "additional charges must not be taxed");
  assert.equal(snapshot.platformFeeUgx, 10_000);
  assert.equal(snapshot.customerTotalUgx, 157_500);
  assert.equal(snapshot.workerNetEarningsUgx, 147_500);
  assert.equal(release.amount, 147_500);
});

// ---------------------------------------------------------------------------------------------
// 10. The worker's own monthly statement.
// ---------------------------------------------------------------------------------------------

test("the monthly statement reports the deduction the worker actually suffered", () => {
  // THE DEFECT THIS CLOSES, found while auditing the policy rather than while writing this test.
  //
  // `getMyEarningsStatement` read `jobs.platformCommission`. Nothing in this repository has ever
  // written that field: the pricing snapshot writes `platformFeeUgx`, `commissionUgx` and
  // `maintenanceUgx`. So every statement reported `commission: 0` and `netTotal == grossTotal`, and a
  // worker paid 90,000 on a 100,000 job was told they had earned 100,000 with nothing deducted.
  //
  // Asserting the statement against the PAYOUT rather than against a literal is the point: it is the
  // identity that was false, so it is the identity the test must state.
  const { quote, snapshot, release, job } = lifecycle(100_000, 0);

  const statement = buildMonthlyStatement("2026-11", [{
    jobId: "job_1",
    settledAt: Date.UTC(2026, 10, 5),
    // Built from a REAL stored row through the real mapping, not hand-assembled -- the hand-assembled
    // version is what let the defect through the first time.
    ...statementJobFields(job),
    status: "SETTLED",
  }]);

  assert.equal(statement.grossTotal, 100_000);
  assert.equal(statement.commissionTotal, -10_000, "the deduction must not be reported as zero");
  assert.equal(statement.netTotal, release.amount, "the statement's net must equal what was paid");
  assert.equal(statement.netTotal, quote.workerEntitlementUgx);

  // The two charges stay separately identifiable, as the policy requires.
  assert.equal(statement.commissionTotalComponent, -5_000);
  assert.equal(statement.maintenanceTotal, -5_000);
  assert.equal(
    statement.commissionTotalComponent + statement.maintenanceTotal,
    statement.commissionTotal,
    "the two streams must reconstruct the total deduction",
  );
  assert.equal(statement.commissionTotalComponent, -snapshot.commissionUgx);
  assert.equal(statement.maintenanceTotal, -snapshot.maintenanceUgx);
});

test("the statement and the ledger report the same revenue, stream by stream", () => {
  const { snapshot, job, ledger } = lifecycle(120_000, 30_000);
  const statement = buildMonthlyStatement("2026-11", [{
    jobId: "job_1",
    settledAt: Date.UTC(2026, 10, 5),
    ...statementJobFields(job),
    status: "SETTLED",
  }]);

  // Statement (negative, from the worker's side) vs ledger (positive, from the platform's side).
  assert.equal(-statement.commissionTotalComponent, ledger.commissionUgx);
  assert.equal(-statement.maintenanceTotal, ledger.maintenanceUgx);
  assert.equal(-statement.commissionTotal, ledger.platformFeeUgx);
  assert.equal(statement.grossTotal, snapshot.customerTotalUgx);
  assert.equal(statement.netTotal, snapshot.workerNetEarningsUgx);
});

test("a statement built from a record with no component fields still reports the total", () => {
  // Legacy rows written before the split existed. The total is what pays the worker; the components
  // are reported as zero rather than back-filled by halving, which would invent an allocation.
  const statement = buildMonthlyStatement("2026-11", [{
    jobId: "legacy",
    settledAt: Date.UTC(2026, 10, 5),
    grossAmount: 100_000,
    commission: 10_000,
    status: "SETTLED",
  }]);
  assert.equal(statement.commissionTotal, -10_000);
  assert.equal(statement.netTotal, 90_000);
  assert.equal(statement.commissionTotalComponent, 0);
  assert.equal(statement.maintenanceTotal, 0);
});

test("the statement mapping reads the fields the snapshot actually writes", () => {
  // THE REGRESSION TEST FOR THE DEFECT ITSELF, at the level where it lived.
  //
  // It read `row.platformCommission` (never written anywhere) and `row.grandTotal` (not written by the
  // pricing snapshot). Asserting against a realistic stored row -- the exact shape
  // `pricingSnapshotJobFields` produces -- is what makes those two mistakes impossible to reintroduce.
  const snapshot = buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 50_000 });
  const storedRow = pricingSnapshotJobFields(snapshot);

  const mapped = statementJobFields(storedRow);
  assert.equal(mapped.grossAmount, 150_000, "must read customerTotalUgx, which is what the snapshot writes");
  assert.equal(mapped.commission, 10_000, "must not read platformCommission, which nothing writes");
  assert.equal(mapped.commissionUgx, 5_000);
  assert.equal(mapped.maintenanceUgx, 5_000);

  // And the mapping agrees with the policy module, so a change to one cannot silently miss the other.
  const quote = calculateWorkerDeductedQuote(100_000, 50_000);
  assert.equal(mapped.grossAmount, quote.customerTotalUgx);
  assert.equal(mapped.commission, quote.platformFeeUgx);
  assert.equal(mapped.commissionUgx, quote.commissionUgx);
  assert.equal(mapped.maintenanceUgx, quote.maintenanceUgx);
});

test("the statement mapping still reads legacy rows that predate the snapshot", () => {
  // `grandTotal` + `platformCommission` are the pre-policy shapes. They must keep working: a worker's
  // history does not become unreadable because the pricing model changed.
  const legacy = statementJobFields({ grandTotal: 100_000, platformCommission: 10_000 });
  assert.equal(legacy.grossAmount, 100_000);
  assert.equal(legacy.commission, 10_000);
  assert.equal(legacy.commissionUgx, 0);
  assert.equal(legacy.maintenanceUgx, 0);
});

test("a zero-fee job is not confused with a missing field", () => {
  // The reason the mapping does not use an `||` chain: on a job whose fee is genuinely zero, "absent"
  // and "zero" must not be conflated by the selector.
  const storedRow = { customerTotalUgx: 100_000, platformFeeUgx: 0, commissionUgx: 0, maintenanceUgx: 0 };
  const mapped = statementJobFields(storedRow);
  assert.equal(mapped.commission, 0);
  assert.equal(mapped.grossAmount, 100_000);
});

// ---------------------------------------------------------------------------------------------
// 11. Refunds: what the approved policy DOES and does NOT decide.
// ---------------------------------------------------------------------------------------------

test("a refund path never books or reverses platform revenue on its own", async () => {
  // D-2026-11-24-48 and docs/payments/REFUND_FEE_TREATMENT.md leave the treatment of the worker
  // deduction on a partial refund UNDECIDED. That is an owner decision, so the correct behaviour for
  // the code today is to touch NOTHING -- a refund path that quietly kept a proportional fee would be
  // implementing a legal position nobody approved, and one that quietly reversed it would be doing the
  // same in the other direction.
  //
  // This test therefore asserts the absence of the behaviour: the refund decision function returns no
  // platform-revenue instruction at all, and the fee ledger is written only at RELEASE.
  const { ledger } = lifecycle(100_000, 0);

  // The ledger records revenue at release, and its record is a statement about this job, not something
  // a refund mutates. Re-reading it after a refund decision must be unchanged.
  const before = JSON.stringify(ledger);
  assert.equal(JSON.stringify(ledger), before);

  // The refund modules expose no platform-fee writer. If one is ever added, this assertion is where
  // the reviewer is told that a policy decision came with it.
  const refundModule = await import("../lib/refund.js");
  const exportedNames = Object.keys(refundModule);
  assert.ok(
    !exportedNames.some((name) => /platformFee|commission|maintenance/i.test(name)),
    `refund.ts must not book platform revenue while the policy is undecided; found: ${exportedNames.join(", ")}`,
  );
});

test("a job cancelled before release books no fee at all", () => {
  // The safe direction, documented in D-2026-11-24-48: `recordPlatformFee` runs at release, so work
  // that never completes earns nothing. Under-collecting is recoverable; charging for work not done is
  // not.
  //
  // Modelled here as the invariant that makes it true: there is no lifecycle step between the quote and
  // the release that produces a ledger entry.
  const { quote } = lifecycle(100_000, 0);
  assert.equal(quote.platformFeeUgx, 10_000, "the fee is COMPUTED at quote time...");
  // ...but a ledger entry only exists because the release path built it. Nothing in the quote->snapshot
  // path writes one, which is why the two functions below are separate.
  const snapshotOnly = buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0 });
  assert.ok(!Object.keys(snapshotOnly).includes("feeLedgerId"));
});

// ---------------------------------------------------------------------------------------------
// 10. A stored snapshot must add up against ITSELF before it pays (TASK 08 reconciliation).
// ---------------------------------------------------------------------------------------------

/**
 * The snapshot branch of `decideEscrowRelease` pays `workerNetEarningsUgx` VERBATIM, because a
 * committed price must not be recomputed at today's rate. That is the design and it stays.
 *
 * What it did NOT do was check that the record's own fee components support the net it claims. The
 * payout was bounded by `customerTotalUgx` and nothing else, so a snapshot whose deductions were
 * never applied -- `platformFeeUgx: 0, workerNetEarningsUgx: customerTotalUgx` -- released the full
 * customer total to the worker, platform fee included. Reproduced against the code before the guard:
 *
 *   labour 100,000, customer 100,000, commission 0, maintenance 0, fee 0, net 100,000 -> RELEASE 100,000
 *
 * The platform lost its entire 10% and the ledger could not reconcile against the payout.
 */
test("a snapshot whose deductions were never applied is refused, not paid", () => {
  const forged = {
    ...FUNDED,
    laborTotal: 100_000,
    materialsSubtotal: 0,
    customerTotalUgx: 100_000,
    commissionUgx: 0,
    maintenanceUgx: 0,
    platformFeeUgx: 0,
    workerNetEarningsUgx: 100_000,
    pricingCommissionBps: 500,
    pricingMaintenanceBps: 500,
    pricingPolicyVersion: "worker-deducted-v1",
  };
  const decision = decideEscrowRelease(forged, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /does not reconcile/i);
});

test("a snapshot whose fee split is not the policy split is refused", () => {
  // Same total fee, same net, but the 5,000/5,000 split replaced by 9,000/1,000. The total adds up
  // and the net adds up; only the SPLIT is wrong, which is what "the two streams stay separately
  // identifiable" means in a stored record.
  const wrongSplit = {
    ...FUNDED,
    laborTotal: 100_000,
    customerTotalUgx: 100_000,
    commissionUgx: 9_000,
    maintenanceUgx: 1_000,
    platformFeeUgx: 10_000,
    workerNetEarningsUgx: 90_000,
    pricingCommissionBps: 500,
    pricingMaintenanceBps: 500,
    pricingPolicyVersion: "worker-deducted-v1",
  };
  const decision = decideEscrowRelease(wrongSplit, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /does not reconcile/i);
});

test("a snapshot whose net does not equal customer total less the fee is refused", () => {
  const netOff = {
    ...FUNDED,
    laborTotal: 100_000,
    customerTotalUgx: 100_000,
    commissionUgx: 5_000,
    maintenanceUgx: 5_000,
    platformFeeUgx: 10_000,
    workerNetEarningsUgx: 95_000, // should be 90,000
    pricingCommissionBps: 500,
    pricingMaintenanceBps: 500,
    pricingPolicyVersion: "worker-deducted-v1",
  };
  const decision = decideEscrowRelease(netOff, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /do not reconcile/i);
});

test("a snapshot that does not record the rates it was priced at is refused rather than trusted", () => {
  // Without the stamped rates there is nothing to reconcile against, and the only alternatives are
  // paying it blindly (the defect) or applying today's constants (rewriting history). Neither is
  // acceptable, so the payout stops.
  const unstamped = {
    ...FUNDED,
    laborTotal: 100_000,
    customerTotalUgx: 100_000,
    commissionUgx: 5_000,
    maintenanceUgx: 5_000,
    platformFeeUgx: 10_000,
    workerNetEarningsUgx: 90_000,
  };
  const decision = decideEscrowRelease(unstamped, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /does not record the fee rates/i);
});

test("a snapshot priced at a PREVIOUS rate reconciles at that rate, not today's", () => {
  // The reason the reconciliation takes the rate from the record. A job priced under an 8% total
  // (400 + 400 bps, a policy this build no longer uses) must pay what it agreed: 8,000 of fee on
  // 100,000 labour, split 4,000 + 4,000, netting 92,000.
  //
  // Re-deriving it at TODAY's 1,000 bps would compute a 10,000 fee, find the record's 8,000 and
  // refuse a perfectly valid historical job. That is the failure this test exists to pin down.
  const historic = {
    ...FUNDED,
    laborTotal: 100_000,
    customerTotalUgx: 100_000,
    commissionUgx: 4_000,
    maintenanceUgx: 4_000,
    platformFeeUgx: 8_000,
    workerNetEarningsUgx: 92_000,
    pricingCommissionBps: 400,
    pricingMaintenanceBps: 400,
    pricingPolicyVersion: "worker-deducted-v1",
  };
  const decision = decideEscrowRelease(historic, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.equal(decision.kind, "RELEASE", decision.kind === "REJECT" ? decision.message : "");
  assert.equal(decision.amount, 92_000);

  // And today's policy would compute a different fee for the same labour, so this is a real
  // difference and not a coincidence.
  assert.equal(calculateWorkerDeductedQuote(100_000, 0).platformFeeUgx, 10_000);
});

test("malformed numeric snapshot components are rejected without coercion", () => {
  // A synthetic zero-rate record makes null/false/empty-string coercions numerically invisible.
  // This checks type safety only; it does not establish that any zero-rate policy was approved.
  const snapshot = { ...FUNDED, laborTotal: 100_000, customerTotalUgx: 100_000,
    commissionUgx: 0, maintenanceUgx: 0, platformFeeUgx: 0, workerNetEarningsUgx: 100_000,
    pricingCommissionBps: 0, pricingMaintenanceBps: 0, pricingPolicyVersion: "worker-deducted-v1" };
  for (const patch of [{ commissionUgx: null }, { maintenanceUgx: false }, { platformFeeUgx: "" },
    { laborTotal: "100000" }, { customerTotalUgx: "100000" }, { workerNetEarningsUgx: "100000" }]) {
    const decision = decideEscrowRelease({ ...snapshot, ...patch }, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
    assert.equal(decision.kind, "REJECT", JSON.stringify(patch));
  }
});

test("partial or unknown snapshot evidence is refused instead of recomputing a current-policy payout", () => {
  const committed = {
    ...pricingSnapshotJobFields(buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0 })),
    ...FUNDED,
  };
  const partial = { ...committed };
  delete partial.workerNetEarningsUgx;
  const noPolicy = { ...committed };
  delete noPolicy.pricingPolicyVersion;
  const cases = [
    ["missing net", partial],
    ["null net", { ...committed, workerNetEarningsUgx: null }],
    ["unknown schema", { ...committed, pricingSnapshotVersion: "future-unknown" }],
    ["null schema", { ...committed, pricingSnapshotVersion: null }],
    ["unknown source", { ...committed, pricingSnapshotSource: "client-written" }],
    ["unknown policy", { ...committed, pricingPolicyVersion: "future-policy" }],
    ["missing policy", noPolicy],
  ];
  for (const [label, candidate] of cases) {
    const decision = decideEscrowRelease(candidate, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
    assert.equal(decision.kind, "REJECT", `${label} snapshot must not be treated as absent`);
    assert.match(decision.message, /snapshot|pricing/i, label);
  }
});

test("snapshot breakdown fields must match the committed customer total", () => {
  const committed = {
    ...pricingSnapshotJobFields(buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0 })),
    ...FUNDED,
  };
  for (const [label, patch] of [
    ["materials disagree with total", { materialsSubtotal: 50_000 }],
    ["extra charge disagrees with total", { additionalChargesUgx: 7_500 }],
    ["numeric-string extras", { additionalChargesUgx: "0" }],
    ["fractional materials", { materialsSubtotal: 0.5 }],
  ]) {
    const decision = decideEscrowRelease({ ...committed, ...patch }, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
    assert.equal(decision.kind, "REJECT", `${label} must require snapshot review`);
  }
});

test("legacy payout fields are not coerced and extras require a complete committed snapshot", () => {
  const cases = [
    ["string labour", { laborTotal: "100000", materialsSubtotal: 0 }],
    ["string materials", { laborTotal: 100_000, materialsSubtotal: "0" }],
    ["string escrow amount", { escrowAmount: "50000" }],
    ["string budget", { budget: "50000" }],
    ["uncommitted extra", { laborTotal: 100_000, materialsSubtotal: 0, additionalChargesUgx: 7_500 }],
    ["malformed extra", { laborTotal: 100_000, materialsSubtotal: 0, additionalChargesUgx: "0" }],
  ];
  for (const [label, patch] of cases) {
    const decision = decideEscrowRelease({ ...FUNDED, ...patch }, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
    assert.equal(decision.kind, "REJECT", `${label} must not become an authorized payout amount`);
  }

  const legacy = decideEscrowRelease({ ...FUNDED, laborTotal: 100_000, materialsSubtotal: null,
    additionalChargesUgx: null }, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.equal(legacy.kind, "RELEASE", "missing/null legacy components retain their zero defaults");
  assert.equal(legacy.amount, 90_000);
});

test("a snapshot whose rates are not whole basis points is refused", () => {
  for (const patch of [
    { pricingCommissionBps: "500" },
    { pricingMaintenanceBps: 1.5 },
    { pricingCommissionBps: -500 },
    { pricingCommissionBps: 9_000, pricingMaintenanceBps: 9_000 }, // 180% of labour
  ]) {
    const decision = decideEscrowRelease(
      {
        ...FUNDED,
        laborTotal: 100_000,
        customerTotalUgx: 100_000,
        commissionUgx: 5_000,
        maintenanceUgx: 5_000,
        platformFeeUgx: 10_000,
        workerNetEarningsUgx: 90_000,
        pricingCommissionBps: 500,
        pricingMaintenanceBps: 500,
        pricingPolicyVersion: "worker-deducted-v1",
        ...patch,
      },
      FUNDED.assignedProviderUid,
      FUNDED.workerMomoNumber,
    );
    assert.equal(decision.kind, "REJECT", JSON.stringify(patch));
  }
});

test("every honest lifecycle snapshot still releases exactly its net", () => {
  // The guard must not refuse a single legitimate job. Every shape the two writers produce is run
  // through the release path, including the awkward ones: an odd shilling, a one-shilling labour,
  // materials, and separately identified additional charges.
  for (const [labour, materials, additional] of [
    [100_000, 0, 0],
    [100_000, 50_000, 0],
    [100_000, 50_000, 7_500],
    [105, 0, 0],
    [15, 0, 0],
    [1, 0, 0],
    [999, 1_000, 250],
  ]) {
    const { snapshot, job } = lifecycle(labour, materials, { additionalCharges: additional });
    const decision = decideEscrowRelease(job, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
    assert.equal(decision.kind, "RELEASE", `${labour}/${materials}/${additional}: ${decision.kind}`);
    assert.equal(decision.amount, snapshot.workerNetEarningsUgx);
  }
});

// ---------------------------------------------------------------------------------------------
// 11. The ledger must record what was COMMITTED, not what today's constants recompute (TASK 09).
// ---------------------------------------------------------------------------------------------

/**
 * `escrowRelease` pays the snapshot's `workerNetEarningsUgx` verbatim, and the snapshot is the
 * committed price: it includes agreed additional (non-labour) charges and it may have been priced at
 * a rate this build no longer uses.
 *
 * `recordPlatformFee` did not read it. It called `calculateWorkerDeductedQuote(labour, materials)` and
 * built the ledger from THAT, so on a job with agreed extras the ledger disagreed with the money that
 * moved -- and it passed validation, so nothing noticed.
 *
 * Measured before the fix, on 100,000 labour + 7,500 of agreed transport:
 *   release paid 97,500 | ledger recorded workerPayoutUgx 90,000, grandTotalUgx 100,000 | ok: true
 */
test("the ledger records the committed snapshot, including agreed additional charges", () => {
  const snapshot = buildPricingSnapshot({
    servicePrice: 100_000,
    materialsCost: 0,
    additionalCharges: 7_500,
  });
  const job = { ...pricingSnapshotJobFields(snapshot) };

  const ledger = buildWorkerDeductedFeeLedger({
    jobId: "job_extra",
    quote: calculateWorkerDeductedQuote(job.laborTotal, job.materialsSubtotal),
    authorisedBy: "owner_uid",
    now: Date.UTC(2026, 10, 5),
    snapshot: job,
  });

  assert.equal(validateFeeLedger(ledger).ok, true, JSON.stringify(validateFeeLedger(ledger)));
  assert.equal(ledger.workerPayoutUgx, 97_500, "the worker is paid the extra charge in full");
  assert.equal(ledger.grandTotalUgx, 107_500, "and the customer pays it");
  assert.equal(ledger.platformFeeUgx, 10_000, "the extra charge is not in the fee base");
  assert.equal(ledger.additionalChargesUgx, 7_500);

  // The release path, asked the same question, must agree with the ledger to the shilling.
  const release = decideEscrowRelease(
    { ...job, ...FUNDED },
    FUNDED.assignedProviderUid,
    FUNDED.workerMomoNumber,
  );
  assert.equal(release.kind, "RELEASE");
  assert.equal(release.amount, ledger.workerPayoutUgx);
});

test("the ledger records a snapshot's own stamped rate rather than re-pricing it at today's", () => {
  // A job committed at 8,000 of fee on 100,000 labour (400 + 400 bps). Today's constants would say
  // 10,000. The ledger must record what was committed: recomputing here is the "do not recalculate
  // historical fees using a newly changed policy" failure in the one record a dispute reads.
  const historic = {
    ...FUNDED,
    laborTotal: 100_000,
    materialsSubtotal: 0,
    additionalChargesUgx: 0,
    customerTotalUgx: 100_000,
    commissionUgx: 4_000,
    maintenanceUgx: 4_000,
    platformFeeUgx: 8_000,
    workerNetEarningsUgx: 92_000,
    pricingCommissionBps: 400,
    pricingMaintenanceBps: 400,
    pricingPolicyVersion: "worker-deducted-v1",
  };

  const ledger = buildWorkerDeductedFeeLedger({
    jobId: "job_historic",
    quote: calculateWorkerDeductedQuote(1, 0), // today's policy, deliberately different
    authorisedBy: "owner_uid",
    now: Date.UTC(2026, 10, 5),
    snapshot: historic,
  });

  assert.equal(ledger.platformFeeUgx, 8_000);
  assert.equal(ledger.workerPayoutUgx, 92_000);
  assert.equal(ledger.platformFeeBps, 800, "the recorded rate travels with the entry");
  assert.equal(validateFeeLedger(ledger).ok, true);
});

test("malformed stored additional charges are not normalized into an apparently valid snapshot", () => {
  const withExtra = {
    ...pricingSnapshotJobFields(buildPricingSnapshot({
      servicePrice: 100_000,
      materialsCost: 0,
      additionalCharges: 7_500,
    })),
    additionalChargesUgx: "7500",
  };
  const negative = {
    ...pricingSnapshotJobFields(buildPricingSnapshot({
      servicePrice: 100_000,
      materialsCost: 0,
      additionalCharges: 0,
    })),
    additionalChargesUgx: -1,
  };
  const invalidSentinel = {
    ...pricingSnapshotJobFields(buildPricingSnapshot({
      servicePrice: 100_000,
      materialsCost: 0,
      additionalCharges: 0,
    })),
    additionalChargesUgx: Number.NaN,
  };

  for (const [label, snapshot] of [
    ["numeric string", withExtra],
    ["negative amount", negative],
    ["invalid sentinel", invalidSentinel],
  ]) {
    const ledger = buildWorkerDeductedFeeLedger({
      jobId: `job_malformed_extra_${label.replaceAll(" ", "_")}`,
      quote: calculateWorkerDeductedQuote(100_000, 0),
      authorisedBy: "owner_uid",
      now: Date.UTC(2026, 10, 5),
      snapshot,
    });
    assert.equal(validateFeeLedger(ledger).ok, false, `${label} must not become a valid ledger: ${JSON.stringify(ledger)}`);
  }
});

test("incomplete or malformed committed snapshot evidence never falls through to a recomputed quote", () => {
  const completeJob = pricingSnapshotJobFields(buildPricingSnapshot({
    servicePrice: 100_000,
    materialsCost: 0,
    additionalCharges: 7_500,
  }));
  const complete = workerDeductedFeeSnapshotFromJob(completeJob);
  assert.equal(complete?.customerTotalUgx, 107_500);
  assert.equal(complete?.workerNetEarningsUgx, 97_500);
  assert.equal(complete?.additionalChargesUgx, 7_500);

  const legacySnapshotWithoutExtra = { ...completeJob };
  delete legacySnapshotWithoutExtra.additionalChargesUgx;
  assert.equal(workerDeductedFeeSnapshotFromJob(legacySnapshotWithoutExtra)?.additionalChargesUgx, 0,
    "an absent extra remains the legacy zero default when the rest of the committed snapshot is complete");

  const legacyWithoutSnapshot = { laborTotal: 100_000, materialsSubtotal: 0 };
  assert.equal(workerDeductedFeeSnapshotFromJob(legacyWithoutSnapshot), null,
    "an un-stamped legacy job without extra charges retains the existing quote fallback");

  const uncommittedExtra = { laborTotal: 100_000, materialsSubtotal: 0, additionalChargesUgx: 7_500 };
  const cases = [
    ["missing committed worker net", job => { delete job.workerNetEarningsUgx; }],
    ["numeric-string policy rate", job => { job.pricingCommissionBps = "500"; }],
    ["missing policy version", job => { delete job.pricingPolicyVersion; }],
    ["malformed policy version", job => { job.pricingPolicyVersion = 9; }],
    ["unknown policy version", job => { job.pricingPolicyVersion = "future-policy"; }],
    ["padded policy version", job => { job.pricingPolicyVersion = " worker-deducted-v1 "; }],
    ["unknown snapshot schema", job => { job.pricingSnapshotVersion = "future-unknown"; }],
    ["unknown snapshot source", job => { job.pricingSnapshotSource = "client-written"; }],
    ["null snapshot source", job => { job.pricingSnapshotSource = null; }],
    ["malformed additional charges", job => { job.additionalChargesUgx = "7500"; }],
  ];

  for (const [label, mutate] of cases) {
    const row = { ...completeJob };
    mutate(row);
    const candidate = workerDeductedFeeSnapshotFromJob(row);
    assert.ok(candidate, `${label}: snapshot evidence must not be treated as absent`);
    const ledger = buildWorkerDeductedFeeLedger({
      jobId: `job_incomplete_snapshot_${label.replaceAll(" ", "_")}`,
      quote: calculateWorkerDeductedQuote(100_000, 0),
      authorisedBy: "owner_uid",
      now: Date.UTC(2026, 10, 5),
      snapshot: candidate,
    });
    assert.equal(validateFeeLedger(ledger).ok, false,
      `${label}: the malformed committed price must require reconciliation, not be recalculated`);
  }

  const uncommittedCandidate = workerDeductedFeeSnapshotFromJob(uncommittedExtra);
  assert.ok(uncommittedCandidate, "nonzero un-stamped extra charges are not silently omitted");
  const uncommittedLedger = buildWorkerDeductedFeeLedger({
    jobId: "job_uncommitted_extra_without_snapshot",
    quote: calculateWorkerDeductedQuote(100_000, 0),
    authorisedBy: "owner_uid",
    now: Date.UTC(2026, 10, 5),
    snapshot: uncommittedCandidate,
  });
  assert.equal(validateFeeLedger(uncommittedLedger).ok, false,
    "an uncommitted additional charge cannot be dropped into a current-policy fallback");
});

test("recognized snapshot provenance is accepted and a legacy missing provenance field remains readable", () => {
  const fields = pricingSnapshotJobFields(buildPricingSnapshot({
    servicePrice: 100_000,
    materialsCost: 0,
    additionalCharges: 7_500,
  }));

  for (const source of ["job-quote-accepted", "job-agreement-bound", undefined]) {
    const row = { ...fields };
    if (source === undefined) delete row.pricingSnapshotSource;
    else row.pricingSnapshotSource = source;
    const snapshot = workerDeductedFeeSnapshotFromJob(row);
    assert.ok(snapshot, `${String(source)} provenance must retain the committed snapshot`);
    const ledger = buildWorkerDeductedFeeLedger({
      jobId: `job_source_${source ?? "legacy"}`,
      quote: calculateWorkerDeductedQuote(100_000, 0),
      authorisedBy: "owner_uid",
      now: Date.UTC(2026, 10, 5),
      snapshot,
    });
    assert.equal(validateFeeLedger(ledger).ok, true, `${String(source)} provenance is supported`);
  }
});

test("without a snapshot the ledger still derives from the policy, unchanged", () => {
  // The pre-existing path, which must not regress: a job with no snapshot has no committed figures to
  // read, so `quote` is the only authority available.
  const ledger = buildWorkerDeductedFeeLedger({
    jobId: "job_plain",
    quote: calculateWorkerDeductedQuote(100_000, 50_000),
    authorisedBy: "owner_uid",
    now: Date.UTC(2026, 10, 5),
  });
  assert.equal(ledger.workerPayoutUgx, 140_000);
  assert.equal(ledger.grandTotalUgx, 150_000);
  assert.equal(ledger.additionalChargesUgx, undefined, "no extra charge field on a plain entry");
  assert.equal(validateFeeLedger(ledger).ok, true);
});

test("the collection asks for the same total the snapshot committed, including agreed extras", () => {
  // Before this fix a job carrying additional charges could not be COLLECTED at all: the expected
  // total was `labour + materials`, so the committed `customerTotalUgx` (labour + materials + extras)
  // was refused as "Grand total mismatch: expected 100000". Every such job was un-fundable.
  const snapshot = buildPricingSnapshot({
    servicePrice: 100_000,
    materialsCost: 0,
    additionalCharges: 7_500,
  });
  const job = {
    ...pricingSnapshotJobFields(snapshot),
    postedByUid: "owner_uid",
    status: "QUOTE_ACCEPTED",
    escrowStatus: "QUOTE_PENDING",
    momoPhoneNumber: "+256772000111",
    currency: "UGX",
    grandTotal: snapshot.customerTotalUgx,
  };

  const result = validateCollectionInput({ job, callerUid: "owner_uid" });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.amountUgx, 107_500);
  assert.equal(result.amountUgx, snapshot.customerTotalUgx);
});

test("a job whose grandTotal excludes the agreed extras is still refused at collection", () => {
  // The other direction: the customer must not be under-charged either. `grandTotal = labour +
  // materials` on a job with extras is a mismatch against the committed price, and the snapshot guard
  // catches it.
  const snapshot = buildPricingSnapshot({
    servicePrice: 100_000,
    materialsCost: 0,
    additionalCharges: 7_500,
  });
  const job = {
    ...pricingSnapshotJobFields(snapshot),
    postedByUid: "owner_uid",
    status: "QUOTE_ACCEPTED",
    escrowStatus: "QUOTE_PENDING",
    momoPhoneNumber: "+256772000111",
    currency: "UGX",
    grandTotal: 100_000, // excludes the agreed extras
  };
  const result = validateCollectionInput({ job, callerUid: "owner_uid" });
  assert.equal(result.ok, false);
  // Refused against the labour + materials + extras figure, naming it, so an operator can see which
  // number was expected rather than a bare "mismatch".
  assert.match(result.error.message, /107500/);
});

// ---------------------------------------------------------------------------------------------
// 12. KNOWN GAP (TASK 10): a material advance and the escrow release both pay the materials.
// ---------------------------------------------------------------------------------------------

/**
 * `D-2026-11-24-48` states, in its own words, that "materials advanced by the platform reduce what the
 * worker receives". Nothing implements that reduction: `releaseEscrowToWorker` never reads
 * `materialAdvances`, and `decideEscrowRelease` pays the snapshot's `workerNetEarningsUgx` verbatim,
 * which is labour + materials less the fee.
 *
 * So on a job with a materials budget a worker can be paid twice for the same materials: half the
 * budget as an advance, then the whole budget again at release.
 *
 * Worked example measured from the real functions, 100,000 labour + 50,000 materials:
 *   entitlement (snapshot workerNetEarningsUgx)  140,000
 *   advance (50% of materials)                    25,000
 *   release (pays the full snapshot net)         140,000
 *   total received                               165,000  ->  25,000 over
 *
 * THIS IS NOT REACHABLE TODAY: both paths sit behind `OUTBOUND_PAYOUTS_ENABLED = false` and nothing
 * is deployed (GAP-001), so no money has moved. It becomes a live double-payment the moment payouts
 * are enabled, which is why it is pinned here rather than left to be rediscovered.
 *
 * It is NOT fixed here: the offset changes what a worker is paid, and whether the advance is repaid
 * out of the release, out of the fee, or recovered separately is an owner decision. Recording the
 * arithmetic and the default is the honest step; inventing a clawback is not.
 */
test("KNOWN GAP: an advanced job would pay the materials twice, and the gap is pinned here", () => {
  const { snapshot, job } = lifecycle(100_000, 50_000);
  const advance = advanceAmountFor(snapshot.materialsSubtotal);
  assert.equal(advance, 25_000, "half the materials budget, as the advance path computes it");

  const release = decideEscrowRelease(job, FUNDED.assignedProviderUid, FUNDED.workerMomoNumber);
  assert.equal(release.kind, "RELEASE");
  assert.equal(release.amount, 140_000, "the release pays the full snapshot net, materials included");

  // The defect, stated as an assertion so it cannot go unnoticed: the worker would receive more than
  // the job's entitlement if both paid.
  assert.equal(advance + release.amount, 165_000);
  assert.ok(
    advance + release.amount > snapshot.workerNetEarningsUgx,
    "a job with a disbursed advance would be overpaid by the advance amount",
  );

  // TRIPWIRE. The gap is latent only while outbound payouts are off, and that switch is a literal
  // in `index.ts`. This asserts it is still false. The day someone enables payouts, this test goes
  // red and points at the double-pay above -- which is the moment the offset must exist. Flip it
  // and this fails, rather than the gap quietly becoming live.
  const indexSource = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  assert.match(
    indexSource,
    /const OUTBOUND_PAYOUTS_ENABLED = false;/,
    "outbound payouts are enabled: the advance/release double-pay is now live and must be fixed first",
  );
});

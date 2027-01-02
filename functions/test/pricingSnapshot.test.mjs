/**
 * D-2026-11-24-48: the committed pricing snapshot.
 *
 * The release path has always had a branch that pays `workerNetEarningsUgx` verbatim and nothing ever
 * wrote that field, so the branch could not be reached. These tests cover the module that now writes it,
 * and the property that matters most: the fee base is LABOUR, never the combined total.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { buildPricingSnapshot, pricingSnapshotJobFields, decideAgreementSnapshotWrite, hasExistingSnapshotEvidence } from "../lib/pricingSnapshot.js";

test("pricingSnapshot: 100,000 labour is 5,000 + 5,000 and nets the worker 90,000", () => {
  const snapshot = buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0 });

  assert.equal(snapshot.commissionUgx, 5_000);
  assert.equal(snapshot.maintenanceUgx, 5_000);
  assert.equal(snapshot.platformFeeUgx, 10_000);
  assert.equal(snapshot.workerNetEarningsUgx, 90_000);
  // The customer pays the agreed labour and not one shilling more -- no surcharge exists in this model.
  assert.equal(snapshot.customerTotalUgx, 100_000);
  assert.equal(snapshot.customerTotalUgx, snapshot.laborTotal);
});

test("pricingSnapshot: materials and reimbursables are paid in full and never charged", () => {
  const snapshot = buildPricingSnapshot({
    servicePrice: 100_000,
    materialsCost: 50_000,
    additionalCharges: 5_000,
  });

  // The fee is identical to the labour-only case: neither material nor reimbursable moved it.
  assert.equal(snapshot.commissionUgx, 5_000);
  assert.equal(snapshot.maintenanceUgx, 5_000);
  assert.equal(snapshot.laborTotal, 100_000, "the base stays labour, not the 155,000 total");

  // The worker receives materials and the reimbursable untouched, less only the labour deductions.
  assert.equal(snapshot.workerNetEarningsUgx, 90_000 + 50_000 + 5_000);
  assert.equal(snapshot.customerTotalUgx, 155_000);
});

test("pricingSnapshot: charging on the combined total would be a different, larger number", () => {
  // This is the mistake the module exists to make impossible, stated as arithmetic rather than prose:
  // 10% of 155,000 is 15,500 and 10% of 100,000 is 10,000. If the base ever becomes the total, this
  // assertion is what fails.
  const snapshot = buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 50_000, additionalCharges: 5_000 });
  const chargeOnTotal = Math.round(snapshot.customerTotalUgx * 0.1);
  assert.equal(snapshot.platformFeeUgx, 10_000);
  assert.notEqual(snapshot.platformFeeUgx, chargeOnTotal);
  assert.ok(snapshot.platformFeeUgx < chargeOnTotal, "the labour-only fee is the smaller one");
});

test("pricingSnapshot: the components reconcile exactly with the totals", () => {
  for (const [labour, materials, additional] of [
    [100_000, 0, 0],
    [100_000, 50_000, 5_000],
    [105, 0, 0],
    [5, 0, 0],
    [1, 0, 0],
    [7_777, 333, 0],
  ]) {
    const s = buildPricingSnapshot({ servicePrice: labour, materialsCost: materials, additionalCharges: additional });
    assert.equal(s.commissionUgx + s.maintenanceUgx, s.platformFeeUgx, "the two streams sum to the fee");
    assert.equal(s.laborTotal + s.materialsSubtotal + s.additionalChargesUgx, s.customerTotalUgx,
      "what the customer pays is the sum of what they agreed");
    assert.equal(s.customerTotalUgx - s.platformFeeUgx, s.workerNetEarningsUgx,
      "worker net is the customer total less the platform's fee -- nothing appears or vanishes");
    assert.ok(Number.isSafeInteger(s.workerNetEarningsUgx));
  }
});

test("pricingSnapshot: a zero labour base is refused rather than spread over materials", () => {
  // 0 labour and 50,000 of materials has no percentage to take. Falling back to the total would charge
  // commission on parts, so this throws instead.
  assert.throws(() => buildPricingSnapshot({ servicePrice: 0, materialsCost: 50_000 }), /greater than zero/);
});

test("pricingSnapshot: non-whole and negative amounts are refused", () => {
  assert.throws(() => buildPricingSnapshot({ servicePrice: 100.5, materialsCost: 0 }), /whole UGX/);
  assert.throws(() => buildPricingSnapshot({ servicePrice: 100_000, materialsCost: -1 }), /whole UGX/);
  assert.throws(() => buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0, additionalCharges: 1.5 }), /whole UGX/);
  assert.throws(() => buildPricingSnapshot({ servicePrice: Number.NaN, materialsCost: 0 }), /whole UGX/);
  assert.throws(() => buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0, additionalCharges: null }), /whole UGX/);
  assert.throws(() => buildPricingSnapshot({ servicePrice: Number.MAX_SAFE_INTEGER - 1, materialsCost: 1, additionalCharges: 1 }), /safe whole UGX/);
  assert.equal(buildPricingSnapshot({ servicePrice: Number.MAX_SAFE_INTEGER - 1, materialsCost: 1, additionalCharges: 0 }).customerTotalUgx, Number.MAX_SAFE_INTEGER);
});

test("pricingSnapshot: the written job fields are the ones the release path reads", () => {
  const fields = pricingSnapshotJobFields(buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0 }));

  // `escrowRelease` reads exactly these two; a rename here without a rename there would silently drop
  // the payout onto the legacy fallback.
  assert.equal(fields.laborTotal, 100_000);
  assert.equal(fields.workerNetEarningsUgx, 90_000);
  assert.equal(fields.pricingSnapshotVersion, "worker-deducted-v1");
  // A reader must be able to name the rate the money was taken at, not infer it.
  assert.equal(fields.pricingCommissionBps, 500);
  assert.equal(fields.pricingMaintenanceBps, 500);
});

test("agreement snapshot writer preserves exact existing prices and rejects partial or conflicting records", () => {
  const desired = pricingSnapshotJobFields(buildPricingSnapshot({ servicePrice: 80000, materialsCost: 45000 }));
  assert.equal(decideAgreementSnapshotWrite({ laborTotal: 80000, materialsSubtotal: 45000 }, desired), "WRITE");
  const quote = { ...desired, pricingSnapshotSource: "job-quote-accepted" };
  delete quote.additionalChargesUgx;
  assert.equal(decideAgreementSnapshotWrite(quote, desired), "KEEP");
  assert.equal(decideAgreementSnapshotWrite({ ...desired }, desired), "KEEP");
  for (const patch of [{ commissionUgx: 0 }, { pricingCommissionBps: 400 },
    { workerNetEarningsUgx: 1 }, { additionalChargesUgx: null }, { pricingSnapshotSource: "unknown" },
    { pricingSnapshotVersion: "older" }]) {
    assert.equal(decideAgreementSnapshotWrite({ ...quote, ...patch }, desired), "CONFLICT", JSON.stringify(patch));
  }
  for (const partial of [{ commissionUgx: 0 }, { pricingSnapshotVersion: null },
    { agreementBindingVersion: 1 }, { pricingSnapshotSource: "job-quote-accepted" }]) {
    assert.equal(decideAgreementSnapshotWrite(partial, desired), "CONFLICT", JSON.stringify(partial));
  }
});

test("pricingSnapshot: a committed snapshot pays the worker what the release path would", async () => {
  // The snapshot branch and the recompute branch must agree for a job priced today, or the branch being
  // reachable at all would change payouts. Checked directly rather than assumed.
  const { decideEscrowRelease } = await import("../lib/escrowRelease.js");
  const snapshot = buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 20_000 });
  const fields = pricingSnapshotJobFields(snapshot);

  const base = {
    status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    assignedProviderUid: "worker_1",
    escrowAmount: 120_000,
  };

  const withSnapshot = decideEscrowRelease({ ...base, ...fields }, "worker_1", "+256700000001");
  const withoutSnapshot = decideEscrowRelease(
    { ...base, laborTotal: 100_000, materialsSubtotal: 20_000 },
    "worker_1",
    "+256700000001",
  );

  assert.equal(withSnapshot.kind, "RELEASE");
  assert.equal(withoutSnapshot.kind, "RELEASE");
  assert.equal(withSnapshot.amount, withoutSnapshot.amount);
  assert.equal(withSnapshot.amount, 90_000 + 20_000);
});

test("pricingSnapshot: a snapshot payout with materials is not bounded by a labour-only escrow", async () => {
  // The first end-to-end run of a committed snapshot REJECTED the payout: the ceiling was the
  // client-written `escrowAmount`, which holds labour only, while the worker is owed labour less the
  // deductions PLUS materials. 117,000 against an 80,000 "escrow". Writing the snapshot was not enough
  // to make the branch work; the bound had to be the policy's own customer total.
  const { decideEscrowRelease } = await import("../lib/escrowRelease.js");
  const snapshot = buildPricingSnapshot({ servicePrice: 80_000, materialsCost: 45_000 });

  const decision = decideEscrowRelease(
    {
      status: "COMPLETED",
      escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
      assignedProviderUid: "worker_1",
      escrowAmount: 80_000, // labour only, as the client wrote it
      ...pricingSnapshotJobFields(snapshot),
    },
    "worker_1",
    "+256700000001",
  );

  assert.equal(decision.kind, "RELEASE", "a snapshot-bearing job with materials must be releasable");
  assert.equal(decision.amount, 117_000);
});

test("pricingSnapshot: a snapshot still cannot pay more than the customer was charged", async () => {
  // Loosening the bound must not remove it. A snapshot whose net exceeds its own customer total is
  // corrupt, and must be refused rather than paid.
  const { decideEscrowRelease } = await import("../lib/escrowRelease.js");
  const snapshot = buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0 });

  const decision = decideEscrowRelease(
    {
      status: "COMPLETED",
      escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
      assignedProviderUid: "worker_1",
      ...pricingSnapshotJobFields(snapshot),
      workerNetEarningsUgx: 250_000, // more than the 100,000 the customer paid
    },
    "worker_1",
    "+256700000001",
  );

  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /more than was collected/);
});

// INT-005: every newly priced job records the pricing policy version it was priced under, and a
// historical job that predates the stamp (no pricing fields at all) still validates -- it keeps its
// legacy path and is stamped only if it is priced now, never retro-priced by the decider.
test("INT-005: job fields stamp pricingPolicyVersion from the snapshot that priced them", () => {
  const snapshot = buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 10_000 });
  const fields = pricingSnapshotJobFields(snapshot);
  assert.equal(fields.pricingPolicyVersion, snapshot.policyVersion);
  assert.equal(typeof fields.pricingPolicyVersion, "string");
  assert.ok(fields.pricingPolicyVersion.trim().length > 0, "the stamp names a policy, it is not blank");
  // A second writer proposing a different policy version over a committed snapshot is a conflict,
  // exactly like a changed rate: the version is part of the committed price, not decoration.
  const desired = pricingSnapshotJobFields(buildPricingSnapshot({ servicePrice: 80_000, materialsCost: 0 }));
  assert.equal(
    decideAgreementSnapshotWrite({ ...desired, pricingPolicyVersion: "some-other-policy" }, desired),
    "CONFLICT",
  );
});

test("INT-005: an unpriced legacy job has no snapshot evidence and still validates", () => {
  // Historical jobs keep `pricingPolicyVersion` absent (null-equivalent) and no fee changes: the
  // decider must not treat their absence as a corrupt partial snapshot.
  for (const legacy of [{}, { escrowAmount: 50_000, budget: 50_000 }, { laborTotal: 50_000, materialsSubtotal: 0 }]) {
    assert.equal(hasExistingSnapshotEvidence(legacy), false, JSON.stringify(legacy));
  }
  const desired = pricingSnapshotJobFields(buildPricingSnapshot({ servicePrice: 50_000, materialsCost: 0 }));
  assert.equal(decideAgreementSnapshotWrite({}, desired), "WRITE", "legacy job prices normally when priced");
  assert.equal(decideAgreementSnapshotWrite({ escrowAmount: 50_000 }, desired), "WRITE");
});

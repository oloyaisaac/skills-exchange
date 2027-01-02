/**
 * D-2026-11-24-48: the price is committed when an accepted quote prices a job.
 *
 * `acceptJobAgreement` covers the formal-agreement path. The common path -- accept a worker's quote --
 * produced a priced job with no snapshot, so `escrowRelease` recomputed at release time. This module is
 * that missing writer, driven from the stored document rather than from a client.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { decidePricingSnapshot, SNAPSHOT_COMMITTED_STATUSES } from "../lib/quoteSnapshotTrigger.js";
import { decideEscrowRelease } from "../lib/escrowRelease.js";

const accepted = (overrides = {}) => ({ status: "ACCEPTED", escrowStatus: "QUOTE_PENDING", laborTotal: 100_000, materialsSubtotal: 0, ...overrides });

test("quoteSnapshotTrigger: an accepted, priced job gets the policy's numbers", () => {
  const decision = decidePricingSnapshot(accepted());
  assert.equal(decision.kind, "WRITE");
  const f = decision.fields;
  assert.equal(f.laborTotal, 100_000);
  assert.equal(f.commissionUgx, 5_000);
  assert.equal(f.maintenanceUgx, 5_000);
  assert.equal(f.platformFeeUgx, 10_000);
  assert.equal(f.workerNetEarningsUgx, 90_000);
  // The customer pays the agreed labour and nothing on top.
  assert.equal(f.customerTotalUgx, 100_000);
  assert.equal(f.pricingSnapshotVersion, "worker-deducted-v1");
  assert.equal(f.pricingSnapshotSource, "job-quote-accepted");
});

test("quoteSnapshotTrigger: materials are carried through and never charged", () => {
  const decision = decidePricingSnapshot(accepted({ materialsSubtotal: 40_000, grandTotal: 140_000 }));
  assert.equal(decision.kind, "WRITE");
  const f = decision.fields;
  assert.equal(f.commissionUgx, 5_000, "the fee is on labour, unchanged by materials");
  assert.equal(f.maintenanceUgx, 5_000);
  assert.equal(f.customerTotalUgx, 140_000);
  assert.equal(f.workerNetEarningsUgx, 130_000, "90,000 net labour + the 40,000 of materials");
});

test("quoteSnapshotTrigger: additional charges reconcile through customer and worker totals, not the fee base", () => {
  const decision = decidePricingSnapshot(accepted({
    materialsSubtotal: 50_000,
    additionalChargesUgx: 5_000,
    grandTotal: 155_000,
  }));
  assert.equal(decision.kind, "WRITE");
  const f = decision.fields;
  assert.equal(f.additionalChargesUgx, 5_000);
  assert.equal(f.commissionUgx, 5_000);
  assert.equal(f.maintenanceUgx, 5_000);
  assert.equal(f.platformFeeUgx, 10_000);
  assert.equal(f.customerTotalUgx, 155_000);
  assert.equal(f.workerNetEarningsUgx, 145_000);
  assert.equal(f.commissionUgx + f.maintenanceUgx, f.platformFeeUgx);
  assert.equal(f.customerTotalUgx - f.platformFeeUgx, f.workerNetEarningsUgx);
});

test("quoteSnapshotTrigger: a historical surcharge or conflicting collection amount is not re-priced", () => {
  for (const patch of [
    { platformFee: 10_000, grandTotal: 110_000 },
    { grandTotal: 101_000 },
    { grandTotal: "100000" },
    { grandTotal: undefined, budget: 99_000 },
    { escrowAmount: 100_000 },
  ]) {
    assert.equal(decidePricingSnapshot(accepted(patch)).kind, "REFUSE", JSON.stringify(patch));
  }
});

test("quoteSnapshotTrigger: a job in any other status is left alone", () => {
  for (const status of ["REQUESTED", "QUOTE_PENDING", "IN_PROGRESS", "COMPLETED", ""]) {
    const decision = decidePricingSnapshot(accepted({ status }));
    assert.equal(decision.kind, "SKIP");
    assert.equal(decision.reason, "not-committed-status", `status ${JSON.stringify(status)}`);
  }
});

test("quoteSnapshotTrigger: an existing snapshot is never overwritten", () => {
  // Re-deriving on every later update would reprice a job whose rate changed after acceptance, which is
  // the whole thing a snapshot prevents.
  const decision = decidePricingSnapshot(accepted({ pricingSnapshotVersion: "worker-deducted-v1" }));
  assert.equal(decision.kind, "SKIP");
  assert.equal(decision.reason, "already-snapshotted");
});

test("quoteSnapshotTrigger: a legacy job with no labour keeps the legacy payout path", () => {
  const decision = decidePricingSnapshot({ status: "ACCEPTED", escrowAmount: 50_000 });
  assert.equal(decision.kind, "SKIP");
  assert.equal(decision.reason, "no-labour");
});

test("quoteSnapshotTrigger: unusable figures are refused, never guessed", () => {
  for (const [label, job] of [
    ["zero labour", accepted({ laborTotal: 0 })],
    ["fractional labour", accepted({ laborTotal: 100_000.5 })],
    ["negative materials", accepted({ materialsSubtotal: -1 })],
    ["fractional materials", accepted({ materialsSubtotal: 0.5 })],
    ["non-numeric labour", accepted({ laborTotal: "100000" })],
    ["boolean labour", accepted({ laborTotal: true })],
    ["boolean materials", accepted({ materialsSubtotal: false })],
    ["array materials", accepted({ materialsSubtotal: [1] })],
    ["negative additional charges", accepted({ additionalChargesUgx: -1 })],
    ["fractional additional charges", accepted({ additionalChargesUgx: 0.5 })],
    ["null additional charges", accepted({ additionalChargesUgx: null })],
    ["unsafe combined total", accepted({ laborTotal: Number.MAX_SAFE_INTEGER, materialsSubtotal: 1 })],
    ["unsafe additional total", accepted({ laborTotal: Number.MAX_SAFE_INTEGER - 1, additionalChargesUgx: 2 })],
  ]) {
    const decision = decidePricingSnapshot(job);
    assert.equal(decision.kind, "REFUSE", label);
  }
});

test("quoteSnapshotTrigger: the committed snapshot is what the release path then pays", () => {
  // The end-to-end property: take the fields this trigger would write, put them on a job, and the
  // release policy must pay the worker without recomputing -- and without rejecting.
  const decision = decidePricingSnapshot(accepted({ materialsSubtotal: 45_000 }));
  assert.equal(decision.kind, "WRITE");

  const release = decideEscrowRelease(
    {
      status: "COMPLETED",
      escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
      assignedProviderUid: "worker_1",
      ...decision.fields,
    },
    "worker_1",
    "+256700000001",
  );

  assert.equal(release.kind, "RELEASE");
  // 80,000 would have been labour-only; this job's labour is 100,000 and materials 45,000.
  assert.equal(release.amount, 90_000 + 45_000);
});

test("quoteSnapshotTrigger: both pre-funding acceptance spellings are committed", () => {
  assert.deepEqual([...SNAPSHOT_COMMITTED_STATUSES], ["ACCEPTED", "QUOTE_ACCEPTED"]);
  assert.equal(decidePricingSnapshot(accepted({ status: "QUOTE_ACCEPTED" })).kind, "WRITE");
});

test("quote snapshot commit refuses stale events and preserves all concurrently written fields", async () => {
  const { commitQuotePricingSnapshot } = await import("../lib/quoteSnapshotReservation.js");
  const ref = { id: "job" };
  const event = accepted({ materialsSubtotal: 40_000, grandTotal: 140_000 });
  const decision = decidePricingSnapshot(event);
  function fake(current, exists = true, applyUpdates = false) {
    const calls = [];
    let stored = current;
    const db = { runTransaction: async fn => {
      calls.push("transaction");
      return fn({
        get: async got => { assert.equal(got, ref); return { exists, data: () => stored }; },
        update: (got, fields) => {
          assert.equal(got, ref);
          calls.push(fields);
          if (applyUpdates) stored = { ...stored, ...fields };
        },
      });
    } };
    return { db, calls, get current() { return stored; } };
  }

  const fresh = fake({ ...event, description: "unrelated change" });
  assert.equal((await commitQuotePricingSnapshot(fresh.db, ref, event)).kind, "WRITE");
  assert.deepEqual(fresh.calls, ["transaction", decision.fields]);

  // A duplicate event delivered after the first commit is a no-op, not a second pricing write.
  const replay = fake({ ...event }, true, true);
  assert.equal((await commitQuotePricingSnapshot(replay.db, ref, event)).kind, "WRITE");
  const firstCommit = { ...replay.current };
  assert.equal((await commitQuotePricingSnapshot(replay.db, ref, event)).kind, "STALE");
  assert.deepEqual(replay.current, firstCommit);
  assert.deepEqual(replay.calls, ["transaction", decision.fields, "transaction"]);

  for (const changed of [
    { status: "IN_PROGRESS" }, { laborTotal: 120_000 }, { materialsSubtotal: 50_000 },
    { grandTotal: 150_000 }, { budget: 1 }, { escrowStatus: "DEPOSIT_PROMPTED" },
    { platformFee: 10_000 }, { escrowAmount: 100_000 },
    { additionalChargesUgx: 1 }, { pricingSnapshotVersion: "agreement-version" },
    { commissionUgx: 9000 }, { workerNetEarningsUgx: 1 }, { pricingSnapshotSource: "agreement" },
  ]) {
    const concurrent = fake({ ...event, ...changed });
    assert.equal((await commitQuotePricingSnapshot(concurrent.db, ref, event)).kind, "STALE", JSON.stringify(changed));
    assert.deepEqual(concurrent.calls, ["transaction"], "stale event must not write");
  }
  for (const patch of [
    { activeCollectionId: "pending" }, { escrowLockedAt: 123 }, { releasePayoutRef: "payout" },
    { refundedUgx: 1 }, { materialAdvanceAmount: 1 }, { commissionUgx: 1 },
  ]) {
    // The event already contained the evidence; it must not be overwritten even without drift.
    const blockedEvent = { ...event, ...patch };
    const blocked = fake(blockedEvent);
    assert.equal((await commitQuotePricingSnapshot(blocked.db, ref, blockedEvent)).kind, "REFUSE", JSON.stringify(patch));
    assert.deepEqual(blocked.calls, ["transaction"]);
  }
  const removed = fake(undefined, false);
  assert.equal((await commitQuotePricingSnapshot(removed.db, ref, event)).kind, "STALE");
  assert.deepEqual(removed.calls, ["transaction"]);
  for (const other of [accepted({ status: "REQUESTED" }), accepted({ laborTotal: 0 })]) {
    const skipped = fake(other);
    assert.notEqual((await commitQuotePricingSnapshot(skipped.db, ref, other)).kind, "WRITE");
    assert.deepEqual(skipped.calls, [], "non-writing decision must not start a transaction");
  }
  await assert.rejects(() => commitQuotePricingSnapshot({ runTransaction: async () => { throw new Error("unavailable"); } }, ref, event), /unavailable/);
});

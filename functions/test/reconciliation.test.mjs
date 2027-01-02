/** Offline payout triage: never treat synthetic observations as settlement evidence. */
import test from "node:test";
import assert from "node:assert/strict";
import { decideReconciliation, buildReconciliationReport, reportLine } from "../lib/reconciliation.js";

const payout = (overrides = {}) => ({
  payoutId: "PAYOUT-job-1", amount: 120000, currency: "UGX", status: "PAYOUT_PENDING",
  providerReferenceId: "uuid-1", createdAt: 1000, ...overrides,
});
const observation = (overrides = {}) => ({
  kind: "ok", status: "SUCCESSFUL", amount: 120000, currency: "UGX", referenceId: "uuid-1", ...overrides,
});

test("payout triage never settles or credits even on matching success or failure", () => {
  for (const stored of ["PAYOUT_PENDING", "PAYOUT_FAILED", "PAYOUT_SUCCESSFUL", "NEEDS_RECONCILIATION"]) {
    for (const status of ["SUCCESSFUL", "FAILED"]) {
      const action = decideReconciliation(payout({ status: stored }), observation({ status }));
      assert.equal(action.kind, "FLAG");
      assert.equal(action.status, "NEEDS_RECONCILIATION");
      assert.equal(action.walletCreditUgx, undefined);
      assert.match(action.note, /review/);
    }
  }
});

test("unavailable provider leaves outcome unknown", () => {
  for (const kind of ["networkError", "providerError", "providerTimeout"]) {
    const action = decideReconciliation(payout(), { kind });
    assert.equal(action.kind, "NOOP");
    assert.match(action.note, /unknown/);
  }
});

test("reference evidence must be present, exact, and unambiguous", () => {
  for (const referenceId of [undefined, null, "", "  ", " uuid-1", "different"]) {
    assert.equal(decideReconciliation(payout(), observation({ referenceId })).kind, "FLAG");
  }
  for (const providerReferenceId of [undefined, null, "", "uuid-1 ", "different"]) {
    assert.equal(decideReconciliation(payout({ providerReferenceId }), observation()).kind, "FLAG");
  }
  assert.match(decideReconciliation(payout(), observation({ referenceId: "different" })).note, /mismatch/);
});

test("missing, mismatched, unsafe, or non-integer amounts never settle", () => {
  for (const amount of [undefined, null, 0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "120000", 1]) {
    const result = decideReconciliation(payout(), observation({ amount }));
    assert.equal(result.kind, "FLAG");
    assert.match(result.note, /amount/);
  }
  for (const amount of [undefined, null, 0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(decideReconciliation(payout({ amount }), observation()).kind, "FLAG");
  }
});

test("currency and statuses do not default to success", () => {
  for (const currency of [undefined, null, "", "USD", "ugx"]) {
    assert.equal(decideReconciliation(payout(), observation({ currency })).kind, "FLAG");
    assert.equal(decideReconciliation(payout({ currency }), observation()).kind, "FLAG");
  }
  assert.equal(decideReconciliation(payout(), observation({ status: "PENDING" })).kind, "NOOP");
  for (const status of [undefined, null, "", "REJECTED", "successful", "not-a-status"]) {
    assert.equal(decideReconciliation(payout(), observation({ status })).kind, "FLAG");
  }
});

test("offline report counts flags and unknowns without reporting settlement or credit", () => {
  const now = 10000000;
  const report = buildReconciliationReport({
    now, staleAfterMs: 300000,
    payouts: [payout({ payoutId: "fresh", createdAt: now - 1 }), payout({ payoutId: "ok" }),
      payout({ payoutId: "pending" }), payout({ payoutId: "bad" }), payout({ payoutId: "unreadable" })],
    providerFor: (view) => {
      if (view.payoutId === "fresh" || view.payoutId === "unreadable") throw Error("provider unavailable");
      if (view.payoutId === "pending") return observation({ status: "PENDING" });
      if (view.payoutId === "bad") return observation({ amount: 1 });
      return observation();
    },
  });
  assert.equal(report.checked, 4);
  assert.equal(report.flagged, 2);
  assert.equal(report.unchanged, 1);
  assert.equal(report.unreadable, 1);
  assert.equal(report.settled, 0);
  assert.equal(report.creditedUgx, 0);
  assert.ok(!report.items.some((item) => item.payoutId === "fresh"));
  assert.match(reportLine(report), /settled=0/);
});

test("invalid timestamps do not make historical payouts look fresh", () => {
  for (const createdAt of [undefined, null, 0, NaN, Infinity, "10000"]) {
    const report = buildReconciliationReport({ now: 10000, staleAfterMs: 100, payouts: [payout({ createdAt })], providerFor: () => observation() });
    assert.equal(report.checked, 1);
    assert.equal(report.flagged, 1);
  }
});

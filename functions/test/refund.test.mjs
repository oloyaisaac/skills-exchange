/** REM-027: refund policy. */
import test from "node:test";
import assert from "node:assert/strict";
import { decideRefund, buildRefundPayload, summariseRefundHistory } from "../lib/refund.js";

const settled = {
  amount: 50000,
  currency: "UGX",
  status: "SUCCESSFUL",
  successEvidenceVersion: 1,
  escrowLockedAt: 1234,
  providerReferenceId: "ref-1",
};

test("a partial or full refund of a settled payment is allowed", () => {
  assert.deepEqual(decideRefund(settled, 20000), {
    kind: "REFUND",
    amount: 20000,
    providerReferenceId: "ref-1",
    currency: "UGX",
  });
  assert.equal(decideRefund(settled, 50000).kind, "REFUND");
});

test("unsettled, over-amount, duplicate and missing references are rejected", () => {
  for (const decision of [
    decideRefund(undefined, 1000),
    decideRefund({ ...settled, status: "PENDING" }, 1000),
    decideRefund(settled, 50001),
    decideRefund(settled, 0),
    decideRefund(settled, 1000, true),
    decideRefund({ ...settled, providerReferenceId: "" }, 1000),
  ]) {
    assert.equal(decision.kind, "REJECT");
  }
});

test("the provider payload carries a stable external id", () => {
  assert.deepEqual(buildRefundPayload(15000, "UGX", "job_1"), {
    amount: "15000",
    currency: "UGX",
    externalId: "job_1",
    payerMessage: "Skills Exchange escrow refund",
    payeeNote: "Refund for a cancelled or disputed job",
  });
});

// ---------------------------------------------------------------------------------------------
// REM-027: the cap is the money LEFT, not the settled amount.
//
// The bug these pin: `requested <= settled` was the only ceiling, so 20,000 then 50,000 returned
// 70,000 against a 50,000 collection. The per-job claim did not catch it either -- it refused the
// second refund outright, which stranded the resident's remaining money instead of over-refunding.
// ---------------------------------------------------------------------------------------------

const settled50 = {
  amount: 50000,
  currency: "UGX",
  status: "SUCCESSFUL",
  successEvidenceVersion: 1,
  escrowLockedAt: 1234,
  providerReferenceId: "ref-1",
};

test("a second refund is capped at what is left after the first", () => {
  // 20,000 already committed, so at most 30,000 remains of a 50,000 collection.
  const history = { settledOrInFlightUgx: 20000 };
  assert.equal(decideRefund(settled50, 30000, false, history).kind, "REFUND");
  assert.equal(decideRefund(settled50, 30001, false, history).kind, "REJECT",
    "one unit over what is left must be refused");
});

test("the over-refund this defect produced is refused", () => {
  // The exact sequence: 20,000 refunded, then a full 50,000 requested on the same collection.
  // Before the fix this was the settled-amount check and it PASSED.
  const decision = decideRefund(settled50, 50000, false, { settledOrInFlightUgx: 20000 });
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /30000/);
});

test("a fully refunded collection has nothing left to refund", () => {
  const decision = decideRefund(settled50, 1, false, { settledOrInFlightUgx: 50000 });
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /Nothing left to refund/);

  // ...and neither does one whose committed refunds exceed the collection, which is the state a
  // historical over-refund leaves behind. It must still refuse rather than compute a negative.
  assert.equal(decideRefund(settled50, 1, false, { settledOrInFlightUgx: 70000 }).kind, "REJECT");
});

test("no history means the full settled amount is still available", () => {
  // The default argument must not silently make the function stricter for every existing caller.
  assert.deepEqual(decideRefund(settled50, 50000), {
    kind: "REFUND",
    amount: 50000,
    providerReferenceId: "ref-1",
    currency: "UGX",
  });
});

test("a failed refund history remains blocked until reconciliation evidence exists", () => {
  // A status label alone is not proof that the provider moved no money. Production reservation
  // refuses failed rows for reconciliation; the pure policy must not let one silently free balance.
  const history = summariseRefundHistory([{ amount: 20000, status: "FAILED" }]);
  assert.equal(history.failedUgx, 20000);
  assert.equal(history.settledOrInFlightUgx, 0);
  const decision = decideRefund(settled50, 50000, false, history);
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /reconcil/i);
});

test("in-flight and unverifiable refunds count against the balance", () => {
  const rows = [
    { amount: 10000, status: "SUCCESS" },
    { amount: 5000, status: "PENDING" },
    { amount: 3000, status: "RESERVED" },
    { amount: 2000, status: "NEEDS_RECONCILIATION" },
    { amount: 7000, status: "something_new" },
    { amount: 1000, status: "FAILED" },
  ];
  const history = summariseRefundHistory(rows);
  assert.equal(history.settledOrInFlightUgx, 27000, "every non-FAILED state is committed");
  assert.equal(history.failedUgx, 1000);
  assert.equal(decideRefund(settled50, 23000, false, history).kind, "REJECT",
    "a failed row without independent non-payment evidence requires reconciliation");

  // Without the failed row, 27,000 committed leaves 23,000 of the original 50,000.
  const resolvedRows = summariseRefundHistory(rows.filter(row => row.status !== "FAILED"));
  assert.equal(decideRefund(settled50, 23000, false, resolvedRows).kind, "REFUND");
  assert.equal(decideRefund(settled50, 23001, false, resolvedRows).kind, "REJECT");
});

test("malformed or unsafe history amounts cannot be coerced to zero and unlock a refund", () => {
  for (const amount of ["garbage", -5000, null, undefined, 0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(
      () => summariseRefundHistory([{ amount, status: "SUCCESS" }]),
      /invalid.*amount/i,
      `history amount ${String(amount)} must be rejected`,
    );
  }
  for (const history of [
    { settledOrInFlightUgx: "garbage" },
    { settledOrInFlightUgx: -1 },
    { settledOrInFlightUgx: 1.5 },
    { settledOrInFlightUgx: Number.MAX_SAFE_INTEGER + 1 },
    { failedUgx: "garbage" },
    { failedUgx: -1 },
    null,
    [],
  ]) {
    assert.equal(decideRefund(settled50, 50000, false, history).kind, "REJECT",
      `invalid refund history ${String(history)} must not open the full balance`);
  }
});

test("a history total beyond safe integer precision requires reconciliation", () => {
  assert.throws(
    () => summariseRefundHistory([
      { amount: Number.MAX_SAFE_INTEGER, status: "SUCCESS" },
      { amount: 1, status: "SUCCESS" },
    ]),
    /total.*safe integer/i,
  );
});

test("refunds require positive safe whole-shilling settlement and request amounts", () => {
  const tx = { status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1234, amount: 100_000, providerReferenceId: "ref", currency: "UGX" };
  for (const amount of [0, -1, 0.5, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN]) {
    assert.equal(decideRefund(tx, amount).kind, "REJECT");
  }
  assert.equal(decideRefund(tx, 1).kind, "REFUND");
  assert.equal(decideRefund(tx, 100_000).kind, "REFUND");
  assert.equal(decideRefund(tx, 100_001).kind, "REJECT");
  assert.equal(decideRefund({ ...tx, amount: 100_000.5 }, 1).kind, "REJECT");
});

test("provider refund request only accepts confirmed acceptance codes; uncertainty requires reconciliation", async () => {
  const { refundRequestDisposition } = await import("../lib/refund.js");
  for (const code of [200, 201, 202]) assert.equal(refundRequestDisposition(code), "ACCEPTED");
  for (const code of [0, 400, 404, 408, 429, 500, 503]) assert.equal(refundRequestDisposition(code), "RECONCILE");
});

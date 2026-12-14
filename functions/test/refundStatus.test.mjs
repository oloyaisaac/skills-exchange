/**
 * R08-P2-07: refund status polling and the effect of a partial refund.
 *
 * The reviewer's finding: a refund was written as PENDING and never polled (so a rejected refund
 * stayed "pending" for ever), and a partial refund flipped the job to REFUND_PENDING without reducing
 * the escrow — the worker could still be released money that had gone back to the resident.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { decideRefundStatus, applyRefundToEscrow, advanceStillFunded, customerPaidUgx } from "../lib/refundStatus.js";

const refund = (overrides = {}) => ({
  refundRef: "REFUND-1",
  jobId: "job-1",
  amount: 20000,
  currency: "UGX",
  status: "PENDING",
  providerReferenceId: "uuid-1",
  ...overrides,
});

test("refund: a terminal refund is never re-opened", () => {
  for (const status of ["SUCCESS", "FAILED"]) {
    const action = decideRefundStatus(refund({ status }), { kind: "ok", status: "SUCCESSFUL" });
    assert.equal(action.kind, "NOOP");
    assert.equal(action.note, "already terminal");
  }
});

test("refund: an unreachable provider leaves the refund pending", () => {
  for (const kind of ["provider_error", "provider_timeout", "networkError"]) {
    const action = decideRefundStatus(refund(), { kind });
    assert.equal(action.kind, "NOOP");
  }
});

test("refund: SUCCESSFUL settles; a different amount is flagged instead of accepted", () => {
  const settled = decideRefundStatus(refund(), { kind: "ok", status: "SUCCESSFUL", amount: 20000 });
  assert.equal(settled.kind, "SETTLE");
  assert.equal(settled.status, "SUCCESS");

  const asString = decideRefundStatus(refund(), { kind: "ok", status: "SUCCESS", amount: "20000" });
  assert.equal(asString.status, "SUCCESS", "a provider that reports the amount as a string still settles");

  const mismatch = decideRefundStatus(refund(), { kind: "ok", status: "SUCCESSFUL", amount: 25000 });
  assert.equal(mismatch.kind, "FLAG");
  assert.equal(mismatch.status, "NEEDS_RECONCILIATION");
});

test("refund: FAILED/REJECTED settles as failed, PENDING stays pending, unknown is flagged", () => {
  assert.equal(decideRefundStatus(refund(), { kind: "ok", status: "FAILED" }).status, "FAILED");
  assert.equal(decideRefundStatus(refund(), { kind: "ok", status: "REJECTED" }).status, "FAILED");
  assert.equal(decideRefundStatus(refund(), { kind: "ok", status: "PENDING" }).kind, "NOOP");
  assert.equal(decideRefundStatus(refund(), { kind: "ok", status: "???" }).kind, "FLAG");
});

test("escrow: a partial refund reduces the escrow and keeps the remainder payable", () => {
  const after = applyRefundToEscrow({ fundedUgx: 100000, previouslyRefundedUgx: 0, refundAmountUgx: 30000 });
  assert.equal(after.remainingEscrowUgx, 70000);
  assert.equal(after.refundedTotalUgx, 30000);
  assert.equal(after.fullyRefunded, false);
  assert.equal(after.escrowStatus, "FUNDS_LOCKED_IN_ESCROW", "the rest is still owed to the worker");
});

test("escrow: a second partial refund accumulates, and a full refund closes the escrow", () => {
  const second = applyRefundToEscrow({ fundedUgx: 100000, previouslyRefundedUgx: 30000, refundAmountUgx: 20000 });
  assert.equal(second.remainingEscrowUgx, 50000);
  assert.equal(second.refundedTotalUgx, 50000);

  const full = applyRefundToEscrow({ fundedUgx: 100000, previouslyRefundedUgx: 50000, refundAmountUgx: 50000 });
  assert.equal(full.remainingEscrowUgx, 0);
  assert.equal(full.fullyRefunded, true);
  assert.equal(full.escrowStatus, "REFUNDED");
});

test("escrow: a refund larger than the funding never drives the escrow negative", () => {
  const over = applyRefundToEscrow({ fundedUgx: 50000, previouslyRefundedUgx: 0, refundAmountUgx: 80000 });
  assert.equal(over.remainingEscrowUgx, 0);
  assert.equal(over.refundedTotalUgx, 50000, "the excess is a reconciliation discrepancy, not an escrow credit");
  assert.equal(over.fullyRefunded, true);

  const garbage = applyRefundToEscrow({ fundedUgx: "nonsense", refundAmountUgx: null });
  assert.equal(garbage.remainingEscrowUgx, 0);
  assert.equal(garbage.fullyRefunded, true);
});

test("advance: a partially refunded escrow can still fund an advance, but no more than what remains", () => {
  assert.equal(advanceStillFunded(70000, 20000), true);
  assert.equal(advanceStillFunded(15000, 20000), false);
  assert.equal(advanceStillFunded(0, 1), false);
  assert.equal(advanceStillFunded(70000, 0), false);
});

test("escrow: under-counting prior refunds over-states what is still payable", () => {
  // R15c: this is why `previousRefundedUgx` must be computed from EVERY settled refund, not from the
  // first N the query happened to return. `applyRefundToEscrow` is clamped, so a wrong
  // `previouslyRefunded` does not throw -- it silently leaves too much escrow standing, and standing
  // escrow is money the worker can still be released.
  //
  // The numbers: 10,000 funded, thirty SUCCESS refunds of 300 = 9,000 already returned, so 500 of
  // the 10,000 is genuinely left. A read capped at twenty rows sees 6,000 returned and believes 3,500
  // is left. Three thousand escrow units that no longer exist -- per job, and nothing about the
  // arithmetic looks wrong at either step.
  const truth = applyRefundToEscrow({ fundedUgx: 10_000, previouslyRefundedUgx: 9_000, refundAmountUgx: 500 });
  assert.equal(truth.remainingEscrowUgx, 500);
  assert.equal(truth.fullyRefunded, false);

  const truncated = applyRefundToEscrow({ fundedUgx: 10_000, previouslyRefundedUgx: 6_000, refundAmountUgx: 500 });
  assert.equal(truncated.remainingEscrowUgx, 3_500);

  // The difference is the bug, stated as a number a reviewer can check.
  assert.equal(truncated.remainingEscrowUgx - truth.remainingEscrowUgx, 3_000);
});

// ---------------------------------------------------------------------------------------------
// TASK 11: what the customer paid, from whichever field priced the job.
//
// A job priced under D-2026-11-24-48 carries `customerTotalUgx` and NEITHER `grandTotal` nor
// `escrowAmount`. Three readers each wrote their own chain and each omitted it, so a policy-priced
// job looked unpaid to all three:
//   `cancelJob`        -> collectedUgx 0, so refundOwedUgx 0 for a resident who paid 150,000
//   the refund path    -> funded 100,000 on a 150,000 job, so a 100,000 partial refund recorded
//                         `fullyRefunded: true` with 50,000 still owed
//   `escrowAlerting`   -> amount undefined, so a funded job graded UNREADABLE and atRiskUgx was 0
// ---------------------------------------------------------------------------------------------

test("customerPaidUgx reads a policy-priced job from customerTotalUgx", () => {
  // The exact field set `pricingSnapshotJobFields` writes.
  assert.equal(customerPaidUgx({ customerTotalUgx: 150_000 }), 150_000);
  // It wins over the legacy fields when both are somehow present.
  assert.equal(customerPaidUgx({ customerTotalUgx: 150_000, grandTotal: 165_000 }), 150_000);
  // Legacy rows keep working.
  assert.equal(customerPaidUgx({ grandTotal: 165_000 }), 165_000);
  assert.equal(customerPaidUgx({ escrowAmount: 100_000 }), 100_000);
  assert.equal(customerPaidUgx({ budget: 80_000 }), 80_000);
  assert.equal(customerPaidUgx({ laborTotal: 100_000 }), 100_000);
});

test("customerPaidUgx refuses a value it cannot read rather than coercing it to a number", () => {
  // A string, a fraction or a negative is skipped, and a job with none of the fields is undefined --
  // never 0, which would read as "nothing at risk" / "nothing owed".
  assert.equal(customerPaidUgx({ customerTotalUgx: "150000" }), undefined);
  assert.equal(customerPaidUgx({ customerTotalUgx: 150_000.5 }), undefined);
  assert.equal(customerPaidUgx({ customerTotalUgx: -1, grandTotal: 165_000 }), 165_000);
  assert.equal(customerPaidUgx({ customerTotalUgx: 0 }), undefined);
  assert.equal(customerPaidUgx({}), undefined);
});

test("a partial refund on a policy-priced job is no longer recorded as fully refunded", () => {
  // The consequence of the old chain, run on the real arithmetic: 100,000 labour + 50,000 materials,
  // a 100,000 partial refund of a 150,000 collection.
  const funded = customerPaidUgx({ customerTotalUgx: 150_000 });
  assert.equal(funded, 150_000);

  const after = applyRefundToEscrow({ fundedUgx: funded, previouslyRefundedUgx: 0, refundAmountUgx: 100_000 });
  assert.equal(after.remainingEscrowUgx, 50_000, "50,000 is still owed to the resident");
  assert.equal(after.fullyRefunded, false);
  assert.equal(after.escrowStatus, "FUNDS_LOCKED_IN_ESCROW");

  // What the old chain produced: it fell through to laborTotal (100,000).
  const oldFunded = 100_000;
  const oldAfter = applyRefundToEscrow({ fundedUgx: oldFunded, previouslyRefundedUgx: 0, refundAmountUgx: 100_000 });
  assert.equal(oldAfter.fullyRefunded, true, "the defect, pinned");
  assert.equal(oldAfter.remainingEscrowUgx, 0);
});

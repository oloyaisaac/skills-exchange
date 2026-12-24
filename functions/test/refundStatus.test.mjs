/**
 * R08-P2-07: refund status polling and the effect of a partial refund.
 *
 * The reviewer's finding: a refund was written as PENDING and never polled (so a rejected refund
 * stayed "pending" for ever), and a partial refund flipped the job to REFUND_PENDING without reducing
 * the escrow — the worker could still be released money that had gone back to the resident.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { decideRefundStatus, applyRefundToEscrow, advanceStillFunded, customerPaidUgx, resolveRefundFunding } from "../lib/refundStatus.js";
import { cancelJob as cancelJobDecision } from "../lib/cancellation.js";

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
    const action = decideRefundStatus(refund({ status }), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESSFUL" });
    assert.equal(action.kind, "NOOP");
    assert.equal(action.note, "already terminal");
  }
});

test("refund: unavailable or uncertain provider evidence requires reconciliation", () => {
  for (const kind of ["provider_error", "provider_timeout", "not_found", "malformed"]) {
    const action = decideRefundStatus(refund(), { kind });
    assert.equal(action.kind, "FLAG", `${kind} must not leave the refund apparently pending`);
    assert.equal(action.status, "NEEDS_RECONCILIATION");
    assert.match(action.note, new RegExp(`provider ${kind}`));
  }
});

test("refund: SUCCESSFUL settles; a different amount is flagged instead of accepted", () => {
  const settled = decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESSFUL", amount: 20000, currency: "UGX" });
  assert.equal(settled.kind, "SETTLE");
  assert.equal(settled.status, "SUCCESS");

  const asString = decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESS", amount: "20000", currency: "UGX" });
  assert.equal(asString.status, "SUCCESS", "a provider that reports the amount as a string still settles");

  const mismatch = decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESSFUL", amount: 25000 });
  assert.equal(mismatch.kind, "FLAG");
  assert.equal(mismatch.status, "NEEDS_RECONCILIATION");
});

test("refund: FAILED/REJECTED settles as failed, PENDING stays pending, unknown is flagged", () => {
  assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "FAILED" }).status, "FAILED");
  assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "REJECTED" }).status, "FAILED");
  assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "PENDING" }).kind, "NOOP");
  assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "???" }).kind, "FLAG");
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
  assert.equal(over.refundedTotalUgx, 80000, "record the actual refund, including the reconciliation discrepancy");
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
  assert.equal(customerPaidUgx({}), undefined);
});

// FIFTH READER, AND THE ORDER THAT WAS ALREADY THERE.
//
// `customerPaidUgx`'s first version flattened the legacy chains into one order and skipped a zero.
// Both choices were wrong, and the second one's failure is pinned here: a legacy never-funded row
// carries `escrowAmount: 0` next to its quoted `grandTotal`, and `cancelJob` has always read
// `escrowAmount` FIRST precisely so that such a row owes nothing. Putting `grandTotal` in front of it
// made the cancellation handler test fail: a job nobody had paid for was reported as owing 400,000.
//
// So: ZERO IS AN ANSWER, and each caller keeps its own precedence (`customerTotalUgx` is the only
// field this function insists on putting first).
test("a zero escrowAmount means nothing was collected, not 'look at grandTotal'", () => {
  // The never-funded fixture from `functions/test/handlers/cancelJob.emulator.mjs`.
  const unfunded = { escrowAmount: 0, grandTotal: 400_000 };
  // cancelJob's own order (the default here) sees the zero and stops.
  assert.equal(customerPaidUgx(unfunded), 0);
  // A later `customerTotalUgx` still wins: a snapshot-priced job genuinely owes its committed total.
  assert.equal(customerPaidUgx({ ...unfunded, customerTotalUgx: 420_000 }), 420_000);
});

test("each caller keeps its own legacy precedence, with customerTotalUgx always first", () => {
  const both = { escrowAmount: 100_000, grandTotal: 165_000 };

  // cancelJob's default: escrowAmount first, so a legacy zero means "never funded".
  assert.equal(customerPaidUgx(both), 100_000);
  // The refund path's chain: grandTotal first, then laborTotal, then budget (its original order).
  assert.equal(customerPaidUgx(both, ["grandTotal", "laborTotal", "budget"]), 165_000);
  // The invoice readers' chain: grandTotal then budget, as `jobInvoicing` reads them.
  assert.equal(customerPaidUgx(both, ["grandTotal", "budget"]), 165_000);

  // And in every order, a snapshot job's committed total comes before any legacy field.
  const priced = { ...both, customerTotalUgx: 150_000 };
  assert.equal(customerPaidUgx(priced), 150_000);
  assert.equal(customerPaidUgx(priced, ["grandTotal", "laborTotal", "budget"]), 150_000);
  assert.equal(customerPaidUgx(priced, ["grandTotal", "budget"]), 150_000);
});

test("a zero customerTotalUgx is the committed price and is not skipped for a legacy field", () => {
  // A snapshot job priced at 0 cannot exist (the quote refuses a non-positive labour base), but if
  // one were written, its COMMITTED total is the answer -- falling through to a retired surcharge
  // field would invent a price the policy never charged.
  assert.equal(customerPaidUgx({ customerTotalUgx: 0, grandTotal: 165_000 }), 0);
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

test("the never-funded cancellation fixture still owes nothing, through the real decision", () => {
  // The end-to-end shape of the regression `customerPaidUgx`'s first version caused: the handler test
  // `a job that was never funded cancels cleanly with nothing owed` seeds exactly this row and
  // asserts `refundOwedUgx === 0`. Flattening the chain to `grandTotal` first made it 400,000.
  //
  // Pinned here at the decision level because the emulator test that caught it could not be run
  // locally: without this, the only thing standing between the regression and a green build was
  // Firestore.
  const job = { status: "REQUESTED", escrowStatus: "QUOTE_PENDING", escrowAmount: 0, grandTotal: 400_000, laborTotal: 400_000 };
  const collected = Math.round(Number(customerPaidUgx(job) ?? 0));
  assert.equal(collected, 0, "a job nobody paid for has collected nothing");

  const outcome = cancelJobDecision(
    {
      cancelledBy: "client",
      scenario: "A",
      collectedUgx: collected,
      laborTotalUgx: 400_000,
      agreedNonRefundableCostsUgx: 0,
      workStarted: false,
      completedBps: 0,
    },
    {
      policyVersion: "unapproved-default",
      approvedForProduction: false,
      clientLateCancellationBps: 0,
      providerNoShowCompensationBps: 0,
      platformMayRetainCancellationFee: false,
    },
  );
  const refundOwedUgx = collected > 0 ? Math.min(collected, outcome.refundUgx) : 0;
  assert.equal(refundOwedUgx, 0, "a failed cancel must never report a refund the resident never paid");

  // The funded counterpart still owes the full collection.
  const funded = { status: "IN_PROGRESS", escrowStatus: "FUNDS_LOCKED_IN_ESCROW", escrowAmount: 400_000, grandTotal: 400_000, laborTotal: 400_000 };
  assert.equal(customerPaidUgx(funded), 400_000);
});

test("refund initiation preserves terminal escrow and recognises a prior payout reference", async () => {
  const { refundPendingEscrowStatus } = await import("../lib/refundStatus.js");
  assert.equal(refundPendingEscrowStatus("RELEASED_TO_WORKER", "PAYOUT-job"), "RELEASED_TO_WORKER");
  assert.equal(refundPendingEscrowStatus("REFUNDED", null), "REFUNDED");
  assert.equal(refundPendingEscrowStatus("REFUND_PENDING", "PAYOUT-job"), "RELEASED_TO_WORKER");
  assert.equal(refundPendingEscrowStatus("FUNDS_LOCKED_IN_ESCROW", null), "REFUND_PENDING");
});

test("partial and full post-release refunds preserve the release and do not assert an escrow balance", () => {
  for (const amount of [30_000, 100_000]) {
    const after = applyRefundToEscrow({ fundedUgx: 100_000, refundAmountUgx: amount,
      currentEscrowStatus: "RELEASED_TO_WORKER", releasePayoutRef: "PAYOUT-job" });
    assert.equal(after.escrowStatus, "RELEASED_TO_WORKER");
    assert.equal(after.refundedTotalUgx, amount);
    assert.equal(after.remainingEscrowUgx, null);
    assert.equal(after.fullyRefunded, amount === 100_000);
  }
});

test("terminal refunds remain terminal, including a legacy pending state with a release reference", () => {
  const input = { fundedUgx: 100_000, refundAmountUgx: 10_000 };
  const alreadyRefunded = applyRefundToEscrow({ ...input, currentEscrowStatus: "REFUNDED" });
  assert.equal(alreadyRefunded.escrowStatus, "REFUNDED");
  assert.equal(alreadyRefunded.remainingEscrowUgx, null);
  const legacy = applyRefundToEscrow({ ...input, currentEscrowStatus: "REFUND_PENDING", releasePayoutRef: "PAYOUT-job" });
  assert.equal(legacy.escrowStatus, "RELEASED_TO_WORKER");
  assert.equal(legacy.remainingEscrowUgx, null);
});

test("refund after release cannot make an owner eligible for another release or advance", async () => {
  const { decideEscrowRelease } = await import("../lib/escrowRelease.js");
  const { decideMaterialAdvance } = await import("../lib/materialAdvance.js");
  const job = { postedByUid: "owner", assignedProviderUid: "worker", status: "COMPLETED",
    escrowStatus: "RELEASED_TO_WORKER", releasePayoutRef: "PAYOUT-job", materialsSubtotal: 40_000, laborTotal: 60_000 };
  const after = applyRefundToEscrow({ fundedUgx: 100_000, refundAmountUgx: 10_000,
    currentEscrowStatus: job.escrowStatus, releasePayoutRef: job.releasePayoutRef });
  const updated = { ...job, escrowStatus: after.escrowStatus };
  assert.equal(decideEscrowRelease(updated, "worker", "+256700000001").kind, "ALREADY_RELEASED");
  assert.equal(decideMaterialAdvance(updated, "owner").kind, "REJECT");
  assert.equal(decideMaterialAdvance(updated, "admin").code, "permission-denied");
  assert.equal(decideMaterialAdvance(updated, "worker").code, "permission-denied");
  // Already-regressed historical rows are not rewritten, but their release reference still blocks money.
  const regressed = { ...updated, escrowStatus: "FUNDS_LOCKED_IN_ESCROW" };
  assert.equal(decideEscrowRelease(regressed, "worker", "+256700000001").kind, "REJECT");
  assert.equal(decideMaterialAdvance(regressed, "owner").kind, "REJECT");
});

test("partially refunded escrow cannot release or advance more than remains", async () => {
  const { decideEscrowRelease } = await import("../lib/escrowRelease.js");
  const { decideMaterialAdvance } = await import("../lib/materialAdvance.js");
  const job = { postedByUid: "owner", assignedProviderUid: "worker", status: "COMPLETED",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW", materialsSubtotal: 40_000, laborTotal: 60_000 };
  const release = j => decideEscrowRelease(j, "worker", "+256700000001").kind;
  const advance = j => decideMaterialAdvance(j, "owner").kind;
  assert.equal(release(job), "RELEASE");
  assert.equal(advance(job), "ALLOW");
  assert.equal(release({ ...job, remainingEscrowUgx: 19_999 }), "REJECT");
  assert.equal(advance({ ...job, remainingEscrowUgx: 19_999 }), "REJECT");
  assert.equal(advance({ ...job, remainingEscrowUgx: 20_000 }), "ALLOW");
  for (const bad of [null, -1, 1.5, "100000"]) {
    assert.equal(release({ ...job, remainingEscrowUgx: bad }), "REJECT");
    assert.equal(advance({ ...job, remainingEscrowUgx: bad }), "REJECT");
  }
});

test("provider refund success with malformed amount or mismatched currency requires reconciliation", () => {
  for (const amount of ["bad", 20_000.5, Infinity]) {
    assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESS", amount }).kind, "FLAG");
  }
  assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESS", amount: 20_000, currency: "USD" }).kind, "FLAG");
  assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESS", amount: 20_000, currency: "ugx" }).kind, "SETTLE");
  // FULL-013: the old expectation certified success without ANY amount/currency evidence.
  // Strengthen it to require reconciliation rather than preserving an unsafe success assertion.
  assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESS" }).kind, "FLAG");
});

test("cancellation distinguishes a snapshot quote from collected money and refuses uncertain states", async () => {
  const { cancellationCollectedUgx } = await import("../lib/refundStatus.js");
  const quoted = { escrowStatus: "QUOTE_PENDING", customerTotalUgx: 150000, escrowAmount: 0 };
  assert.equal(cancellationCollectedUgx(quoted), 0);
  assert.equal(cancellationCollectedUgx({ ...quoted, activeCollectionId: "MOMO-pending" }), undefined);
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowLockedByTransactionId: "MOMO-success" }), undefined);
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowLockedAt: 1234 }), undefined);
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowStatus: "DEPOSIT_PROMPTED" }), undefined);
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowStatus: "RELEASED_TO_WORKER" }), undefined);
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowStatus: "FUNDS_LOCKED_IN_ESCROW" }), 150000);
  assert.equal(cancellationCollectedUgx({ escrowStatus: "FUNDS_LOCKED_IN_ESCROW" }), undefined);
  for (const refundEvidence of [
    { refundedUgx: 10000 }, { refundedUgx: "bad" }, { remainingEscrowUgx: 140000 },
    { remainingEscrowUgx: null }, { lastRefundRef: "REFUND-1" }, { refundEscrowReconciliationRequired: true },
  ]) {
    assert.equal(cancellationCollectedUgx({ ...quoted, escrowStatus: "FUNDS_LOCKED_IN_ESCROW", ...refundEvidence }), undefined);
  }
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowStatus: "FUNDS_LOCKED_IN_ESCROW", refundedUgx: 0 }), 150000);
});


test("FULL-013: provider success without exact positive amount evidence requires reconciliation", () => {
  for (const amount of [undefined, null, "", " ", true, false, "2e4", "0x4e20", "20000oops", 0, -1, 20000.5, NaN, Infinity]) {
    const result = decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESSFUL", amount, currency: "UGX" });
    assert.equal(result.kind, "FLAG", String(amount));
    assert.equal(result.status, "NEEDS_RECONCILIATION");
  }
});

test("FULL-013: provider success requires both stored and observed currency evidence", () => {
  for (const currency of [undefined, null, "", "USD"]) {
    assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESSFUL", amount: 20000, currency }).kind, "FLAG");
    assert.equal(decideRefundStatus(refund({ currency }), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESSFUL", amount: 20000, currency: "UGX" }).kind, "FLAG");
  }
});

test("FULL-013: malformed stored amounts cannot be certified by coercible provider data", () => {
  for (const amount of [null, 0, -1, 1.5, "20000", Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(decideRefundStatus(refund({ amount }), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESSFUL", amount, currency: "UGX" }).kind, "FLAG");
  }
  assert.equal(decideRefundStatus(refund(), { operation: "REFUND_STATUS", operationReference: "REFUND-1", kind: "ok", status: "SUCCESSFUL", amount: "20000.00", currency: "UGX" }).kind, "SETTLE");
});


test("FULL-013: collection status and wrong refund identity never certify a refund", () => {
  const money = { kind: "ok", status: "SUCCESSFUL", amount: 20000, currency: "UGX" };
  for (const evidence of [{}, { operation: "COLLECTION_STATUS", operationReference: "REFUND-1" },
    { operation: "REFUND_STATUS", operationReference: "other-refund" },
    { operation: "REFUND_STATUS", operationReference: "" }]) {
    assert.equal(decideRefundStatus(refund(), { ...money, ...evidence }).kind, "FLAG");
    assert.equal(decideRefundStatus(refund(), { ...money, ...evidence, status: "FAILED" }).kind, "FLAG");
  }
  assert.equal(decideRefundStatus(refund(), { ...money, operation: "REFUND_STATUS", operationReference: "REFUND-1" }).kind, "SETTLE");

  for (const status of ["SUCCESSFUL", "FAILED", "REJECTED"]) {
    const collection = decideRefundStatus(refund(), {
      kind: "collection_status", operationReference: "collection-ref", status, amount: 20000, currency: "UGX",
    });
    assert.equal(collection.kind, "FLAG", `collection ${status} must not settle a refund`);
  }
  assert.equal(decideRefundStatus(refund(), {
    kind: "collection_status", operationReference: "collection-ref", status: "PENDING",
  }).kind, "NOOP");
});

test("FULL-001: refund escrow uses only the exact applied collection and parks unverifiable history", () => {
  const job = { postedByUid: "owner", activeCollectionId: "payment", escrowLockedByTransactionId: "payment" };
  const payment = { transactionId: "payment", jobId: "job", clientUid: "owner", amount: 150000, currency: "UGX",
    status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1234 };
  assert.deepEqual(resolveRefundFunding("job", job, "payment", payment), {
    kind: "VERIFIED", collectionId: "payment", fundedUgx: 150000,
  });

  const invalid = [
    ["bad job id", "job/child", job, "payment", payment, "invalid_job_binding"],
    ["mismatched collection pointer", "job", job, "other-payment", payment, "collection_binding_missing"],
    ["missing active marker", "job", { ...job, activeCollectionId: undefined }, "payment", payment, "collection_binding_missing"],
    ["missing applied pointer", "job", { ...job, escrowLockedByTransactionId: undefined }, "payment", payment, "collection_binding_missing"],
    ["missing payment row", "job", job, "payment", null, "collection_missing"],
    ["wrong job", "job", job, "payment", { ...payment, jobId: "other-job" }, "collection_binding_mismatch"],
    ["wrong payer", "job", job, "payment", { ...payment, clientUid: "other-owner" }, "collection_binding_mismatch"],
    ["wrong embedded transaction id", "job", job, "payment", { ...payment, transactionId: "other-payment" }, "collection_binding_mismatch"],
    ["legacy collection status alias", "job", job, "payment", { ...payment, status: "SUCCESS" }, "collection_success_unverified"],
    ["unapplied success", "job", job, "payment", { ...payment, escrowLockedAt: null }, "collection_success_unverified"],
    ["wrong currency", "job", job, "payment", { ...payment, currency: "USD" }, "collection_currency_invalid"],
    ["malformed amount", "job", job, "payment", { ...payment, amount: "150000" }, "collection_amount_invalid"],
  ];
  for (const [label, jobId, jobData, collectionId, paymentData, reason] of invalid) {
    assert.deepEqual(resolveRefundFunding(jobId, jobData, collectionId, paymentData), {
      kind: "RECONCILIATION_REQUIRED", reason,
    }, label);
  }

  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function applyRefundEffect(");
  const end = source.indexOf("/** Read a refund without provider calls", start);
  assert.ok(start >= 0 && end > start, "the refund effect source section is present");
  const effectSource = source.slice(start, end);
  assert.match(effectSource, /resolveRefundFunding\(jobId, current, collectionId, payment\)/);
  assert.match(effectSource, /tx\.get\(db\.collection\("momo_transactions"\)\.doc\(collectionId\)\)/);
  assert.match(effectSource, /remainingEscrowUgx: null/,
    "unverifiable funding must block payout rather than assume a job-price fallback");
  const historyRead = effectSource.indexOf('const previousSnap = await db.collection("refunds")');
  const historyGuard = effectSource.lastIndexOf("try {", historyRead);
  const protectedFailure = effectSource.indexOf("} catch (error) {", historyRead);
  const failClosedWrite = effectSource.indexOf("remainingEscrowUgx: null", protectedFailure);
  assert.ok(historyRead >= 0 && historyGuard >= 0 && historyGuard < historyRead &&
    protectedFailure > historyRead && failClosedWrite > protectedFailure,
  "history query/cap failures must enter the same null-balance reconciliation path");
  assert.doesNotMatch(effectSource, /customerPaidUgx\(/);
  assert.doesNotMatch(effectSource, /db\.collection\("momo_transactions"\)[\s\S]{0,180}\.where\(/,
    "refund funding must not select an unordered legacy SUCCESS row");
});

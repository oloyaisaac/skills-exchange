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

import { decideRefundStatus, applyRefundToEscrow, advanceStillFunded, customerPaidUgx, resolveRefundFunding, resolveRefundEffectHistory } from "../lib/refundStatus.js";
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
// Legacy customer-price field resolution for non-settlement readers.
//
// A job priced under D-2026-11-24-48 carries `customerTotalUgx` and may not carry `grandTotal` or
// `escrowAmount`. This helper preserves field precedence for legacy price/display readers. It does NOT
// prove that the customer paid: cancellation/refund funding must use an exact applied collection and
// its versioned provider evidence instead.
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

// Legacy customer-price precedence still preserves an explicit zero. Settlement paths no longer use
// this helper as evidence that any amount was actually collected.
test("customer price readers preserve a zero escrowAmount ahead of legacy quote fields", () => {
  const unfunded = { escrowAmount: 0, grandTotal: 400_000 };
  assert.equal(customerPaidUgx(unfunded), 0);
  assert.equal(customerPaidUgx({ ...unfunded, customerTotalUgx: 420_000 }), 420_000);
});

test("each caller keeps its own legacy precedence, with customerTotalUgx always first", () => {
  const both = { escrowAmount: 100_000, grandTotal: 165_000 };

  // The legacy default order: escrowAmount first, preserving an explicit zero over a quote field.
  assert.equal(customerPaidUgx(both), 100_000);
  // The old refund-price reader order: grandTotal first, then laborTotal, then budget.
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

test("cancellation uses zero only for a verified unfunded quote and requires collection evidence when funded", async () => {
  const { cancellationCollectedUgx } = await import("../lib/refundStatus.js");
  const unfunded = {
    status: "REQUESTED", escrowStatus: "QUOTE_PENDING", escrowAmount: 0, grandTotal: 400_000,
    laborTotal: 400_000,
  };
  const collected = cancellationCollectedUgx(unfunded);
  assert.equal(collected, 0, "a quote-pending job with no collection markers is unfunded");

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
  assert.equal(refundOwedUgx, 0, "a quote is not a paid amount");

  const funded = {
    status: "IN_PROGRESS", escrowStatus: "FUNDS_LOCKED_IN_ESCROW", escrowAmount: 400_000,
    activeCollectionId: "payment", escrowLockedByTransactionId: "payment", escrowLockedAt: 1234,
  };
  assert.equal(cancellationCollectedUgx(funded), undefined,
    "a job price or escrow label without the payment row is not collection evidence");
  assert.equal(cancellationCollectedUgx(funded, 375_000), 375_000,
    "a cancellation amount comes from the verified collection, not the job's quoted fields");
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

test("cancellation uses the exact applied collection amount, never a quote or job-price fallback", async () => {
  const { cancellationCollectedUgx } = await import("../lib/refundStatus.js");
  const quoted = { escrowStatus: "QUOTE_PENDING", customerTotalUgx: 150000, escrowAmount: 0 };
  assert.equal(cancellationCollectedUgx(quoted), 0);
  assert.equal(cancellationCollectedUgx({ ...quoted, activeCollectionId: "MOMO-pending" }), undefined);
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowLockedByTransactionId: "MOMO-success" }), undefined);
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowLockedAt: 1234 }), undefined);
  for (const malformedMarker of [
    { activeCollectionId: "" }, { escrowLockedByTransactionId: "" },
    { escrowLockedAt: 0 }, { releasePayoutRef: "" },
  ]) {
    assert.equal(cancellationCollectedUgx({ ...quoted, ...malformedMarker }), undefined,
      "present but malformed payment markers require review");
  }
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowStatus: "DEPOSIT_PROMPTED" }), undefined);
  assert.equal(cancellationCollectedUgx({ ...quoted, escrowStatus: "RELEASED_TO_WORKER" }), undefined);

  const funded = {
    ...quoted,
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    activeCollectionId: "payment",
    escrowLockedByTransactionId: "payment",
    escrowLockedAt: 1234,
  };
  assert.equal(cancellationCollectedUgx(funded), undefined,
    "a quote and job escrow label do not replace verified collection evidence");
  assert.equal(cancellationCollectedUgx({ ...funded, activeCollectionId: "other" }, 150000), undefined,
    "the active and applied collection pointers must match");
  assert.equal(cancellationCollectedUgx({ ...funded, escrowLockedByTransactionId: undefined }, 150000), undefined,
    "the applied collection pointer is required");
  assert.equal(cancellationCollectedUgx(funded, 150000), 150000);
  assert.equal(cancellationCollectedUgx(funded, 0), undefined,
    "a funded cancellation cannot infer a zero amount from malformed evidence");
  assert.equal(cancellationCollectedUgx(funded, "150000"), undefined,
    "amounts are never coerced from strings");

  for (const refundEvidence of [
    { refundedUgx: 10000 }, { refundedUgx: "bad" }, { remainingEscrowUgx: 140000 },
    { remainingEscrowUgx: null }, { lastRefundRef: "REFUND-1" }, { refundEscrowReconciliationRequired: true },
  ]) {
    assert.equal(cancellationCollectedUgx({ ...funded, ...refundEvidence }, 150000), undefined);
  }
  assert.equal(cancellationCollectedUgx({ ...funded, refundedUgx: 0 }, 150000), 150000);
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
  const job = { postedByUid: "owner", activeCollectionId: "payment", escrowLockedByTransactionId: "payment", escrowLockedAt: 1234 };
  const payment = { transactionId: "payment", jobId: "job", clientUid: "owner", provider: "MTN_MOMO",
    providerExternalId: "job", jobReferenceEvidenceVersion: 1, amount: 150000, currency: "UGX",
    providerReferenceId: "provider-ref", status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1234 };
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
    ["missing job-reference version", "job", job, "payment", { ...payment, jobReferenceEvidenceVersion: undefined }, "collection_job_reference_unverified"],
    ["wrong provider external job id", "job", job, "payment", { ...payment, providerExternalId: "other-job" }, "collection_job_reference_unverified"],
    ["legacy collection status alias", "job", job, "payment", { ...payment, status: "SUCCESS" }, "collection_success_unverified"],
    ["unapplied success", "job", job, "payment", { ...payment, escrowLockedAt: null }, "collection_success_unverified"],
    ["fractional collection escrow marker", "job", job, "payment", { ...payment, escrowLockedAt: 1.5 }, "collection_success_unverified"],
    ["fractional job escrow marker", "job", { ...job, escrowLockedAt: 1.5 }, "payment", payment, "job_escrow_application_missing"],
    ["wrong currency", "job", job, "payment", { ...payment, currency: "USD" }, "collection_currency_invalid"],
    ["malformed amount", "job", job, "payment", { ...payment, amount: "150000" }, "collection_amount_invalid"],
  ];
  for (const [label, jobId, jobData, collectionId, paymentData, reason] of invalid) {
    assert.deepEqual(resolveRefundFunding(jobId, jobData, collectionId, paymentData), {
      kind: "RECONCILIATION_REQUIRED", reason,
    }, label);
  }

  const indexSource = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const start = indexSource.indexOf("async function applyRefundEffect(");
  const end = indexSource.indexOf("/** Read a refund without provider calls", start);
  assert.ok(start >= 0 && end > start, "the refund effect callable wiring is present");
  const effectWrapper = indexSource.slice(start, end);
  assert.match(effectWrapper, /applyRefundEscrowEffect\(\s*db/,
    "the status/reconciliation callable must delegate to the tested production transaction helper");
  assert.match(indexSource, /await applyRefundEffect\(refundRef, refund\)/,
    "provider-confirmed status results must route through the same effect helper");
  const effectSource = readFileSync(new URL("../src/refundEscrowEffect.ts", import.meta.url), "utf8");
  assert.match(effectSource, /resolveRefundFunding\(jobId, current, collectionId, payment\)/);
  assert.match(effectSource, /tx\.get\(db\.collection\("momo_transactions"\)\.doc\(collectionId\)\)/);
  assert.match(effectSource, /remainingEscrowUgx: null/,
    "unverifiable funding must block payout rather than assume a job-price fallback");
  const historyRead = effectSource.indexOf('const previousSnap = await tx.get(db.collection("refunds")');
  const historyGuard = effectSource.lastIndexOf("try {", historyRead);
  const protectedFailure = effectSource.indexOf("} catch (error) {", historyRead);
  const failClosedWrite = effectSource.indexOf("remainingEscrowUgx: null", protectedFailure);
  assert.ok(historyRead >= 0 && historyGuard >= 0 && historyGuard < historyRead &&
    protectedFailure > historyRead && failClosedWrite > protectedFailure,
  "transactional history query/cap failures must enter the same null-balance reconciliation path");
  assert.match(effectSource, /tx\.get\(db\.collection\("refund_reservation_locks"\)\.doc\(jobId\)\)/,
    "the escrow-effect transaction must serialize with concurrent per-job refund reservations");
  assert.match(effectSource, /resolveRefundEffectHistory\(/,
    "the effect must account for every non-current refund state and refuse unsafe history");
  assert.doesNotMatch(effectSource, /\.where\("status",\s*"==",\s*"SUCCESS"\)/,
    "filtering to SUCCESS would silently treat in-flight and failed history as zero");
  assert.doesNotMatch(effectSource, /customerPaidUgx\(/);
  assert.doesNotMatch(effectSource, /db\.collection\("momo_transactions"\)[\s\S]{0,180}\.where\(/,
    "refund funding must not select an unordered legacy SUCCESS row");
});

test("FULL-001 / D-2026-11-24-80: refund escrow history counts unresolved rows and parks failures", () => {
  const resolved = resolveRefundEffectHistory([
    { id: "older-success", amount: 20_000, status: "SUCCESS" },
    { id: "older-pending", amount: 10_000, status: "PENDING" },
    { id: "older-reserved", amount: 3_000, status: "RESERVED" },
    { id: "older-unknown", amount: 5_000, status: "FUTURE_STATUS" },
    // The exact current provider-confirmed operation is added by applyRefundToEscrow even if its
    // stored row has a conflicting status, so it must not be counted twice or block its own effect.
    { id: "current-refund", amount: 12_000, status: "FAILED" },
  ], "current-refund");
  assert.deepEqual(resolved, { kind: "VERIFIED", previouslyRefundedUgx: 38_000 });

  assert.deepEqual(resolveRefundEffectHistory([
    { id: "older-success", amount: 20_000, status: "SUCCESS" },
    { id: "older-failed", amount: 1_000, status: "FAILED" },
  ], "current-refund"), {
    kind: "RECONCILIATION_REQUIRED", reason: "failed_history_requires_reconciliation",
  });

  for (const amount of ["20,000", 0, -1, 1.5, undefined, Number.MAX_SAFE_INTEGER + 1]) {
    assert.deepEqual(resolveRefundEffectHistory([
      { id: "malformed", amount, status: "SUCCESS" },
    ], "current-refund"), {
      kind: "RECONCILIATION_REQUIRED", reason: "invalid_history",
    }, `malformed history amount ${String(amount)} must not become zero`);
  }
  assert.deepEqual(resolveRefundEffectHistory([
    { id: "large", amount: Number.MAX_SAFE_INTEGER, status: "SUCCESS" },
    { id: "overflow", amount: 1, status: "PENDING" },
  ], "current-refund"), {
    kind: "RECONCILIATION_REQUIRED", reason: "invalid_history",
  });
  assert.deepEqual(resolveRefundEffectHistory([], "bad/ref"), {
    kind: "RECONCILIATION_REQUIRED", reason: "invalid_refund_reference",
  });
});

import test from "node:test";
import assert from "node:assert/strict";
import { hasNoJobLevelMoneyMovementEvidence } from "../lib/pricingSafety.js";

test("new pricing snapshots require a clear pre-funding job state", () => {
  const clear = { escrowStatus: "QUOTE_PENDING" };
  assert.equal(hasNoJobLevelMoneyMovementEvidence(clear), true);
  assert.equal(hasNoJobLevelMoneyMovementEvidence({ ...clear, refundedUgx: 0, materialAdvanceStatus: "NONE", materialAdvanceAmount: 0 }), true);
  for (const patch of [
    { escrowStatus: undefined }, { escrowStatus: "FUNDS_LOCKED_IN_ESCROW" }, { escrowStatus: "REFUNDED" },
    { activeCollectionId: "pending" }, { activeCollectionId: "" }, { escrowLockedAt: 1 },
    { escrowLockedByTransactionId: "old" }, { releasePayoutRef: "payout" }, { lastRefundRef: "refund" },
    { refundedUgx: 1 }, { refundedUgx: null }, { remainingEscrowUgx: 0 },
    { refundEscrowReconciliationRequired: true }, { materialAdvanceStatus: "REQUESTED" },
    { materialAdvanceAmount: 1 },
  ]) assert.equal(hasNoJobLevelMoneyMovementEvidence({ ...clear, ...patch }), false, JSON.stringify(patch));
});

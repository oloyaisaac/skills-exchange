import type { Firestore } from "firebase-admin/firestore";
import {
  applyRefundToEscrow,
  resolveRefundEffectHistory,
  resolveRefundFunding,
} from "./refundStatus";

type RefundEffectErrorCode = "not-found" | "failed-precondition";
type RefundEffectErrorFactory = (
  code: RefundEffectErrorCode,
  message: string,
  details?: Record<string, unknown>,
) => Error;

/**
 * Apply a provider-confirmed refund against the exact funded escrow.
 *
 * This is the transaction body used by the refund-status callable and scheduled reconciler. The
 * per-job reservation lock is read together with the bounded all-status history so a concurrent
 * reservation changes a document version visible to this transaction even when Firestore would not
 * otherwise report a phantom row from the history query. Local FakeFirestore coverage exercises this
 * transaction and its reservation interaction; it does not enable or emulate a provider status API.
 */
export async function applyRefundEscrowEffect(
  db: Firestore,
  refundRef: string,
  refund: Record<string, unknown>,
  serverTimestamp: () => unknown,
  makeError: RefundEffectErrorFactory,
): Promise<void> {
  const rawJobId = refund.jobId;
  if (typeof rawJobId !== "string" || rawJobId.length === 0 ||
      rawJobId.trim() !== rawJobId || rawJobId.includes("/")) {
    throw makeError(
      "failed-precondition",
      "Provider-confirmed refund has an invalid job binding; manual reconciliation is required.",
      { reason: "invalid_refund_job_id", refundRef },
    );
  }
  const jobId = rawJobId;
  const rawRefundAmount = refund.amount;

  // A bounded history read is not permission to treat omitted rows as zero. Read every state, count
  // non-FAILED states conservatively, and park any FAILED/malformed/overflow/capped history. Reaching
  // the cap is a refusal because a truncated history cannot establish the full balance.
  const MAX_REFUND_HISTORY = 500;
  const jobRef = db.collection("jobs").doc(jobId);

  // Read the job, per-job refund reservation fence, exact collection, and bounded full refund history
  // in the same transaction that writes the escrow effect. This serializes the balance calculation
  // with new refund reservations and retries if a queried history row changes before commit.
  let escrow: {
    remainingEscrowUgx: number | null;
    refundedTotalUgx: number;
    fullyRefunded: boolean;
    notificationUserId: string;
  };
  let refundedThisTime: number;
  try {
    // This effect is a separate financial boundary: do not rely on the status reader's validation or
    // normalize a malformed persisted amount into zero/a nearby integer. Throw inside the fail-closed
    // block below so the catch path invalidates the previously payable escrow balance.
    if (typeof rawRefundAmount !== "number" || !Number.isSafeInteger(rawRefundAmount) || rawRefundAmount <= 0) {
      throw makeError(
        "failed-precondition",
        "Provider-confirmed refund has an invalid stored amount; remaining escrow requires manual reconciliation.",
        { reason: "invalid_current_refund_amount", refundRef },
      );
    }
    refundedThisTime = rawRefundAmount;
    escrow = await db.runTransaction(async (tx) => {
      const fresh = await tx.get(jobRef);
      if (!fresh.exists) {
        throw makeError("not-found", "Refund settled but job no longer exists; reconcile manually.");
      }
      const current = fresh.data() || {};
      // Refund reservations update this deterministic lock. Reading it pins the effect to that
      // reservation generation, so a concurrent newly reserved refund forces a transaction retry.
      await tx.get(db.collection("refund_reservation_locks").doc(jobId));
      const previousSnap = await tx.get(db.collection("refunds")
        .where("jobId", "==", jobId)
        .limit(MAX_REFUND_HISTORY));
      if (previousSnap.size >= MAX_REFUND_HISTORY) {
        throw makeError(
          "failed-precondition",
          "This job has too many refunds to reconcile automatically. Flag it for manual reconciliation.",
        );
      }
      const history = resolveRefundEffectHistory(previousSnap.docs.map((doc) => ({
        id: doc.id,
        amount: doc.get("amount"),
        status: doc.get("status"),
      })), refundRef);
      if (history.kind !== "VERIFIED") {
        throw makeError(
          "failed-precondition",
          "Refund history requires reconciliation before the remaining escrow can be calculated.",
          { reason: history.reason, refundRef },
        );
      }
      const previouslyRefunded = history.previouslyRefundedUgx;
      const collectionId = current.escrowLockedByTransactionId;
      let payment: Record<string, unknown> | null = null;
      if (typeof collectionId === "string" && collectionId && collectionId.trim() === collectionId && !collectionId.includes("/")) {
        const paymentSnap = await tx.get(db.collection("momo_transactions").doc(collectionId));
        if (paymentSnap.exists) payment = paymentSnap.data() || null;
      }
      const funding = resolveRefundFunding(jobId, current, collectionId, payment);
      const notificationUserId = typeof current.postedByUid === "string" ? current.postedByUid : "";
      if (funding.kind !== "VERIFIED") {
        tx.update(jobRef, {
          remainingEscrowUgx: null,
          refundEscrowReconciliationRequired: true,
          lastRefundRef: refundRef,
          updatedAt: serverTimestamp(),
        });
        return { remainingEscrowUgx: null, refundedTotalUgx: 0, fullyRefunded: false, notificationUserId };
      }

      const result = applyRefundToEscrow({
        fundedUgx: funding.fundedUgx,
        previouslyRefundedUgx: previouslyRefunded,
        refundAmountUgx: refundedThisTime,
        currentEscrowStatus: current.escrowStatus,
        releasePayoutRef: current.releasePayoutRef,
      });
      tx.update(jobRef, {
        escrowStatus: result.escrowStatus,
        refundedUgx: result.refundedTotalUgx,
        remainingEscrowUgx: result.remainingEscrowUgx,
        ...(result.remainingEscrowUgx === null || result.refundedTotalUgx > funding.fundedUgx
          ? { refundEscrowReconciliationRequired: true } : {}),
        lastRefundRef: refundRef,
        updatedAt: serverTimestamp(),
      });
      return { ...result, notificationUserId };
    });
  } catch (error) {
    // The provider outcome is already confirmed, so a refund-history read/cap failure or effect
    // transaction error must not leave the previous escrow balance payable. Null is invalid at payout.
    try {
      await jobRef.update({
        remainingEscrowUgx: null,
        refundEscrowReconciliationRequired: true,
        lastRefundRef: refundRef,
        updatedAt: serverTimestamp(),
      });
    } catch {
      throw makeError(
        "failed-precondition",
        "A provider-confirmed refund could not be applied or safely blocked; manual reconciliation is required before any payout.",
        { refundRef },
      );
    }
    throw error;
  }

  await db.collection("notifications").add({
    userId: escrow.notificationUserId,
    type: escrow.fullyRefunded ? "REFUND_COMPLETED" : "REFUND_PARTIAL",
    jobId,
    message: escrow.remainingEscrowUgx === null
      ? `UGX ${refundedThisTime} was refunded. The remaining escrow balance requires reconciliation.`
      : escrow.fullyRefunded
        ? `Your escrow for this job was refunded (UGX ${escrow.refundedTotalUgx}).`
        : `UGX ${refundedThisTime} of your escrow was refunded; UGX ${escrow.remainingEscrowUgx} is still held for the job.`,
    createdAt: serverTimestamp(),
    read: false,
  }).catch(() => undefined);
}

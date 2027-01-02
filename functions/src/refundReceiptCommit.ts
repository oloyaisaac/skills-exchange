import type { Firestore } from "firebase-admin/firestore";
import { isSafeIdentifier } from "./paymentContract";
import {
  buildRefundPaymentReceipt,
  refundReceiptDocumentId,
  sameRefundReceiptBinding,
  type RefundPaymentReceipt,
  type VerifiedRefundProviderEvidence,
} from "./paymentReceipt";

export type RefundReceiptCommitResult =
  | { ok: true; receiptId: string; created: boolean; receipt: RefundPaymentReceipt }
  | { ok: false; reason: "refund_missing" | "refund_state_conflict" | "collection_binding_invalid" | "collection_missing" | "receipt_evidence_mismatch" | "receipt_collision" };

/**
 * Atomically persist exact verified refund evidence and its payer receipt.
 *
 * A provider-confirmed refund must not be recorded as successful without its immutable receipt. The
 * reservation binds the refund to a payer and the exact collection document; this transaction checks
 * that binding again, creates the deterministic receipt once, and records the provider evidence on the
 * refund. A collision or incomplete binding is returned for reconciliation, never overwritten.
 */
export async function commitConfirmedRefundReceipt(
  db: Firestore,
  refundId: string,
  evidence: VerifiedRefundProviderEvidence,
  serverTimestamp: () => unknown,
): Promise<RefundReceiptCommitResult> {
  if (!isSafeIdentifier(refundId)) return { ok: false, reason: "collection_binding_invalid" };
  const refundRef = db.collection("refunds").doc(refundId);
  return db.runTransaction(async tx => {
    const refundSnapshot = await tx.get(refundRef);
    if (!refundSnapshot.exists) return { ok: false as const, reason: "refund_missing" as const };
    const refund: Record<string, unknown> = { ...(refundSnapshot.data() || {}), refundRef: refundId };
    const storedStatus = typeof refund.status === "string" ? refund.status.trim().toUpperCase() : "";
    const collectionId = refund.collectionTransactionId;
    if (!isSafeIdentifier(collectionId)) {
      return { ok: false as const, reason: "collection_binding_invalid" as const };
    }
    const collectionRef = db.collection("momo_transactions").doc(collectionId);
    const collectionSnapshot = await tx.get(collectionRef);
    if (!collectionSnapshot.exists) return { ok: false as const, reason: "collection_missing" as const };
    const receipt = buildRefundPaymentReceipt(refund, evidence, collectionSnapshot.data() || {});
    if (!receipt) return { ok: false as const, reason: "receipt_evidence_mismatch" as const };

    const receiptId = refundReceiptDocumentId(refundId);
    const receiptRef = db.collection("payment_receipts").doc(receiptId);
    const existing = await tx.get(receiptRef);
    if (existing.exists && !sameRefundReceiptBinding(existing.data() || {}, receipt)) {
      return { ok: false as const, reason: "receipt_collision" as const };
    }
    if (storedStatus === "SUCCESS") {
      // A concurrent poll may reach the same settled operation with a later local check time. Keep
      // the first immutable receipt/evidence rather than replacing or falsely colliding with it.
      if (!existing.exists) return { ok: false as const, reason: "refund_state_conflict" as const };
      return {
        ok: true as const,
        receiptId,
        created: false,
        receipt: existing.data() as RefundPaymentReceipt,
      };
    }
    if (!["RESERVED", "REQUESTED", "PENDING", "NEEDS_RECONCILIATION"].includes(storedStatus)) {
      return { ok: false as const, reason: "refund_state_conflict" as const };
    }

    if (!existing.exists) tx.create(receiptRef, receipt);
    tx.update(refundRef, {
      status: "SUCCESS",
      statusReason: "provider confirmed the refund",
      refundProviderEvidenceVersion: evidence.evidenceVersion,
      refundProviderEvidence: evidence,
      lastCheckedAt: serverTimestamp(),
    });
    return { ok: true as const, receiptId, created: !existing.exists, receipt };
  });
}

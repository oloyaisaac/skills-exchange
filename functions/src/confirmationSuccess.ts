import { FieldValue, type Firestore } from "firebase-admin/firestore";
import {
  buildPaymentAuditEvent,
  isCanonicalCollectionPayment,
  isSafeIdentifier,
  isPaymentLifecycleState,
  mayApplyProviderStateTransition,
  paymentAuditEventId,
} from "./paymentContract";
import { assertConfirmationSuccessPatch, confirmationRevision } from "./confirmationUpdate";
import { TERMINAL_CONFIRMATION_STATUSES, type StoredCollectionRecord } from "./momoConfirmation";
import { validateCollectionInput } from "./momoCollection";
import {
  buildCollectionPaymentReceipt,
  collectionReceiptDocumentId,
  sameCollectionReceiptBinding,
} from "./paymentReceipt";

export type SuccessCommit =
  | { applied: false }
  | { applied: true; locked: boolean; reason: string };

/**
 * Commit provider success and a valid escrow lock together. When an authoritative job cannot
 * safely be locked, persist the provider success and explicit reason without claiming a lock.
 * Legacy attempts lacking the server reservation require manual reconciliation, not an automatic
 * lock against a job whose price/assignment may have changed since provider contact.
 */
export async function commitSuccessfulConfirmation(
  db: Firestore, stored: StoredCollectionRecord, patch: Record<string, unknown>
): Promise<SuccessCommit> {
  if (!stored.revision || patch.status !== "SUCCESSFUL") return { applied: false };
  assertConfirmationSuccessPatch(patch);
  const ref = db.collection("momo_transactions").doc(stored.transactionId);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || confirmationRevision(snap.updateTime) !== stored.revision) return { applied: false } as const;
    const payment = snap.data() || {};
    const status = typeof payment.status === "string" ? payment.status.trim().toUpperCase() : "";
    if (TERMINAL_CONFIRMATION_STATUSES.includes(status)) return { applied: false } as const;
    const contractVersionPresent = payment.paymentContractVersion !== undefined && payment.paymentContractVersion !== null;
    const canonical = isCanonicalCollectionPayment(payment) ? payment : null;
    if (contractVersionPresent && (!canonical || canonical.transactionId !== stored.transactionId)) return { applied: false } as const;
    if (canonical && (!isPaymentLifecycleState(status) || !mayApplyProviderStateTransition(status, "SUCCESSFUL"))) {
      return { applied: false } as const;
    }
    const jobId = typeof payment.jobId === "string" ? payment.jobId : "";
    // The provider response's externalId must be persisted exactly as the immutable stored job id.
    // A version marker without that value is not auditable job-bound evidence.
    if (!isSafeIdentifier(jobId) || patch.providerExternalId !== jobId) return { applied: false } as const;
    const jobRef = db.collection("jobs").doc(jobId);
    const jobSnap = await tx.get(jobRef);
    const job = jobSnap.exists ? jobSnap.data() || {} : null;

    let reason = payment.provider === "MTN_MOMO" ? "locked" : "invalid_provider_binding";
    if (!job) reason = "job_missing";
    else if (job.activeCollectionId !== stored.transactionId) reason = "reservation_mismatch";
    else if (job.escrowStatus !== "QUOTE_PENDING") reason = "invalid_escrow_state";
    else if (payment.currency !== "UGX" || (job.currency != null && job.currency !== "UGX")) reason = "currency_mismatch";
    else if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0) reason = "invalid_transaction_amount";
    else {
      // Phone was already validated at initiation, including a possible client fallback. This
      // fallback keeps that validation independent of phone persistence; amount is still pinned.
      const valid = validateCollectionInput({ job, callerUid: payment.clientUid,
        requestedAmountUgx: payment.amount, clientPhone: "256700000001" });
      if (!valid.ok) reason = `job_${valid.error.code}`;
    }
    const locked = reason === "locked";
    const paymentPatch: Record<string, unknown> = { ...patch, lastEscrowLockReason: reason };
    const receiptPayment = {
      ...payment,
      ...patch,
      transactionId: stored.transactionId,
      status: "SUCCESSFUL",
    };
    const receipt = buildCollectionPaymentReceipt(receiptPayment, {
      confirmedAtMillis: typeof patch.lastStatusCheckAt === "number" &&
        Number.isSafeInteger(patch.lastStatusCheckAt) && patch.lastStatusCheckAt > 0
        ? patch.lastStatusCheckAt
        : Date.now(),
      escrowLocked: locked,
      escrowLockReason: reason,
    });
    if (canonical && !receipt) return { applied: false } as const;
    const receiptRef = receipt ? db.collection("payment_receipts").doc(collectionReceiptDocumentId(stored.transactionId)) : null;
    const receiptSnapshot = receiptRef ? await tx.get(receiptRef) : null;
    if (receipt && receiptSnapshot?.exists && !sameCollectionReceiptBinding(receiptSnapshot.data() || {}, receipt)) {
      // A deterministic receipt id with different immutable bindings is a collision/tamper condition;
      // do not turn a success commit into an overwrite of another receipt.
      return { applied: false } as const;
    }
    if (canonical) {
      const sequence = canonical.auditSequence + 1;
      if (!Number.isSafeInteger(sequence)) return { applied: false } as const;
      const reconciliationState = locked ? "NOT_REQUIRED" as const : "OPEN" as const;
      const updatedPayment = {
        ...canonical,
        ...patch,
        status: "SUCCESSFUL" as const,
        reconciliationState,
        auditSequence: sequence,
      };
      if (!isCanonicalCollectionPayment(updatedPayment)) return { applied: false } as const;
      const event = buildPaymentAuditEvent(updatedPayment, {
        sequence,
        kind: "PROVIDER_SUCCESS_VERIFIED",
        fromStatus: canonical.status,
        toStatus: "SUCCESSFUL",
        initiationState: canonical.initiationState,
        reconciliationState,
        reason: locked ? "provider_success_and_escrow_lock_committed" : `provider_success_unlocked_${reason}`,
        recordedAt: typeof patch.lastStatusCheckAt === "number" && Number.isSafeInteger(patch.lastStatusCheckAt) && patch.lastStatusCheckAt > 0
          ? patch.lastStatusCheckAt : Date.now(),
      });
      paymentPatch.reconciliationState = reconciliationState;
      paymentPatch.auditSequence = sequence;
      tx.create(
        db.collection(`momo_transactions/${stored.transactionId}/events`).doc(paymentAuditEventId(sequence)),
        event,
      );
    }
    if (receipt && receiptRef && !receiptSnapshot?.exists) {
      tx.create(receiptRef, receipt);
    }
    if (locked && jobRef) {
      const now = FieldValue.serverTimestamp();
      tx.update(jobRef, { escrowStatus: "FUNDS_LOCKED_IN_ESCROW", escrowLockedByTransactionId: stored.transactionId,
        escrowLockedAt: now, updatedAt: now });
      paymentPatch.escrowLockedAt = now;
    }
    tx.update(ref, paymentPatch as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return { applied: true, locked, reason } as const;
  });
}

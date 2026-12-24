import type { Firestore } from "firebase-admin/firestore";
import {
  buildPaymentAuditEvent,
  isCanonicalCollectionPayment,
  isPaymentLifecycleState,
  mayApplyProviderStateTransition,
  paymentAuditEventId,
} from "./paymentContract";
import { assertConfirmationFailurePatch, confirmationRevision } from "./confirmationUpdate";
import { TERMINAL_CONFIRMATION_STATUSES, type StoredCollectionRecord } from "./momoConfirmation";

export type FailureCommit = { applied: false } | { applied: true };

/**
 * Persist an independently queried provider FAILED status with evidence versioning and an immutable
 * audit event. This never changes escrow. A historical unversioned FAILED row remains unverified.
 */
export async function commitFailedConfirmation(
  db: Firestore,
  stored: StoredCollectionRecord,
  patch: Record<string, unknown>,
): Promise<FailureCommit> {
  if (!stored.revision || patch.status !== "FAILED") return { applied: false };
  assertConfirmationFailurePatch(patch);
  const ref = db.collection("momo_transactions").doc(stored.transactionId);
  return db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists || confirmationRevision(snapshot.updateTime) !== stored.revision) return { applied: false } as const;
    const payment = snapshot.data() || {};
    const status = typeof payment.status === "string" ? payment.status.trim().toUpperCase() : "";
    if (TERMINAL_CONFIRMATION_STATUSES.includes(status)) return { applied: false } as const;

    const contractVersionPresent = payment.paymentContractVersion !== undefined && payment.paymentContractVersion !== null;
    const canonical = isCanonicalCollectionPayment(payment) ? payment : null;
    if (contractVersionPresent && (!canonical || canonical.transactionId !== stored.transactionId)) {
      return { applied: false } as const;
    }
    if (canonical && (!isPaymentLifecycleState(status) || !mayApplyProviderStateTransition(status, "FAILED"))) {
      return { applied: false } as const;
    }

    const paymentPatch: Record<string, unknown> = {
      ...patch,
      failureEvidenceVersion: 1,
      providerStatusEvidenceVersion: 1,
    };
    if (canonical) {
      const sequence = canonical.auditSequence + 1;
      if (!Number.isSafeInteger(sequence)) return { applied: false } as const;
      const updatedPayment = {
        ...canonical,
        ...patch,
        status: "FAILED" as const,
        reconciliationState: "NOT_REQUIRED" as const,
        auditSequence: sequence,
      };
      if (!isCanonicalCollectionPayment(updatedPayment)) return { applied: false } as const;
      const event = buildPaymentAuditEvent(updatedPayment, {
        sequence,
        kind: "PROVIDER_FAILURE_VERIFIED",
        fromStatus: canonical.status,
        toStatus: "FAILED",
        initiationState: canonical.initiationState,
        reconciliationState: "NOT_REQUIRED",
        reason: typeof patch.lastStatusCheckReason === "string" ? patch.lastStatusCheckReason : "provider_failure_verified",
        recordedAt: typeof patch.lastStatusCheckAt === "number" && Number.isSafeInteger(patch.lastStatusCheckAt) && patch.lastStatusCheckAt > 0
          ? patch.lastStatusCheckAt : Date.now(),
      });
      paymentPatch.reconciliationState = "NOT_REQUIRED";
      paymentPatch.auditSequence = sequence;
      tx.create(
        db.collection(`momo_transactions/${stored.transactionId}/events`).doc(paymentAuditEventId(sequence)),
        event,
      );
    }
    tx.update(ref, paymentPatch as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return { applied: true } as const;
  });
}

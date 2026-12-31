import type { Firestore, Timestamp } from "firebase-admin/firestore";
import {
  buildPaymentAuditEvent,
  isCanonicalCollectionPayment,
  isSafeIdentifier,
  isPaymentLifecycleState,
  isPaymentReconciliationState,
  mayApplyProviderStateTransition,
  paymentAuditEventId,
} from "./paymentContract";
import { TERMINAL_CONFIRMATION_STATUSES, type StoredCollectionRecord } from "./momoConfirmation";

const STATUS_UPDATE_FIELDS = new Set([
  "status",
  "lastStatusCheckAt",
  "lastStatusCheckReason",
  "lastStatusCheckError",
  "providerFinancialTransactionId",
  "reconciliationState",
]);

const SUCCESS_UPDATE_FIELDS = new Set([
  ...STATUS_UPDATE_FIELDS,
  "successEvidenceVersion",
  "jobReferenceEvidenceVersion",
  "providerExternalId",
]);

const FAILURE_UPDATE_FIELDS = new Set([
  "status",
  "lastStatusCheckAt",
  "lastStatusCheckReason",
  "lastStatusCheckError",
  "providerFinancialTransactionId",
  "providerExternalId",
  "failureEvidenceVersion",
  "providerStatusEvidenceVersion",
]);

function assertAllowedPatch(patch: unknown, allowedFields: ReadonlySet<string>): asserts patch is Record<string, unknown> {
  if (patch === null || typeof patch !== "object" || Array.isArray(patch)) {
    throw new TypeError("Collection confirmation patch must be an object.");
  }
  const keys = Object.keys(patch);
  if (keys.length === 0 || keys.some(key => !allowedFields.has(key)) ||
      Object.values(patch).some(value => value === undefined)) {
    throw new TypeError("Collection confirmation patch contains unsupported fields.");
  }
}

/** Only non-success provider status metadata may use the compare-and-swap update path. */
export function assertConfirmationStatusPatch(patch: unknown): asserts patch is Record<string, unknown> {
  assertAllowedPatch(patch, STATUS_UPDATE_FIELDS);
  if (patch.status !== undefined && !isPaymentLifecycleState(patch.status)) {
    throw new TypeError("Collection status patch contains an unsupported lifecycle state.");
  }
  if (patch.reconciliationState !== undefined &&
      (!isPaymentReconciliationState(patch.reconciliationState) || patch.reconciliationState === "RECONCILED")) {
    throw new TypeError("Automatic provider verification cannot mark a payment reconciled.");
  }
  if (["SUCCESSFUL", "FAILED", "EXPIRED", "REVERSED"].includes(String(patch.status))) {
    throw new TypeError("Terminal provider evidence must use its dedicated atomic commit.");
  }
}

/** Provider success evidence is allowlisted; transaction bindings and escrow markers are not inputs. */
export function assertConfirmationSuccessPatch(patch: unknown): asserts patch is Record<string, unknown> {
  assertAllowedPatch(patch, SUCCESS_UPDATE_FIELDS);
  if (patch.status !== "SUCCESSFUL" || patch.successEvidenceVersion !== 1 || patch.jobReferenceEvidenceVersion !== 1 ||
      !isSafeIdentifier(patch.providerExternalId)) {
    throw new TypeError("Successful collection patch must carry versioned provider and exact job-reference evidence.");
  }
}

/** A provider failure is terminal only when its exact provider query is committed atomically. */
export function assertConfirmationFailurePatch(patch: unknown): asserts patch is Record<string, unknown> {
  assertAllowedPatch(patch, FAILURE_UPDATE_FIELDS);
  if (patch.status !== "FAILED" || patch.failureEvidenceVersion !== 1 || patch.providerStatusEvidenceVersion !== 1) {
    throw new TypeError("Failed collection patch must carry versioned provider-status evidence.");
  }
}

/** Exact server document revision; never supplied by an external caller. */
export function confirmationRevision(timestamp: Timestamp | undefined): string | null {
  return timestamp ? `${timestamp.seconds}:${timestamp.nanoseconds}` : null;
}

/**
 * Apply a provider result only to the exact record used to query it. Firestore retries the
 * transaction on contention; the retry detects a changed revision instead of overwriting a
 * terminal result or applying a response to different payment bindings.
 */
export async function updateConfirmationIfUnchanged(
  db: Firestore, stored: StoredCollectionRecord, patch: Record<string, unknown>
): Promise<boolean> {
  if (!stored.revision) return false;
  assertConfirmationStatusPatch(patch);
  const ref = db.collection("momo_transactions").doc(stored.transactionId);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || confirmationRevision(snap.updateTime) !== stored.revision) return false;
    const current = snap.data() || {};
    const status = typeof current.status === "string" ? current.status.trim().toUpperCase() : "";
    if (TERMINAL_CONFIRMATION_STATUSES.includes(status)) return false;
    const nextStatus = patch.status === undefined ? status : patch.status;
    if (typeof nextStatus !== "string") return false;

    const contractVersionPresent = current.paymentContractVersion !== undefined && current.paymentContractVersion !== null;
    const canonical = isCanonicalCollectionPayment(current) ? current : null;
    if (contractVersionPresent && (!canonical || canonical.transactionId !== stored.transactionId)) return false;
    if (canonical) {
      if (!isPaymentLifecycleState(status) || !isPaymentLifecycleState(nextStatus) ||
          !mayApplyProviderStateTransition(status, nextStatus)) return false;
      const nextReconciliation = patch.reconciliationState === undefined
        ? canonical.reconciliationState : patch.reconciliationState;
      if (!isPaymentReconciliationState(nextReconciliation) || nextReconciliation === "RECONCILED") return false;
      const changedState = nextStatus !== status || nextReconciliation !== canonical.reconciliationState;
      if (changedState) {
        const sequence = canonical.auditSequence + 1;
        if (!Number.isSafeInteger(sequence)) return false;
        const updatedPayment = {
          ...canonical,
          ...patch,
          status: nextStatus,
          reconciliationState: nextReconciliation,
          auditSequence: sequence,
        };
        if (!isCanonicalCollectionPayment(updatedPayment)) return false;
        const event = buildPaymentAuditEvent(updatedPayment, {
          sequence,
          kind: "PROVIDER_STATUS_OBSERVED",
          fromStatus: status,
          toStatus: nextStatus,
          initiationState: canonical.initiationState,
          reconciliationState: nextReconciliation,
          reason: typeof patch.lastStatusCheckReason === "string" ? patch.lastStatusCheckReason : "provider_status_updated",
          recordedAt: typeof patch.lastStatusCheckAt === "number" && Number.isSafeInteger(patch.lastStatusCheckAt) && patch.lastStatusCheckAt > 0
            ? patch.lastStatusCheckAt : Date.now(),
        });
        tx.update(ref, { ...patch, auditSequence: sequence } as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
        tx.create(
          db.collection(`momo_transactions/${stored.transactionId}/events`).doc(paymentAuditEventId(sequence)),
          event,
        );
        return true;
      }
    }

    tx.update(ref, patch as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return true;
  });
}

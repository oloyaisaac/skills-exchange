import type { Firestore } from "firebase-admin/firestore";
import { validateCollectionInput, type InitiateInput, type ValidateCollectionResult, type JobRecord } from "./momoCollection";

/**
 * Serializes new attempts on the job document. No automatic expiry or clearing: even a crash or
 * unknown provider outcome must remain blocked until an authorized reconciliation mechanism exists.
 * Legacy unresolved records are checked as well; terminal records remain historical evidence.
 */
export async function reserveCollectionTransaction(
  db: Firestore, input: InitiateInput, transactionId: string, providerReferenceId: string, now: number, expectedJob: JobRecord
): Promise<ValidateCollectionResult> {
  const jobRef = db.collection("jobs").doc(input.jobId);
  const transactionRef = db.collection("momo_transactions").doc(transactionId);
  const unresolved = db.collection("momo_transactions").where("jobId", "==", input.jobId)
    .where("status", "in", ["PENDING", "UNKNOWN", "NEEDS_RECONCILIATION"]).limit(1);
  return db.runTransaction(async tx => {
    const jobSnapshot = await tx.get(jobRef);
    const prior = await tx.get(unresolved);
    const job = jobSnapshot.exists ? jobSnapshot.data() || {} : null;
    const validation = validateCollectionInput({ job, callerUid: input.callerUid,
      requestedAmountUgx: input.requestedAmountUgx, clientPhone: input.clientPhone });
    if (!validation.ok) return validation;
    // A request must not silently change price, split, payer, ownership or state while waiting for
    // provider credentials, even when the optional client amount was absent.
    const pinnedFields: (keyof JobRecord)[] = ["postedByUid", "assignedProviderId", "assignedProviderUid", "assignedProvider", "assignedWorkerId", "escrowAmount", "status", "escrowStatus", "grandTotal",
      "budget", "laborTotal", "materialsSubtotal", "platformFee", "momoPhoneNumber", "currency"];
    if (pinnedFields.some(key => !Object.is(job?.[key], expectedJob[key]))) {
      return { ok: false, error: { code: "amount_mismatch", message: "Job pricing or state changed; review before retrying." } };
    }
    const existing = typeof job?.activeCollectionId === "string" && job.activeCollectionId
      ? job.activeCollectionId : prior.empty ? null : prior.docs[0].id;
    if (existing) return { ok: false, error: {
      code: "duplicate_request", message: "A collection for this job needs resolution before another request.",
      transactionId: existing,
    } };
    tx.create(transactionRef, {
      transactionId, provider: "MTN_MOMO", providerReferenceId, jobId: input.jobId,
      clientUid: input.callerUid, amount: validation.amountUgx, currency: "UGX", status: "PENDING", createdAt: now,
    });
    tx.update(jobRef, { activeCollectionId: transactionId });
    return validation;
  });
}

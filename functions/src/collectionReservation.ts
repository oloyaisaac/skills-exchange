import type { Firestore } from "firebase-admin/firestore";
import { validateCollectionInput, type InitiateInput, type ValidateCollectionResult, type JobRecord } from "./momoCollection";

/**
 * Serializes new attempts on the job document. No automatic expiry or clearing: even a crash or
 * unknown provider outcome must remain blocked until an authorized reconciliation mechanism exists.
 * Any legacy record for the job blocks a new attempt: historical FAILED may mean a transport
 * timeout, and SUCCESSFUL without a matching lock also needs reconciliation. No stored status is
 * sufficient evidence that it is safe to collect again.
 */
export async function reserveCollectionTransaction(
  db: Firestore, input: InitiateInput, transactionId: string, providerReferenceId: string, now: number, expectedJob: JobRecord
): Promise<ValidateCollectionResult> {
  const jobRef = db.collection("jobs").doc(input.jobId);
  const transactionRef = db.collection("momo_transactions").doc(transactionId);
  const priorCollections = db.collection("momo_transactions").where("jobId", "==", input.jobId).limit(1);
  return db.runTransaction(async tx => {
    const jobSnapshot = await tx.get(jobRef);
    const prior = await tx.get(priorCollections);
    const job = jobSnapshot.exists ? jobSnapshot.data() || {} : null;
    const validation = validateCollectionInput({ job, callerUid: input.callerUid,
      requestedAmountUgx: input.requestedAmountUgx, clientPhone: input.clientPhone });
    if (!validation.ok) return validation;
    // A request must not silently change price, split, payer, ownership or state while waiting for
    // provider credentials, even when the optional client amount was absent.
    // GAP-026: the committed pricing snapshot is pinned too.
    //
    // This list previously stopped at the fields the collection itself reads, and the snapshot was not
    // among them -- so the amount collected was re-validated inside the transaction while the figure
    // the PAYOUT will reconcile against could change underneath it. A snapshot rewritten between the
    // first validation and this commit would have produced a collection priced against one snapshot
    // and a release priced against another, with neither side noticing. `escrowRelease` reads
    // `customerTotalUgx` and pays `workerNetEarningsUgx`, so both are pinned here; the version field is
    // pinned because it is what marks a job as snapshot-bearing at all.
    const pinnedFields: (keyof JobRecord)[] = ["postedByUid", "assignedProviderId", "assignedProviderUid", "assignedProvider", "assignedWorkerId", "escrowAmount", "status", "escrowStatus", "moneyMovementFrozen", "grandTotal",
      "budget", "laborTotal", "materialsSubtotal", "additionalChargesUgx", "platformFee", "momoPhoneNumber", "currency",
      "customerTotalUgx", "workerNetEarningsUgx", "pricingSnapshotVersion"];
    if (pinnedFields.some(key => !Object.is(job?.[key], expectedJob[key]))) {
      return { ok: false, error: { code: "amount_mismatch", message: "Job pricing or state changed; review before retrying." } };
    }
    const marker = job?.activeCollectionId;
    if (marker != null && (typeof marker !== "string" || !marker.trim() || marker.includes("/"))) {
      return { ok: false, error: { code: "invalid_job_state", message: "Collection reservation needs reconciliation before another request." } };
    }
    const existing = typeof marker === "string" ? marker : prior.empty ? null : prior.docs[0].id;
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

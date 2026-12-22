import type { Firestore } from "firebase-admin/firestore";

/**
 * FULL-001/010: stored collection evidence, not a spelling alias for payout/refund SUCCESS.
 * Provider success and the internal escrow effect are deliberately separate predicates. These
 * markers describe checks performed by the current server writer; they never certify old rows.
 */
export interface CollectionEvidenceView {
  status?: unknown;
  successEvidenceVersion?: unknown;
  escrowLockedAt?: unknown;
}

export function hasVerifiedCollectionSuccess(row: CollectionEvidenceView): boolean {
  return row.status === "SUCCESSFUL" && row.successEvidenceVersion === 1;
}

/** Persisted Firestore Timestamp or positive epoch milliseconds; not truthiness of any object. */
export function hasRecordedEscrowApplication(row: CollectionEvidenceView): boolean {
  if (!hasVerifiedCollectionSuccess(row)) return false;
  const value = row.escrowLockedAt;
  if (typeof value === "number") return Number.isFinite(value) && value > 0;
  if (value === null || typeof value !== "object" || !("toMillis" in value) || typeof value.toMillis !== "function") return false;
  try {
    const milliseconds: unknown = value.toMillis();
    return typeof milliseconds === "number" && Number.isFinite(milliseconds) && milliseconds > 0;
  } catch {
    return false;
  }
}

/**
 * Resolve the optional collection link for a platform fee from the exact server-owned escrow binding.
 *
 * Never scan by job/status or choose a first match: a `SUCCESS` row is not canonical collection
 * evidence, and an unordered first match may refer to a different attempt. Only the document named by
 * `escrowLockedByTransactionId` can be considered, and its job, payer, versioned provider success, and
 * recorded escrow application must all agree. Missing, malformed, mismatched, or unreadable evidence
 * remains an absent optional link; this helper does not affect fee arithmetic or any money movement.
 */
export async function resolveFeeCollectionTransactionId(
  db: Pick<Firestore, "collection">,
  jobId: string,
  jobData: Record<string, unknown>,
): Promise<string | null> {
  if (typeof jobId !== "string" || !jobId || jobId.trim() !== jobId || jobId.includes("/") ||
      jobData === null || typeof jobData !== "object" || Array.isArray(jobData)) {
    return null;
  }
  const transactionId = jobData.escrowLockedByTransactionId;
  const ownerUid = jobData.postedByUid;
  if (typeof transactionId !== "string" || !transactionId || transactionId.trim() !== transactionId ||
      transactionId.includes("/") ||
      typeof ownerUid !== "string" || !ownerUid || ownerUid.trim() !== ownerUid || ownerUid.includes("/")) {
    return null;
  }

  try {
    const paymentSnap = await db.collection("momo_transactions").doc(transactionId).get();
    if (!paymentSnap.exists) return null;
    const payment = paymentSnap.data();
    if (!payment || payment.jobId !== jobId || payment.clientUid !== ownerUid ||
        !hasRecordedEscrowApplication(payment)) {
      return null;
    }
    // The job lock stores the `momo_transactions` document id, not the provider-facing alias.
    return transactionId;
  } catch {
    // Match the existing optional-link behavior: a read failure cannot manufacture a reference.
    return null;
  }
}

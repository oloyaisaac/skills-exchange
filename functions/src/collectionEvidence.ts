import type { Firestore } from "firebase-admin/firestore";

/**
 * FULL-001/010: stored collection evidence, not a spelling alias for payout/refund SUCCESS.
 * Provider success and the internal escrow effect are deliberately separate predicates. These
 * markers describe checks performed by the current server writer; they never certify old rows.
 */
export interface CollectionEvidenceView {
  provider?: unknown;
  status?: unknown;
  transactionId?: unknown;
  providerReferenceId?: unknown;
  providerExternalId?: unknown;
  successEvidenceVersion?: unknown;
  jobReferenceEvidenceVersion?: unknown;
  escrowLockedAt?: unknown;
}

function isEvidenceReference(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.trim() === value && !value.includes("/");
}

/** Provider success is independently versioned from escrow application and exact job-reference proof. */
export function hasVerifiedCollectionSuccess(row: CollectionEvidenceView): boolean {
  return row.provider === "MTN_MOMO" && row.status === "SUCCESSFUL" &&
    row.successEvidenceVersion === 1 && row.jobReferenceEvidenceVersion === 1 &&
    isEvidenceReference(row.providerReferenceId) && isEvidenceReference(row.providerExternalId);
}

/** Persisted Firestore Timestamp or positive safe-integer epoch milliseconds; not truthiness of any object. */
export function hasEscrowApplicationTimestamp(value: unknown): boolean {
  // Server-written numeric epochs use integer milliseconds. Do not treat a fractional or unsafe number
  // as proof that an escrow effect was applied; callers use this marker to resolve refund funding.
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0;
  if (value === null || typeof value !== "object" || !("toMillis" in value) || typeof value.toMillis !== "function") return false;
  try {
    const milliseconds: unknown = value.toMillis();
    // Firestore Timestamps can carry sub-millisecond precision, so keep a valid positive fraction while
    // still rejecting non-finite or out-of-safe-range values.
    return typeof milliseconds === "number" && Number.isFinite(milliseconds) && milliseconds > 0 &&
      Number.isSafeInteger(Math.floor(milliseconds));
  } catch {
    return false;
  }
}

export function hasRecordedEscrowApplication(row: CollectionEvidenceView): boolean {
  return hasVerifiedCollectionSuccess(row) && hasEscrowApplicationTimestamp(row.escrowLockedAt);
}

/**
 * Resolve the optional collection link for a platform fee from the exact server-owned escrow binding.
 *
 * Never scan by job/status or choose a first match: a `SUCCESS` row is not canonical collection
 * evidence, and an unordered first match may refer to a different attempt. Only the document named by
 * `escrowLockedByTransactionId` can be considered, and both job collection pointers, the payer, MTN
 * provider identity, provider-returned external job id, versioned success, and recorded escrow application
 * must agree. Missing, malformed, mismatched, or unreadable evidence remains an absent optional link; this
 * helper does not affect fee arithmetic or any money movement.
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
      transactionId.includes("/") || jobData.activeCollectionId !== transactionId ||
      typeof ownerUid !== "string" || !ownerUid || ownerUid.trim() !== ownerUid || ownerUid.includes("/")) {
    return null;
  }

  try {
    const paymentSnap = await db.collection("momo_transactions").doc(transactionId).get();
    if (!paymentSnap.exists) return null;
    const payment = paymentSnap.data();
    if (!payment || payment.jobId !== jobId || payment.clientUid !== ownerUid ||
        (payment.transactionId !== undefined && payment.transactionId !== transactionId) ||
        payment.providerExternalId !== jobId || !hasRecordedEscrowApplication(payment)) {
      return null;
    }
    // The job lock stores the `momo_transactions` document id, not the provider-facing alias.
    return transactionId;
  } catch {
    // Match the existing optional-link behavior: a read failure cannot manufacture a reference.
    return null;
  }
}

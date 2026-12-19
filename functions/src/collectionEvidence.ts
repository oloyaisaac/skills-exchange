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

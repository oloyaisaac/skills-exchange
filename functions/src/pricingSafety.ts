/**
 * A new pricing snapshot must not be introduced after money may already be moving. These job-level
 * facts are necessary, not sufficient, evidence: older transactions may lack a marker, so callers
 * cannot use this to claim that all historical collection records are absent.
 */
export function hasNoJobLevelMoneyMovementEvidence(job: Record<string, unknown>): boolean {
  if (job.escrowStatus !== "QUOTE_PENDING") return false;
  for (const key of ["activeCollectionId", "escrowLockedByTransactionId", "escrowLockedAt",
    "releasePayoutRef", "lastRefundRef"]) {
    if (job[key] !== undefined && job[key] !== null) return false;
  }
  if (job.refundedUgx !== undefined && job.refundedUgx !== 0) return false;
  if (job.remainingEscrowUgx !== undefined) return false;
  if (job.refundEscrowReconciliationRequired !== undefined && job.refundEscrowReconciliationRequired !== false) return false;
  if (job.materialAdvanceStatus !== undefined && job.materialAdvanceStatus !== "NONE") return false;
  if (job.materialAdvanceAmount !== undefined && job.materialAdvanceAmount !== 0) return false;
  return true;
}

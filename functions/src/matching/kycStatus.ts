/** The canonical, server-owned worker KYC row is `worker_kyc/{uid}`. */
export type WorkerKycRecord = Record<string, unknown> | null | undefined;

/**
 * Read the worker's KYC decision without trusting the public provider catalogue.
 *
 * `status` is the current decision written by `reviewWorkerApplication`. Some older records only have
 * `kycStatus`; that spelling is a compatibility fallback ONLY when the canonical `status` field is
 * absent. If `status` exists but is malformed, blank, pending or rejected, it wins and fails closed --
 * a stale legacy `kycStatus: "APPROVED"` must never override a later review decision. Statuses
 * are exact machine vocabulary, not user text: whitespace or casing variants are malformed and
 * must fail closed rather than being normalized into an approval.
 */
export function workerKycStatus(record: WorkerKycRecord): string {
  if (!record || typeof record !== "object" || Array.isArray(record)) return "";
  const hasCanonicalStatus = Object.prototype.hasOwnProperty.call(record, "status");
  const value = hasCanonicalStatus ? record.status : record.kycStatus;
  return typeof value === "string" ? value : "";
}

export function workerKycIsApproved(record: WorkerKycRecord): boolean {
  return workerKycStatus(record) === "APPROVED";
}

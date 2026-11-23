/**
 * Validation for opening an investigation only. Inputs are references, not evidence, settlement
 * instructions or authorization to change a wallet. No free-text, amounts or provider data are stored.
 */
export type CaseSubject = "WALLET" | "COLLECTION" | "PAYOUT" | "REFUND";
export type CaseReason = "LEGACY_WALLET" | "UNKNOWN_OUTCOME" | "CONFLICTING_EVIDENCE";
export interface NewReconciliationCase {
  requestId: string;
  subjectType: CaseSubject;
  subjectId: string;
  reason: CaseReason;
}

export function validateNewReconciliationCase(input: unknown): NewReconciliationCase | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const keys = Object.keys(raw).sort();
  if (keys.join(",") !== "reason,requestId,subjectId,subjectType") return null;
  if (typeof raw.requestId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(raw.requestId)) return null;
  if (typeof raw.subjectId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(raw.subjectId)) return null;
  if (raw.subjectType !== "WALLET" && raw.subjectType !== "COLLECTION" && raw.subjectType !== "PAYOUT" && raw.subjectType !== "REFUND") return null;
  if (raw.reason !== "LEGACY_WALLET" && raw.reason !== "UNKNOWN_OUTCOME" && raw.reason !== "CONFLICTING_EVIDENCE") return null;
  if (raw.reason === "LEGACY_WALLET" && raw.subjectType !== "WALLET") return null;
  return { requestId: raw.requestId, subjectType: raw.subjectType, subjectId: raw.subjectId, reason: raw.reason };
}

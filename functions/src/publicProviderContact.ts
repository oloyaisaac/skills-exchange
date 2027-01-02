export const MAX_PROVIDER_CONTACT_MESSAGE_LENGTH = 1_500;
export const MAX_PROVIDER_SERVICE_REQUEST_MESSAGE_LENGTH = 2_000;

export function normalizeProviderContactMessage(value: unknown, maxLength = MAX_PROVIDER_CONTACT_MESSAGE_LENGTH): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n?/g, "\n").trim();
  if (!text || text.length > maxLength) return null;
  // Exclude invisible control characters except tab and newline; do not interpret markup.
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) return null;
  return text;
}

export function validPublicProviderUid(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

export function validPublicServiceId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9_-]{1,127}$/.test(value);
}

export function publicContactParticipantsMatch(
  document: { requesterUid?: unknown; providerUid?: unknown; participantUids?: unknown },
  uid: string
): boolean {
  return validPublicProviderUid(uid) &&
    validPublicProviderUid(document.requesterUid) &&
    validPublicProviderUid(document.providerUid) &&
    document.requesterUid !== document.providerUid &&
    Array.isArray(document.participantUids) &&
    document.participantUids.length === 2 &&
    document.participantUids.includes(uid) &&
    document.participantUids.includes(document.requesterUid) &&
    document.participantUids.includes(document.providerUid);
}

export function publicServiceRequestStatus(value: unknown): "ACKNOWLEDGED" | "DECLINED" | null {
  return value === "ACKNOWLEDGED" || value === "DECLINED" ? value : null;
}

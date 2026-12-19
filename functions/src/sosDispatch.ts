// REM-034 / REM-035: SOS dispatch policy.
//
// Raising an SOS used to write a Firestore document that only an administrator could read; no SMS
// or push left the platform, and the local Android service invented "SENT" results. This module
// decides who is alerted and builds the message; the trigger performs the delivery at most once.

import { normalisePhoneList } from "./sms";

export interface SosIncidentData {
  jobId?: unknown;
  postedByUid?: unknown;
  district?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  raisedAt?: unknown;
  status?: unknown;
  dispatch?: {
    attemptedAt?: unknown;
    status?: unknown;
    delivered?: unknown;
    recipients?: unknown;
  };
}

export interface SosDispatchPlan {
  shouldDispatch: boolean;
  reason?: "not_active" | "no_owner" | "already_attempted";
}

export function planSosDispatch(data: SosIncidentData | undefined): SosDispatchPlan {
  if (!data || data.status !== "ACTIVE") return { shouldDispatch: false, reason: "not_active" };
  if (typeof data.postedByUid !== "string" || data.postedByUid.length === 0) {
    return { shouldDispatch: false, reason: "no_owner" };
  }
  if (data.dispatch && typeof data.dispatch.attemptedAt === "number") {
    return { shouldDispatch: false, reason: "already_attempted" };
  }
  return { shouldDispatch: true };
}

/** Platform security numbers come from SOS_DISPATCH_NUMBERS; the user's emergency contact is added. */
export function selectSosRecipients(
  configuredNumbers: unknown,
  emergencyContact: unknown,
  max = 10
): string[] {
  const configured = normalisePhoneList(configuredNumbers, max);
  const personal = typeof emergencyContact === "string"
    ? normalisePhoneList(emergencyContact, 2)
    : [];
  const seen = new Set<string>();
  const recipients: string[] = [];
  for (const phone of [...personal, ...configured]) {
    if (seen.has(phone)) continue;
    seen.add(phone);
    recipients.push(phone);
    if (recipients.length >= max) break;
  }
  return recipients;
}

function coordinate(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(4) : "unknown";
}

/**
 * MSG-034: budgets, in characters, that keep the SOS body inside one GSM-7 segment.
 *
 * The fixed frame is 109 characters (`Skills Exchange SOS: ... emergency.` + `Location 0.1235, 32.5679.`
 * + `Open the dispatch desk now.`) plus three joining spaces, which leaves 41 for `Job <id>, <district>.`
 * once its own literal characters are counted. Splitting that 41 as 16 + 24 leaves a margin for a
 * five-digit-precision coordinate pair.
 *
 * The bound exists because the wording guard's `multi_segment` rule would otherwise *refuse* the send
 * instead of shortening it, and because a second segment costs another UGX 25 per recipient on an alert
 * whose whole point is speed. Clipping a district name loses nothing: the incident document keeps the
 * full value and the dispatch desk opens it from the link.
 */
const SOS_MAX_JOB_CHARS = 16;
const SOS_MAX_DISTRICT_CHARS = 24;

/** Trim free text to a length, on a word boundary where one is available. */
function clip(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  const cut = trimmed.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).trim();
}

export function buildSosMessage(data: SosIncidentData): string {
  const district = typeof data.district === "string" && data.district.trim() ? data.district.trim() : "unknown district";
  const job = typeof data.jobId === "string" && data.jobId.trim() ? data.jobId.trim() : "unknown job";
  return [
    "Skills Exchange SOS: a participant raised an emergency.",
    // Clipped rather than rejected: a district name is user data, and an emergency is not the moment to
    // refuse to send because somebody typed a long one. The full value stays on the incident document,
    // which the dispatch desk can read -- the SMS only has to get them to it.
    `Job ${clip(job, SOS_MAX_JOB_CHARS)}, ${clip(district, SOS_MAX_DISTRICT_CHARS)}.`,
    `Location ${coordinate(data.latitude)}, ${coordinate(data.longitude)}.`,
    "Open the dispatch desk now.",
  ].join(" ");
}

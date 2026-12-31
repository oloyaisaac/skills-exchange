import { createHash } from "crypto";
/** UgaText-only alert identity and district-alert configuration. */
import type { SmsErrorKind } from "./smsProvider";
export type AlertEnv = Record<string, string | undefined>;
export interface DistrictAlertJobConsent {
  dispatchEnabled?: unknown;
}
export type ModernOutcome =
  | { attempted: false; reason: "not_configured" }
  | { attempted: true; status: "accepted" }
  | { attempted: true; status: "failed"; kind: SmsErrorKind };

/**
 * Whether the legacy district-wide new-job SMS may send.
 *
 * This parallel path is disabled unless BOTH sides explicitly allow it: the job must carry the
 * server-owned dispatch opt-in and the deployment must set `SMS_DISTRICT_ALERT_ENABLED=true`.
 * Missing, malformed, or false values are all a refusal. Client-created jobs omit the authorization
 * field and the callable sets it only after owner consent; the scored dispatcher has its own narrower
 * candidate and notification path.
 */
export function districtAlertAllowed(job: DistrictAlertJobConsent, env: AlertEnv): boolean {
  return job.dispatchEnabled === true && env.SMS_DISTRICT_ALERT_ENABLED?.trim().toLowerCase() === "true";
}

/** One stable, privacy-preserving key per business event, recipient and purpose. */
export function alertIdempotencyKey(msisdn: string, purpose: string, eventId: string): string {
  if (!eventId.trim()) throw new Error("An alert must name its business event");
  return `alert_${createHash("sha256").update(JSON.stringify([eventId, msisdn, purpose])).digest("hex")}`;
}

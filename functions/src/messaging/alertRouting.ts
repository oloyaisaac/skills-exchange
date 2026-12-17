import { createHash } from "crypto";
/** UgaText-only alert identity and district-alert configuration. */
import type { SmsErrorKind } from "./smsProvider";
export type AlertEnv = Record<string, string | undefined>;
function flag(env: AlertEnv, name: string, defaultValue: boolean): boolean {
  const raw = env[name];
  return raw === undefined ? defaultValue : raw.trim().toLowerCase() !== "false";
}
export type ModernOutcome =
  | { attempted: false; reason: "not_configured" }
  | { attempted: true; status: "accepted" }
  | { attempted: true; status: "failed"; kind: SmsErrorKind };

/**
 * Whether the district-wide new-job alert may send at all.
 *
 * The scored dispatch path (`sendJobAlertFallbackSms`) also sends job SMS, so an environment that has
 * switched over needs a way to stop this one without a code change. Default true: suppressing a
 * working alert path in favour of a feature that has never sent a live message would be the wrong
 * risk to take by default.
 */
export function districtAlertAllowed(env: AlertEnv): boolean {
  return flag(env, "SMS_DISTRICT_ALERT_ENABLED", true);
}

/** One stable, privacy-preserving key per business event, recipient and purpose. */
export function alertIdempotencyKey(msisdn: string, purpose: string, eventId: string): string {
  if (!eventId.trim()) throw new Error("An alert must name its business event");
  return `alert_${createHash("sha256").update(JSON.stringify([eventId, msisdn, purpose])).digest("hex")}`;
}

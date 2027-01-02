// REM-024: freshness of authentication for destructive actions, and session revocation.
//
// A signed-in session can live for days. Deleting an account is irreversible, so the server
// requires that the caller authenticated recently (`auth_time` in the verified ID token). The same
// policy is mirrored in Firestore rules for owner deletes; this module is its tested twin.

export const FRESH_AUTH_MAX_AGE_MS = 5 * 60_000;
export const FRESH_AUTH_CLOCK_SKEW_MS = 60_000;

/**
 * @param authTimeSeconds `context.auth.token.auth_time` — seconds since the epoch.
 * @param nowMs current time in milliseconds.
 */
export function isFreshAuth(
  authTimeSeconds: unknown,
  nowMs: number,
  maxAgeMs: number = FRESH_AUTH_MAX_AGE_MS
): boolean {
  if (typeof authTimeSeconds !== "number" || !Number.isFinite(authTimeSeconds)) return false;
  const age = nowMs - authTimeSeconds * 1000;
  return age >= -FRESH_AUTH_CLOCK_SKEW_MS && age <= maxAgeMs;
}

/**
 * Why a session was revoked. The reason is not decoration: it is what an operator reads when deciding
 * whether an unexplained sign-out was the person or the platform.
 *
 * `ROLE_CHANGE` was added in GAP-006. A role change is the case where the OLD token is actively dangerous:
 * for up to an hour it still carries the capabilities the account no longer has, so a demoted
 * administrator keeps the power the demotion was meant to remove. `LOGOUT` would be a false record of what
 * happened, and the operator investigating "why was I signed out" needs the honest one.
 */
export interface RevocationRecord {
  uid: string;
  revokedAt: number;
  reason: "LOGOUT" | "ACCOUNT_DELETION" | "ROLE_CHANGE";
}

export function buildRevocationRecord(
  uid: unknown,
  reason: unknown,
  now: number
): RevocationRecord {
  if (typeof uid !== "string" || uid.length < 6) throw new Error("uid is required");
  if (reason !== "LOGOUT" && reason !== "ACCOUNT_DELETION" && reason !== "ROLE_CHANGE") {
    throw new Error("reason must be LOGOUT, ACCOUNT_DELETION or ROLE_CHANGE");
  }
  return { uid, revokedAt: now, reason };
}

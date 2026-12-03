/**
 * AUDIT-R23: is this caller's token older than their last logout?
 *
 * `admin.auth().revokeRefreshTokens(uid)` stops NEW tokens being minted from the refresh token, but
 * an ID token already in the wild stays valid until it expires -- up to an hour. Every Firestore and
 * Storage request authorised by that token, and every callable that only checks `context.auth`, keeps
 * working. The comment on `revokeMyTokens` claimed "a copied session cannot outlive logout", which was
 * only true of the refresh half.
 *
 * The callable already built a `RevocationRecord` and threw it away. It is now persisted to
 * `session_revocations/{uid}`, and the helpers here let a callable refuse a token issued before the
 * recorded logout.
 *
 * Deliberately NOT applied globally: the Firebase Functions runtime does not expose a hook that sees
 * every callable, so enforcement is opt-in per endpoint. It is wired into the money-moving callables,
 * where a stolen session does the most damage; `scripts/check_revocation_enforced.mjs` lists the
 * endpoints that must carry it.
 */

/** One second of tolerance for clock skew between the token issuer and Firestore. */
export const REVOCATION_CLOCK_SKEW_SECONDS = 60;

/**
 * `auth_time` is seconds since the epoch (Firebase's claim), `revokedAt` is milliseconds. Returns
 * `true` when the token was issued at or before the recorded logout, i.e. it must be refused.
 *
 * Fails OPEN on a malformed record: a revocation document we cannot parse must not lock a legitimate
 * account out of its own money. The record is only ever written by `revokeMyTokens`.
 */
export function isTokenRevoked(
  revokedAt: unknown,
  authTimeSeconds: unknown
): boolean {
  if (typeof revokedAt !== "number" || !Number.isFinite(revokedAt) || revokedAt <= 0) return false;
  if (typeof authTimeSeconds !== "number" || !Number.isFinite(authTimeSeconds) || authTimeSeconds <= 0) {
    // No `auth_time` claim: we cannot date the token, so we cannot prove it predates the logout.
    return false;
  }
  const issuedAtMs = authTimeSeconds * 1000;
  return issuedAtMs <= revokedAt - REVOCATION_CLOCK_SKEW_SECONDS * 1000;
}

/** The message a refused caller sees. Deliberately actionable rather than a bare permission error. */
export const REVOKED_MESSAGE =
  "This session was signed out. Sign in again to continue.";

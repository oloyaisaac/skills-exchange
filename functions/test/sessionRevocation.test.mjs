/** AUDIT-R23: revocation must actually be enforceable, not just logged. */
import test from "node:test";
import assert from "node:assert/strict";
import {
  isTokenRevoked,
  REVOCATION_CLOCK_SKEW_SECONDS,
  REVOKED_MESSAGE,
} from "../lib/sessionRevocation.js";

const T = 1_700_000_000_000; // ms

test("a token issued BEFORE the logout is revocable", () => {
  // Logged out at T; the token was minted an hour earlier.
  assert.equal(isTokenRevoked(T, (T - 3_600_000) / 1000), true);
});

test("a token issued AFTER the logout is honoured (the user signed back in)", () => {
  assert.equal(isTokenRevoked(T, (T + 60_000) / 1000), false);
});

test("clock skew within the tolerance does not revoke a fresh session", () => {
  // Issued 30s before the recorded logout, inside the 60s skew window.
  assert.equal(isTokenRevoked(T, (T - 30_000) / 1000), false);
  // Just past it.
  assert.equal(isTokenRevoked(T, (T - (REVOCATION_CLOCK_SKEW_SECONDS + 1) * 1000) / 1000), true);
});

test("a malformed or absent record fails OPEN, never locking an account out of its money", () => {
  for (const bad of [undefined, null, 0, -1, "nope", NaN, Infinity]) {
    assert.equal(isTokenRevoked(bad, (T - 3_600_000) / 1000), false, `revokedAt=${String(bad)}`);
  }
});

test("a token with no auth_time claim cannot be dated, so it is not refused", () => {
  for (const bad of [undefined, null, 0, "1700000000", NaN]) {
    assert.equal(isTokenRevoked(T, bad), false, `authTime=${String(bad)}`);
  }
});

test("the refusal message tells the user what to do", () => {
  assert.match(REVOKED_MESSAGE, /sign in again/i);
});

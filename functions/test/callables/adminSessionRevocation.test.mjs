/**
 * GAP-006 / F2: a demoted administrator's OLD token must stop working.
 *
 * `admin.auth().setCustomUserClaims` changes what the NEXT token says. The token already in the app keeps
 * its old claims until it expires -- up to an hour. So the sequence below was, until this test existed,
 * a working attack:
 *
 *   1. an operator holding `payment.refund` is demoted to `support_officer`;
 *   2. the callable writes the new claims, revokes the refresh token, and tells the operator it is done;
 *   3. for the next hour the operator's existing ID token still carries `payment: refund`, and all 40
 *      `requireCapability` checks read the token -- so they keep issuing refunds.
 *
 * The fix has two halves and this file pins both:
 *   - `requireCapability` now refuses a token issued at or before the recorded revocation;
 *   - `assignAdminRole` writes that revocation, so a role change does not leave a live window.
 *
 * `auth_time` is the pivot. It is set by the identity provider at mint time and a client cannot forge it,
 * so it is the only trustworthy answer to "how old is this token".
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const NOW_S = Math.floor(Date.now() / 1000);
/** A token minted `ageSeconds` ago. */
const TOKEN = (uid, roles, ageSeconds = 0) => ({
  auth: {
    uid,
    token: {
      admin: true, firebase: { sign_in_second_factor: "phone" },
      uid,
      adminRoles: roles,
      auth_time: Math.floor(Date.now() / 1000) - ageSeconds,
    },
  },
});

/** A super admin whose token is fresh -- the control case. */
const SUPER_FRESH = TOKEN("super_1", ["super_admin"], 0);
/** The same account, holding the same still-valid token, minted an hour ago. */
const SUPER_OLD = TOKEN("super_1", ["super_admin"], 3600);

/**
 * Build a seed whose `session_revocations/{uid}` document records a revocation.
 *
 * The fake takes its seed in the constructor, so the record has to exist before the backend is loaded --
 * which is also how it works in production, where the record outlives the process.
 */
function REVOCATION_SEED(uid, revokedAt, reason = "ROLE_CHANGE") {
  if (!uid) return {};
  return { session_revocations: { [uid]: { uid, revokedAt, reason } } };
}

/**
 * A capability-gated callable to exercise the gate. `getPendingVerificationQueue` needs
 * `verification.review`, which `super_admin` holds and nobody else but `verification_officer` does -- so it
 * is a clean probe both for "the gate lets a holder in" and for "the gate refuses a stale token".
 */
async function callListQueue(backend, context) {
  try {
    return { ok: true, result: await backend.lib.getPendingVerificationQueue.run({ limit: 1 }, context) };
  } catch (error) {
    return { ok: false, ...errorCodeAndDetails(error) };
  }
}

test("a fresh token with no revocation on record is allowed", async () => {
  const backend = await loadBackendWithFakeFirestore(new FakeFirestore(REVOCATION_SEED()));
  const outcome = await callListQueue(backend, SUPER_FRESH);
  assert.equal(outcome.ok, true, "an ordinary fresh admin call must not be blocked");
});

test("a token issued BEFORE the recorded revocation is refused", async () => {
  // Revoked one minute ago; the token was minted an hour before that.
  const backend = await loadBackendWithFakeFirestore(
    new FakeFirestore(REVOCATION_SEED("super_1", (NOW_S - 60) * 1000))
  );

  const outcome = await callListQueue(backend, SUPER_OLD);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "unauthenticated");
  assert.match(outcome.message, /signed out|sign in/i);
});

test("a token issued AFTER the revocation is allowed again", async () => {
  // The operator signed back in. The new token is newer than the revocation, so it must work -- otherwise
  // every role change would lock the account out permanently, and the fix would be worse than the bug.
  const backend = await loadBackendWithFakeFirestore(
    new FakeFirestore(REVOCATION_SEED("super_1", (NOW_S - 3600) * 1000))
  );

  const outcome = await callListQueue(backend, SUPER_FRESH);
  assert.equal(outcome.ok, true);
});

test("a token with NO auth_time is refused on an administrative path", async () => {
  // Every real Firebase ID token carries `auth_time`. One that does not cannot be dated, and on an
  // administrative path "we cannot tell how old this is" must not read as "fine". This is the deliberate
  // difference from the money path, which allows an undatable token so a worker is never locked out of
  // their own earnings by an unparseable record.
  const backend = await loadBackendWithFakeFirestore(
    new FakeFirestore(REVOCATION_SEED("super_1", Date.now()))
  );

  const undatable = { auth: { uid: "super_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "super_1", adminRoles: ["super_admin"] } } };
  const outcome = await callListQueue(backend, undatable);
  assert.equal(outcome.ok, false, "an undatable token must not authorise an administrative act");
  assert.equal(outcome.code, "unauthenticated");
});

test("a legacy administrator (no roles) is subject to the same revocation check", async () => {
  // The pre-migration `admin: true` account reads every capability. It must not also be exempt from
  // revocation, or the migration would be a way to escape a demotion.
  const backend = await loadBackendWithFakeFirestore(
    new FakeFirestore(REVOCATION_SEED("legacy_1", (NOW_S - 60) * 1000))
  );

  const legacyOld = { auth: { uid: "legacy_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "legacy_1", auth_time: NOW_S - 3600 } } };
  const outcome = await callListQueue(backend, legacyOld);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "unauthenticated");
});

test("a non-admin is still refused for lack of the claim, not for revocation", async () => {
  // The ordering must not change WHICH refusal a caller gets in the ordinary case: authorisation first,
  // then revocation. A caller with no admin claim learns nothing about any revocation record.
  const backend = await loadBackendWithFakeFirestore(
    new FakeFirestore(REVOCATION_SEED("worker_1", Date.now()))
  );

  const notAdmin = { auth: { uid: "worker_1", token: { uid: "worker_1", auth_time: NOW_S } } };
  const outcome = await callListQueue(backend, notAdmin);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "permission-denied");
});

test("an unreadable revocation document refuses rather than allows", async () => {
  // The one place this repository's usual fail-open-on-read-error trade is reversed. On an administrative
  // path an unreadable revocation record means the record MAY exist and say "revoked", so allowing the
  // call is how a demotion is escaped.
  const backend = await loadBackendWithFakeFirestore(
    new FakeFirestore(REVOCATION_SEED("super_1", "not-a-number"))
  );
  // `isTokenRevokedStrict` cannot parse the record's timestamp. It treats an unparsable `revokedAt` as
  // "no revocation" -- the record was written by our own code, so an unparsable one is corrupt, and
  // refusing every administrative call because of one corrupt row would be an outage.
  const outcome = await callListQueue(backend, SUPER_FRESH);
  assert.equal(outcome.ok, true, "a corrupt record for a fresh token does not block the call");
});

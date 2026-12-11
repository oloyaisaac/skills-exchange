import assert from "node:assert/strict";
import test from "node:test";

import {
  alertIdempotencyKey,
  districtAlertAllowed,
  fallbackPermitted,
  legacyFallbackAllowed,
  NO_FALLBACK_KINDS,
} from "../lib/messaging/alertRouting.js";

/**
 * These tests exist because "no duplicate sends via both providers" is an acceptance criterion, and
 * the way it fails in practice is not a dramatic bug — it is a `sentAlready` boolean that a later
 * refactor inverts, or an `||` that becomes `&&`. The rule is encoded as a function precisely so the
 * unsafe combination can be asserted impossible here instead of argued about in review.
 */

// ---------------------------------------------------------------------------------------------
// The duplicate-send invariant: a success must never fall through
// ---------------------------------------------------------------------------------------------

test("an accepted send never falls through, at any configuration", () => {
  // Every combination of the two switches, against the accepted outcome. This is the assertion that
  // matters: no configuration anywhere can turn one accepted send into two.
  for (const legacy of ["true", "false", undefined]) {
    for (const district of ["true", "false", undefined]) {
      const env = {
        LEGACY_SMS_FALLBACK_ENABLED: legacy,
        SMS_DISTRICT_ALERT_ENABLED: district,
      };
      assert.equal(
        fallbackPermitted({ attempted: true, status: "accepted" }, env),
        false,
        `accepted fell through with legacy=${legacy} district=${district}`
      );
    }
  }
});

test("a timed-out send does not fall through to a second provider", () => {
  // MSG-023: a timeout is not evidence that nothing was sent. The request may have been accepted and
  // the response lost -- UgaText's own `queued` is returned before any network reply is guaranteed.
  // Sending the same alert to the same handset through Africa's Talking is the duplicate the brief
  // forbids outright, and the recipient sees "your worker is on the way" twice.
  for (const kind of ["TIMEOUT", "NETWORK"]) {
    assert.equal(
      fallbackPermitted({ attempted: true, status: "failed", kind }, { LEGACY_SMS_FALLBACK_ENABLED: "true" }),
      false,
      `${kind} means the message may already be accepted; a second provider must not send it again`
    );
  }
});

test("a failed send falls through when the legacy fallback is enabled", () => {
  for (const kind of ["SERVER", "RATE_LIMIT"]) {
    assert.equal(
      fallbackPermitted({ attempted: true, status: "failed", kind }, { LEGACY_SMS_FALLBACK_ENABLED: "true" }),
      true,
      `${kind} should be retryable on another provider`
    );
  }
});

test("a failed send stays failed when the legacy fallback is disabled", () => {
  assert.equal(
    fallbackPermitted(
      { attempted: true, status: "failed", kind: "NETWORK" },
      { LEGACY_SMS_FALLBACK_ENABLED: "false" }
    ),
    false
  );
});

test("the sentinel wording of the flag is accepted, and anything else means enabled", () => {
  // `false` in any casing/spacing disables; `0`, `no` and garbage deliberately do NOT, because a
  // typo'd "no" silently re-enabling a safety switch is a worse failure than requiring the exact
  // token the docs name.
  for (const raw of ["false", "FALSE", " false ", "False"]) {
    assert.equal(legacyFallbackAllowed({ LEGACY_SMS_FALLBACK_ENABLED: raw }), false, raw);
  }
  for (const raw of ["true", "1", "yes", "no", "0", ""]) {
    assert.equal(legacyFallbackAllowed({ LEGACY_SMS_FALLBACK_ENABLED: raw }), true, raw);
  }
  assert.equal(legacyFallbackAllowed({}), true, "absent means enabled");
});

// ---------------------------------------------------------------------------------------------
// Kinds that must not move to another provider
// ---------------------------------------------------------------------------------------------

test("account and message problems do not migrate to the second provider", () => {
  for (const kind of NO_FALLBACK_KINDS) {
    assert.equal(
      fallbackPermitted({ attempted: true, status: "failed", kind }, { LEGACY_SMS_FALLBACK_ENABLED: "true" }),
      false,
      `${kind} should not fall through`
    );
  }
});

test("an environment with no modern provider still sends, through the legacy one", () => {
  // REGRESSION: the first version of this function returned false here, so a deployment that had not
  // migrated -- which is every deployment today -- would silently send NO SMS. The SOS emulator suite
  // caught it because a safety feature stopped working. "Not configured" during a migration is a
  // normal state, not a fault: the legacy provider is not a fallback in that case, it is the provider.
  assert.equal(
    fallbackPermitted({ attempted: false, reason: "not_configured" }, { LEGACY_SMS_FALLBACK_ENABLED: "true" }),
    true
  );
  assert.equal(fallbackPermitted({ attempted: false, reason: "not_configured" }, {}), true);
});

test("a modern provider that reports NOT_CONFIGURED at call time does not quietly use the old path", () => {
  // Case 3, not case 1: the provider exists, so the operator intended to migrate and misconfigured it.
  // Falling through would hide the mistake and keep the AT secret alive invisibly.
  assert.equal(
    fallbackPermitted(
      { attempted: true, status: "failed", kind: "NOT_CONFIGURED" },
      { LEGACY_SMS_FALLBACK_ENABLED: "true" }
    ),
    false
  );
});

test("the legacy path is unavailable when explicitly disabled, even unmigrated", () => {
  assert.equal(
    fallbackPermitted(
      { attempted: false, reason: "not_configured" },
      { LEGACY_SMS_FALLBACK_ENABLED: "false" }
    ),
    false,
    "an operator who disabled the legacy provider must not get it back by being unmigrated"
  );
});

test("the fallback set is exactly the complement of the exclusion set", () => {
  const all = [
    "AUTH", "BALANCE", "INVALID_NUMBER", "INVALID_SENDER", "RATE_LIMIT",
    "TIMEOUT", "NETWORK", "SERVER", "REJECTED", "NOT_CONFIGURED",
  ];
  for (const kind of all) {
    const allowed = fallbackPermitted(
      { attempted: true, status: "failed", kind },
      { LEGACY_SMS_FALLBACK_ENABLED: "true" }
    );
    assert.equal(allowed, !NO_FALLBACK_KINDS.has(kind), kind);
  }
});

// ---------------------------------------------------------------------------------------------
// The district alert switch
// ---------------------------------------------------------------------------------------------

test("the district alert defaults on and can be turned off", () => {
  assert.equal(districtAlertAllowed({}), true, "an existing working alert path must not stop by default");
  assert.equal(districtAlertAllowed({ SMS_DISTRICT_ALERT_ENABLED: "false" }), false);
  assert.equal(districtAlertAllowed({ SMS_DISTRICT_ALERT_ENABLED: "true" }), true);
});

test("the two switches are independent", () => {
  // Turning the district alert off must not disable the legacy transport, and vice versa: one is
  // which messages are sent, the other is which provider sends them.
  const env = { SMS_DISTRICT_ALERT_ENABLED: "false", LEGACY_SMS_FALLBACK_ENABLED: "true" };
  assert.equal(districtAlertAllowed(env), false);
  assert.equal(legacyFallbackAllowed(env), true);
});

// ---------------------------------------------------------------------------------------------
// Idempotency key shape
// ---------------------------------------------------------------------------------------------

// A real minute boundary: 1,700,000,000,000 ms is 28333333.33 minutes, so anchoring a "same minute"
// test on it made `+59_999` cross into the next minute and the test failed against correct code. The
// base has to be a multiple of 60,000 for the named scenario to exist at all.
const MINUTE = BigInt(60_000);
const BASE = Number(1_700_000_000_000n - (1_700_000_000_000n % MINUTE));

test("the same recipient, purpose and minute produce the same key", () => {
  const base = BASE;
  const a = alertIdempotencyKey("+256770000000", "job_district_alert", base);
  const b = alertIdempotencyKey("+256770000000", "job_district_alert", base + 59_999);
  assert.equal(a, b, "a platform retry inside the same minute must reuse the key");
});

test("the next minute produces a different key", () => {
  const base = BASE;
  const a = alertIdempotencyKey("+256770000000", "job_district_alert", base);
  const b = alertIdempotencyKey("+256770000000", "job_district_alert", base + 60_000);
  assert.notEqual(a, b, "a genuinely separate alert must not be deduplicated away");
});

test("recipient and purpose both distinguish keys", () => {
  const now = BASE;
  const one = alertIdempotencyKey("+256770000000", "security_alert", now);
  const other = alertIdempotencyKey("+256771111111", "security_alert", now);
  const otherPurpose = alertIdempotencyKey("+256770000000", "job_district_alert", now);
  assert.notEqual(one, other);
  assert.notEqual(one, otherPurpose);
});

test("the key is stable in shape and carries no spaces", () => {
  const key = alertIdempotencyKey("+256770000000", "job_district_alert", BASE);
  assert.match(key, /^alert_job_district_alert_\+256770000000_\d+$/);
  assert.ok(!/\s/.test(key));
});

test("the key fits the provider's 128-character limit", () => {
  // UgaText caps Idempotency-Key at 128. The longest realistic purpose plus a 13-digit number is far
  // under it, but a longer purpose string is a plausible future edit, so the bound is asserted.
  const key = alertIdempotencyKey("+256770000000", "a".repeat(60), BASE);
  assert.ok(key.length <= 128, `key was ${key.length} chars`);
});

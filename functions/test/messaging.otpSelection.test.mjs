import assert from "node:assert/strict";
import test from "node:test";

import { loadOtpConfig, selectOtpProvider } from "../lib/messaging/otpProvider.js";

/**
 * The OTP path is behind a flag because registration and login are load-bearing. What these tests
 * establish is narrower than "OTP works" — they prove the *selection* rule, because that is the part
 * that decides whether an outage is possible:
 *
 *   `null` means "stay on the existing provider", never "fail".
 *
 * A selection rule that returned a half-configured service would not fail at selection time; it would
 * fail on the first real login, which is the worst moment to discover it.
 */

const CREDS = { UGATEXT_CLIENT_ID: "client-id-123456", UGATEXT_CLIENT_SECRET: "s".repeat(32) };
const fakeTransport = async () => ({ status: 200, headers: {}, body: "{}" });

test("disabled unless the flag means true, tolerating casing and whitespace", () => {
  // Anything else — absent, "1", "yes", "on", "false" — leaves the existing provider in place. A
  // half-set variable meaning "on" is how a partially-approved account starts charging for OTP.
  for (const value of [undefined, "", "1", "yes", "on", "false", "no", "0", "disabled"]) {
    const env = { ...CREDS, UGATEXT_OTP_ENABLED: value };
    assert.equal(loadOtpConfig(env), null, `UGATEXT_OTP_ENABLED=${JSON.stringify(value)} must not enable OTP`);
  }
  // Casing and a stray space are tolerated, and deliberately so: `true ` pasted out of a runbook is
  // an operator asking for this. Rejecting it would be a fail-safe that reads as a bug — the operator
  // would believe OTP is on and it would silently not be.
  for (const value of ["true", "TRUE", "True", " true ", "true\n"]) {
    assert.ok(
      loadOtpConfig({ ...CREDS, UGATEXT_OTP_ENABLED: value }),
      `UGATEXT_OTP_ENABLED=${JSON.stringify(value)} is the operator enabling OTP`
    );
  }
});

test("enabled but without credentials is still disabled, not half-enabled", () => {
  assert.equal(loadOtpConfig({ UGATEXT_OTP_ENABLED: "true" }), null);
  assert.equal(
    loadOtpConfig({ UGATEXT_OTP_ENABLED: "true", UGATEXT_CLIENT_ID: "short", UGATEXT_CLIENT_SECRET: "s".repeat(32) }),
    null,
    "a truncated client id must not produce a service that fails at login"
  );
  assert.equal(
    loadOtpConfig({ UGATEXT_OTP_ENABLED: "true", UGATEXT_CLIENT_ID: "client-id-123456", UGATEXT_CLIENT_SECRET: "short" }),
    null
  );
});

test("selection returns null when there is no transport, even fully configured", () => {
  // No transport means no way to call the provider. Returning a service anyway would produce a
  // failure on the first send instead of a clean fallback to the working path.
  assert.equal(selectOtpProvider({ ...CREDS, UGATEXT_OTP_ENABLED: "true" }, undefined), null);
});

test("selection returns null when disabled, even fully configured and with a transport", () => {
  assert.equal(selectOtpProvider({ ...CREDS }, fakeTransport), null);
  assert.equal(selectOtpProvider({ ...CREDS, UGATEXT_OTP_ENABLED: "false" }, fakeTransport), null);
});

test("selection produces a service only when every precondition holds", () => {
  const service = selectOtpProvider({ ...CREDS, UGATEXT_OTP_ENABLED: "true" }, fakeTransport);
  assert.ok(service, "a fully configured, enabled deployment must get the new provider");
  assert.equal(service.testMode, false);
});

test("test mode is reported, and is opt-in", () => {
  const plain = selectOtpProvider({ ...CREDS, UGATEXT_OTP_ENABLED: "true" }, fakeTransport);
  assert.equal(plain.testMode, false, "test mode must never be the default");
  const testing = selectOtpProvider(
    { ...CREDS, UGATEXT_OTP_ENABLED: "true", UGATEXT_OTP_TEST_MODE: "true" },
    fakeTransport
  );
  assert.equal(testing.testMode, true);
});

test("the service id defaults to `default`", () => {
  const config = loadOtpConfig({ ...CREDS, UGATEXT_OTP_ENABLED: "true" });
  assert.equal(config.serviceId, "default");
  const explicit = loadOtpConfig({
    ...CREDS,
    UGATEXT_OTP_ENABLED: "true",
    UGATEXT_OTP_SERVICE_ID: "vsvc_abc123",
  });
  assert.equal(explicit.serviceId, "vsvc_abc123");
});

test("the credentials are never echoed in the config object's enumerable surface beyond what is needed", () => {
  // Not a security boundary — the caller needs them — but a guard against the config being logged
  // wholesale. If this ever grows a `toString`, this test is the reminder that it must not print the
  // secret.
  const config = loadOtpConfig({ ...CREDS, UGATEXT_OTP_ENABLED: "true" });
  assert.equal(typeof config.toString, "function");
  assert.ok(!config.toString().includes(CREDS.UGATEXT_CLIENT_SECRET), "toString must not leak the secret");
});

// ---------------------------------------------------------------------------------------------
// The sender-id regression (MSG-004)
// ---------------------------------------------------------------------------------------------

test("the SMS provider is constructible from ordinary environment values", async () => {
  // REGRESSION: `ugatextProviderFromSecrets` passed the sender id through a secret helper whose
  // fallback made it read `process.env` by accident. That worked, but it looked like a hardcoded empty
  // string, and a documentation-led "cleanup" would have made `loadUgaTextConfig` return null for
  // every deployment -- which reads as "UgaText is not configured" rather than "there is a bug".
  //
  // This test asserts the *contract* rather than the caller's expression, so any future refactor that
  // genuinely breaks configurability fails here instead of in production.
  const { loadUgaTextConfig } = await import("../lib/messaging/ugatextProvider.js");
  const config = loadUgaTextConfig({
    UGATEXT_CLIENT_ID: "client-id-123456",
    UGATEXT_CLIENT_SECRET: "s".repeat(32),
    UGATEXT_SENDER_ID: "SKILLSX",
  });
  assert.ok(config, "a fully configured deployment must produce a config");
  assert.equal(config.senderId, "SKILLSX");
});

test("an absent sender id disables SMS rather than defaulting to the provider's own", async () => {
  const { loadUgaTextConfig } = await import("../lib/messaging/ugatextProvider.js");
  const base = { UGATEXT_CLIENT_ID: "client-id-123456", UGATEXT_CLIENT_SECRET: "s".repeat(32) };
  assert.equal(loadUgaTextConfig(base), null, "no default sender may be assumed");
  assert.equal(loadUgaTextConfig({ ...base, UGATEXT_SENDER_ID: "" }), null);
  assert.equal(loadUgaTextConfig({ ...base, UGATEXT_SENDER_ID: "   " }), null, "whitespace is not a sender id");
  assert.equal(loadUgaTextConfig({ ...base, UGATEXT_SENDER_ID: "TOOLONGSENDER" }), null, "over 11 chars is invalid");
});

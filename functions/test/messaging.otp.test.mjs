/**
 * UgaText Verify: OTP start/check, failure mapping, and the isolation guarantee.
 *
 * The brief's Part C test list is: registration, login, resend, invalid, expired, too many, duplicate,
 * network failure, recovery. The ones that are provider-independent (rate limits, attempt counts) are
 * already covered by the existing `otp.test.mjs` and stay there. What is added here is the provider
 * boundary plus the rule that a missing UgaText configuration must not break registration.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  createUgaTextOtp,
  loadOtpConfig,
  classifyOtpFailure,
  parseStartResponse,
  parseCheckResponse,
  selectOtpProvider,
  otpUserMessage,
  OtpProviderError,
} from "../lib/messaging/otpProvider.js";
import { UGATEXT_BASE_URL } from "../lib/messaging/ugatextProvider.js";

const CONFIG = {
  clientId: "uga_client_id_example",
  clientSecret: "sk_test_0123456789abcdef",
  serviceId: "vsvc_1",
  testMode: false,
};

function stub(response = {}) {
  const calls = [];
  const transport = async (request) => {
    calls.push(request);
    return {
      status: response.status ?? 200,
      headers: response.headers ?? {},
      body: response.body ?? "{}",
    };
  };
  return { transport, calls };
}

/** The documented `/verify/start` success body. */
const START_BODY = JSON.stringify({
  success: true,
  verification_id: "v_1760425200000_8fa12bc3901d",
  service_id: "vsvc_1760400000000_9b8a1c2d",
  status: "pending",
  expires_at: "2026-10-30T15:30:00.000Z",
  resend_after: "2026-10-30T15:26:00.000Z",
  masked_phone: "+256772 ••• 456",
  recipient_masked: "+256772 ••• 456",
  test_mode: false,
  mode: "live",
  carrier_segments: 1,
  cost_units: 1,
  cost_ugx: 25,
});

// ---------------------------------------------------------------------------------------------
// Isolation: the "do not break working auth" guarantee
// ---------------------------------------------------------------------------------------------

test("OTP is off unless explicitly enabled, so a partial rollout cannot charge for it", () => {
  const full = {
    UGATEXT_CLIENT_ID: CONFIG.clientId,
    UGATEXT_CLIENT_SECRET: CONFIG.clientSecret,
    UGATEXT_OTP_SERVICE_ID: "vsvc_1",
  };
  assert.equal(loadOtpConfig(full), null);
  assert.equal(loadOtpConfig({ ...full, UGATEXT_OTP_ENABLED: "yes" }), null);
  assert.equal(loadOtpConfig({ ...full, UGATEXT_OTP_ENABLED: "1" }), null);
  assert.deepEqual(loadOtpConfig({ ...full, UGATEXT_OTP_ENABLED: "true" }), CONFIG);
});

test("an enabled flag with missing credentials still yields null", () => {
  assert.equal(loadOtpConfig({ UGATEXT_OTP_ENABLED: "true" }), null);
  assert.equal(
    loadOtpConfig({ UGATEXT_OTP_ENABLED: "true", UGATEXT_CLIENT_ID: CONFIG.clientId }),
    null
  );
});

test("selectOtpProvider returns null to stay on the current path, never an error", () => {
  const { transport } = stub();
  // Unconfigured: the caller keeps using the existing provider.
  assert.equal(selectOtpProvider({}, transport), null);
  // Configured: the UgaText service is offered.
  const service = selectOtpProvider(
    {
      UGATEXT_CLIENT_ID: CONFIG.clientId,
      UGATEXT_CLIENT_SECRET: CONFIG.clientSecret,
      UGATEXT_OTP_ENABLED: "true",
    },
    transport
  );
  assert.ok(service);
  assert.equal(typeof service.start, "function");
  assert.equal(typeof service.check, "function");
});

test("no transport means no provider, so a test cannot accidentally dial the network", () => {
  assert.equal(
    selectOtpProvider(
      {
        UGATEXT_CLIENT_ID: CONFIG.clientId,
        UGATEXT_CLIENT_SECRET: CONFIG.clientSecret,
        UGATEXT_OTP_ENABLED: "true",
      },
      undefined
    ),
    null
  );
});

// ---------------------------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------------------------

test("start posts the documented body and returns a usable challenge", async () => {
  const { transport, calls } = stub({ body: START_BODY });
  const service = createUgaTextOtp(CONFIG, transport, () => Date.UTC(2026, 9, 30, 15, 25));

  const challenge = await service.start({ phone: "+256772123456", externalReference: "user_signup_9841" });

  assert.equal(calls[0].url, `${UGATEXT_BASE_URL}/verify/start`);
  assert.equal(calls[0].headers["Client-ID"], CONFIG.clientId);
  assert.equal(calls[0].headers["Client-Secret"], CONFIG.clientSecret);
  assert.deepEqual(JSON.parse(calls[0].body), {
    phone_number: "+256772123456",
    service_id: "vsvc_1",
    external_reference: "user_signup_9841",
  });

  assert.equal(challenge.verificationId, "v_1760425200000_8fa12bc3901d");
  assert.equal(challenge.expiresAt, Date.parse("2026-10-30T15:30:00.000Z"));
  assert.equal(challenge.resendAfter, Date.parse("2026-10-30T15:26:00.000Z"));
  assert.equal(challenge.testMode, false);
  assert.equal(challenge.costUgx, 25);
});

test("a missing expiry falls back to a sane default rather than NaN", () => {
  const now = Date.UTC(2026, 9, 30, 15, 25);
  const challenge = parseStartResponse(
    200,
    JSON.stringify({ success: true, verification_id: "v_1" }),
    now
  );
  // NaN would compare false against every deadline check, making an expired code look valid.
  assert.equal(Number.isFinite(challenge.expiresAt), true);
  assert.equal(challenge.expiresAt, now + 5 * 60 * 1000);
  assert.equal(Number.isFinite(challenge.resendAfter), true);
});

test("a start without a session id is a failure, not a challenge with an empty id", () => {
  assert.throws(
    () => parseStartResponse(200, JSON.stringify({ success: true }), Date.now()),
    (error) => error instanceof OtpProviderError && error.kind === "SERVER"
  );
});

test("the sandbox is flagged so a test run cannot look like production", () => {
  const challenge = parseStartResponse(
    200,
    JSON.stringify({
      success: true,
      verification_id: "v_1",
      test_mode: true,
      mode: "sandbox",
      cost_ugx: 0,
    }),
    Date.now()
  );
  assert.equal(challenge.testMode, true);
  assert.equal(challenge.costUgx, 0);
});

// ---------------------------------------------------------------------------------------------
// Rate limits and abuse protection
// ---------------------------------------------------------------------------------------------

test("a resend inside the cooldown surfaces the provider's remaining seconds", async () => {
  const { transport } = stub({
    status: 429,
    body: JSON.stringify({
      success: false,
      retry_after_seconds: 37,
      error: {
        code: "COOLDOWN_ACTIVE",
        message: "Please wait 37 seconds before requesting another verification code.",
        retry_after_seconds: 37,
      },
    }),
  });
  const service = createUgaTextOtp(CONFIG, transport);

  await assert.rejects(
    () => service.start({ phone: "+256772123456" }),
    (error) => {
      assert.ok(error instanceof OtpProviderError);
      assert.equal(error.kind, "COOLDOWN");
      assert.equal(error.retryAfterMs, 37_000);
      return true;
    }
  );
});

test("the three provider anti-abuse limits are distinguished, not collapsed into 429", () => {
  assert.equal(classifyOtpFailure(429, "PHONE_RATE_LIMITED"), "PHONE_RATE_LIMITED");
  assert.equal(classifyOtpFailure(429, "IP_RATE_LIMITED"), "IP_RATE_LIMITED");
  assert.equal(classifyOtpFailure(429, "ACCOUNT_RATE_LIMITED"), "RATE_LIMIT");
  assert.equal(classifyOtpFailure(429, "COOLDOWN_ACTIVE"), "COOLDOWN");
});

test("MSG-032: a missing or disabled Verify Service is an operator fault, not the user's mistake", () => {
  // UgaText documents both as 404s. Collapsed into `REJECTED` they surfaced to the person logging in as
  // though their number were wrong, while the fix was `UGATEXT_OTP_SERVICE_ID`.
  assert.equal(classifyOtpFailure(404, "SERVICE_NOT_FOUND"), "AUTH");
  assert.equal(classifyOtpFailure(404, "SERVICE_INACTIVE"), "AUTH");

  const message = otpUserMessage(new OtpProviderError("AUTH", "x"));
  // `unavailable` -- transient from the caller's point of view, and explicitly not `invalid-argument`,
  // which is what a wrong code produces and would tell the person their number is at fault.
  assert.equal(message.code, "unavailable", "an operator fault is not the caller's invalid-argument");
  assert.doesNotMatch(message.message, /your (number|code)|incorrect/i, "it must not blame the user");
});

test("MSG-032: every documented Verify error still degrades safely", () => {
  // The property that matters for the ones with no specific handling: never `approved`, never retried
  // blindly. A new documented code appearing tomorrow must land in this class rather than falling
  // through to a success path.
  for (const code of [
    "VERIFICATION_NOT_FOUND",
    "SESSION_INVALIDATED",
    "SMS_DELIVERY_FAILED",
    "COUNTRY_RESTRICTED",
    "IP_NOT_WHITELISTED",
    "MISSING_REQUIRED_FIELDS",
    "SOMETHING_UGATEXT_ADDS_NEXT_YEAR",
  ]) {
    const kind = classifyOtpFailure(400, code);
    assert.notEqual(kind, "approved", code);
    assert.ok(["REJECTED", "AUTH", "RATE_LIMIT"].includes(kind), `${code} -> ${kind}`);
  }
});

test("a phone limit and an IP limit produce different user messages", () => {
  const phone = otpUserMessage(new OtpProviderError("PHONE_RATE_LIMITED", "x"));
  const ip = otpUserMessage(new OtpProviderError("IP_RATE_LIMITED", "x"));
  assert.equal(phone.code, "resource-exhausted");
  assert.equal(ip.code, "resource-exhausted");
  // Same code class, different wording: one blames the phone, the other the network.
  assert.notEqual(phone.message, ip.message);
});

test("an operator failure never reads as the user's mistake", () => {
  for (const kind of ["BALANCE", "AUTH", "SERVER", "NOT_CONFIGURED"]) {
    const message = otpUserMessage(new OtpProviderError(kind, "boom"));
    assert.equal(message.code, "unavailable", `${kind} must not be a user error`);
  }
  const invalid = otpUserMessage(new OtpProviderError("INVALID_NUMBER", "boom"));
  assert.equal(invalid.code, "invalid-argument");
});

// ---------------------------------------------------------------------------------------------
// Check
// ---------------------------------------------------------------------------------------------

test("an approved code returns approved and the verification time", async () => {
  const { transport, calls } = stub({
    body: JSON.stringify({
      success: true,
      status: "approved",
      verification_id: "v_1",
      verified_at: "2026-10-30T15:25:42.110Z",
    }),
  });
  const service = createUgaTextOtp(CONFIG, transport);

  const result = await service.check({ verificationId: "v_1", code: "482910" });

  assert.equal(calls[0].url, `${UGATEXT_BASE_URL}/verify/check`);
  assert.deepEqual(JSON.parse(calls[0].body), { verification_id: "v_1", code: "482910" });
  assert.equal(result.status, "approved");
  assert.equal(result.verifiedAt, Date.parse("2026-10-30T15:25:42.110Z"));
});

test("a wrong code reports the provider's remaining attempts", () => {
  const result = parseCheckResponse(
    400,
    JSON.stringify({
      success: false,
      status: "invalid",
      verification_id: "v_1",
      attempts_remaining: 4,
      error: { code: "INVALID_CODE", message: "incorrect. 4 attempt(s) remaining." },
    })
  );
  assert.deepEqual(result, { status: "invalid", attemptsRemaining: 4 });
});

test("a wrong code is a normal event, not an outage", async () => {
  const { transport } = stub({
    status: 400,
    body: JSON.stringify({ success: false, status: "invalid", error: { code: "INVALID_CODE" } }),
  });
  const service = createUgaTextOtp(CONFIG, transport);
  // Must resolve, not throw: a wrong code must not be logged as a provider failure.
  const result = await service.check({ verificationId: "v_1", code: "000000" });
  assert.equal(result.status, "invalid");
});

test("expiry and attempt exhaustion are distinct outcomes", () => {
  assert.deepEqual(
    parseCheckResponse(400, JSON.stringify({ status: "expired", error: { code: "CODE_EXPIRED" } })),
    { status: "expired" }
  );
  assert.deepEqual(
    parseCheckResponse(
      429,
      JSON.stringify({ status: "failed", error: { code: "MAX_ATTEMPTS_EXCEEDED" } })
    ),
    { status: "too_many_attempts" }
  );
});

test("an unknown session is not_found, not a silent approval", () => {
  assert.deepEqual(
    parseCheckResponse(404, JSON.stringify({ success: false, error: { code: "NOT_FOUND" } })),
    { status: "not_found" }
  );
});

test("a provider 5xx is an outage and must not be reported as a wrong code", () => {
  assert.throws(
    () => parseCheckResponse(500, JSON.stringify({ success: false, error: { code: "INTERNAL" } })),
    (error) => error instanceof OtpProviderError && error.kind === "SERVER"
  );
});

test("an unrecognised 4xx fails closed as invalid, never as approved", () => {
  const result = parseCheckResponse(418, JSON.stringify({ status: "teapot" }));
  assert.equal(result.status, "invalid");
  assert.notEqual(result.status, "approved");
});

test("a malformed code never reaches the provider and consumes no attempt", async () => {
  const { transport, calls } = stub();
  const service = createUgaTextOtp(CONFIG, transport);

  for (const code of ["", "abc", "12", "123456789", "12345a"]) {
    const result = await service.check({ verificationId: "v_1", code });
    assert.equal(result.status, "invalid", `expected ${JSON.stringify(code)} to be invalid`);
  }
  assert.equal(calls.length, 0);
});

test("a forged session id never reaches the provider", async () => {
  const { transport, calls } = stub();
  const service = createUgaTextOtp(CONFIG, transport);

  for (const id of ["../../auth/api-keys", "", "v 1", "v".repeat(200)]) {
    const result = await service.check({ verificationId: id, code: "123456" });
    assert.equal(result.status, "not_found");
  }
  assert.equal(calls.length, 0);
});

test("a network failure during check is transient, not an invalid code", async () => {
  const transport = async () => {
    const error = new Error("socket hang up");
    error.code = "ECONNRESET";
    throw error;
  };
  const service = createUgaTextOtp(CONFIG, transport);
  await assert.rejects(
    () => service.check({ verificationId: "v_1", code: "123456" }),
    (error) => {
      assert.ok(error instanceof OtpProviderError);
      assert.equal(error.kind, "NETWORK");
      return true;
    }
  );
});

test("the sandbox code is documented as always approving, and that is what the parser does", () => {
  // Recorded so nobody 'fixes' this into a real check: in sandbox/test mode 123456 is always approved
  // by the provider, and the platform must therefore never treat a sandbox approval as verification
  // of a real phone number.
  const result = parseCheckResponse(200, JSON.stringify({ success: true, status: "approved" }));
  assert.equal(result.status, "approved");
});

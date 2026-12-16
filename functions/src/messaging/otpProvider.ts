/**
 * Phone verification against UgaText Verify.
 *
 * ## Why this is a migration and not a rewrite
 *
 * The existing flow in `functions/src/index.ts` (`sendOtp` / `verifyOtp`) already has the parts that
 * are hard to get right, and they are *provider-independent*:
 *
 *   - per-phone send cooldown and hourly cap (`otp.ts:evaluateSendRate`)
 *   - per-attempt accounting before the provider call, so a hung request cannot be retried freely
 *     (`evaluateVerifyRate`, and the deliberate ordering in `verifyOtp`)
 *   - per-IP throttle (`OTP_IP_MAX_SENDS` in an hour)
 *   - a hashed challenge document keyed by phone, not by session
 *   - `findOrCreateUserByPhone` + custom token issuance
 *   - `verifyOtpDestinationFields` writing `phoneVerified` / `momoNumberUpdatedAt`
 *
 * All of that stays. What changes is the two provider calls in the middle, and they map almost
 * one-to-one onto Africa's Talking's OTP API:
 *
 *   AT `POST /version1/otps`                 -> UgaText `POST /verify/start`
 *   AT `POST /version1/otps/{requestId}/verify` -> UgaText `POST /verify/check`
 *
 * Africa's Talking returned a `requestId`; UgaText returns a `verification_id`. Both are carried into
 * the challenge document under the existing `requestId` field so the stored shape, and every reader of
 * it, is unchanged.
 *
 * ## What UgaText gives us that AT did not
 *
 * From `https://docs.ugatext.com/sms/otp-verification` (2026-11-24): codes are generated from CSPRNG
 * bytes and stored HMAC-SHA256-hashed with a per-session salt; comparison is constant-time; units are
 * reserved before send and automatically refunded on `SMS_DELIVERY_FAILED`; and the server enforces a
 * per-phone cooldown (default 60 s), 5 OTPs/hour per phone, 30 requests/minute per IP and 300/minute
 * per account.
 *
 * That last set matters for the brief's "abuse protection" requirement: it is defence *in depth*, not
 * a replacement. This platform's own limits stay exactly where they are, because the provider's limits
 * are per-account-per-phone and ours are per-IP-per-phone on our own endpoint, and neither sees the
 * other's counters.
 *
 * ## The blocker rule
 *
 * The brief is explicit: do not disable working auth until the replacement passes, and if OTP cannot
 * migrate safely, isolate it and report it. So this module never *replaces* the call site by deleting
 * the old one. It produces a provider that a feature flag can select, and `selectOtpProvider` returns
 * `null` when UgaText is not fully configured — which is the signal to stay on the current path rather
 * than to fail registration for everybody.
 */

import { type SmsErrorKind, maskMsisdn } from "./smsProvider.js";
import {
  UGATEXT_BASE_URL,
  type SmsTransport,
  type SmsTransportResponse,
} from "./ugatextProvider.js";

/**
 * A verification session, as the caller needs it.
 *
 * `expiresAt` and `resendAfter` are epoch ms so the existing challenge document, which stores
 * `sentAt` as a number, does not need a type change.
 */
export interface OtpChallenge {
  readonly verificationId: string;
  readonly expiresAt: number;
  readonly resendAfter: number;
  /** True when the provider is in sandbox/test mode: no real SMS, and `123456` always passes. */
  readonly testMode: boolean;
  readonly costUgx: number;
}

export type OtpCheckResult =
  | { readonly status: "approved"; readonly verifiedAt: number }
  /** Wrong code. `attemptsRemaining` is the provider's count, which the server also enforces. */
  | { readonly status: "invalid"; readonly attemptsRemaining?: number }
  | { readonly status: "expired" }
  | { readonly status: "too_many_attempts" }
  /** The session is unknown to the provider, e.g. it was pruned or the id is forged. */
  | { readonly status: "not_found" };

/** A failure that the caller must translate into a user-facing auth error. */
export class OtpProviderError extends Error {
  readonly kind: SmsErrorKind | "COOLDOWN" | "PHONE_RATE_LIMITED" | "IP_RATE_LIMITED";
  readonly retryAfterMs?: number;

  constructor(
    kind: OtpProviderError["kind"],
    message: string,
    options: { retryAfterMs?: number } = {}
  ) {
    super(message);
    this.name = "OtpProviderError";
    this.kind = kind;
    if (options.retryAfterMs !== undefined) this.retryAfterMs = options.retryAfterMs;
  }
}

export interface OtpService {
  /** Send a code. Throws `OtpProviderError`. */
  start(input: { readonly phone: string; readonly externalReference?: string }): Promise<OtpChallenge>;
  /** Check a code. Returns a result; throws only on transport/provider failure. */
  check(input: { readonly verificationId: string; readonly code: string }): Promise<OtpCheckResult>;
  readonly testMode: boolean;
}

export interface OtpConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  /** `vsvc_...` or `default`. The provider documents `default` as the account's default service. */
  readonly serviceId: string;
  /** True when the service is configured in the provider's test mode. */
  readonly testMode: boolean;
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
}

/**
 * Read OTP configuration.
 *
 * The credentials are the same pair as SMS, because it is one account and one wallet — but the OTP
 * service id is separate, because whether OTP is *enabled* is a distinct account fact from whether SMS
 * is. `UGATEXT_OTP_ENABLED` must be the literal string `"true"`: a half-set variable meaning "on" is
 * how a partially-approved account starts charging for verification.
 */
export function loadOtpConfig(env: Record<string, string | undefined>): OtpConfig | null {
  if ((env.UGATEXT_OTP_ENABLED ?? "").trim().toLowerCase() !== "true") return null;
  const clientId = (env.UGATEXT_CLIENT_ID ?? "").trim();
  const clientSecret = (env.UGATEXT_CLIENT_SECRET ?? "").trim();
  if (clientId.length < 8 || clientSecret.length < 16) return null;
  return {
    clientId,
    clientSecret,
    serviceId: (env.UGATEXT_OTP_SERVICE_ID ?? "default").trim() || "default",
    testMode: (env.UGATEXT_OTP_TEST_MODE ?? "").trim().toLowerCase() === "true",
  };
}

/** The UgaText error codes for OTP, mapped onto the shared vocabulary plus the OTP-specific limits. */
export function classifyOtpFailure(httpStatus: number, code: string): OtpProviderError["kind"] {
  const upper = code.toUpperCase();
  // MSG-032: a missing or disabled Verify Service is an operator problem, not a user problem. Mapped to
  // `AUTH` -- the same "credentials or account configuration, never retry, tell the operator" class --
  // because leaving it as `REJECTED` reported it to the person trying to log in as though their number
  // were at fault, while the actual fix was `UGATEXT_OTP_SERVICE_ID`. `SMS_DELIVERY_FAILED` stays
  // `REJECTED`: that one IS about this send, and UgaText refunds the reserved units automatically.
  if (upper === "SERVICE_NOT_FOUND" || upper === "SERVICE_INACTIVE") return "AUTH";
  if (upper === "COOLDOWN_ACTIVE") return "COOLDOWN";
  if (upper === "PHONE_RATE_LIMITED") return "PHONE_RATE_LIMITED";
  if (upper === "IP_RATE_LIMITED") return "IP_RATE_LIMITED";
  if (upper === "ACCOUNT_RATE_LIMITED" || httpStatus === 429) return "RATE_LIMIT";
  if (upper.includes("API_KEY") || httpStatus === 401) return "AUTH";
  if (upper.includes("INSUFFICIENT") || httpStatus === 402) return "BALANCE";
  if (upper.includes("INVALID_PHONE") || httpStatus === 422) return "INVALID_NUMBER";
  if (httpStatus >= 500) return "SERVER";
  return "REJECTED";
}

/** Parse `POST /verify/start`. */
export function parseStartResponse(
  status: number,
  body: string,
  now: number
): OtpChallenge {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(body) as Record<string, unknown>;
  } catch {
    throw new OtpProviderError("SERVER", "The verification service returned an unreadable body");
  }

  const error = (parsed.error ?? {}) as Record<string, unknown>;
  if (status < 200 || status >= 300 || parsed.success === false) {
    const code = String(error.code ?? "UNKNOWN");
    const retryAfter = Number(error.retry_after_seconds ?? parsed.retry_after_seconds);
    throw new OtpProviderError(classifyOtpFailure(status, code), String(error.message ?? "Verification failed"), {
      ...(Number.isFinite(retryAfter) ? { retryAfterMs: retryAfter * 1000 } : {}),
    });
  }

  const verificationId = String(parsed.verification_id ?? "").trim();
  if (verificationId.length === 0) {
    throw new OtpProviderError("SERVER", "The verification service returned no session id");
  }

  // The provider states both timestamps, but a missing one must not become NaN (which compares false
  // against everything and would make an expired code look valid).
  const expiry = Date.parse(String(parsed.expires_at ?? ""));
  const resend = Date.parse(String(parsed.resend_after ?? ""));
  const amount = Number(parsed.cost_ugx ?? 0);

  return {
    verificationId,
    expiresAt: Number.isFinite(expiry) ? expiry : now + 5 * 60 * 1000,
    resendAfter: Number.isFinite(resend) ? resend : now + 60 * 1000,
    testMode: parsed.test_mode === true || String(parsed.mode ?? "") === "sandbox",
    costUgx: Number.isFinite(amount) ? amount : 0,
  };
}

/**
 * Parse `POST /verify/check`.
 *
 * The provider signals a wrong code with HTTP 400 and `status: "invalid"`, not with a thrown transport
 * error, so this returns a result rather than throwing. That distinction matters: a wrong code is a
 * normal user event and must not be logged as an outage.
 */
export function parseCheckResponse(status: number, body: string): OtpCheckResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(body) as Record<string, unknown>;
  } catch {
    throw new OtpProviderError("SERVER", "The verification service returned an unreadable body");
  }

  const rawStatus = String(parsed.status ?? "").toLowerCase();
  const error = (parsed.error ?? {}) as Record<string, unknown>;
  const code = String(error.code ?? "");
  const verifiedAt = Date.parse(String(parsed.verified_at ?? ""));

  if (rawStatus === "approved" || rawStatus === "verified") {
    return { status: "approved", verifiedAt: Number.isFinite(verifiedAt) ? verifiedAt : Date.now() };
  }
  if (rawStatus === "invalid" || code === "INVALID_CODE") {
    const remaining = Number(parsed.attempts_remaining ?? error.attempts_remaining);
    return {
      status: "invalid",
      ...(Number.isFinite(remaining) ? { attemptsRemaining: remaining } : {}),
    };
  }
  if (code === "CODE_EXPIRED" || rawStatus === "expired") return { status: "expired" };
  if (code === "MAX_ATTEMPTS_EXCEEDED" || rawStatus === "too_many_attempts") {
    return { status: "too_many_attempts" };
  }
  if (status === 404 || code === "NOT_FOUND") return { status: "not_found" };

  // A 5xx is genuinely an outage and must not be reported to the user as "wrong code".
  if (status >= 500) {
    throw new OtpProviderError("SERVER", String(error.message ?? "Verification service unavailable"));
  }
  // Any other 4xx: the provider refused. Treat as invalid rather than approved, never the reverse.
  return { status: "invalid" };
}

/** Build the Verify client. */
export function createUgaTextOtp(
  config: OtpConfig,
  transport: SmsTransport,
  now: () => number = Date.now
): OtpService {
  const baseUrl = (config.baseUrl ?? UGATEXT_BASE_URL).replace(/\/+$/, "");
  const timeoutMs = config.timeoutMs ?? 10_000;

  async function post(path: string, payload: unknown): Promise<SmsTransportResponse> {
    try {
      return await transport({
        method: "POST",
        url: `${baseUrl}${path}`,
        headers: {
          "Client-ID": config.clientId,
          "Client-Secret": config.clientSecret,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        timeoutMs,
      });
    } catch (error: any) {
      const kind = String(error?.code ?? "") === "ETIMEDOUT" ? "TIMEOUT" : "NETWORK";
      throw new OtpProviderError(kind, `Verification request failed: ${error?.message ?? "network"}`);
    }
  }

  return {
    testMode: config.testMode,

    async start(input) {
      const response = await post("/verify/start", {
        phone_number: input.phone,
        service_id: config.serviceId,
        ...(input.externalReference ? { external_reference: input.externalReference } : {}),
      });
      const challenge = parseStartResponse(response.status, response.body, now());
      // Never log the code or the full number. The session id is safe and is what an operator needs
      // to trace a support ticket.
      console.info("OTP started", {
        verificationId: challenge.verificationId,
        to: maskMsisdn(input.phone),
        testMode: challenge.testMode,
      });
      return challenge;
    },

    async check(input) {
      if (!/^[A-Za-z0-9_\-]{1,128}$/.test(input.verificationId)) {
        return { status: "not_found" };
      }
      if (!/^\d{4,8}$/.test(input.code)) {
        // The caller validates this too; failing here keeps a malformed code from reaching the
        // provider and consuming an attempt.
        return { status: "invalid" };
      }
      const response = await post("/verify/check", {
        verification_id: input.verificationId,
        code: input.code,
      });
      return parseCheckResponse(response.status, response.body);
    },
  };
}

/**
 * Choose the OTP provider, or `null` to stay on the existing path.
 *
 * This is the isolation the brief asks for. Returning `null` is not an error: it means "do not switch",
 * which keeps registration and login working exactly as they do today while UgaText OTP approval is
 * pending. The call site must treat `null` as "use the current provider", never as "fail".
 */
export function selectOtpProvider(
  env: Record<string, string | undefined>,
  transport: SmsTransport | undefined
): OtpService | null {
  if (!transport) return null;
  const config = loadOtpConfig(env);
  if (!config) return null;
  return createUgaTextOtp(config, transport);
}

/** Translate an `OtpProviderError` into the phrasing a user should see. */
export function otpUserMessage(error: OtpProviderError): { code: string; message: string } {
  switch (error.kind) {
    case "COOLDOWN":
    case "PHONE_RATE_LIMITED":
      return { code: "resource-exhausted", message: "Please wait before requesting another code" };
    case "IP_RATE_LIMITED":
    case "RATE_LIMIT":
      return {
        code: "resource-exhausted",
        message: "Too many verification requests from this network. Try again later.",
      };
    case "INVALID_NUMBER":
      return { code: "invalid-argument", message: "Enter a valid Ugandan phone number" };
    case "BALANCE":
    case "AUTH":
    case "NOT_CONFIGURED":
      // An operator problem must not read as the user's mistake.
      return { code: "unavailable", message: "Could not send the verification code" };
    default:
      return { code: "unavailable", message: "Could not send the verification code" };
  }
}

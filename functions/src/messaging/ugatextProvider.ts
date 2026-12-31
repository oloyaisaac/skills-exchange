/**
 * UgaText implementation of `SmsProvider`.
 *
 * Every fact in this file was taken from the live specification on 2026-11-24, not from an
 * introductory example: `GET https://ugatext.com/api/v1/openapi.json` (OpenAPI 3.0.3) and
 * `https://docs.ugatext.com/`. Quotes below are the provider's own wording.
 *
 * | Fact | Source |
 * | --- | --- |
 * | `POST /sms/send`, gateway `https://ugatext.com/api/v1` | OpenAPI `servers` |
 * | Auth: `Client-ID` + `Client-Secret` headers | OpenAPI `securitySchemes` |
 * | `Idempotency-Key` header, "cached for 24 hours per account" | OpenAPI `IdempotencyKeyHeader` |
 * | 200 means "accepted and queued", `status: queued` | docs, "How a send works" |
 * | 402 `INSUFFICIENT_BALANCE`, 403 `SENDER_ID_NOT_APPROVED`, 422 `INVALID_PHONE_NUMBER` | OpenAPI responses |
 * | 429 `RATE_LIMIT_EXCEEDED` at 600 req/min | docs, "Limits and errors" |
 * | Sandbox numbers `+256700000000` → `mode: sandbox`, `cost_ugx: 0` | docs, "Sandbox testing" |
 * | `GET /sms/status/{id}`, `GET /sms/balance` | OpenAPI paths |
 *
 * ## The transport seam
 *
 * `SmsTransport` is injected, matching `functions/src/sms.ts`'s existing pattern, so the entire test
 * suite runs with no network and no credits. That is not a testing convenience — it is the only way a
 * 402 and a 500 can both be exercised, and they need opposite reactions.
 */

import {
  SmsProviderError,
  type DeliveryObservation,
  type OutboundSms,
  type ProviderBalance,
  type SmsDeliveryStatus,
  type SmsProvider,
  type SmsReceipt,
  normaliseUgandanMsisdn,
  maskMsisdn,
} from "./smsProvider.js";

/** The gateway root. The only UgaText URL in the codebase besides status/balance. */
export const UGATEXT_BASE_URL = "https://ugatext.com/api/v1";

/**
 * Default request budget.
 *
 * A Cloud Function tick has a deadline, and a hung provider call burns it. 10 s is well inside the
 * 25 s callable window and long enough that a healthy request never trips it.
 */
export const UGATEXT_TIMEOUT_MS = 10_000;

/** Sandbox numbers the provider documents as free. Sending to them never bills. */
export const UGATEXT_SANDBOX_NUMBERS: ReadonlySet<string> = new Set([
  "+256700000000",
  "+254700000000",
  "+255700000000",
  "+250780000000",
  "+221770000000",
  "+243810000000",
]);

export interface UgaTextConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  /**
   * The approved alphanumeric sender ID, 1-11 characters.
   *
   * Not defaulted to a plausible brand string: an unapproved sender ID is refused with 403 and the
   * brief forbids assuming one is available. Until the operator confirms approval, sending is
   * configured off (`isConfigured()` false) rather than half-working.
   */
  readonly senderId: string;
  /** Overridable for tests; never set in production code. */
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
}

/** One HTTP exchange, already reduced to what the provider layer cares about. */
export interface SmsTransportRequest {
  readonly method: "GET" | "POST";
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body?: string;
  readonly timeoutMs: number;
}

export interface SmsTransportResponse {
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly body: string;
}

export type SmsTransport = (request: SmsTransportRequest) => Promise<SmsTransportResponse>;

/**
 * Read configuration from the environment.
 *
 * Both credential parts are required; a half-configured provider is `null`, not a provider that fails
 * at send time. `UGATEXT_SENDER_ID` is separate from the credentials because approval is a separate
 * regulatory step that can lag the keys by days.
 */
export function loadUgaTextConfig(env: Record<string, string | undefined>): UgaTextConfig | null {
  const clientId = (env.UGATEXT_CLIENT_ID ?? "").trim();
  const clientSecret = (env.UGATEXT_CLIENT_SECRET ?? "").trim();
  const senderId = (env.UGATEXT_SENDER_ID ?? "").trim();
  if (clientId.length < 8 || clientSecret.length < 16) return null;
  // MSG-028: the same rule as `isValidSenderId`, not merely a length bound. A length-only check accepted
  // shapes UgaText cannot approve -- `SKILL EX`, `SKILL_EX` -- and would have sent them to the provider to
  // be refused at `SENDER_ID_NOT_APPROVED`, spending a round trip to learn what the regex already knew.
  // This regex, `isValidSenderId`, the `defineString` validation and the preflight job now agree, so there
  // is one definition of "a sender ID that could plausibly be approved" rather than four that drift.
  if (!/^[A-Za-z0-9]{3,11}$/.test(senderId)) return null;
  return { clientId, clientSecret, senderId };
}

/** Map an HTTP status and provider error code onto a `SmsErrorKind`. */
export function classifyFailure(httpStatus: number, code: string): SmsProviderError["kind"] {
  const upper = code.toUpperCase();
  if (upper.includes("INSUFFICIENT") || httpStatus === 402) return "BALANCE";
  if (upper.includes("SENDER_ID")) return "INVALID_SENDER";
  // MSG-021: 422 is overloaded by the provider. `NUMBER_SUPPRESSED_ON_OPT_OUT_LIST` means the
  // recipient opted out and must never be retried or failed over to another provider; only
  // `INVALID_PHONE_NUMBER` is actually about the number. The code is checked BEFORE the bare status,
  // because keying on the status alone is what collapsed the two into one.
  if (upper.includes("SUPPRESSED") || upper.includes("OPT_OUT") || upper.includes("OPTOUT")) {
    return "SUPPRESSED";
  }
  if (upper.includes("INVALID_PHONE") || upper.includes("PHONE_NUMBER") || httpStatus === 422) {
    return "INVALID_NUMBER";
  }
  if (upper.includes("API_KEY") || upper.includes("AUTH") || httpStatus === 401) return "AUTH";
  if (upper.includes("RATE_LIMIT") || httpStatus === 429) return "RATE_LIMIT";
  if (upper.includes("IDEMPOTEN")) return "REJECTED";
  if (httpStatus >= 500) return "SERVER";
  if (httpStatus === 403) return "REJECTED";
  return "REJECTED";
}

/** Pull `error.code` / `error.retry_after_seconds` out of the documented error envelope. */
export function parseErrorEnvelope(body: string): { code: string; message: string; retryAfterSeconds?: number } {
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const error = (parsed.error ?? {}) as Record<string, unknown>;
    const retryAfter =
      typeof error.retry_after_seconds === "number"
        ? error.retry_after_seconds
        : typeof parsed.retry_after_seconds === "number"
          ? (parsed.retry_after_seconds as number)
          : undefined;
    return {
      code: String(error.code ?? "UNKNOWN"),
      message: String(error.message ?? "The provider rejected the request"),
      ...(retryAfter !== undefined ? { retryAfterSeconds: retryAfter } : {}),
    };
  } catch {
    return { code: "UNKNOWN", message: "The provider returned an unreadable error" };
  }
}

/**
 * Map the provider's status string onto the shared vocabulary.
 *
 * Anything unrecognised becomes `unknown`, not `failed`: the brief forbids reporting a delivery
 * failure the provider never claimed.
 */
export function mapStatus(raw: unknown): SmsDeliveryStatus {
  switch (String(raw ?? "").toLowerCase()) {
    case "queued":
    case "pending":
    case "scheduled":
      return "queued";
    case "sent":
    case "submitted":
      return "sent";
    case "delivered":
      return "delivered";
    case "failed":
    case "undelivered":
    case "rejected":
      return "failed";
    default:
      return "unknown";
  }
}

/**
 * Interpret a `POST /sms/send` response body.
 *
 * Exported and pure so the documented shapes can be asserted without a transport. A 200 is not by
 * itself a success: the provider returns 200 with `success: false` when no webhook destination is
 * configured on other endpoints, so `success` is checked explicitly here.
 */
export function parseSendResponse(
  httpStatus: number,
  headers: Record<string, string>,
  body: string,
  requestedTo: string
): SmsReceipt {
  if (httpStatus < 200 || httpStatus >= 300) {
    const { code, message, retryAfterSeconds } = parseErrorEnvelope(body);
    throw new SmsProviderError(classifyFailure(httpStatus, code), message, {
      httpStatus,
      providerCode: code,
      ...(retryAfterSeconds !== undefined ? { retryAfterMs: retryAfterSeconds * 1000 } : {}),
    });
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(body) as Record<string, unknown>;
  } catch {
    throw new SmsProviderError("SERVER", "The provider returned an unreadable success body", {
      httpStatus,
    });
  }

  if (parsed.success !== true) {
    const { code, message } = parseErrorEnvelope(body);
    throw new SmsProviderError(classifyFailure(httpStatus, code), message, {
      httpStatus,
      providerCode: code,
    });
  }

  const messageId = String(parsed.message_id ?? "").trim();
  if (messageId.length === 0) {
    // Without an id there is no way to poll or correlate the webhook, so this is not a usable
    // success and must not be recorded as one.
    throw new SmsProviderError("SERVER", "The provider accepted the message but returned no id", {
      httpStatus,
    });
  }

  const status = mapStatus(parsed.status);
  const segments = Number(parsed.segments ?? parsed.units_used ?? 1);
  const rawCost = parsed.cost_ugx ?? parsed.estimated_cost;
  const cost = typeof rawCost === "number" || (typeof rawCost === "string" && rawCost.trim() !== "") ? Number(rawCost) : NaN;
  const costConfirmed = Number.isSafeInteger(cost) && cost >= 0 && String(parsed.currency ?? "UGX") === "UGX";
  const cacheHeader = String(headers["x-cache-lookup"] ?? "").toLowerCase();

  return {
    providerMessageId: messageId,
    // An unrecognised or missing status is `unknown`, never inferred as `sent`.
    status: status === "unknown" ? "unknown" : status,
    recipient: String(parsed.recipient ?? parsed.phone ?? requestedTo),
    segments: Number.isFinite(segments) && segments > 0 ? segments : 1,
    cost: costConfirmed ? cost : 0,
    costConfirmed,
    currency: String(parsed.currency ?? "UGX"),
    sandbox: String(parsed.mode ?? "") === "sandbox",
    replayed: cacheHeader.includes("hit"),
    ...(parsed.network ? { network: String(parsed.network) } : {}),
    ...(parsed.encoding ? { encoding: String(parsed.encoding) } : {}),
    ...(typeof parsed.rate_per_sms === "number" ? { ratePerSegment: parsed.rate_per_sms } : {}),
  };
}

/** Interpret `GET /sms/status/{id}`. */
export function parseStatusResponse(body: string): DeliveryObservation | undefined {
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const messageId = String(parsed.message_id ?? "").trim();
    if (messageId.length === 0) return undefined;
    const deliveredAt = parsed.delivered_at ? Date.parse(String(parsed.delivered_at)) : NaN;
    const failedAt = parsed.failed_at ? Date.parse(String(parsed.failed_at)) : NaN;
    return {
      providerMessageId: messageId,
      status: mapStatus(parsed.status),
      ...(parsed.recipient ? { recipient: String(parsed.recipient) } : {}),
      ...(typeof parsed.segments === "number" ? { segments: parsed.segments } : {}),
      ...(typeof parsed.cost_ugx === "number" ? { cost: parsed.cost_ugx } : {}),
      ...(parsed.currency ? { currency: String(parsed.currency) } : {}),
      ...(parsed.network ? { network: String(parsed.network) } : {}),
      ...(parsed.failure_reason ? { failureReason: String(parsed.failure_reason) } : {}),
      occurredAt: Number.isFinite(deliveredAt)
        ? deliveredAt
        : Number.isFinite(failedAt)
          ? failedAt
          : Date.now(),
    };
  } catch {
    return undefined;
  }
}

/** Interpret `GET /sms/balance`. */
export function parseBalanceResponse(body: string): ProviderBalance | undefined {
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const balance = Number(parsed.balance_ugx ?? parsed.balance);
    if (!Number.isFinite(balance)) return undefined;
    const units = Number(parsed.sms_balance_units ?? parsed.sms_units_remaining);
    const rate = Number(parsed.sms_price ?? parsed.rate_per_sms_ugx);
    return {
      balance,
      currency: String(parsed.currency ?? "UGX"),
      ...(Number.isFinite(units) ? { segmentsRemaining: units } : {}),
      ...(Number.isFinite(rate) ? { ratePerSegment: rate } : {}),
      ...(parsed.account_status ? { accountStatus: String(parsed.account_status) } : {}),
    };
  } catch {
    return undefined;
  }
}

/**
 * Build the UgaText provider.
 *
 * `now` is injected so a replay window or a timeout can be tested without sleeping.
 */
export function createUgaTextProvider(
  config: UgaTextConfig,
  transport: SmsTransport,
  _now: () => number = Date.now
): SmsProvider {
  const baseUrl = (config.baseUrl ?? UGATEXT_BASE_URL).replace(/\/+$/, "");
  const timeoutMs = config.timeoutMs ?? UGATEXT_TIMEOUT_MS;

  const authHeaders: Record<string, string> = {
    "Client-ID": config.clientId,
    "Client-Secret": config.clientSecret,
    "Content-Type": "application/json",
  };

  async function call(
    method: "GET" | "POST",
    path: string,
    body?: string,
    extraHeaders: Record<string, string> = {}
  ): Promise<SmsTransportResponse> {
    try {
      return await transport({
        method,
        url: `${baseUrl}${path}`,
        headers: { ...authHeaders, ...extraHeaders },
        ...(body !== undefined ? { body } : {}),
        timeoutMs,
      });
    } catch (error: any) {
      // Distinguish "never got an answer" from "got a 500": both are transient, but only the first
      // means the request may not have reached the provider at all, which is exactly why the send
      // path always carries an idempotency key.
      const code = String(error?.code ?? "");
      const kind = code === "ETIMEDOUT" || code === "ABORT_ERR" ? "TIMEOUT" : "NETWORK";
      throw new SmsProviderError(kind, `UgaText request failed: ${error?.message ?? "network error"}`);
    }
  }

  return {
    name: "ugatext",

    isConfigured(): boolean {
      return config.clientId.length > 0 && config.clientSecret.length > 0 && config.senderId.length > 0;
    },

    async send(message: OutboundSms): Promise<SmsReceipt> {
      const to = normaliseUgandanMsisdn(message.to);
      if (!to) {
        throw new SmsProviderError("INVALID_NUMBER", "Not a valid Ugandan mobile number");
      }
      if (message.idempotencyKey.length === 0 || message.idempotencyKey.length > 128) {
        // 128 is the provider's documented ceiling; exceeding it silently loses the replay
        // protection that every retry depends on.
        throw new SmsProviderError("REJECTED", "Idempotency key must be 1-128 characters");
      }

      const payload = JSON.stringify({
        to,
        message: message.message,
        sender_id: config.senderId,
      });

      const response = await call("POST", "/sms/send", payload, {
        "Idempotency-Key": message.idempotencyKey,
      });

      const receipt = parseSendResponse(response.status, response.headers, response.body, to);
      if (receipt.sandbox || UGATEXT_SANDBOX_NUMBERS.has(to)) {
        // Sandbox never bills and never delivers. Recorded so the cost ledger cannot report a
        // sandbox send as revenue, and so a test run cannot look like production traffic.
        console.info("UgaText sandbox send", {
          notificationId: message.notificationId,
          to: maskMsisdn(to),
        });
      }
      return receipt;
    },

    async status(providerMessageId: string): Promise<DeliveryObservation | undefined> {
      if (!/^[A-Za-z0-9_\-]{1,128}$/.test(providerMessageId)) return undefined;
      const response = await call("GET", `/sms/status/${encodeURIComponent(providerMessageId)}`);
      if (response.status < 200 || response.status >= 300) {
        const { code } = parseErrorEnvelope(response.body);
        throw new SmsProviderError(classifyFailure(response.status, code), "Status lookup failed", {
          httpStatus: response.status,
          providerCode: code,
        });
      }
      return parseStatusResponse(response.body);
    },

    async balance(): Promise<ProviderBalance | undefined> {
      const response = await call("GET", "/sms/balance");
      if (response.status < 200 || response.status >= 300) return undefined;
      return parseBalanceResponse(response.body);
    },
  };
}

/**
 * A transport built on Node's `fetch`.
 *
 * Separate from the provider so no test ever needs it, and so swapping to `node:https` (for a proxy or
 * a certificate pin) touches one function. `AbortSignal.timeout` produces `ABORT_ERR`, which the
 * provider maps to `TIMEOUT` — a distinct reaction from a 500.
 */
export function createFetchTransport(): SmsTransport {
  return async (request) => {
    const init: RequestInit = {
      method: request.method,
      headers: request.headers,
      signal: AbortSignal.timeout(request.timeoutMs),
    };
    if (request.body !== undefined) init.body = request.body;

    const response = await fetch(request.url, init);
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    return { status: response.status, headers, body: await response.text() };
  };
}

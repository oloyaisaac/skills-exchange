/**
 * UgaText webhook signature verification.
 *
 * The contract is the provider's, taken verbatim from `https://docs.ugatext.com/sms/webhooks`
 * on 2026-11-24:
 *
 *   `X-UgaText-Signature: t=1760425200,v1=5d41402abc4b2a76...`
 *
 *   "Join the timestamp, a literal period, and the raw, unparsed request body:
 *        <timestamp>.<raw_json_body>
 *    Compute an HMAC SHA-256 of that string with your signing secret (whsec_...), encoded as
 *    lowercase hex."
 *   "Use the raw request body. Parsing and re-serializing the JSON changes the bytes and breaks
 *    verification."
 *   "To prevent replay attacks, also reject requests where t is more than 5 minutes (300 seconds) old."
 *
 * ## Why the raw body matters more than it looks
 *
 * Every Express handler in this codebase that already parses JSON has destroyed the bytes. A verifier
 * fed `JSON.stringify(req.body)` will pass in a unit test and fail in production for a subset of
 * payloads — any message containing a character JSON re-escapes differently, any numeric formatting
 * difference, any key order change. That is why the caller must hand this function the raw text and
 * why the Firebase handler is registered with a raw body parser rather than the default one.
 *
 * ## What is deliberately strict
 *
 *   - A missing or malformed header is a rejection, never a pass-through. A "skip verification when
 *     no secret is configured" branch is how a webhook becomes an unauthenticated write endpoint.
 *   - The comparison is constant-time. A byte-by-byte `===` on a hex digest leaks the prefix length
 *     through timing, which is enough to forge a signature byte at a time.
 *   - The timestamp is checked *after* the signature, so an attacker cannot use the clock check as an
 *     oracle to learn whether their signature was right.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

/** The provider's own replay window, in seconds. */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

export const SIGNATURE_HEADER = "x-ugatext-signature";
export const EVENT_HEADER = "x-ugatext-event";
export const DELIVERY_HEADER = "x-ugatext-delivery-id";
export const TIMESTAMP_HEADER = "x-ugatext-timestamp";

export type VerifyFailure =
  | "missing_signature"
  | "malformed_signature"
  | "missing_secret"
  | "invalid_signature"
  | "timestamp_too_old"
  | "timestamp_in_future";

export type VerifyResult =
  | { readonly ok: true; readonly timestamp: number }
  | { readonly ok: false; readonly reason: VerifyFailure };

/**
 * Parse `t=<unix>,v1=<hex>`.
 *
 * Tolerates additional `v2=` style members for forward compatibility — the provider documents `v1`
 * only, but a future rotation that adds a scheme must not make this reject every genuine delivery.
 */
export function parseSignatureHeader(
  header: string | undefined
): { timestamp: number; signature: string } | null {
  if (typeof header !== "string" || header.trim().length === 0) return null;

  let timestamp: number | undefined;
  let signature: string | undefined;

  for (const part of header.split(",")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === "t") {
      const parsed = Number(value);
      if (Number.isFinite(parsed) && parsed > 0) timestamp = parsed;
    } else if (key === "v1" && value.length > 0) {
      signature = value;
    }
  }

  if (timestamp === undefined || signature === undefined) return null;
  if (!/^[0-9a-fA-F]+$/.test(signature)) return null;
  return { timestamp, signature: signature.toLowerCase() };
}

/** `HMAC-SHA256(secret, "<t>.<rawBody>")` as lowercase hex. */
export function computeSignature(secret: string, timestamp: number, rawBody: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest("hex");
}

/** Constant-time hex comparison that tolerates a length mismatch without throwing. */
function secureEquals(expected: string, received: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received, "utf8");
  if (a.length !== b.length) {
    // Still do a comparison so the timing does not depend on the length mismatch alone.
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

/**
 * Verify one webhook request.
 *
 * `nowSeconds` is injected so the replay window is testable without waiting five minutes.
 */
export function verifyWebhook(
  input: {
    readonly signatureHeader: string | undefined;
    readonly rawBody: string;
    readonly secret: string | undefined;
    readonly nowSeconds: number;
    readonly toleranceSeconds?: number;
  }
): VerifyResult {
  const tolerance = input.toleranceSeconds ?? WEBHOOK_TOLERANCE_SECONDS;

  if (!input.secret || input.secret.length === 0) {
    // Fails closed. An unconfigured secret must not mean "trust everything".
    return { ok: false, reason: "missing_secret" };
  }

  const parsed = parseSignatureHeader(input.signatureHeader);
  if (!parsed) {
    return {
      ok: false,
      reason: input.signatureHeader === undefined ? "missing_signature" : "malformed_signature",
    };
  }

  const expected = computeSignature(input.secret, parsed.timestamp, input.rawBody);
  if (!secureEquals(expected, parsed.signature)) {
    return { ok: false, reason: "invalid_signature" };
  }

  const age = input.nowSeconds - parsed.timestamp;
  if (age > tolerance) return { ok: false, reason: "timestamp_too_old" };
  // A generous allowance for clock skew, but not unlimited: a timestamp far in the future would
  // otherwise stay "fresh" for as long as the attacker likes.
  if (age < -tolerance) return { ok: false, reason: "timestamp_in_future" };

  return { ok: true, timestamp: parsed.timestamp };
}

/**
 * A small bounded replay cache.
 *
 * The timestamp window already limits replay to five minutes, but within that window a captured
 * request is replayable without limit. Recording accepted `X-UgaText-Delivery-ID` values closes the
 * gap. Bounded on purpose: an unbounded set keyed by attacker-influenced values is a memory leak.
 */
export class ReplayCache {
  private readonly seen = new Map<string, number>();

  constructor(
    private readonly capacity = 2_000,
    private readonly ttlMs = WEBHOOK_TOLERANCE_SECONDS * 1000 * 2
  ) {}

  /** Returns true when this id is new (and records it), false when it is a replay. */
  accept(id: string, now: number): boolean {
    this.prune(now);
    if (this.seen.has(id)) return false;
    this.seen.set(id, now);
    if (this.seen.size > this.capacity) {
      // Map preserves insertion order, so the first key is the oldest.
      const oldest = this.seen.keys().next();
      if (!oldest.done) this.seen.delete(oldest.value);
    }
    return true;
  }

  prune(now: number): void {
    for (const [key, at] of this.seen) {
      if (now - at <= this.ttlMs) break;
      this.seen.delete(key);
    }
  }

  get size(): number {
    return this.seen.size;
  }
}

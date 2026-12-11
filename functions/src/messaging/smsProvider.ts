/**
 * The provider-independent SMS seam.
 *
 * Everything above this file — job alerts, OTP, delivery tracking, cost accounting — talks to
 * `SmsProvider` and never to a vendor URL. That is the whole point of the migration: Africa's Talking
 * and UgaText disagree about authentication, request shape, status vocabulary and error codes, and
 * those differences must stop exactly here.
 *
 * ## Why an interface and not a wrapper function
 *
 * The brief warns against over-engineering "if a messaging service already exists". What exists is
 * `functions/src/sms.ts`, and it is already shaped like this: `createSmsSender(config, transport, now)`
 * with an injectable transport so tests make no network call. That pattern is kept. What is missing is
 * a *second* implementation and a *shared vocabulary*, because a caller currently cannot tell
 * "not enough credit" from "wrong number" — `parseSmsResponse` collapses both into `ok: false`.
 *
 * So this file adds vocabulary, not architecture:
 *
 *   1. `SmsErrorKind` — a closed set of failure kinds with different *reactions*. The distinction that
 *      pays for itself is transient vs. permanent: retrying an invalid number burns credit and delays
 *      the job alert 30 seconds for nothing, while NOT retrying a timeout loses a message that would
 *      have delivered.
 *   2. `SmsReceipt` — what the provider actually promised. `status: "queued"` is deliberately not
 *      success-by-another-name; see `isDelivered`.
 *   3. `E164_UG` normalisation, shared by every caller, so `+2567…` is the only shape that reaches a
 *      provider.
 *
 * ## The one rule that matters most
 *
 * **Acceptance is not delivery.** UgaText returns 200 with `status: "queued"`. Africa's Talking
 * returned `Success`. Both mean "we have it", neither means the handset showed it. `isDelivered`
 * exists so no caller can accidentally equate the two, and the delivery state machine in
 * `deliveryTracking.ts` is the only thing allowed to advance a message to `delivered`.
 */

/** The failure kinds a provider can report, each with a different reaction. */
export type SmsErrorKind =
  /** Credentials missing, wrong, or revoked. Never retry; this is an operator problem. */
  | "AUTH"
  /** Wallet cannot cover the send. Never retry; alert and stop the campaign. */
  | "BALANCE"
  /** The recipient is not a reachable mobile number. Never retry this recipient. */
  | "INVALID_NUMBER"
  /** Sender ID is not approved for this account. Never retry; config problem. */
  | "INVALID_SENDER"
  /** The provider's own throttle. Retry after the advertised delay. */
  | "RATE_LIMIT"
  /** No response inside the request budget. Retry with the same idempotency key. */
  | "TIMEOUT"
  /** Connection refused / DNS / TLS. Retry with the same idempotency key. */
  | "NETWORK"
  /** Provider 5xx. Retry with the same idempotency key. */
  | "SERVER"
  /** Provider refused on policy grounds (DND, blocked content, opt-out). Never retry. */
  | "REJECTED"
  /**
   * Our own wording guard refused to send this at all (MSG-013): the body promised a job, carried a
   * phone number, a street address, a National ID, or spilled into a second segment. Never retry and
   * never fail over -- the same text is unsafe on every provider.
   */
  | "UNSAFE_CONTENT"
  /** The provider is not configured. Never retry; this is a deployment problem. */
  | "NOT_CONFIGURED"
  /**
   * The recipient is on the provider's suppression list.
   *
   * MSG-021: UgaText returns **HTTP 422** for this (`NUMBER_SUPPRESSED_ON_OPT_OUT_LIST`) and also for
   * a genuine bad number (`INVALID_PHONE_NUMBER`), so a classifier keyed on the status code alone
   * called every opt-out an `INVALID_NUMBER`. The two need different reactions: a bad number means
   * the contact data is wrong, while a suppression means the person asked us to stop and the send
   * must not be retried or failed over. Kept distinct so an operator reading the funnel can tell
   * "we cannot reach this person" from "this person said no".
   */
  | "SUPPRESSED";

/**
 * Kinds worth another attempt.
 *
 * Every member is safe to retry *only* because the send carries an `Idempotency-Key`: the brief's
 * "retry only transient failures" is necessary but not sufficient, since a timeout on a send that
 * actually succeeded would otherwise duplicate the message and bill it twice.
 */
export const TRANSIENT_ERRORS: ReadonlySet<SmsErrorKind> = new Set<SmsErrorKind>([
  "RATE_LIMIT",
  "TIMEOUT",
  "NETWORK",
  "SERVER",
]);

/** Kinds that mean "stop the whole batch", not "skip this recipient". */
export const BATCH_FATAL_ERRORS: ReadonlySet<SmsErrorKind> = new Set<SmsErrorKind>([
  "AUTH",
  "BALANCE",
  "INVALID_SENDER",
  "NOT_CONFIGURED",
]);

export function isTransient(kind: SmsErrorKind): boolean {
  return TRANSIENT_ERRORS.has(kind);
}

export function isBatchFatal(kind: SmsErrorKind): boolean {
  return BATCH_FATAL_ERRORS.has(kind);
}

/**
 * A provider failure with a kind, so the caller can branch without parsing strings.
 *
 * `retryAfterMs` is set only when the provider actually told us (UgaText sends
 * `error.retry_after_seconds` and a `Retry-After` header on 429). Inventing a backoff when the
 * provider was explicit is how a client gets throttled harder.
 */
export class SmsProviderError extends Error {
  readonly kind: SmsErrorKind;
  readonly retryAfterMs?: number;
  readonly httpStatus?: number;
  /** The provider's own error code, kept verbatim for logs. Never shown to a user. */
  readonly providerCode?: string;

  constructor(
    kind: SmsErrorKind,
    message: string,
    options: { retryAfterMs?: number; httpStatus?: number; providerCode?: string } = {}
  ) {
    super(message);
    this.name = "SmsProviderError";
    this.kind = kind;
    this.retryAfterMs = options.retryAfterMs;
    this.httpStatus = options.httpStatus;
    this.providerCode = options.providerCode;
  }
}

/**
 * The delivery vocabulary shared by every provider.
 *
 * `unknown` is a first-class member and not an error case. The brief requires an honest model: a
 * message whose fate we cannot establish must not be reported as either delivered or failed, because
 * the first overstates reach and the second invites a duplicate re-send.
 */
export type SmsDeliveryStatus = "queued" | "sent" | "delivered" | "failed" | "unknown";

const DELIVERY_RANK: Record<SmsDeliveryStatus, number> = {
  unknown: 0,
  queued: 1,
  sent: 2,
  delivered: 3,
  failed: 3,
};

/**
 * Advance a status monototonically.
 *
 * Webhooks and status polling both write to the same message, and they arrive out of order — a
 * `delivered` webhook routinely lands before the `sent` poll returns. Taking the later-arriving value
 * would walk a delivered message backwards and, worse, a stale `queued` could overwrite `failed`,
 * erasing the failure reason. Terminal states are terminal.
 */
export function advanceStatus(
  current: SmsDeliveryStatus,
  incoming: SmsDeliveryStatus
): SmsDeliveryStatus {
  if (current === "delivered" || current === "failed") return current;
  if (incoming === "unknown") return current;
  return DELIVERY_RANK[incoming] >= DELIVERY_RANK[current] ? incoming : current;
}

/** Delivery is the only state that proves the worker's handset received anything. */
export function isDelivered(status: SmsDeliveryStatus): boolean {
  return status === "delivered";
}

/** A message the provider accepted and has not yet resolved either way. */
export function isPending(status: SmsDeliveryStatus): boolean {
  return status === "queued" || status === "sent";
}

/** One outbound message, already normalised. */
export interface OutboundSms {
  /** `+2567XXXXXXXX`. Constructed only by `normaliseUgandanMsisdn`. */
  readonly to: string;
  readonly message: string;
  /**
   * Stable per *logical* send, e.g. `jobalert_{jobId}_{workerUid}_{attempt}`.
   *
   * The provider deduplicates on this for 24 hours, which is what makes a transient retry safe.
   * It is also stored on the message document, so two workers never collide and one worker retried
   * five times still produces one SMS.
   */
  readonly idempotencyKey: string;
  /** Internal notification id, carried through to the audit trail and the cost ledger. */
  readonly notificationId: string;
}

/** What the provider promised. Not a claim about the handset. */
export interface SmsReceipt {
  /** Provider message id, needed for status polling and webhook correlation. */
  readonly providerMessageId: string;
  readonly status: SmsDeliveryStatus;
  readonly recipient: string;
  readonly segments: number;
  /** Provider-reported cost, in minor units of `currency`. */
  readonly cost: number;
  readonly currency: string;
  /** True when the provider handled this in sandbox mode and nothing was really sent. */
  readonly sandbox: boolean;
  /** True when the provider served this from its idempotency cache rather than re-sending. */
  readonly replayed: boolean;
  readonly network?: string;
  readonly encoding?: string;
  readonly ratePerSegment?: number;
}

export interface ProviderBalance {
  readonly balance: number;
  readonly currency: string;
  readonly segmentsRemaining?: number;
  readonly ratePerSegment?: number;
  readonly accountStatus?: string;
}

/** One delivery observation: a webhook event or a status poll, normalised. */
export interface DeliveryObservation {
  readonly providerMessageId: string;
  readonly status: SmsDeliveryStatus;
  readonly recipient?: string;
  readonly segments?: number;
  readonly cost?: number;
  readonly currency?: string;
  readonly network?: string;
  readonly failureReason?: string;
  readonly occurredAt: number;
  /** Provider event id, used for webhook de-duplication. */
  readonly eventId?: string;
}

/**
 * What every caller sees.
 *
 * Deliberately small. A provider that cannot do something (Africa's Talking had no balance endpoint
 * that this codebase used) returns `undefined` from the optional members rather than throwing, so the
 * absence of a capability never fails a send.
 */
export interface SmsProvider {
  /** Stable provider name for logs and the audit trail: `"ugatext"`, `"africastalking"`. */
  readonly name: string;

  /** Send one message. Throws `SmsProviderError` on failure. */
  send(message: OutboundSms): Promise<SmsReceipt>;

  /** Current delivery state. `undefined` when the provider cannot answer. */
  status(providerMessageId: string): Promise<DeliveryObservation | undefined>;

  /** Wallet state, for the low-balance monitor. `undefined` when unsupported. */
  balance(): Promise<ProviderBalance | undefined>;

  /** True when the provider is configured well enough to attempt a send. */
  isConfigured(): boolean;
}

// ---------------------------------------------------------------------------------------------
// Phone normalisation
// ---------------------------------------------------------------------------------------------

/**
 * Normalise a Ugandan mobile number to `+2567XXXXXXXX`.
 *
 * Uganda is the only market this platform serves, so a number that does not normalise here cannot be
 * contacted and must fail at the boundary rather than at the provider — `INVALID_NUMBER` from a
 * provider costs a round trip and, on some carriers, a billing event.
 *
 * The accepted inputs are the ones that actually arrive: `0772123456` from a Ugandan keyboard,
 * `+256772123456` from a contact card, `256772123456` from a spreadsheet, and the spaced/hyphenated
 * forms people paste. Deliberately *not* accepted: letters, extensions, short codes. Uganda mobile
 * numbers are exactly nine digits after the country code and start with 7.
 */
export function normaliseUgandanMsisdn(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const compact = raw.trim().replace(/[\s()\-.]/g, "");
  if (compact.length === 0) return null;

  let subscriber: string;
  if (compact.startsWith("+256")) subscriber = compact.slice(4);
  else if (compact.startsWith("256")) subscriber = compact.slice(3);
  else if (compact.startsWith("0")) subscriber = compact.slice(1);
  else return null;

  if (!/^7\d{8}$/.test(subscriber)) return null;
  return `+256${subscriber}`;
}

/** As `normaliseUgandanMsisdn`, but throwing — for callers where a bad number is a bug. */
export function requireUgandanMsisdn(raw: unknown): string {
  const normalised = normaliseUgandanMsisdn(raw);
  if (!normalised) {
    throw new SmsProviderError("INVALID_NUMBER", "Not a valid Ugandan mobile number");
  }
  return normalised;
}

/**
 * Mask a number for logs: `+2567•••3456`.
 *
 * The brief forbids worker phone numbers in logs, and a log line is the easiest place to leak one
 * without noticing. Kept identical in spirit to `otp.ts:maskPhone` so operators grep one pattern.
 */
export function maskMsisdn(phone: string): string {
  if (phone.length < 8) return "***";
  return `${phone.slice(0, 5)}•••${phone.slice(-4)}`;
}

// Requirement 42: a durable queue for backend events that must not be lost.
//
// THE FAILURE THIS EXISTS FOR.
//
// A payment provider posts a valid webhook at the moment Skills Exchange is having a bad minute -- a cold
// start timeout, a Firestore contention spike, a transient 503 from something upstream. The handler throws.
// The provider sees a 500 and (if it retries at all) retries on ITS schedule with ITS policy, and if it does
// not retry, the event is simply gone: the customer paid, the platform does not know, and the only trace is
// a support message days later.
//
// What was missing was not authentication (`webhookAuth.ts`) or backoff arithmetic (`providerRetry.ts`) or
// reconciliation (`reconciliation.ts`) -- all three exist and are tested. What was missing was someplace to
// PUT an event that cannot be processed right now, which preserves it, retries it on a schedule the platform
// controls, and eventually gives up into a queue a human is told to look at.
//
// THE THREE RULES THAT MAKE IT SAFE.
//
//   1. **Idempotency is the caller's, enforced here by key.** `enqueue` is a `create()` on a deterministic
//      document id derived from the event's own identity (provider + transaction reference + event type).
//      A duplicate post is ALREADY_EXISTS, not a second job. This is what stops the retry loop from paying
//      twice -- the queue is allowed to deliver the same event twice and the HANDLER must tolerate it, but
//      the queue itself never creates two records for one event.
//
//   2. **Backoff is bounded and jittered.** Exponential with a cap, and a jittered component because
//      twenty instances failing at once and retrying in lockstep is how a recovering system falls over a
//      second time.
//
//   3. **Giving up is an outcome, not a failure.** After `maxAttempts` an event moves to DEAD_LETTER with
//      its last error preserved. A dead-letter event is visible, countable and alertable; a lost event is
//      none of those. Never silently drop.
//
// This module is PURE. The Firestore writes happen in the callable/trigger that uses it, so every rule here
// is testable without an emulator.

/** The lifecycle of one queued event. */
export const EVENT_STATUSES = ["PENDING", "PROCESSING", "DONE", "DEAD_LETTER"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

/**
 * Which queue an event belongs to.
 *
 * Kept as a closed set so the dead-letter queue can be counted per source: "nine payment events are stuck"
 * and "nine notification events are stuck" are different incidents with different urgency, and a single
 * undifferentiated pile makes an operator triage from scratch every time.
 */
export const EVENT_SOURCES = [
  "PAYMENT_WEBHOOK",
  "SMS_DELIVERY",
  "NOTIFICATION",
  "PAYOUT_SETTLEMENT",
] as const;
export type EventSource = (typeof EVENT_SOURCES)[number];

export interface QueuedEvent {
  /** Deterministic from the event's own identity, so a duplicate post cannot create a second record. */
  eventId: string;
  source: EventSource;
  status: EventStatus;
  attempts: number;
  maxAttempts: number;
  /** When the next attempt is due. 0 when no retry is scheduled (DONE or DEAD_LETTER). */
  nextAttemptAt: number;
  firstSeenAt: number;
  lastAttemptAt: number;
  /** The last error, verbatim and length-capped, so the dead-letter queue is diagnosable. */
  lastError: string;
  /** The provider's reference, kept for reconciliation. Never a secret. */
  providerRef: string;
}

/**
 * A deterministic id for a provider event.
 *
 * The whole idempotency guarantee rests on this being a FUNCTION of the event rather than a random id: two
 * receipts of the same webhook must produce the same id, or "have I seen this?" has no answer.
 *
 * `eventType` is included because a legitimate provider can send several different events about one
 * transaction (authorised, then settled, then reversed) at the same reference, and collapsing them would
 * lose a real state change.
 */
export function eventIdFor(source: EventSource, providerRef: string, eventType: string): string {
  const raw = `${source}|${providerRef}|${eventType}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Unsigned so the id is stable across platforms; the hex form is readable enough to paste in a ticket.
  return `evt_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

/** Default policy. `maxAttempts` is deliberately small: a payment event stuck for a week is a phone call. */
export interface QueuePolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export const DEFAULT_QUEUE_POLICY: QueuePolicy = {
  // 6 attempts at 2s/8s/32s/2m/8m/32m covers a deploy, a cold start and a short upstream outage. Longer
  // than that and the right answer is a human looking at reconciliation, not more waiting.
  maxAttempts: 6,
  baseDelayMs: 2_000,
  maxDelayMs: 30 * 60_000,
};

/**
 * Exponential backoff with a deterministic jitter.
 *
 * The jitter is derived from the event id rather than `Math.random()`, for a specific reason: a retry
 * schedule that cannot be reproduced makes a "why did this retry at 03:14" question unanswerable, and this
 * platform's whole audit posture is that an unexplained outcome is a defect. Deterministic jitter spreads
 * the thundering herd AND keeps the schedule reproducible from the record.
 */
export function backoffFor(
  attempt: number,
  eventId: string,
  policy: QueuePolicy = DEFAULT_QUEUE_POLICY
): number {
  const safeAttempt = Math.max(1, attempt);
  const exponential = policy.baseDelayMs * Math.pow(4, safeAttempt - 1);
  const capped = Math.min(exponential, policy.maxDelayMs);
  // ±20% spread, from the id so it is stable.
  let seed = 0;
  for (let i = 0; i < eventId.length; i += 1) seed = (seed * 31 + eventId.charCodeAt(i)) | 0;
  const fraction = (Math.abs(seed) % 41) / 100; // 0.00 .. 0.40
  const jitterFactor = 0.8 + fraction; // 0.80 .. 1.20
  return Math.min(Math.round(capped * jitterFactor), policy.maxDelayMs);
}

/** A new, unsent event. */
export function createQueuedEvent(input: {
  source: EventSource;
  providerRef: string;
  eventType: string;
  now: number;
  policy?: QueuePolicy;
}): QueuedEvent {
  const policy = input.policy ?? DEFAULT_QUEUE_POLICY;
  return {
    eventId: eventIdFor(input.source, input.providerRef, input.eventType),
    source: input.source,
    status: "PENDING",
    attempts: 0,
    maxAttempts: policy.maxAttempts,
    // First attempt is due immediately: the common case is that it works, and a queue that waits two
    // seconds before even trying adds latency to every successful payment for the sake of the rare one.
    nextAttemptAt: input.now,
    firstSeenAt: input.now,
    lastAttemptAt: 0,
    lastError: "",
    providerRef: input.providerRef,
  };
}

/** Whether a queued event is due to be attempted. */
export function isDue(event: QueuedEvent, now: number): boolean {
  if (event.status !== "PENDING") return false;
  return now >= event.nextAttemptAt;
}

/**
 * The result of one processing attempt.
 *
 * Returns a NEW event rather than mutating, so the transition is a value that can be asserted.
 */
export function afterAttempt(
  event: QueuedEvent,
  outcome: { ok: true } | { ok: false; error: string },
  now: number,
  policy: QueuePolicy = DEFAULT_QUEUE_POLICY
): QueuedEvent {
  if (outcome.ok) {
    return { ...event, status: "DONE", attempts: event.attempts + 1, lastAttemptAt: now, nextAttemptAt: 0 };
  }

  const attempts = event.attempts + 1;
  const exhausted = attempts >= event.maxAttempts;
  return {
    ...event,
    // Giving up is an OUTCOME with a name, not a silent drop. This is the difference between an incident
    // somebody can see and a payment that vanished.
    status: exhausted ? "DEAD_LETTER" : "PENDING",
    attempts,
    lastAttemptAt: now,
    nextAttemptAt: exhausted ? 0 : now + backoffFor(attempts, event.eventId, policy),
    // Capped: an upstream error can embed a request body, and a queue row is not a place for one.
    lastError: String(outcome.error ?? "").slice(0, 500),
  };
}

/** A queue's health, as an operator needs to see it rather than as a raw document count. */
export interface QueueHealth {
  source: EventSource;
  pending: number;
  deadLettered: number;
  /** Age of the OLDEST pending event in minutes. A count hides a stuck queue; an age does not. */
  oldestPendingMinutes: number;
}

export function summariseHealth(
  source: EventSource,
  events: readonly QueuedEvent[],
  now: number
): QueueHealth {
  const pending = events.filter((e) => e.status === "PENDING");
  const oldest = pending.reduce<number | null>(
    (min, e) => (min === null || e.firstSeenAt < min ? e.firstSeenAt : min),
    null
  );
  return {
    source,
    pending: pending.length,
    deadLettered: events.filter((e) => e.status === "DEAD_LETTER").length,
    oldestPendingMinutes: oldest === null ? 0 : Math.floor((now - oldest) / 60_000),
  };
}

/**
 * Whether an operator should be paged.
 *
 * Two independent triggers, because either alone misses a real incident: a DEAD_LETTER is a definite loss of
 * an event, and an old PENDING event is a stuck queue that will BECOME a loss once the retry budget runs
 * out. Only the second one gives anyone time to act.
 */
export function needsAttention(health: QueueHealth): { page: boolean; reason: string } {
  if (health.deadLettered > 0) {
    return { page: true, reason: `${health.deadLettered} event(s) could not be processed` };
  }
  if (health.oldestPendingMinutes >= 15) {
    return {
      page: true,
      reason: `oldest unprocessed event is ${health.oldestPendingMinutes} minutes old`,
    };
  }
  return { page: false, reason: "" };
}

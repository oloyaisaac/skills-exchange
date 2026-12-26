/**
 * The pending-SMS queue.
 *
 * ## Why a queue exists at all
 *
 * Push is sent immediately. The SMS that backs it up must wait, because if the worker answers the push
 * in the next ninety seconds the SMS is wasted money and a small annoyance. So the decision has to be
 * recorded now and acted on later, by a different invocation.
 *
 * That gives the brief's hardest stopping rule somewhere to live: **stopping rules apply to already
 * queued SMS.** A job cancelled at T+30 s must kill the SMS queued at T+0. A message that only exists in
 * a function's local variable cannot be cancelled, so it is written down.
 *
 * ## The three ways a queued message dies
 *
 * | Cause | Where |
 * | --- | --- |
 * | The worker acknowledged (declined, or the push was opened) | `shouldSendFallback` |
 * | The job stopped being open | `jobStopReason` |
 * | The worker opted out after the decision | `canContact` at dispatch |
 *
 * All three are evaluated **again** at dispatch time, not only when the row was written. A check that
 * runs once at enqueue is a check that a cancellation can race.
 *
 * ## Why the id is the message id
 *
 * `pending_{messageId}`, and the message id is already `jobalert_{jobId}_{uid}_{attempt}`. So one
 * logical send has one queue row, one message row and one provider idempotency key, all derived from
 * the same string. A retried enqueue cannot create a second row, and a retried dispatch cannot send
 * twice.
 */

import { DEFAULT_FALLBACK_DELAY_MS, shouldSendFallback, type JobLifecycle } from "./notificationPolicy.js";
import { isTransient, type SmsErrorKind } from "./smsProvider.js";

/** Why a queued message was not sent. Recorded so "we never told them" is answerable. */
export type DropReason =
  | "acknowledged"
  | "job_cancelled"
  | "job_expired"
  | "job_assigned"
  | "job_closed"
  | "opted_out"
  | "not_eligible"
  | "window_elapsed"
  | "invalid_number"
  /**
   * NOT a refusal. A transient provider failure (`RATE_LIMIT`, `TIMEOUT`, `NETWORK`, `SERVER`) that
   * left the row `pending` with a later `dueAt`, so the next sweep tries again.
   *
   * It is recorded in `lastFailureReason` rather than `droppedReason` — a row that is going to be
   * retried has not been dropped, and writing `status: "dropped"` is what made every transient blip
   * terminal before MSG-018. It lives in this union so the two vocabularies stay one list.
   */
  | "transient_failure";

export interface PendingSms {
  /** `pending_{messageId}`. */
  readonly id: string;
  readonly messageId: string;
  readonly notificationId: string;
  readonly jobId: string;
  readonly workerUid: string;
  readonly attemptNumber: number;
  /** Masked at rest: a queue row is read by admin tooling and must not be a contact list. */
  readonly recipientMasked: string;
  readonly body: string;
  readonly dueAt: number;
  /** Original authoritative offer deadline, pinned at enqueue. Absent on legacy rows. */
  readonly attemptDeadline?: number;
  readonly createdAt: number;
  readonly status: "pending" | "sent" | "dropped";
  readonly droppedReason?: DropReason;
  /**
   * How many times a transient provider failure has pushed this row's `dueAt` forward.
   *
   * Separate from `attemptNumber`, which is the *dispatch* attempt the message belongs to and is part
   * of its id. Bounding the two together would either cap the wrong thing or make the bound
   * unreachable; a row may legitimately be retried a few times inside one dispatch attempt.
   */
  readonly transientFailures?: number;
  /** The most recent transient failure kind, kept so a stuck row is diagnosable from its own doc. */
  readonly lastFailureReason?: DropReason;
}

export const DEFAULT_QUEUE_TTL_MS = 20 * 60 * 1000;

export function pendingId(messageId: string): string {
  return `pending_${messageId}`;
}

/** A queue row for a message that will be decided later. */
export function buildPending(input: {
  readonly messageId: string;
  readonly notificationId: string;
  readonly jobId: string;
  readonly workerUid: string;
  readonly attemptNumber: number;
  readonly recipientMasked: string;
  readonly body: string;
  readonly now: number;
  readonly delayMs?: number;
  readonly attemptDeadline?: number;
}): PendingSms {
  const delayMs = input.delayMs ?? DEFAULT_FALLBACK_DELAY_MS;
  return {
    id: pendingId(input.messageId),
    messageId: input.messageId,
    notificationId: input.notificationId,
    jobId: input.jobId,
    workerUid: input.workerUid,
    attemptNumber: input.attemptNumber,
    recipientMasked: input.recipientMasked,
    body: input.body,
    dueAt: input.now + delayMs,
    ...(input.attemptDeadline !== undefined ? { attemptDeadline: input.attemptDeadline } : {}),
    createdAt: input.now,
    status: "pending",
  };
}

export type DispatchDecision =
  | { readonly action: "send" }
  | { readonly action: "defer"; readonly dueAt: number }
  | {
      /**
       * The message expired unused. Keep this distinct from `drop`: a message whose window simply
       * elapsed is different from one cancelled because the worker had already answered, and an
       * operator looking at a low delivery rate needs to tell them apart.
       */
      readonly action: "expire"
    }
  | { readonly action: "drop"; readonly reason: DropReason };

/**
 * How many transient failures one row may absorb before it is given up on.
 *
 * The provider's own rate limiter and the sweep's one-minute cadence mean a row usually succeeds on
 * the next tick, so three is generous without letting a broken deployment retry until the TTL. A row
 * that exhausts this is dropped as `transient_failure`, never as `invalid_number` — that mislabelling
 * is what hid this bug (MSG-018); the provider kind survives on the message document's `failureKind`.
 */
export const MAX_TRANSIENT_FAILURES = 3;

/**
 * What a failed send does to its queue row.
 *
 * `isTransient` was exported, documented and unit-tested but **never called in production**: the
 * sweep wrote `status: "dropped"` for every failure, so the retry rule the tests proved was applied
 * to nothing. A rate limit or a timeout therefore discarded the message permanently and labelled it
 * `invalid_number`, which both loses the SMS and corrupts the audit trail an operator uses to decide
 * whether to re-send.
 *
 * @returns `retry` with the `dueAt` to record, or `drop` with the reason to record.
 */
export function failureDisposition(input: {
  readonly kind: SmsErrorKind | string;
  readonly now: number;
  readonly transientFailures: number;
  readonly retryDelayMs?: number;
}): { action: "retry"; dueAt: number; transientFailures: number } | { action: "drop"; reason: DropReason } {
  const failures = input.transientFailures;
  if (isTransient(input.kind as SmsErrorKind) && failures < MAX_TRANSIENT_FAILURES) {
    // The delay is an input, not a clock read, so this stays a pure function of its arguments.
    const delay = input.retryDelayMs ?? 60_000;
    return { action: "retry", dueAt: input.now + delay, transientFailures: failures + 1 };
  }
  // Terminal: either a permanent kind, or a transient one that has exhausted its budget. Both drop,
  // and the reason is derived from the kind so the row stays answerable.
  return { action: "drop", reason: failureDropReason(input.kind) };
}

/**
 * The `DropReason` for a send that will not be retried.
 *
 * `INVALID_NUMBER` is the only failure that is genuinely about the recipient, so it is the only one
 * that keeps `invalid_number`. Everything else is a provider or deployment failure, and saying
 * `invalid_number` for an auth failure sends an operator to fix the wrong thing — the recipient's
 * number is fine, the credentials are not.
 */
export function failureDropReason(kind: string): DropReason {
  if (kind === "INVALID_NUMBER") return "invalid_number";
  // MSG-021: the provider refused because the recipient opted out. `opted_out` already exists as a
  // drop reason and already means exactly this -- an operator must be able to tell "no consent" from
  // "provider would not take it", so this must not fall through to `transient_failure`.
  if (kind === "SUPPRESSED") return "opted_out";
  // Any other terminal cause (auth, balance, sender id, not configured, cost refusal, unknown) is
  // recorded as `transient_failure` — the shared vocabulary for "the provider would not take it".
  // The specific kind is preserved on the message document's `failureKind`.
  return "transient_failure";
}

/**
 * Decide what to do with a pending row now.
 *
 * Order matters and is deliberate:
 *
 *   1. **Acknowledgement first.** If the worker already answered, nothing else can make sending
 *      acceptable — not a still-open job, not an opt-in. Checking the job first would send an SMS
 *      about a job the worker had just declined, which is the most irritating possible failure.
 *   2. **Opt-out.** A STOP that arrived after enqueue overrides every preference.
 *   3. **Job state.** A cancelled job makes the message a lie.
 *   4. **Window.** Only then does timing matter.
 */
export function decideDispatch(input: {
  readonly pending: PendingSms;
  readonly acknowledged: boolean;
  readonly optedOut: boolean;
  readonly job: JobLifecycle;
  readonly now: number;
  readonly ttlMs?: number;
}): DispatchDecision {
  const { pending } = input;

  if (pending.status === "sent") return { action: "drop", reason: "window_elapsed" };
  if (pending.status === "dropped") {
    return { action: "drop", reason: pending.droppedReason ?? "window_elapsed" };
  }
  // A row kept `pending` by a transient failure is dispatched again once its new `dueAt` arrives; the
  // checks below (acknowledgement, opt-out, job state) still run first, so a retry never overrides a
  // stopping rule that became true while it waited.

  if (input.acknowledged) return { action: "drop", reason: "acknowledged" };
  if (input.optedOut) return { action: "drop", reason: "opted_out" };

  // `shouldSendFallback` already owns the job-state vocabulary, so the reason it implies is reused
  // rather than re-derived here -- two mappings from job state to reason would drift.
  const jobAllows = shouldSendFallback({
    acknowledged: false,
    job: input.job,
    decidedAt: pending.createdAt,
    delayMs: pending.dueAt - pending.createdAt,
    now: input.now,
  });

  if (!jobAllows && input.now >= pending.dueAt) {
    const status = input.job.status.toUpperCase();
    if (input.job.assigned) return { action: "drop", reason: "job_assigned" };
    if (status === "CANCELLED" || status === "CANCELED") return { action: "drop", reason: "job_cancelled" };
    if (status === "EXPIRED") return { action: "drop", reason: "job_expired" };
    return { action: "drop", reason: "job_closed" };
  }

  // FULL-053: retry/dueAt/TTL may never carry a pinned offer beyond its original deadline.
  // Legacy rows still pass the independent current-attempt transaction gate in production.
  if (pending.attemptDeadline !== undefined &&
      (!Number.isSafeInteger(pending.attemptDeadline) || input.now >= pending.attemptDeadline ||
       pending.dueAt >= pending.attemptDeadline)) return { action: "expire" };

  if (input.now < pending.dueAt) return { action: "defer", dueAt: pending.dueAt };

  const ttl = input.ttlMs ?? DEFAULT_QUEUE_TTL_MS;
  if (input.now - pending.dueAt > ttl) return { action: "expire" };

  return { action: "send" };
}

/**
 * Whether a row is worth reading at all.
 *
 * The sweep queries `status == "pending"`; this guards a row that was decided between the query and
 * the write, which is the only race the sweep has.
 */
export function isStillPending(row: PendingSms): boolean {
  return row.status === "pending";
}

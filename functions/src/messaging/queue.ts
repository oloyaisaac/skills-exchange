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

/** Why a queued message was not sent. Recorded so "we never told them" is answerable. */
export type DropReason =
  | "acknowledged"
  | "job_cancelled"
  | "job_expired"
  | "job_assigned"
  | "job_closed"
  | "opted_out"
  | "window_elapsed"
  | "invalid_number";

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
  readonly createdAt: number;
  readonly status: "pending" | "sent" | "dropped";
  readonly droppedReason?: DropReason;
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

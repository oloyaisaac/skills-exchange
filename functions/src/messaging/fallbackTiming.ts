import { DEFAULT_FALLBACK_DELAY_MS } from "./notificationPolicy";

/** Must match sendPendingSms's schedule; the production-wiring regression checks agreement. */
export const PENDING_SMS_SWEEP_INTERVAL_MS = 60_000;

export type OpportunityFallbackTiming =
  | { action: "suppress"; reason: "invalid_timing" | "window_elapsed" }
  | { action: "send_now"; reason: "queue_cannot_fit" }
  | { action: "queue"; dueAt: number };

/**
 * Push has already been attempted. Waiting is useful only if the delay PLUS one sweep interval
 * fits strictly inside the original offer. Otherwise attempt the already-permitted SMS now, rather
 * than enqueue an offer that will certainly be stale. No deadline or acceptance state is changed.
 * This budgets a nominal sweep interval, not an SLA: late schedulers still face the final contact
 * check. Transports can finish after expiry; actual delivery before expiry is never guaranteed.
 */
export function planOpportunityFallback(input: {
  now: number;
  deadline: number;
  delayMs?: number;
  sweepIntervalMs?: number;
}): OpportunityFallbackTiming {
  const delay = input.delayMs ?? DEFAULT_FALLBACK_DELAY_MS;
  const interval = input.sweepIntervalMs ?? PENDING_SMS_SWEEP_INTERVAL_MS;
  if (![input.now, input.deadline, delay, interval].every(Number.isSafeInteger) ||
      input.now < 0 || input.deadline < 0 || delay < 0 || interval <= 0 ||
      !Number.isSafeInteger(input.now + delay + interval)) return { action: "suppress", reason: "invalid_timing" };
  if (input.now >= input.deadline) return { action: "suppress", reason: "window_elapsed" };
  const dueAt = input.now + delay;
  return dueAt + interval < input.deadline
    ? { action: "queue", dueAt }
    : { action: "send_now", reason: "queue_cannot_fit" };
}

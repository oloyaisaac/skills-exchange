/**
 * Delivery lifecycle and cost accounting for outbound SMS.
 *
 * Three responsibilities, kept pure so the whole file is provable by `node --test`:
 *
 *   1. **Honest status.** `queued` is where every message starts and it is not delivery. Only the
 *      handset confirmation (`sms.delivered`) moves a message to `delivered`; anything unresolvable
 *      stays `unknown` rather than being rounded to a convenient lie. The brief's "delivery tracking
 *      must distinguish queued from delivered" is the reason `advanceStatus` is monotonic and cannot
 *      be walked backwards by an out-of-order webhook.
 *
 *   2. **Exactly-once webhook processing.** The provider retries deliveries, so the same `event_id`
 *      arrives more than once. Processing is idempotent on that id, which is why a retry cannot
 *      double-count a delivery in the funnel or double-charge the cost ledger.
 *
 *   3. **Cost per message.** Every receipt carries real money (`cost_ugx`). Storing it per message
 *      and rolling it up per day is what makes "maximum monthly budget" and "cost per message" facts
 *      rather than estimates. A sandbox send costs zero and must not appear as spend.
 *
 * Nothing here talks to Firestore or to a provider. The callers in `functions/src/index.ts` supply
 * documents and the clock.
 */

import {
  advanceStatus,
  isDelivered,
  isPending,
  type DeliveryObservation,
  type SmsDeliveryStatus,
  type SmsReceipt,
} from "./smsProvider.js";

/** The record of one logical send, as stored in `sms_messages/{id}`. */
export interface SmsMessageRecord {
  /** Internal id: `jobalert_{jobId}_{uid}_{attempt}` style, stable per logical send. */
  readonly id: string;
  readonly notificationId: string;
  readonly provider: string;
  /** Provider id. Absent until the provider accepts; a failed send may never have one. */
  readonly providerMessageId?: string;
  readonly recipientMasked: string;
  readonly purpose: string;
  readonly status: SmsDeliveryStatus;
  readonly segments: number;
  readonly cost: number;
  readonly currency: string;
  readonly sandbox: boolean;
  readonly idempotencyKey: string;
  readonly attempts: number;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly failureKind?: string;
  readonly failureReason?: string;
}

export interface NewSmsMessage {
  readonly id: string;
  readonly notificationId: string;
  readonly provider: string;
  readonly recipientMasked: string;
  readonly purpose: string;
  readonly idempotencyKey: string;
  readonly createdAt: number;
}

/** A message record for a send that was just accepted by the provider. */
export function recordAccepted(message: NewSmsMessage, receipt: SmsReceipt): SmsMessageRecord {
  return {
    ...message,
    providerMessageId: receipt.providerMessageId,
    status: receipt.status,
    segments: receipt.segments,
    cost: receipt.cost,
    currency: receipt.currency,
    sandbox: receipt.sandbox,
    attempts: 1,
    updatedAt: message.createdAt,
  };
}

/** A message record for a send that failed. No provider id is invented. */
export function recordFailed(
  message: NewSmsMessage,
  failure: { kind: string; reason: string; attempts: number; at: number }
): SmsMessageRecord {
  return {
    ...message,
    status: "unknown",
    segments: 0,
    cost: 0,
    currency: "UGX",
    sandbox: false,
    attempts: failure.attempts,
    updatedAt: failure.at,
    failureKind: failure.kind,
    failureReason: failure.reason,
  };
}

/**
 * Apply a delivery observation to a record.
 *
 * Returns `null` when the observation changes nothing, so a duplicate webhook does not rewrite the
 * document (and does not touch `updatedAt`, which the stale-message sweeper reads).
 *
 * The `notificationId` is deliberately untouched: it is the brief's "stable internal notification id
 * per logical send" and must survive every status transition so a delivered message can always be
 * traced back to the alert that caused it.
 */
export function applyObservation(
  record: SmsMessageRecord,
  observation: DeliveryObservation
): SmsMessageRecord | null {
  if (record.providerMessageId && record.providerMessageId !== observation.providerMessageId) {
    // A webhook for a different message must never mutate this one.
    return null;
  }

  const nextStatus = advanceStatus(record.status, observation.status);
  const nextCost = observation.cost !== undefined && observation.cost > 0 ? observation.cost : record.cost;
  const nextSegments =
    observation.segments !== undefined && observation.segments > 0 ? observation.segments : record.segments;
  const nextFailure = observation.failureReason ?? record.failureReason;

  const unchanged =
    nextStatus === record.status &&
    nextCost === record.cost &&
    nextSegments === record.segments &&
    nextFailure === record.failureReason;

  if (unchanged) return null;

  return {
    ...record,
    status: nextStatus,
    cost: nextCost,
    segments: nextSegments,
    ...(nextFailure !== undefined ? { failureReason: nextFailure } : {}),
    updatedAt: Math.max(record.updatedAt, observation.occurredAt),
  };
}

/**
 * Identity for webhook de-duplication.
 *
 * Falls back to a composite when the provider omits `event_id`, because accepting a duplicate is a
 * double-counted delivery while rejecting a genuine one loses a receipt.
 */
export function webhookDedupeKey(observation: DeliveryObservation): string {
  if (observation.eventId && observation.eventId.length > 0) return `evt_${observation.eventId}`;
  return `obs_${observation.providerMessageId}_${observation.status}_${observation.occurredAt}`;
}

/** True when a message has sat unresolved long enough to stop counting as merely slow. */
export function isStale(record: SmsMessageRecord, now: number, staleAfterMs: number): boolean {
  return isPending(record.status) && now - record.createdAt > staleAfterMs;
}

/** The funnel counts an attempt as reaching its goal only on a handset confirmation. */
export function countsAsReached(record: SmsMessageRecord): boolean {
  return isDelivered(record.status);
}

// ---------------------------------------------------------------------------------------------
// Cost ledger
// ---------------------------------------------------------------------------------------------

/** One day of spend, as stored in `sms_cost_daily/{YYYY-MM-DD}`. */
export interface DailyCost {
  readonly day: string;
  readonly messages: number;
  readonly delivered: number;
  readonly failed: number;
  readonly segments: number;
  readonly costUgx: number;
  /** Spend from sandbox sends, tracked separately and always zero-cost. */
  readonly sandboxMessages: number;
}

/** UTC day key. UTC rather than Africa/Kampala so a day boundary cannot shift with the host. */
export function dayKey(at: number): string {
  const date = new Date(at);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

/**
 * Fold one message into a day's totals.
 *
 * `costUgx` accumulates only non-sandbox spend. A sandbox send is recorded as a message so the
 * operator can see the test traffic, but adding its zero cost to a total that also holds real spend
 * would make "what did we spend" unanswerable.
 */
export function addToDay(current: DailyCost | undefined, record: SmsMessageRecord): DailyCost {
  const base: DailyCost = current ?? {
    day: dayKey(record.createdAt),
    messages: 0,
    delivered: 0,
    failed: 0,
    segments: 0,
    costUgx: 0,
    sandboxMessages: 0,
  };

  return {
    ...base,
    messages: base.messages + 1,
    delivered: base.delivered + (record.status === "delivered" ? 1 : 0),
    failed: base.failed + (record.status === "failed" ? 1 : 0),
    segments: base.segments + record.segments,
    costUgx: base.costUgx + (record.sandbox ? 0 : record.cost),
    sandboxMessages: base.sandboxMessages + (record.sandbox ? 1 : 0),
  };
}

/**
 * Fold a *status transition* into a day's funnel, without double-counting the message itself.
 *
 * `addToDay` runs once when the message is created — that is the `messages` count and the cost. This
 * runs on every delivery observation, and must only ever move `delivered`/`failed`, never touch
 * `messages` or add cost a second time.
 *
 * ## Why the transition, not the status
 *
 * Counting "this record is delivered" would add one on every receipt for the same message — providers
 * send `sent`, then `delivered`, then sometimes a duplicate. `advanceStatus` makes the terminal states
 * sticky, so `isDelivered(next) && !isDelivered(previous)` is true for exactly one observation per
 * message. That is the increment, and it cannot drift.
 *
 * ## Why this function exists at all
 *
 * A delivery ledger that records the message but never its outcome is the specific failure this
 * project already had: `sms_cost_daily` was written once at send time and never updated, so the admin
 * overview's `todayDelivered` and `todayFailed` were **permanently zero**. The dashboard looked calm
 * and correct, and reported that nothing had ever been delivered — the shape of failure the brief's
 * "queued is not delivered" rule exists to prevent, arrived at from the opposite direction.
 */
export function addObservationToDay(
  current: DailyCost | undefined,
  previous: SmsMessageRecord,
  next: SmsMessageRecord
): DailyCost | null {
  const becameDelivered = next.status === "delivered" && previous.status !== "delivered";
  const becameFailed = next.status === "failed" && previous.status !== "failed";

  // A provider can also revise what a message cost once it knows the real segment count. Apply the
  // difference rather than the whole figure, so the day total stays a sum of independent facts.
  const costDelta = (next.sandbox ? 0 : next.cost) - (previous.sandbox ? 0 : previous.cost);
  const segmentDelta = next.segments - previous.segments;

  if (!becameDelivered && !becameFailed && costDelta === 0 && segmentDelta === 0) return null;

  const base: DailyCost = current ?? {
    day: dayKey(previous.createdAt),
    messages: 0,
    delivered: 0,
    failed: 0,
    segments: 0,
    costUgx: 0,
    sandboxMessages: 0,
  };

  return {
    ...base,
    delivered: base.delivered + (becameDelivered ? 1 : 0),
    failed: base.failed + (becameFailed ? 1 : 0),
    segments: Math.max(0, base.segments + segmentDelta),
    costUgx: Math.max(0, base.costUgx + costDelta),
  };
}

/** Spend limits, all configurable. */
export interface CostLimits {
  /** Hard ceiling on a calendar month's UGX spend. */
  readonly monthlyBudgetUgx: number;
  /** Refuse to send if the wallet would fall below this. */
  readonly minWalletBalanceUgx: number;
  /** Per-worker daily cap, so one worker cannot be spammed at the platform's expense. */
  readonly maxSmsPerWorkerPerDay: number;
  /** Per-job cap, so one badly-priced job cannot consume the month. */
  readonly maxSmsPerJob: number;
  /** Per-client daily cap, so one client's jobs cannot starve the rest. */
  readonly maxSmsPerClientPerDay: number;
  /** Platform-wide daily ceiling. */
  readonly maxSmsPerDay: number;
}

export const DEFAULT_COST_LIMITS: CostLimits = {
  monthlyBudgetUgx: 300_000,
  minWalletBalanceUgx: 5_000,
  maxSmsPerWorkerPerDay: 4,
  maxSmsPerJob: 60,
  maxSmsPerClientPerDay: 200,
  maxSmsPerDay: 1_000,
};

/**
 * Why a send is refused, or `undefined` when it is allowed.
 *
 * Ordering is deliberate: budget first (it stops everything), then wallet (it stops everything soon),
 * then the per-scope caps. The reason string is returned rather than a boolean so the refusal can be
 * logged and shown to an admin without a second lookup.
 */
export function costRefusal(
  input: {
    readonly monthSpendUgx: number;
    readonly walletBalanceUgx: number | undefined;
    readonly todayCount: number;
    readonly workerTodayCount: number;
    readonly clientTodayCount: number;
    readonly jobCount: number;
    readonly estimatedCostUgx: number;
  },
  limits: CostLimits
): string | undefined {
  if (limits.monthlyBudgetUgx > 0 && input.monthSpendUgx + input.estimatedCostUgx > limits.monthlyBudgetUgx) {
    return "monthly_budget_exhausted";
  }
  if (
    input.walletBalanceUgx !== undefined &&
    limits.minWalletBalanceUgx > 0 &&
    input.walletBalanceUgx - input.estimatedCostUgx < limits.minWalletBalanceUgx
  ) {
    return "wallet_below_minimum";
  }
  if (limits.maxSmsPerDay > 0 && input.todayCount >= limits.maxSmsPerDay) return "daily_cap";
  if (limits.maxSmsPerWorkerPerDay > 0 && input.workerTodayCount >= limits.maxSmsPerWorkerPerDay) {
    return "worker_cap";
  }
  if (limits.maxSmsPerClientPerDay > 0 && input.clientTodayCount >= limits.maxSmsPerClientPerDay) {
    return "client_cap";
  }
  if (limits.maxSmsPerJob > 0 && input.jobCount >= limits.maxSmsPerJob) return "job_cap";
  return undefined;
}

/** Read limits from the environment, falling back to the documented defaults. */
export function costLimitsFromEnv(env: Record<string, string | undefined>): CostLimits {
  const read = (name: string, fallback: number): number => {
    const value = Number(env[name]);
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  };
  return {
    monthlyBudgetUgx: read("SMS_MONTHLY_BUDGET_UGX", DEFAULT_COST_LIMITS.monthlyBudgetUgx),
    minWalletBalanceUgx: read("SMS_MIN_WALLET_BALANCE_UGX", DEFAULT_COST_LIMITS.minWalletBalanceUgx),
    maxSmsPerWorkerPerDay: read("SMS_MAX_PER_WORKER_DAY", DEFAULT_COST_LIMITS.maxSmsPerWorkerPerDay),
    maxSmsPerJob: read("SMS_MAX_PER_JOB", DEFAULT_COST_LIMITS.maxSmsPerJob),
    maxSmsPerClientPerDay: read("SMS_MAX_PER_CLIENT_DAY", DEFAULT_COST_LIMITS.maxSmsPerClientPerDay),
    maxSmsPerDay: read("SMS_MAX_PER_DAY", DEFAULT_COST_LIMITS.maxSmsPerDay),
  };
}

/**
 * Wallet health for the admin alert.
 *
 * `critical` is reserved for a wallet that cannot fund even a handful of messages, because that is the
 * state where the platform silently stops reaching offline workers.
 */
export function walletHealth(
  balance: { readonly balance: number; readonly segmentsRemaining?: number; readonly ratePerSegment?: number } | undefined,
  limits: CostLimits
): { level: "ok" | "low" | "critical" | "unknown"; estimatedMessages: number } {
  if (!balance) return { level: "unknown", estimatedMessages: 0 };
  const rate = balance.ratePerSegment && balance.ratePerSegment > 0 ? balance.ratePerSegment : 25;
  const estimatedMessages =
    balance.segmentsRemaining !== undefined
      ? balance.segmentsRemaining
      : Math.floor(balance.balance / rate);
  if (balance.balance <= limits.minWalletBalanceUgx) return { level: "critical", estimatedMessages };
  if (balance.balance <= limits.minWalletBalanceUgx * 3) return { level: "low", estimatedMessages };
  return { level: "ok", estimatedMessages };
}

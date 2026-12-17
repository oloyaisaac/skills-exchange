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
  readonly sourceEventId?: string;
  readonly provider: string;
  /** Provider id. Absent until the provider accepts; a failed send may never have one. */
  readonly providerMessageId?: string;
  readonly recipientMasked: string;
  readonly purpose: string;
  readonly status: SmsDeliveryStatus;
  readonly segments: number;
  readonly cost: number;
  readonly costConfirmed?: boolean;
  readonly currency: string;
  readonly sandbox: boolean;
  readonly idempotencyKey: string;
  readonly attempts: number;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly failureKind?: string;
  readonly failureReason?: string;
  /**
   * MSG-027: who this message was for, so the per-recipient caps can be counted.
   *
   * Optional because a record written before this change (and every refusal, which carries no
   * recipient identity) has neither. `countTodaySends` skips a record without them rather than
   * bucketing it under `undefined`, which would put every anonymous message in one worker's bucket.
   */
  readonly workerUid?: string;
  readonly clientId?: string;
}

export interface NewSmsMessage {
  readonly id: string;
  readonly notificationId: string;
  readonly sourceEventId?: string;
  readonly provider: string;
  readonly recipientMasked: string;
  readonly purpose: string;
  readonly idempotencyKey: string;
  readonly createdAt: number;
  /** MSG-027: carried onto the record so the per-recipient caps can be counted. */
  readonly workerUid?: string;
  readonly clientId?: string;
}

/** A message record for a send that was just accepted by the provider. */
export function recordAccepted(message: NewSmsMessage, receipt: SmsReceipt): SmsMessageRecord {
  return {
    ...message,
    providerMessageId: receipt.providerMessageId,
    status: receipt.status,
    segments: receipt.segments,
    cost: receipt.cost,
    ...(receipt.costConfirmed === undefined ? {} : { costConfirmed: receipt.costConfirmed }),
    currency: receipt.currency,
    sandbox: receipt.sandbox,
    attempts: 1,
    updatedAt: message.createdAt,
  };
}

/** A message record for a send that failed. No provider id is invented. */
export function recordFailed(
  message: NewSmsMessage,
  failure: { kind: string; reason: string; attempts: number; at: number; definitive?: boolean }
): SmsMessageRecord {
  return {
    ...message,
    // `unknown` is the honest default: a send that threw or timed out may still have reached the
    // handset, and claiming `failed` would hide a message that was in fact delivered. But a refusal we
    // made *before* calling the provider (MSG-013's wording guard, a cost refusal, an unparseable
    // number) is definitive -- nothing was transmitted, so there is no delivery to be unsure about.
    // Without `definitive` those rows landed in the funnel's `unknown` bucket alongside real timeouts,
    // which is the bucket an operator uses to mean "check the provider".
    status: failure.definitive ? "failed" : "unknown",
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
  const observedCost = observation.cost !== undefined && Number.isSafeInteger(observation.cost) && observation.cost >= 0 &&
    (observation.currency === undefined || observation.currency === "UGX");
  const nextCost = observedCost ? observation.cost! : record.cost;
  const confirmsCost = observedCost && record.costConfirmed === false;
  const nextSegments =
    observation.segments !== undefined && observation.segments > 0 ? observation.segments : record.segments;
  const nextFailure = observation.failureReason ?? record.failureReason;

  const unchanged =
    nextStatus === record.status &&
    nextCost === record.cost &&
    nextSegments === record.segments &&
    nextFailure === record.failureReason && !confirmsCost;

  if (unchanged) return null;

  return {
    ...record,
    status: nextStatus,
    cost: nextCost,
    ...(confirmsCost ? { costConfirmed: true } : {}),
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
    const raw = env[name]?.trim();
    if (!raw) return fallback;
    const value = Number(raw);
    return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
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

/** Security shares the monetary ceiling, with a separate per-recipient abuse threshold. */
export function securityLimitsFromEnv(env: Record<string, string | undefined>): CostLimits {
  const limits = costLimitsFromEnv(env);
  const configured = Number(env.SMS_SECURITY_MAX_PER_RECIPIENT_DAY);
  return { ...limits, maxSmsPerWorkerPerDay: Number.isSafeInteger(configured) && configured > 0 ? configured : 20,
    maxSmsPerClientPerDay: 0, maxSmsPerJob: 0 };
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

/**
 * Whether the wallet state warrants waking an administrator (MSG-012).
 *
 * `walletHealth` already grades the balance, but a grade nobody reads is not a monitor. This decides
 * whether a *change* is worth an alert, and is deliberately quiet in two ways that matter at 3am:
 *
 *  - `unknown` never alerts. A provider outage makes the balance unreadable, and paging someone because
 *    the status endpoint is down trains them to ignore the page that says the wallet is empty.
 *  - A repeat of the same level does not re-alert. Without this, an unchanged critical balance would
 *    alert every fifteen minutes until somebody topped up, which is how a real alert gets filtered.
 *
 * An escalation (`low` -> `critical`) always alerts, and so does recovery to `ok`, because whoever
 * topped the wallet up wants to know the page can be closed.
 */
export function balanceAlertDecision(
  level: "ok" | "low" | "critical" | "unknown",
  previousLevel: "ok" | "low" | "critical" | "unknown" | undefined,
  estimatedMessages: number
): { readonly alert: false } | { readonly alert: true; readonly title: string; readonly body: string; readonly severity: "warning" | "critical" } {
  if (level === "unknown") return { alert: false };
  if (previousLevel === level) return { alert: false };
  if (level === "ok") {
    // Only worth saying if it is news -- i.e. we had previously reported a problem.
    if (previousLevel === "low" || previousLevel === "critical") {
      return {
        alert: true,
        severity: "warning",
        title: "SMS wallet recovered",
        body: `The UgaText balance is back to a healthy level: roughly ${estimatedMessages} messages available.`,
      };
    }
    return { alert: false };
  }
  if (level === "critical") {
    return {
      alert: true,
      severity: "critical",
      title: "SMS wallet critical — job alerts will fail",
      body:
        `The UgaText balance is at or below the configured floor: roughly ${estimatedMessages} messages left. ` +
        "Top up to avoid failed job alerts.",
    };
  }
  return {
    alert: true,
    severity: "warning",
    title: "SMS wallet running low",
    body: `The UgaText balance is low: roughly ${estimatedMessages} messages left.`,
  };
}

/** The document id for a wallet alert, one per UTC day, so a flapping provider cannot spam the feed. */
export function balanceAlertId(level: "low" | "critical" | "ok", now: number): string {
  const day = new Date(now).toISOString().slice(0, 10);
  return `${day}_${level}`;
}

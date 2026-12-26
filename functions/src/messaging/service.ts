/**
 * The Firestore-bound half of the messaging system.
 *
 * `smsProvider.ts`, `notificationPolicy.ts`, `deliveryTracking.ts`, `batching.ts` and
 * `webhookSignature.ts` are pure and therefore testable without a database. This file is the opposite:
 * it owns every read and write, so there is exactly one place where a message document is created and
 * exactly one place where a cost is recorded. `index.ts` calls into it and stays thin.
 *
 * ## The collections
 *
 * | Collection | Written by | Read by |
 * | --- | --- | --- |
 * | `sms_messages/{id}` | this file | status sweep, admin view, cost ledger |
 * | `sms_webhook_events/{eventKey}` | the webhook endpoint | the webhook endpoint, for de-duplication |
 * | `sms_cost_daily/{YYYY-MM-DD}` | this file | admin view, budget refusal |
 * | `sms_notifications/{job_worker_stage}` | this file | duplicate suppression |
 * | `sms_suppressions/{msisdn}` | opt-out handler, admin | `canContact` |
 *
 * ## Why `sms_messages` is keyed by the internal id, not the provider id
 *
 * The provider id does not exist until the send succeeds, and a failed send still has to be recorded —
 * "we tried and it failed" is the fact an operator needs. So the document is created before the call
 * and updated after it, keyed by the stable internal notification id the brief requires.
 */

import {
  SmsProviderError,
  isPending,
  maskMsisdn,
  normaliseUgandanMsisdn,
} from "./smsProvider.js";
import {
  recordAccepted,
  recordFailed,
  applyObservation,
  addObservationToDay,
  countsAsReached,
  dayKey,
  addToDay,
  costRefusal,
  costLimitsFromEnv,
  walletHealth,
  balanceAlertDecision,
  balanceAlertId,
  webhookDedupeKey,
  type SmsMessageRecord,
  type CostLimits,
} from "./deliveryTracking.js";

// Re-exported so the HTTP handler imports one module, not two, for the helpers it needs.
export { webhookDedupeKey, dayKey, balanceAlertDecision, balanceAlertId };
import type { DeliveryObservation, SmsErrorKind, SmsProvider, SmsReceipt } from "./smsProvider.js";
import { optOutBlocks } from "./optOut.js";
import { smsWordingViolations } from "./notificationPolicy.js";
import { estimateSmsCost, reserveSmsSpend, settleSmsSpend, hasSmsSpendReservation } from "./spending.js";

/** The minimum Firestore surface this module needs, so it can be exercised without the Admin SDK. */
export interface MessagingStore {
  /** Production adapters provide serializable, all-or-nothing multi-document operations. */
  atomic?<T>(operation: (store: MessagingStore) => Promise<T>): Promise<T>;
  get(path: string): Promise<Record<string, unknown> | null>;
  set(path: string, data: object, merge?: boolean): Promise<void>;
  /** Atomic increment, so two concurrent sends cannot lose a count. */
  increment(path: string, field: string, by: number): Promise<void>;
  /** Returns false when the document already existed, which is how de-duplication works. */
  create(path: string, data: object): Promise<boolean>;
  /**
   * Bounded id list for a collection. Bounded because every caller is a request-scoped function, and an
   * unbounded scan is a latency bug that only shows up once the platform is busy.
   */
  list(collection: string, limit: number): Promise<string[]>;
}

/** Counters needed to decide whether one more message is allowed. */
/**
 * MSG-034: the only sanctioned wording-guard waiver, and the exact rules it covers.
 *
 * `contains_street_address` and `multi_segment` are volume/discretion concerns about a marketing body.
 * For an emergency alert the district arrives from user data and cannot be reworded, and a second
 * segment costs another UGX 25 -- a price worth paying to tell somebody a participant is in danger.
 *
 * Deliberately excluded, permanently: `contains_phone_number`, `contains_national_id`,
 * `promises_selection`. Those protect a person from disclosure or from a false promise, and neither
 * becomes acceptable under time pressure.
 */
export const ALERT_WAIVABLE_WORDING: ReadonlySet<string> = new Set(["contains_street_address", "multi_segment"]);

/** The purposes that may claim the waiver. A constant, so no new caller can opt itself in. */
export const ALERT_WAIVABLE_PURPOSES: ReadonlySet<string> = new Set(["security_alert", "job_district_alert"]);

const EMPTY_WAIVER: ReadonlySet<string> = new Set<string>();

export interface CounterSnapshot {
  readonly monthSpendUgx: number;
  readonly walletBalanceUgx: number | undefined;
  readonly todayCount: number;
  readonly workerTodayCount: number;
  readonly clientTodayCount: number;
  readonly jobCount: number;
}

export interface SendOutcome {
  readonly ok: boolean;
  readonly record: SmsMessageRecord;
  /** Present when `ok` is false. */
  readonly refusal?: string;
  /**
   * Typed on purpose (MSG-014). As a bare `string` this field let a caller hand-write a *subset* of the
   * batch-fatal kinds -- `AUTH || BALANCE` -- and compile, silently ignoring `INVALID_SENDER` and
   * `NOT_CONFIGURED`. With the union, passing it to `isBatchFatal` is type-checked and the predicate
   * that owns the decision cannot drift from the set it reads.
   *
   * `COST_REFUSED` and `UNSAFE_CONTENT` are local refusals that never reach a provider, so they are
   * real members here even though they are not provider-reported `SmsErrorKind`s.
   */
  readonly errorKind?: SmsErrorKind | "COST_REFUSED" | "UNSAFE_CONTENT";
}

/**
 * Send one message, recording it either way.
 *
 * The ordering is deliberate and is the whole safety story:
 *
 *   1. Refuse on cost before calling the provider — a blocked send costs nothing.
 *   2. Write the message document *before* the call, so a hang leaves evidence.
 *   3. Call with the idempotency key, so a retry cannot duplicate or double-bill.
 *   4. Record acceptance or failure against the same document.
 *
 * A caller that reversed 3 and 2 would lose the record of every timed-out send, which is exactly the
 * population an operator needs to see.
 */
export async function sendOne(input: {
  readonly store: MessagingStore;
  readonly provider: SmsProvider;
  readonly limits: CostLimits;
  readonly counters: CounterSnapshot;
  readonly message: {
    readonly id: string;
    readonly notificationId: string;
    readonly purpose: string;
    readonly to: string;
    readonly body: string;
    readonly clientId?: string;
    readonly workerUid?: string;
    readonly jobId?: string;
    readonly sourceEventId?: string;
  };
  readonly now: number;
  readonly estimatedCostUgx?: number;
}): Promise<SendOutcome> {
  const msisdn = normaliseUgandanMsisdn(input.message.to);
  if (!msisdn) {
    // Recorded rather than thrown: an unusable number is a data problem to fix, not an outage.
    const record = recordFailed(
      {
        id: input.message.id,
        notificationId: input.message.notificationId,
        provider: input.provider.name,
        recipientMasked: maskMsisdn(String(input.message.to)),
        purpose: input.message.purpose,
        idempotencyKey: input.message.id,
        createdAt: input.now,
      },
      { kind: "INVALID_NUMBER", reason: "not a Ugandan mobile number", attempts: 0, at: input.now, definitive: true }
    );
    return saveLocalRefusal(input.store, record, "invalid_number", "INVALID_NUMBER");
  }

  // MSG-013: the wording guard, applied to the text ACTUALLY being sent.
  //
  // `smsWordingViolations` existing and passing its own unit tests was not enough. It was never called
  // on a send, so a template edit that reintroduced a client's street address, a National ID, a
  // recipient's phone number, a "you have been selected" promise, or a second segment would have passed
  // every test in the repository and gone out over a real handset. This is the same defect shape as
  // MSG-002..005 (a helper that is tested but not wired): the guard has to run at the last moment before
  // money is spent, because that is the only point where the final text is known.
  //
  // MSG-034: the guard has exactly one sanctioned waiver, and it is not a bypass.
  //
  // Routing the SOS and district-alert paths through `sendOne` (MSG-029) put emergency traffic behind a
  // check written for marketing copy. Two of its rules misfire on message text this code does not
  // control: a district named "Plot 5 Kampala" trips `contains_street_address`, and a district name long
  // enough to push the SOS body past 160 characters trips `multi_segment`. Before MSG-029 those paths
  // did not run the guard at all, so the effect of "fixing" them was that an emergency alert could be
  // refused -- the worst failure this file can cause.
  //
  // The waiver therefore names the exact rules it waives, and nothing else:
  //   - `contains_street_address` and `multi_segment` are waived for `purpose` values in
  //     `ALERT_WAIVABLE_PURPOSES`, because both are *volume* concerns about a marketing body.
  //   - the rules that protect a person are NEVER waived: a recipient's phone number, a National ID, and
  //     a promise of selection stay refused for every message, every provider, every purpose. Those are
  //     the ones with a privacy or consumer-protection consequence, and an emergency is not a reason to
  //     disclose somebody's NIN.
  //
  // The waivable set is a constant, not a parameter, so a new call site cannot opt itself in.
  const waived = ALERT_WAIVABLE_PURPOSES.has(input.message.purpose)
    ? ALERT_WAIVABLE_WORDING
    : EMPTY_WAIVER;
  const wording = smsWordingViolations(input.message.body).filter((violation) => !waived.has(violation));
  if (wording.length > 0) {
    const record = recordFailed(
      {
        id: input.message.id,
        notificationId: input.message.notificationId,
        provider: input.provider.name,
        recipientMasked: maskMsisdn(msisdn),
        purpose: input.message.purpose,
        idempotencyKey: input.message.id,
        createdAt: input.now,
      },
      {
        kind: "UNSAFE_CONTENT",
        reason: `wording guard: ${wording.join(", ")}`,
        attempts: 0,
        at: input.now,
        definitive: true,
      }
    );
    // The violations are returned, but never the body: a refusal recorded in a log must not become the
    // copy of the PII it just refused to send.
    return saveLocalRefusal(input.store, record, "unsafe_content", "UNSAFE_CONTENT");
  }

  const contact = await canContact(input.store, msisdn, input.message.purpose);
  if (!contact.allowed) {
    const record = recordFailed({ id: input.message.id, notificationId: input.message.notificationId,
      provider: input.provider.name, recipientMasked: maskMsisdn(msisdn), purpose: input.message.purpose,
      idempotencyKey: input.message.id, createdAt: input.now },
      { kind: "SUPPRESSED", reason: contact.reason ?? "opted_out", attempts: 0, at: input.now, definitive: true });
    return { ok: false, record, refusal: contact.reason, errorKind: "SUPPRESSED" };
  }

  const base = {
    id: input.message.id,
    notificationId: input.message.notificationId,
    provider: input.provider.name,
    recipientMasked: maskMsisdn(msisdn),
    purpose: input.message.purpose,
    idempotencyKey: input.message.id,
    createdAt: input.now,
    ...(input.message.sourceEventId ? { sourceEventId: input.message.sourceEventId } : {}),
    // MSG-027: the recipient identity the per-recipient caps are counted from.
    ...(input.message.workerUid ? { workerUid: input.message.workerUid } : {}),
    ...(input.message.clientId ? { clientId: input.message.clientId } : {}),
  };

  const inFlight = recordFailed(base, { kind: "IN_FLIGHT", reason: "send attempted", attempts: 1, at: input.now });
  let reservedRefusal: string | undefined;
  if (input.store.atomic) {
    const reservation = await reserveSmsSpend(input.store, {
      ...input.message, id: input.message.id, recipient: msisdn, now: input.now,
      estimateUgx: Math.max(input.estimatedCostUgx ?? 0, estimateSmsCost(input.message.body)),
      limits: input.limits, counters: input.counters, initialRecord: inFlight,
    });
    if (!reservation.allowed) {
      if (reservation.existing) {
        const record = reservation.existing;
        const accepted = Boolean(record.providerMessageId);
        if (accepted && reservation.repair) await finishAcceptedSend(input.store, record);
        return { ok: accepted, record, ...(accepted ? {} : { refusal: "unresolved_prior_attempt", errorKind: "TIMEOUT" as const }) };
      }
      reservedRefusal = reservation.refusal;
    }
  }
  const refusal = input.store.atomic ? reservedRefusal : costRefusal(
    { ...input.counters, estimatedCostUgx: Math.max(input.estimatedCostUgx ?? 0, estimateSmsCost(input.message.body)) },
    input.limits
  );
  if (refusal) {
    const record = recordFailed(
      {
        id: input.message.id,
        notificationId: input.message.notificationId,
        provider: input.provider.name,
        recipientMasked: maskMsisdn(msisdn),
        purpose: input.message.purpose,
        idempotencyKey: input.message.id,
        createdAt: input.now,
      },
      { kind: "COST_REFUSED", reason: refusal, attempts: 0, at: input.now, definitive: true }
    );
    return saveLocalRefusal(input.store, record, refusal, "COST_REFUSED");
  }


  // Transactional adapters have already written this alongside the hold.
  if (!input.store.atomic) await input.store.set(`sms_messages/${input.message.id}`, inFlight, true);
  let receipt: SmsReceipt;
  try {
    receipt = await input.provider.send({
      to: msisdn, message: input.message.body,
      idempotencyKey: input.message.id, notificationId: input.message.notificationId,
    });
  } catch (error: unknown) {
    const kind = error instanceof SmsProviderError ? error.kind : "SERVER";
    const definitive = error instanceof SmsProviderError &&
      !["NETWORK", "TIMEOUT", "SERVER"].includes(kind);
    const reason = error instanceof Error ? error.message : "send failed";
    const record = recordFailed(base, { kind, reason, attempts: 1, at: input.now, definitive });
    const fail = async (store: MessagingStore) => {
      await store.set(`sms_messages/${input.message.id}`, record, true);
      if (definitive) await settleSmsSpend(store, record, false);
    };
    if (input.store.atomic) await input.store.atomic(fail); else await fail(input.store);
    return { ok: false, record, errorKind: kind };
  }
  const record = recordAccepted(base, receipt);
  // Never reinterpret a database failure AFTER provider acceptance as a provider rejection.
  // Persist its id first. A later invocation repairs accounting without sending another SMS.
  await input.store.set(`sms_messages/${input.message.id}`, record, true);
  await finishAcceptedSend(input.store, record);
  return { ok: true, record };
}

/** A changed or malformed retry must never overwrite evidence of an earlier provider attempt. */
async function saveLocalRefusal(store: MessagingStore, record: SmsMessageRecord,
  refusal: string, errorKind: SendOutcome["errorKind"]): Promise<SendOutcome> {
  if (store.atomic) return store.atomic(tx => saveLocalRefusal(tx, record, refusal, errorKind));
  const existing = await store.get(`sms_messages/${record.id}`) as unknown as SmsMessageRecord | null;
  if (existing) return { ok: Boolean(existing.providerMessageId), record: existing,
    ...(existing.providerMessageId ? {} : { refusal: "unresolved_prior_attempt", errorKind: "TIMEOUT" as const }) };
  await store.set(`sms_messages/${record.id}`, record);
  return { ok: false, record, refusal, errorKind };
}

async function finishAcceptedSend(store: MessagingStore, record: SmsMessageRecord): Promise<void> {
  if (store.atomic) return store.atomic(tx => finishAcceptedSend(tx, record));
  // A repair may have been queued before a delivery/cost revision committed. Always use the
  // canonical transaction snapshot, never the stale record passed by the original sender.
  record = await store.get(`sms_messages/${record.id}`) as unknown as SmsMessageRecord ?? record;
  if (record.providerMessageId) await indexProviderMessage(store, record.providerMessageId, record.id);
  if (record.costConfirmed === false && !record.sandbox) return;
  if (!record.sandbox) await recordCost(store, record);
  await settleSmsSpend(store, record, true);
}

/** Fold a message into the daily ledger, keyed by UTC day. */
export async function recordCost(store: MessagingStore, record: SmsMessageRecord): Promise<void> {
  if (store.atomic) return store.atomic(tx => recordCost(tx, record));
  const key = dayKey(record.createdAt);
  const postingPath = `sms_cost_postings/${record.id}`;
  if (await store.get(postingPath)) return;
  const current = (await store.get(`sms_cost_daily/${key}`)) as ReturnType<typeof addToDay> | null;
  const monthPath = `sms_cost_month/${key.slice(0, 7)}`;
  const month = await store.get(monthPath);
  await store.set(`sms_cost_daily/${key}`, addToDay(current ?? undefined, record), false);
  await store.set(monthPath, { costUgx: Number(month?.costUgx ?? 0) + (record.sandbox ? 0 : record.cost) }, true);
  await store.set(postingPath, { messageId: record.id, createdAt: record.createdAt }, false);
}

/**
 * Apply a delivery observation, idempotently.
 *
 * The event key is written first with `create`, which fails when the document already exists. That makes
 * the whole handler exactly-once: a provider retry returns early without touching the message, so a
 * duplicate cannot advance a status twice or add to the funnel twice.
 */
export async function applyDeliveryObservation(input: {
  readonly store: MessagingStore;
  readonly observation: DeliveryObservation;
  readonly eventKey: string;
  readonly now: number;
}): Promise<{
  readonly applied: boolean;
  readonly duplicate: boolean;
  /**
   * The provider message id is not indexed yet: the receipt overtook the send's own bookkeeping.
   *
   * Distinct from "we have never heard of this message" because the two need opposite reactions. This
   * one is retryable — the send is in flight and the index will exist momentarily — while an unknown id
   * is a message from another account or a stale console test, and retrying it forever would be a
   * growing queue of nothing.
   */
  readonly notYetIndexed?: boolean;
}> {
  if (input.store.atomic) return input.store.atomic(store => applyDeliveryObservation({ ...input, store }));
  // ORDER MATTERS, and the first version of this function had it backwards.
  //
  // It wrote the `sms_webhook_events/{eventKey}` row first, then looked up the index and returned
  // `{applied: false}` if the message was not there yet. Because the event row was already written, the
  // next attempt saw `duplicate: true` and the receipt was **consumed without ever being applied** — and
  // the handler answered 200, so the provider never retried either. A receipt that arrives before the
  // send's own `indexProviderMessage` call is not hypothetical: the provider is a third party and the
  // index write happens after the HTTP response.
  //
  // So resolution happens first and the dedupe row is written only once there is something to apply.
  const index = await input.store.get(`sms_provider_index/${input.observation.providerMessageId}`);
  const messageId = index && typeof index.messageId === "string" ? index.messageId : undefined;
  if (!messageId) return { applied: false, duplicate: false, notYetIndexed: true };

  const existing = await input.store.get(`sms_messages/${messageId}`);
  if (!existing) return { applied: false, duplicate: false, notYetIndexed: true };

  const record = existing as unknown as SmsMessageRecord;
  // The status sweeper can install an index before a failed acceptance commit is repaired.
  // Post the base before its delta, in this same transaction. Historical rows already had a
  // ledger before posting markers existed, so do not invent a second base for those rows.
  const reserved = await hasSmsSpendReservation(input.store, record.id);
  if (reserved) await finishAcceptedSend(input.store, record);
  const next = applyObservation(record, input.observation);
  if (!next) {
    // Nothing to change. Either this event was already applied (a duplicate), or it is a redundant
    // observation that carries no new state. Distinguish them by looking for the event row, so the
    // caller's monitoring can tell "we handled this twice" from "the provider told us nothing new" --
    // and so the row is still not written for the second case.
    const seen = await input.store.get(`sms_webhook_events/${input.eventKey}`);
    return { applied: false, duplicate: Boolean(seen) };
  }

  const fresh = await input.store.create(`sms_webhook_events/${input.eventKey}`, {
    providerMessageId: input.observation.providerMessageId,
    status: input.observation.status,
    receivedAt: input.now,
  });
  if (!fresh) return { applied: false, duplicate: true };

  await input.store.set(`sms_messages/${messageId}`, next as unknown as Record<string, unknown>, false);

  if (reserved && record.costConfirmed === false) {
    // No base was posted for an unconfirmed charge. Post the complete revised record, not a
    // delivery/cost delta against zero, and settle only when a charge is actually known.
    await finishAcceptedSend(input.store, next);
    return { applied: true, duplicate: false };
  }

  // The ledger. Doing this here, and only after the message write, means a retried handler updates the
  // message idempotently and the day total is derived from a transition that can only happen once.
  const dayPath = `sms_cost_daily/${dayKey(next.createdAt)}`;
  const currentDay = (await input.store.get(dayPath)) as ReturnType<typeof addObservationToDay> | null;
  const updatedDay = addObservationToDay(currentDay ?? undefined, record, next);
  if (updatedDay) {
    await input.store.set(dayPath, updatedDay as unknown as Record<string, unknown>, false);
  }

  const costDelta = (next.sandbox ? 0 : next.cost) - (record.sandbox ? 0 : record.cost);
  if (costDelta !== 0) {
    const monthPath = `sms_cost_month/${dayKey(record.createdAt).slice(0, 7)}`;
    const month = await input.store.get(monthPath);
    await input.store.set(monthPath, { costUgx: Math.max(0, Number(month?.costUgx ?? 0) + costDelta) }, true);
  }
  if (reserved) await settleSmsSpend(input.store, next, true);
  return { applied: true, duplicate: false };
}

/**
 * The honest delivery funnel for the admin overview.
 *
 * Reads the messages themselves rather than trusting the day ledger's counters, because the two answer
 * different questions: the ledger answers "what did we spend", this answers "what actually reached a
 * handset". A message the provider accepted but never confirmed stays `queued`/`sent` here and is
 * counted as **neither** delivered nor failed — which is the whole point. Collapsing "no confirmation"
 * into either bucket is how a dashboard starts lying.
 *
 * `countsAsReached` is deliberately the only definition of "reached": it requires a handset
 * confirmation, not an acceptance, and it is shared with the tests that assert that distinction.
 */
export async function readDeliveryFunnel(
  input: { readonly store: MessagingStore; readonly limit?: number }
): Promise<{ reached: number; failed: number; pending: number; unknown: number; examined: number }> {
  const limit = input.limit ?? 200;
  const funnel = { reached: 0, failed: 0, pending: 0, unknown: 0, examined: 0 };

  // Firestore-side filtering is not available through this store, so the caller passes a bounded read
  // and the classification happens here. Bounded on purpose: an unbounded scan in a callable is a
  // latency bug that only appears once the platform is busy.
  const ids = await input.store.list("sms_messages", limit);
  for (const id of ids) {
    const record = (await input.store.get(`sms_messages/${id}`)) as SmsMessageRecord | null;
    if (!record) continue;
    funnel.examined += 1;
    // `countsAsReached` is the single definition of "reached" -- a handset confirmation, never an
    // acceptance. Everything else is classified explicitly rather than by exclusion, so a future status
    // that nobody handles shows up as a gap instead of being silently counted as pending.
    if (countsAsReached(record)) funnel.reached += 1;
    else if (record.status === "failed") funnel.failed += 1;
    else if (isPending(record.status)) funnel.pending += 1;
    else funnel.unknown += 1;
  }

  return funnel;
}

/** Index a provider message id so a webhook can find the internal record in one read. */
export async function indexProviderMessage(
  store: MessagingStore,
  providerMessageId: string,
  messageId: string
): Promise<void> {
  await store.set(`sms_provider_index/${providerMessageId}`, { messageId, indexedAt: Date.now() }, true);
}

/**
 * The wallet reading that feeds the admin monitor.
 *
 * Returns `unknown` rather than a number when the provider cannot be reached, because a fabricated zero
 * would fire a critical alert on every transient outage.
 */
export async function readWalletHealth(
  provider: SmsProvider,
  env: Record<string, string | undefined>
): Promise<{ level: "ok" | "low" | "critical" | "unknown"; estimatedMessages: number; balance?: number }> {
  const limits = costLimitsFromEnv(env);
  let balance;
  try {
    balance = await provider.balance();
  } catch {
    return { level: "unknown", estimatedMessages: 0 };
  }
  const health = walletHealth(balance, limits);
  return {
    ...health,
    ...(balance ? { balance: balance.balance } : {}),
  };
}

/** Read today's and this month's spend for the budget check. */
export async function readSpend(
  store: MessagingStore,
  now: number
): Promise<{ todayCount: number; monthSpendUgx: number }> {
  const today = (await store.get(`sms_cost_daily/${dayKey(now)}`)) as
    | { messages?: number; costUgx?: number }
    | null;
  // A month has at most 31 days, so reading the ledger rows for the current month is bounded. The
  // running total is kept on a single document to keep this a one-read operation.
  const month = (await store.get(`sms_cost_month/${dayKey(now).slice(0, 7)}`)) as
    | { costUgx?: number }
    | null;
  return {
    todayCount: Number(today?.messages ?? 0),
    monthSpendUgx: Number(month?.costUgx ?? 0),
  };
}

/** Add to the running monthly total. Separate from the daily ledger so the budget check is one read. */
export async function incrementMonthSpend(
  store: MessagingStore,
  now: number,
  amountUgx: number,
  sandbox = false
): Promise<void> {
  // MSG-026: `addToDay` has always guarded this (`record.sandbox ? 0 : record.cost`) and there is a
  // test pinning it. The MONTHLY ledger did not: both send sites passed `record.cost` straight
  // through. The provider checks `receipt.sandbox || UGATEXT_SANDBOX_NUMBERS.has(to)` and knows the
  // send is free, but only logs that -- so a sandbox send to a documented free number that reports a
  // `cost_ugx` counted against `monthlyBudgetUgx`, and `costRefusal` would refuse real job alerts
  // because a test run had spent a budget nobody spent.
  //
  // The daily ledger and the monthly ledger answer the same question and must apply the same rule.
  if (sandbox) return;
  if (amountUgx <= 0) return;
  await store.increment(`sms_cost_month/${dayKey(now).slice(0, 7)}`, "costUgx", amountUgx);
}

/**
 * Decide whether a worker may be contacted at all.
 *
 * The suppression list is checked at send time, not only when the preference was recorded: an opt-out
 * that arrived after the batch was built must still stop the message. That is the brief's "stopping
 * rules applied even to already-queued SMS".
 */
export async function canContact(
  store: MessagingStore,
  msisdn: string,
  purpose = "job_alert"
): Promise<{ allowed: boolean; reason?: string }> {
  const normalised = normaliseUgandanMsisdn(msisdn);
  if (!normalised) return { allowed: false, reason: "invalid_number" };
  const preference = await store.get(`sms_user_preferences/${normalised.replace(/^\+/, "")}`);
  if (preference?.enabled === false && optOutBlocks({ purpose, suppressionActive: true })) {
    return { allowed: false, reason: "account_settings_opt_out" };
  }
  const row = await store.get(`sms_suppressions/${normalised.replace(/^\+/, "")}`);
  if (row && row.active === true) {
    // A marketing/job-alert opt-out must not block a code the worker themselves requested. The brief
    // separates marketing consent from security messages, and a worker who texted STOP to job alerts
    // must still be able to sign in.
    if (optOutBlocks({ purpose, suppressionActive: true })) {
      return { allowed: false, reason: String(row.reason ?? "opted_out") };
    }
  }
  return { allowed: true };
}

/**
 * The emulator can close a contended transaction read with gRPC 3 instead of ABORTED, the signal the
 * Admin SDK retries automatically. Mark only this exact read failure; commits and other errors stay
 * visible to the caller.
 */
class ClosedMessagingTransactionRead extends Error {
  constructor(readonly original: unknown) {
    super("messaging transaction read returned a closed transaction");
  }
}

function isClosedMessagingTransactionRead(error: unknown): boolean {
  const failure = error as { code?: unknown; message?: unknown } | null;
  return failure?.code === 3 && typeof failure.message === "string" &&
    /(?:^|\s)Transaction is invalid or closed\.?$/.test(failure.message);
}

/**
 * Adapt the Admin SDK to `MessagingStore`.
 *
 * Kept at the bottom so the module above stays testable with a plain object. `create` uses
 * `create()` rather than `set()`, because `set` would silently overwrite an existing event — and
 * overwriting is exactly the operation that turns exactly-once webhook handling into at-least-once.
 */
export function firestoreStore(firestore: {
  doc(path: string): {
    get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>;
    set(data: object, options?: { merge?: boolean }): Promise<unknown>;
    create(data: object): Promise<unknown>;
  };
  runTransaction<T>(fn: (t: {
    get(ref: unknown): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>;
    set(ref: unknown, data: object, options?: { merge?: boolean }): unknown;
  }) => Promise<T>): Promise<T>;
  collection(name: string): {
    limit(n: number): { get(): Promise<{ docs: Array<{ id: string }> }> };
  };
}): MessagingStore {
  return {
    async atomic(operation) {
      const run = () => firestore.runTransaction(async transaction => {
        const pending = new Map<string, Record<string, unknown>>();
        const snapshots = new Map<string, Record<string, unknown> | null>();
        const txStore: MessagingStore = {
          async get(path) {
            if (pending.has(path)) return pending.get(path)!;
            if (!snapshots.has(path)) {
              let snapshot;
              try {
                snapshot = await transaction.get(firestore.doc(path));
              } catch (error) {
                // Writes stay buffered below until every read and the operation callback finish.
                // Only restart this exact pre-write read failure; commit errors must propagate.
                if (isClosedMessagingTransactionRead(error)) {
                  throw new ClosedMessagingTransactionRead(error);
                }
                throw error;
              }
              snapshots.set(path, snapshot.exists ? snapshot.data() ?? {} : null);
            }
            return snapshots.get(path)!;
          },
          async set(path, data, merge = false) {
            const previous = merge ? await txStore.get(path) : null;
            pending.set(path, { ...previous, ...data });
          },
          async create(path, data) {
            if (await txStore.get(path)) return false;
            await txStore.set(path, data);
            return true;
          },
          async increment(path, field, by) {
            const current = await txStore.get(path);
            await txStore.set(path, { ...current, [field]: Number(current?.[field] ?? 0) + by });
          },
          async list() { throw new Error("Collection enumeration is not supported inside a messaging transaction"); },
        };
        const result = await operation(txStore);
        for (const [path, data] of pending) transaction.set(firestore.doc(path), data);
        return result;
      });
      for (let attempt = 0; ; attempt++) {
        try {
          return await run();
        } catch (error) {
          if (!(error instanceof ClosedMessagingTransactionRead)) throw error;
          // Restart the full callback from a fresh transaction, at most twice.
          if (attempt >= 2) throw error.original;
        }
      }
    },
    async get(path) {
      const snapshot = await firestore.doc(path).get();
      return snapshot.exists ? (snapshot.data() ?? null) : null;
    },
    async set(path, data, merge = false) {
      await firestore.doc(path).set(data, merge ? { merge: true } : {});
    },
    async increment(path, field, by) {
      // A transaction rather than `FieldValue.increment`, so the store interface stays free of
      // Firestore sentinels and a test double can implement it with two lines.
      const ref = firestore.doc(path);
      await firestore.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        const current = Number((snapshot.data() ?? {})[field] ?? 0);
        transaction.set(ref, { [field]: current + by }, { merge: true });
      });
    },
    async list(collection, limit) {
      // `limit` is applied by Firestore, not after the fact: a bounded read that fetches everything and
      // then slices is still an unbounded read.
      const snapshot = await firestore.collection(collection).limit(limit).get();
      return snapshot.docs.map((doc) => doc.id);
    },
    async create(path, data) {
      try {
        await firestore.doc(path).create(data);
        return true;
      } catch (error: any) {
        // code 6 is ALREADY_EXISTS. Anything else is a real failure and must not be read as a
        // duplicate, which would silently drop a delivery receipt.
        if (error?.code === 6 || /already exists/i.test(String(error?.message ?? ""))) return false;
        throw error;
      }
    },
  };
}

/**
 * MSG-027: the per-recipient day counts the cost caps need.
 *
 * `costRefusal` implements `worker_cap` and `client_cap` and has tests for both, but BOTH production
 * call sites passed the literals `workerTodayCount: 0, clientTodayCount: 0`. A cap fed a constant zero
 * never fires, so `maxSmsPerWorkerPerDay` (default 4) and `maxSmsPerClientPerDay` (default 200) could
 * not stop anything — while `docs/qa/UGATEXT_COMPLETION_REPORT.md` advertises "per-worker and
 * per-client caps" as a shipped control.
 *
 * Counted from the messages themselves rather than from a second counter document, because a counter
 * that is incremented somewhere else drifts the moment a send fails between the two writes. Bounded by
 * `limit`, like every other scan here.
 *
 * A message counts if it was created today **and** it was not definitively refused before the
 * provider was called: `COST_REFUSED` and `INVALID_NUMBER` rows are bookkeeping, not sends. Counting
 * them would let a refused message spend a worker's daily allowance, and a worker whose number was
 * mistyped would burn the allowance of the colleague sharing that typo.
 */
export async function countTodaySends(
  store: MessagingStore,
  now: number,
  limit = 500
): Promise<{ forWorker: (uid: string) => number; forClient: (clientId: string) => number }> {
  const day = dayKey(now);
  const byWorker = new Map<string, number>();
  const byClient = new Map<string, number>();

  const ids = await store.list("sms_messages", limit);
  for (const id of ids) {
    const record = (await store.get(`sms_messages/${id}`)) as (SmsMessageRecord & {
      workerUid?: string;
      clientId?: string;
    }) | null;
    if (!record) continue;
    if (dayKey(record.createdAt) !== day) continue;
    // A refusal is not a send. `unknown` is: the provider may have accepted it.
    if (record.failureKind === "COST_REFUSED" || record.failureKind === "INVALID_NUMBER") continue;
    if (record.workerUid) byWorker.set(record.workerUid, (byWorker.get(record.workerUid) ?? 0) + 1);
    if (record.clientId) byClient.set(record.clientId, (byClient.get(record.clientId) ?? 0) + 1);
  }

  return {
    forWorker: (uid: string) => byWorker.get(uid) ?? 0,
    forClient: (clientId: string) => byClient.get(clientId) ?? 0,
  };
}

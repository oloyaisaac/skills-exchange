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
  webhookDedupeKey,
  type SmsMessageRecord,
  type CostLimits,
} from "./deliveryTracking.js";

// Re-exported so the HTTP handler imports one module, not two, for the helpers it needs.
export { webhookDedupeKey, dayKey };
import type { DeliveryObservation, SmsProvider, SmsReceipt } from "./smsProvider.js";
import { optOutBlocks } from "./optOut.js";

/** The minimum Firestore surface this module needs, so it can be exercised without the Admin SDK. */
export interface MessagingStore {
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
  readonly errorKind?: string;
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
      { kind: "INVALID_NUMBER", reason: "not a Ugandan mobile number", attempts: 0, at: input.now }
    );
    await input.store.set(`sms_messages/${input.message.id}`, record, true);
    return { ok: false, record, refusal: "invalid_number", errorKind: "INVALID_NUMBER" };
  }

  const refusal = costRefusal(
    { ...input.counters, estimatedCostUgx: input.estimatedCostUgx ?? 25 },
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
      { kind: "COST_REFUSED", reason: refusal, attempts: 0, at: input.now }
    );
    await input.store.set(`sms_messages/${input.message.id}`, record, true);
    return { ok: false, record, refusal, errorKind: "COST_REFUSED" };
  }

  const base = {
    id: input.message.id,
    notificationId: input.message.notificationId,
    provider: input.provider.name,
    recipientMasked: maskMsisdn(msisdn),
    purpose: input.message.purpose,
    idempotencyKey: input.message.id,
    createdAt: input.now,
  };

  // Written before the call, so a timeout or a crash leaves a record with status `unknown`.
  await input.store.set(`sms_messages/${input.message.id}`, recordFailed(base, {
    kind: "IN_FLIGHT",
    reason: "send attempted",
    attempts: 1,
    at: input.now,
  }), true);

  try {
    const receipt: SmsReceipt = await input.provider.send({
      to: msisdn,
      message: input.message.body,
      idempotencyKey: input.message.id,
      notificationId: input.message.notificationId,
    });
    const record = recordAccepted(base, receipt);
    await input.store.set(`sms_messages/${input.message.id}`, record, true);

    // Cost is only recorded for a real send. A sandbox receipt costs nothing and must not appear as
    // spend, or the monthly budget would drift every time somebody ran the test suite.
    if (!receipt.sandbox) {
      await recordCost(input.store, record);
    }
    return { ok: true, record };
  } catch (error: unknown) {
    const kind = error instanceof SmsProviderError ? error.kind : "SERVER";
    const reason = error instanceof Error ? error.message : "send failed";
    const record = recordFailed(base, { kind, reason, attempts: 1, at: input.now });
    await input.store.set(`sms_messages/${input.message.id}`, record, true);
    return { ok: false, record, errorKind: kind };
  }
}

/** Fold a message into the daily ledger, keyed by UTC day. */
export async function recordCost(store: MessagingStore, record: SmsMessageRecord): Promise<void> {
  const key = dayKey(record.createdAt);
  const current = (await store.get(`sms_cost_daily/${key}`)) as ReturnType<typeof addToDay> | null;
  await store.set(`sms_cost_daily/${key}`, addToDay(current ?? undefined, record), false);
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
}): Promise<{ readonly applied: boolean; readonly duplicate: boolean }> {
  const fresh = await input.store.create(`sms_webhook_events/${input.eventKey}`, {
    providerMessageId: input.observation.providerMessageId,
    status: input.observation.status,
    receivedAt: input.now,
  });
  if (!fresh) return { applied: false, duplicate: true };

  // Find the message by provider id. Stored as the document id of an index row so this is one read.
  const index = await input.store.get(`sms_provider_index/${input.observation.providerMessageId}`);
  const messageId = index && typeof index.messageId === "string" ? index.messageId : undefined;
  if (!messageId) return { applied: false, duplicate: false };

  const existing = await input.store.get(`sms_messages/${messageId}`);
  if (!existing) return { applied: false, duplicate: false };

  const record = existing as unknown as SmsMessageRecord;
  const next = applyObservation(record, input.observation);
  if (!next) return { applied: false, duplicate: false };

  await input.store.set(`sms_messages/${messageId}`, next as unknown as Record<string, unknown>, false);

  // The ledger. Doing this here, and only after the message write, means a retried handler updates the
  // message idempotently and the day total is derived from a transition that can only happen once.
  const dayPath = `sms_cost_daily/${dayKey(next.createdAt)}`;
  const currentDay = (await input.store.get(dayPath)) as ReturnType<typeof addObservationToDay> | null;
  const updatedDay = addObservationToDay(currentDay ?? undefined, record, next);
  if (updatedDay) {
    await input.store.set(dayPath, updatedDay as unknown as Record<string, unknown>, false);
  }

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
  amountUgx: number
): Promise<void> {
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

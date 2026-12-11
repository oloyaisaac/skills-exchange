import assert from "node:assert/strict";
import test from "node:test";

import { addObservationToDay, addToDay, DEFAULT_COST_LIMITS } from "../lib/messaging/deliveryTracking.js";
import { applyDeliveryObservation, countTodaySends, incrementMonthSpend } from "../lib/messaging/service.js";

/**
 * `service.ts` is the only module that reads and writes Firestore, and it was the one module with no
 * tests — which is how the defect below survived: the Firestore-bound half is exactly where "the code
 * runs" and "the effect is recorded" can differ, and nothing was checking the second.
 *
 * The defect: `applyDeliveryObservation` advanced `sms_messages/{id}` and never touched
 * `sms_cost_daily/{day}`. The admin overview reads `today.delivered` and `today.failed` from that
 * ledger, so it reported **zero delivered, always** — a monitoring view that looks calm and is blind.
 *
 * A minimal in-memory store, because the real one needs the Admin SDK and the behaviour under test is
 * the sequence of reads and writes, not Firestore's semantics.
 */
function memoryStore() {
  const docs = new Map();
  const writes = [];
  return {
    docs,
    writes,
    async get(path) {
      const value = docs.get(path);
      return value ? structuredClone(value) : null;
    },
    async set(path, data, merge = false) {
      writes.push({ op: "set", path, merge });
      docs.set(path, merge ? { ...(docs.get(path) ?? {}), ...structuredClone(data) } : structuredClone(data));
    },
    async increment(path, field, by) {
      writes.push({ op: "increment", path, field });
      const current = docs.get(path) ?? {};
      docs.set(path, { ...current, [field]: (current[field] ?? 0) + by });
    },
    async create(path, data) {
      writes.push({ op: "create", path });
      if (docs.has(path)) return false;
      docs.set(path, structuredClone(data));
      return true;
    },
    async list(collection, limit) {
      // Ids under `collection/`, the way the Admin SDK's bounded read behaves.
      const prefix = `${collection}/`;
      return [...docs.keys()]
        .filter((path) => path.startsWith(prefix) && !path.slice(prefix.length).includes("/"))
        .slice(0, limit)
        .map((path) => path.slice(prefix.length));
    },
  };
}

/** A message as `sendOne` would have written it: accepted, not yet delivered. */
function acceptedMessage(overrides = {}) {
  return {
    id: "msg_1",
    notificationId: "job_1:worker_1:1",
    purpose: "job_alert",
    to: "+256770000000",
    status: "queued",
    segments: 1,
    cost: 25,
    sandbox: false,
    createdAt: Date.UTC(2026, 10, 24, 9, 0, 0),
    updatedAt: Date.UTC(2026, 10, 24, 9, 0, 0),
    providerMessageId: "ugt_abc",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------------------------
// The pure fold
// ---------------------------------------------------------------------------------------------

test("a delivery increments delivered exactly once", () => {
  const previous = acceptedMessage();
  const next = { ...previous, status: "delivered" };
  const day = addObservationToDay(undefined, previous, next);

  assert.ok(day, "a delivered transition must produce a ledger update");
  assert.equal(day.delivered, 1);
  assert.equal(day.failed, 0);
  assert.equal(day.messages, 0, "the message was already counted at send time; this must not count it again");
});

test("a second delivered observation for the same message does not double count", () => {
  const previous = acceptedMessage();
  const delivered = { ...previous, status: "delivered" };
  const day = addObservationToDay(undefined, previous, delivered);
  assert.equal(day.delivered, 1);

  // A duplicate receipt for a message already delivered is a no-op, not another delivery.
  const again = addObservationToDay(day, delivered, delivered);
  assert.equal(again, null, "no transition means no ledger write");
});

test("a failure increments failed, not delivered", () => {
  const previous = acceptedMessage();
  const failed = { ...previous, status: "failed" };
  const day = addObservationToDay(undefined, previous, failed);
  assert.equal(day.failed, 1);
  assert.equal(day.delivered, 0);
});

test("a terminal message cannot be re-counted in the other bucket", () => {
  // `advanceStatus` makes terminal states sticky, so this state should not occur -- but the ledger must
  // not be able to fabricate a delivery if it does.
  const delivered = acceptedMessage({ status: "delivered" });
  const failedView = { ...delivered, status: "failed" };
  const day = addObservationToDay(undefined, delivered, failedView);
  assert.equal(day?.delivered ?? 0, 0);
});

test("an unresolved observation writes nothing", () => {
  const previous = acceptedMessage();
  const next = { ...previous, status: "sent" };
  assert.equal(addObservationToDay(undefined, previous, next), null);
});

test("a cost correction applies the difference, not the whole figure twice", () => {
  const previous = acceptedMessage({ cost: 25, segments: 1 });
  const next = { ...previous, status: "delivered", cost: 50, segments: 2 };
  const day = addObservationToDay(undefined, previous, next);

  assert.equal(day.delivered, 1);
  assert.equal(day.costUgx, 25, "only the 25 UGX difference is new spend");
  assert.equal(day.segments, 1, "only the one extra segment is new");
});

test("a sandbox message never contributes spend", () => {
  const previous = acceptedMessage({ sandbox: true, cost: 0 });
  const next = { ...previous, status: "delivered", cost: 25 };
  const day = addObservationToDay(undefined, previous, next);
  assert.equal(day.costUgx, 0, "a sandbox send is not real spend, whatever the provider reports");
});

test("the ledger totals can never go negative", () => {
  const previous = acceptedMessage({ cost: 50, segments: 2 });
  const next = { ...previous, status: "delivered", cost: 25, segments: 1 };
  const day = addObservationToDay({ day: "2026-11-24", messages: 1, delivered: 0, failed: 0, segments: 0, costUgx: 0, sandboxMessages: 0 }, previous, next);
  assert.ok(day);
  assert.equal(day.costUgx, 0);
  assert.equal(day.segments, 0);
});

test("the send-time fold and the observation fold both key on the same day", () => {
  // A message sent at 23:59 and delivered at 00:01 must not create two day documents, or the funnel
  // splits across the boundary and neither day reconciles.
  const record = acceptedMessage();
  const sent = addToDay(undefined, record);
  assert.equal(sent.messages, 1);
  const delivered = addObservationToDay(sent, record, { ...record, status: "delivered" });
  assert.equal(delivered.day, sent.day);
  assert.equal(delivered.delivered, 1);
});

// ---------------------------------------------------------------------------------------------
// The Firestore-bound half
// ---------------------------------------------------------------------------------------------

test("a webhook advances the message AND the ledger", async () => {
  const store = memoryStore();
  await store.set("sms_messages/msg_1", acceptedMessage(), false);
  await store.set("sms_provider_index/ugt_abc", { messageId: "msg_1" }, false);

  const result = await applyDeliveryObservation({
    store,
    observation: {
      providerMessageId: "ugt_abc",
      status: "delivered",
      occurredAt: Date.UTC(2026, 10, 24, 9, 0, 30),
      eventId: "evt_1",
    },
    eventKey: "evt_evt_1",
    now: Date.UTC(2026, 10, 24, 9, 0, 31),
  });

  assert.equal(result.applied, true);
  assert.equal(store.docs.get("sms_messages/msg_1").status, "delivered");

  const ledger = store.docs.get("sms_cost_daily/2026-11-24");
  assert.ok(ledger, "THE DEFECT: the ledger must be written, not only the message");
  assert.equal(ledger.delivered, 1, "the admin overview reads this field");
});

test("a duplicate webhook changes nothing twice", async () => {
  const store = memoryStore();
  await store.set("sms_messages/msg_1", acceptedMessage(), false);
  await store.set("sms_provider_index/ugt_abc", { messageId: "msg_1" }, false);

  const args = {
    store,
    observation: {
      providerMessageId: "ugt_abc",
      status: "delivered",
      occurredAt: Date.UTC(2026, 10, 24, 9, 0, 30),
      eventId: "evt_1",
    },
    eventKey: "evt_evt_1",
    now: Date.UTC(2026, 10, 24, 9, 0, 31),
  };

  const first = await applyDeliveryObservation(args);
  const second = await applyDeliveryObservation(args);

  assert.equal(first.applied, true);
  assert.equal(second.duplicate, true, "the event key is the idempotency guard");
  assert.equal(store.docs.get("sms_cost_daily/2026-11-24").delivered, 1, "still one delivery");
});

test("a webhook for an unknown message records no ledger entry", async () => {
  const store = memoryStore();
  const result = await applyDeliveryObservation({
    store,
    observation: { providerMessageId: "ugt_missing", status: "delivered", occurredAt: 1, eventId: "e" },
    eventKey: "evt_e",
    now: 2,
  });
  assert.equal(result.applied, false);
  assert.equal(store.docs.has("sms_cost_daily/2026-11-24"), false);
});

test("a webhook that would not change the message does not touch the ledger", async () => {
  const store = memoryStore();
  await store.set("sms_messages/msg_1", acceptedMessage({ status: "delivered" }), false);
  await store.set("sms_provider_index/ugt_abc", { messageId: "msg_1" }, false);

  const before = store.writes.length;
  const result = await applyDeliveryObservation({
    store,
    observation: { providerMessageId: "ugt_abc", status: "delivered", occurredAt: 5, eventId: "e" },
    eventKey: "evt_e",
    now: 6,
  });

  assert.equal(result.applied, false);
  const after = store.writes.slice(before).filter((w) => w.path.startsWith("sms_cost_daily/"));
  assert.equal(after.length, 0, "an unchanged message must not rewrite the day");
});

// ---------------------------------------------------------------------------------------------
// The honest funnel
// ---------------------------------------------------------------------------------------------

test("the funnel refuses to count an accepted message as reached", async () => {
  const { readDeliveryFunnel } = await import("../lib/messaging/service.js");
  const store = memoryStore();
  store.docs.set("sms_messages/a", acceptedMessage({ id: "a", status: "queued" }));
  store.docs.set("sms_messages/b", acceptedMessage({ id: "b", status: "sent" }));
  store.docs.set("sms_messages/c", acceptedMessage({ id: "c", status: "delivered" }));
  store.docs.set("sms_messages/d", acceptedMessage({ id: "d", status: "failed" }));
  store.docs.set("sms_messages/e", acceptedMessage({ id: "e", status: "unknown" }));
  store.list = async () => ["a", "b", "c", "d", "e"];

  const funnel = await readDeliveryFunnel({ store });

  assert.equal(funnel.reached, 1, "only the delivered message reached a handset");
  assert.equal(funnel.failed, 1);
  assert.equal(funnel.pending, 2, "queued and sent are not outcomes");
  assert.equal(funnel.unknown, 1, "an unresolved message is its own bucket, not a silent pass");
  assert.equal(funnel.examined, 5);
});

test("the funnel examines only what it was given", async () => {
  const { readDeliveryFunnel } = await import("../lib/messaging/service.js");
  const store = memoryStore();
  let asked = null;
  store.list = async (collection, limit) => {
    asked = { collection, limit };
    return [];
  };
  const funnel = await readDeliveryFunnel({ store, limit: 25 });
  assert.deepEqual(asked, { collection: "sms_messages", limit: 25 }, "the bound must reach Firestore, not be applied after");
  assert.equal(funnel.examined, 0);
});

// ---------------------------------------------------------------------------------------------
// The receipt-before-index race (MSG-011)
// ---------------------------------------------------------------------------------------------

test("a receipt that arrives before the message is indexed is NOT consumed", async () => {
  // REGRESSION, and the reason the ordering in `applyDeliveryObservation` is load-bearing.
  //
  // The first version wrote the `sms_webhook_events` row FIRST and then looked for the index. A receipt
  // arriving before the send's own `indexProviderMessage` call therefore wrote the row, found nothing,
  // and returned `{applied: false}` -- while the handler answered 200. The event was consumed with no
  // effect and the provider never retried. A delivery lost permanently, with a green webhook.
  const store = memoryStore();
  // Deliberately no `sms_provider_index` row: this is the in-flight case.
  const first = await applyDeliveryObservation({
    store,
    observation: { providerMessageId: "ugt_early", status: "delivered", occurredAt: 10, eventId: "evt_early" },
    eventKey: "evt_evt_early",
    now: 11,
  });

  assert.equal(first.applied, false);
  assert.equal(first.notYetIndexed, true, "the caller must be told this is retryable");
  assert.equal(
    store.docs.has("sms_webhook_events/evt_evt_early"),
    false,
    "THE DEFECT: the event row must not be written before there is something to apply it to"
  );

  // The send finishes its bookkeeping a moment later.
  await store.set("sms_messages/msg_early", acceptedMessage({ id: "msg_early", providerMessageId: "ugt_early" }), false);
  await store.set("sms_provider_index/ugt_early", { messageId: "msg_early" }, false);

  const retry = await applyDeliveryObservation({
    store,
    observation: { providerMessageId: "ugt_early", status: "delivered", occurredAt: 10, eventId: "evt_early" },
    eventKey: "evt_evt_early",
    now: 12,
  });

  assert.equal(retry.applied, true, "the retried receipt must now take effect");
  assert.equal(store.docs.get("sms_messages/msg_early").status, "delivered");
  assert.equal(store.docs.get("sms_cost_daily/2026-11-24").delivered, 1);
});

test("retrying the early receipt repeatedly still applies exactly once", async () => {
  // A provider retry loop is the expected reaction to the 503. When the index appears, one of those
  // retries applies and the rest are duplicates -- not two deliveries.
  const store = memoryStore();
  const observation = { providerMessageId: "ugt_x", status: "delivered", occurredAt: 10, eventId: "evt_x" };
  const args = { store, observation, eventKey: "evt_evt_x", now: 11 };

  for (let i = 0; i < 3; i += 1) {
    const r = await applyDeliveryObservation(args);
    assert.equal(r.notYetIndexed, true);
  }

  await store.set("sms_messages/msg_x", acceptedMessage({ id: "msg_x", providerMessageId: "ugt_x" }), false);
  await store.set("sms_provider_index/ugt_x", { messageId: "msg_x" }, false);

  const results = [];
  for (let i = 0; i < 3; i += 1) results.push(await applyDeliveryObservation(args));

  assert.equal(results[0].applied, true);
  assert.equal(results[1].duplicate, true);
  assert.equal(results[2].duplicate, true);
  assert.equal(store.docs.get("sms_cost_daily/2026-11-24").delivered, 1);
});

test("an observation that changes nothing does not consume its event key", async () => {
  // A redundant receipt (same status, same cost) carries no new state. Writing its event row would make
  // that key unusable later, and would inflate the dedupe collection for no benefit.
  const store = memoryStore();
  await store.set("sms_messages/msg_s", acceptedMessage({ id: "msg_s", status: "sent", providerMessageId: "ugt_s" }), false);
  await store.set("sms_provider_index/ugt_s", { messageId: "msg_s" }, false);

  const r = await applyDeliveryObservation({
    store,
    observation: { providerMessageId: "ugt_s", status: "sent", occurredAt: 20, eventId: "evt_s" },
    eventKey: "evt_evt_s",
    now: 21,
  });

  assert.equal(r.applied, false);
  assert.equal(r.duplicate, false, "nothing was handled before, so this is not a duplicate");
  assert.equal(store.docs.has("sms_webhook_events/evt_evt_s"), false);
});

// ---------------------------------------------------------------------------------------------
// The index is a property of a successful send, not a caller's responsibility (MSG-011)
// ---------------------------------------------------------------------------------------------

test("a successful send indexes its provider message id without the caller doing it", async () => {
  // Three call sites used to write this index themselves, in the right order, by convention. A fourth
  // caller would not have known, and the failure mode is silent: the message is delivered, the receipt
  // arrives, the index is missing, and the receipt is retried forever or dropped.
  const { sendOne } = await import("../lib/messaging/service.js");
  const store = memoryStore();
  const provider = {
    name: "ugatext",
    sandbox: false,
    async send() {
      return {
        providerMessageId: "ugt_indexed",
        status: "queued",
        acceptedAt: Date.UTC(2026, 10, 24, 9, 0, 0),
        segments: 1,
        cost: 25,
        currency: "UGX",
        sandbox: false,
      };
    },
    async status() { return null; },
    async balance() { return null; },
  };

  const limits = {
    monthlyBudgetUgx: 300000,
    minWalletBalanceUgx: 5000,
    maxSmsPerWorkerPerDay: 4,
    maxSmsPerJob: 60,
    maxSmsPerClientPerDay: 200,
    maxSmsPerDay: 1000,
  };
  const counters = { monthSpendUgx: 0, todayCount: 0, workerTodayCount: 0, clientTodayCount: 0, jobCount: 0 };

  const outcome = await sendOne({
    store,
    provider,
    limits,
    counters,
    message: {
      id: "msg_auto",
      notificationId: "job_1:worker_1:1",
      purpose: "job_alert",
      to: "+256770000000",
      body: "Skills Exchange: new Plumbing job near Kawempe.",
    },
    now: Date.UTC(2026, 10, 24, 9, 0, 0),
  });

  assert.equal(outcome.ok, true);
  const index = store.docs.get("sms_provider_index/ugt_indexed");
  assert.equal(index?.messageId, "msg_auto", "sendOne must leave an index row pointing at the message");
  assert.ok(typeof index.indexedAt === "number", "and stamp it, so a stale index is diagnosable");
});

// ---------------------------------------------------------------------------------------------
// The wording guard is applied to the text that is actually sent (MSG-013)
// ---------------------------------------------------------------------------------------------

async function attemptSend(body) {
  const { sendOne } = await import("../lib/messaging/service.js");
  const store = memoryStore();
  let called = 0;
  const provider = {
    name: "ugatext",
    sandbox: false,
    async send() {
      called += 1;
      return {
        providerMessageId: "ugt_never",
        status: "queued",
        acceptedAt: 1,
        segments: 1,
        cost: 25,
        currency: "UGX",
        sandbox: false,
      };
    },
    async status() { return null; },
    async balance() { return null; },
  };
  const outcome = await sendOne({
    store,
    provider,
    limits: {
      monthlyBudgetUgx: 300000,
      minWalletBalanceUgx: 5000,
      maxSmsPerWorkerPerDay: 4,
      maxSmsPerJob: 60,
      maxSmsPerClientPerDay: 200,
      maxSmsPerDay: 1000,
    },
    counters: { monthSpendUgx: 0, todayCount: 0, workerTodayCount: 0, clientTodayCount: 0, jobCount: 0 },
    message: { id: "msg_w", notificationId: "job_1:w:1", purpose: "job_alert", to: "+256770000000", body },
    now: Date.UTC(2026, 10, 24, 9, 0, 0),
  });
  return { outcome, called, store };
}

test("a message carrying a phone number is refused and never reaches the provider", async () => {
  // The guard existed and passed its own tests, but was never called on a send. A template edit adding
  // a callback number would have shipped clean through every test in the repository.
  const { outcome, called, store } = await attemptSend(
    "Skills Exchange: call the client on 0771234567 about the Plumbing job."
  );
  assert.equal(called, 0, "the provider must not be called at all");
  assert.equal(outcome.ok, false);
  assert.equal(outcome.errorKind, "UNSAFE_CONTENT");
  const record = store.docs.get("sms_messages/msg_w");
  assert.equal(record.status, "failed");
  assert.match(record.failureReason, /contains_phone_number/);
  assert.equal(record.failureKind, "UNSAFE_CONTENT");
});

test("a message promising the job is refused", async () => {
  const { outcome, called } = await attemptSend(
    "Skills Exchange: you have been selected for the Plumbing job in Kawempe."
  );
  assert.equal(called, 0);
  assert.equal(outcome.errorKind, "UNSAFE_CONTENT");
});

test("a message carrying a street address or a National ID is refused", async () => {
  for (const body of [
    "Skills Exchange: Plumbing job at Plot 14, Kawempe.",
    "Skills Exchange: verify NIN CM90012345678AB for the Plumbing job.",
  ]) {
    const { called, outcome } = await attemptSend(body);
    assert.equal(called, 0, `must refuse: ${body}`);
    assert.equal(outcome.errorKind, "UNSAFE_CONTENT");
  }
});

test("a two-segment message is refused before it can be billed twice", async () => {
  const { called, outcome } = await attemptSend(`Skills Exchange: ${"x".repeat(200)}`);
  assert.equal(called, 0);
  assert.equal(outcome.errorKind, "UNSAFE_CONTENT");
});

test("the refusal does not record the body it refused", async () => {
  // A guard that logs what it blocked turns the log into the leak.
  const { store } = await attemptSend("Skills Exchange: call 0771234567 about the Plumbing job.");
  const serialised = JSON.stringify(store.docs.get("sms_messages/msg_w"));
  assert.equal(serialised.includes("0771234567"), false, "the phone number must not be persisted");
});

test("the real job-alert message still sends", async () => {
  // The guard is worthless if it blocks the message the product actually sends.
  const { outcome, called } = await attemptSend(
    "Skills Exchange: new Plumbing job near Kawempe. You may be considered. Open: https://skills-exchange.app/j/Er5JcMinPDsR5lY2"
  );
  assert.equal(called, 1, "the approved message must go through");
  assert.equal(outcome.ok, true);
});


// ---------------------------------------------------------------------------------------------
// MSG-026: two ledgers, one rule -- and they disagreed
// ---------------------------------------------------------------------------------------------
//
// `addToDay` guards sandbox explicitly: `costUgx: base.costUgx + (record.sandbox ? 0 : record.cost)`,
// pinned by the test above. `readSpend`'s MONTHLY figure did not -- it was passed `record.cost`
// unconditionally at both send sites. The provider knows a send is free (it checks `receipt.sandbox
// || UGATEXT_SANDBOX_NUMBERS.has(to)`) but only logs the fact; the receipt comes back with whatever
// `cost_ugx` the response carried.
//
// So a sandbox send to one of the documented free numbers that reports `cost_ugx` counted against
// `monthlyBudgetUgx`, and `costRefusal` would eventually refuse REAL job alerts because a test run
// had spent a budget that was never spent.

test("a sandbox send never increments the monthly spend", async () => {
  const store = memoryStore();
  await incrementMonthSpend(store, Date.UTC(2026, 10, 24), 25, true);

  const increments = store.writes.filter((w) => w.op === "increment");
  assert.equal(increments.length, 0, "a sandbox send must not touch the month ledger at all");
});

test("a live send still increments the monthly spend", async () => {
  // The guard must not be so eager that it stops counting real money.
  const store = memoryStore();
  await incrementMonthSpend(store, Date.UTC(2026, 10, 24), 25, false);

  const increments = store.writes.filter((w) => w.op === "increment");
  assert.equal(increments.length, 1);
  assert.equal(store.docs.get("sms_cost_month/2026-11").costUgx, 25);
});

test("a zero-cost live send writes nothing, as before", async () => {
  const store = memoryStore();
  await incrementMonthSpend(store, Date.UTC(2026, 10, 24), 0, false);
  assert.equal(store.writes.filter((w) => w.op === "increment").length, 0);
});

/** One `sendOne` call with the counters under test, and a flag saying whether the provider was hit. */
async function sendWithCounters(overrides) {
  const { sendOne } = await import("../lib/messaging/service.js");
  const store = memoryStore();
  let hit = false;
  const provider = {
    name: "ugatext",
    sandbox: false,
    async send() {
      hit = true;
      return {
        providerMessageId: "ugt_cap",
        status: "queued",
        acceptedAt: Date.UTC(2026, 10, 24, 9, 0, 0),
        segments: 1,
        cost: 25,
        currency: "UGX",
        sandbox: false,
      };
    },
    async status() { return null; },
    async balance() { return null; },
  };

  const outcome = await sendOne({
    store,
    provider,
    limits: DEFAULT_COST_LIMITS,
    counters: {
      monthSpendUgx: 0,
      todayCount: 0,
      workerTodayCount: 0,
      clientTodayCount: 0,
      jobCount: 0,
      ...overrides,
    },
    message: { id: "msg_cap", notificationId: "msg_cap", purpose: "job_alert", to: "+256770000000", body: "You have a job." },
    now: Date.UTC(2026, 10, 24, 9, 0, 0),
  });
  return { outcome, called: () => hit, store };
}

// ---------------------------------------------------------------------------------------------
// MSG-027: two documented caps were wired to a hardcoded zero
// ---------------------------------------------------------------------------------------------
//
// `costRefusal` implements `worker_cap` and `client_cap` and has tests for both. At BOTH production
// call sites the numbers it receives were `workerTodayCount: 0, clientTodayCount: 0` -- literals. A
// cap fed a constant zero never fires, so `maxSmsPerWorkerPerDay` (default 4) and
// `maxSmsPerClientPerDay` (default 200) could not stop anything.
//
// docs/qa/UGATEXT_COMPLETION_REPORT.md advertises exactly these: "monthly budget, daily counts,
// per-worker and per-client caps, COST_REFUSED before any send". Two of the five were decorative.
//
// The 4th send to one worker in one day must be refused, and a message for a DIFFERENT worker must
// not be -- the count is per recipient, not per platform.

test("a worker's day count is counted from the messages that were actually sent", async () => {
  const store = memoryStore();
  const today = Date.UTC(2026, 10, 24, 9, 0, 0);
  const yesterday = Date.UTC(2026, 10, 23, 9, 0, 0);

  await store.set("sms_messages/a", {
    id: "a", recipientMasked: "x", status: "sent", purpose: "job_alert",
    createdAt: today, workerUid: "w1", jobId: "job_1",
  });
  await store.set("sms_messages/b", {
    id: "b", recipientMasked: "x", status: "queued", purpose: "job_alert",
    createdAt: today, workerUid: "w1", jobId: "job_2",
  });
  await store.set("sms_messages/c", {
    id: "c", recipientMasked: "y", status: "sent", purpose: "job_alert",
    createdAt: today, workerUid: "w2", jobId: "job_3",
  });
  // A message from yesterday must not count against today's cap.
  await store.set("sms_messages/d", {
    id: "d", recipientMasked: "x", status: "delivered", purpose: "job_alert",
    createdAt: yesterday, workerUid: "w1", jobId: "job_4",
  });

  const counts = await countTodaySends(store, today);

  assert.equal(counts.forWorker("w1"), 2, "two sends today for w1, not three (yesterday excluded)");
  assert.equal(counts.forWorker("w2"), 1);
  assert.equal(counts.forWorker("w3"), 0, "a worker with no sends counts zero, not undefined");
});

test("a send beyond the per-worker cap is refused before the provider is called", async () => {
  // End to end through `sendOne`, so this proves the cap BINDS rather than that a predicate works.
  // `costRefusal` has had a `worker_cap` test all along -- the defect was that production fed it a
  // hardcoded 0, so the passing test proved nothing about behaviour.
  const { outcome, called } = await sendWithCounters({
    workerTodayCount: DEFAULT_COST_LIMITS.maxSmsPerWorkerPerDay,
  });

  assert.equal(outcome.ok, false);
  assert.equal(outcome.refusal, "worker_cap", "the 5th send to one worker in a day is refused");
  assert.equal(called(), false, "and no money is spent proving it");
});

test("a send beyond the per-client cap is refused before the provider is called", async () => {
  const { outcome, called } = await sendWithCounters({
    clientTodayCount: DEFAULT_COST_LIMITS.maxSmsPerClientPerDay,
  });

  assert.equal(outcome.ok, false);
  assert.equal(outcome.refusal, "client_cap");
  assert.equal(called(), false);
});

test("a send within every cap still goes out", async () => {
  // The caps must not be so eager that ordinary traffic stops.
  const { outcome, called } = await sendWithCounters({
    workerTodayCount: DEFAULT_COST_LIMITS.maxSmsPerWorkerPerDay - 1,
    clientTodayCount: 0,
  });

  assert.equal(outcome.ok, true);
  assert.equal(called(), true);
});


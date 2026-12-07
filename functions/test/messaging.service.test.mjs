import assert from "node:assert/strict";
import test from "node:test";

import { addObservationToDay, addToDay } from "../lib/messaging/deliveryTracking.js";
import { applyDeliveryObservation } from "../lib/messaging/service.js";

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

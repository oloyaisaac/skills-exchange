import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_QUEUE_POLICY,
  afterAttempt,
  backoffFor,
  createQueuedEvent,
  eventIdFor,
  isDue,
  needsAttention,
  summariseHealth,
} from "../lib/eventQueue.js";

const NOW = 1_700_000_000_000;

function fresh(overrides = {}) {
  return {
    ...createQueuedEvent({
      source: "PAYMENT_WEBHOOK",
      providerRef: "TXN-12345",
      eventType: "COLLECTION_SUCCESS",
      now: NOW,
    }),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------------------------
// Duplicate prevention -- the property that stops a retry from paying twice.
// ---------------------------------------------------------------------------------------------

test("REQ-42: the same provider event always produces the same id", () => {
  // This is the whole idempotency guarantee: without it, "have I already seen this?" has no answer, and a
  // provider that re-posts gets a second payment applied.
  const a = eventIdFor("PAYMENT_WEBHOOK", "TXN-12345", "COLLECTION_SUCCESS");
  const b = eventIdFor("PAYMENT_WEBHOOK", "TXN-12345", "COLLECTION_SUCCESS");
  assert.equal(a, b);
  assert.match(a, /^evt_[0-9a-f]{8}$/);
});

test("REQ-42: different events do not collide", () => {
  const base = eventIdFor("PAYMENT_WEBHOOK", "TXN-12345", "COLLECTION_SUCCESS");
  assert.notEqual(base, eventIdFor("PAYMENT_WEBHOOK", "TXN-99999", "COLLECTION_SUCCESS"));
  assert.notEqual(base, eventIdFor("PAYMENT_WEBHOOK", "TXN-12345", "COLLECTION_FAILED"));
  assert.notEqual(base, eventIdFor("SMS_DELIVERY", "TXN-12345", "COLLECTION_SUCCESS"));
});

test("REQ-42: several events about ONE transaction are kept distinct", () => {
  // A provider legitimately sends authorised, settled and reversed about the same reference. Collapsing
  // them would lose a real state change -- and a reversal is not a detail.
  const authorised = eventIdFor("PAYMENT_WEBHOOK", "TXN-1", "AUTHORISED");
  const settled = eventIdFor("PAYMENT_WEBHOOK", "TXN-1", "SETTLED");
  const reversed = eventIdFor("PAYMENT_WEBHOOK", "TXN-1", "REVERSED");
  assert.equal(new Set([authorised, settled, reversed]).size, 3);
});

// ---------------------------------------------------------------------------------------------
// Nothing is lost.
// ---------------------------------------------------------------------------------------------

test("REQ-42: a new event is due immediately, so the common case is not delayed", () => {
  const event = fresh();
  assert.equal(event.status, "PENDING");
  assert.equal(event.nextAttemptAt, NOW);
  assert.equal(isDue(event, NOW), true);
});

test("REQ-42: a failed attempt is retained and rescheduled, never dropped", () => {
  // The critical payment example from the brief: a valid webhook arrives during an outage. It must be
  // retained until handled.
  const event = fresh();
  const after = afterAttempt(event, { ok: false, error: "503 from upstream" }, NOW + 1000);
  assert.equal(after.status, "PENDING", "a transient failure must not lose the event");
  assert.equal(after.attempts, 1);
  assert.ok(after.nextAttemptAt > NOW + 1000);
  assert.equal(after.lastError, "503 from upstream");
});

test("REQ-42: retries are spaced out, and each waits longer than the last", () => {
  let event = fresh();
  let clock = NOW;
  const gaps = [];
  for (let i = 0; i < 4; i += 1) {
    event = afterAttempt(event, { ok: false, error: "boom" }, clock);
    gaps.push(event.nextAttemptAt - clock);
    clock = event.nextAttemptAt;
  }
  assert.equal(gaps.length, 4);
  for (let i = 1; i < gaps.length; i += 1) {
    assert.ok(gaps[i] > gaps[i - 1], `attempt ${i + 1} (${gaps[i]}) must wait longer than ${gaps[i - 1]}`);
  }
});

test("REQ-42: backoff is capped, so a long outage does not schedule a retry for next year", () => {
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const delay = backoffFor(attempt, "evt_deadbeef");
    assert.ok(delay <= DEFAULT_QUEUE_POLICY.maxDelayMs, `attempt ${attempt} exceeded the cap at ${delay}`);
  }
});

test("REQ-42: jitter is reproducible from the event id, and actually varies", () => {
  // Deterministic jitter is a deliberate choice: an unexplainable retry timestamp is an unanswerable audit
  // question. It still spreads a herd because different events hash differently.
  assert.equal(backoffFor(3, "evt_aaaa1111"), backoffFor(3, "evt_aaaa1111"));
  const spread = new Set(["evt_aaaa1111", "evt_bbbb2222", "evt_cccc3333", "evt_dddd4444"].map((id) => backoffFor(3, id)));
  assert.ok(spread.size > 1, "different events should not all retry at the same instant");
});

test("REQ-42: exhaustion moves the event to the dead-letter queue with its error", () => {
  let event = fresh();
  let clock = NOW;
  for (let i = 0; i < DEFAULT_QUEUE_POLICY.maxAttempts; i += 1) {
    event = afterAttempt(event, { ok: false, error: "still failing" }, clock);
    clock = event.nextAttemptAt || clock + 1000;
  }
  assert.equal(event.status, "DEAD_LETTER", "giving up must be a recorded outcome, not a silent drop");
  assert.equal(event.attempts, DEFAULT_QUEUE_POLICY.maxAttempts);
  assert.equal(event.nextAttemptAt, 0, "a dead-lettered event is not retried automatically");
  assert.equal(event.lastError, "still failing");
});

test("REQ-42: a dead-lettered event is never silently retried", () => {
  const dead = fresh({ status: "DEAD_LETTER", nextAttemptAt: 0 });
  assert.equal(isDue(dead, NOW + 10_000_000), false);
});

test("REQ-42: success is recorded and stops further work", () => {
  const event = afterAttempt(fresh(), { ok: true }, NOW + 500);
  assert.equal(event.status, "DONE");
  assert.equal(event.nextAttemptAt, 0);
  assert.equal(isDue(event, NOW + 10_000_000), false);
});

test("REQ-42: a captured error is length-capped, so a queue row never becomes a body dump", () => {
  const huge = "x".repeat(5000);
  const event = afterAttempt(fresh(), { ok: false, error: huge }, NOW);
  assert.equal(event.lastError.length, 500);
});

// ---------------------------------------------------------------------------------------------
// Monitoring.
// ---------------------------------------------------------------------------------------------

test("REQ-42: health reports the AGE of the oldest pending event, not just a count", () => {
  // A count of 3 looks fine whether the events arrived a second ago or are three days stuck.
  const events = [
    fresh({ firstSeenAt: NOW - 60 * 60_000 }),
    fresh({ eventId: "evt_2", firstSeenAt: NOW - 60_000 }),
  ];
  const health = summariseHealth("PAYMENT_WEBHOOK", events, NOW);
  assert.equal(health.pending, 2);
  assert.equal(health.oldestPendingMinutes, 60);
});

test("REQ-42: a dead-letter event pages an operator", () => {
  const health = summariseHealth("PAYMENT_WEBHOOK", [fresh({ status: "DEAD_LETTER" })], NOW);
  const attention = needsAttention(health);
  assert.equal(attention.page, true);
  assert.match(attention.reason, /could not be processed/i);
});

test("REQ-42: a stuck queue pages BEFORE its retry budget runs out", () => {
  // The point of watching the oldest event: it gives somebody time to act before the events become losses.
  const health = summariseHealth(
    "PAYMENT_WEBHOOK",
    [fresh({ firstSeenAt: NOW - 20 * 60_000 })],
    NOW
  );
  const attention = needsAttention(health);
  assert.equal(attention.page, true);
  assert.match(attention.reason, /20 minutes/);
});

test("REQ-42: a healthy queue does not page anybody", () => {
  const health = summariseHealth("PAYMENT_WEBHOOK", [fresh({ firstSeenAt: NOW - 60_000 })], NOW);
  assert.equal(needsAttention(health).page, false);
});

test("REQ-42: an empty queue is healthy and reports zero age, not a negative", () => {
  const health = summariseHealth("NOTIFICATION", [], NOW);
  assert.deepEqual(health, {
    source: "NOTIFICATION",
    pending: 0,
    deadLettered: 0,
    oldestPendingMinutes: 0,
  });
  assert.equal(needsAttention(health).page, false);
});

test("REQ-42: dead letters are counted per source, so triage does not start from scratch", () => {
  // "Nine payment events are stuck" and "nine notification events are stuck" are different incidents.
  const payment = summariseHealth(
    "PAYMENT_WEBHOOK",
    [fresh({ status: "DEAD_LETTER" }), fresh({ status: "DEAD_LETTER", eventId: "evt_x" })],
    NOW
  );
  const notification = summariseHealth("NOTIFICATION", [], NOW);
  assert.equal(payment.deadLettered, 2);
  assert.equal(notification.deadLettered, 0);
});

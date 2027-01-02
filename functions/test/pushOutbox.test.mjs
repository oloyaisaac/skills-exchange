import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore } from "./support/fakeFirestore.mjs";
import {
  pushDeadlineAt,
  pushOutboxId,
  shouldRetryPush,
  pushAttemptPatch,
  PUSH_MAX_ATTEMPTS,
  PUSH_RETRY_BACKOFF_MS,
  PUSH_TTL_MS,
  recordPushAttempt,
  sweepPushOutbox,
  PUSH_OUTBOX_COLLECTION,
} from "../lib/pushOutbox.js";

const NOW = 1_000_000;
const record = (over = {}) => ({
  attempts: 1,
  deadlineAt: NOW + 60_000,
  nextAttemptAt: NOW,
  ...over,
});

test("FULL-028: the record lives exactly as long as the notification itself", () => {
  // An offer with its own expiry keeps that expiry, never the full cap.
  assert.equal(pushDeadlineAt(NOW, { expiresAt: String(NOW + 20_000) }), NOW + 20_000);
  // A notification without an expiry is capped at the same 60 minutes as the push envelope.
  assert.equal(pushDeadlineAt(NOW, {}), NOW + PUSH_TTL_MS);
  assert.equal(pushDeadlineAt(NOW, { expiresAt: String(NOW + 10 * PUSH_TTL_MS) }), NOW + PUSH_TTL_MS);
  // A past or malformed expiry is not a licence to keep retrying.
  assert.equal(pushDeadlineAt(NOW, { expiresAt: String(NOW - 1) }), NOW);
  assert.equal(pushDeadlineAt(NOW, { expiresAt: "not-a-number" }), NOW + PUSH_TTL_MS);
});

test("FULL-028: one notification is one record, and a different notification is a different one", () => {
  const base = { uid: "account_a", title: "New service request", body: "Open the app", data: { jobId: "job_1" } };
  const same = { ...base, data: { jobId: "job_1" } };
  assert.equal(pushOutboxId(base), pushOutboxId(same), "a retry of the same notification must update, not duplicate");
  assert.notEqual(pushOutboxId(base), pushOutboxId({ ...base, data: { jobId: "job_2" } }));
  assert.notEqual(pushOutboxId(base), pushOutboxId({ ...base, uid: "account_b" }), "another account is another record");
  assert.notEqual(pushOutboxId(base), pushOutboxId({ ...base, title: "Service request update" }));
  assert.match(pushOutboxId(base), /^[0-9a-f]{32}$/);
  // Field order in `data` must not change the identity.
  assert.equal(
    pushOutboxId({ ...base, data: { a: "1", b: "2" } }),
    pushOutboxId({ ...base, data: { b: "2", a: "1" } })
  );
});

test("FULL-028: retry is allowed only before the deadline, before the attempt budget and after the backoff", () => {
  assert.equal(shouldRetryPush(record({ nextAttemptAt: NOW }), NOW), true);
  assert.equal(shouldRetryPush(record({ nextAttemptAt: NOW + 1 }), NOW), false, "the backoff is real, not a spin loop");
  assert.equal(shouldRetryPush(record({ attempts: PUSH_MAX_ATTEMPTS }), NOW), false, "no infinite retry");
  assert.equal(shouldRetryPush(record({ attempts: PUSH_MAX_ATTEMPTS + 1 }), NOW), false);
  assert.equal(shouldRetryPush(record({ deadlineAt: NOW }), NOW), false, "an expired notification is never retried");
  assert.equal(shouldRetryPush(record({ deadlineAt: NOW - 1 }), NOW), false);
  assert.equal(shouldRetryPush(record({ attempts: Number.NaN }), NOW), false, "malformed state fails closed");
  assert.equal(shouldRetryPush(record({ deadlineAt: "later" }), NOW), false);
});

test("FULL-028: an attempt advances the record truthfully and parks an exhausted one until it expires", () => {
  const first = pushAttemptPatch(record({ attempts: 0, deadlineAt: NOW + 10 * 60_000 }), "rejected", NOW);
  assert.equal(first.attempts, 1);
  assert.equal(first.lastOutcome, "rejected");
  assert.equal(first.lastAttemptAt, NOW);
  assert.equal(first.nextAttemptAt, NOW + PUSH_RETRY_BACKOFF_MS);

  const last = pushAttemptPatch(record({ attempts: PUSH_MAX_ATTEMPTS - 1, deadlineAt: NOW + 60_000 }), "failed", NOW);
  assert.equal(last.attempts, PUSH_MAX_ATTEMPTS);
  assert.equal(last.nextAttemptAt, NOW + 60_000, "an exhausted record is parked at its deadline, then swept");
  assert.equal(shouldRetryPush({ ...record(), attempts: last.attempts, nextAttemptAt: last.nextAttemptAt }, NOW), false);

  // A backoff that would land past the deadline is clamped, so the record cannot outlive the notice.
  const clamped = pushAttemptPatch(record({ attempts: 0, deadlineAt: NOW + 1000 }), "no_token", NOW);
  assert.equal(clamped.nextAttemptAt, NOW + 1000);
});

const NOTIFICATION = {
  uid: "account_a",
  title: "New service request",
  body: "Someone needs a plumber",
  data: { jobId: "job_1" },
};

const fake = seed => new FakeFirestore(seed);

test("FULL-028: an accepted push leaves no durable record behind", async () => {
  const store = fake();
  const result = await recordPushAttempt(store, { ...NOTIFICATION, outcome: "accepted", now: NOW });
  assert.equal(result.recorded, false);
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).size, 0);
});

test("FULL-028: a push nobody accepted is recorded once, and a retry updates the same row", async () => {
  const store = fake();
  const first = await recordPushAttempt(store, { ...NOTIFICATION, outcome: "no_token", now: NOW });
  assert.equal(first.recorded, true);
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).size, 1);
  const row = store.rows(PUSH_OUTBOX_COLLECTION).get(first.id);
  assert.equal(row.uid, "account_a");
  assert.equal(row.attempts, 1);
  assert.equal(row.lastOutcome, "no_token");
  assert.equal(row.nextAttemptAt, NOW + PUSH_RETRY_BACKOFF_MS);

  await recordPushAttempt(store, { ...NOTIFICATION, outcome: "rejected", now: NOW + 1000 });
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).size, 1, "a repeated send of one notification is one record");
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).get(first.id).lastOutcome, "rejected");
});

test("FULL-028: the sweep retries only what is due, then stops at the attempt budget", async () => {
  const store = fake();
  const delivered = [];
  const deliver = async record => {
    delivered.push(record);
    return "rejected";
  };
  const id = (await recordPushAttempt(store, { ...NOTIFICATION, outcome: "rejected", now: NOW })).id;

  // Inside the backoff the query does not even return the record: nothing is retried, nothing is
  // scanned, and the record is untouched.
  assert.deepEqual(await sweepPushOutbox(store, deliver, NOW + 1000), {
    scanned: 0, retried: 0, delivered: 0, expired: 0, skipped: 0, transportFailures: 0,
  });
  assert.equal(delivered.length, 0);

  // Due: one attempt, one recorded outcome.
  const firstSweep = await sweepPushOutbox(store, deliver, NOW + PUSH_RETRY_BACKOFF_MS);
  assert.equal(firstSweep.retried, 1);
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).get(id).attempts, 2);
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).get(id).lastOutcome, "rejected");

  // Keep failing until the budget is spent; the record is then parked at its deadline and never
  // retried again, so a dead notification cannot be retried forever.
  let sweeps = 0;
  for (let now = NOW + PUSH_RETRY_BACKOFF_MS; now < NOW + 60 * 60_000; now += PUSH_RETRY_BACKOFF_MS) {
    await sweepPushOutbox(store, deliver, now);
    sweeps += 1;
  }
  const exhaustedRecord = store.rows(PUSH_OUTBOX_COLLECTION).get(id);
  assert.equal(exhaustedRecord.attempts, PUSH_MAX_ATTEMPTS);
  assert.equal(exhaustedRecord.nextAttemptAt, exhaustedRecord.deadlineAt, "an exhausted record is parked at its deadline");
  const parked = await sweepPushOutbox(store, deliver, exhaustedRecord.deadlineAt - 1);
  assert.equal(parked.retried, 0);
  assert.equal(parked.scanned, 0, "a parked record is not even due before its deadline");
  assert.equal(delivered.length, PUSH_MAX_ATTEMPTS - 1, "attempts stay inside the budget");
  assert.ok(sweeps >= PUSH_MAX_ATTEMPTS);
});

test("FULL-028: a delivered retry removes the record, and a transport failure is recorded not thrown", async () => {
  const store = fake();
  const id = (await recordPushAttempt(store, { ...NOTIFICATION, outcome: "failed", now: NOW })).id;
  const summary = await sweepPushOutbox(store, async () => "accepted", NOW + PUSH_RETRY_BACKOFF_MS);
  assert.equal(summary.delivered, 1);
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).size, 0, "a delivered notification keeps nothing");

  const second = (await recordPushAttempt(store, { ...NOTIFICATION, outcome: "failed", now: NOW })).id;
  const failing = await sweepPushOutbox(store, async () => { throw new Error("fcm unavailable"); }, NOW + PUSH_RETRY_BACKOFF_MS);
  assert.equal(failing.transportFailures, 1);
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).get(second).attempts, 2);
});

test("FULL-028: an expired or undeliverable record is removed without a send", async () => {
  const store = fake();
  const id = (await recordPushAttempt(store, { ...NOTIFICATION, outcome: "rejected", now: NOW })).id;
  const delivers = [];
  // The record is due (its next attempt is in the past), but the notification itself is over.
  const expired = await sweepPushOutbox(store, async record => { delivers.push(record); return "accepted"; }, NOW + 61 * 60_000);
  assert.equal(expired.expired, 1);
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).get(id), undefined);
  assert.equal(delivers.length, 0, "nothing is sent for a notification that is no longer meaningful");

  // The envelope itself can also refuse: the sweep then deletes rather than retrying a dead push.
  const second = (await recordPushAttempt(store, { ...NOTIFICATION, outcome: "rejected", now: NOW })).id;
  const refused = await sweepPushOutbox(store, async () => null, NOW + PUSH_RETRY_BACKOFF_MS);
  assert.equal(refused.retried, 1);
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).get(second), undefined);
});

test("FULL-028: a record without a recipient is never retried and is removed", async () => {
  const store = fake({
    [PUSH_OUTBOX_COLLECTION]: { broken: { title: "x", attempts: 1, deadlineAt: NOW + 1000, nextAttemptAt: NOW } },
  });
  const delivers = [];
  const summary = await sweepPushOutbox(store, async record => { delivers.push(record); return "accepted"; }, NOW);
  assert.equal(summary.expired, 1);
  assert.equal(delivers.length, 0);
  assert.equal(store.rows(PUSH_OUTBOX_COLLECTION).size, 0);
});

test("FULL-028: a sweep that cannot read its queue returns instead of throwing", async () => {
  const store = fake();
  store.collection = () => { throw new Error("read failed"); };
  const summary = await sweepPushOutbox(store, async () => "accepted", NOW);
  assert.equal(summary.scanned, 0);
});

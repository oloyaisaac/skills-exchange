/**
 * FULL-028: the durable push queue against a real Firestore emulator.
 *
 * `test/pushOutbox.test.mjs` drives the same module against `FakeFirestore`; what that cannot show is
 * whether the sweep's query is one Firestore will actually answer — the due-time filter plus the
 * document-name tie-break, the `set(..., {merge: true})` upsert that keeps one row per notification,
 * and the deletes that keep the queue empty. A query the emulator rejects is a sweep that silently
 * never retries anything.
 *
 * Run with `npm run test:handlers` under
 * `firebase emulators:exec --only firestore --project demo-skills-exchange`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import admin from "firebase-admin";
import {
  recordPushAttempt,
  sweepPushOutbox,
  PUSH_RETRY_BACKOFF_MS,
  PUSH_OUTBOX_COLLECTION,
} from "../../lib/pushOutbox.js";

// No default credentials, production project or real transport may run these tests.
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Run this suite through the Firestore emulator");
const projectId = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? "demo-skills-exchange";
assert.ok(projectId.startsWith("demo-"), "Only a demo project may run push-outbox acceptance tests");
const app = admin.initializeApp({ projectId }, `push-outbox-${randomUUID()}`);
const db = app.firestore();
test.after(() => app.delete());

// Real clock: the daily retention sweep purges any `push_outbox` row older than a day, and the handler
// files share one emulator, so a 1970 timestamp would be deleted by a concurrently running sweep.
const NOW = Date.now();
const NOTIFICATION = {
  uid: "account_a",
  title: "New service request",
  body: "Someone needs a plumber",
  data: { jobId: "job_1" },
};

async function clean() {
  await db.recursiveDelete(db.collection(PUSH_OUTBOX_COLLECTION));
}
test.beforeEach(clean);
test.after(clean);

test("FULL-028: one undelivered push is one row, retried when due, and removed when accepted", async () => {
  const first = await recordPushAttempt(db, { ...NOTIFICATION, outcome: "no_token", now: NOW });
  assert.equal(first.recorded, true);
  // A repeated send of the same notification must not create a second row.
  await recordPushAttempt(db, { ...NOTIFICATION, outcome: "rejected", now: NOW + 1000 });
  assert.equal((await db.collection(PUSH_OUTBOX_COLLECTION).get()).size, 1);

  // Inside the backoff: the query returns nothing and nothing is attempted.
  let attempts = 0;
  assert.equal((await sweepPushOutbox(db, async () => { attempts += 1; return "accepted"; }, NOW + 1000)).scanned, 0);
  assert.equal(attempts, 0);

  // Due: one attempt, accepted, and the queue is empty again. The repeat send re-armed the backoff
  // from its own timestamp, so "due" is measured from the second write.
  const swept = await sweepPushOutbox(db, async () => "accepted", NOW + PUSH_RETRY_BACKOFF_MS + 5000);
  assert.equal(swept.scanned, 1);
  assert.equal(swept.delivered, 1);
  assert.equal((await db.collection(PUSH_OUTBOX_COLLECTION).get()).size, 0);
});

test("FULL-028: a failing retry stays durable until the notification expires, then the sweep removes it", async () => {
  const { id } = await recordPushAttempt(db, { ...NOTIFICATION, outcome: "failed", now: NOW });
  const failed = await sweepPushOutbox(db, async () => "failed", NOW + PUSH_RETRY_BACKOFF_MS);
  assert.equal(failed.retried, 1);
  const row = await db.doc(`${PUSH_OUTBOX_COLLECTION}/${id}`).get();
  assert.equal(row.get("attempts"), 2);
  assert.equal(row.get("lastOutcome"), "failed");

  // The notification is over: no further attempt, and the row is removed rather than left behind.
  const expired = await sweepPushOutbox(db, async () => "accepted", NOW + 61 * 60_000);
  assert.equal(expired.expired, 1);
  assert.equal((await db.collection(PUSH_OUTBOX_COLLECTION).get()).size, 0);
});
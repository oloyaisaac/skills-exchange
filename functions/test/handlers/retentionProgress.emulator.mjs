// FULL-046: real Firestore ordering/checkpoint tests. Written here for CI; not fake-db evidence.
const projectId = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = projectId;
process.env.FIREBASE_CONFIG ||= JSON.stringify({ projectId });
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
import test from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import functionsTest from "firebase-functions-test";
const ft = functionsTest({ projectId });
const { applyRetentionPolicy } = await import("../../lib/index.js");
const run = ft.wrap(applyRetentionPolicy);
const db = admin.firestore();
const old = Date.now() - 500 * 86_400_000;
const roots = ["sosIncidents", "notifications", "retention_sweep_cursors", "retention_reports", "retention_deletions", "disputes"];
const groupJobs = Array.from({ length: 201 }, (_, i) => `full046_${String(i).padStart(4, "0")}`);
async function clean() {
  for (const root of roots) await db.recursiveDelete(db.collection(root));
  // A collection-group query also sees orphan messages from other handler fixtures.
  const messages = await db.collectionGroup("messages").get();
  for (const doc of messages.docs) await doc.ref.delete();
  for (const id of groupJobs) await db.recursiveDelete(db.doc(`jobs/${id}`));
}
test.beforeEach(clean);
test.after(async () => { await clean(); ft.cleanup(); });

test("retention continues past held records and a deleted boundary document in real Firestore", async () => {
  const batch = db.batch();
  for (let i = 0; i < 7; i++) batch.set(db.doc(`disputes/full046_hold${i}`), {
    jobId: `full046_held${i}`, status: "UNDER_INVESTIGATION",
  });
  for (let i = 0; i < 201; i++) {
    batch.set(db.doc(`sosIncidents/full046_${String(i).padStart(4, "0")}`), {
      raisedAt: old, notes: "private", ...(i < 200 ? { jobId: `full046_held${i % 7}` } : {}),
    });
    batch.set(db.doc(`notifications/full046_${String(i).padStart(4, "0")}`), { createdAt: old });
  }
  await batch.commit();
  await run();
  assert.equal((await db.collection("notifications").get()).size, 1);
  assert.equal((await db.doc("sosIncidents/full046_0000").get()).get("notes"), "private");
  assert.equal((await db.doc("sosIncidents/full046_0200").get()).get("notes"), "private");
  await run();
  assert.equal((await db.collection("notifications").get()).size, 0);
  assert.equal((await db.doc("sosIncidents/full046_0200").get()).get("notes"), "");
  assert.equal((await db.doc("retention_sweep_cursors/sos_incidents").get()).get("afterPath"), null);
  const release = db.batch();
  for (let i = 0; i < 7; i++) release.update(db.doc(`disputes/full046_hold${i}`), { status: "RESOLVED" });
  await release.commit();
  await run();
  assert.equal((await db.doc("sosIncidents/full046_0000").get()).get("notes"), "");
});

test("retention collection-group continuation resolves tied timestamps by full document path", async () => {
  const batch = db.batch();
  for (const id of groupJobs) batch.set(db.doc(`jobs/${id}/messages/same`), { timestamp: old, body: "private" });
  await batch.commit();
  await run();
  const boundary = (await db.doc("retention_sweep_cursors/chat_messages").get()).get("afterPath");
  assert.equal(boundary, "jobs/full046_0199/messages/same");
  assert.equal((await db.doc("jobs/full046_0200/messages/same").get()).get("body"), "private");
  await run();
  assert.equal((await db.doc("jobs/full046_0200/messages/same").get()).get("body"), "");
  assert.equal((await db.doc("retention_sweep_cursors/chat_messages").get()).get("afterPath"), null);
});

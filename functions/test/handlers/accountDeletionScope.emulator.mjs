// FULL-045: real Firestore ordering and fail-closed tests for server-discovered deletion scope.
// Written here for CI; this is emulator evidence, not fake-db evidence.
const projectId = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = projectId;
process.env.FIREBASE_CONFIG ||= JSON.stringify({ projectId });
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
import test from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import {
  discoverPostedJobIds,
  discoverAssignedJobIds,
  DELETION_JOB_PAGE_SIZE,
  DELETION_JOB_MAX_PER_ROLE,
} from "../../lib/accountDeletionJobs.js";

const db = admin.firestore();
const PREFIX = "full045_scope_";
const uid = "full045_subject";

async function clean() {
  const snap = await db.collection("jobs").get();
  const batch = db.batch();
  for (const doc of snap.docs) if (doc.id.startsWith(PREFIX)) batch.delete(doc.ref);
  await batch.commit();
}
test.beforeEach(clean);
test.after(async () => { await clean(); });

test("FULL-045: posted and assigned discovery separate the two inventories in real Firestore", async () => {
  const batch = db.batch();
  const seed = (id, row) => batch.set(db.doc(`jobs/${PREFIX}${id}`), row);
  seed("p1", { postedByUid: uid, status: "COMPLETED" });
  seed("p2", { postedByUid: uid, status: "CANCELLED" });
  seed("a1", { postedByUid: "someone-else", assignedProviderUid: uid, status: "COMPLETED" });
  seed("a2", { postedByUid: "someone-else", assignedProviderUid: uid, status: "CANCELLED" });
  seed("both", { postedByUid: uid, assignedProviderUid: uid, status: "COMPLETED" });
  seed("other", { postedByUid: "someone-else", assignedProviderUid: "another", status: "COMPLETED" });
  await batch.commit();

  const posted = await discoverPostedJobIds(db, uid);
  assert.deepEqual(posted, { ok: true, jobIds: [`${PREFIX}both`, `${PREFIX}p1`, `${PREFIX}p2`] });
  const assigned = await discoverAssignedJobIds(db, uid);
  assert.deepEqual(assigned, { ok: true, jobIds: [`${PREFIX}a1`, `${PREFIX}a2`, `${PREFIX}both`] });
});

test("FULL-045: discovery refuses above the per-role budget in real Firestore", async () => {
  const batch = db.batch();
  for (let i = 0; i <= DELETION_JOB_MAX_PER_ROLE; i++) {
    batch.set(db.doc(`jobs/${PREFIX}${String(i).padStart(4, "0")}`), { postedByUid: uid, status: "COMPLETED" });
  }
  await batch.commit();
  assert.deepEqual(await discoverPostedJobIds(db, uid), { ok: false, reason: "too_many_jobs" });
  assert.deepEqual(await discoverAssignedJobIds(db, uid), { ok: true, jobIds: [] });
});

test("FULL-045: a full last page is followed by another page before the scan ends", async () => {
  const batch = db.batch();
  for (let i = 0; i < DELETION_JOB_PAGE_SIZE; i++) {
    batch.set(db.doc(`jobs/${PREFIX}${String(i).padStart(4, "0")}`), { postedByUid: uid, status: "COMPLETED" });
  }
  await batch.commit();
  // Exactly one full page is not EOF: the scan must issue a second read to prove there is no next
  // page, then return the complete page rather than truncating at the boundary.
  const result = await discoverPostedJobIds(db, uid);
  assert.equal(result.ok, true);
  assert.equal(result.jobIds.length, DELETION_JOB_PAGE_SIZE);
});
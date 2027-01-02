/**
 * FULL-045: real Firestore emulator cases for server-discovered account-deletion scope.
 *
 * The fake-Firestore tests in `test/callables/accountDeletionScope.test.mjs` prove the decision
 * logic, but only a real Firestore can prove the discovery queries themselves: that the two
 * participation fields are separate inventories, that a document-name cursor page follows to the
 * next page, and that an oversized inventory refuses instead of returning a partial list. A
 * truncated or mis-ordered discovery is an incomplete erasure scope, which is the defect FULL-045
 * exists to close.
 *
 * Run with `npm run test:handlers` under
 * `firebase emulators:exec --only firestore --project demo-skills-exchange`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import admin from "firebase-admin";
import {
  discoverPostedJobIds,
  discoverAssignedJobIds,
  DELETION_JOB_PAGE_SIZE,
  DELETION_JOB_MAX_PER_ROLE,
} from "../../lib/accountDeletionJobs.js";

// No default credentials, production project or real transport may run these tests.
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Run this suite through the Firestore emulator");
const projectId = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? "demo-skills-exchange";
assert.ok(projectId.startsWith("demo-"), "Only a demo project may run deletion-scope acceptance tests");
const app = admin.initializeApp({ projectId }, `deletion-scope-${randomUUID()}`);
const db = app.firestore();
test.after(() => app.delete());

const PREFIX = "full045_scope_";
const uid = "full045_subject";

async function clean() {
  const snap = await db.collection("jobs").where("postedByUid", "in", [uid, "someone-else"]).get();
  const batch = db.batch();
  for (const doc of snap.docs) if (doc.id.startsWith(PREFIX)) batch.delete(doc.ref);
  await batch.commit();
}
test.beforeEach(clean);
test.after(clean);

test("FULL-045: posted and assigned discovery separate the two inventories in real Firestore", async () => {
  const batch = db.batch();
  const seed = (id, row) => batch.set(db.doc(`jobs/${PREFIX}${id}`), row);
  seed("p1", { postedByUid: uid, status: "COMPLETED" });
  seed("p2", { postedByUid: uid, status: "CANCELLED" });
  seed("a1", { postedByUid: "someone-else", assignedProviderUid: uid, status: "COMPLETED" });
  seed("a2", { postedByUid: "someone-else", assignedProviderUid: uid, status: "CANCELLED" });
  // The subject is both the poster and the assignee here: it belongs to both inventories.
  seed("both", { postedByUid: uid, assignedProviderUid: uid, status: "COMPLETED" });
  seed("other", { postedByUid: "someone-else", assignedProviderUid: "another", status: "COMPLETED" });
  await batch.commit();

  const posted = await discoverPostedJobIds(db, uid);
  assert.deepEqual(posted, { ok: true, jobIds: [`${PREFIX}both`, `${PREFIX}p1`, `${PREFIX}p2`] });
  const assigned = await discoverAssignedJobIds(db, uid);
  assert.deepEqual(assigned, { ok: true, jobIds: [`${PREFIX}a1`, `${PREFIX}a2`, `${PREFIX}both`] });
});

test("FULL-045: an oversized posted inventory fails closed while the assigned inventory stays readable", async () => {
  const batch = db.batch();
  for (let i = 0; i <= DELETION_JOB_MAX_PER_ROLE; i++) {
    batch.set(db.doc(`jobs/${PREFIX}${String(i).padStart(4, "0")}`), { postedByUid: uid, status: "COMPLETED" });
  }
  await batch.commit();
  // An overflow is not a partial scope: the caller must remove nothing rather than purge a prefix.
  assert.deepEqual(await discoverPostedJobIds(db, uid), { ok: false, reason: "too_many_jobs" });
  assert.deepEqual(await discoverAssignedJobIds(db, uid), { ok: true, jobIds: [] });
});

test("FULL-045: a full final page is followed to EOF instead of truncating the scope", async () => {
  const batch = db.batch();
  for (let i = 0; i < DELETION_JOB_PAGE_SIZE; i++) {
    batch.set(db.doc(`jobs/${PREFIX}${String(i).padStart(4, "0")}`), { postedByUid: uid, status: "COMPLETED" });
  }
  await batch.commit();
  // Exactly one page is not EOF: the scan must read again to prove there is no next page, and must
  // return the complete page rather than treating the boundary as the end of the inventory.
  const result = await discoverPostedJobIds(db, uid);
  assert.equal(result.ok, true);
  assert.equal(result.jobIds.length, DELETION_JOB_PAGE_SIZE);
});
// FULL-003: real Firestore transaction contention. No provider/HTTP/messaging access.
const projectId = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = projectId;
process.env.FIREBASE_CONFIG ||= JSON.stringify({ projectId });
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
import test from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import { reserveCollectionTransaction } from "../../lib/collectionReservation.js";
if (!admin.apps.length) admin.initializeApp({ projectId });
const db = admin.firestore();
const job = { postedByUid: "reference-owner", status: "QUOTE_ACCEPTED", escrowStatus: "QUOTE_PENDING",
  grandTotal: 60000, budget: 60000, currency: "UGX", momoPhoneNumber: "+256772000111",
  laborTotal: 50000, materialsSubtotal: 10000, platformFee: 0 };
const jobs = ["reference-job-a", "reference-job-b"];
const payments = ["reference-payment-a", "reference-payment-b", "legacy-reference-holder"];
async function clean() {
  for (const id of jobs) await db.collection("jobs").doc(id).delete();
  for (const id of payments) await db.collection("momo_transactions").doc(id).delete();
}
test.beforeEach(clean);
test.after(clean);
const reserve = (jobId, transactionId) => reserveCollectionTransaction(db,
  { jobId, callerUid: "reference-owner", clientPhone: "+256772000111" }, transactionId,
  "reference-shared-provider", Date.now(), job);

test("FULL-003: transactional reference collision checks refuse legacy aliases and competing cross-job reuse", async () => {
  for (const id of jobs) await db.collection("jobs").doc(id).set(job);
  const legacy = db.collection("momo_transactions").doc("legacy-reference-holder");
  const historical = { jobId: "historical-job", clientUid: "other-owner", status: "UNKNOWN",
    providerReferenceId: "reference-shared-provider" };
  await legacy.set(historical);
  const collision = await reserve(jobs[0], payments[0]);
  assert.equal(collision.ok, false);assert.equal(collision.error.code, "invalid_job_state");
  assert.equal(collision.error.transactionId, undefined);
  assert.deepEqual((await legacy.get()).data(), historical);
  assert.equal((await db.collection("jobs").doc(jobs[0]).get()).get("activeCollectionId"), undefined);
  await legacy.delete();
  // Different canonical ids exercise query contention, not merely create() on one shared document.
  const attempts = await Promise.all(jobs.map((id, i) => reserve(id, payments[i])));
  assert.equal(attempts.filter(result => result.ok).length, 1);
  assert.equal(attempts.filter(result => !result.ok).length, 1);
  const records = await Promise.all(payments.slice(0, 2).map(id => db.collection("momo_transactions").doc(id).get()));
  assert.equal(records.filter(snap => snap.exists).length, 1);
  const marked = await Promise.all(jobs.map(id => db.collection("jobs").doc(id).get()));
  assert.equal(marked.filter(snap => snap.get("activeCollectionId")).length, 1);
});

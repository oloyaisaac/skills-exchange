// FULL-003: real Firestore transaction contention. No provider/HTTP/messaging access.
const projectId = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = projectId;
process.env.FIREBASE_CONFIG ||= JSON.stringify({ projectId });
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
import test from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import { reserveCollectionTransaction } from "../../lib/collectionReservation.js";
import {
  COLLECTION_REFERENCE_REGISTRY,
  collectionReferenceRegistryDocumentId,
} from "../../lib/collectionReferenceRegistry.js";
if (!admin.apps.length) admin.initializeApp({ projectId });
const db = admin.firestore();
const job = { postedByUid: "reference-owner", status: "QUOTE_ACCEPTED", escrowStatus: "QUOTE_PENDING",
  grandTotal: 60000, budget: 60000, currency: "UGX", momoPhoneNumber: "+256772000111",
  laborTotal: 50000, materialsSubtotal: 10000, platformFee: 0 };
const jobs = ["reference-job-a", "reference-job-b"];
const payments = ["reference-payment-a", "reference-payment-b", "legacy-reference-holder"];

/**
 * Make the two distinct-job reservations overlap at the transaction-commit boundary. This stresses the
 * shared alias-claim write without requiring Firestore to expose two simultaneous reads of a missing
 * document (which may itself be serialized by the emulator's concurrency mode). The watchdog releases
 * a lone callback so the test can fail cleanly instead of hanging if a transaction aborts early.
 */
function withReservationCommitBarrier(realDb, participants = 2) {
  let claimWriters = 0;
  let release;
  const barrier = new Promise(resolve => { release = resolve; });
  const originalRunTransaction = realDb.runTransaction.bind(realDb);
  const timeout = setTimeout(release, 8_000);
  const wrappedDb = {
    collection: realDb.collection.bind(realDb),
    runTransaction(updateFunction, ...options) {
      return originalRunTransaction(async transaction => {
        let hasReferenceClaim = false;
        const wrappedTransaction = {
          get: (...args) => transaction.get(...args),
          create: (reference, data) => {
            if (reference.parent?.path === COLLECTION_REFERENCE_REGISTRY) hasReferenceClaim = true;
            return transaction.create(reference, data);
          },
          update: (...args) => transaction.update(...args),
        };
        const result = await updateFunction(wrappedTransaction);
        if (hasReferenceClaim) {
          claimWriters += 1;
          if (claimWriters >= participants) release();
          await barrier;
        }
        return result;
      }, ...options);
    },
  };
  return {
    db: wrappedDb,
    claimWriters: () => claimWriters,
    dispose: () => clearTimeout(timeout),
  };
}

async function clean() {
  for (const id of jobs) await db.collection("jobs").doc(id).delete();
  for (const id of payments) {
    const payment = db.collection("momo_transactions").doc(id);
    // Deleting a parent document does not delete its immutable audit-event subcollection. Reusing a
    // payment ID in the next test would therefore make its first transactional event look duplicated.
    const events = await payment.collection("events").get();
    for (const event of events.docs) await event.ref.delete();
    await payment.delete();
  }
  for (const reference of [...payments, "reference-shared-provider"]) {
    await db.collection(COLLECTION_REFERENCE_REGISTRY)
      .doc(collectionReferenceRegistryDocumentId(reference)).delete();
  }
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

test("FULL-003: real Firestore contends on a shared provider-reference claim across different jobs and payment IDs", { timeout: 25000 }, async () => {
  for (const id of jobs) await db.collection("jobs").doc(id).set(job);
  const barrier = withReservationCommitBarrier(db);
  const settled = await Promise.allSettled(jobs.map((id, i) => reserveCollectionTransaction(
    barrier.db,
    { jobId: id, callerUid: "reference-owner", clientPhone: "+256772000111" },
    payments[i],
    "reference-shared-provider",
    Date.now(),
    job,
  )));
  barrier.dispose();
  assert.equal(settled.filter(result => result.status === "rejected").length, 0,
    `reservation transactions must finish cleanly: ${JSON.stringify(settled)}`);
  const attempts = settled.map(result => result.value);

  assert.ok(barrier.claimWriters() >= 1, "at least one transaction must reach the shared alias-claim commit");
  assert.equal(attempts.filter(result => result.ok).length, 1,
    `one global alias must have exactly one winner: ${JSON.stringify(attempts)}`);
  assert.equal(attempts.filter(result => !result.ok).length, 1);
  const aliases = await db.collection("momo_transactions")
    .where("providerReferenceId", "==", "reference-shared-provider").get();
  assert.equal(aliases.size, 1, "the provider alias must resolve to exactly one payment document");
  const claim = await db.collection(COLLECTION_REFERENCE_REGISTRY)
    .doc(collectionReferenceRegistryDocumentId("reference-shared-provider")).get();
  assert.equal(claim.get("transactionId"), aliases.docs[0].id,
    "the unique claim and payment row must commit atomically to the same transaction");
  const marked = await Promise.all(jobs.map(id => db.collection("jobs").doc(id).get()));
  assert.equal(marked.filter(snap => snap.get("activeCollectionId")).length, 1);
});

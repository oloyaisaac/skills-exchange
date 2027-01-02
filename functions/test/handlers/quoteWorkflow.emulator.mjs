// FULL-021: real callable transactions, not a Room or fake-store success shim.
const projectId = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = projectId;
process.env.GOOGLE_CLOUD_PROJECT = projectId;
process.env.FIREBASE_CONFIG ||= JSON.stringify({ projectId });
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
import test from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import functionsTest from "firebase-functions-test";
import { AGE_POLICY_VERSION } from "../../lib/ageEligibility.js";
const lib = await import("../../lib/index.js");
const db = admin.firestore(), ft = functionsTest({ projectId });
const owner = "quote-owner", worker = "quote-worker", other = "quote-other", jobId = "quote-job";
const auth = uid => ({ auth: { uid, token: {} } });
const submit = (uid = worker, notes = "Labour only") => ft.wrap(lib.submitQuote)({ jobId, proposedRate: 25000, proposedHours: 2, notes }, auth(uid));
const terms = q => Object.fromEntries(["id", "jobId", "workerId", "workerName", "proposedRate", "proposedHours", "totalQuoteMinor", "notes", "submittedAt"].map(k => [k, q[k]]));
const decide = (q, extra = {}, uid = owner) => ft.wrap(lib.respondToQuote)({ jobId, quoteId: q.id, accept: true, shownTerms: terms(q), ...extra }, auth(uid));
async function clean() {
  for (const collection of ["job_quotes", "momo_transactions", "payouts", "momo_payouts", "refunds", "disputes", "materialAdvances", "escrow_ledger"]) {
    const docs = await db.collection(collection).where("jobId", "==", jobId).get();
    for (const doc of docs.docs) await doc.ref.delete();
  }
  for (const uid of [owner, worker, other]) {
    for (const collection of ["users", "providers", "worker_kyc"]) await db.collection(collection).doc(uid).delete();
    await db.doc(`users/${uid}/enforcement/current`).delete();
  }
  await db.collection("jobs").doc(jobId).delete();
}
test.beforeEach(async () => {
  await clean();
  await db.collection("platform_config").doc("features").delete();
  for (const uid of [owner, worker, other]) {
    await db.collection("users").doc(uid).set({ fullName: uid, adultConfirmed: true, ageConfirmedAt: 1, agePolicyVersion: AGE_POLICY_VERSION });
    await db.doc(`users/${uid}/enforcement/current`).set({
      schemaVersion: 1,
      targetUid: uid,
      revision: 1,
      permanentCapabilities: [],
      restrictionUntil: {},
    });
    if (uid !== owner) {
      // Production provider sync intentionally omits the reviewer-owned KYC status; quote eligibility
      // must read this canonical record rather than rely on a provider-catalogue mirror.
      await db.collection("providers").doc(uid).set({ isActivated: true });
      await db.collection("worker_kyc").doc(uid).set({ status: "APPROVED" });
    }
  }
  // Actual Android mirror omits laborRate/laborTotal/materialsSubtotal before acceptance.
  await db.collection("jobs").doc(jobId).set({ postedByUid: owner, status: "REQUESTED", escrowStatus: "QUOTE_PENDING", title: "Clean",
    description: "Labour only", category: "Cleaning", budget: 12345, grandTotal: 12345, createdTimestamp: 1 });
});
test.after(clean);

test("FULL-021 real quotes: exact duplicate/concurrent decisions yield one shared selection and unfunded price snapshot", async () => {
  const candidates = await Promise.allSettled([submit(worker, "A"), submit(worker, "B")]);
  assert.equal(candidates.filter(x => x.status === "fulfilled").length, 1);
  const a = candidates.find(x => x.status === "fulfilled").value.quote;
  const b = (await submit(other)).quote;
  await assert.rejects(decide(a, { shownTerms: { ...terms(a), proposedRate: 1 } }), e => e.code === "failed-precondition");
  await assert.rejects(decide(a, {}, other), e => e.code === "not-found");
  const decisions = await Promise.allSettled([decide(a), decide(b)]);
  assert.equal(decisions.filter(x => x.status === "fulfilled").length, 1);
  const winner = decisions.find(x => x.status === "fulfilled").value.quote;
  const job = (await db.collection("jobs").doc(jobId).get()).data();
  assert.equal(job.acceptedQuoteId, winner.id); assert.equal(job.assignedProviderUid, winner.workerId);
  assert.equal(job.status, "QUOTE_ACCEPTED"); assert.equal(job.escrowStatus, "QUOTE_PENDING");
  assert.equal(job.customerTotalUgx, 50000); assert.equal(job.workerNetEarningsUgx, 45000); assert.equal(job.platformFeeUgx, 5000);
  assert.equal((await decide(winner)).alreadyDecided, true);
  const shared = await ft.wrap(lib.getQuoteState)({ jobId }, auth(owner));
  assert.equal(shared.quotes.filter(q => q.status === "ACCEPTED").length, 1);
  const workerRead = await ft.wrap(lib.getQuoteState)({}, auth(winner.workerId));
  assert.equal(workerRead.jobs.find(j => j.id === jobId).customerTotalUgx, 50000);
  const losingQuote = winner.id === a.id ? b : a;
  const losingRead = await ft.wrap(lib.getQuoteState)({ jobId }, auth(losingQuote.workerId));
  assert.deepEqual(losingRead.jobs, []); assert.equal(losingRead.quotes.length, 1);
  assert.deepEqual(Object.keys((await submit(losingQuote.workerId, losingQuote.notes)).job).sort(), ["id", "status"]);
  const originalNotes = winner.notes;
  assert.equal((await submit(winner.workerId, originalNotes)).quote.id, winner.id);
});

test("FULL-021 real quotes: historical uncertain collection and current activation changes prevent price/assignment writes", async () => {
  const { quote } = await submit();
  await db.collection("jobs").doc(jobId).update({ escrowAmount: 50000 });
  await assert.rejects(decide(quote), e => e.code === "failed-precondition");
  assert.equal((await db.collection("jobs").doc(jobId).get()).get("acceptedQuoteId"), undefined);
  await db.collection("jobs").doc(jobId).update({ escrowAmount: 0 });
  const payment = db.collection("momo_transactions").doc("quote-unknown");
  await payment.set({ jobId, status: "UNKNOWN", amountUgx: 12345 });
  await assert.rejects(decide(quote), e => e.code === "failed-precondition");
  assert.equal((await db.collection("jobs").doc(jobId).get()).get("acceptedQuoteId"), undefined);
  await payment.delete();
  await db.collection("providers").doc(worker).update({ isActivated: false });
  await assert.rejects(decide(quote), e => e.code === "failed-precondition");
  assert.equal((await db.collection("job_quotes").doc(quote.id).get()).get("status"), "PENDING");
  await db.collection("providers").doc(worker).update({ isActivated: true });
  assert.equal((await decide(quote)).quote.status, "ACCEPTED");
});

test("FULL-024 real lifecycle: legacy participant readback is private and does not migrate persisted state", async () => {
  const ref = db.collection("jobs").doc(jobId);
  await ref.update({ status: "IN_PROGRESS", escrowStatus: "WORK_IN_PROGRESS", assignedProviderUid: worker,
    isDoorstepVerified: true, doorstepPin: "PRIVATE", momoPhoneNumber: "PRIVATE", latitude: 1 });
  const before = (await ref.get()).data();
  for (const uid of [owner, worker]) {
    const result = await ft.wrap(lib.getQuoteState)({}, auth(uid));
    const job = result.jobs.find(j => j.id === jobId);
    assert.ok(job); assert.equal(job.status, "IN_PROGRESS"); assert.equal(job.isDoorstepVerified, true);
    for (const key of ["doorstepPin", "momoPhoneNumber", "latitude", "quoteWorkflowVersion"]) assert.equal(key in job, false);
  }
  assert.equal((await ft.wrap(lib.getQuoteState)({}, auth(other))).jobs.some(j => j.id === jobId), false);
  await assert.rejects(ft.wrap(lib.getQuoteState)({ jobId }, auth(other)), e => e.code === "not-found");
  assert.deepEqual((await ref.get()).data(), before);
});

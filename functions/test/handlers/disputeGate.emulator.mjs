/**
 * DISPUTE-14: disputed money must not be paid out by the release path.
 *
 * `disputeWorkflow.ts` contains the sentence from §14 -- "Do not automatically release disputed funds
 * merely because a job status changed" -- as the function `settlementPermitted`. It had 31 passing unit
 * tests and NO production caller, so the rule was true of the module and false of the system: the
 * worker payout path (`performEscrowRelease`, reached by both `releaseEscrowToWorker` and its
 * `createMoMoPayout` alias) never looked at the `disputes` collection at all. A resident could open a
 * dispute that a worker had not finished the job, and the worker could be paid the full escrow while
 * the dispute sat OPEN. The resident's remaining recourse was a refund out of a job already settled.
 *
 * These tests assert the behaviour of the RELEASE PATH, not of the module:
 *
 *  - a job with an OPEN dispute is refused, and nothing is written;
 *  - an UNDER_REVIEW dispute is refused (it is live, not resolved);
 *  - an ESCALATED dispute is refused as an appeal, with a different sentence;
 *  - a dispute resolved with a full refund does not let the release path pay the worker;
 *  - an adjudicated RELEASE_TO_PROVIDER does let it, because that is the decision;
 *  - a job with NO dispute still releases, so the gate has not become a wall;
 *  - a REJECTED dispute permits settlement (the claim failed), and
 *  - a dispute whose status is not one of the five known values still blocks, because an unknown
 *    status must never be read as "resolved".
 *
 * Run with `npm run test:handlers` under
 * `firebase emulators:exec --only firestore --project demo-skills-exchange`.
 */
const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.FIREBASE_CONFIG = process.env.FIREBASE_CONFIG || JSON.stringify({ projectId: PROJECT_ID });
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";

import test from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import functionsTest from "firebase-functions-test";

const lib = await import("../../lib/index.js");
const workflow = await import("../../lib/disputeWorkflow.js");

const OWNER = "owner-uid-dispute";
const WORKER = "worker-uid-dispute";
const MOMO = "+256700000123";

const release = (callerUid, data) =>
  functionsTest({ projectId: PROJECT_ID }).wrap(lib.releaseEscrowToWorker)(data, {
    auth: { uid: callerUid, token: {} },
  });

async function reset(db, jobs, disputes) {
  for (const name of ["jobs", "disputes", "users", "momo_payouts", "momo_transactions", "escrow_ledger"]) {
    const snap = await db.collection(name).get().catch(() => ({ docs: [] }));
    await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  }
  await db.collection("users").doc(WORKER).set({
    uid: WORKER,
    momoNumber: MOMO,
    phoneNumber: MOMO,
    isVerified: true,
    name: "Worker",
  });
  for (const [id, data] of Object.entries(jobs ?? {})) {
    await db.collection("jobs").doc(id).set(data);
  }
  for (const [id, data] of Object.entries(disputes ?? {})) {
    await db.collection("disputes").doc(id).set(data);
  }
}

/** A job whose money is locked and whose worker has been marked complete -- the releasable state. */
const releasableJob = (overrides = {}) => ({
  postedByUid: OWNER,
  assignedProviderUid: WORKER,
  status: "COMPLETED",
  escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
  escrowAmount: 400_000,
  grandTotal: 400_000,
  laborTotal: 400_000,
  materialsSubtotal: 0,
  platformFee: 0,
  workCompletedAt: Date.now(),
  ...overrides,
});

const liveDispute = (overrides = {}) => ({
  jobId: "job1",
  reportedBy: OWNER,
  reportedUserId: WORKER,
  status: "OPEN",
  disputeReason: "not finished",
  description: "the worker did not finish",
  createdAt: Date.now(),
  ...overrides,
});

/** Run the release and return the settled outcome: either a value or a thrown HttpsError. */
async function attempt(callerUid, data) {
  try {
    return { ok: true, value: await release(callerUid, data) };
  } catch (e) {
    return { ok: false, code: e?.code, message: String(e?.message ?? e) };
  }
}

test("an OPEN dispute refuses the release, and nothing is paid", async () => {
  const db = admin.firestore();
  await reset(db, { job1: releasableJob() }, { d1: liveDispute() });

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  assert.equal(result.ok, false, "a disputed job must not be released");
  assert.match(result.message, /dispute/i);
  // The job must be untouched: a refused release must not half-settle.
  const job = (await db.collection("jobs").doc("job1").get()).data();
  assert.equal(job.escrowStatus, "FUNDS_LOCKED_IN_ESCROW");
  assert.equal(job.status, "COMPLETED");
});

test("an UNDER_REVIEW dispute is live, so it blocks too", async () => {
  const db = admin.firestore();
  await reset(db, { job1: releasableJob() }, { d1: liveDispute({ status: "UNDER_REVIEW" }) });

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  assert.equal(result.ok, false, "UNDER_REVIEW is not resolved; it must block");
});

test("an ESCALATED dispute is reported as a pending appeal, not as a fresh dispute", async () => {
  const db = admin.firestore();
  await reset(db, { job1: releasableJob() }, { d1: liveDispute({ status: "ESCALATED" }) });

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  assert.equal(result.ok, false);
  assert.match(result.message, /appeal/i, "the sentence must say an appeal is pending");
});

test("an unknown dispute status still blocks -- never read as resolved", async () => {
  // This is the fail-open risk: a status added by a later migration, or a half-written document, must
  // not become permission to pay.
  const db = admin.firestore();
  await reset(db, { job1: releasableJob() }, { d1: liveDispute({ status: "SOMETHING_FROM_THE_FUTURE" }) });

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  assert.equal(result.ok, false, "an unrecognised status must fail closed");
});

test("a dispute resolved with a refund does not let the release path pay the worker instead", async () => {
  // RESOLVED + REFUND_FULL means the resident gets the money. Releasing to the worker here would pay
  // the same escrow twice in intention -- the adjudication says the resident is owed it.
  const db = admin.firestore();
  await reset(
    db,
    { job1: releasableJob() },
    {
      d1: liveDispute({
        status: "RESOLVED",
        resolutionType: "REFUND_FULL",
        resolutionAmount: 400_000,
        resolvedAt: Date.now(),
      }),
    }
  );

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  assert.equal(result.ok, false, "a refund adjudication must not be overridden by a release");
  assert.match(result.message, /owed back to the resident/i, "the sentence must say whose money it is");
  // And the escrow must be untouched: a refused release cannot half-settle.
  const job = (await db.collection("jobs").doc("job1").get()).data();
  assert.equal(job.escrowStatus, "FUNDS_LOCKED_IN_ESCROW");
});

test("a REJECTED dispute permits settlement, because the claim failed", async () => {
  // The counterpart to the tests above: the gate must not become a wall. A rejected claim means no
  // money is owed to the claimant, so the ordinary release remains available.
  const db = admin.firestore();
  await reset(
    db,
    { job1: releasableJob() },
    { d1: liveDispute({ status: "REJECTED", resolutionType: "NO_ACTION", resolvedAt: Date.now() }) }
  );

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  // NO_ACTION means the adjudication moves no money, so the ordinary release path stands -- which is
  // the permissive branch of the gate, not a refusal. The release may still fail for payout
  // configuration in the test environment; what must be true is that the DISPUTE gate did not refuse.
  if (!result.ok) {
    assert.doesNotMatch(
      result.message,
      /open dispute|appeal is pending|owed back to the resident/i,
      `a rejected dispute must not be refused for being a dispute: ${result.message}`
    );
  }
});

test("an adjudicated RELEASE_TO_PROVIDER permits the release it decided", async () => {
  // The permissive case of the same gate. If this is refused, the gate is a wall rather than a
  // reading of the adjudication, and every disputed job needs an operator forever.
  const db = admin.firestore();
  await reset(
    db,
    { job1: releasableJob() },
    { d1: liveDispute({ status: "RESOLVED", resolutionType: "RELEASE_TO_PROVIDER", resolvedAt: Date.now() }) }
  );

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  if (!result.ok) {
    assert.doesNotMatch(result.message, /open dispute|appeal is pending|owed back to the resident/i);
  }
});

test("a WITHDRAWN dispute does not freeze the job's escrow forever", async () => {
  // The raiser changed their mind. `settlementPermitted` used to fall through to OPEN_DISPUTE for a
  // withdrawal that carried no decision, so the money could never be settled by anyone -- a withdraw
  // button that silently stops the job from ever paying out.
  const db = admin.firestore();
  await reset(db, { job1: releasableJob() }, { d1: liveDispute({ status: "WITHDRAWN", resolvedAt: Date.now() }) });

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  if (!result.ok) {
    assert.doesNotMatch(result.message, /open dispute/i, "a withdrawal is not an open dispute");
  }
});

test("a job with no dispute is not blocked by the gate", async () => {
  const db = admin.firestore();
  await reset(db, { job1: releasableJob() }, {});

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  if (!result.ok) {
    assert.doesNotMatch(result.message, /dispute/i, `no dispute exists, so none may be cited: ${result.message}`);
  }
});

test("a dispute on a DIFFERENT job does not block this one", async () => {
  // The query is scoped to the job. A global "any dispute exists" gate would freeze the platform.
  const db = admin.firestore();
  // The document says job2; the query for job1 must not see it, and the adapter must not relabel it.
  await reset(db, { job1: releasableJob() }, { d1: liveDispute({ jobId: "some-other-job" }) });

  const result = await attempt(OWNER, { jobId: "job1", workerId: WORKER });

  if (!result.ok) {
    assert.doesNotMatch(result.message, /dispute/i, "a dispute on another job must not block this one");
  }
});

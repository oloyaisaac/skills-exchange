/**
 * REVIEW-MOD: reporting and hiding a review, against the real Firestore emulator.
 *
 * `submitRating` lets either party rate the other after a job, and `firestore.rules` makes the
 * aggregate readable by everyone. `reviewModeration.ts` held the policy for what to do about a bad
 * review -- which reasons need evidence, who may not moderate (the author, and the party the review is
 * about), and that hiding a review must recompute the aggregate from visibility -- and nothing called
 * it. So a defamatory review was permanent: no route to report it, and `visibility: "HIDDEN"` was a
 * state no code could reach.
 *
 * The property these tests exist for is the one the module's own comment calls out: hiding a review
 * has to change BOTH the review and the number the profile shows. Writing only the review would make
 * the moderation look like it worked and change nothing a user can see.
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
import { rateDocId } from "../../lib/rateLimit.js";

const lib = await import("../../lib/index.js");

const AUTHOR = "author-uid-review";   // wrote the review (the resident)
const SUBJECT = "subject-uid-review"; // the review is about them (the worker)
const THIRD = "third-uid-review";
const ADMIN = "admin-uid-review";
const JOB = "job-review";

const wrap = (fn) => functionsTest({ projectId: PROJECT_ID }).wrap(fn);
const asUser = (uid) => ({ auth: { uid, token: {} } });
const asAdmin = (uid = ADMIN) => ({
  auth: { uid, token: { admin: true, firebase: { sign_in_second_factor: "phone" } } },
});

const doReport = (ctx, data) => wrap(lib.reportReview)(data, ctx);
const doDecide = (ctx, data) => wrap(lib.decideReviewReport)(data, ctx);

async function reset(db, ratings, stats) {
  for (const name of ["ratings", "review_reports", "worker_stats"]) {
    const snap = await db.collection(name).get().catch(() => ({ docs: [] }));
    await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  }
  // Each test uses these stable fixture UIDs, but the production callable limiter persists across calls.
  // Reset only this callable's test actors so independent scenarios do not consume one another's budget.
  await Promise.all([AUTHOR, SUBJECT, THIRD, ADMIN].map((uid) =>
    db.collection("callable_rate_limits").doc(rateDocId("reportReview", uid)).delete()
  ));
  for (const [id, data] of Object.entries(ratings ?? {})) {
    await db.collection("ratings").doc(id).set(data);
  }
  for (const [id, data] of Object.entries(stats ?? {})) {
    await db.collection("worker_stats").doc(id).set(data);
  }
}

const review = (overrides = {}) => ({
  jobId: JOB,
  fromUid: AUTHOR,
  toUid: SUBJECT,
  stars: 1,
  review: "This worker was rude and did not do what we agreed at all.",
  createdAt: Date.now() - 3_600_000,
  ...overrides,
});

async function seedWithReport(db, reason = "HARASSMENT_OR_THREAT", evidenceRef) {
  await reset(
    db,
    { rating_1: review() },
    { [SUBJECT]: { count: 1, sum: 1, average: 1, updatedAt: 1 } }
  );
  const filed = await doReport(asUser(SUBJECT), { reviewId: "rating_1", reason, evidenceRef });
  return filed.reportId;
}

test("the reviewed party can report a review, and gets a reference", async () => {
  const db = admin.firestore();
  await reset(db, { rating_1: review() }, {});

  const result = await doReport(asUser(SUBJECT), {
    reviewId: "rating_1",
    reason: "HARASSMENT_OR_THREAT",
  });

  assert.equal(result.success, true);
  assert.ok(result.reportId);
  const doc = (await db.collection("review_reports").doc(result.reportId).get()).data();
  assert.equal(doc.reviewId, "rating_1");
  assert.equal(doc.reportedBy, SUBJECT);
  assert.equal(doc.status, "OPEN");
});

test("the review's author cannot report their own review", async () => {
  // The module calls this "a delete request in disguise": reporting your own review is asking a
  // moderator to remove something you wrote and no longer want on your record.
  const db = admin.firestore();
  await reset(db, { rating_1: review() }, {});
  await assert.rejects(
    () => doReport(asUser(AUTHOR), { reviewId: "rating_1", reason: "SPAM_OR_ADVERTISING" }),
    (error) => error.code === "invalid-argument" && /own review/i.test(String(error.message)),
  );
});

test("a reason that asserts a fact needs an evidence reference", async () => {
  const db = admin.firestore();
  await reset(db, { rating_1: review() }, {});
  await assert.rejects(
    () => doReport(asUser(SUBJECT), { reviewId: "rating_1", reason: "UNFAIR_OR_UNTRUE" }),
    (error) => error.code === "invalid-argument" && /evidence/i.test(String(error.message)),
  );
  // ...and is accepted with one.
  const ok = await doReport(asUser(SUBJECT), {
    reviewId: "rating_1",
    reason: "UNFAIR_OR_UNTRUE",
    evidenceRef: "jobs/" + JOB,
  });
  assert.equal(ok.success, true);
});

test("a review cannot be reported after the window closes", async () => {
  const db = admin.firestore();
  // 91 days old, one past the 90-day window.
  await reset(db, { rating_1: review({ createdAt: Date.now() - 91 * 86_400_000 }) }, {});
  await assert.rejects(
    () => doReport(asUser(SUBJECT), { reviewId: "rating_1", reason: "HARASSMENT_OR_THREAT" }),
    (error) => error.code === "invalid-argument" && /90 days/i.test(String(error.message)),
  );
});

test("an unauthenticated caller cannot report", async () => {
  const db = admin.firestore();
  await reset(db, { rating_1: review() }, {});
  await assert.rejects(
    () => doReport(undefined, { reviewId: "rating_1", reason: "SPAM_OR_ADVERTISING" }),
    (error) => error.code === "unauthenticated",
  );
});

test("only an admin may decide a report", async () => {
  const db = admin.firestore();
  const reportId = await seedWithReport(db);
  await assert.rejects(
    () => doDecide(asUser(SUBJECT), { reportId, outcome: "HIDE", rationale: "I want it gone, obviously." }),
    (error) => error.code === "permission-denied",
  );
});

test("HIDE hides the review AND recomputes the aggregate it inflated", async () => {
  // The whole point. A hidden review that still counts is moderation that changed nothing visible.
  const db = admin.firestore();
  const reportId = await seedWithReport(db);

  // A second, legitimate review so the recomputed aggregate is not simply "no rating".
  await db.collection("ratings").doc("rating_2").set({
    jobId: "job-other",
    fromUid: THIRD,
    toUid: SUBJECT,
    stars: 5,
    review: "Turned up on time and did a careful job.",
    createdAt: Date.now() - 1000,
  });
  await db.collection("worker_stats").doc(SUBJECT).set({ count: 2, sum: 6, average: 3, updatedAt: 1 });

  const result = await doDecide(asAdmin(), {
    reportId,
    outcome: "HIDE",
    rationale: "The review contains a threat, which is a self-evident violation under the policy.",
  });

  assert.equal(result.status, "UPHELD");
  assert.equal(result.visibility, "HIDDEN");

  const hidden = (await db.collection("ratings").doc("rating_1").get()).data();
  assert.equal(hidden.visibility, "HIDDEN");

  // The aggregate now reflects one 5-star review, not (1+5)/2.
  const stats = (await db.collection("worker_stats").doc(SUBJECT).get()).data();
  assert.equal(stats.count, 1, "the hidden review must stop counting");
  assert.equal(stats.sum, 5);
  assert.equal(stats.average, 5, "the worker's visible rating must be the visible reviews only");
});

test("hiding the ONLY review leaves no rating at all, not zero stars", async () => {
  // `displayRating` renders an absent aggregate as "no rating yet". Writing a zeroed document would
  // instead say "rated, and terrible", which is a different and worse claim.
  const db = admin.firestore();
  const reportId = await seedWithReport(db);

  await doDecide(asAdmin(), {
    reportId,
    outcome: "HIDE",
    rationale: "A threat is a self-evident violation and the review is being hidden for that reason.",
  });

  const statsDoc = await db.collection("worker_stats").doc(SUBJECT).get();
  assert.equal(statsDoc.exists, false, "no visible reviews means no rating document at all");
});

test("the review's subject cannot decide the report about their own review", async () => {
  // The conflict of interest the module names as "the single most common way review moderation is
  // captured by the party it is meant to constrain". An admin context alone must not be enough: the
  // deciding uid is checked against the review's parties by the policy.
  const db = admin.firestore();
  const reportId = await seedWithReport(db);
  // An account that is both an admin and the review's subject.
  await assert.rejects(
    () =>
      wrap(lib.decideReviewReport)(
        { reportId, outcome: "HIDE", rationale: "I am the subject and I want this review hidden now." },
        asAdmin(SUBJECT)
      ),
    (error) => error.code === "failed-precondition" && /conflict of interest/i.test(String(error.message)),
  );
});

test("DISMISS leaves the review visible and the aggregate untouched", async () => {
  const db = admin.firestore();
  const reportId = await seedWithReport(db);

  const result = await doDecide(asAdmin(), {
    reportId,
    outcome: "DISMISS",
    rationale: "Negative but truthful is not a violation, so the review stands as written.",
  });

  assert.equal(result.status, "DISMISSED");
  const kept = (await db.collection("ratings").doc("rating_1").get()).data();
  assert.equal(kept.visibility, "VISIBLE");
  const stats = (await db.collection("worker_stats").doc(SUBJECT).get()).data();
  assert.equal(stats.count, 1, "a dismissed report must not change the rating");
});

test("a report cannot be decided twice", async () => {
  const db = admin.firestore();
  const reportId = await seedWithReport(db);
  await doDecide(asAdmin(), {
    reportId,
    outcome: "DISMISS",
    rationale: "Negative but truthful is not a violation, so the review stands as written.",
  });
  await assert.rejects(
    () => doDecide(asAdmin(), { reportId, outcome: "HIDE", rationale: "Changed my mind about this one." }),
    (error) => error.code === "failed-precondition",
  );
});

test("a decision needs a substantive rationale", async () => {
  const db = admin.firestore();
  const reportId = await seedWithReport(db);
  await assert.rejects(
    () => doDecide(asAdmin(), { reportId, outcome: "HIDE", rationale: "bad" }),
    (error) => error.code === "failed-precondition" && /rationale/i.test(String(error.message)),
  );
});

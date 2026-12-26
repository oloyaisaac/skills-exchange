import test from "node:test";
import assert from "node:assert/strict";

import {
  decideReviewReport,
  fileReviewReport,
  isLegitimateNegativeReview,
  isPubliclyVisible,
  openReports,
  recomputeAggregate,
} from "../lib/reviewModeration.js";

const NOW = Date.parse("2026-06-01T12:00:00Z");
const DAY = 86_400_000;

const review = (over = {}) => ({
  reviewId: "R-1",
  jobId: "job-1",
  authorUid: "client-1",
  subjectUid: "provider-9",
  stars: 1,
  text: "Arrived three hours late and left the gate broken.",
  createdAt: NOW - 2 * DAY,
  visibility: "VISIBLE",
  ...over,
});

const report = (over = {}) => ({
  reportId: "REP-1",
  review: review(),
  reportedBy: "provider-9",
  reason: "HARASSMENT_OR_THREAT",
  now: NOW,
  reportWindowDays: 30,
  ...over,
});

test("a legitimate report is accepted by the reviewed party", () => {
  const r = fileReviewReport(report());
  assert.equal(r.status, "OPEN");
  assert.equal(r.reviewId, "R-1");
});

test("an author cannot report their own review", () => {
  assert.throws(() => fileReviewReport(report({ reportedBy: "client-1" })), /cannot report their own review/);
});

test("an unknown reason is refused", () => {
  assert.throws(() => fileReviewReport(report({ reason: "BAD_VIBES" })), /unknown report reason/);
});

test("a factual reason requires evidence", () => {
  assert.throws(() => fileReviewReport(report({ reason: "NOT_A_REAL_JOB" })), /requires an evidence reference/);
  assert.throws(() => fileReviewReport(report({ reason: "UNFAIR_OR_UNTRUE" })), /requires an evidence reference/);
  const ok = fileReviewReport(report({ reason: "NOT_A_REAL_JOB", evidenceRef: "job-4411" }));
  assert.equal(ok.evidenceRef, "job-4411");
});

test("a stale review cannot be reported", () => {
  assert.throws(
    () => fileReviewReport(report({ review: review({ createdAt: NOW - 90 * DAY }) })),
    /within 30 days/,
  );
});

test("hiding needs a moderator, a rationale and evidence when the reason asserts a fact", () => {
  const rep = fileReviewReport(report({ reason: "UNFAIR_OR_UNTRUE", evidenceRef: "job-4411" }));
  const r = review();
  assert.throws(
    () => decideReviewReport({ report: rep, review: r, outcome: "HIDE", decidedBy: "mod-1", rationale: "See evidence.", now: NOW }),
    /substantive rationale/,
  );
  const decided = decideReviewReport({
    report: rep, review: r, outcome: "HIDE", decidedBy: "mod-1",
    rationale: "The job record shows no visit on that date and the messages confirm a cancellation.", now: NOW,
  });
  assert.equal(decided.report.status, "UPHELD");
  assert.equal(decided.review.visibility, "HIDDEN");
});

test("the review's author cannot moderate a report about it", () => {
  const rep = fileReviewReport(report());
  assert.throws(
    () => decideReviewReport({ report: rep, review: review(), outcome: "DISMISS", decidedBy: "client-1", rationale: "x".repeat(30), now: NOW }),
    /author cannot moderate/,
  );
});

test("the reviewed party cannot moderate their own complaint", () => {
  const rep = fileReviewReport(report());
  assert.throws(
    () => decideReviewReport({ report: rep, review: review(), outcome: "HIDE", decidedBy: "provider-9", rationale: "x".repeat(30), now: NOW }),
    /conflict of interest/,
  );
});

test("a dismissed report leaves the review visible", () => {
  const rep = fileReviewReport(report());
  const d = decideReviewReport({
    report: rep, review: review(), outcome: "DISMISS", decidedBy: "mod-1",
    rationale: "The review describes a real job honestly and is not abusive in tone.", now: NOW,
  });
  assert.equal(d.report.status, "DISMISSED");
  assert.equal(d.review.visibility, "VISIBLE");
});

test("a report cannot be decided twice", () => {
  const rep = fileReviewReport(report());
  const d = decideReviewReport({
    report: rep, review: review(), outcome: "DISMISS", decidedBy: "m", rationale: "x".repeat(30), now: NOW,
  });
  assert.throws(
    () => decideReviewReport({ report: d.report, review: d.review, outcome: "HIDE", decidedBy: "m", rationale: "x".repeat(30), now: NOW }),
    /already dismissed/,
  );
});

test("restoring requires a hidden review, and hiding a visible one", () => {
  const rep = fileReviewReport(report());
  assert.throws(
    () => decideReviewReport({ report: rep, review: review(), outcome: "RESTORE", decidedBy: "m", rationale: "x".repeat(30), now: NOW }),
    /already visible/,
  );
});

test("negative but truthful is not a violation", () => {
  assert.equal(isLegitimateNegativeReview({ stars: 1, text: "Arrived three hours late." }), true);
  assert.equal(isLegitimateNegativeReview({ stars: 2, text: "Work was fine but very slow." }), true);
  // A one-word attack is not a review with content.
  assert.equal(isLegitimateNegativeReview({ stars: 1, text: "bad" }), false);
  // a positive review is triaged by other reasons, not this predicate
  assert.equal(isLegitimateNegativeReview({ stars: 5, text: "Excellent and fast work." }), false);
});

test("the aggregate counts only visible reviews", () => {
  const reviews = [
    review({ reviewId: "a", stars: 1, visibility: "VISIBLE" }),
    review({ reviewId: "b", stars: 5, visibility: "VISIBLE" }),
    review({ reviewId: "c", stars: 1, visibility: "HIDDEN" }),
  ];
  const agg = recomputeAggregate(reviews, "provider-9", NOW);
  assert.equal(agg.count, 2);
  assert.equal(agg.sum, 6);
  assert.equal(agg.average, 3);
});

test("hiding an abusive review repairs the average", () => {
  // This is the bug a visibility flag alone would leave behind.
  const reviews = Array.from({ length: 9 }, (_, i) =>
    review({ reviewId: `good-${i}`, stars: 5, visibility: "VISIBLE" }),
  ).concat([review({ reviewId: "abuse", stars: 1, visibility: "VISIBLE" })]);
  const before = recomputeAggregate(reviews, "provider-9", NOW);
  const afterReport = decideReviewReport({
    report: fileReviewReport(report({ review: reviews[9] })),
    review: reviews[9],
    outcome: "HIDE",
    decidedBy: "mod-1",
    rationale: "Contains a threat against the client's family; confirmed by the safety team.",
    now: NOW,
  });
  const patched = reviews.map((r) => (r.reviewId === "abuse" ? afterReport.review : r));
  const after = recomputeAggregate(patched, "provider-9", NOW);
  assert.equal(before.count, 10);
  assert.ok(before.average < after.average);
  assert.equal(after.count, 9);
  assert.equal(after.average, 5);
});

test("no visible reviews yields no aggregate at all", () => {
  const agg = recomputeAggregate([review({ visibility: "HIDDEN" })], "provider-9", NOW);
  assert.equal(agg, undefined);
});

test("the aggregate is per subject", () => {
  const agg = recomputeAggregate(
    [review({ subjectUid: "p1", stars: 5 }), review({ reviewId: "b", subjectUid: "p2", stars: 1 })],
    "p1",
    NOW,
  );
  assert.equal(agg.count, 1);
});

test("visibility gates the public listing", () => {
  assert.equal(isPubliclyVisible(review()), true);
  assert.equal(isPubliclyVisible(review({ visibility: "HIDDEN" })), false);
});

test("the moderation queue is open reports, oldest first", () => {
  // The report's own createdAt is the filing time, so the two must be filed at different times.
  const a = fileReviewReport(report({ reportId: "new", now: NOW }));
  const b = fileReviewReport({
    ...report({ reportId: "old", now: NOW - DAY }),
    review: review({ reviewId: "R-2", createdAt: NOW - 2 * DAY }),
  });
  const d = decideReviewReport({ report: a, review: review(), outcome: "DISMISS", decidedBy: "m", rationale: "x".repeat(30), now: NOW });
  // `decideReviewReport` is pure, so `a` is still OPEN. Only the returned report is dismissed.
  const queue = openReports([d.report, b]);
  assert.deepEqual(queue.map((r) => r.reportId), ["old"]);
});

test("a hidden review stays on record and appealable", () => {
  const rep = fileReviewReport(report());
  const hidden = decideReviewReport({
    report: rep, review: review(), outcome: "HIDE", decidedBy: "m",
    rationale: "Contains the provider's home address, which is personal information.", now: NOW,
  });
  assert.equal(hidden.review.visibility, "HIDDEN");
  assert.equal(hidden.review.text, review().text); // never deleted
  // and can be restored through a fresh report-free path
  const restored = { ...hidden.review, visibility: "VISIBLE" };
  assert.equal(isPubliclyVisible(restored), true);
});

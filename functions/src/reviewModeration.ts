// PHASE 7 / brief §14 (moderation) — review moderation.
//
// `ratingsCore.ts` validates a rating and folds it into an aggregate with `applyRating`, which only
// ever *adds*. `guarantorReview.ts` covers guarantor endorsements. Nothing in the repository can
// hide, restore or remove an abusive review, and — more subtly — nothing can recompute a reputation
// after a review is hidden, so a hidden 1-star review would keep dragging the average down forever.
//
// That second problem is the reason this module owns the aggregate rather than just a flag on the
// review: `recomputeAggregate` folds only visible reviews through `applyRating`, so visibility and
// reputation cannot disagree.
//
// The integrity rule the brief cares most about is encoded in `decideReviewReport`:
//
//   **"Negative but truthful" is not a moderation ground.** A provider who dislikes a 1-star review
//   must not be able to have it removed for being unflattering. Only enumerated policy violations
//   justify hiding, and `NEGATIVE_CONTENT` is deliberately absent from the list of valid reasons
//   while `UNFAIR_OR_UNTRUE` survives only under an evidence requirement.

import { applyRating, type RatingAggregate } from "./ratingsCore.js";

export const REVIEW_REPORT_REASONS = [
  "HARASSMENT_OR_THREAT",
  "HATE_SPEECH",
  "PERSONAL_INFORMATION",
  "SPAM_OR_ADVERTISING",
  "NOT_A_REAL_JOB",
  "UNFAIR_OR_UNTRUE",
  "OFF_TOPIC",
] as const;
export type ReviewReportReason = (typeof REVIEW_REPORT_REASONS)[number];

/** Reasons that may be decided on the report alone, without evidence from the job record. */
const SELF_EVIDENT: readonly ReviewReportReason[] = [
  "HARASSMENT_OR_THREAT",
  "HATE_SPEECH",
  "PERSONAL_INFORMATION",
  "SPAM_OR_ADVERTISING",
];

/** Reasons that assert a fact about the world and therefore need proof. */
const EVIDENCE_REQUIRED: readonly ReviewReportReason[] = ["NOT_A_REAL_JOB", "UNFAIR_OR_UNTRUE"];

export interface ReviewRecord {
  reviewId: string;
  jobId: string;
  authorUid: string;
  subjectUid: string;
  stars: number;
  text: string;
  createdAt: number;
  /** Visibility. A hidden review stays on record and stays appealable; it is not deleted. */
  visibility: "VISIBLE" | "HIDDEN";
}

export interface ReviewReport {
  reportId: string;
  reviewId: string;
  reportedBy: string;
  reason: ReviewReportReason;
  /** Required when the reason is in EVIDENCE_REQUIRED. */
  evidenceRef?: string;
  createdAt: number;
  status: "OPEN" | "UPHELD" | "DISMISSED";
  decision?: {
    decidedBy: string;
    rationale: string;
    decidedAt: number;
  };
}

// ---------------------------------------------------------------------------------------------
// Filing a report
// ---------------------------------------------------------------------------------------------

/**
 * A report can be filed by the reviewed party, or by anyone who sees the review.
 *
 * Two refusals matter. The author cannot report their own review (that is a delete request in
 * disguise), and a report must declare a reason from the list. There is deliberately no "I do not
 * like it" reason.
 */
export function fileReviewReport(input: {
  reportId: string;
  review: ReviewRecord;
  reportedBy: string;
  reason: ReviewReportReason;
  evidenceRef?: string;
  now: number;
  /** Days after publication during which a report is accepted. */
  reportWindowDays: number;
}): ReviewReport {
  if (!input.reportId?.trim()) throw new Error("reportId is required");
  if (!input.reportedBy?.trim()) throw new Error("a report must record who filed it");
  if (!REVIEW_REPORT_REASONS.includes(input.reason)) {
    throw new Error(`unknown report reason: ${String(input.reason)}`);
  }
  if (input.reportedBy === input.review.authorUid) {
    throw new Error("an author cannot report their own review; delete the review instead");
  }
  if (EVIDENCE_REQUIRED.includes(input.reason) && !input.evidenceRef?.trim()) {
    throw new Error(
      `reason ${input.reason} asserts a fact and requires an evidence reference (a job record or message)`,
    );
  }
  const ageDays = (input.now - input.review.createdAt) / 86_400_000;
  if (ageDays > input.reportWindowDays) {
    throw new Error(
      `a review can only be reported within ${input.reportWindowDays} days of publication (this one is ${Math.floor(ageDays)} days old)`,
    );
  }
  return {
    reportId: input.reportId,
    reviewId: input.review.reviewId,
    reportedBy: input.reportedBy,
    reason: input.reason,
    evidenceRef: input.evidenceRef,
    createdAt: input.now,
    status: "OPEN",
  };
}

// ---------------------------------------------------------------------------------------------
// Deciding a report
// ---------------------------------------------------------------------------------------------

export type ModerationOutcome = "HIDE" | "RESTORE" | "DISMISS";

/**
 * Decide a report.
 *
 * Refusals that carry weight:
 *  - the moderator cannot be the review's author or subject (conflict of interest — this is the
 *    single most common way review moderation is captured by the party it is meant to constrain);
 *  - a self-evident violation may be upheld without evidence, but a factual claim may not;
 *  - a rationale is mandatory and must be substantive, because "hidden" with no reason is
 *    indistinguishable from censorship.
 */
export function decideReviewReport(input: {
  report: ReviewReport;
  review: ReviewRecord;
  outcome: ModerationOutcome;
  decidedBy: string;
  rationale: string;
  now: number;
}): { report: ReviewReport; review: ReviewRecord } {
  if (input.report.status !== "OPEN") {
    throw new Error(`this report is already ${input.report.status.toLowerCase()}`);
  }
  if (!input.decidedBy?.trim()) throw new Error("a moderation decision must record who made it");
  if (input.decidedBy === input.review.authorUid) throw new Error("the review's author cannot moderate a report about it");
  if (input.decidedBy === input.review.subjectUid) {
    throw new Error(
      "the party the review is about cannot moderate it; this is the conflict of interest that makes review systems untrustworthy",
    );
  }
  const rationale = (input.rationale ?? "").trim();
  if (rationale.length < 20) throw new Error("a moderation decision needs a substantive rationale");

  if (input.outcome === "HIDE") {
    const reason = input.report.reason;
    if (!SELF_EVIDENT.includes(reason) && !EVIDENCE_REQUIRED.includes(reason)) {
      throw new Error(`reason ${reason} cannot justify hiding a review`);
    }
    if (EVIDENCE_REQUIRED.includes(reason) && !input.report.evidenceRef?.trim()) {
      throw new Error(`hiding on the ground of ${reason} requires the evidence reference`);
    }
  }
  if (input.outcome === "RESTORE" && input.review.visibility === "VISIBLE") {
    throw new Error("this review is already visible");
  }

  const decision = { decidedBy: input.decidedBy, rationale, decidedAt: input.now };
  return {
    report: {
      ...input.report,
      status: input.outcome === "DISMISS" ? "DISMISSED" : "UPHELD",
      decision,
    },
    review: {
      ...input.review,
      visibility: input.outcome === "HIDE" ? "HIDDEN" : input.outcome === "RESTORE" ? "VISIBLE" : input.review.visibility,
    },
  };
}

/**
 * "Negative but truthful is not a violation."
 *
 * Exposed as a named predicate so a UI can explain why a report was refused, and so the rule has a
 * test rather than existing only as a comment.
 */
export function isLegitimateNegativeReview(review: Pick<ReviewRecord, "stars" | "text">): boolean {
  const hasContent = (review.text ?? "").trim().length >= 10;
  return review.stars <= 2 && hasContent;
}

// ---------------------------------------------------------------------------------------------
// Reputation, derived from visible reviews only
// ---------------------------------------------------------------------------------------------

/**
 * Recompute a subject's aggregate from their reviews.
 *
 * This is the function that makes hiding actually work. It uses `applyRating` from `ratingsCore` so
 * the arithmetic — integer stars in 1..5, two-decimal average — is identical to the incremental path,
 * and returns `undefined` when nothing is visible, which `displayRating` renders as "no rating yet"
 * rather than 0 stars.
 */
export function recomputeRatingBreakdown(
  reviews: readonly ReviewRecord[],
  subjectUid: string,
): Record<string, number> {
  const counts: Record<string, number> = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
  for (const review of reviews) {
    if (review.subjectUid !== subjectUid || review.visibility !== "VISIBLE") continue;
    if (!Number.isInteger(review.stars) || review.stars < 1 || review.stars > 5) continue;
    counts[String(review.stars)] += 1;
  }
  return counts;
}

export function recomputeAggregate(
  reviews: readonly ReviewRecord[],
  subjectUid: string,
  now: number,
): RatingAggregate | undefined {
  const visible = reviews.filter((r) => r.subjectUid === subjectUid && r.visibility === "VISIBLE");
  let aggregate: RatingAggregate | undefined;
  for (const review of visible) {
    aggregate = applyRating(aggregate ? { count: aggregate.count, sum: aggregate.sum } : undefined, review.stars, now);
  }
  return aggregate;
}

/** Whether a review may appear in a public profile listing. */
export function isPubliclyVisible(review: ReviewRecord): boolean {
  return review.visibility === "VISIBLE";
}

/** The queue an administrator works from: open reports, oldest first. */
export function openReports(reports: readonly ReviewReport[]): ReviewReport[] {
  return reports.filter((r) => r.status === "OPEN").sort((a, b) => a.createdAt - b.createdAt);
}

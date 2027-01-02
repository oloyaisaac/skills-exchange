// Requirement 40: worker performance statistics that are FAIR, not merely present.
//
// WHAT WAS WRONG. `worker_stats` held `{count, sum, average}` and nothing else. The profile showed
// "4.9 (42)" and that was the entire record of a worker's performance. Two things follow from that, and
// both are unfair in a way a worker cannot answer:
//
//   1. A RATING IS NOT A COMPLETION. Eleven people who never rated a worker are invisible. A worker who
//      finished forty jobs and was rated by three looks identical to one who finished three.
//
//   2. CANCELLATIONS ARE NOT ALL THE WORKER'S. `cancelJob` records `cancelledBy: "client" | "provider"`.
//      A resident who changes their mind, or books three people and picks one, produces cancellations
//      that would count against the worker on any naive "completed / total" rate. In this market that is
//      the common case, not the edge case -- and a metric that punishes a worker for a customer's change
//      of mind will push the best workers off the platform first, because they can go elsewhere.
//
// WHAT THIS MODULE DOES. It separates the three facts -- completed, cancelled by the worker, cancelled by
// the customer -- and refuses to compute a rate until there is enough evidence for one to mean anything.
// A worker with one completed job is not "100% completion"; they are new, and the honest thing to show is
// "new" rather than a perfect score that will collapse on their second job.
//
// WHAT IT DELIBERATELY DOES NOT DO. It does not rank workers, assign a score, or feed dispatch. Those are
// separate decisions with their own fairness questions (and `dispatch` already ranks by distance and
// rating), and folding a performance score into them would make this module a gatekeeping mechanism
// rather than a description.

/**
 * The fewest decided jobs before a completion rate is shown.
 *
 * Why five: below it a single cancellation moves the number by more than twenty points, which means the
 * rate describes the sample rather than the worker. Five is not a statistical threshold and is not
 * presented as one -- it is the point at which the number stops being noise, and the UI says why it is
 * hidden rather than showing a dash.
 */
export const MIN_JOBS_FOR_RATE = 5;

/** The public callable only samples up to this many decided jobs per request. */
export const MAX_DECIDED_JOBS_FOR_PUBLIC_PERFORMANCE = 500;
export const EXACT_DECIDED_JOBS_SCOPE = "every decided job";
export const SAMPLED_DECIDED_JOBS_SCOPE = `a sample of up to ${MAX_DECIDED_JOBS_FOR_PUBLIC_PERFORMANCE} decided jobs`;

/** The sample is not ordered, so never describe it as the "latest" jobs. */
export function performanceScopeForResultSize(resultSize: number): string {
  if (!Number.isSafeInteger(resultSize) || resultSize < 0) {
    throw new RangeError("resultSize must be a non-negative safe integer");
  }
  return resultSize >= MAX_DECIDED_JOBS_FOR_PUBLIC_PERFORMANCE
    ? SAMPLED_DECIDED_JOBS_SCOPE
    : EXACT_DECIDED_JOBS_SCOPE;
}

/** A job whose outcome is known. `cancelledBy` is the field `cancelJob` writes. */
export interface JobOutcome {
  status?: unknown;
  assignedProviderUid?: unknown;
  cancelledBy?: unknown;
}

export interface CompletionTally {
  /** Finished and paid out. The only unambiguous success. */
  completed: number;
  /** Cancelled by the worker. Counts against them, because it was their decision. */
  cancelledByWorker: number;
  /**
   * Cancelled by the customer. Reported, NOT counted against the worker.
   *
   * Kept as its own number rather than dropped, so a reader can see the full picture: a worker with
   * forty customer cancellations and thirty completions is not the same as one with thirty completions
   * and nothing else, even though both have the same rate.
   */
  cancelledByCustomer: number;
  /** Cancelled with no recorded author (older rows, or an operator action). Excluded from the rate. */
  cancelledUnattributed: number;
}

/**
 * Tally a worker's job outcomes from job documents.
 *
 * Only jobs assigned to this worker are considered: a job they never won is not their record. A job still
 * in progress is neither success nor failure and is not tallied at all -- counting open jobs as incomplete
 * would make a busy worker look worse than an idle one.
 */
export function tallyJobOutcomes(jobs: JobOutcome[], workerUid: string): CompletionTally {
  const tally: CompletionTally = {
    completed: 0,
    cancelledByWorker: 0,
    cancelledByCustomer: 0,
    cancelledUnattributed: 0,
  };
  for (const job of jobs) {
    if (String(job.assignedProviderUid ?? "") !== workerUid) continue;
    const status = String(job.status ?? "").toUpperCase();
    if (status === "COMPLETED") {
      tally.completed += 1;
      continue;
    }
    if (status !== "CANCELLED") continue;
    const by = String(job.cancelledBy ?? "").toLowerCase();
    if (by === "provider") tally.cancelledByWorker += 1;
    else if (by === "client") tally.cancelledByCustomer += 1;
    else tally.cancelledUnattributed += 1;
  }
  return tally;
}

export interface CompletionRate {
  /** True once there is enough evidence for the number to mean something. */
  shown: boolean;
  /** 0..1. Null when not shown. */
  rate: number | null;
  /** The whole-number percentage the UI renders. Null when not shown. */
  percent: number | null;
  /** How many decided jobs the rate is computed from. */
  decided: number;
  /** The sentence the UI shows when there is not yet enough evidence. Empty when shown. */
  notEnoughEvidence: string;
}

/**
 * Completion rate, computed only from decisions the worker was party to.
 *
 * The denominator is `completed + cancelledByWorker`. Customer cancellations and unattributed ones are
 * EXCLUDED from the denominator rather than counted as failures against the worker -- that exclusion is
 * the entire point of the requirement, and it is why the tally keeps them as separate counts instead of
 * lumping all cancellations together.
 */
export function completionRate(tally: CompletionTally): CompletionRate {
  const decided = tally.completed + tally.cancelledByWorker;
  if (decided < MIN_JOBS_FOR_RATE) {
    return {
      shown: false,
      rate: null,
      percent: null,
      decided,
      notEnoughEvidence: `Not enough jobs yet to show a rate (${decided} of ${MIN_JOBS_FOR_RATE}).`,
    };
  }
  const rate = tally.completed / decided;
  return {
    shown: true,
    rate,
    percent: Math.round(rate * 100),
    decided,
    notEnoughEvidence: "",
  };
}

/** A rating aggregate. `average` may be absent; `count` decides whether it means anything. */
export interface RatingSummary {
  count?: unknown;
  average?: unknown;
}

export interface RatingPresentation {
  /** The number to render, or null when there is not enough evidence -- never 0.0, which reads as "bad". */
  average: number | null;
  /** How many ratings it is based on. Always safe to show. */
  count: number;
  /** True for a worker with no ratings at all: "New" rather than a zero score. */
  isNew: boolean;
}

/**
 * Present a rating honestly.
 *
 * `0.0` for a worker nobody has rated is the single most common unfair statistic on a marketplace: it is
 * indistinguishable from a worker everyone rated badly. Absent is not zero, and the UI is given `null` so
 * it can say "New" instead.
 */
export function presentRating(summary: RatingSummary | undefined): RatingPresentation {
  const count = Math.max(0, Math.floor(Number(summary?.count ?? 0)) || 0);
  const raw = Number(summary?.average ?? 0);
  const plausible = Number.isFinite(raw) && raw >= 1 && raw <= 5;
  if (count === 0 || !plausible) {
    return { average: null, count, isNew: count === 0 };
  }
  return { average: Math.round(raw * 10) / 10, count, isNew: false };
}

/** Everything the profile row needs, assembled once so the screen cannot mix up which number is which. */
export interface PerformanceSummary {
  completed: number;
  cancelledByWorker: number;
  cancelledByCustomer: number;
  completion: CompletionRate;
  rating: RatingPresentation;
}

export function summarisePerformance(
  jobs: JobOutcome[],
  workerUid: string,
  rating: RatingSummary | undefined
): PerformanceSummary {
  const tally = tallyJobOutcomes(jobs, workerUid);
  return {
    completed: tally.completed,
    cancelledByWorker: tally.cancelledByWorker,
    cancelledByCustomer: tally.cancelledByCustomer,
    completion: completionRate(tally),
    rating: presentRating(rating),
  };
}

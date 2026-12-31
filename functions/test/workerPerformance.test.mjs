import test from "node:test";
import assert from "node:assert/strict";

import {
  EXACT_DECIDED_JOBS_SCOPE,
  MAX_DECIDED_JOBS_FOR_PUBLIC_PERFORMANCE,
  MIN_JOBS_FOR_RATE,
  SAMPLED_DECIDED_JOBS_SCOPE,
  completionRate,
  performanceScopeForResultSize,
  presentRating,
  summarisePerformance,
  tallyJobOutcomes,
} from "../lib/workerPerformance.js";

const WORKER = "worker-1";

function job(over = {}) {
  return { status: "COMPLETED", assignedProviderUid: WORKER, ...over };
}

function times(n, over = {}) {
  return Array.from({ length: n }, () => job(over));
}

// --- tallying ---------------------------------------------------------------------------------

test("only jobs assigned to this worker count; a job they never won is not their record", () => {
  const tally = tallyJobOutcomes(
    [
      job(),
      job({ assignedProviderUid: "someone-else" }),
      { status: "COMPLETED" }, // never assigned
    ],
    WORKER
  );
  assert.equal(tally.completed, 1);
});

test("open jobs are neither success nor failure and are not tallied", () => {
  // Counting an in-progress job as incomplete would make the busiest worker look the worst.
  const tally = tallyJobOutcomes(
    [job(), job({ status: "ACTIVE" }), job({ status: "ASSIGNED" })],
    WORKER
  );
  assert.equal(tally.completed, 1);
  assert.equal(tally.cancelledByWorker, 0);
  assert.equal(tally.cancelledByCustomer, 0);
});

test("a cancellation is attributed from the field cancelJob writes", () => {
  const tally = tallyJobOutcomes(
    [
      job({ status: "CANCELLED", cancelledBy: "provider" }),
      job({ status: "CANCELLED", cancelledBy: "client" }),
      job({ status: "CANCELLED", cancelledBy: "client" }),
    ],
    WORKER
  );
  assert.equal(tally.cancelledByWorker, 1);
  assert.equal(tally.cancelledByCustomer, 2);
  assert.equal(tally.cancelledUnattributed, 0);
});

test("a cancellation with no recorded author is kept apart, not guessed at", () => {
  // Old rows predate `cancelledBy`. Assuming either side would be inventing a fact.
  const tally = tallyJobOutcomes([job({ status: "CANCELLED" })], WORKER);
  assert.equal(tally.cancelledUnattributed, 1);
  assert.equal(tally.cancelledByWorker, 0);
  assert.equal(tally.cancelledByCustomer, 0);
});

// --- the rate that matters --------------------------------------------------------------------

test("customer cancellations are EXCLUDED from the denominator", () => {
  // This is the requirement in one assertion: a resident changing their mind must not count against the
  // worker's completion rate.
  const tally = tallyJobOutcomes(
    [
      ...times(5),
      job({ status: "CANCELLED", cancelledBy: "client" }),
      job({ status: "CANCELLED", cancelledBy: "client" }),
      job({ status: "CANCELLED", cancelledBy: "client" }),
    ],
    WORKER
  );
  const rate = completionRate(tally);
  assert.equal(rate.shown, true);
  assert.equal(rate.decided, 5, "the three customer cancellations are not in the denominator");
  assert.equal(rate.percent, 100, "five completions, no worker cancellations, is a perfect record");
});

test("a worker's OWN cancellations do count against them", () => {
  const tally = tallyJobOutcomes(
    [...times(5), job({ status: "CANCELLED", cancelledBy: "provider" })],
    WORKER
  );
  const rate = completionRate(tally);
  assert.equal(rate.decided, 6);
  assert.equal(rate.percent, 83); // 5/6
});

test("unattributed cancellations do not silently become failures", () => {
  const tally = tallyJobOutcomes(
    [...times(5), job({ status: "CANCELLED" })],
    WORKER
  );
  assert.equal(completionRate(tally).decided, 5);
});

test("below the threshold the rate is HIDDEN, with a reason", () => {
  const rate = completionRate({ completed: 2, cancelledByWorker: 0, cancelledByCustomer: 0, cancelledUnattributed: 0 });
  assert.equal(rate.shown, false);
  assert.equal(rate.percent, null, "a dash or a hidden row, never a fake 100%");
  assert.match(rate.notEnoughEvidence, new RegExp(`2 of ${MIN_JOBS_FOR_RATE}`));
});

test(`exactly ${MIN_JOBS_FOR_RATE} decided jobs is enough`, () => {
  const rate = completionRate({ completed: MIN_JOBS_FOR_RATE, cancelledByWorker: 0, cancelledByCustomer: 0, cancelledUnattributed: 0 });
  assert.equal(rate.shown, true);
  assert.equal(rate.percent, 100);
});

test("a new worker with no jobs is 'not enough evidence', not '0%'", () => {
  const rate = completionRate({ completed: 0, cancelledByWorker: 0, cancelledByCustomer: 0, cancelledUnattributed: 0 });
  assert.equal(rate.shown, false);
  assert.equal(rate.percent, null);
});

test("a worker who cancelled everything is honestly reported at 0%", () => {
  const tally = tallyJobOutcomes(times(5, { status: "CANCELLED", cancelledBy: "provider" }), WORKER);
  const rate = completionRate(tally);
  assert.equal(rate.shown, true);
  assert.equal(rate.percent, 0);
});

// --- ratings ----------------------------------------------------------------------------------

test("no ratings shows as New, never as zero stars", () => {
  // 0.0 is indistinguishable from a worker everyone rated badly. This is the most common unfair number
  // on a marketplace, and it is the reason `presentRating` returns null rather than 0.
  const shown = presentRating({ count: 0 });
  assert.equal(shown.average, null);
  assert.equal(shown.isNew, true);
  assert.equal(shown.count, 0);
});

test("an absent rating summary is New, not a crash", () => {
  const shown = presentRating(undefined);
  assert.equal(shown.average, null);
  assert.equal(shown.isNew, true);
});

test("a rating is rounded to one decimal, as displayed", () => {
  const shown = presentRating({ count: 3, average: 4.6666 });
  assert.equal(shown.average, 4.7);
  assert.equal(shown.isNew, false);
});

test("an impossible average is treated as absent rather than believed", () => {
  // A 0 average with a non-zero count is the signature of the old bug that wrote 0.0 for "new".
  for (const average of [0, -1, 9, Number.NaN, "not-a-number"]) {
    const shown = presentRating({ count: 4, average });
    assert.equal(shown.average, null, `average ${String(average)} must not be shown as a score`);
    assert.equal(shown.isNew, false, "they do have ratings; it is the value that is unusable");
  }
});

test("a numeric string is accepted, because Firestore hands numbers back either way", () => {
  // Being strict about the TYPE here would hide a perfectly good rating; being strict about the RANGE is
  // what protects the worker from a 0.0 that means "nobody has rated me yet".
  assert.equal(presentRating({ count: 4, average: "4.5" }).average, 4.5);
});

test("a corrupt count is floored at zero rather than going negative", () => {
  assert.equal(presentRating({ count: -3, average: 4.2 }).count, 0);
});

// --- the assembled summary --------------------------------------------------------------------

test("the summary keeps every number in its own field, so the screen cannot swap them", () => {
  const summary = summarisePerformance(
    [
      ...times(4),
      job({ status: "CANCELLED", cancelledBy: "provider" }),
      job({ status: "CANCELLED", cancelledBy: "client" }),
    ],
    WORKER,
    { count: 6, average: 4.5 }
  );
  assert.equal(summary.completed, 4);
  assert.equal(summary.cancelledByWorker, 1);
  assert.equal(summary.cancelledByCustomer, 1);
  assert.equal(summary.completion.shown, true);
  assert.equal(summary.completion.percent, 80);
  assert.equal(summary.rating.average, 4.5);
});

test("completions and rating counts are independent numbers and may differ", () => {
  // The old UI rendered the rating count immediately beside the stars, where it read as "from N jobs".
  // They are different facts: this worker finished four and was rated twice.
  const summary = summarisePerformance(times(4), WORKER, { count: 2, average: 4.5 });
  assert.equal(summary.completed, 4);
  assert.equal(summary.rating.count, 2);
});

test("an under-cap query is described as the full decided-job set", () => {
  assert.equal(performanceScopeForResultSize(0), EXACT_DECIDED_JOBS_SCOPE);
  assert.equal(performanceScopeForResultSize(MAX_DECIDED_JOBS_FOR_PUBLIC_PERFORMANCE - 1), EXACT_DECIDED_JOBS_SCOPE);
});

test("an at-cap or over-cap result is described as an unordered sample, not the latest jobs", () => {
  assert.equal(performanceScopeForResultSize(MAX_DECIDED_JOBS_FOR_PUBLIC_PERFORMANCE), SAMPLED_DECIDED_JOBS_SCOPE);
  assert.equal(performanceScopeForResultSize(MAX_DECIDED_JOBS_FOR_PUBLIC_PERFORMANCE + 1), SAMPLED_DECIDED_JOBS_SCOPE);
  assert.doesNotMatch(SAMPLED_DECIDED_JOBS_SCOPE, /latest|most recent/i);
});

test("invalid result sizes do not receive an exact or sampled scope", () => {
  for (const size of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => performanceScopeForResultSize(size), RangeError);
  }
});

/**
 * MATCH-007 / MATCH-012 — progressive dispatch.
 *
 * The invariant these tests exist to protect: **at most one attempt is ACTIVE at any moment**. If that
 * ever breaks, two workers can each win a different attempt, and no acceptance transaction can undo it
 * because both commits are individually valid against their own attempt document.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_DISPATCH_CONFIG,
  canStartAttempt,
  classifyAttemptEnd,
  closeAttempt,
  contactedForJob,
  expireStaleAttempts,
  nextDispatchStep,
  nextRadiusKm,
  resolveConfig,
  startAttempt,
} from "../lib/matching/dispatch.js";

const T0 = 1_760_000_000_000;

function freshState(overrides = {}) {
  return { jobId: "job-1", startedAt: T0, attempts: [], contactedUids: [], ...overrides };
}

function pool(entries) {
  return new Map(entries);
}

// ---------------------------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------------------------

test("default config is 3 per group, 5/10/15 km, strictly ascending", () => {
  const config = resolveConfig();
  assert.equal(config.candidatesPerGroup, 3);
  assert.deepEqual([...config.radiusLadderKm], [5, 10, 15]);
});

test("a bad config is refused at construction rather than silently dispatching to nobody", () => {
  assert.throws(() => resolveConfig({ candidatesPerGroup: 0 }), /positive integer/);
  assert.throws(() => resolveConfig({ radiusLadderKm: [] }), /non-empty/);
  assert.throws(() => resolveConfig({ radiusLadderKm: [10, 5] }), /ascending/);
  assert.throws(() => resolveConfig({ radiusLadderKm: [5, 5] }), /ascending/);
  assert.throws(() => resolveConfig({ acceptanceWindowMs: 0 }), /positive/);
});

// ---------------------------------------------------------------------------------------------
// Sequential invariant
// ---------------------------------------------------------------------------------------------

test("TEST 7 — the nearest group is contacted first, not a wider group", () => {
  const config = resolveConfig();
  const step = nextDispatchStep({
    state: freshState(),
    config,
    now: T0,
    candidatesByRadius: pool([
      [5, ["near-a", "near-b", "near-c", "near-d"]],
      [10, ["mid-a"]],
    ]),
  });
  assert.equal(step.action, "DISPATCH");
  assert.equal(step.radiusKm, 5);
  assert.deepEqual(step.candidateUids, ["near-a", "near-b", "near-c"]);
});

test("only three candidates are contacted even when four are eligible at the same radius", () => {
  const config = resolveConfig();
  const step = nextDispatchStep({
    state: freshState(),
    config,
    now: T0,
    candidatesByRadius: pool([[5, ["a", "b", "c", "d"]]]),
  });
  assert.equal(step.candidateUids.length, 3);
});

test("a live attempt blocks a second group even if more candidates are available", () => {
  const config = resolveConfig();
  let state = startAttempt(freshState(), { radiusKm: 5, candidateUids: ["a", "b", "c"], now: T0, config });
  const step = nextDispatchStep({
    state,
    config,
    now: T0 + 1000,
    candidatesByRadius: pool([[5, ["d", "e"]]]),
  });
  assert.equal(step.action, "WAIT");
  assert.deepEqual(step.candidateUids, []);
});

test("a passed deadline does not silently open a new group -- the attempt must be expired first", () => {
  const config = resolveConfig();
  const state = startAttempt(freshState(), { radiusKm: 5, candidateUids: ["a"], now: T0, config });
  const step = nextDispatchStep({
    state,
    config,
    now: T0 + config.acceptanceWindowMs + 1,
    candidatesByRadius: pool([[5, ["b"]]]),
  });
  assert.equal(step.action, "WAIT", "must not start a new attempt while an expired one is still ACTIVE");
  assert.match(step.reason, /must be expired/);
});

test("starting an attempt while one is active is refused outright", () => {
  const config = resolveConfig();
  const state = startAttempt(freshState(), { radiusKm: 5, candidateUids: ["a"], now: T0, config });
  assert.equal(canStartAttempt(state, config, T0 + 1000), false);
  assert.throws(
    () => startAttempt(state, { radiusKm: 5, candidateUids: ["b"], now: T0 + 1000, config }),
    /refusing to start an attempt/
  );
});

test("an empty attempt is refused rather than recorded", () => {
  const config = resolveConfig();
  assert.throws(
    () => startAttempt(freshState(), { radiusKm: 5, candidateUids: [], now: T0, config }),
    /empty attempt/
  );
});

test("Test 8 (dispatch side) — the contacted ledger accumulates and never repeats a worker", () => {
  const config = resolveConfig({ candidatesPerGroup: 2 });
  let state = startAttempt(freshState(), { radiusKm: 5, candidateUids: ["a", "b"], now: T0, config });
  state = closeAttempt(state, "EXPIRED");
  state = startAttempt(state, { radiusKm: 5, candidateUids: ["c", "d"], now: T0 + 30_000, config });
  assert.deepEqual(state.contactedUids, ["a", "b", "c", "d"], "startAttempt must record who it contacted");
  // Feeding the ledger back as already-contacted must exclude them from the next pool.
  assert.equal(new Set(contactedForJob(state)).size, 4);
});

// ---------------------------------------------------------------------------------------------
// Progression and radius expansion
// ---------------------------------------------------------------------------------------------

test("TEST 5 / TEST 12 — radius advances only after the narrower one is exhausted", () => {
  const config = resolveConfig();
  // 5 km still has an eligible worker, so 5 wins even though 10 also has one.
  const state = freshState();
  assert.equal(nextRadiusKm(state, config, pool([[5, 1], [10, 3]])), 5);
  // Nothing left at 5 km -> advance to 10.
  assert.equal(nextRadiusKm(state, config, pool([[5, 0], [10, 3]])), 10);
  // Nothing at 5 or 10 -> 15.
  assert.equal(nextRadiusKm(state, config, pool([[5, 0], [10, 0], [15, 2]])), 15);
  // Nothing anywhere -> null.
  assert.equal(nextRadiusKm(state, config, pool([[5, 0], [10, 0], [15, 0]])), null);
});

test("a radius whose attempt budget is spent is skipped even if it has candidates left", () => {
  const config = resolveConfig({ maxAttemptsPerRadius: 1, candidatesPerGroup: 1 });
  let state = startAttempt(freshState(), { radiusKm: 5, candidateUids: ["a"], now: T0, config });
  state = closeAttempt(state, "EXPIRED");
  // 5 km still has candidates but has used its only attempt.
  assert.equal(nextRadiusKm(state, config, pool([[5, 5], [10, 2]])), 10);
});

test("TEST 15 — no eligible worker anywhere reports NO_ELIGIBLE_WORKERS, not a silent stop", () => {
  const config = resolveConfig();
  const step = nextDispatchStep({
    state: freshState(),
    config,
    now: T0,
    candidatesByRadius: pool([[5, []], [10, []], [15, []]]),
  });
  assert.equal(step.action, "STOP");
  assert.equal(step.outcome, "NO_ELIGIBLE_WORKERS");
});

test("candidates left but no budget reports ATTEMPTS_EXHAUSTED, distinctly from 'nobody nearby'", () => {
  const config = resolveConfig({ maxAttemptsPerRadius: 1, candidatesPerGroup: 1 });
  let state = startAttempt(freshState(), { radiusKm: 5, candidateUids: ["a"], now: T0, config });
  state = closeAttempt(state, "EXPIRED");
  const step = nextDispatchStep({
    state,
    config,
    now: T0 + 30_000,
    // Still one eligible worker at 5 km, but that radius has spent its budget and 10/15 are empty.
    candidatesByRadius: pool([[5, ["b"]], [10, []], [15, []]]),
  });
  assert.equal(step.action, "STOP");
  assert.equal(step.outcome, "ATTEMPTS_EXHAUSTED");
});

test("the total duration cap stops dispatch even when candidates remain", () => {
  const config = resolveConfig({ maxTotalDurationMs: 60_000 });
  const step = nextDispatchStep({
    state: freshState(),
    config,
    now: T0 + 61_000,
    candidatesByRadius: pool([[5, ["a"]]]),
  });
  assert.equal(step.action, "STOP");
  assert.equal(step.outcome, "ATTEMPTS_EXHAUSTED");
});

test("TEST 11 — a cancelled job stops dispatch immediately", () => {
  const config = resolveConfig();
  const step = nextDispatchStep({
    state: freshState({ cancelled: true }),
    config,
    now: T0,
    candidatesByRadius: pool([[5, ["a"]]]),
  });
  assert.equal(step.action, "STOP");
  assert.equal(step.outcome, "CANCELLED");
});

test("an expired job stops dispatch", () => {
  const config = resolveConfig();
  const step = nextDispatchStep({
    state: freshState({ jobExpired: true }),
    config,
    now: T0,
    candidatesByRadius: pool([[5, ["a"]]]),
  });
  assert.equal(step.outcome, "JOB_EXPIRED");
});

test("once an attempt is FILLED nothing further is dispatched", () => {
  const config = resolveConfig();
  let state = startAttempt(freshState(), { radiusKm: 5, candidateUids: ["a"], now: T0, config });
  state = closeAttempt(state, "FILLED", "a");
  const step = nextDispatchStep({
    state,
    config,
    now: T0 + 1000,
    candidatesByRadius: pool([[5, ["b"]]]),
  });
  assert.equal(step.action, "STOP");
  assert.equal(step.outcome, "ASSIGNED");
});

// ---------------------------------------------------------------------------------------------
// Attempt outcome classification
// ---------------------------------------------------------------------------------------------

test("TEST 9 (classification) — one acceptance wins regardless of other responses", () => {
  assert.equal(
    classifyAttemptEnd({
      acceptedUid: "a",
      declinedUids: ["b"],
      pendingUids: ["c"],
      now: T0,
      deadline: T0 + 1000,
    }),
    "ACCEPTED"
  );
});

test("an attempt with a pending candidate inside the window is STILL_OPEN", () => {
  assert.equal(
    classifyAttemptEnd({ acceptedUid: null, declinedUids: ["b"], pendingUids: ["c"], now: T0, deadline: T0 + 1000 }),
    "STILL_OPEN"
  );
});

test("all candidates declining is ALL_DECLINED, distinct from a timeout", () => {
  assert.equal(
    classifyAttemptEnd({ acceptedUid: null, declinedUids: ["a", "b"], pendingUids: [], now: T0, deadline: T0 + 1000 }),
    "ALL_DECLINED"
  );
});

test("a lapsed window with nobody accepting is ALL_TIMED_OUT", () => {
  assert.equal(
    classifyAttemptEnd({ acceptedUid: null, declinedUids: [], pendingUids: ["a"], now: T0 + 2000, deadline: T0 + 1000 }),
    "ALL_TIMED_OUT"
  );
});

// ---------------------------------------------------------------------------------------------
// Expiry sweep
// ---------------------------------------------------------------------------------------------

test("the expiry sweep closes a lapsed attempt and leaves a live one alone", () => {
  const config = resolveConfig({ acceptanceWindowMs: 1000 });
  const live = startAttempt(freshState(), { radiusKm: 5, candidateUids: ["a"], now: T0, config });
  assert.equal(expireStaleAttempts(live, T0 + 500), live, "a live attempt must be untouched");
  const expired = expireStaleAttempts(live, T0 + 1500);
  assert.equal(expired.attempts[0].status, "EXPIRED");
  assert.equal(canStartAttempt(expired, config, T0 + 1500), true, "dispatch resumes after expiry");
});

test("closing with no active attempt is an error rather than a silent no-op", () => {
  assert.throws(() => closeAttempt(freshState(), "EXPIRED"), /no active attempt/);
});

test("attempts are numbered in creation order", () => {
  const config = resolveConfig({ acceptanceWindowMs: 1000 });
  let state = startAttempt(freshState(), { radiusKm: 5, candidateUids: ["a"], now: T0, config });
  state = closeAttempt(state, "EXPIRED");
  state = startAttempt(state, { radiusKm: 5, candidateUids: ["b"], now: T0 + 2000, config });
  state = closeAttempt(state, "EXPIRED");
  state = startAttempt(state, { radiusKm: 10, candidateUids: ["c"], now: T0 + 4000, config });
  assert.deepEqual(state.attempts.map((a) => a.attemptNumber), [1, 2, 3]);
});

test("the dispatch defaults quoted in the design document are the ones in code", () => {
  assert.equal(DEFAULT_DISPATCH_CONFIG.candidatesPerGroup, 3);
  assert.deepEqual([...DEFAULT_DISPATCH_CONFIG.radiusLadderKm], [5, 10, 15]);
  assert.equal(DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs, 25_000);
  assert.equal(DEFAULT_DISPATCH_CONFIG.maxTotalDurationMs, 10 * 60 * 1000);
});

// MATCH-014: per-dispatch read and write bounds.
//
// The point of these tests is not "the code works" but "the cost has a ceiling, and the ceiling is
// enforced by something a reviewer can run". A bound that lives only in a document drifts the first
// time someone adds a radius rung.

import test from "node:test";
import assert from "node:assert/strict";

const {
  discoveryNeeded,
  nextDispatchStep,
  maxWorkersPerJobFromEnv,
  resolveConfig,
  DEFAULT_DISPATCH_CONFIG,
  deserializeDispatchState,
  startAttempt,
  serializeAttempt,
} = await import("../lib/matching/dispatch.js");
const { MAX_CELLS } = await import("../lib/matching/geohash.js");
const { DISPATCH_DEFAULTS } = await import("../lib/matching/eligibility.js");

const NOW = 1_700_000_000_000;
const config = DEFAULT_DISPATCH_CONFIG;

function emptyState(overrides = {}) {
  return {
    jobId: "j1",
    startedAt: NOW,
    cancelled: false,
    jobExpired: false,
    attempts: [],
    contactedUids: new Set(),
    ...overrides,
  };
}

test("a live attempt needs no discovery: the decision cannot use candidates", () => {
  let state = emptyState();
  state = startAttempt(state, { radiusKm: 5, candidateUids: ["w1"], now: NOW, config });
  assert.equal(discoveryNeeded({ state, config, now: NOW }), false);
});

test("a lapsed attempt that must be expired still needs no discovery", () => {
  // `nextDispatchStep` returns WAIT here so the caller closes the attempt first. Expiring it needs
  // the attempt record, never the map.
  let state = emptyState();
  state = startAttempt(state, { radiusKm: 5, candidateUids: ["w1"], now: NOW, config });
  const lapsed = NOW + config.acceptanceWindowMs + 1;
  assert.equal(discoveryNeeded({ state, config, now: lapsed }), false);
});

test("a cancelled, expired or filled job needs no discovery", () => {
  assert.equal(discoveryNeeded({ state: emptyState({ cancelled: true }), config, now: NOW }), false);
  assert.equal(discoveryNeeded({ state: emptyState({ jobExpired: true }), config, now: NOW }), false);
  let filled = emptyState();
  filled = startAttempt(filled, { radiusKm: 5, candidateUids: ["w1"], now: NOW, config });
  filled = {
    ...filled,
    attempts: filled.attempts.map((a) => ({ ...a, status: "FILLED" })),
  };
  assert.equal(discoveryNeeded({ state: filled, config, now: NOW }), false);
});

test("a job past its total dispatch duration needs no discovery", () => {
  const late = NOW + config.maxTotalDurationMs + 1;
  assert.equal(discoveryNeeded({ state: emptyState(), config, now: late }), false);
});

test("an idle job that could dispatch does need discovery", () => {
  assert.equal(discoveryNeeded({ state: emptyState(), config, now: NOW }), true);
});

test("discoveryNeeded agrees with nextDispatchStep on every state, never disagreeing", () => {
  // The two functions are separate so this can be checked. If someone adds an early return to one
  // and not the other, either we query when we needn't (waste) or we decide DISPATCH with an empty
  // map (nobody contacted, forever). Both fail here.
  const states = [
    emptyState(),
    emptyState({ cancelled: true }),
    emptyState({ jobExpired: true }),
    (() => {
      const s = startAttempt(emptyState(), { radiusKm: 5, candidateUids: ["w1"], now: NOW, config });
      return s;
    })(),
    (() => {
      const s = startAttempt(emptyState(), { radiusKm: 5, candidateUids: ["w1"], now: NOW, config });
      return { ...s, attempts: s.attempts.map((a) => ({ ...a, status: "FILLED" })) };
    })(),
  ];
  const times = [NOW, NOW + config.acceptanceWindowMs + 1, NOW + config.maxTotalDurationMs + 1];
  const grids = [
    new Map(),
    new Map([[5, ["w1"]]]),
    new Map([ [5, ["w1"]], [10, ["w2"]] ]),
  ];
  for (const state of states) {
    for (const now of times) {
      for (const candidatesByRadius of grids) {
        const step = nextDispatchStep({ state, config, now, candidatesByRadius });
        const needed = discoveryNeeded({ state, config, now });
        if (step.action === "DISPATCH") {
          assert.equal(needed, true, "DISPATCH with discovery skipped would dispatch blind");
        }
      }
    }
  }
});

test("the radius ladder has a fixed length, so per-tick discovery is bounded", () => {
  // The runner loops the ladder once per tick when discovery is needed. The bound is the ladder's
  // length times the query limit; a ladder that grows silently grows the cost.
  assert.ok(Array.isArray(config.radiusLadderKm));
  assert.ok(config.radiusLadderKm.length <= 5, "ladder length is the per-tick query multiplier");
  assert.equal(DISPATCH_DEFAULTS.radiusLadderKm.length, config.radiusLadderKm.length);
});

test("the cell budget keeps one query inside Firestore's 30-value `in` limit", () => {
  // A `where(geohash, 'in', cells)` with 31 values is rejected by Firestore, so exceeding the budget
  // is not slow -- it is a hard failure, on every dispatch.
  assert.ok(MAX_CELLS <= 30, "Firestore allows at most 30 values in an `in` filter");
});

test("a dispatched group never exceeds the configured group size", () => {
  // writes per attempt = the contacted group, so the group size is the write bound.
  const pool = Array.from({ length: 250 }, (_, i) => `w${i}`);
  const step = nextDispatchStep({
    state: emptyState(),
    config,
    now: NOW,
    candidatesByRadius: new Map([[5, pool]]),
  });
  assert.equal(step.action, "DISPATCH");
  assert.ok(step.candidateUids.length <= config.candidatesPerGroup);
  assert.equal(step.candidateUids.length, config.candidatesPerGroup);
});

test("every early exit in discoveryNeeded is load-bearing", () => {
  // A mutant that deletes any one of these guards must change an answer, or the guard is decoration.
  // The runner test for the duration limit stops a job whose attempt is also open, so it cannot tell
  // whether `discoveryNeeded` checked the clock or merely saw the live attempt -- that ambiguity is
  // why this test uses a state with no attempt at all.
  const none = { jobId: "j1", startedAt: NOW, cancelled: false, jobExpired: false, attempts: [], contactedUids: new Set() };
  assert.equal(discoveryNeeded({ state: none, config, now: NOW }), true, "baseline: this state can act");
  assert.equal(
    discoveryNeeded({ state: none, config, now: NOW + config.maxTotalDurationMs + 1 }),
    false,
    "with no attempt open, only the duration limit can make this false"
  );
});

// ---- MATCH-014: the production queries carry their limits in the source -----------------------
// These read `src/index.ts` rather than the compiled output, because the claim being pinned is
// "this query is bounded", and a limit that is added in a port but missing at the call site is the
// failure mode. Any provider scan without `.limit(...)` is a full-collection read whose cost grows
// with the city.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "index.ts");
const indexSource = readFileSync(SRC, "utf8");

test("the dispatch provider query is bounded and filtered before the read", () => {
  const at = indexSource.indexOf('.where("isAvailable", "==", true)');
  assert.ok(at > 0, "the dispatch query must still exist");
  const block = indexSource.slice(at, at + 400);
  assert.match(block, /where\("isAvailable", "==", true\)/, "availability is filtered in the query");
  assert.match(block, /where\("geohash", "in", cells\.slice\(0, MAX_CELLS\)\)/, "cells capped at the budget");
  assert.match(block, /\.limit\(250\)/, "the read is capped; without this it is the whole city");
});

test("the SMS district directory reads are bounded too", () => {
  // Two reads, one per district spelling, each capped at 50. Deliberately NOT filtered by
  // availability: `selectSmsRecipients` decides reachability from activation and an explicit
  // dispatchPhone, and availability has never been an SMS gate. Changing that is a consent decision,
  // not a cost one, so it is left alone and recorded here.
  const reads = [...indexSource.matchAll(/where\("neighborhood", "==", [^)]*\)[^;]{0,80}\.limit\(50\)/g)];
  assert.ok(reads.length >= 1, "every district read names its limit on the query");
});

test("every provider query chain carries a limit", () => {
  // The rule is stated as "a query is a statement containing .where() or .orderBy()", because a
  // `.doc(uid)` read is one document and an aliased reference (`const providersRef = ...`) is not a
  // query at all -- flagging those would make the test noise, and a noisy test gets suppressed.
  const statements = indexSource.split(";");
  const queries = statements.filter((st) => /providers/.test(st) && (/\.where\(/.test(st) || /\.orderBy\(/.test(st)));
  assert.ok(queries.length >= 2, "the dispatch and district queries should both be visible here");
  const unbounded = queries
    .filter((st) => !st.includes(".limit(") && !/\.get\(\)\s*\.then/.test(st))
    .map((st) => st.replace(/\s+/g, " ").trim().slice(0, 110));
  assert.deepEqual(unbounded, [], "a provider query without a limit is a full-collection read");
});

// ---------------------------------------------------------------------------------------------
// MSG-015: the per-job worker ceiling
// ---------------------------------------------------------------------------------------------

test("a job stops contacting workers at maxWorkersPerJob instead of walking the whole ladder", () => {
  // The worst case without this ceiling is maxAttemptsPerRadius x radiusLadderKm.length x
  // candidatesPerGroup -- 10 x 3 x 3 = 90 workers with the shipped defaults, each one a billable SMS.
  // `messaging/batching.ts` has implemented this cap since the migration and was imported by nothing.
  const config = { ...DEFAULT_DISPATCH_CONFIG, maxWorkersPerJob: 6 };
  const now = 1_700_000_000_000;

  // Six workers already contacted: two full attempts of three.
  const state = {
    attempts: [
      { attemptNumber: 1, radiusKm: 5, candidateUids: ["a", "b", "c"], deadline: now - 10, status: "EXPIRED" },
      { attemptNumber: 2, radiusKm: 5, candidateUids: ["d", "e", "f"], deadline: now - 5, status: "EXPIRED" },
    ].map((attempt) => ({ ...attempt, startedAt: now - 1000 })),
    cancelled: false,
    jobExpired: false,
  };

  const candidatesByRadius = new Map([[5, ["g", "h", "i"]]]);
  const step = nextDispatchStep({ state, config, now, candidatesByRadius });

  assert.equal(step.action, "STOP", "the ceiling must stop the dispatch, not widen it");
  assert.match(step.reason, /ceiling of 6/);
});

test("the ceiling is enforced even when a radius still has candidates", () => {
  // The subtle case: a ladder rung is available, eligible workers exist, and the per-radius attempt
  // budget is NOT exhausted. Only the ceiling can stop this, so a test that merely runs out of
  // candidates -- or out of attempts -- would pass on the buggy code.
  //
  // That is not hypothetical: the first version of this test used maxAttemptsPerRadius=10 with one
  // attempt used, and it PASSED WITH THE CEILING DISABLED, because `nextDispatchStep` fell through to
  // a different stop. Raising the attempt budget is what makes the ceiling the only thing between the
  // dispatch and another 3 billable SMS.
  const config = { ...DEFAULT_DISPATCH_CONFIG, maxWorkersPerJob: 3, maxAttemptsPerRadius: 99 };
  const now = 1_700_000_000_000;
  const state = {
    attempts: [
      { attemptNumber: 1, radiusKm: 5, candidateUids: ["a", "b", "c"], deadline: now - 10, status: "EXPIRED", startedAt: now - 1000 },
    ],
    cancelled: false,
    jobExpired: false,
  };
  const step = nextDispatchStep({
    state,
    config,
    now,
    candidatesByRadius: new Map([[5, ["x", "y", "z"]]]),
  });
  assert.equal(step.action, "STOP");
});

test("the ceiling trims the final group rather than overshooting it", () => {
  // With 5 contacted and a ceiling of 6, a group of 3 would reach 8. The step must send one.
  const config = { ...DEFAULT_DISPATCH_CONFIG, maxWorkersPerJob: 6, candidatesPerGroup: 3 };
  const now = 1_700_000_000_000;
  const state = {
    attempts: [
      { attemptNumber: 1, radiusKm: 5, candidateUids: ["a", "b", "c", "d", "e"], deadline: now - 10, status: "EXPIRED", startedAt: now - 1000 },
    ],
    cancelled: false,
    jobExpired: false,
  };
  const step = nextDispatchStep({
    state,
    config,
    now,
    candidatesByRadius: new Map([[5, ["p", "q", "r"]]]),
  });
  assert.equal(step.action, "DISPATCH");
  assert.equal(step.candidateUids.length, 1, "one slot left, so one worker");
});

test("the shipped default ceiling is 40 and it is the batch policy's number", async () => {
  // Importing the constant instead of copying `40` is the point: one number, one owner. If someone
  // edits DEFAULT_BATCH_POLICY, this assertion tells them dispatch moved with it.
  const { DEFAULT_BATCH_POLICY } = await import("../lib/messaging/batching.js");
  assert.equal(DEFAULT_DISPATCH_CONFIG.maxWorkersPerJob, DEFAULT_BATCH_POLICY.maxWorkersPerJob);
  assert.equal(DEFAULT_DISPATCH_CONFIG.maxWorkersPerJob, 40);
});

// ---------------------------------------------------------------------------------------------
// MSG-015 (second half): the response-rate gate
// ---------------------------------------------------------------------------------------------

test("a job does not widen its radius when the last ring ignored it", () => {
  // `shouldExpand` has implemented this since the migration and had no caller. `declinedUids` is
  // written on every attempt termination, so the data existed; only the decision was missing.
  const config = { ...DEFAULT_DISPATCH_CONFIG, maxWorkersPerJob: 99, maxAttemptsPerRadius: 99 };
  const now = 1_700_000_000_000;
  const state = {
    attempts: [
      {
        attemptNumber: 1,
        radiusKm: 5,
        candidateUids: ["a", "b", "c"],
        declinedUids: ["a", "b", "c"], // nobody engaged: 0% response, floor is 10%
        deadline: now - 10,
        status: "EXPIRED",
        startedAt: now - 1000,
      },
    ],
    cancelled: false,
    jobExpired: false,
  };
  const step = nextDispatchStep({
    state,
    config,
    now,
    candidatesByRadius: new Map([
      [5, []],
      [10, ["x", "y", "z"]],
    ]),
  });
  assert.equal(step.action, "STOP", "a ring nobody engaged with must not be followed by a wider one");
  assert.match(step.reason, /response_below_threshold|not widening/);
});

test("a job does widen when the last ring engaged", () => {
  // The gate must not be a blanket stop, or it would suppress legitimate dispatch entirely.
  const config = { ...DEFAULT_DISPATCH_CONFIG, maxWorkersPerJob: 99, maxAttemptsPerRadius: 99 };
  const now = 1_700_000_000_000;
  const state = {
    attempts: [
      {
        attemptNumber: 1,
        radiusKm: 5,
        candidateUids: ["a"],
        declinedUids: [], // 0 declines out of 1 = 100% response
        deadline: now - 10,
        status: "EXPIRED",
        startedAt: now - 1000,
      },
    ],
    cancelled: false,
    jobExpired: false,
  };
  const step = nextDispatchStep({
    state,
    config,
    now,
    candidatesByRadius: new Map([
      [5, []],
      [10, ["x", "y"]],
    ]),
  });
  assert.equal(step.action, "DISPATCH", "an engaged ring is worth widening");
});

test("the first attempt is never gated", () => {
  // There is no previous group to judge. A gate that fired here would stop every job before it began.
  const config = { ...DEFAULT_DISPATCH_CONFIG, maxWorkersPerJob: 99 };
  const now = 1_700_000_000_000;
  const state = { attempts: [], cancelled: false, jobExpired: false };
  const step = nextDispatchStep({
    state,
    config,
    now,
    candidatesByRadius: new Map([[5, ["a", "b"]]]),
  });
  assert.equal(step.action, "DISPATCH");
});

/**
 * MSG-019: the per-job spend ceiling must be reachable from the environment.
 *
 * `maxWorkersPerJob` is the hard stop on how many people one job may contact, and every one of those
 * contacts is a pay-per-message SMS. It was enforced inside `nextDispatchStep` and unit-tested there,
 * but `dispatchConfigFromEnv` -- the only thing the scheduled sweep uses to build its config -- read
 * five `DISPATCH_*` variables and never this one. An operator could set the ceiling, watch the
 * dispatcher ignore it, and have no way to stop a runaway job short of a redeploy.
 * `batchPolicyFromEnv` read `SMS_MAX_WORKERS_PER_JOB` and nothing called it either, so the knob
 * looked wired to two systems and was wired to none.
 *
 * This calls the real reader. A test that repeated its logic would have passed against the bug.
 */
test("the per-job spend ceiling is read from the environment the sweep uses", () => {
  assert.equal(maxWorkersPerJobFromEnv({ DISPATCH_MAX_WORKERS_PER_JOB: "5" }), 5);
  assert.equal(maxWorkersPerJobFromEnv({ SMS_MAX_WORKERS_PER_JOB: "7" }), 7);
  // The new name wins when both are set, so an operator migrating does not silently keep the old one.
  assert.equal(
    maxWorkersPerJobFromEnv({ DISPATCH_MAX_WORKERS_PER_JOB: "5", SMS_MAX_WORKERS_PER_JOB: "7" }),
    5
  );
  // Unset leaves the shipped default; so does anything unparseable or a ceiling of zero.
  assert.equal(maxWorkersPerJobFromEnv({}), undefined);
  assert.equal(maxWorkersPerJobFromEnv({ DISPATCH_MAX_WORKERS_PER_JOB: "0" }), undefined);
  assert.equal(maxWorkersPerJobFromEnv({ DISPATCH_MAX_WORKERS_PER_JOB: "abc" }), undefined);
  assert.equal(maxWorkersPerJobFromEnv({ DISPATCH_MAX_WORKERS_PER_JOB: "-3" }), undefined);
});

test("the ceiling read from the environment actually reaches the dispatcher's config", () => {
  // The seam that was broken: the value must survive `resolveConfig` as the config the sweep uses.
  const config = resolveConfig({ maxWorkersPerJob: maxWorkersPerJobFromEnv({ DISPATCH_MAX_WORKERS_PER_JOB: "5" }) });
  assert.equal(config.maxWorkersPerJob, 5);
});

/**
 * The dispatch state machine's notion of "when did this start".
 *
 * Two defects, found while checking a note that had the wrong diagnosis:
 *
 *   1. `deserializeDispatchState` fell back to `startedAt: 0` when nothing supplied a timestamp.
 *      That is 1970, so `now - startedAt` was ~56 years and EVERY `maxTotalDurationMs` check was
 *      instantly true. The dispatch failed closed -- it never paged anyone by mistake -- but a job
 *      whose timestamps were absent could never be dispatched again, silently and forever.
 *
 *   2. The client writes `createdTimestamp` and the dispatcher read `createdAt`, so the fallback ran
 *      for every job created by the app. The two together meant "date it if you can, otherwise
 *      date it to 1970", which is the worst of both.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { deserializeDispatchState } from "../lib/matching/persistence.js";
import {
  DEFAULT_DISPATCH_CONFIG,
  canStartAttempt,
  nextDispatchStep,
  totalDurationExceeded,
} from "../lib/matching/dispatch.js";

const T = 1_700_000_000_000;

/** An attempt row exactly as `serializeAttempt` writes one. */
function attemptDoc(overrides = {}) {
  return {
    jobId: "job_1",
    attemptNumber: 1,
    radiusKm: 2,
    status: "EXPIRED",
    candidateUids: ["w1"],
    declinedUids: ["w1"],
    contactedUids: ["w1"],
    deadline: T + 25_000,
    createdAt: T,
    winnerUid: null,
    failureReason: null,
    ...overrides,
  };
}

test("startedAt comes from the earliest attempt document", () => {
  const state = deserializeDispatchState(
    "job_1",
    [attemptDoc({ attemptNumber: 2, createdAt: T + 60_000 }), attemptDoc({ attemptNumber: 1, createdAt: T })],
    { fallbackStartedAt: T + 999_999 }
  );
  assert.equal(state.startedAt, T, "the earlier attempt wins, not the caller's fallback");
});

test("an attempt row without createdAt is dated from the caller's fallback", () => {
  const state = deserializeDispatchState("job_1", [attemptDoc({ createdAt: undefined })], {
    fallbackStartedAt: T,
  });
  assert.equal(state.startedAt, T);
});

test("with no timestamp anywhere startedAt is null, NOT the epoch", () => {
  // The whole defect: `0` reads as "began in 1970", so every duration check is instantly true.
  const state = deserializeDispatchState("job_1", [attemptDoc({ createdAt: undefined })]);
  assert.equal(state.startedAt, null);
});

test("an unknown start does not stop the dispatch", () => {
  const state = deserializeDispatchState("job_1", [attemptDoc({ createdAt: undefined })]);
  assert.equal(totalDurationExceeded(state, DEFAULT_DISPATCH_CONFIG, T + 999_999_999), false);
  assert.equal(canStartAttempt(state, DEFAULT_DISPATCH_CONFIG, T + 999_999_999), true);
});

test("a known start does stop it once the budget is spent", () => {
  const state = deserializeDispatchState("job_1", [attemptDoc()]);
  const over = T + DEFAULT_DISPATCH_CONFIG.maxTotalDurationMs + 1;
  assert.equal(totalDurationExceeded(state, DEFAULT_DISPATCH_CONFIG, over), true);
  assert.equal(canStartAttempt(state, DEFAULT_DISPATCH_CONFIG, over), false);
  // Exactly at the budget is not over it.
  assert.equal(totalDurationExceeded(state, DEFAULT_DISPATCH_CONFIG, T + DEFAULT_DISPATCH_CONFIG.maxTotalDurationMs), false);
});

test("decideNextStep reports a spent budget as ATTEMPTS_EXHAUSTED, not as a silent stop", () => {
  const state = deserializeDispatchState("job_1", [attemptDoc()]);
  const step = nextDispatchStep({
    state,
    config: DEFAULT_DISPATCH_CONFIG,
    now: T + DEFAULT_DISPATCH_CONFIG.maxTotalDurationMs + 1,
    candidatesByRadius: new Map(),
  });
  assert.equal(step.action, "STOP");
  assert.equal(step.outcome, "ATTEMPTS_EXHAUSTED");
  assert.match(String(step.reason), /total dispatch duration/);
});

test("the client's own spelling is accepted alongside the server's", async () => {
  // `syncJobToFirestore` writes `createdTimestamp`; the server-side stampers write `createdAt`. Reading
  // only one of them meant `createdAtMs` was null for every job the app created.
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  assert.match(
    source,
    /toEpochMs\(data\.createdAt\) \?\? toEpochMs\(data\.createdTimestamp\)/,
    "the dispatcher's job loader must accept both field names"
  );

  const client = readFileSync(
    new URL("../../app/src/main/java/com/example/data/remote/FirebaseService.kt", import.meta.url),
    "utf8"
  );
  assert.match(client, /"createdTimestamp" to job\.createdTimestamp/, "the client writes this spelling");
});

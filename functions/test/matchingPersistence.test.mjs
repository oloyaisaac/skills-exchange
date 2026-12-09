// Tests for dispatch persistence (MATCH-007).
//
// The state machine's tests all pass with numbers. The database does not hand back numbers: a
// Timestamp reads back as an object with `toMillis()`, and `now < object` is silently `false`, so no
// attempt would ever expire. These tests exist because that failure cannot be seen in the state
// machine's own suite.

import test from "node:test";
import assert from "node:assert/strict";

import {
  toEpochMs,
  attemptDocumentId,
  serializeAttempt,
  deserializeDispatchState,
  activeAttemptDocuments,
  hasOverlappingAttempts,
} from "../lib/matching/persistence.js";
import {
  DEFAULT_DISPATCH_CONFIG,
  expireStaleAttempts,
  startAttempt,
  activeAttempt,
} from "../lib/matching/dispatch.js";

/** A stand-in for the Firestore Timestamp the Admin SDK reads back. */
const timestamp = (ms) => ({ toMillis: () => ms, seconds: Math.floor(ms / 1000), nanoseconds: 0 });

const baseState = {
  jobId: "job_1",
  startedAt: 1_800_000_000_000,
  attempts: [],
  contactedUids: [],
};

test("a Firestore Timestamp is converted to the milliseconds the state machine uses", () => {
  assert.equal(toEpochMs(timestamp(1_800_000_000_123)), 1_800_000_000_123);
});

test("a deadline read back as a Timestamp still expires the attempt", () => {
  // This is the whole point of the module. Build state, write it, read it back the way Firestore
  // returns it, and check the state machine can still act on the deadline.
  const now = 1_800_000_000_000;
  const started = startAttempt(baseState, {
    radiusKm: 5,
    candidateUids: ["w1", "w2"],
    now,
    config: DEFAULT_DISPATCH_CONFIG,
  });
  const attempt = activeAttempt(started);

  const document = serializeAttempt(started, attempt, { createdAt: now });
  const readBack = { ...document, deadline: timestamp(document.deadline), createdAt: timestamp(document.createdAt) };

  const rebuilt = deserializeDispatchState("job_1", [readBack]);
  assert.equal(activeAttempt(rebuilt).deadline, now + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs);

  // Before the deadline: still active. After it: expired. Both require a numeric deadline.
  const stillActive = expireStaleAttempts(rebuilt, now + 1000);
  assert.equal(activeAttempt(stillActive)?.status, "ACTIVE", "not yet due");

  const afterDeadline = now + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs + 1;
  const expired = expireStaleAttempts(rebuilt, afterDeadline);
  assert.equal(activeAttempt(expired), undefined, "an attempt past its deadline must expire");
  assert.equal(expired.attempts[0].status, "EXPIRED");
});

test("every timestamp shape a document may hold is understood", () => {
  const ms = 1_800_000_000_500;
  assert.equal(toEpochMs(ms), ms, "number");
  assert.equal(toEpochMs(new Date(ms)), ms, "Date");
  assert.equal(toEpochMs(timestamp(ms)), ms, "Timestamp");
  assert.equal(toEpochMs({ seconds: 1_800_000_000, nanoseconds: 500_000_000 }), ms, "serialised");
});

test("an unusable timestamp is null, never a guess", () => {
  // A string is rejected rather than parsed: `Date.parse` accepts far too much, and guessing would
  // make a corrupt row look fresh.
  for (const bad of [null, undefined, "1800000000000", Number.NaN, Number.POSITIVE_INFINITY, {}, { seconds: "x" }]) {
    assert.equal(toEpochMs(bad), null, JSON.stringify(bad));
  }
});

test("a timestamp object that throws is not allowed to crash the dispatcher", () => {
  const hostile = { toMillis: () => { throw new Error("boom"); } };
  assert.equal(toEpochMs(hostile), null);
});

test("attempt ids are deterministic so a retry overwrites rather than duplicates", () => {
  assert.equal(attemptDocumentId("job_1", 1), "dispatch_job_1_1");
  assert.equal(attemptDocumentId("job_1", 2), "dispatch_job_1_2");
  // Same input, same id — that is the whole property.
  assert.equal(attemptDocumentId("job_1", 1), attemptDocumentId("job_1", 1));
});

test("an invalid attempt id is refused", () => {
  assert.throws(() => attemptDocumentId("", 1));
  assert.throws(() => attemptDocumentId("job_1", 0));
  assert.throws(() => attemptDocumentId("job_1", 1.5));
});

test("the document carries the cumulative contacted ledger", () => {
  const now = 1_800_000_000_000;
  let state = startAttempt(baseState, { radiusKm: 5, candidateUids: ["w1", "w2"], now, config: DEFAULT_DISPATCH_CONFIG });
  state = { ...state, attempts: state.attempts.map((a) => ({ ...a, status: "EXPIRED" })) };
  state = startAttempt(state, { radiusKm: 5, candidateUids: ["w3"], now: now + 1, config: DEFAULT_DISPATCH_CONFIG });

  const document = serializeAttempt(state, state.attempts[1], { createdAt: now + 1 });
  assert.deepEqual(document.contactedUids.sort(), ["w1", "w2", "w3"]);
  assert.deepEqual(document.candidateUids, ["w3"]);
});

test("a state round-trips without losing who was contacted", () => {
  const now = 1_800_000_000_000;
  let state = startAttempt(baseState, { radiusKm: 5, candidateUids: ["w1", "w2"], now, config: DEFAULT_DISPATCH_CONFIG });
  const first = serializeAttempt(state, state.attempts[0], { createdAt: now });

  state = { ...state, attempts: state.attempts.map((a) => ({ ...a, status: "EXPIRED" })) };
  state = startAttempt(state, { radiusKm: 5, candidateUids: ["w3"], now: now + 1000, config: DEFAULT_DISPATCH_CONFIG });
  const second = serializeAttempt(state, state.attempts[1], { createdAt: now + 1000 });

  const rebuilt = deserializeDispatchState("job_1", [first, second]);
  assert.deepEqual(rebuilt.contactedUids.sort(), ["w1", "w2", "w3"]);
  assert.equal(rebuilt.attempts.length, 2);
  assert.equal(rebuilt.attempts[1].radiusKm, 5);
});

test("documents are ordered by attempt number, not by what Firestore returned", () => {
  // Firestore promises no order. If the dispatcher took the last document as "the latest attempt",
  // a reversed result would make it read attempt 1 as current and re-contact group 1.
  const now = 1_800_000_000_000;
  let state = startAttempt(baseState, { radiusKm: 5, candidateUids: ["w1"], now, config: DEFAULT_DISPATCH_CONFIG });
  const first = serializeAttempt(state, state.attempts[0], { createdAt: now });
  state = { ...state, attempts: state.attempts.map((a) => ({ ...a, status: "EXPIRED" })) };
  state = startAttempt(state, { radiusKm: 10, candidateUids: ["w2"], now: now + 1000, config: DEFAULT_DISPATCH_CONFIG });
  const second = serializeAttempt(state, state.attempts[1], { createdAt: now + 1000 });

  const rebuilt = deserializeDispatchState("job_1", [second, first]);
  assert.equal(rebuilt.attempts[0].attemptNumber, 1);
  assert.equal(rebuilt.attempts[1].attemptNumber, 2);
  assert.equal(rebuilt.attempts[1].radiusKm, 10);
});

test("an unknown status cannot hold dispatch open", () => {
  // A row we cannot understand must not block progress. Treating it as ACTIVE would stall the job;
  // dropping it entirely would restart numbering and re-contact its candidates.
  const document = {
    attemptNumber: 1,
    radiusKm: 5,
    status: "WHATEVER",
    candidateUids: ["w1"],
    contactedUids: ["w1"],
    deadline: timestamp(1_800_000_100_000),
    createdAt: timestamp(1_800_000_000_000),
  };
  const rebuilt = deserializeDispatchState("job_1", [document]);
  assert.equal(rebuilt.attempts[0].status, "EXPIRED");
  assert.equal(activeAttempt(rebuilt), undefined);
  assert.deepEqual(rebuilt.contactedUids, ["w1"], "its candidates stay in the ledger");
});

test("rows that cannot be reasoned about are skipped, and their absence is visible", () => {
  const good = {
    attemptNumber: 1,
    radiusKm: 5,
    status: "EXPIRED",
    candidateUids: ["w1"],
    contactedUids: ["w1"],
    deadline: 1_800_000_100_000,
    createdAt: 1_800_000_000_000,
  };
  const noDeadline = { ...good, attemptNumber: 2, deadline: null };
  const noNumber = { ...good, attemptNumber: undefined };
  const rebuilt = deserializeDispatchState("job_1", [good, noDeadline, noNumber, null]);
  assert.equal(rebuilt.attempts.length, 1);
  assert.equal(rebuilt.attempts[0].attemptNumber, 1);
});

test("the ledger unions the stored list and the candidate list", () => {
  // A hand-repaired document may have lost one of the two. Unioning means the worse case is an
  // over-cautious skip, never a re-contact.
  const document = {
    attemptNumber: 1,
    radiusKm: 5,
    status: "EXPIRED",
    candidateUids: ["w2"],
    contactedUids: ["w1"],
    deadline: 1_800_000_100_000,
    createdAt: 1_800_000_000_000,
  };
  assert.deepEqual(deserializeDispatchState("job_1", [document]).contactedUids.sort(), ["w1", "w2"]);
});

test("overlapping active attempts are reported, not resolved", () => {
  // Two ACTIVE rows are exactly the state the sequential invariant forbids. Picking one by document
  // order would mean the winner depends on Firestore's return order, so it is surfaced instead.
  const active = (n) => ({ attemptNumber: n, radiusKm: 5, status: "ACTIVE", candidateUids: ["w"], deadline: 1 });
  const documents = [active(1), active(2)];
  assert.equal(hasOverlappingAttempts(documents), true);
  assert.equal(activeAttemptDocuments(documents).length, 2);

  const fine = [active(1), { ...active(2), status: "EXPIRED" }];
  assert.equal(hasOverlappingAttempts(fine), false);
  assert.equal(activeAttemptDocuments(fine).length, 1);
});

test("an empty job has no attempts and no contacted workers", () => {
  const rebuilt = deserializeDispatchState("job_1", []);
  assert.deepEqual(rebuilt.attempts, []);
  assert.deepEqual(rebuilt.contactedUids, []);
});

test("an empty job's start time falls back rather than reading as 1970", () => {
  // `startedAt: 0` would make the total-duration limit think dispatch began in 1970 and stop it
  // immediately. The caller passes the job's own timestamp instead.
  const rebuilt = deserializeDispatchState("job_1", [], { fallbackStartedAt: 1_800_000_000_000 });
  assert.equal(rebuilt.startedAt, 1_800_000_000_000);
});

test("startedAt is the earliest attempt, not the first one returned", () => {
  const documents = [
    { attemptNumber: 2, radiusKm: 10, status: "EXPIRED", candidateUids: [], deadline: 3, createdAt: 2_000 },
    { attemptNumber: 1, radiusKm: 5, status: "EXPIRED", candidateUids: [], deadline: 2, createdAt: 1_000 },
  ];
  assert.equal(deserializeDispatchState("job_1", documents).startedAt, 1_000);
});

test("a serialised document contains no undefined that Firestore would reject", () => {
  const now = 1_800_000_000_000;
  const state = startAttempt(baseState, { radiusKm: 5, candidateUids: ["w1"], now, config: DEFAULT_DISPATCH_CONFIG });
  const document = serializeAttempt(state, state.attempts[0], { createdAt: now });
  const undefinedFields = Object.entries(document).filter(([, value]) => value === undefined).map(([k]) => k);
  assert.deepEqual(undefinedFields, [], "Firestore rejects undefined; absent must be null");
  assert.equal(document.winnerUid, null);
  assert.equal(document.failureReason, null);
});

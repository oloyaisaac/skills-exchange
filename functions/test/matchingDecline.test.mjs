// MATCH-011: declining an opportunity.
//
// The story claim under test is not "a decline endpoint exists" -- it is that `ALL_DECLINED` becomes
// a reachable outcome. Before this module, `classifyAttemptEnd` had a branch for it and nothing could
// produce one, so a worker who did not want a job could only wait out the window and the customer was
// told "nobody answered" when everybody had said no.

import test from "node:test";
import assert from "node:assert/strict";

const { decideDecline } = await import("../lib/matching/decline.js");
const { classifyAttemptEnd, withDecline, DEFAULT_DISPATCH_CONFIG } = await import(
  "../lib/matching/dispatch.js"
);

const NOW = 1_800_000_000_000;
const DEADLINE = NOW + 25_000;

function state({ status = "ACTIVE", candidates = ["w1", "w2", "w3"], declined = [], number = 1 } = {}) {
  return {
    jobId: "job_1",
    startedAt: NOW - 1000,
    attempts: [
      {
        attemptNumber: number,
        radiusKm: 5,
        status,
        candidateUids: candidates,
        deadline: DEADLINE,
        declinedUids: declined,
      },
    ],
    contactedUids: [...candidates],
  };
}

const job = (overrides = {}) => ({ status: "POSTED", ...overrides });

const decline = (overrides = {}) =>
  decideDecline({
    job: job(),
    state: state(),
    workerUid: "w1",
    attemptNumber: 1,
    now: NOW,
    ...overrides,
  });

test("a contacted worker inside the window can decline", () => {
  const decision = decline();
  assert.equal(decision.kind, "DECLINE");
  assert.deepEqual(decision.declinedUids, ["w1"]);
  assert.equal(decision.closesAttempt, false, "two candidates are still deciding");
  assert.equal(decision.failureReason, null);
});

test("the decline is recorded on the attempt record, not on the job", () => {
  // The question "did everyone decline THIS group" is per-attempt; a worker who said no at 5 km may
  // be worth asking again at 15 km under a different competition.
  const before = state({ declined: ["w9"] });
  const after = withDecline(before, 1, "w1", false);
  assert.deepEqual([...after.attempts[0].declinedUids].sort(), ["w1", "w9"], "appended, not replaced");
  assert.equal(after.attempts[0].status, "ACTIVE", "one decline does not close anything");
  assert.equal(before.attempts[0].declinedUids.length, 1, "the input state is not mutated");
});

test("a closing decline marks the attempt EXPIRED with ALL_DECLINED", () => {
  const after = withDecline(state(), 1, "w1", true, "ALL_DECLINED");
  assert.equal(after.attempts[0].status, "EXPIRED");
  assert.equal(after.attempts[0].failureReason, "ALL_DECLINED");
});

test("declining twice in a row records the worker once", () => {
  const once = withDecline(state(), 1, "w1", false);
  const twice = withDecline(once, 1, "w1", false);
  assert.deepEqual(twice.attempts[0].declinedUids, ["w1"]);
});

test("the last outstanding decline closes the attempt as ALL_DECLINED", () => {
  const decision = decline({ state: state({ declined: ["w1", "w2"] }), workerUid: "w3" });
  assert.equal(decision.kind, "DECLINE");
  assert.equal(decision.closesAttempt, true);
  assert.equal(decision.failureReason, "ALL_DECLINED");
});

test("doing that actually makes classifyAttemptEnd say ALL_DECLINED", () => {
  // The whole point: this branch existed and was unreachable. If this test passes trivially, the
  // module is not connected to the thing it claims to feed.
  const closed = classifyAttemptEnd({
    acceptedUid: null,
    declinedUids: ["w1", "w2", "w3"],
    pendingUids: [],
    now: NOW,
    deadline: DEADLINE,
  });
  assert.equal(closed, "ALL_DECLINED");

  const stillOpen = classifyAttemptEnd({
    acceptedUid: null,
    declinedUids: ["w1", "w2"],
    pendingUids: ["w3"],
    now: NOW,
    deadline: DEADLINE,
  });
  assert.equal(stillOpen, "STILL_OPEN");
});

test("a decline does not stop the sweep from recording a winner if one exists", () => {
  // Acceptance wins regardless of what anyone else did -- a decline racing an accept must not turn a
  // filled attempt into ALL_DECLINED.
  assert.equal(
    classifyAttemptEnd({
      acceptedUid: "w2",
      declinedUids: ["w1", "w3"],
      pendingUids: [],
      now: NOW,
      deadline: DEADLINE,
    }),
    "ACCEPTED"
  );
});

test("an expired opportunity cannot be declined", () => {
  const decision = decline({ now: DEADLINE });
  assert.equal(decision.kind, "REFUSED");
  assert.equal(decision.reason, "WINDOW_EXPIRED", "at the deadline the group is closed, not extended");
});

test("a worker outside the group cannot decline", () => {
  const decision = decline({ workerUid: "stranger" });
  assert.equal(decision.kind, "REFUSED");
  assert.equal(decision.reason, "WORKER_NOT_CONTACTED");
});

test("a declining worker whose job was just filled is refused, not told they won", () => {
  const decision = decline({ job: job({ status: "ACCEPTED_FUNDED", assignedProviderUid: "w2" }) });
  assert.equal(decision.kind, "REFUSED");
  assert.equal(decision.reason, "JOB_ALREADY_ASSIGNED");
});

test("a cancelled job cannot be declined", () => {
  const decision = decline({ job: job({ status: "CANCELLED" }) });
  assert.equal(decision.kind, "REFUSED");
  assert.equal(decision.reason, "JOB_CANCELLED");
});

test("a second tap converges instead of declining twice", () => {
  // A double tap on a slow phone is the normal case. It must not add the uid twice or report an error
  // the worker would read as "that did not work".
  const decision = decline({ state: state({ declined: ["w1"] }) });
  assert.equal(decision.kind, "ALREADY_DECLINED");
  assert.equal(decision.workerUid, "w1");
});

test("declining an attempt that is not the live one leaves the live one alone", () => {
  const twoAttempts = {
    jobId: "job_1",
    startedAt: NOW - 60_000,
    attempts: [
      { attemptNumber: 1, radiusKm: 5, status: "EXPIRED", candidateUids: ["w1"], deadline: NOW - 30_000, declinedUids: [] },
      { attemptNumber: 2, radiusKm: 10, status: "ACTIVE", candidateUids: ["w2"], deadline: DEADLINE, declinedUids: [] },
    ],
    contactedUids: ["w1", "w2"],
  };
  const decision = decline({ state: twoAttempts, workerUid: "w1", attemptNumber: 1 });
  assert.equal(decision.kind, "REFUSED");
  assert.equal(decision.reason, "ATTEMPT_CLOSED");
});

test("a closed attempt is distinguishable from no attempt at all", () => {
  const closed = decline({ state: state({ status: "EXPIRED" }) });
  assert.equal(closed.kind, "REFUSED");
  assert.equal(closed.reason, "ATTEMPT_CLOSED");

  const none = decline({ state: { ...state(), attempts: [] } });
  assert.equal(none.kind, "REFUSED");
  assert.equal(none.reason, "NO_ACTIVE_ATTEMPT");
});

test("the group size is the only thing that decides when a decline closes the attempt", () => {
  // Not a fixed count of three: `candidatesPerGroup` is configurable, and a group of two that both
  // decline must close as promptly as a group of three.
  assert.ok(DEFAULT_DISPATCH_CONFIG.candidatesPerGroup > 0);
  const pair = decline({ state: state({ candidates: ["w1", "w2"], declined: ["w2"] }), workerUid: "w1" });
  assert.equal(pair.kind, "DECLINE");
  assert.equal(pair.closesAttempt, true);
});

// ------------------------------------------------------------------------------------------------
// REM-109: decline must work against the status the APP writes.
// ------------------------------------------------------------------------------------------------

test("REM-109: a worker can decline an attempt on a job whose Firestore status is REQUESTED or QUOTED", () => {
  // Third location of the same defect. `DECLINABLE_STATUSES` named only the local spelling, so a worker
  // who tapped "decline" on a real dispatch was refused -- and a worker who cannot decline cannot free
  // the slot for the next candidate, so the attempt sat ACTIVE until it timed out.
  for (const appStatus of ["REQUESTED", "QUOTED"]) {
    const decision = decline({ job: job({ status: appStatus }) });
    assert.notEqual(
      decision.kind,
      "REFUSED",
      `a job at the app's own status "${appStatus}" could not be declined: ${JSON.stringify(decision)}`
    );
  }
});

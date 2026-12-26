// Tests for atomic job acceptance (MATCH-008).
//
// The story is a race, so the decisive tests are the ones a single-threaded unit test can still
// express: the same request twice converges, a loser stays lost on retry, and every refusal is a
// named reason rather than a generic failure. The transaction itself is covered by the emulator
// suite, which runs two acceptances concurrently against real Firestore.

import test from "node:test";
import assert from "node:assert/strict";

import {
  ACCEPTANCE_ASSIGNMENT_STATUS,
  ACCEPTANCE_ESCROW_STATUS,
  decideAcceptance,
  filledAttempt,
  losersToNotify,
} from "../lib/matching/acceptance.js";
import { startAttempt, closeAttempt, DEFAULT_DISPATCH_CONFIG } from "../lib/matching/dispatch.js";

const NOW = 1_800_000_000_000;
const WORKER = "w1";
const OTHER = "w2";

/** State with one ACTIVE attempt containing WORKER and OTHER, deadline in the future. */
function liveState(overrides = {}) {
  const started = startAttempt(
    { jobId: "job_1", startedAt: NOW, attempts: [], contactedUids: [] },
    { radiusKm: 5, candidateUids: [WORKER, OTHER], now: NOW, config: DEFAULT_DISPATCH_CONFIG }
  );
  return { ...started, ...overrides };
}

const postableJob = { status: "POSTED" };

const input = (overrides = {}) => ({
  job: postableJob,
  state: liveState(),
  workerUid: WORKER,
  attemptNumber: 1,
  now: NOW + 1000,
  ...overrides,
});

test("a contacted worker inside the window wins", () => {
  const decision = decideAcceptance(input());
  assert.equal(decision.kind, "ACCEPT");
  if (decision.kind !== "ACCEPT") return;
  assert.equal(decision.attempt.attemptNumber, 1);
  assert.equal(decision.assignment.assignedProviderUid, WORKER);
});

test("the assignment writes the same fields the owner-hire path writes", () => {
  // `Daos.assignProvider` writes assignedProviderId, assignedProviderUid, assignedProviderName,
  // status and escrowStatus. This path writes the identity and status fields; the name comes from
  // the provider row at read time. A path that wrote a DIFFERENT field would leave every screen
  // reading a stale job -- that is the failure the brief forbids most explicitly.
  const decision = decideAcceptance(input());
  assert.equal(decision.kind, "ACCEPT");
  if (decision.kind !== "ACCEPT") return;
  assert.deepEqual(Object.keys(decision.assignment).sort(), [
    "assignedProviderId",
    "assignedProviderUid",
    "escrowStatus",
    "status",
  ]);
  assert.equal(decision.assignment.status, ACCEPTANCE_ASSIGNMENT_STATUS);
  assert.equal(decision.assignment.escrowStatus, ACCEPTANCE_ESCROW_STATUS);
  // The canonical values the rules and the client's state machine expect, not display labels.
  assert.equal(decision.assignment.status, "ACCEPTED_FUNDED");
  assert.equal(decision.assignment.escrowStatus, "DEPOSIT_PROMPTED");
});

test("the winner's own retry converges instead of failing", () => {
  // A dropped response, a retried call, a double tap: all must end in the same state.
  const assigned = { status: "ACCEPTED_FUNDED", assignedProviderUid: WORKER, assignedProviderId: WORKER };
  const decision = decideAcceptance(input({ job: assigned }));
  assert.equal(decision.kind, "ALREADY_WON");
  if (decision.kind !== "ALREADY_WON") return;
  assert.equal(decision.workerUid, WORKER);
});

test("a retry from the loser stays lost", () => {
  // The asymmetry that matters: retrying must not be a way to win after losing.
  const assigned = { status: "ACCEPTED_FUNDED", assignedProviderUid: WORKER, assignedProviderId: WORKER };
  const decision = decideAcceptance(input({ job: assigned, workerUid: OTHER }));
  assert.equal(decision.kind, "REFUSED");
  if (decision.kind !== "REFUSED") return;
  assert.equal(decision.reason, "JOB_ALREADY_ASSIGNED");
});

test("a job assigned to a catalogue row with no uid behind it is not claimable", () => {
  // `assignProvider` permits a null workerUid for seed data. Nobody can claim such a job by uid, and
  // treating "no uid" as "unassigned" would let any candidate take it.
  const decision = decideAcceptance(
    input({ job: { status: "ACCEPTED_FUNDED", assignedProviderId: "prov_1", assignedProviderUid: null } })
  );
  assert.equal(decision.kind, "REFUSED");
  if (decision.kind !== "REFUSED") return;
  assert.equal(decision.reason, "JOB_ALREADY_ASSIGNED");
});

test("a worker who was not contacted cannot accept", () => {
  const decision = decideAcceptance(input({ workerUid: "stranger" }));
  assert.equal(decision.kind, "REFUSED");
  if (decision.kind !== "REFUSED") return;
  assert.equal(decision.reason, "WORKER_NOT_CONTACTED");
});

test("an acceptance after the deadline is refused, however close", () => {
  const state = liveState();
  const deadline = state.attempts[0].deadline;

  const justInside = decideAcceptance(input({ state, now: deadline - 1 }));
  assert.equal(justInside.kind, "ACCEPT", "one millisecond before the deadline still wins");

  const atDeadline = decideAcceptance(input({ state, now: deadline }));
  assert.equal(atDeadline.kind, "REFUSED");
  if (atDeadline.kind !== "REFUSED") return;
  assert.equal(atDeadline.reason, "WINDOW_EXPIRED", "the deadline itself is already too late");
});

test("a cancelled job is refused with its own reason", () => {
  for (const status of ["CANCELLED", "CANCELED", "cancelled"]) {
    const decision = decideAcceptance(input({ job: { status } }));
    assert.equal(decision.kind, "REFUSED");
    if (decision.kind !== "REFUSED") return;
    assert.equal(decision.reason, "JOB_CANCELLED", status);
  }
});

test("a job in a status that is not open is refused", () => {
  for (const status of ["DRAFT", "WORKER_SELECTED", "IN_PROGRESS", "COMPLETED", "OPEN", ""]) {
    const decision = decideAcceptance(input({ job: { status } }));
    assert.equal(decision.kind, "REFUSED", status);
    if (decision.kind !== "REFUSED") return;
    assert.equal(decision.reason, "JOB_NOT_DISPATCHABLE", status);
  }
});

test("QUOTING is still acceptable, because the job is still open", () => {
  const decision = decideAcceptance(input({ job: { status: "QUOTING" } }));
  assert.equal(decision.kind, "ACCEPT");
});

test("a deleted job is refused rather than treated as an error", () => {
  const decision = decideAcceptance(input({ job: null }));
  assert.equal(decision.kind, "REFUSED");
  if (decision.kind !== "REFUSED") return;
  assert.equal(decision.reason, "JOB_NOT_FOUND");
});

test("a closed attempt is refused as closed, not as missing", () => {
  const closed = closeAttempt(liveState(), "EXPIRED");
  const decision = decideAcceptance(input({ state: closed }));
  assert.equal(decision.kind, "REFUSED");
  if (decision.kind !== "REFUSED") return;
  assert.equal(decision.reason, "ATTEMPT_CLOSED");
});

test("accepting a stale attempt number is refused", () => {
  // The client believes it is answering attempt 1 while attempt 2 is the open one.
  const state = liveState();
  const decision = decideAcceptance(input({ state, attemptNumber: 0 }));
  assert.equal(decision.kind, "REFUSED");
  if (decision.kind !== "REFUSED") return;
  assert.equal(decision.reason, "ATTEMPT_CLOSED");
});

test("an acceptance with no open opportunity says so", () => {
  const empty = { jobId: "job_1", startedAt: NOW, attempts: [], contactedUids: [] };
  const decision = decideAcceptance(input({ state: empty }));
  assert.equal(decision.kind, "REFUSED");
  if (decision.kind !== "REFUSED") return;
  assert.equal(decision.reason, "NO_ACTIVE_ATTEMPT");
});

test("the job-state checks come before the worker-state checks", () => {
  // Both are true: the job is cancelled AND this worker was never contacted. The customer-facing
  // fact ("this job is gone") is the more useful answer, and it is also the one that does not tell
  // a stranger anything about the dispatch.
  const decision = decideAcceptance(
    input({ job: { status: "CANCELLED" }, workerUid: "stranger", state: liveState() })
  );
  assert.equal(decision.kind, "REFUSED");
  if (decision.kind !== "REFUSED") return;
  assert.equal(decision.reason, "JOB_CANCELLED");
});

test("filledAttempt closes the active attempt and names the winner", () => {
  const filled = filledAttempt(liveState(), WORKER);
  assert.ok(filled);
  assert.equal(filled.attempt.status, "FILLED");
  assert.equal(filled.winnerUid, WORKER);
  assert.equal(filled.attempt.attemptNumber, 1);
});

test("filledAttempt refuses a winner who was never a candidate", () => {
  assert.throws(() => filledAttempt(liveState(), "stranger"), /was not a candidate/);
});

test("filledAttempt on a closed attempt returns null rather than throwing", () => {
  // The acceptance already happened; reporting a lost race here would be a lie.
  assert.equal(filledAttempt(closeAttempt(liveState(), "FILLED", WORKER), WORKER), null);
});

test("only the losers in the winning attempt are notified", () => {
  const attempt = liveState().attempts[0];
  assert.deepEqual(losersToNotify(attempt, WORKER), [OTHER]);
  // The winner is not told the opportunity closed.
  assert.ok(!losersToNotify(attempt, WORKER).includes(WORKER));
});

test("the decision is a pure function of its inputs", () => {
  // Same inputs, same answer -- no hidden clock, no module state.
  const a = decideAcceptance(input());
  const b = decideAcceptance(input());
  assert.deepEqual(a, b);
});

test("the device clock is not an input, only the server's now", () => {
  // There is no field on the input for a client-supplied time. This test exists to fail loudly if
  // one is ever added: the acceptance window is the server's to measure.
  const keys = Object.keys(input()).sort();
  assert.deepEqual(keys, ["attemptNumber", "job", "now", "state", "workerUid"]);
});

// ------------------------------------------------------------------------------------------------
// REM-109: acceptance must work against the status the APP writes, not only the local spelling.
// ------------------------------------------------------------------------------------------------

test("REM-109: a worker can accept a job whose Firestore status is REQUESTED or QUOTED", () => {
  // THE production bug, second location. `ACCEPTABLE_STATUSES` named only the LOCAL spelling
  // ("POSTED"/"QUOTING") while the app writes "REQUESTED"/"QUOTED", so a worker tapping "accept" on a
  // real dispatch was refused JOB_NOT_DISPATCHABLE -- and the client swallowed the refusal, so the tap
  // appeared to do nothing. Every fixture here used the local spelling, which is why it passed.
  for (const appStatus of ["REQUESTED", "QUOTED"]) {
    const decision = decideAcceptance(input({ job: { status: appStatus } }));
    assert.equal(decision.kind, "ACCEPT", `a job at the app's own status "${appStatus}" could not be accepted`);
  }
});

test("REM-109: a hired or closed job is still refused, in either vocabulary", () => {
  // Widening the allowlist must not swallow the states that must stay out. Each of these is checked
  // with a worker who was contacted, so the refusal is about the JOB's state and not about the worker.
  for (const closedStatus of ["CANCELLED", "EXPIRED"]) {
    const decision = decideAcceptance(input({ job: { status: closedStatus } }));
    assert.equal(decision.kind, "REFUSED", `${closedStatus} was acceptable`);
    assert.equal(decision.reason, "JOB_CANCELLED");
  }
  // A hired job with a DIFFERENT worker is already covered above; this pins that the local spelling of
  // "hired" is refused too, so the fix cannot be read as "accept anything".
  const hiredLocally = decideAcceptance(
    input({ job: { status: "WORKER_SELECTED", assignedProviderUid: OTHER, assignedProviderId: OTHER } })
  );
  assert.equal(hiredLocally.kind, "REFUSED");
  assert.equal(hiredLocally.reason, "JOB_ALREADY_ASSIGNED");
});


  test(`FULL-025: moneyMovementFrozen refuses a new assignment`, () => {
    const result = decideAcceptance(input({ job: { ...postableJob, moneyMovementFrozen: true } }));
    assert.equal(result.kind, "REFUSED");
    assert.equal(result.reason, "JOB_PAUSED");
  });
  test(`FULL-025: moneyMovementFrozen does not turn a winner retry into failure`, () => {
    const result = decideAcceptance(input({ job: { ...postableJob, moneyMovementFrozen: true, assignedProviderUid: WORKER } }));
    assert.equal(result.kind, "ALREADY_WON");
  });
  test(`FULL-025: timersSuspended refuses a new assignment`, () => {
    const result = decideAcceptance(input({ job: { ...postableJob, timersSuspended: true } }));
    assert.equal(result.kind, "REFUSED");
    assert.equal(result.reason, "JOB_PAUSED");
  });
  test(`FULL-025: timersSuspended does not turn a winner retry into failure`, () => {
    const result = decideAcceptance(input({ job: { ...postableJob, timersSuspended: true, assignedProviderUid: WORKER } }));
    assert.equal(result.kind, "ALREADY_WON");
  });

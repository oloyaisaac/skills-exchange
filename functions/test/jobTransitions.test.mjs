import test from "node:test";
import assert from "node:assert/strict";

import {
  JOB_STATES,
  TRANSITIONS,
  availableTo,
  canTransition,
  decideTransition,
  graphVerdict,
  isTerminal,
  resolveActors,
  toLocal,
} from "../lib/jobTransitions.js";

const OWNER = "uid_owner";
const WORKER = "uid_worker";
const STRANGER = "uid_stranger";
const parties = { ownerUid: OWNER, workerUid: WORKER };

// ------------------------------------------------------------------------------------------------
// T5: the server must not depend on the client's copy of the state machine.
// ------------------------------------------------------------------------------------------------

test("T5: both vocabularies normalise into the same graph", () => {
  // REM-109's root cause, one layer up. A table written against one spelling refuses legitimate moves on
  // rows written in the other.
  assert.equal(toLocal("REQUESTED"), "POSTED");
  assert.equal(toLocal("QUOTED"), "QUOTING");
  assert.equal(toLocal("QUOTE_ACCEPTED"), "WORKER_SELECTED");
  assert.equal(canTransition("QUOTE_ACCEPTED", "IN_PROGRESS"), false, "selection is not funding/work-start authority");
  assert.equal(toLocal("ACCEPTED_FUNDED"), "ACCEPTED");
  assert.equal(toLocal("RELEASED"), "PAYMENT_RELEASED");
  assert.equal(toLocal("WORK_COMPLETED"), "COMPLETED");
  assert.equal(toLocal("requested"), "POSTED", "case must not matter");
  // And a local spelling maps to itself, so a mixed document works either way.
  assert.equal(toLocal("POSTED"), "POSTED");
});

test("T5: an unknown status cannot move anywhere", () => {
  // The alternative -- treating an unrecognised value as "probably fine" -- is how a corrupted document
  // becomes a completed job.
  assert.equal(canTransition("BANANA", "COMPLETED"), false);
  assert.equal(canTransition("POSTED", "BANANA"), false);
  assert.equal(canTransition(undefined, "COMPLETED"), false);
  const decision = decideTransition({ from: "BANANA", to: "COMPLETED", callerUid: WORKER, parties });
  assert.equal(decision.ok, false);
  assert.equal(decision.code, "UNKNOWN_STATUS");
});

test("T5: the Firestore spelling reaches the same edges as the local one", () => {
  // A job written as REQUESTED must be cancellable exactly like a POSTED one, or the fix in REM-109 would
  // be undone here for half the rows.
  assert.equal(canTransition("REQUESTED", "CANCELLED"), true);
  assert.equal(canTransition("POSTED", "CANCELLED"), true);
  assert.equal(canTransition("QUOTED", "EXPIRED"), true);
  assert.equal(canTransition("ACCEPTED_FUNDED", "IN_PROGRESS"), true);
});

test("T5: terminal states have no way out", () => {
  // A re-open is a new job. Letting CANCELLED move would erase the record of the cancellation, which is
  // what a reliability score is computed from.
  assert.deepEqual([...TRANSITIONS.CANCELLED], []);
  assert.deepEqual([...TRANSITIONS.EXPIRED], []);
  for (const to of JOB_STATES) {
    assert.equal(canTransition("CANCELLED", to), false, `CANCELLED could move to ${to}`);
    assert.equal(canTransition("EXPIRED", to), false, `EXPIRED could move to ${to}`);
  }
  assert.equal(isTerminal("CANCELLED"), true);
  assert.equal(isTerminal("CANCELED"), true);
  assert.equal(isTerminal("IN_PROGRESS"), false);
});

test("T5: money settled can be disputed but not silently un-settled", () => {
  // Money can be argued with after it has moved. It cannot be un-moved by a status change.
  assert.deepEqual([...TRANSITIONS.PAYMENT_RELEASED], ["DISPUTED"]);
  assert.equal(canTransition("RELEASED", "COMPLETED"), false, "a released job must not rewind to completed");
});

test("T5: a dispute cannot jump straight to a payout", () => {
  // Settling money is a decision with its own record, not a side effect of leaving a dispute.
  assert.equal(canTransition("DISPUTED", "PAYMENT_RELEASED"), false);
  assert.deepEqual([...TRANSITIONS.DISPUTED], ["COMPLETED", "CANCELLED"]);
});

test("T5: completed work does not rewind to in-progress", () => {
  // Letting the state rewind would erase the completion timestamp a dispute depends on.
  assert.equal(canTransition("COMPLETED", "IN_PROGRESS"), false);
});

// ------------------------------------------------------------------------------------------------
// T5: actors. "May this move happen" and "may this person move it" are one question.
// ------------------------------------------------------------------------------------------------

test("T5: only the worker can mark work complete, so a resident cannot trigger their own release", () => {
  const byOwner = decideTransition({
    from: "IN_PROGRESS",
    to: "COMPLETED",
    callerUid: OWNER,
    parties,
  });
  assert.equal(byOwner.ok, false);
  assert.equal(byOwner.code, "WRONG_ACTOR");

  const byWorker = decideTransition({ from: "IN_PROGRESS", to: "COMPLETED", callerUid: WORKER, parties });
  assert.equal(byWorker.ok, true);
});

test("T5: only the resident releases payment — a worker cannot pay themselves", () => {
  const byWorker = decideTransition({
    from: "COMPLETED",
    to: "PAYMENT_RELEASED",
    callerUid: WORKER,
    parties,
  });
  assert.equal(byWorker.ok, false);
  assert.equal(byWorker.code, "WRONG_ACTOR");
  assert.equal(
    decideTransition({ from: "COMPLETED", to: "PAYMENT_RELEASED", callerUid: OWNER, parties }).ok,
    true
  );
});

test("T5: a worker cannot cancel a job they accepted — that is a resignation, not a cancellation", () => {
  // Modelling it as CANCELLED would let a worker erase a commitment from the job's history and from their
  // own reliability record.
  const byWorker = decideTransition({ from: "ACCEPTED", to: "CANCELLED", callerUid: WORKER, parties });
  assert.equal(byWorker.ok, false);
  assert.equal(byWorker.ok === false && byWorker.code, "WRONG_ACTOR");
  assert.equal(decideTransition({ from: "ACCEPTED", to: "CANCELLED", callerUid: OWNER, parties }).ok, true);
});

test("T5: a stranger is neither party and can move nothing", () => {
  assert.deepEqual(resolveActors(STRANGER, null, parties), []);
  for (const [from, to] of [
    ["POSTED", "CANCELLED"],
    ["IN_PROGRESS", "COMPLETED"],
    ["COMPLETED", "PAYMENT_RELEASED"],
  ]) {
    assert.equal(decideTransition({ from, to, callerUid: STRANGER, parties }).ok, false, `${from}->${to} allowed a stranger`);
  }
});

test("T5: either party may raise a dispute, because either can be wronged", () => {
  for (const caller of [OWNER, WORKER]) {
    assert.equal(decideTransition({ from: "IN_PROGRESS", to: "DISPUTED", callerUid: caller, parties }).ok, true);
  }
});

test("T5: a client cannot claim to be SYSTEM, so it cannot expire its own job", () => {
  // A client that could expire its own job could dodge a reliability record. `actorRole` is set by the
  // calling CONTEXT (a trigger), never by a payload, and this pins that a client uid without that context
  // gets no SYSTEM power.
  const asClient = decideTransition({
    from: "POSTED",
    to: "EXPIRED",
    callerUid: OWNER,
    parties, // no actorRole -- a client cannot have one
  });
  assert.equal(asClient.ok, false);
  assert.equal(asClient.code === "WRONG_ACTOR", true);

  // The sweep, which sets it explicitly.
  assert.equal(
    decideTransition({ from: "POSTED", to: "EXPIRED", callerUid: "", actorRole: "SYSTEM", parties }).ok,
    true
  );
});

test("T5: an admin cannot transition a job directly", () => {
  // An admin resolves a dispute through the dispute workflow, which records a decision. A raw state change
  // by an admin would be a money movement with no adjudication behind it -- so the only admin edges are the
  // ones leaving DISPUTED, and they are SYSTEM/ADMIN because a resolved dispute is a recorded decision.
  const byAdmin = decideTransition({
    from: "IN_PROGRESS",
    to: "COMPLETED",
    callerUid: "uid_admin",
    actorRole: "ADMIN",
    parties,
  });
  assert.equal(byAdmin.ok, false);
  assert.equal(byAdmin.code, "WRONG_ACTOR");

  // But an adjudicated dispute resolving in the worker's favour does resume the flow.
  assert.equal(
    decideTransition({ from: "DISPUTED", to: "COMPLETED", callerUid: "uid_admin", actorRole: "ADMIN", parties }).ok,
    true
  );
});

test("T5: the refusal never names the other party", () => {
  // A worker who is refused must not learn the resident's uid, and a stranger must not learn either.
  const decision = decideTransition({ from: "IN_PROGRESS", to: "COMPLETED", callerUid: OWNER, parties });
  assert.equal(decision.ok, false);
  if (!decision.ok) {
    assert.doesNotMatch(decision.message, new RegExp(WORKER));
    assert.doesNotMatch(decision.message, new RegExp(OWNER));
  }
});

// ------------------------------------------------------------------------------------------------
// T5: the client renders from the SAME table, so it cannot offer a button the server refuses.
// ------------------------------------------------------------------------------------------------

test("T5: the resident is offered exactly the moves the server would allow them", () => {
  // Two copies of a graph is how a UI offers a button that fails. `availableTo` is the server's answer.
  const ownerMoves = availableTo("IN_PROGRESS", OWNER, parties);
  assert.deepEqual(ownerMoves.sort(), ["CANCELLED", "DISPUTED"].sort(), `got ${ownerMoves.join(",")}`);

  const workerMoves = availableTo("IN_PROGRESS", WORKER, parties);
  assert.deepEqual(workerMoves.sort(), ["COMPLETED", "DISPUTED"].sort(), `got ${workerMoves.join(",")}`);

  // And every one of them is genuinely permitted by the decision function.
  for (const to of ownerMoves) {
    assert.equal(decideTransition({ from: "IN_PROGRESS", to, callerUid: OWNER, parties }).ok, true);
  }
});

test("T5: a stranger is offered nothing", () => {
  assert.deepEqual(availableTo("IN_PROGRESS", STRANGER, parties), []);
});

test("T5: a job both parties are (bad data) is not deadlocked", () => {
  // Impossible on a real job, possible in bad data. Refusing both would leave a live job nobody can move;
  // the data problem is better found by a consistency check than by deadlocking it.
  const both = { ownerUid: OWNER, workerUid: OWNER };
  assert.deepEqual(resolveActors(OWNER, null, both).sort(), ["CLIENT", "WORKER"]);
});

// ------------------------------------------------------------------------------------------------
// graphVerdict: what a Firestore trigger can ask.
//
// `decideTransition` needs a caller and answers "may THIS ACTOR move it". A trigger that observes an
// already-written document has no caller, so it can only ask "is this move in the graph at all". The
// distinction is load-bearing: a SYSTEM-actor `decideTransition` returns WRONG_ACTOR for every worker edge,
// which would make the legitimate ACCEPTED_FUNDED -> IN_PROGRESS look like a violation and bury the rewind
// that actually matters.
// ------------------------------------------------------------------------------------------------

test("graphVerdict accepts the worker's real progress edges without needing to name the worker", () => {
  for (const [from, to] of [
    ["ACCEPTED_FUNDED", "IN_PROGRESS"],
    ["IN_PROGRESS", "COMPLETED"],
    ["WORKER_EN_ROUTE", "ARRIVED"],
  ]) {
    assert.equal(graphVerdict(from, to).ok, true, `${from} -> ${to} should be in the graph`);
  }
});

test("graphVerdict catches the rewind that a status field is supposed to make impossible", () => {
  const verdict = graphVerdict("COMPLETED", "IN_PROGRESS");
  assert.equal(verdict.ok, false);
  assert.equal(verdict.code, "ILLEGAL_TRANSITION");
});

test("graphVerdict refuses a move out of a terminal state", () => {
  for (const terminal of ["CANCELLED", "PAYMENT_RELEASED", "EXPIRED"]) {
    const outcome = graphVerdict(terminal, "IN_PROGRESS");
    assert.equal(outcome.ok, false, `${terminal} must have no outgoing edge`);
  }
});

test("graphVerdict still refuses an edge that skips the work", () => {
  // A payout must follow COMPLETED, never IN_PROGRESS: releasing escrow for unfinished work is a money bug.
  assert.equal(graphVerdict("IN_PROGRESS", "PAYMENT_RELEASED").ok, false);
  assert.equal(graphVerdict("COMPLETED", "PAYMENT_RELEASED").ok, true);
});

test("graphVerdict reports an unrecognised status rather than guessing a position in the machine", () => {
  const verdict = graphVerdict("WOBBLE", "COMPLETED");
  assert.equal(verdict.ok, false);
  assert.equal(verdict.code, "UNKNOWN_STATUS");
  assert.equal(graphVerdict("COMPLETED", "WOBBLE").code, "UNKNOWN_STATUS");
});

test("graphVerdict accepts every edge the graph declares", () => {
  // The general property: for every declared edge, the trigger's check must agree. A check that is stricter
  // than the graph would log a violation for a legal write, which trains everyone to ignore the log.
  for (const [from, targets] of Object.entries(TRANSITIONS)) {
    for (const to of targets) {
      assert.equal(graphVerdict(from, to).ok, true, `${from} -> ${to} is declared but was refused`);
    }
  }
  // And every pair that is NOT declared must be refused.
  for (const from of JOB_STATES) {
    for (const to of JOB_STATES) {
      if (TRANSITIONS[from].includes(to)) continue;
      assert.equal(graphVerdict(from, to).ok, false, `${from} -> ${to} is not declared but was accepted`);
    }
  }
});

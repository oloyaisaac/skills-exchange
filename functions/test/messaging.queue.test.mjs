/**
 * The pending-SMS queue, opt-out handling and deep-link references.
 *
 * These cover the three gaps that existed after the first MSG-001 commit: the fallback was decided but
 * never deferred, the suppression list had no writer, and the SMS link had no resolver.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_QUEUE_TTL_MS,
  MAX_TRANSIENT_FAILURES,
  buildPending,
  decideDispatch,
  failureDisposition,
  failureDropReason,
  isStillPending,
  pendingId,
} from "../lib/messaging/queue.js";
import { buildSuppression, classifyInbound, optOutBlocks, suppressionId } from "../lib/messaging/optOut.js";
import {
  REFERENCE_LENGTH,
  buildReference,
  checkReference,
  isWellFormedReference,
  referenceDay,
} from "../lib/messaging/opportunityLinks.js";

const NOW = Date.UTC(2026, 10, 24, 9, 0);
const OPEN_JOB = { status: "POSTED", assigned: false };

function pending(overrides = {}) {
  return {
    ...buildPending({
      messageId: "jobalert_job1_uid1_1",
      notificationId: "jobalert_job1_uid1_1",
      jobId: "job1",
      workerUid: "uid1",
      attemptNumber: 1,
      recipientMasked: "+2567•••3456",
      body: "Skills Exchange: new Plumbing job near Kawempe.",
      now: NOW,
    }),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------------------------
// The push-first fix
// ---------------------------------------------------------------------------------------------

test("the queue id is derived from the message id, so a retried enqueue cannot duplicate", () => {
  assert.equal(pendingId("jobalert_job1_uid1_1"), "pending_jobalert_job1_uid1_1");
  assert.equal(pending().id, pendingId("jobalert_job1_uid1_1"));
});

test("a queued message is due after the fallback delay, not immediately", () => {
  const row = buildPending({
    messageId: "m1",
    notificationId: "m1",
    jobId: "job1",
    workerUid: "uid1",
    attemptNumber: 1,
    recipientMasked: "+2567•••1234",
    body: "x",
    now: NOW,
    delayMs: 90_000,
  });
  assert.equal(row.dueAt, NOW + 90_000);
  assert.equal(row.status, "pending");
});

test("a queued message is not sent before it is due", () => {
  const decision = decideDispatch({
    pending: pending(),
    acknowledged: false,
    optedOut: false,
    job: OPEN_JOB,
    now: NOW + 1_000,
  });
  assert.equal(decision.action, "defer");
  assert.equal(decision.dueAt, NOW + 90_000);
});

test("a due, unacknowledged, still-open message is sent", () => {
  const decision = decideDispatch({
    pending: pending(),
    acknowledged: false,
    optedOut: false,
    job: OPEN_JOB,
    now: NOW + 90_001,
  });
  assert.deepEqual(decision, { action: "send" });
});

// ---------------------------------------------------------------------------------------------
// Stopping rules, applied to an already-queued SMS
// ---------------------------------------------------------------------------------------------

test("an acknowledgement cancels the queued SMS", () => {
  const decision = decideDispatch({
    pending: pending(),
    acknowledged: true,
    optedOut: false,
    job: OPEN_JOB,
    now: NOW + 90_001,
  });
  assert.deepEqual(decision, { action: "drop", reason: "acknowledged" });
});

test("acknowledgement is checked before the job, so a declined job never gets a follow-up SMS", () => {
  // The most irritating possible failure: telling a worker about a job they just declined.
  const decision = decideDispatch({
    pending: pending(),
    acknowledged: true,
    optedOut: false,
    job: { status: "POSTED", assigned: false },
    now: NOW + 90_001,
  });
  assert.equal(decision.action, "drop");
  assert.equal(decision.reason, "acknowledged");
});

test("every terminal job state cancels a queued SMS, with a distinct reason", () => {
  const cases = [
    [{ status: "POSTED", assigned: true }, "job_assigned"],
    [{ status: "CANCELLED", assigned: false }, "job_cancelled"],
    [{ status: "CANCELED", assigned: false }, "job_cancelled"],
    [{ status: "EXPIRED", assigned: false }, "job_expired"],
    [{ status: "CLOSED", assigned: false }, "job_closed"],
  ];
  for (const [job, reason] of cases) {
    const decision = decideDispatch({
      pending: pending(),
      acknowledged: false,
      optedOut: false,
      job,
      now: NOW + 90_001,
    });
    assert.deepEqual(decision, { action: "drop", reason }, `expected ${job.status} -> ${reason}`);
  }
});

test("an opt-out recorded after enqueue cancels the queued SMS", () => {
  const decision = decideDispatch({
    pending: pending(),
    acknowledged: false,
    optedOut: true,
    job: OPEN_JOB,
    now: NOW + 90_001,
  });
  assert.deepEqual(decision, { action: "drop", reason: "opted_out" });
});

test("a message whose window elapsed is expired, not reported as cancelled", () => {
  // Distinct on purpose: a low delivery rate needs "nobody answered" told apart from "the job died".
  const decision = decideDispatch({
    pending: pending(),
    acknowledged: false,
    optedOut: false,
    job: OPEN_JOB,
    now: NOW + 90_000 + DEFAULT_QUEUE_TTL_MS + 1,
  });
  assert.deepEqual(decision, { action: "expire" });
});

test("an already-decided row is not re-sent", () => {
  for (const status of ["sent", "dropped"]) {
    const decision = decideDispatch({
      pending: pending({ status, droppedReason: "acknowledged" }),
      acknowledged: false,
      optedOut: false,
      job: OPEN_JOB,
      now: NOW + 90_001,
    });
    assert.equal(decision.action, "drop");
  }
});

test("a pending row is recognisable after a round trip through storage", () => {
  assert.equal(isStillPending(pending()), true);
  assert.equal(isStillPending(pending({ status: "sent" })), false);
});

test("the queue row carries a masked number, never a dialable one", () => {
  const row = pending();
  assert.equal(row.recipientMasked.includes("•••"), true);
  assert.doesNotMatch(row.recipientMasked, /^\+2567\d{8}$/);
});

// ---------------------------------------------------------------------------------------------
// Opt-out keywords
// ---------------------------------------------------------------------------------------------

test("the documented stop keywords are recognised", () => {
  for (const body of ["STOP", "stop", "Stop.", "  STOP  ", "STOPALL", "UNSUBSCRIBE", "CANCEL", "stop all"]) {
    assert.equal(classifyInbound(body), "opt_out", `expected ${JSON.stringify(body)} to opt out`);
  }
});

test("the documented start keywords are recognised", () => {
  for (const body of ["START", "start", "UNSTOP", "SUBSCRIBE", "YES", "start please"]) {
    assert.equal(classifyInbound(body), "opt_in", `expected ${JSON.stringify(body)} to opt in`);
  }
});

test("ordinary replies are not treated as keywords", () => {
  for (const body of ["", "   ", "How much is the job?", "I am interested", "NONSTOP", null, 42]) {
    assert.equal(classifyInbound(body), "unrecognised", `expected ${JSON.stringify(body)} to be unrecognised`);
  }
});

test("a STOP at the start of a sentence opts out, because erring that way is the safe one", () => {
  // The cost of a false opt-out is one undelivered message; the cost of a missed one is a complaint.
  assert.equal(classifyInbound("stop sending me these"), "opt_out");
});

test("an inbound STOP builds an active suppression row with its provenance", () => {
  const row = buildSuppression({ phone: "+256772123456", body: "STOP", now: NOW });
  assert.ok(row);
  assert.equal(row.phone, "+256772123456");
  assert.equal(row.active, true);
  assert.equal(row.reason, "stop_keyword");
  assert.equal(row.source, "inbound_sms");
  assert.equal(row.triggerText, "STOP");
  assert.equal(row.adjustments, 1);
});

test("an inbound START reactivates the row and keeps its original creation time", () => {
  const optedOut = buildSuppression({ phone: "+256772123456", body: "STOP", now: NOW });
  const row = buildSuppression({ phone: "0772123456", body: "START", now: NOW + 1_000, existing: optedOut });
  assert.ok(row);
  assert.equal(row.active, false);
  assert.equal(row.reason, "start_keyword");
  assert.equal(row.createdAt, NOW, "the first opt-out date is the compliance record");
  assert.equal(row.adjustments, 2);
});

test("repeating STOP does not inflate the adjustment count", () => {
  const first = buildSuppression({ phone: "+256772123456", body: "STOP", now: NOW });
  const second = buildSuppression({ phone: "+256772123456", body: "STOP", now: NOW + 5_000, existing: first });
  assert.equal(second.adjustments, 1);
  assert.equal(second.updatedAt, NOW + 5_000);
});

test("an unrecognised reply writes no row, so nobody is silenced by accident", () => {
  assert.equal(buildSuppression({ phone: "+256772123456", body: "thanks", now: NOW }), null);
});

test("an inbound message from a non-Ugandan number writes no row", () => {
  assert.equal(buildSuppression({ phone: "+254712345678", body: "STOP", now: NOW }), null);
  assert.equal(buildSuppression({ phone: "garbage", body: "STOP", now: NOW }), null);
});

test("the suppression doc id has no plus, which Firestore rejects in a path", () => {
  assert.equal(suppressionId("+256772123456"), "256772123456");
});

// ---------------------------------------------------------------------------------------------
// Marketing consent is not security consent
// ---------------------------------------------------------------------------------------------

test("a job-alert opt-out blocks job alerts", () => {
  assert.equal(optOutBlocks({ purpose: "job_alert", suppressionActive: true }), true);
});

test("a job-alert opt-out does not block a code the worker requested", () => {
  // The brief separates marketing consent from security messages. A worker who texted STOP must still
  // be able to sign in.
  for (const purpose of ["otp", "verification", "password_reset", "security_alert", "account_recovery"]) {
    assert.equal(optOutBlocks({ purpose, suppressionActive: true }), false, `${purpose} must not be blocked`);
  }
});

test("nothing is blocked when there is no suppression", () => {
  assert.equal(optOutBlocks({ purpose: "job_alert", suppressionActive: false }), false);
});

// ---------------------------------------------------------------------------------------------
// Deep links
// ---------------------------------------------------------------------------------------------

const SECRET = "opref_test_secret_0123456789abcdef";

test("a reference is the documented length and base64url", () => {
  const ref = buildReference(SECRET, "job1", "uid1", "2026-11-24");
  assert.equal(ref.length, REFERENCE_LENGTH);
  assert.match(ref, /^[A-Za-z0-9_-]+$/);
  assert.equal(isWellFormedReference(ref), true);
});

test("a reference is deterministic for the same pair and day", () => {
  assert.equal(
    buildReference(SECRET, "job1", "uid1", "2026-11-24"),
    buildReference(SECRET, "job1", "uid1", "2026-11-24")
  );
});

test("a reference differs per job, per worker and per day", () => {
  const base = buildReference(SECRET, "job1", "uid1", "2026-11-24");
  assert.notEqual(base, buildReference(SECRET, "job2", "uid1", "2026-11-24"));
  assert.notEqual(base, buildReference(SECRET, "job1", "uid2", "2026-11-24"));
  assert.notEqual(base, buildReference(SECRET, "job1", "uid1", "2026-11-25"));
  // A different secret must not produce the same reference, or rotation would be meaningless.
  assert.notEqual(base, buildReference("another_secret_value", "job1", "uid1", "2026-11-24"));
});

test("a reference reveals neither the job nor the worker", () => {
  const ref = buildReference(SECRET, "job_super_secret", "worker_uid_9", "2026-11-24");
  assert.equal(ref.includes("job"), false);
  assert.equal(ref.includes("worker"), false);
});

test("a correctly issued reference verifies on its own day", () => {
  const ref = buildReference(SECRET, "job1", "uid1", referenceDay(NOW));
  const check = checkReference({ secret: SECRET, reference: ref, jobId: "job1", uid: "uid1", now: NOW });
  assert.deepEqual(check, { ok: true });
});

test("a reference issued yesterday still verifies, so a 23:59 message works at 00:01", () => {
  const yesterday = referenceDay(NOW - 24 * 60 * 60 * 1000);
  const ref = buildReference(SECRET, "job1", "uid1", yesterday);
  const check = checkReference({ secret: SECRET, reference: ref, jobId: "job1", uid: "uid1", now: NOW });
  assert.deepEqual(check, { ok: true });
});

test("a reference older than the window is refused, so an old SMS is not a permanent credential", () => {
  const old = referenceDay(NOW - 5 * 24 * 60 * 60 * 1000);
  const ref = buildReference(SECRET, "job1", "uid1", old);
  const check = checkReference({ secret: SECRET, reference: ref, jobId: "job1", uid: "uid1", now: NOW });
  assert.equal(check.ok, false);
});

test("a reference for one worker does not open the job for another", () => {
  // The case the reference exists for: an SMS forwarded to a friend.
  const ref = buildReference(SECRET, "job1", "uid1", referenceDay(NOW));
  const check = checkReference({ secret: SECRET, reference: ref, jobId: "job1", uid: "uid_other", now: NOW });
  assert.deepEqual(check, { ok: false, reason: "invalid" });
});

test("a reference for one job does not open another", () => {
  const ref = buildReference(SECRET, "job1", "uid1", referenceDay(NOW));
  const check = checkReference({ secret: SECRET, reference: ref, jobId: "job2", uid: "uid1", now: NOW });
  assert.equal(check.ok, false);
});

test("a tampered reference is refused", () => {
  const ref = buildReference(SECRET, "job1", "uid1", referenceDay(NOW));
  const flipped = (ref[0] === "A" ? "B" : "A") + ref.slice(1);
  const check = checkReference({ secret: SECRET, reference: flipped, jobId: "job1", uid: "uid1", now: NOW });
  assert.equal(check.ok, false);
});

test("a malformed reference is refused before any HMAC work", () => {
  for (const bad of ["", "short", "x".repeat(200), "../../etc/passwd", null, undefined, 42]) {
    const check = checkReference({ secret: SECRET, reference: bad, jobId: "job1", uid: "uid1", now: NOW });
    assert.deepEqual(check, { ok: false, reason: "malformed" }, `expected ${String(bad)} to be malformed`);
  }
});

test("an unconfigured secret fails closed rather than accepting anything", () => {
  const ref = buildReference("", "job1", "uid1", referenceDay(NOW));
  for (const secret of [undefined, ""]) {
    const check = checkReference({ secret, reference: ref, jobId: "job1", uid: "uid1", now: NOW });
    assert.deepEqual(check, { ok: false, reason: "invalid" });
  }
});

/**
 * MSG-018: a transient provider failure must be retried, not discarded.
 *
 * The defect these catch: the sweep wrote `status: "dropped"` and `droppedReason: "invalid_number"`
 * for every failure, so a rate limit or a timeout permanently discarded the message AND told the
 * operator to go fix a phone number that was fine. `isTransient` was exported and unit-tested and
 * called by nothing in production -- the tests proved a rule that was never applied.
 */
test("a transient provider failure is retried, not dropped", () => {
  for (const kind of ["RATE_LIMIT", "TIMEOUT", "NETWORK", "SERVER"]) {
    const disposition = failureDisposition({ kind, now: NOW, transientFailures: 0 });
    assert.equal(disposition.action, "retry", `${kind} must be retried`);
    assert.ok(disposition.dueAt > NOW, `${kind} must be due later than now`);
    assert.equal(disposition.transientFailures, 1, `${kind} must count the failure`);
  }
});

test("a permanent provider failure is dropped and never retried", () => {
  for (const kind of ["AUTH", "BALANCE", "INVALID_SENDER", "NOT_CONFIGURED"]) {
    const disposition = failureDisposition({ kind, now: NOW, transientFailures: 0 });
    assert.equal(disposition.action, "drop", `${kind} must not be retried`);
  }
});

test("an invalid number is the only failure recorded as invalid_number", () => {
  // The old code wrote `invalid_number` for every failure. An auth failure or a rate limit sends an
  // operator to fix the recipient when the credentials or the provider is what is broken.
  assert.equal(failureDropReason("INVALID_NUMBER"), "invalid_number");
  for (const kind of ["AUTH", "BALANCE", "SERVER", "TIMEOUT", "NOT_CONFIGURED", "COST_REFUSED"]) {
    assert.notEqual(failureDropReason(kind), "invalid_number", `${kind} must not be blamed on the number`);
  }
});

test("a provider suppression is recorded as an opt-out, not as a transient failure", () => {
  // MSG-021: without this the row would say `transient_failure`, which reads as "the pipe was down"
  // for a person who explicitly asked us to stop.
  assert.equal(failureDropReason("SUPPRESSED"), "opted_out");
  const disposition = failureDisposition({ kind: "SUPPRESSED", now: NOW, transientFailures: 0 });
  assert.equal(disposition.action, "drop", "an opt-out is never retried");
  assert.equal(disposition.reason, "opted_out");
});

test("a transient failure is bounded, then dropped with an answerable reason", () => {
  // Still retried one short of the bound...
  const almost = failureDisposition({ kind: "RATE_LIMIT", now: NOW, transientFailures: MAX_TRANSIENT_FAILURES - 1 });
  assert.equal(almost.action, "retry");

  // ...and given up on at it, rather than retrying until the queue TTL expires.
  const exhausted = failureDisposition({ kind: "RATE_LIMIT", now: NOW, transientFailures: MAX_TRANSIENT_FAILURES });
  assert.equal(exhausted.action, "drop");
  assert.equal(exhausted.reason, "transient_failure");
  assert.notEqual(exhausted.reason, "invalid_number");
});

test("a retried row is still dispatched when its new due time arrives", () => {
  // A row kept `pending` with a pushed-forward `dueAt` must go back through the stopping rules and
  // then send -- not be treated as already handled.
  const retried = pending({ dueAt: NOW, transientFailures: 2, lastFailureReason: "transient_failure" });
  assert.equal(decideDispatch({ pending: retried, acknowledged: false, optedOut: false, job: OPEN_JOB, now: NOW }).action, "send");
});

test("a retry never overrides a stopping rule that became true while it waited", () => {
  // The whole point of re-deciding every sweep: time passing is exactly when a worker can reply.
  const retried = pending({ dueAt: NOW, transientFailures: 2, lastFailureReason: "transient_failure" });
  const acked = decideDispatch({ pending: retried, acknowledged: true, optedOut: false, job: OPEN_JOB, now: NOW });
  assert.deepEqual(acked, { action: "drop", reason: "acknowledged" });

  const optedOut = decideDispatch({ pending: retried, acknowledged: false, optedOut: true, job: OPEN_JOB, now: NOW });
  assert.deepEqual(optedOut, { action: "drop", reason: "opted_out" });

  const cancelled = decideDispatch({
    pending: retried,
    acknowledged: false,
    optedOut: false,
    job: { status: "CANCELLED", assigned: false },
    now: NOW,
  });
  assert.deepEqual(cancelled, { action: "drop", reason: "job_cancelled" });
});

test("a retry scheduled in the future is deferred, not sent early", () => {
  const retried = pending({ dueAt: NOW + 60_000, transientFailures: 1 });
  assert.deepEqual(decideDispatch({ pending: retried, acknowledged: false, optedOut: false, job: OPEN_JOB, now: NOW }), {
    action: "defer",
    dueAt: NOW + 60_000,
  });
});

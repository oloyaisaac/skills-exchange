// SCN-003 — "A worker becomes incapacitated during an active job".
//
// The story's four acceptance criteria are (a) the RESIDENT must be able to raise it, because the worker
// may be unable to use a phone; (b) a very short note must be accepted, because a panicking person types
// one word; (c) timers and money movement must freeze without anyone being blamed; and (d) a proportional
// settlement so neither party loses out for a medical event.
//
// `workerIncapacity.test.mjs` already executes the policy core (handling text, settlement, abuse signals,
// acknowledgement SLA, withdraw/resolve). A targeted branch-coverage run showed the *surfaces* the
// callable and the app actually bind to were unreached: `incidentQueueRow`, `reportabilityOf`,
// `reporterRoleFor`, `freezeFor`, `isDuplicateOf`, `statusForReporter`, plus two validation branches of
// `fileIncapacityReport`. This file closes those branches against behaviour that already exists.
//
// NO PRODUCTION CODE WAS CHANGED FOR THIS FILE. Every assertion below describes what the module already
// does. Nothing here changes the emergency notice, a threshold, a settlement rule or a policy.

import test from "node:test";
import assert from "node:assert/strict";

import {
  DUPLICATE_WINDOW_MS,
  MAX_INCAPACITY_NOTE,
  MEDICAL_EMERGENCY_NOTICE,
  MIN_INCAPACITY_NOTE,
  REPORTABLE_JOB_STATUSES,
  abuseRiskSignals,
  fileIncapacityReport,
  freezeFor,
  handlingFor,
  incidentQueueRow,
  isDuplicateOf,
  participantUidsOf,
  reporterRoleFor,
  reportabilityOf,
  statusForReporter,
} from "../lib/workerIncapacity.js";

const NOW = 1_700_000_000_000;

function report(over = {}) {
  const result = fileIncapacityReport({
    reportId: "r1",
    jobId: "job_1",
    reportedByUid: "uid_resident",
    reporterRole: "RESIDENT",
    jobParticipantUids: ["uid_worker", "uid_resident"],
    note: "He collapsed in the kitchen and is not responding.",
    createdAt: NOW,
    ...over,
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.report;
}

const JOB = { postedByUid: "uid_resident", assignedProviderUid: "uid_worker", status: "IN_PROGRESS" };

// --- (b) a very short note is accepted, an empty or oversized one is not --------------------------

test("SCN-003(b): a one-word note above the minimum is accepted, a blank note is refused", () => {
  // The point of the low floor is that a person in an emergency types one word. Assert the floor is
  // genuinely small rather than merely present, so a later "quality" change cannot quietly raise it
  // to a length nobody types under stress.
  assert.ok(MIN_INCAPACITY_NOTE <= 10, `minimum note length ${MIN_INCAPACITY_NOTE} is not one-word sized`);

  const short = fileIncapacityReport({
    reportId: "r1",
    jobId: "job_1",
    reportedByUid: "uid_resident",
    reporterRole: "RESIDENT",
    jobParticipantUids: ["uid_worker", "uid_resident"],
    note: "a".repeat(MIN_INCAPACITY_NOTE - 1),
    createdAt: NOW,
  });
  assert.equal(short.ok, false);
  assert.match(short.problems.join(" "), /at least \d+ characters/i);
  assert.match(short.problems.join(" "), /one word is enough/i);

  // Exactly at the floor is accepted: the boundary is inclusive, not off by one.
  const atFloor = fileIncapacityReport({
    reportId: "r1",
    jobId: "job_1",
    reportedByUid: "uid_resident",
    reporterRole: "RESIDENT",
    jobParticipantUids: ["uid_worker", "uid_resident"],
    note: "x".repeat(MIN_INCAPACITY_NOTE),
    createdAt: NOW,
  });
  assert.equal(atFloor.ok, true, JSON.stringify(atFloor));
});

test("SCN-003: an over-long note is refused rather than stored truncated", () => {
  // Truncating would silently discard the part of a panicking account that names a hazard, so the
  // module refuses instead. Asserted because the refusal text is what the person sees.
  const long = fileIncapacityReport({
    reportId: "r1",
    jobId: "job_1",
    reportedByUid: "uid_resident",
    reporterRole: "RESIDENT",
    jobParticipantUids: ["uid_worker", "uid_resident"],
    note: "a".repeat(MAX_INCAPACITY_NOTE + 1),
    createdAt: NOW,
  });
  assert.equal(long.ok, false);
  assert.match(long.problems.join(" "), /keep it under/i);
});

test("SCN-003: a report without a usable timestamp is refused", () => {
  // An undated report cannot start the acknowledgement SLA or order the queue, so a missing timestamp
  // is a refusal rather than a default of "now".
  for (const createdAt of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, undefined, "now"]) {
    const result = fileIncapacityReport({
      reportId: "r1",
      jobId: "job_1",
      reportedByUid: "uid_resident",
      reporterRole: "RESIDENT",
      jobParticipantUids: ["uid_worker", "uid_resident"],
      note: "He collapsed in the kitchen and is not responding.",
      createdAt,
    });
    assert.equal(result.ok, false, `createdAt=${String(createdAt)} should be refused`);
    assert.match(result.problems.join(" "), /needs a timestamp/i);
  }
});

// --- (a) the resident can raise it, and the role is derived, never claimed ------------------------

test("SCN-003(a): the reporter's role is derived from the job, not trusted from the request", () => {
  assert.equal(reporterRoleFor(JOB, "uid_resident"), "RESIDENT");
  assert.equal(reporterRoleFor(JOB, "uid_worker"), "WORKER");
  // A stranger is not a participant, so there is no role to record.
  assert.equal(reporterRoleFor(JOB, "uid_stranger"), null);
  // Absent inputs are null, not a default of RESIDENT: defaulting would let an anonymous caller
  // raise an on-behalf-of report.
  assert.equal(reporterRoleFor(null, "uid_resident"), null);
  assert.equal(reporterRoleFor(JOB, ""), null);
  assert.equal(reporterRoleFor(JOB, null), null);
});

test("SCN-003(a): the legacy worker aliases are honoured only when the canonical field is absent", () => {
  // The canonical field wins, because a stale alias must not name a participant. This mirrors the
  // precedence `escrowRelease.decideEscrowRelease` uses, so a catalogue id cannot satisfy the check.
  assert.deepEqual(participantUidsOf({ postedByUid: "uid_resident" }), ["uid_resident"]);
  assert.deepEqual(
    participantUidsOf({ postedByUid: "uid_resident", assignedProvider: "legacy_worker" }),
    ["uid_resident", "legacy_worker"],
  );
  assert.deepEqual(
    participantUidsOf({ postedByUid: "uid_resident", assignedProviderUid: "uid_worker", assignedProvider: "legacy_worker" }),
    ["uid_resident", "uid_worker"],
  );
  assert.deepEqual(participantUidsOf(null), []);
  // A blank canonical value is treated as missing, so the legacy alias still applies; a *present but
  // malformed* value is not, and contributes nothing rather than falling back.
  assert.deepEqual(participantUidsOf({ postedByUid: "a", assignedProviderUid: "", assignedWorkerId: "b" }), ["a", "b"]);
  assert.deepEqual(participantUidsOf({ postedByUid: "a", assignedProviderUid: 0, assignedWorkerId: "b" }), ["a"]);
});

test("SCN-003(a): a report is refused on a job that does not exist or is no longer underway", () => {
  assert.deepEqual(reportabilityOf(null), { reportable: false, reason: "That job does not exist." });

  for (const status of REPORTABLE_JOB_STATUSES) {
    assert.deepEqual(reportabilityOf({ status }), { reportable: true, reason: "" }, status);
  }

  // A finished job cannot be reopened by claiming a collapse — that is the abuse the allowlist exists
  // to prevent, and the refusal must still point the person at emergency services.
  for (const status of ["COMPLETED", "PAYMENT_RELEASED", "RELEASED"]) {
    const decision = reportabilityOf({ status });
    assert.equal(decision.reportable, false, status);
    assert.match(decision.reason, /call emergency services/i);
    assert.match(decision.reason, /already finished/i);
  }

  const other = reportabilityOf({ status: "DRAFT" });
  assert.equal(other.reportable, false);
  assert.match(other.reason, /DRAFT/);

  // An absent status must say "unknown" rather than render an empty space where a state belongs.
  assert.match(reportabilityOf({}).reason, /unknown/);
});

// --- (c) timers and money freeze, and nobody is blamed --------------------------------------------

test("SCN-003(c): the freeze carries the money and timer decisions and starts uncleared", () => {
  const raised = report();
  const freeze = freezeFor(raised, NOW + 1_000);
  const handling = handlingFor(raised);

  assert.equal(freeze.active, true);
  assert.equal(freeze.jobId, raised.jobId);
  assert.equal(freeze.reportId, raised.reportId);
  assert.equal(freeze.setAt, NOW + 1_000);
  // A freeze that starts pre-cleared would never hold anything.
  assert.equal(freeze.clearedAt, 0);
  assert.equal(freeze.clearedBy, "");
  // The two flags are the handling's, so an operator clearing one path cannot drift from the notice
  // the person was shown.
  assert.equal(freeze.freezeMoneyMovement, handling.freezeMoneyMovement);
  assert.equal(freeze.suspendTimers, handling.suspendTimers);
});

test("SCN-003(c): a resident's report is recorded as raised on the worker's behalf", () => {
  assert.equal(report({ reporterRole: "RESIDENT" }).raisedOnWorkersBehalf, true);
  assert.equal(report({ reporterRole: "BYSTANDER" }).raisedOnWorkersBehalf, true);
  // The worker reporting their own incapacity is not a third-party report.
  assert.equal(report({ reporterRole: "WORKER", reportedByUid: "uid_worker" }).raisedOnWorkersBehalf, false);
});

test("SCN-003(c): the support queue row carries the note but no medical condition", () => {
  const raised = report();
  const row = incidentQueueRow(raised);

  assert.equal(row.reportId, raised.reportId);
  assert.equal(row.jobId, raised.jobId);
  assert.equal(row.reporterRole, "RESIDENT");
  assert.equal(row.raisedOnWorkersBehalf, true);
  assert.equal(row.createdAt, NOW);
  // A support agent cannot help without the words the person wrote.
  assert.equal(row.note, raised.note);
  assert.equal(row.waitingMinutes, 0);

  // The row is the shape that must not carry a diagnosis. Asserted on the key set rather than on a
  // substring, so adding a clinical field later fails here instead of leaking quietly.
  assert.deepEqual(
    Object.keys(row).sort(),
    ["createdAt", "jobId", "note", "raisedOnWorkersBehalf", "reportId", "reporterRole", "waitingMinutes"],
  );
});

// --- duplicate suppression: a retried emergency is not a second emergency -------------------------

test("SCN-003: only the same reporter on the same job inside the window is a duplicate", () => {
  const candidate = { jobId: "job_1", reportedByUid: "uid_resident" };
  const inside = NOW - 60_000;

  const duplicated = isDuplicateOf(
    candidate,
    [{ jobId: "job_1", reportedByUid: "uid_resident", status: "OPEN", createdAt: inside }],
    NOW,
  );
  assert.match(duplicated, /already raised/i);
  assert.match(duplicated, /no need to raise it twice/i);

  const existing = [
    { jobId: "job_2", reportedByUid: "uid_resident", status: "OPEN", createdAt: inside },
    { jobId: "job_1", reportedByUid: "uid_other", status: "OPEN", createdAt: inside },
    { jobId: "job_1", reportedByUid: "uid_resident", status: "WITHDRAWN", createdAt: inside },
    { jobId: "job_1", reportedByUid: "uid_resident", status: "OPEN", createdAt: NOW - DUPLICATE_WINDOW_MS - 1 },
  ];
  // A different job, a different person, a withdrawn predecessor and an aged-out report are all
  // genuinely new emergencies and must not be swallowed.
  for (const other of existing) {
    assert.equal(isDuplicateOf(candidate, [other], NOW), null, JSON.stringify(other));
  }
  assert.equal(isDuplicateOf(candidate, [], NOW), null);
});

// --- the reporter's own view: state and the emergency notice, without an accusation ---------------

test("SCN-003: every reporter-facing status keeps the emergency notice", () => {
  const raised = report();
  const statuses = ["OPEN", "ACKNOWLEDGED", "RESOLVED", "WITHDRAWN"];
  for (const status of statuses) {
    const view = statusForReporter({ ...raised, status, resolution: "Support spoke to both parties." });
    assert.equal(view.status, status);
    assert.equal(view.reportId, raised.reportId);
    assert.equal(view.jobId, raised.jobId);
    // The "this does not contact an ambulance" sentence must survive every state, including resolved
    // and withdrawn, because those are exactly the screens a person re-reads later.
    assert.equal(view.emergencyNotice, MEDICAL_EMERGENCY_NOTICE);
    assert.equal(typeof view.message, "string");
    assert.ok(view.message.length > 0);
  }
});

test("SCN-003: the resolution text is shown when present and replaced when empty", () => {
  const raised = report();
  assert.equal(
    statusForReporter({ ...raised, status: "RESOLVED", resolution: "He was taken to hospital; job cancelled." }).message,
    "He was taken to hospital; job cancelled.",
  );
  assert.match(statusForReporter({ ...raised, status: "RESOLVED", resolution: "" }).message, /closed this report/i);
});

test("SCN-003: the reporter's view never exposes the operator's identity or an abuse signal", () => {
  const raised = report();
  const view = statusForReporter({
    ...raised,
    status: "ACKNOWLEDGED",
    acknowledgedBy: "operator_7",
    resolvedBy: "operator_9",
  });
  // The operator's uid is internal; showing it invites the caller to argue with a named individual.
  assert.equal("acknowledgedBy" in view, false);
  assert.equal("resolvedBy" in view, false);
  assert.equal("acknowledgedAt" in view, false);
  // Nothing in the person's own view may read as an accusation — abuse signals live on the operator row.
  assert.equal(JSON.stringify(view).includes("operator_7"), false);
  assert.equal(JSON.stringify(view).includes("operator_9"), false);
});

// --- (d) the settlement signal for a report raised before the job was due -------------------------

test("SCN-003(d): a report raised before the start with no work evidence points at a refund, not a payout", () => {
  // The proportional-settlement requirement needs the timeline to matter. A report filed before the job
  // was even due, with no work recorded, means nothing is owed in either direction — the signal says so
  // in words, because a reviewer acts on the reason and not on a score.
  const raised = report({ reporterRole: "RESIDENT" });
  const signals = abuseRiskSignals({
    report: raised,
    reportsBySameUserIn90Days: 0,
    subjectOfOpenComplaint: false,
    minutesSinceScheduledStart: -30,
    hasWorkEvidence: false,
  });
  assert.equal(signals.length, 1);
  assert.match(signals[0], /before the job was due to start/i);
  assert.match(signals[0], /plain cancellation with a full refund/i);

  // Once the work has actually begun, the early-report signal no longer applies.
  assert.deepEqual(
    abuseRiskSignals({
      report: raised,
      reportsBySameUserIn90Days: 0,
      subjectOfOpenComplaint: false,
      minutesSinceScheduledStart: -30,
      hasWorkEvidence: true,
    }),
    [],
  );

  // And a report raised after the due start is an ordinary in-progress report, not this signal.
  assert.deepEqual(
    abuseRiskSignals({
      report: raised,
      reportsBySameUserIn90Days: 0,
      subjectOfOpenComplaint: false,
      minutesSinceScheduledStart: 15,
      hasWorkEvidence: false,
    }),
    [],
  );
});

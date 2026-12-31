/**
 * R10-P2-02 / R10-P2-07: reports that reach an operator, and safety metrics with a definition.
 *
 * A report used to exist only in the reporter's own Room table — no collection, no rule, no queue —
 * and there were no trust & safety numbers at all. These tests pin the intake validation, the
 * priority ladder, the triage state machine (attributed, append-only) and the metrics arithmetic.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  REPORT_CATEGORIES,
  REPORT_STATUS,
  FIRST_RESPONSE_HOURS,
  MAX_DETAILS_LENGTH,
  MAX_OPEN_REPORTS_PER_SUBJECT,
  buildReportRecord,
  decideMessageReport,
  reportPriority,
  decideTriage,
  safetyMetrics,
  triageMessage,
  metricsLine,
} from "../lib/reports.js";

const NOW = 1_800_000_000_000;
const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

function build(overrides = {}, context = {}) {
  return buildReportRecord(
    {
      subjectUid: "worker_2",
      subjectName: "Provider Two",
      jobId: "job_1",
      category: "SAFETY",
      details: "They threatened me at the gate and would not leave.",
      ...overrides,
    },
    { id: "report_1", reporterUid: "resident_1", now: NOW, priorOpenReportsAgainstSubject: 0, ...context }
  );
}

test("reports: a valid report is stored with a priority and an SLA deadline", () => {
  const report = build();
  assert.equal(report.status, REPORT_STATUS.open);
  assert.equal(report.priority, "P0");
  assert.equal(report.slaDueAt, NOW + FIRST_RESPONSE_HOURS.SAFETY * HOUR);
  assert.equal(report.reportedBy, "resident_1");
  assert.equal(report.triagedBy, "");
  assert.equal(report.triagedAt, 0);
});

test("reports: unknown categories, self-reports and vague reports are refused", () => {
  assert.throws(() => build({ category: "I_DONT_LIKE_THEM" }), /category must be one of/);
  assert.throws(() => build({ category: "" }), /category/);
  assert.throws(() => build({ subjectUid: "resident_1" }), /cannot report itself/);
  assert.throws(() => build({ subjectUid: "" }), /account it is about/);
  assert.throws(() => build({ details: "bad" }), /describe what happened/);
  assert.throws(() => build({ details: 42 }), /describe what happened/);
  assert.throws(
    () => build({}, { reporterUid: "" }),
    /signed-in reporter/
  );
  assert.equal(REPORT_CATEGORIES.length, 6);
});

test("reports: details are capped, and a flood against one subject is stopped", () => {
  const long = build({ details: "x".repeat(MAX_DETAILS_LENGTH + 500) });
  assert.equal(long.details.length, MAX_DETAILS_LENGTH);
  assert.throws(
    () => build({}, { priorOpenReportsAgainstSubject: MAX_OPEN_REPORTS_PER_SUBJECT }),
    /already several open reports/
  );
});

test("reports: priority escalates with category and with repeat reports", () => {
  assert.equal(reportPriority("SAFETY", 0), "P0");
  assert.equal(reportPriority("FRAUD", 0), "P1");
  assert.equal(reportPriority("FRAUD", 1), "P0");
  assert.equal(reportPriority("HARASSMENT", 1), "P0");
  assert.equal(reportPriority("NO_SHOW", 0), "P2");
  assert.equal(reportPriority("NO_SHOW", 2), "P1");
  assert.equal(reportPriority("OTHER", 0), "P2");
});

test("reports: triage is attributed, forward-only and needs an outcome", () => {
  const report = build();
  const triaged = decideTriage({
    report,
    status: REPORT_STATUS.triaging,
    outcome: "reviewing evidence",
    adminUid: "admin_1",
    now: NOW + HOUR,
  });
  assert.equal(triaged.status, REPORT_STATUS.triaging);
  assert.equal(triaged.triagedBy, "admin_1");
  assert.equal(triaged.triagedAt, NOW + HOUR);

  const closed = decideTriage({
    report: triaged,
    status: REPORT_STATUS.actioned,
    outcome: "worker suspended pending investigation",
    notes: "two prior reports",
    adminUid: "admin_1",
    now: NOW + 2 * HOUR,
  });
  assert.equal(closed.status, REPORT_STATUS.actioned);
  assert.equal(closed.outcome, "worker suspended pending investigation");
  assert.equal(closed.adminNotes, "two prior reports");

  assert.throws(
    () => decideTriage({ report: closed, status: REPORT_STATUS.triaging, outcome: "reopen", adminUid: "admin_1", now: NOW }),
    /already closed/
  );
  assert.throws(
    () => decideTriage({ report, status: REPORT_STATUS.actioned, outcome: "no", adminUid: "admin_1", now: NOW }),
    /outcome an auditor can read/
  );
  assert.throws(
    () => decideTriage({ report, status: REPORT_STATUS.open, outcome: "x", adminUid: "admin_1", now: NOW }),
    /move the report forward/
  );
  assert.throws(
    () => decideTriage({ report, status: REPORT_STATUS.triaging, outcome: "x", adminUid: "", now: NOW }),
    /attributed to an operator/
  );
});

test("metrics: acknowledgement latency, unacknowledged incidents and dispatch failures", () => {
  const metrics = safetyMetrics({
    now: NOW,
    windowDays: 30,
    incidents: [
      { id: "a", status: "ACKNOWLEDGED", raisedAt: NOW - 10 * HOUR, acknowledgedAt: NOW - 10 * HOUR + 120_000, dispatchStatus: "SENT" },
      { id: "b", status: "ACKNOWLEDGED", raisedAt: NOW - 5 * HOUR, acknowledgedAt: NOW - 5 * HOUR + 300_000, dispatchStatus: "SENT" },
      { id: "c", status: "ACTIVE", raisedAt: NOW - 2 * HOUR, dispatchStatus: "NO_RECIPIENTS" },
      { id: "d", status: "ACTIVE", raisedAt: NOW - 90 * 24 * HOUR, dispatchStatus: "SENT" }, // outside the window
    ],
    reports: [],
  });
  assert.equal(metrics.sosRaised, 3, "only the window is counted");
  assert.equal(metrics.sosAcknowledged, 2);
  assert.equal(metrics.medianAckSeconds, 210, "median of 120s and 300s");
  assert.equal(metrics.sosUnacknowledged, 1);
  assert.equal(metrics.oldestUnacknowledgedSeconds, 2 * 3600);
  assert.equal(metrics.sosDispatchFailed, 1);
});

test("metrics: report backlog, SLA breaches and first response", () => {
  const metrics = safetyMetrics({
    now: NOW,
    windowDays: 30,
    incidents: [],
    reports: [
      { id: "r1", category: "SAFETY", priority: "P0", status: "OPEN", createdAt: NOW - 3 * HOUR, slaDueAt: NOW - 2 * HOUR },
      { id: "r2", category: "FRAUD", priority: "P1", status: "TRIAGING", createdAt: NOW - 1 * HOUR, slaDueAt: NOW + 3 * HOUR },
      { id: "r3", category: "SAFETY", priority: "P0", status: "ACTIONED", createdAt: NOW - 20 * HOUR, slaDueAt: NOW - 19 * HOUR, triagedAt: NOW - 19 * HOUR },
      { id: "r4", category: "OTHER", priority: "P2", status: "DISMISSED", createdAt: NOW - 10 * HOUR, slaDueAt: NOW - 8 * HOUR, triagedAt: NOW - 9 * HOUR },
    ],
  });
  assert.equal(metrics.reportsOpen, 2);
  assert.equal(metrics.reportsBreachingSla, 1);
  assert.equal(metrics.reportsClosed, 2);
  assert.equal(metrics.medianReportFirstResponseSeconds, 3600, "median of 3600s and 3600s");
  assert.deepEqual(metrics.byCategory, { SAFETY: 2, FRAUD: 1, OTHER: 1 });

  const empty = safetyMetrics({ now: NOW, incidents: [], reports: [] });
  assert.equal(empty.medianAckSeconds, null);
  assert.equal(empty.medianReportFirstResponseSeconds, null);
  assert.equal(empty.oldestUnacknowledgedSeconds, null);
});

test("metrics: the operator line carries counts only", () => {
  const metrics = safetyMetrics({ now: NOW, incidents: [{ id: "a", status: "ACTIVE", raisedAt: NOW }], reports: [] });
  const line = metricsLine(metrics);
  assert.match(line, /sos=1/);
  assert.match(line, /unacked=1/);
  assert.doesNotMatch(line, /admin_1|resident_1|worker_2/);
});

test("triage: the sentence the console shows is the server's, and it names the SLA verdict", () => {
  const base = {
    id: "rep_1",
    reportedBy: "resident_1",
    subjectUid: "worker_2",
    subjectName: "Worker",
    jobId: "job_1",
    category: "SAFETY",
    details: "Threatened me at the gate after the job.",
    priority: "P0",
    status: REPORT_STATUS.open,
    createdAt: NOW - 30 * MINUTE,
    updatedAt: NOW - 30 * MINUTE,
    slaDueAt: NOW + 30 * MINUTE,
    triagedBy: "",
    triagedAt: 0,
    outcome: "",
    adminNotes: "",
  };

  // Within the one-hour SAFETY target.
  const within = decideTriage({
    report: base,
    status: REPORT_STATUS.triaging,
    outcome: "called the reporter",
    adminUid: "admin_1",
    now: NOW,
  });
  assert.match(triageMessage(within), /moved to triage/);
  assert.match(triageMessage(within), /within the 1-hour target/);
  // The operator's identity and the reporter's words never enter the operator-facing sentence.
  assert.doesNotMatch(triageMessage(within), /admin_1|resident_1|Threatened/);

  // Past it — the sentence must not claim the SLA was met.
  const late = decideTriage({
    report: { ...base, createdAt: NOW - 3 * HOUR, slaDueAt: NOW - 2 * HOUR },
    status: REPORT_STATUS.actioned,
    outcome: "reporter supported; account restricted",
    adminUid: "admin_1",
    now: NOW,
  });
  assert.match(triageMessage(late), /closed/);
  assert.match(triageMessage(late), /past the 1-hour target/);
});

test("metrics: a truncated read under-reports the incident count, which reads as improvement", () => {
  // R15c: `getSafetyMetrics` used to read the 500 newest documents and apply the time window in
  // memory afterwards. Past 500 incidents in the window, the OLDEST are dropped -- so `sosRaised`
  // falls, and so do `unacked` and `dispatchFailed`, precisely when the desk is busiest. The metric
  // moved in the reassuring direction under load, silently.
  //
  // This test states that arithmetic. It does NOT test the query (that needs Firestore); it pins the
  // consequence that made the query a bug rather than a tuning parameter, so the reason for the cap
  // being a REFUSAL threshold stays visible next to the code that computes the numbers.
  const now = 1_700_000_000_000;
  const day = 24 * 60 * 60 * 1000;
  const incident = (offsetDays) => ({ id: `i${offsetDays}`, status: "OPEN", raisedAt: now - offsetDays * day });

  const allWithinWindow = Array.from({ length: 600 }, (_, index) => incident(index % 20));
  const truncated = allWithinWindow.slice(0, 500);

  const full = safetyMetrics({ now, windowDays: 30, incidents: allWithinWindow, reports: [] });
  const partial = safetyMetrics({ now, windowDays: 30, incidents: truncated, reports: [] });

  assert.equal(full.sosRaised, 600);
  assert.equal(partial.sosRaised, 500);
  // The direction is the point: the partial read reports a BETTER situation than the truth.
  assert.ok(partial.sosRaised < full.sosRaised);
  assert.ok(partial.sosUnacknowledged < full.sosUnacknowledged);
});

// ---------------------------------------------------------------------------------------------
// INCIDENT-01: a safety incident has its own status vocabulary, and the dashboard has to know it.
// ---------------------------------------------------------------------------------------------

test("an untriaged incident is counted as OPEN and as BREACHING, not as neither", () => {
  // The defect this fixes: `reportsOpen` tested only OPEN/TRIAGING and `closed` only
  // ACTIONED/DISMISSED, so a `safety_incidents` record in REPORTED or TRIAGED matched neither set and
  // vanished from the dashboard. An untriaged CRITICAL incident -- the exact case the safety desk
  // exists for -- was invisible to the numbers, while still paging somebody.
  const now = 1_700_000_000_000;
  const metrics = safetyMetrics({
    now,
    incidents: [],
    reports: [
      // No deadline yet (nobody has triaged it): due immediately.
      { id: "i1", category: "assault_or_threat", priority: "CRITICAL", status: "REPORTED", createdAt: now - 7_200_000, slaDueAt: now - 7_200_000 },
    ],
  });
  assert.equal(metrics.reportsOpen, 1, "an untriaged incident is open work");
  assert.equal(metrics.reportsBreachingSla, 1, "and it is past its due time, because nobody owns it yet");
  assert.equal(metrics.reportsClosed, 0);
});

test("both vocabularies' terminal statuses close an item, and nothing else does", () => {
  const now = 1_700_000_000_000;
  const one = (status) =>
    safetyMetrics({
      now,
      incidents: [],
      reports: [{ id: "x", category: "c", priority: "P1", status, createdAt: now - 1_000, slaDueAt: now + 60_000 }],
    });
  for (const status of ["ACTIONED", "DISMISSED", "ACTION_TAKEN", "CLOSED", "REJECTED"]) {
    assert.equal(one(status).reportsClosed, 1, `${status} must count as closed`);
    assert.equal(one(status).reportsOpen, 0, `${status} must not count as open`);
  }
  for (const status of ["OPEN", "TRIAGING", "REPORTED", "TRIAGED", "INVESTIGATING"]) {
    assert.equal(one(status).reportsOpen, 1, `${status} must count as open`);
    assert.equal(one(status).reportsClosed, 0, `${status} must not count as closed`);
  }
});

// ---------------------------------------------------------------------------------------------
// REM-128: a report about a MESSAGE
//
// The message is read from Firestore by the callable and handed to the builder, so these pin the
// builder's half: the reference is stored verbatim, and the description requirement is relaxed only
// because better evidence came with it.
// ---------------------------------------------------------------------------------------------

const MESSAGE = {
  jobId: "job_1",
  messageId: "msg_9",
  senderId: "worker_2",
  text: "the actual hostile text",
  sentAt: NOW - 5 * MINUTE,
};

test("REM-128: a message report stores the message reference, not a retelling", () => {
  const report = build({}, { message: MESSAGE });
  assert.deepEqual(report.messageRef, MESSAGE, "the message must be carried verbatim");
  // The point of the reference: a moderator reads the message itself, timestamped and attributed.
  assert.equal(report.messageRef.messageId, "msg_9");
  assert.equal(report.messageRef.senderId, "worker_2", "the AUTHOR comes from the message document");
  assert.equal(report.messageRef.sentAt, NOW - 5 * MINUTE, "the message's own timestamp, not the report's");
  assert.equal(report.createdAt, NOW, "the report keeps its own timestamp too");
});

test("REM-128: reporting a message does not require describing what it says", () => {
  // AC3. The description floor normally refuses anything under a sentence, which would make a
  // harassment victim reproduce the harassment as the price of reporting it.
  assert.throws(() => build({ details: "" }), /describe what happened/);
  const report = build({ details: "" }, { message: MESSAGE });
  assert.equal(report.messageRef.messageId, "msg_9");
  assert.equal(report.details, "");
  // ...and a note is still kept when one is given.
  const withNote = build({ details: "third time today" }, { message: MESSAGE });
  assert.equal(withNote.details, "third time today");
});

test("REM-128: an ordinary account report carries NO message reference", () => {
  const report = build();
  assert.equal(report.messageRef, undefined);
  assert.ok(!("messageRef" in report), "the field is absent, not present-and-empty");
});

test("REM-128: a very long message does not make its own report unfilable", () => {
  // A 10k-character message must not be rejected because of its length. The CALLABLE applies the
  // bound (`slice(0, MAX_DETAILS_LENGTH)`, in index.ts) before calling this builder, so what is pinned
  // here is the builder's contract: it accepts whatever text it is handed. The alternative -- refusing
  // a report because the message it is about was long -- would make abusive walls of text unrefusable.
  assert.ok(MAX_DETAILS_LENGTH > 0);
  const long = { ...MESSAGE, text: "x".repeat(10_000) };
  const report = build({ details: "" }, { message: long });
  assert.equal(report.messageRef.text.length, 10_000);
});

// ---------------------------------------------------------------------------------------------
// REM-128: the ACCESS decision.
//
// These exist because the first version of this check lived inline in `fileReport` and could be
// disabled with `if (false && ...)` without failing a single test. A security decision that no test
// can reach is a security decision verified by reading it.
// ---------------------------------------------------------------------------------------------

const JOB = { postedByUid: "resident_1", assignedProviderUid: "worker_2" };
const MSG = { jobId: "job_1", messageId: "msg_9", senderId: "worker_2", text: "hostile", timestamp: NOW };

test("REM-128: a job participant may report a message", () => {
  // The resident reports the worker's message.
  const verdict = decideMessageReport({ reporterUid: "resident_1", job: JOB, message: MSG });
  assert.equal(verdict.kind, "REPORT");
  // And the reverse direction, because either party can be harassed: a worker reports a resident's
  // message on the same job.
  const residentMessage = { ...MSG, messageId: "msg_10", senderId: "resident_1", text: "abusive" };
  const reverse = decideMessageReport({ reporterUid: "worker_2", job: JOB, message: residentMessage });
  assert.equal(reverse.kind, "REPORT");
  assert.equal(reverse.subjectUid, "resident_1");
});

test("REM-128: a stranger cannot report a message they are not party to", () => {
  // The Admin SDK bypasses `firestore.rules`, so the participant check has to be written out. Without
  // it, any signed-in account could name a stranger's job and message and have the server copy that
  // message into a report the caller can then read.
  const verdict = decideMessageReport({ reporterUid: "stranger_3", job: JOB, message: MSG });
  assert.equal(verdict.kind, "REJECT");
  assert.equal(verdict.reason, "permission-denied");
});

test("REM-128: the SUBJECT is the message's author, not whoever the caller names", () => {
  // The attack this blocks: file a report against an innocent third party, attach somebody else's
  // message, and let the moderator see a hostile message next to the wrong name.
  const verdict = decideMessageReport({ reporterUid: "resident_1", job: JOB, message: MSG });
  assert.equal(verdict.kind, "REPORT");
  assert.equal(verdict.subjectUid, "worker_2", "the subject must come from senderId");
});

test("REM-128: a message with no author cannot be reported", () => {
  const verdict = decideMessageReport({
    reporterUid: "resident_1",
    job: JOB,
    message: { ...MSG, senderId: "" },
  });
  assert.equal(verdict.kind, "REJECT");
  assert.equal(verdict.reason, "failed-precondition");
});

test("REM-128: an account cannot report its own message", () => {
  const verdict = decideMessageReport({ reporterUid: "worker_2", job: JOB, message: MSG });
  assert.equal(verdict.kind, "REJECT");
  assert.equal(verdict.reason, "invalid-argument");
});

test("REM-128: a missing job or missing message is refused before anything is written", () => {
  assert.equal(decideMessageReport({ reporterUid: "resident_1", job: undefined, message: MSG }).reason, "not-found");
  assert.equal(decideMessageReport({ reporterUid: "resident_1", job: JOB, message: undefined }).reason, "not-found");
  // A caller-supplied job that the message does not belong to cannot re-point the subject either:
  // the message's own sender still decides it.
  const other = decideMessageReport({ reporterUid: "resident_1", job: JOB, message: { ...MSG, senderId: "resident_1" } });
  assert.equal(other.kind, "REJECT", "reporting the only other party is a self-report");
});

test("REM-128: the timestamp stored is the message's, not the report's", () => {
  const verdict = decideMessageReport({ reporterUid: "resident_1", job: JOB, message: MSG });
  assert.equal(verdict.message.sentAt, NOW);
  assert.notEqual(verdict.message.sentAt, Date.now(), "must come from the document, not the clock");
});

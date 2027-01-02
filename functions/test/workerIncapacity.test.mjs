import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

import {
  ACKNOWLEDGEMENT_SLA_MS,
  MEDICAL_EMERGENCY_NOTICE,
  abuseRiskSignals,
  acknowledge,
  fileIncapacityReport,
  handlingFor,
  isUnacknowledged,
  recommendSettlement,
  resolve,
  withdraw,
  participantUidsOf,
} from "../lib/workerIncapacity.js";

const NOW = 1_700_000_000_000;
const PARTIES = ["uid_worker", "uid_resident"];

function report(over = {}) {
  const result = fileIncapacityReport({
    reportId: "r1",
    jobId: "job_1",
    reportedByUid: "uid_resident",
    reporterRole: "RESIDENT",
    jobParticipantUids: PARTIES,
    note: "He collapsed in the kitchen and is not responding.",
    createdAt: NOW,
    ...over,
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.report;
}

// --- the thing that must never be softened -------------------------------------------------------

test("every handling tells the person this does NOT call emergency services", () => {
  // The single most dangerous ambiguity in this feature: a button that looks like it summons an ambulance
  // and does not. Asserted on the constant AND on the per-role handling, because the handling is what ships.
  assert.match(MEDICAL_EMERGENCY_NOTICE, /does not contact an ambulance or the police/i);
  assert.match(MEDICAL_EMERGENCY_NOTICE, /call emergency services now/i);

  for (const role of ["WORKER", "RESIDENT", "BYSTANDER"]) {
    const handling = handlingFor(report({ reporterRole: role, reportedByUid: "uid_worker" }));
    assert.equal(handling.emergencyNotice, MEDICAL_EMERGENCY_NOTICE, role);
  }
});

// --- acceptance: permissive on words, strict on binding -------------------------------------------

test("a resident can report one short word, because the worker may not be able to", () => {
  const result = fileIncapacityReport({
    reportId: "r2",
    jobId: "job_1",
    reportedByUid: "uid_resident",
    reporterRole: "RESIDENT",
    jobParticipantUids: PARTIES,
    note: "Fainted",
    createdAt: NOW,
  });
  assert.equal(result.ok, true);
});

test("an empty note is refused, because support has nothing to act on", () => {
  const result = fileIncapacityReport({
    reportId: "r3",
    jobId: "job_1",
    reportedByUid: "uid_resident",
    reporterRole: "RESIDENT",
    jobParticipantUids: PARTIES,
    note: "  ",
    createdAt: NOW,
  });
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /one word is enough/i);
});

test("someone who is not a party to the job cannot report on it", () => {
  // Otherwise any account can cancel a stranger's job by claiming an emergency.
  const result = fileIncapacityReport({
    reportId: "r4",
    jobId: "job_1",
    reportedByUid: "uid_stranger",
    reporterRole: "BYSTANDER",
    jobParticipantUids: PARTIES,
    note: "I saw an ambulance outside",
    createdAt: NOW,
  });
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /not a party to this job/i);

  assert.deepEqual(participantUidsOf({
    postedByUid: "uid_resident",
    assignedProviderUid: "uid_worker",
    assignedProviderId: "stale_catalogue_alias",
  }), ["uid_resident", "uid_worker"], "a valid canonical worker UID outranks legacy aliases");
  for (const missingCanonicalUid of [undefined, null, ""]) {
    assert.deepEqual(participantUidsOf({
      postedByUid: "uid_resident",
      assignedProviderUid: missingCanonicalUid,
      assignedProviderId: "uid_worker",
    }), ["uid_resident", "uid_worker"], "explicit legacy-missing markers retain alias compatibility");
  }
  for (const malformedCanonicalUid of [false, 0, " "]) {
    assert.deepEqual(participantUidsOf({
      postedByUid: "uid_resident",
      assignedProviderUid: malformedCanonicalUid,
      assignedProviderId: "uid_worker",
    }), ["uid_resident"], "a malformed present canonical value cannot authorize a legacy participant alias");
  }
});

test("a report must be bound to a job and an author", () => {
  for (const patch of [{ jobId: "" }, { reportedByUid: "" }, { reportId: "" }]) {
    const result = fileIncapacityReport({
      reportId: "r5",
      jobId: "job_1",
      reportedByUid: "uid_resident",
      reporterRole: "RESIDENT",
      jobParticipantUids: PARTIES,
      note: "Collapsed and cannot get up",
      createdAt: NOW,
      ...patch,
    });
    assert.equal(result.ok, false, JSON.stringify(patch));
  }
});

test("an unknown role is refused rather than defaulted", () => {
  const result = fileIncapacityReport({
    reportId: "r6",
    jobId: "job_1",
    reportedByUid: "uid_resident",
    reporterRole: "ADMIN",
    jobParticipantUids: PARTIES,
    note: "Collapsed and cannot get up",
    createdAt: NOW,
  });
  assert.equal(result.ok, false);
});

// --- timers and money stop, and say so ------------------------------------------------------------

test("timers and money movement freeze while the report is open", () => {
  const handling = handlingFor(report());
  assert.equal(handling.suspendTimers, true);
  assert.equal(handling.freezeMoneyMovement, true);
  assert.equal(handling.jobAction, "MARK_AT_RISK");
});

test("the resident is told the job is paused, and the worker is told nothing will be charged", () => {
  // THIS TEST USED TO ASSERT THE OPPOSITE OF ONE OF ITS OWN LINES, and that is worth recording.
  //
  // It required `residentMessage` to match /no one is in trouble/i. The platform cannot know that: it is
  // generated from a boolean about who filed the report, next to a case where somebody may be unconscious.
  // It was the strongest reassurance on the screen and the least supported sentence in the module -- the kind
  // of line a person quotes back after a death, and one the acceptance criteria single out ("never imply
  // emergency services have been contacted" is the same rule about the same failing: saying more than is true
  // about help that is coming).
  //
  // So the assertion is inverted: the message must NOT claim anyone is safe, and must say the two things the
  // system can stand behind. The worker's half is unchanged, because "nothing will be charged or cancelled"
  // is true and is enforced by the freeze this module returns.
  const handling = handlingFor(report());
  assert.doesNotMatch(handling.residentMessage, /no one is in trouble|nobody is in trouble/i);
  assert.doesNotMatch(handling.residentMessage, /will call you|call you back/i);
  assert.match(handling.residentMessage, /paused/i);
  assert.match(handling.residentMessage, /support team/i);
  assert.match(handling.workerMessage, /nothing will be charged or cancelled/i);
  // And the worker is told, in their own message, that this report does not summon medical help.
  assert.match(handling.workerMessage, /call emergency services/i);
});

test("a report raised on the worker's behalf is marked as unconfirmed", () => {
  // The worker has not agreed to anything; treating a resident's account as the worker's would let the
  // resident speak for them in a dispute.
  assert.equal(report({ reporterRole: "RESIDENT" }).raisedOnWorkersBehalf, true);
  assert.equal(report({ reporterRole: "BYSTANDER", reportedByUid: "uid_resident" }).raisedOnWorkersBehalf, true);
  assert.equal(
    report({ reporterRole: "WORKER", reportedByUid: "uid_worker" }).raisedOnWorkersBehalf,
    false
  );
});

// --- settlement: proportional, never punitive, never automatic -------------------------------------

test("work already done is paid for; the rest is refunded", () => {
  const recommendation = recommendSettlement({ completedFraction: 0.4, disputed: false, completedAfterReport: false });
  assert.equal(recommendation.kind, "PAY_WORKER_FOR_COMPLETED_WORK");
  assert.equal(recommendation.fraction, 0.4);
  assert.match(recommendation.reason, /not a reason for either to lose out/i);
});

test("no work recorded means a full refund, and says nobody is blamed", () => {
  const recommendation = recommendSettlement({ completedFraction: 0, disputed: false, completedAfterReport: false });
  assert.equal(recommendation.kind, "REFUND_RESIDENT_IN_FULL");
  assert.match(recommendation.reason, /nobody is blamed/i);
});

test("a dispute about how much was done goes to a human instead of either default", () => {
  const recommendation = recommendSettlement({ completedFraction: 0.8, disputed: true, completedAfterReport: false });
  assert.equal(recommendation.kind, "HUMAN_REVIEW_EVIDENCE");
  assert.equal(recommendation.fraction, 0);
});

test("a job that finished after recovery follows the normal release path", () => {
  const recommendation = recommendSettlement({ completedFraction: 0.2, disputed: true, completedAfterReport: true });
  assert.equal(recommendation.kind, "PAY_WORKER_FOR_COMPLETED_WORK");
  assert.equal(recommendation.fraction, 1);
});

test("a nonsense completed fraction cannot become a payout above 100%", () => {
  // The fraction comes from evidence counts and could be wrong; a payout over the agreed total is money the
  // platform does not have.
  assert.equal(recommendSettlement({ completedFraction: 5, disputed: false, completedAfterReport: false }).fraction, 1);
  assert.equal(recommendSettlement({ completedFraction: -2, disputed: false, completedAfterReport: false }).fraction, 0);
  assert.equal(
    recommendSettlement({ completedFraction: NaN, disputed: false, completedAfterReport: false }).kind,
    "REFUND_RESIDENT_IN_FULL"
  );
});

// --- abuse signals inform a human, and never block a report ---------------------------------------

test("a repeat reporter is flagged but the report is still raised", () => {
  const signals = abuseRiskSignals({
    report: report(),
    reportsBySameUserIn90Days: 4,
    subjectOfOpenComplaint: false,
    minutesSinceScheduledStart: 10,
    hasWorkEvidence: true,
  });
  assert.equal(signals.length, 1);
  assert.match(signals[0], /consistent with a genuinely unwell person/i);
});

test("a report that arrives just after a complaint is flagged as a possible clock-stop", () => {
  const signals = abuseRiskSignals({
    report: report(),
    reportsBySameUserIn90Days: 1,
    subjectOfOpenComplaint: true,
    minutesSinceScheduledStart: 5,
    hasWorkEvidence: false,
  });
  assert.ok(signals.some((signal) => /stop the clock/i.test(signal)));
});

test("a worker claiming incapacity with no work done is pointed at a refund", () => {
  const signals = abuseRiskSignals({
    report: report({ reporterRole: "WORKER", reportedByUid: "uid_worker" }),
    reportsBySameUserIn90Days: 1,
    subjectOfOpenComplaint: false,
    minutesSinceScheduledStart: 30,
    hasWorkEvidence: false,
  });
  assert.ok(signals.some((signal) => /refund rather than a payout/i.test(signal)));
});

test("a clean, evidenced report produces no signals at all", () => {
  const signals = abuseRiskSignals({
    report: report({ reporterRole: "WORKER", reportedByUid: "uid_worker" }),
    reportsBySameUserIn90Days: 1,
    subjectOfOpenComplaint: false,
    minutesSinceScheduledStart: 60,
    hasWorkEvidence: true,
  });
  assert.deepEqual(signals, []);
});

// --- the acknowledgement promise ------------------------------------------------------------------

test("an unacknowledged report is flagged after five minutes, not an hour", () => {
  const open = report();
  assert.equal(isUnacknowledged(open, NOW + ACKNOWLEDGEMENT_SLA_MS - 1), false);
  assert.equal(isUnacknowledged(open, NOW + ACKNOWLEDGEMENT_SLA_MS + 1), true);
});

test("acknowledging records who and stops the clock", () => {
  const result = acknowledge(report(), "support_1", NOW + 60_000);
  assert.equal(result.ok, true);
  assert.equal(result.report.status, "ACKNOWLEDGED");
  assert.equal(result.report.acknowledgedBy, "support_1");
  assert.equal(isUnacknowledged(result.report, NOW + 10 * 60_000), false);
});

test("an acknowledgement must have an author, and cannot happen twice", () => {
  assert.equal(acknowledge(report(), "  ", NOW).ok, false);
  const once = acknowledge(report(), "support_1", NOW).report;
  assert.equal(acknowledge(once, "support_2", NOW).ok, false);
});

// --- resolution ---------------------------------------------------------------------------------

test("resolving needs a rationale, so 'resolved' cannot mean 'ignored'", () => {
  const acknowledged = acknowledge(report(), "support_1", NOW).report;
  assert.equal(resolve(acknowledged, { operatorUid: "support_1", resolution: "ok", now: NOW }).ok, false);
  const proper = resolve(acknowledged, {
    operatorUid: "support_1",
    resolution: "Spoke to both; worker recovered, refunded the unstarted portion.",
    now: NOW,
  });
  assert.equal(proper.ok, true);
  assert.equal(proper.report.status, "RESOLVED");
});

test("a resolved report cannot be resolved again", () => {
  const acknowledged = acknowledge(report(), "support_1", NOW).report;
  const resolved = resolve(acknowledged, {
    operatorUid: "support_1",
    resolution: "Spoke to both parties and closed it out.",
    now: NOW,
  }).report;
  assert.equal(
    resolve(resolved, { operatorUid: "support_1", resolution: "Closing it a second time now.", now: NOW }).ok,
    false
  );
});

// --- withdrawal ----------------------------------------------------------------------------------

test("only the worker who raised it can withdraw", () => {
  const byResident = report({ reporterRole: "RESIDENT" });
  assert.equal(withdraw(byResident, "uid_resident", NOW).ok, false, "a resident's report stays for review");

  const byWorker = report({ reporterRole: "WORKER", reportedByUid: "uid_worker" });
  assert.equal(withdraw(byWorker, "uid_resident", NOW).ok, false, "the other party cannot withdraw it");
  const withdrawn = withdraw(byWorker, "uid_worker", NOW);
  assert.equal(withdrawn.ok, true);
  assert.equal(withdrawn.report.status, "WITHDRAWN");
});

test("withdrawal keeps the record, it does not delete it", () => {
  const byWorker = report({ reporterRole: "WORKER", reportedByUid: "uid_worker" });
  const withdrawn = withdraw(byWorker, "uid_worker", NOW).report;
  // The report id and the original note survive: a withdrawn report is how the platform learns how it
  // performed under pressure, and a vanished one teaches nothing.
  assert.equal(withdrawn.reportId, "r1");
  assert.equal(withdrawn.note.length > 0, true);
});

// ---------------------------------------------------------------------------
// The notice must not promise a response the system cannot deliver.
// -----------------------------------------------------------------------------

test("no message tells a person in an emergency that somebody will call them back", () => {
  // This sentence was shipped. Nothing in `functions/` reads a phone number for this flow, the incident
  // queue row carries no contact field, and no code path places an outbound call -- so "who will call you
  // back" described an integration that does not exist. It is the exact failure the acceptance criteria
  // forbid, in the one situation where a person may decide what to do next based on what the screen says.
  //
  // The check is on every message the module can return to a reporter, not just the constant, because the
  // promise was ALSO hard-coded in two of the per-status strings.
  //
  // Comments are stripped first. The module's own doc comment records that this sentence was REMOVED and
  // quotes it, so a naive grep over the file fails on the explanation rather than on the defect -- and a
  // test that forces the rationale to be deleted to go green is a test that destroys its own audit trail.
  const source = readFileSync(new URL("../src/workerIncapacity.ts", import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  const userFacing = source.match(/"[^"\n]*"/g) ?? [];
  const promising = userFacing.filter((literal) => /call you back|will call you/i.test(literal));
  assert.deepEqual(
    promising,
    [],
    `no message may promise a callback: there is no outbound-call path and no phone number is collected. ` +
      `Found: ${promising.join(" | ")}`
  );

  // And the notice must still say the two things it exists to say. Removing the false promise must not
  // quietly remove the true warning with it.
  assert.match(MEDICAL_EMERGENCY_NOTICE, /does not contact an ambulance/i);
  assert.match(MEDICAL_EMERGENCY_NOTICE, /call emergency services now/i);
  // It says what DOES happen, positively, so the person knows the report is not lost.
  assert.match(MEDICAL_EMERGENCY_NOTICE, /support team/i);
});

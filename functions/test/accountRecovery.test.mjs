import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  EVIDENCE_WEIGHT,
  OBJECTION_WINDOW_MS,
  RECOVERY_THRESHOLD,
  applicantMessage,
  decideRecovery,
  evidenceScore,
  extractRecoveryApplicant,
  extractRecoveryReviewers,
  isOverdue,
} from "../lib/accountRecovery.js";

const HOUR = 3_600_000;
const evidence = (kind, overrides = {}) => ({
  kind,
  collectedBy: "agent_1",
  collectedAt: 0,
  reference: `ref_${kind}`,
  ...overrides,
});
const request = (overrides = {}) => ({
  kind: "NUMBER_CHANGE",
  status: "UNDER_REVIEW",
  evidence: [],
  submittedAt: 0,
  ...overrides,
});

// ------------------------------------------------------------------------------------------------
// T7: the failure direction that matters most is granting, not refusing.
// ------------------------------------------------------------------------------------------------

test("T7: self-declaration is worth nothing, because it is not evidence", () => {
  // A support agent reading a message is not a control. If SELF_DECLARATION counted, every recovery
  // would be granted on a persuasive phone call -- which is the social engineering channel this exists
  // to close.
  assert.equal(EVIDENCE_WEIGHT.SELF_DECLARATION, 0);
  const onlyClaims = evidenceScore([evidence("SELF_DECLARATION"), evidence("SECURITY_QUESTIONS")]);
  assert.equal(onlyClaims, 10);
  assert.ok(onlyClaims < RECOVERY_THRESHOLD.DEVICE_CHANGE, "claims alone must never clear even the lowest bar");
  assert.equal(decideRecovery(request({ evidence: [evidence("SELF_DECLARATION")] }), HOUR * 100).kind, "REFUSE");
});

test("T7: an evidence item with no collector or no reference does not count", () => {
  // "OTP verified" typed into a form with nothing behind it is a sentence, not a check. This is the
  // precise shape an insider or a hurried agent produces.
  assert.equal(evidenceScore([evidence("OTP_AT_KNOWN_NUMBER", { collectedBy: "" })]), 0);
  assert.equal(evidenceScore([evidence("OTP_AT_KNOWN_NUMBER", { reference: "" })]), 0);
});

test("T7: the same check noted twice is still one check", () => {
  // Counting duplicates would let an agent reach any threshold by annotating the same phone call twice.
  const twice = evidenceScore([evidence("JOB_HISTORY_CORROBORATION"), evidence("JOB_HISTORY_CORROBORATION")]);
  assert.equal(twice, EVIDENCE_WEIGHT.JOB_HISTORY_CORROBORATION);
});

test("T7: one decisive check (an OTP at the known number) clears the number-change bar", () => {
  // The common case should not require an investigation: the owner still has the SIM and proved it.
  const decision = decideRecovery(
    request({ kind: "NUMBER_CHANGE", evidence: [evidence("OTP_AT_KNOWN_NUMBER")] }),
    HOUR * 48
  );
  assert.equal(decision.kind, "GRANT");
  assert.equal(decision.requiresDualApproval, true, "a number change can move payouts, so one approver is not enough");
});

test("T7: a lost SIM needs more than a lost number change, because there is no OTP to disprove it", () => {
  // This is the case an attacker is most likely to manufacture: the OTP route is unavailable BY
  // DEFINITION, so the evidence is entirely documentary and the bar has to be higher.
  assert.ok(RECOVERY_THRESHOLD.SIM_LOST > RECOVERY_THRESHOLD.NUMBER_CHANGE);
  const documentary = [evidence("ID_DOCUMENT_MATCH"), evidence("JOB_HISTORY_CORROBORATION")];
  const decision = decideRecovery(request({ kind: "SIM_LOST", evidence: documentary }), HOUR * 72);
  assert.equal(decision.kind, "GRANT");

  // The same evidence is not enough for a lost SIM if it is only ONE document and a claim.
  const thin = decideRecovery(
    request({ kind: "SIM_LOST", evidence: [evidence("ID_DOCUMENT_MATCH"), evidence("SELF_DECLARATION")] }),
    HOUR * 72
  );
  assert.equal(thin.kind, "REFUSE");
});

test("T7: sufficient evidence still waits out the objection window", () => {
  // The window is not a formality. It is the only moment at which a genuine owner, still holding the
  // old number, can stop a takeover they did not ask for.
  const req = request({
    kind: "NUMBER_CHANGE",
    submittedAt: 0,
    evidence: [evidence("OTP_AT_KNOWN_NUMBER")],
  });

  const early = decideRecovery(req, HOUR); // one hour in
  assert.equal(early.kind, "AWAIT");
  assert.match(early.reason, /objection window/);

  const afterWindow = decideRecovery(req, OBJECTION_WINDOW_MS.NUMBER_CHANGE + 1);
  assert.equal(afterWindow.kind, "GRANT");
});

test("T7: the objection window is longer for the case an attacker is most likely to fake", () => {
  assert.ok(OBJECTION_WINDOW_MS.SIM_LOST > OBJECTION_WINDOW_MS.NUMBER_CHANGE);
  // A device change keeps the existing number, so the owner is reachable throughout and there is nothing
  // to attack; waiting would only delay a legitimate person.
  assert.equal(OBJECTION_WINDOW_MS.DEVICE_CHANGE, 0);
});

test("T7: dual approval is required where a recovery can move money or shed a verified identity", () => {
  // One operator's judgement is not enough where an insider, or a persuasive caller, can BE the attack.
  // Making it a property of the DECISION rather than a UI step is what keeps it from being skipped.
  const grant = (kind) =>
    decideRecovery(
      request({ kind, submittedAt: 0, evidence: [evidence("OTP_AT_KNOWN_NUMBER"), evidence("ID_DOCUMENT_MATCH")] }),
      HOUR * 100
    );
  assert.equal(grant("NUMBER_CHANGE").requiresDualApproval, true);
  assert.equal(grant("SIM_LOST").requiresDualApproval, true);
  assert.equal(grant("DEVICE_CHANGE").requiresDualApproval, false, "a device change cannot move anything");
});

test("T7: a granted or withdrawn request cannot be granted again", () => {
  // Re-granting is how a second, unauthorised change rides on the first approval.
  const strong = [evidence("OTP_AT_KNOWN_NUMBER"), evidence("ID_DOCUMENT_MATCH")];
  assert.equal(decideRecovery(request({ status: "GRANTED", evidence: strong }), HOUR * 100).kind, "REFUSE");
  assert.equal(decideRecovery(request({ status: "WITHDRAWN", evidence: strong }), HOUR * 100).kind, "REFUSE");
});

test("T7: the applicant is told nothing that would let them probe the bar", () => {
  // Telling an applicant "one more piece of evidence gets you over" is a checklist for an attacker, and
  // telling them the score lets them probe the threshold.
  const refuse = decideRecovery(request(), HOUR);
  const message = applicantMessage(refuse);
  assert.doesNotMatch(message, /\d+ of \d+|score|threshold|points/i);
  assert.doesNotMatch(applicantMessage(decideRecovery(request({ evidence: [evidence("OTP_AT_KNOWN_NUMBER")] }), 0)), /evidence/i);
});

test("T7: an unattended request goes overdue, and a decided one does not", () => {
  // Support SLAs depend on this: a recovery request sitting for a week is a person locked out of their
  // livelihood, and nothing else in the system would notice.
  const waiting = request({ status: "SUBMITTED", submittedAt: 0 });
  assert.equal(isOverdue(waiting, HOUR * 30, 24), true);
  assert.equal(isOverdue(waiting, HOUR * 2, 24), false);
  assert.equal(isOverdue(request({ status: "GRANTED", submittedAt: 0 }), HOUR * 100, 24), false);
});

test("T7: every recovery kind has a reachable threshold with real evidence", () => {
  // A threshold no combination of real checks can reach is a permanent lockout with extra steps.
  for (const kind of ["NUMBER_CHANGE", "SIM_LOST", "DEVICE_CHANGE"]) {
    const best = Object.entries(EVIDENCE_WEIGHT)
      .filter(([key]) => key !== "SELF_DECLARATION")
      .map(([, value]) => value)
      .sort((a, b) => b - a)
      .slice(0, 2)
      .reduce((sum, value) => sum + value, 0);
    assert.ok(
      Math.min(best, 100) >= RECOVERY_THRESHOLD[kind],
      `${kind} requires ${RECOVERY_THRESHOLD[kind]} but the two strongest checks only reach ${best}`
    );
  }
});

// SAFETY-014: separation of duties is decided from the reviewer set extracted from the persisted
// record. The extraction must read BOTH persisted shapes (a lone `reviewedBy` and a `reviewLog`
// history), and any malformed shape must refuse rather than silently shorten the reviewer set --
// a shortened set is exactly how a reviewer ends up deciding their own review.
test("SAFETY-014: reviewers are extracted from both persisted shapes", () => {
  assert.deepEqual([...extractRecoveryReviewers({ reviewedBy: "op_a" }).reviewers], ["op_a"]);
  assert.deepEqual(
    [...extractRecoveryReviewers({ reviewedBy: "op_a", reviewLog: [{ reviewedBy: "op_b" }, { reviewedBy: "op_a" }] }).reviewers].sort(),
    ["op_a", "op_b"],
  );
  const none = extractRecoveryReviewers({});
  assert.equal(none.ok, true);
  assert.equal(none.reviewers.size, 0);
});

test("SAFETY-014: malformed review history refuses instead of deciding on a partial set", () => {
  for (const request of [
    { reviewedBy: 42 },
    { reviewedBy: "   " },
    { reviewedBy: " op_a" },
    { reviewLog: "op_a" },
    { reviewLog: [null] },
    { reviewLog: [["op_a"]] },
    { reviewLog: [{ by: "op_a" }] },
    { reviewLog: [{ reviewedBy: "" }] },
  ]) {
    assert.deepEqual(
      extractRecoveryReviewers(request),
      { ok: false, reason: "MALFORMED_REVIEW_HISTORY" },
      JSON.stringify(request),
    );
  }
});

test("SAFETY-014: the applicant is read under any of the writers' field names, in precedence order", () => {
  assert.equal(extractRecoveryApplicant({ applicantUid: "a", requestedBy: "b", uid: "c" }), "a");
  assert.equal(extractRecoveryApplicant({ requestedBy: "b", uid: "c" }), "b");
  assert.equal(extractRecoveryApplicant({ uid: "c" }), "c");
  assert.equal(extractRecoveryApplicant({ applicantUid: 42 }), "");
  assert.equal(extractRecoveryApplicant({}), "");
});

test("SAFETY-014: decideAccountRecovery gates on recovery.decide and refuses the reviewer, on the record", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const index = fs.readFileSync(path.join(root, "functions/src/index.ts"), "utf8");
  const segment = index.slice(index.indexOf("export const decideAccountRecovery"));
  assert.match(segment, /requireCapability\(context, "recovery\.decide"\)/);
  assert.match(segment, /reviewers\.has\(actorUid\)/, "the reviewing operator cannot also decide");
  assert.match(segment, /SELF_REVIEW: the reviewing operator cannot also decide/, "the refusal is ledger-recorded");
  assert.match(segment, /You cannot decide your own recovery request/, "the applicant cannot decide either");
});

import test from "node:test";
import assert from "node:assert/strict";

import {
  DIAGNOSTIC_FIELDS,
  STATUS_LABELS,
  SUGGESTION_STATUS_LABELS,
  buildBugReport,
  buildSuggestion,
  canTransition,
  canTransitionSuggestion,
  isTriageOverdue,
  makeReference,
  redact,
  sanitiseDiagnostics,
} from "../lib/bugReporting.js";

const valid = {
  category: "PAYMENT",
  title: "Payment screen spins forever",
  description: "After tapping Pay the spinner never stops. It has done this twice on a 4G connection.",
};

// ------------------------------------------------------------------------------------------------
// T43: diagnostics must not carry credentials. This is the requirement that shapes the module.
// ------------------------------------------------------------------------------------------------

test("T43: an API key pasted into a description is redacted", () => {
  // A person pasting an error message does not know that the string inside it is a bearer credential.
  // Redaction cannot rely on the reporter censoring themselves.
  const key = "AIza" + "A".repeat(35);
  assert.match(redact(`Error: key ${key} rejected`), /\[redacted-key\]/);
  assert.doesNotMatch(redact(`Error: key ${key} rejected`), /AIza/);
});

test("T43: a bearer token, a JWT and a long opaque key are all redacted", () => {
  assert.match(
    redact("Authorization: Bearer abcdefghijklmnopqrstuvwxyz012345"),
    /\[redacted-token\]/
  );
  const jwt = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
  assert.doesNotMatch(redact(`token ${jwt}`), /eyJhbGciOiJSUzI1NiJ9/);
  // A long opaque run with digits and letters -- the shape of a session id, a hash, or a provider key.
  //
  // Deliberately NOT spelled with a real provider's key prefix. The pattern under test is the generic
  // "32+ alphanumerics containing digits and letters" rule, not any vendor's format, and writing a
  // credential-shaped literal into a fixture trips GitHub push protection (it did: GH013, Stripe API Key)
  // while teaching every scanner that this repository contains keys that are not really there. The prefix
  // was never what the assertion was about; the length and the digit/letter mix are.
  assert.match(redact(`key ${"a1b2c3d4".repeat(4)}`), /\[redacted-value\]/);
});

test("T43: an OTP written next to its own label is redacted, but a plain error number is kept", () => {
  // Redacting every number would destroy the repro detail ("error 4001 on screen 3"), which is the whole
  // reason diagnostics exist. The label is what distinguishes a code from a fault code.
  assert.doesNotMatch(redact("the OTP was 483920"), /483920/);
  assert.match(redact("the OTP was 483920"), /\[redacted-code\]/);
  // A fault code survives.
  assert.match(redact("error 4001 on the checkout screen"), /4001/);
});

test("T43: a phone number in a report is redacted", () => {
  // A report is not a place to widen the set of people who can see someone's number beyond the parties
  // already on the job.
  assert.doesNotMatch(redact("call me on 0771234567"), /0771234567/);
  assert.doesNotMatch(redact("reach me at +256772123456"), /772123456/);
});

test("T43: a diagnostic named like a secret is dropped outright, whatever it contains", () => {
  // Some secrets are well-formed as ordinary text: a six-digit OTP is indistinguishable from a house
  // number, and a session token has no marker. The NAME is the only reliable signal.
  const { accepted, dropped } = sanitiseDiagnostics({
    appVersion: "1.2.3",
    authToken: "abc",
    password: "hunter2",
    otp: "123456",
    apiKey: "AIzaXYZ",
    sessionId: "s-1",
  });
  assert.deepEqual(Object.keys(accepted), ["appVersion"]);
  for (const field of ["authToken", "password", "otp", "apiKey", "sessionId"]) {
    assert.ok(dropped.some((entry) => entry.field === field && entry.reason === "SECRET_FIELD"), `${field} was not dropped`);
  }
});

test("T43: diagnostics are an ALLOWLIST, not a denylist", () => {
  // A denylist has to anticipate every secret the app will ever hold, and the first one it misses leaks.
  // An allowlist can only be wrong by omission, which loses a repro detail rather than a credential.
  const { accepted, dropped } = sanitiseDiagnostics({ appVersion: "1.0", somethingNew: "value" });
  assert.deepEqual(Object.keys(accepted), ["appVersion"]);
  assert.ok(dropped.some((entry) => entry.field === "somethingNew" && entry.reason === "UNKNOWN_FIELD"));
  assert.ok(DIAGNOSTIC_FIELDS.includes("appVersion"));
});

test("T43: a nested object cannot smuggle a payload through the allowlist", () => {
  // An "extra" bag is how an allowlist gets bypassed one level down.
  const { accepted, dropped } = sanitiseDiagnostics({ screen: { deep: "payload" } });
  assert.equal(accepted.screen, undefined);
  assert.ok(dropped.some((entry) => entry.reason === "NOT_A_SCALAR"));
});

test("T43: a diagnostic value is itself redacted, because a value can be a secret", () => {
  const { accepted } = sanitiseDiagnostics({ lastErrorCode: "Bearer abcdefghijklmnopqrstuvwxyz012345" });
  assert.match(String(accepted.lastErrorCode), /redacted/);
});

test("T43: an over-long diagnostic value is dropped, not truncated", () => {
  // Truncation would keep the beginning of whatever it is -- and the beginning of a log line is where the
  // header lives.
  const { accepted, dropped } = sanitiseDiagnostics({ lastErrorCode: "x".repeat(500) });
  assert.equal(accepted.lastErrorCode, undefined);
  assert.ok(dropped.some((entry) => entry.reason === "TOO_LONG"));
});

// ------------------------------------------------------------------------------------------------
// T43: a report has to be actionable, or it is a one-star review with extra steps.
// ------------------------------------------------------------------------------------------------

test("T43: a one-word description is refused with a specific reason", () => {
  const result = buildBugReport({ ...valid, description: "broken" }, 1_700_000_000_000, 1);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /twenty characters/);
});

test("T43: a valid report is built with a redacted body and a readable reference", () => {
  const result = buildBugReport(
    { ...valid, diagnostics: { appVersion: "1.2.3", otp: "998877" } },
    1_700_000_000_000,
    7
  );
  assert.equal(result.ok, true);
  assert.equal(result.report.status, "SUBMITTED");
  assert.match(result.report.reference, /^PAY-\d{6}-[2-9A-HJ-NP-Z]{1,4}$/);
  assert.equal(result.report.diagnostics.accepted.appVersion, "1.2.3");
  assert.equal(result.report.diagnostics.accepted.otp, undefined);
});

test("T43: the reference is dictatable — no 0/O or 1/I/L", () => {
  // It is read out over a bad line, often in a noisy place. A reference someone mishears is a report that
  // cannot be found.
  for (let i = 0; i < 200; i += 1) {
    const ref = makeReference("LOGIN", 1_700_000_000_000, i);
    const suffix = ref.split("-")[2];
    assert.doesNotMatch(suffix, /[01OIL]/, `reference ${ref} contains an ambiguous character`);
  }
});

test("T43: a fixed report can be reopened rather than refiled", () => {
  // A regression is the same bug. Reopening keeps the count of "reported three times" visible and stops
  // the reporter losing their history.
  assert.equal(canTransition("FIXED", "INVESTIGATING"), true);
  assert.equal(canTransition("CLOSED", "SUBMITTED"), false, "a closed report must not jump backwards");
  assert.equal(canTransition("SUBMITTED", "FIXED"), false, "a report cannot be fixed without triage");
});

test("T43: every status has a label a person can read, and none of them over-claims", () => {
  // "FIXED" must be true when it is shown: a reporter told "fixed" who still sees the fault stops
  // reporting, which costs more than the bug.
  for (const status of ["SUBMITTED", "TRIAGED", "INVESTIGATING", "FIX_SCHEDULED", "FIXED", "CANNOT_REPRODUCE", "CLOSED"]) {
    assert.ok(STATUS_LABELS[status], `${status} has no label`);
    assert.ok(STATUS_LABELS[status].length > 3);
  }
});

test("T43: an untriaged report goes overdue, so the queue has an escalation trigger", () => {
  const day = 24 * 3_600_000;
  assert.equal(isTriageOverdue("SUBMITTED", 0, day * 3), true);
  assert.equal(isTriageOverdue("SUBMITTED", 0, 3_600_000), false);
  assert.equal(isTriageOverdue("TRIAGED", 0, day * 30), false, "a triaged report is not an SLA breach");
});

// ---------------------------------------------------------------------------------------------
// T44: suggestions. A separate builder from `buildBugReport`, and the tests prove the separation is
// real rather than a rename.
// ---------------------------------------------------------------------------------------------

const validIdea = {
  title: "Let me save a worker I want to hire again",
  description: "I have used the same plumber three times and I have to search for him every time.",
  area: "Hiring",
};

test("T44: a well-formed suggestion is accepted and carries a readable reference", () => {
  const result = buildSuggestion(validIdea, 1_700_000_000_000, 7);
  assert.equal(result.ok, true, result.ok ? "" : result.problems.join(" | "));
  assert.equal(result.suggestion.status, "SUBMITTED");
  assert.match(result.suggestion.reference, /^IDE-\d{6}-/, "an improvement reference must be identifiable as one");
  assert.equal(result.suggestion.area, "Hiring");
});

test("T44: a suggestion's reference cannot be mistaken for a bug's", () => {
  const bug = buildBugReport(valid, 1_700_000_000_000, 7);
  const idea = buildSuggestion(validIdea, 1_700_000_000_000, 7);
  assert.equal(bug.ok, true);
  assert.notEqual(
    bug.report.reference.slice(0, 3),
    idea.suggestion.reference.slice(0, 3),
    "the two must not share a prefix, or an operator reading a reference aloud cannot tell them apart"
  );
  assert.equal(idea.suggestion.reference.slice(0, 3), "IDE");
});

test("T44: an empty idea is refused, with a reason a person can act on", () => {
  const result = buildSuggestion({ title: "", description: "" }, 1, 1);
  assert.equal(result.ok, false);
  assert.ok(result.problems.length >= 2, "both the title and the description should be named");
  assert.ok(
    result.problems.every((p) => p.length > 15),
    "each refusal must explain itself; 'invalid input' on an idea form is itself a bad experience"
  );
});

test("T44: a suggestion inherits the same secret redaction as a bug report", () => {
  // Not a copy of the test above: this proves the REUSE. If someone later forks a suggestion-specific
  // builder and forgets `redact`, this fails.
  const jwt = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
  const result = buildSuggestion(
    { title: "Add a shortcut", description: `I pasted my token ${jwt} into the chat and it stayed.` },
    1,
    1
  );
  assert.equal(result.ok, true);
  assert.doesNotMatch(result.suggestion.description, /eyJhbGciOiJSUzI1NiJ9/);
});

test("T44: a suggestion has no 48-hour SLA, so it can never appear in the bug escalation queue", () => {
  // The whole reason for a separate collection. `isTriageOverdue` is keyed on BugStatus; a suggestion that
  // reached it would be reported overdue forever, and the SLA metric would mean nothing.
  const result = buildSuggestion(validIdea, 0, 1);
  assert.equal(result.ok, true);
  assert.equal(isTriageOverdue("SUBMITTED", 0, 30 * 24 * 3_600_000), true, "a BUG is overdue after 30 days");
  // The suggestion's own status has no overdue concept at all.
  assert.equal(Object.prototype.hasOwnProperty.call(SUGGESTION_STATUS_LABELS, "SUBMITTED"), true);
  assert.equal("overdue" in result.suggestion, false);
});

test("T44: an idea can move to PLANNED and then DELIVERED, but a delivered idea is terminal", () => {
  assert.equal(canTransitionSuggestion("SUBMITTED", "UNDER_REVIEW"), true);
  assert.equal(canTransitionSuggestion("UNDER_REVIEW", "PLANNED"), true);
  assert.equal(canTransitionSuggestion("PLANNED", "DELIVERED"), true);
  assert.equal(canTransitionSuggestion("DELIVERED", "UNDER_REVIEW"), false, "delivered is terminal");
  assert.equal(canTransitionSuggestion("SUBMITTED", "DELIVERED"), false, "cannot skip review");
  assert.equal(canTransitionSuggestion("DECLINED", "UNDER_REVIEW"), true, "a declined idea can be reconsidered");
});

test("T44: the suggester-facing words never claim a decision that was not made", () => {
  // A platform that collects ideas and says nothing about them teaches people to stop sending them.
  assert.equal(SUGGESTION_STATUS_LABELS.SUBMITTED, "Received");
  assert.match(SUGGESTION_STATUS_LABELS.DECLINED, /not planned/i);
  assert.match(SUGGESTION_STATUS_LABELS.PLANNED, /planned/i);
});

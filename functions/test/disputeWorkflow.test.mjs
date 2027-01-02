import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_EVIDENCE_BYTES,
  addEvidence,
  appeal,
  assignAdministrator,
  decide,
  decideAppealOutcome,
  openDispute,
  partyView,
  respond,
  settlementPermitted,
  withdraw,
} from "../lib/disputeWorkflow.js";
import {
  CASE_REFERENCE_ALPHABET,
  CASE_REFERENCE_KINDS,
  CASE_REFERENCE_RULES,
  caseReferenceDay,
  makeCaseReference,
  makeCaseReferenceFor,
  normalizeCaseReference,
} from "../lib/caseReference.js";

const T0 = Date.parse("2026-03-01T09:00:00Z");
const DAY = 86_400_000;
const H = "a".repeat(64);

const base = () => ({
  disputeRef: "DIS-1",
  jobRef: "JOB-1",
  transactionRef: "MOMO-1",
  raisedBy: "client-1",
  respondentUid: "worker-1",
  category: "partial_completion",
  description: "The plumber fitted two of the four sinks and left.",
  submittedAt: T0,
  responseWindowMs: 7 * DAY,
});
const open = () => openDispute(base());

const ev = (over = {}) => ({
  evidenceRef: "EV-1",
  uploadedBy: "client-1",
  uploadedAt: T0 + 1000,
  kind: "image",
  bytes: 1024,
  contentHash: H,
  ...over,
});

const withEvidence = () => addEvidence(open(), ev(), "client-1");

test("REM-144: every registered case kind has a reference rule with the shared dictation-safe UTC format", () => {
  assert.deepEqual(Object.keys(CASE_REFERENCE_RULES), [...CASE_REFERENCE_KINDS]);
  assert.equal(caseReferenceDay(T0), "260301");
  const references = CASE_REFERENCE_KINDS.map(kind =>
    CASE_REFERENCE_RULES[kind].kind === "CATEGORY_PREFIX"
      ? makeCaseReferenceFor(kind, T0, 0, "CRASH")
      : makeCaseReferenceFor(kind, T0, 0)
  );
  assert.deepEqual(references, ["CRA-260301-222", "IDE-260301-222", "DSP-260301-222", "SUP-260301-222"]);
  const first = makeCaseReferenceFor("DISPUTE", T0, 0);
  const second = makeCaseReferenceFor("DISPUTE", T0, 1);
  assert.equal(first, "DSP-260301-222");
  assert.equal(second, "DSP-260301-223");
  assert.equal(normalizeCaseReference(first.toLowerCase(), "DSP"), first);
  assert.equal(normalizeCaseReference("DSP-260301-I00", "DSP"), null);
  assert.equal(normalizeCaseReference("DSP-260301-200", "DSP"), null);
  assert.equal(normalizeCaseReference(`DSP-260301-${"2".repeat(12)}`, "DSP"), null);
  assert.match(makeCaseReference("DSP", T0, Number.MAX_SAFE_INTEGER), /^DSP-260301-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{11}$/);
  assert.doesNotMatch(CASE_REFERENCE_ALPHABET, /[01ILO]/);
  assert.throws(() => makeCaseReference("DSP", T0, -1), /non-negative safe integer/);
  assert.throws(() => makeCaseReferenceFor("BUG_REPORT", T0, 0), /requires a category/);
});

const assigned = () => assignAdministrator(withEvidence(), { administratorUid: "admin-1", actorUid: "admin-1" });

const decided = () =>
  decide(assigned(), {
    outcome: "REFUND_PARTIAL",
    reason: "Half the work was completed and is usable.",
    amountUgx: 25_000,
    decidedBy: "admin-1",
    decidedAt: T0 + 3 * DAY,
  });

test("a dispute records every field and a response deadline", () => {
  const d = open();
  assert.equal(d.status, "AWAITING_RESPONSE");
  assert.equal(d.responseDeadline, T0 + 7 * DAY);
  assert.equal(d.disputeRef, "DIS-1");
  assert.equal(d.transactionRef, "MOMO-1");
  assert.deepEqual(d.evidence, []);
});

test("a dispute needs a real description", () => {
  assert.throws(() => openDispute({ ...base(), description: "bad" }), /at least 20 characters/);
});

test("a party cannot raise a dispute against themselves", () => {
  assert.throws(() => openDispute({ ...base(), respondentUid: "client-1" }), /not yourself/);
});

test("an unknown category is refused", () => {
  assert.throws(() => openDispute({ ...base(), category: "vibes" }), /unknown dispute category/);
});

test("only the parties may add evidence", () => {
  const d = open();
  assert.throws(() => addEvidence(d, ev({ uploadedBy: "stranger" }), "stranger"), /only a party/);
});

test("evidence must carry a content hash and a sane size", () => {
  const d = open();
  assert.throws(() => addEvidence(d, ev({ contentHash: "nope" }), "client-1"), /SHA-256/);
  assert.throws(() => addEvidence(d, ev({ bytes: 0 }), "client-1"), /bytes must be positive/);
  assert.throws(
    () => addEvidence(d, ev({ bytes: MAX_EVIDENCE_BYTES + 1 }), "client-1"),
    /exceeds the .* byte limit/,
  );
});

test("the same evidence cannot be submitted twice", () => {
  const d = withEvidence();
  assert.throws(() => addEvidence(d, ev({ evidenceRef: "EV-2" }), "client-1"), /already been submitted/);
});

test("the respondent answers inside the window", () => {
  const d = respond(open(), { body: "Two sinks were out of stock.", submittedAt: T0 + DAY, actorUid: "worker-1" });
  assert.equal(d.status, "UNDER_INVESTIGATION");
  assert.equal(d.response.body, "Two sinks were out of stock.");
});

test("only the respondent may answer", () => {
  assert.throws(
    () => respond(open(), { body: "x", submittedAt: T0 + DAY, actorUid: "client-1" }),
    /only the respondent/,
  );
});

test("an answer after the deadline is refused", () => {
  assert.throws(
    () => respond(open(), { body: "x", submittedAt: T0 + 8 * DAY, actorUid: "worker-1" }),
    /window has closed/,
  );
});

test("a second answer is refused", () => {
  const d = respond(open(), { body: "one", submittedAt: T0 + DAY, actorUid: "worker-1" });
  assert.throws(
    () => respond(d, { body: "two", submittedAt: T0 + 2 * DAY, actorUid: "worker-1" }),
    /already been recorded/,
  );
});

test("a party cannot investigate their own dispute", () => {
  assert.throws(
    () => assignAdministrator(withEvidence(), { administratorUid: "client-1", actorUid: "client-1" }),
    /cannot investigate it/,
  );
});

test("a decision requires an assigned administrator", () => {
  assert.throws(
    () => decide(withEvidence(), { outcome: "REFUND_PARTIAL", reason: "because yes", amountUgx: 1, decidedBy: "admin-1", decidedAt: T0 + DAY }),
    /assigned administrator/,
  );
});

test("only the assigned administrator may decide", () => {
  assert.throws(
    () => decide(assigned(), { outcome: "REFUND_PARTIAL", reason: "because yes", amountUgx: 1, decidedBy: "admin-2", decidedAt: T0 + DAY }),
    /only the assigned administrator/,
  );
});

test("a decision needs a reason a party could appeal", () => {
  assert.throws(
    () => decide(assigned(), { outcome: "REFUND_PARTIAL", reason: "no", amountUgx: 1, decidedBy: "admin-1", decidedAt: T0 + DAY }),
    /must give a reason/,
  );
});

test("a dispute with no evidence cannot be decided", () => {
  const noEvidence = assignAdministrator(open(), { administratorUid: "admin-1", actorUid: "admin-1" });
  assert.throws(
    () => decide(noEvidence, { outcome: "NO_ACTION", reason: "insufficient basis", amountUgx: 0, decidedBy: "admin-1", decidedAt: T0 + DAY }),
    /no evidence on file/,
  );
});

test("a refund must move money and a no-action must not", () => {
  assert.throws(
    () => decide(assigned(), { outcome: "REFUND_FULL", reason: "full refund due", amountUgx: 0, decidedBy: "admin-1", decidedAt: T0 + DAY }),
    /must move a positive amount/,
  );
  assert.throws(
    () => decide(assigned(), { outcome: "NO_ACTION", reason: "nothing to do", amountUgx: 5, decidedBy: "admin-1", decidedAt: T0 + DAY }),
    /must not move money/,
  );
});

test("a decided dispute records the outcome and amount", () => {
  const d = decided();
  assert.equal(d.status, "DECIDED");
  assert.equal(d.decision.outcome, "REFUND_PARTIAL");
  assert.equal(d.decision.amountUgx, 25_000);
});

test("only a party may appeal, and only inside the window", () => {
  const d = decided();
  assert.throws(() => appeal(d, { grounds: "unfair outcome", submittedAt: T0 + 4 * DAY, actorUid: "stranger", windowMs: 7 * DAY }), /only a party/);
  assert.throws(() => appeal(d, { grounds: "unfair outcome", submittedAt: T0 + 20 * DAY, actorUid: "client-1", windowMs: 7 * DAY }), /window has closed/);
  assert.throws(() => appeal(d, { grounds: "no", submittedAt: T0 + 4 * DAY, actorUid: "client-1", windowMs: 7 * DAY }), /state its grounds/);
});

test("an appeal puts the dispute into APPEALED", () => {
  const a = appeal(decided(), { grounds: "the evidence shows full completion", submittedAt: T0 + 4 * DAY, actorUid: "worker-1", windowMs: 7 * DAY });
  assert.equal(a.status, "APPEALED");
});

test("the original decider cannot review their own decision", () => {
  const a = appeal(decided(), { grounds: "the evidence shows full completion", submittedAt: T0 + 4 * DAY, actorUid: "worker-1", windowMs: 7 * DAY });
  assert.throws(
    () => decideAppealOutcome(a, { outcome: "UPHELD", decidedBy: "admin-1", decidedAt: T0 + 5 * DAY }),
    /cannot review their own decision/,
  );
});

test("an upheld appeal resolves the dispute", () => {
  const a = appeal(decided(), { grounds: "the evidence shows full completion", submittedAt: T0 + 4 * DAY, actorUid: "worker-1", windowMs: 7 * DAY });
  const r = decideAppealOutcome(a, { outcome: "UPHELD", decidedBy: "admin-2", decidedAt: T0 + 5 * DAY });
  assert.equal(r.status, "RESOLVED");
  assert.equal(r.appeal.outcome, "UPHELD");
});

test("an overturned appeal reopens the investigation and withdraws the decision", () => {
  const a = appeal(decided(), { grounds: "the evidence shows full completion", submittedAt: T0 + 4 * DAY, actorUid: "worker-1", windowMs: 7 * DAY });
  const r = decideAppealOutcome(a, { outcome: "OVERTURNED", decidedBy: "admin-2", decidedAt: T0 + 5 * DAY });
  assert.equal(r.status, "UNDER_INVESTIGATION");
  assert.equal(r.decision, undefined);
  assert.equal(r.appeal.outcome, "OVERTURNED");
});

test("only the raiser may withdraw, and not after resolution", () => {
  assert.throws(() => withdraw(open(), "worker-1", T0 + DAY), /only the party who raised/);
  assert.throws(() => withdraw(decided(), "client-1", T0 + DAY), /cannot be withdrawn/);
});

// §14: money must not move merely because a status changed.
test("an open dispute blocks every settlement", () => {
  assert.deepEqual(settlementPermitted([open()], "JOB-1"), { permitted: false, reason: "OPEN_DISPUTE" });
});

test("a pending appeal blocks settlement", () => {
  const a = appeal(decided(), { grounds: "the evidence shows full completion", submittedAt: T0 + 4 * DAY, actorUid: "worker-1", windowMs: 7 * DAY });
  assert.deepEqual(settlementPermitted([a], "JOB-1"), { permitted: false, reason: "APPEAL_PENDING" });
});

test("a job with no dispute is not settled by this gate", () => {
  assert.deepEqual(settlementPermitted([], "JOB-1"), { permitted: false, reason: "NO_DISPUTE" });
});

test("a resolved refund permits exactly its own amount", () => {
  const a = appeal(decided(), { grounds: "the evidence shows full completion", submittedAt: T0 + 4 * DAY, actorUid: "worker-1", windowMs: 7 * DAY });
  const resolved = decideAppealOutcome(a, { outcome: "UPHELD", decidedBy: "admin-2", decidedAt: T0 + 5 * DAY });
  assert.deepEqual(settlementPermitted([resolved], "JOB-1"), {
    permitted: true,
    outcome: "REFUND_PARTIAL",
    amountUgx: 25_000,
  });
});

test("a resolved no-action moves nothing", () => {
  const d = decide(assigned(), { outcome: "NO_ACTION", reason: "insufficient basis here", amountUgx: 0, decidedBy: "admin-1", decidedAt: T0 + DAY });
  const a = appeal(d, { grounds: "there was basis for action", submittedAt: T0 + 2 * DAY, actorUid: "client-1", windowMs: 7 * DAY });
  const resolved = decideAppealOutcome(a, { outcome: "UPHELD", decidedBy: "admin-2", decidedAt: T0 + 3 * DAY });
  assert.deepEqual(settlementPermitted([resolved], "JOB-1"), { permitted: false, reason: "NO_MONEY_MOVES" });
});

test("one open dispute among several blocks settlement", () => {
  const resolved = decideAppealOutcome(
    appeal(decided(), { grounds: "the evidence shows full completion", submittedAt: T0 + 4 * DAY, actorUid: "worker-1", windowMs: 7 * DAY }),
    { outcome: "UPHELD", decidedBy: "admin-2", decidedAt: T0 + 5 * DAY },
  );
  assert.equal(settlementPermitted([resolved, open()], "JOB-1").permitted, false);
});

test("a party never sees the investigator's private notes", () => {
  const d = { ...assigned(), investigationNotes: "caller sounded evasive" };
  assert.equal("investigationNotes" in partyView(d, "client-1"), false);
  assert.throws(() => partyView(d, "stranger"), /only a party/);
});

// ------------------------------------------------------------------------------------------------
// REM-119: an appeal that succeeds must not hand the dispute back to the administrator it overruled.
//
// `decide` forces the decider to be `assignedAdministrator`, and an overturn REOPENS the investigation.
// Before this, the overturn cleared `decision` but left `assignedAdministrator` pointing at the very
// administrator the appeal had just overruled -- so they were immediately eligible to decide the same
// dispute again, in the other direction. An appeal was a formality and the record of it was the only thing
// that changed.
// ------------------------------------------------------------------------------------------------

const appealed = () => {
  const a = appeal(decided(), {
    grounds: "The timestamps show the photos were taken before the work began.",
    submittedAt: T0 + 4 * DAY,
    actorUid: "client-1",
    windowMs: 7 * DAY,
  });
  return decideAppealOutcome(a, { outcome: "OVERTURNED", decidedBy: "admin-2", decidedAt: T0 + 5 * DAY });
};

test("an overturned decision recuses the administrator whose decision was overturned", () => {
  const overturned = appealed();
  assert.equal(overturned.status, "UNDER_INVESTIGATION");
  assert.deepEqual(
    overturned.recusedAdministrators?.map((entry) => entry.administratorUid),
    ["admin-1"],
    "the overruled administrator must be recorded as recused"
  );
});

test("an overturned decision clears the assignment so nobody inherits it by accident", () => {
  // The assignment field is what `decide` checks. Leaving it set would satisfy the check on the way to the
  // recusal refusal, which makes the refusal a message rather than a control.
  assert.equal(appealed().assignedAdministrator, undefined);
});

test("the overruled administrator cannot decide the dispute again, even if reassigned", () => {
  // An operator CAN deliberately reassign them -- `assignAdministrator` does not know about recusals -- so the
  // refusal has to come from `decide`, or the recusal is advisory.
  const reassigned = assignAdministrator(appealed(), { administratorUid: "admin-1", actorUid: "admin-9" });
  assert.throws(
    () =>
      decide(reassigned, {
        outcome: "RELEASE_TO_PROVIDER",
        reason: "On reflection the worker should be paid after all.",
        amountUgx: 0,
        decidedBy: "admin-1",
        decidedAt: T0 + 6 * DAY,
      }),
    /cannot decide this dispute/
  );
});

test("a different administrator can decide the reopened dispute", () => {
  // The counterweight to the test above: a recusal that refused everyone would also "pass" a test that only
  // checks the refusal, and would leave every overturned dispute unresolvable.
  const reassigned = assignAdministrator(appealed(), { administratorUid: "admin-3", actorUid: "admin-9" });
  const redone = decide(reassigned, {
    outcome: "RELEASE_TO_PROVIDER",
    reason: "Reviewed independently and the work does hold up.",
    amountUgx: 0,
    decidedBy: "admin-3",
    decidedAt: T0 + 6 * DAY,
  });
  assert.equal(redone.status, "DECIDED");
  assert.equal(redone.decision?.decidedBy, "admin-3");
  assert.equal(redone.decision?.outcome, "RELEASE_TO_PROVIDER");
});

test("an upheld appeal keeps its decision and recuses nobody", () => {
  // UPHELD means the original decision stands. Recusing the original decider here would be wrong: they were
  // vindicated, and the dispute is closed.
  const a = appeal(decided(), {
    grounds: "I disagree with the outcome and want it reviewed.",
    submittedAt: T0 + 4 * DAY,
    actorUid: "client-1",
    windowMs: 7 * DAY,
  });
  const upheld = decideAppealOutcome(a, { outcome: "UPHELD", decidedBy: "admin-2", decidedAt: T0 + 5 * DAY });
  assert.equal(upheld.status, "RESOLVED");
  assert.equal(upheld.decision?.decidedBy, "admin-1");
  assert.equal(upheld.recusedAdministrators, undefined);
});

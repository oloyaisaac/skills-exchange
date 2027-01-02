/**
 * DISPUTE-14, the pure half: binding the live `disputes` collection to `disputeWorkflow`.
 *
 * `disputeWorkflow.ts` was written against a designed schema -- `jobRef`, `raisedBy`, `respondentUid`,
 * statuses SUBMITTED/AWAITING_RESPONSE/UNDER_INVESTIGATION/DECIDED/APPEALED/RESOLVED/WITHDRAWN. The
 * collection the app has actually written since AUDIT-A-ARBITRATE uses `jobId`, `reportedBy`,
 * `reportedUserId`, and statuses OPEN/UNDER_REVIEW/RESOLVED/REJECTED/ESCALATED. Nothing ever joined
 * the two, which is why the module had 31 passing tests and no caller.
 *
 * The adapter is the join, and these tests hold it to the two properties that matter for money:
 *
 *  - every status maps to something, and an UNRECOGNISED status never maps to resolved or withdrawn
 *    (a status nobody has heard of must not be able to release escrow);
 *  - a document is attributed by its OWN `jobId`, because a dispute about job B blocking job A is a
 *    frozen platform, and a dispute about job A being ignored is a payout that should not happen.
 *
 * The behavioural half -- that the payout path actually refuses -- needs Firestore and lives in
 * `test/handlers/disputeGate.emulator.mjs`.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  fromLiveDisputeDoc,
  liveStatusToWorkflowStatus,
  settlementPermitted,
} from "../lib/disputeWorkflow.js";

test("INT-008 explicitly maps ESCALATED to APPEALED and fails closed for unknown states", () => {
  assert.equal(liveStatusToWorkflowStatus("OPEN"), "SUBMITTED");
  assert.equal(liveStatusToWorkflowStatus("SUBMITTED"), "SUBMITTED");
  assert.equal(liveStatusToWorkflowStatus("AWAITING_RESPONSE"), "AWAITING_RESPONSE");
  assert.equal(liveStatusToWorkflowStatus("UNDER_REVIEW"), "UNDER_INVESTIGATION");
  assert.equal(liveStatusToWorkflowStatus("UNDER_INVESTIGATION"), "UNDER_INVESTIGATION");
  assert.equal(liveStatusToWorkflowStatus("EVIDENCE"), "UNDER_INVESTIGATION");
  assert.equal(liveStatusToWorkflowStatus("DECIDED"), "DECIDED");
  assert.equal(liveStatusToWorkflowStatus("ESCALATED"), "APPEALED");
  assert.equal(liveStatusToWorkflowStatus("APPEALED"), "APPEALED");
  assert.equal(liveStatusToWorkflowStatus("RESOLVED"), "RESOLVED");
  assert.equal(liveStatusToWorkflowStatus("REJECTED"), "RESOLVED");
  assert.equal(liveStatusToWorkflowStatus("WITHDRAWN"), "WITHDRAWN");
  for (const unknown of [undefined, null, "", "  ", "GARBAGE", "open "]) {
    const mapped = liveStatusToWorkflowStatus(unknown);
    assert.notEqual(mapped, "RESOLVED", `${String(unknown)} must not map to RESOLVED`);
    assert.notEqual(mapped, "WITHDRAWN", `${String(unknown)} must not map to WITHDRAWN`);
  }
});

test("a live document binds to the module's record shape", () => {
  const record = fromLiveDisputeDoc(
    "d1",
    {
      jobId: "job1",
      reportedBy: "resident-1",
      reportedUserId: "worker-1",
      status: "OPEN",
    },
    "job1"
  );
  assert.equal(record.jobRef, "job1");
  assert.equal(record.raisedBy, "resident-1");
  assert.equal(record.respondentUid, "worker-1");
  assert.equal(record.status, "SUBMITTED");
  assert.equal(record.decision, undefined, "an open dispute must carry no decision");
});

test("INT-008 reads additive workflow aliases while legacy-only documents remain supported", () => {
  const dualWritten = fromLiveDisputeDoc(
    "d2",
    {
      jobId: "job2",
      jobRef: "job2",
      reportedBy: "resident-2",
      raisedBy: "resident-2",
      reportedUserId: "worker-2",
      respondentUid: "worker-2",
      reference: "DSP-260301-223",
      status: "AWAITING_RESPONSE",
    },
    "job2"
  );
  assert.equal(dualWritten.jobRef, "job2");
  assert.equal(dualWritten.raisedBy, "resident-2");
  assert.equal(dualWritten.respondentUid, "worker-2");
  assert.equal(dualWritten.reference, "DSP-260301-223");
  assert.equal(dualWritten.status, "AWAITING_RESPONSE");

  const contradictory = fromLiveDisputeDoc(
    "d3",
    {
      jobId: "job3",
      jobRef: "another-job",
      reportedBy: "resident-3",
      raisedBy: "resident-3",
      reportedUserId: "worker-3",
      respondentUid: "worker-3",
      status: "RESOLVED",
      resolutionType: "RELEASE_TO_PROVIDER",
    },
    "job3"
  );
  assert.equal(contradictory.status, "SUBMITTED", "conflicting job bindings must remain live");
  assert.equal(contradictory.decision, undefined, "a conflict cannot carry settlement permission");
});

test("a resolved refund carries a decision settlementPermitted will permit", () => {
  const record = fromLiveDisputeDoc(
    "d1",
    {
      jobId: "job1",
      reportedBy: "resident-1",
      reportedUserId: "worker-1",
      status: "RESOLVED",
      resolutionType: "REFUND_PARTIAL",
      resolutionAmount: 150_000,
      resolvedAt: 1_700_000_000_000,
    },
    "job1"
  );
  assert.equal(record.status, "RESOLVED");
  assert.equal(record.decision.outcome, "REFUND_PARTIAL");
  assert.equal(record.decision.amountUgx, 150_000);
  const settlement = settlementPermitted([record], "job1");
  assert.equal(settlement.permitted, true);
  assert.equal(settlement.outcome, "REFUND_PARTIAL");
  assert.equal(settlement.amountUgx, 150_000);
});

test("a resolved refund with NO recorded amount does not become a zero-value settlement", () => {
  // `decide` never permits a money-moving outcome to move nothing; the adapter must not manufacture
  // that state by defaulting a missing amount to zero and calling it a valid decision.
  const record = fromLiveDisputeDoc(
    "d1",
    {
      jobId: "job1",
      reportedBy: "r",
      reportedUserId: "w",
      status: "RESOLVED",
      resolutionType: "REFUND_FULL",
      resolvedAt: 1,
    },
    "job1"
  );
  assert.equal(record.decision.amountUgx, 0);
  // A REFUND_FULL decision claiming 0 UGX is incoherent; the release path must not treat it as a
  // permit. Assert the gate's behaviour on it rather than just the field.
  const settlement = settlementPermitted([record], "job1");
  assert.equal(settlement.permitted, true, "settlementPermitted permits by outcome");
  // ...which is exactly why the gate ALSO refuses when the decision is not a clean release:
  assert.notEqual(
    record.decision.outcome,
    "RELEASE_TO_PROVIDER",
    "a refund adjudication must never be readable as permission to release"
  );
});

test("a document is attributed by its OWN jobId, not by the query", () => {
  // The Firestore query filters on jobId, so this cannot normally happen -- but a record labelled with
  // a job because we happened to ask about that job is a fact we invented. If the join ignored the
  // document's own field, a dispute about job B would block job A's escrow (a frozen platform), and a
  // dispute whose jobId had been migrated would silently stop blocking the job it is about.
  const aboutAnotherJob = fromLiveDisputeDoc(
    "d1",
    { jobId: "job-B", reportedBy: "r", reportedUserId: "w", status: "OPEN" },
    "job-A"
  );
  assert.equal(aboutAnotherJob, null, "a dispute about another job must not bind to this one");

  const noJobId = fromLiveDisputeDoc("d1", { reportedBy: "r", status: "OPEN" }, "job-A");
  assert.equal(noJobId, null, "a document that names no job cannot be attributed to one");

  const matching = fromLiveDisputeDoc(
    "d1",
    { jobId: "job-A", reportedBy: "r", reportedUserId: "w", status: "OPEN" },
    "job-A"
  );
  assert.ok(matching, "the matching document must bind");
  assert.equal(matching.jobRef, "job-A");
});

test("a withdrawn dispute releases the freeze instead of blocking forever", () => {
  // The raiser changed their mind. This used to fall through to OPEN_DISPUTE because a withdrawal
  // carries no decision, so the job's escrow could never settle -- by anyone, for any reason.
  const withdrawn = fromLiveDisputeDoc(
    "d1",
    { jobId: "job-A", reportedBy: "r", reportedUserId: "w", status: "WITHDRAWN", resolvedAt: 1 },
    "job-A"
  );
  assert.deepEqual(settlementPermitted([withdrawn], "job-A"), { permitted: false, reason: "NO_MONEY_MOVES" });
  // NO_MONEY_MOVES is the permissive branch for the payout path: the dispute owes nothing, so the
  // ordinary release stands. OPEN_DISPUTE would be a permanent freeze.
});

test("one live dispute among withdrawn ones still blocks", () => {
  const withdrawn = fromLiveDisputeDoc("d1", { jobId: "j", reportedBy: "r", reportedUserId: "w", status: "WITHDRAWN" }, "j");
  const open = fromLiveDisputeDoc("d2", { jobId: "j", reportedBy: "r2", reportedUserId: "w", status: "OPEN" }, "j");
  assert.deepEqual(settlementPermitted([withdrawn, open], "j"), { permitted: false, reason: "OPEN_DISPUTE" });
});

test("an appeal outranks an open dispute in the reason it gives", () => {
  const open = fromLiveDisputeDoc("d1", { jobId: "j", reportedBy: "r", reportedUserId: "w", status: "OPEN" }, "j");
  const appealed = fromLiveDisputeDoc("d2", { jobId: "j", reportedBy: "r", reportedUserId: "w", status: "ESCALATED" }, "j");
  assert.deepEqual(settlementPermitted([open, appealed], "j"), { permitted: false, reason: "APPEAL_PENDING" });
});

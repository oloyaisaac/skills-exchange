/** GAP-015: party-only eligibility and appeal state returned to the customer-facing view. */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, errorCodeAndDetails, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const DAY = 86_400_000;
const NOW = Date.now();
const PARTY = { auth: { uid: "party_01", token: {} } };
const WORKER = { auth: { uid: "worker_01", token: {} } };
const STRANGER = { auth: { uid: "stranger_01", token: {} } };

function dispute(overrides = {}) {
  return {
    jobId: "job_01",
    disputeReason: "WORK_NOT_COMPLETED",
    description: "The work did not match the agreed completion record.",
    reportedBy: "party_01",
    reportedUserId: "worker_01",
    status: "RESOLVED",
    resolvedAt: NOW - DAY,
    resolvedBy: "resolver_01",
    resolutionType: "NO_ACTION",
    resolutionAmount: 0,
    ...overrides,
  };
}

async function load(rows) {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({ disputes: rows }));
  return lib;
}

const isCode = expected => error => {
  assert.equal(errorCodeAndDetails(error).code, expected);
  return true;
};

test("GAP-015 party receives server eligibility and appeal deadline", async () => {
  const lib = await load({ dispute_01: dispute() });
  const result = await lib.getMyDisputeAppealStatus.run({ disputeId: "dispute_01" }, PARTY);
  assert.equal(result.success, true);
  assert.equal(result.status, "RESOLVED");
  assert.equal(result.eligible, true);
  assert.equal(result.eligibilityReason, null);
  assert.equal(result.appealStatus, "NOT_SUBMITTED");
  assert.equal(result.requestId, null);
  assert.equal(result.submittedByMe, false);
  assert.ok(result.deadlineAtMillis > NOW);
});

test("GAP-015 read endpoint refuses anonymous users and non-parties without exposing the case", async () => {
  const lib = await load({ dispute_01: dispute() });
  await assert.rejects(() => lib.getMyDisputeAppealStatus.run({ disputeId: "dispute_01" }, {}), isCode("unauthenticated"));
  await assert.rejects(() => lib.getMyDisputeAppealStatus.run({ disputeId: "dispute_01" }, STRANGER), isCode("permission-denied"));
  await assert.rejects(() => lib.getMyDisputeAppealStatus.run({ disputeId: "missing_01" }, PARTY), isCode("not-found"));
});

test("GAP-015 already submitted and completed appeals are not eligible again", async () => {
  const cases = [
    [
      { submittedAt: NOW - 100, submittedBy: "party_01", grounds: "A meaningful appeal reason.", requestId: "appeal_request_01" },
      "PENDING",
      "ESCALATED",
      "appeal_request_01",
    ],
    [
      { submittedAt: NOW - 100, submittedBy: "party_01", grounds: "A meaningful appeal reason.", requestId: "bad/id" },
      "PENDING",
      "ESCALATED",
      null,
    ],
    [
      { submittedAt: NOW - 100, decidedAt: NOW - 50, decidedBy: "reviewer_01", outcome: "UPHELD" },
      "UPHELD",
      "RESOLVED",
      null,
    ],
  ];
  for (const [appeal, expectedStatus, status, expectedRequestId] of cases) {
    const lib = await load({ dispute_01: dispute({ status, appeal }) });
    const result = await lib.getMyDisputeAppealStatus.run({ disputeId: "dispute_01" }, PARTY);
    assert.equal(result.eligible, false);
    assert.equal(result.eligibilityReason, "ALREADY_APPEALED");
    assert.equal(result.appealStatus, expectedStatus);
    assert.equal(result.requestId, expectedRequestId);
    assert.equal(result.submittedByMe, appeal.submittedBy === "party_01");
  }
});

test("GAP-015 server reports non-closed and closed-window reasons for parties", async () => {
  const open = await load({ dispute_01: dispute({ status: "AWAITING_RESPONSE" }) });
  assert.equal((await open.getMyDisputeAppealStatus.run({ disputeId: "dispute_01" }, WORKER)).eligibilityReason, "NOT_CLOSED");
  const closed = await load({ dispute_01: dispute({ resolvedAt: NOW - 8 * DAY }) });
  const late = await closed.getMyDisputeAppealStatus.run({ disputeId: "dispute_01" }, PARTY);
  assert.equal(late.eligible, false);
  assert.equal(late.eligibilityReason, "WINDOW_CLOSED");
});

test("GAP-015 batched customer status returns only records bound to the authenticated party", async () => {
  const lib = await load({
    reporter_case: dispute({ reportedBy: "party_01", reportedUserId: "worker_02" }),
    respondent_case: dispute({ reportedBy: "client_02", reportedUserId: "party_01", status: "ESCALATED",
      appeal: { submittedAt: NOW - 100, submittedBy: "client_02", grounds: "A meaningful appeal reason.", raiseRequestId: "appeal_request_02" } }),
    alias_case: dispute({ reportedBy: undefined, raisedBy: "party_01", reportedUserId: undefined, respondentUid: "worker_03" }),
    private_case: dispute({ reportedBy: "stranger_01", reportedUserId: "worker_04" }),
  });
  const result = await lib.getMyDisputeAppealStatuses.run({}, PARTY);
  assert.deepEqual(new Set(result.states.map(state => state.disputeId)), new Set(["reporter_case", "respondent_case", "alias_case"]));
  assert.equal(result.states.find(state => state.disputeId === "respondent_case").appealStatus, "PENDING");
  assert.equal(result.states.find(state => state.disputeId === "respondent_case").requestId, "appeal_request_02");
  assert.equal(result.states.find(state => state.disputeId === "alias_case").eligible, true);
  await assert.rejects(() => lib.getMyDisputeAppealStatuses.run({}, {}), isCode("unauthenticated"));
});

test("GAP-015 customer case pages include both parties, de-duplicate aliases, and skip malformed records", async () => {
  const lib = await load({
    reporter_case: dispute({
      jobId: "job_reporter",
      disputeReason: "WORK",
      description: "Reporter case",
      reference: "DSP-260301-234",
    }),
    respondent_case: dispute({ jobId: "job_respondent", reportedBy: "client_02", reportedUserId: "party_01", status: "ESCALATED",
      appeal: { submittedAt: NOW - 100, submittedBy: "client_02", grounds: "A meaningful appeal reason.", raiseRequestId: "appeal_request_02" } }),
    alias_case: dispute({ jobId: "job_alias", reportedBy: undefined, raisedBy: "party_01", reportedUserId: undefined, respondentUid: "worker_03" }),
    workflow_status_case: dispute({ jobId: "job_legacy_status", status: undefined, workflowStatus: "RESOLVED" }),
    malformed_reference_case: dispute({ jobId: "job_bad_reference", reference: "DSP-260301-I00" }),
    overlong_reference_case: dispute({
      jobId: "job_overlong_reference",
      reference: `DSP-260301-${"2".repeat(12)}`,
    }),
    malformed_case: dispute({ jobId: "", reportedBy: "party_01" }),
    conflicting_alias: dispute({ jobId: "job_conflict", raisedBy: "stranger_01" }),
    private_case: dispute({ jobId: "job_private", reportedBy: "stranger_01", reportedUserId: "worker_04" }),
  });

  const page = await lib.getMyDisputePage.run({ limit: 10 }, PARTY);
  assert.deepEqual(new Set(page.disputes.map(row => row.disputeId)), new Set([
    "reporter_case",
    "respondent_case",
    "alias_case",
    "workflow_status_case",
    "malformed_reference_case",
    "overlong_reference_case",
  ]));
  const reporterCase = page.disputes.find(row => row.disputeId === "reporter_case");
  const respondentCase = page.disputes.find(row => row.disputeId === "respondent_case");
  const aliasCase = page.disputes.find(row => row.disputeId === "alias_case");
  const legacyStatusCase = page.disputes.find(row => row.disputeId === "workflow_status_case");
  const malformedReferenceCase = page.disputes.find(row => row.disputeId === "malformed_reference_case");
  const overlongReferenceCase = page.disputes.find(row => row.disputeId === "overlong_reference_case");
  assert.equal(reporterCase.reportedBy, "party_01");
  assert.equal(reporterCase.reference, "DSP-260301-234");
  assert.equal(malformedReferenceCase.reference, null);
  assert.equal(overlongReferenceCase.reference, null);
  assert.equal(reporterCase.reportedUserId, "worker_01");
  assert.equal(respondentCase.reportedBy, "client_02");
  assert.equal(respondentCase.reportedUserId, "party_01");
  assert.equal(respondentCase.appealStatus, "PENDING");
  assert.equal(respondentCase.grounds, "A meaningful appeal reason.");
  assert.equal(aliasCase.reportedBy, "party_01");
  assert.equal(aliasCase.reportedUserId, "worker_03");
  assert.equal(legacyStatusCase.status, "RESOLVED");
  assert.equal(page.skippedMalformed, 2);
  assert.equal(page.hasMore, false);
  assert.equal(page.disputes.every(row => !Object.hasOwn(row, "adminNotes")), true);
  await assert.rejects(() => lib.getMyDisputePage.run({}, {}), isCode("unauthenticated"));
  await assert.rejects(
    () => lib.getMyDisputePage.run({ cursor: { disputeId: "../unsafe" } }, PARTY),
    isCode("invalid-argument"),
  );
});

test("GAP-015 customer case pagination advances by stable case id and stays bounded", async () => {
  const rows = Object.fromEntries(Array.from({ length: 5 }, (_, index) => [`case_${index + 1}`, dispute({ jobId: `job_${index + 1}` })]));
  const lib = await load(rows);
  const first = await lib.getMyDisputePage.run({ limit: 2 }, PARTY);
  assert.deepEqual(first.disputes.map(row => row.disputeId), ["case_5", "case_4"]);
  assert.equal(first.hasMore, true);
  assert.deepEqual(first.nextCursor, { disputeId: "case_4" });
  const second = await lib.getMyDisputePage.run({ limit: 2, cursor: first.nextCursor }, PARTY);
  assert.deepEqual(second.disputes.map(row => row.disputeId), ["case_3", "case_2"]);
  assert.equal(second.hasMore, true);
  const third = await lib.getMyDisputePage.run({ limit: 2, cursor: second.nextCursor }, PARTY);
  assert.deepEqual(third.disputes.map(row => row.disputeId), ["case_1"]);
  assert.equal(third.hasMore, false);
  assert.deepEqual(
    [...first.disputes, ...second.disputes, ...third.disputes].map(row => row.disputeId),
    ["case_5", "case_4", "case_3", "case_2", "case_1"],
  );
});

/** GAP-015 non-production customer-to-reviewer contract fixture; no Firebase project or money provider. */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, errorCodeAndDetails, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const DAY = 86_400_000;
const NOW = Date.now();
const FILER = { auth: { uid: "filer_fixture", token: {} } };
const RESPONDENT = { auth: { uid: "respondent_fixture", token: {} } };
const ORIGINAL_RESOLVER = {
  auth: { uid: "original_fixture", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "original_fixture", adminRoles: ["dispute_investigator"] } },
};
const INDEPENDENT_REVIEWER = {
  auth: { uid: "reviewer_fixture", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "reviewer_fixture", adminRoles: ["dispute_investigator"] } },
};
const UNRELATED = { auth: { uid: "unrelated_fixture", token: {} } };

function resolved(overrides = {}) {
  return {
    jobId: "job_fixture",
    reportedBy: "filer_fixture",
    reportedUserId: "respondent_fixture",
    status: "RESOLVED",
    workflowStatus: "RESOLVED",
    disputeReason: "WORK_NOT_COMPLETED",
    description: "The completion record does not match the agreed date.",
    evidenceUrls: ["evidence-fixture-reference"],
    resolutionType: "NO_ACTION",
    resolutionAmount: 0,
    resolvedAt: NOW - DAY,
    resolvedBy: "original_fixture",
    decisionRecord: {
      version: 1,
      actorUid: "original_fixture",
      status: "RESOLVED",
      resolutionType: "NO_ACTION",
      resolutionAmount: 0,
      resolvedAt: NOW - DAY,
      recordedAtMillis: NOW - DAY,
    },
    ...overrides,
  };
}

const isCode = expected => error => {
  assert.equal(errorCodeAndDetails(error).code, expected);
  return true;
};

test("GAP-015 non-production fixture: both parties discover, submit/read back, restart, and receive final appeal status", async () => {
  const store = new FakeFirestore({
    disputes: {
      fixture_case: resolved(),
      unrelated_case: resolved({ reportedBy: "another_filer", reportedUserId: "another_respondent" }),
    },
  });
  const { lib } = await loadBackendWithFakeFirestore(store);

  for (const party of [FILER, RESPONDENT]) {
    const page = await lib.getMyDisputePage.run({ limit: 10 }, party);
    assert.equal(page.success, true);
    assert.deepEqual(page.disputes.map(row => row.disputeId), ["fixture_case"]);
    assert.equal(page.disputes[0].appealStatus, "NOT_SUBMITTED");
    assert.equal(page.disputes[0].reportedBy, "filer_fixture");
    assert.equal(page.disputes[0].reportedUserId, "respondent_fixture");
    assert.equal(page.hasMore, false);
  }
  await assert.rejects(
    () => lib.getMyDisputeAppealStatus.run({ disputeId: "fixture_case" }, UNRELATED),
    isCode("permission-denied"),
  );
  assert.deepEqual((await lib.getMyDisputePage.run({ limit: 10 }, UNRELATED)).disputes, []);
  await assert.rejects(() => lib.getMyDisputePage.run({}, {}), isCode("unauthenticated"));

  const requestId = "appeal_restart_fixture_01";
  const grounds = "Please review the dated completion evidence and the original decision record.";
  const submitted = await lib.appealDispute.run({
    disputeId: "fixture_case", action: "raise", grounds, requestId,
  }, RESPONDENT);
  assert.equal(submitted.status, "ESCALATED");

  const exactReadback = await lib.getMyDisputeAppealStatus.run({ disputeId: "fixture_case" }, RESPONDENT);
  assert.equal(exactReadback.requestId, requestId);
  assert.equal(exactReadback.grounds, grounds);
  assert.equal(exactReadback.submittedByMe, true);
  assert.equal(exactReadback.appealStatus, "PENDING");
  const otherPartyReadback = await lib.getMyDisputeAppealStatus.run({ disputeId: "fixture_case" }, FILER);
  assert.equal(otherPartyReadback.requestId, requestId);
  assert.equal(otherPartyReadback.submittedByMe, false);
  assert.equal(otherPartyReadback.appealStatus, "PENDING");

  // A fresh callable instance models app/process recreation. The same persisted request identity is safe to retry.
  const restarted = await loadBackendWithFakeFirestore(store);
  const retry = await restarted.lib.appealDispute.run({
    disputeId: "fixture_case", action: "raise", grounds, requestId,
  }, RESPONDENT);
  assert.equal(retry.idempotent, true);
  await assert.rejects(
    () => restarted.lib.appealDispute.run({
      disputeId: "fixture_case", action: "decide", outcome: "OVERTURNED", requestId: "decision_original_fixture_01",
    }, ORIGINAL_RESOLVER),
    isCode("permission-denied"),
  );
  await assert.rejects(
    () => restarted.lib.appealDispute.run({
      disputeId: "fixture_case", action: "decide", outcome: "OVERTURNED", requestId: "decision_party_fixture_01",
    }, FILER),
    isCode("permission-denied"),
  );

  const decided = await restarted.lib.appealDispute.run({
    disputeId: "fixture_case", action: "decide", outcome: "OVERTURNED", requestId: "decision_independent_fixture_01",
  }, INDEPENDENT_REVIEWER);
  assert.equal(decided.outcome, "OVERTURNED");
  assert.equal(decided.status, "UNDER_REVIEW");

  const finalForFiler = await restarted.lib.getMyDisputeAppealStatus.run({ disputeId: "fixture_case" }, FILER);
  const finalForRespondent = await restarted.lib.getMyDisputeAppealStatus.run({ disputeId: "fixture_case" }, RESPONDENT);
  for (const finalStatus of [finalForFiler, finalForRespondent]) {
    assert.equal(finalStatus.status, "UNDER_REVIEW");
    assert.equal(finalStatus.appealStatus, "OVERTURNED");
    assert.equal(finalStatus.requestId, requestId);
  }

  const stored = store.collections.get("disputes").get("fixture_case");
  assert.equal(stored.appeal.originalDecision.resolverUid, "original_fixture");
  assert.equal(stored.appeal.originalDecision.resolutionType, "NO_ACTION");
  assert.equal(stored.appeal.originalDecision.resolutionAmount, 0);
  assert.ok(stored.appeal.originalDecision.resolvedAt);
  assert.equal(stored.resolvedBy, undefined);
  const audit = [...(store.collections.get("admin_audit")?.values() ?? [])];
  assert.equal(audit.filter(row => row.action === "DISPUTE_APPEAL_RAISE").length, 1);
  assert.equal(audit.filter(row => row.action === "DISPUTE_APPEAL_DECIDE").length, 1);
  assert.ok(audit.some(row => row.action === "DISPUTE_APPEAL_DECIDE" && row.after?.outcome === "OVERTURNED"));
  assert.equal(store.writes.some(write => /refund|payout|wallet|provider/i.test(write.collection)), false);
});

/** GAP-015: the callable's durable appeal transitions, idempotency and atomic audit record. */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, errorCodeAndDetails, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { commitDisputeAppealTransition } from "../../lib/disputeAppeal.js";

const CLIENT = { auth: { uid: "client_01", token: {} } };
const WORKER = { auth: { uid: "worker_01", token: {} } };
const STRANGER = { auth: { uid: "stranger_01", token: {} } };
const DECIDER = { auth: { uid: "decider_01", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "decider_01", adminRoles: ["dispute_investigator"] } } };
const ORIGINAL_DECIDER = { auth: { uid: "original_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "original_1", adminRoles: ["dispute_investigator"] } } };
const OTHER_DECIDER = { auth: { uid: "reviewer_02", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "reviewer_02", adminRoles: ["dispute_investigator"] } } };
const NOW = Date.now();
const DAY = 24 * 60 * 60 * 1000;

function resolved(overrides = {}) {
  return {
    jobId: "job_01",
    jobRef: "job_01",
    reportedBy: "client_01",
    raisedBy: "client_01",
    reportedUserId: "worker_01",
    respondentUid: "worker_01",
    status: "RESOLVED",
    workflowStatus: "RESOLVED",
    resolutionType: "NO_ACTION",
    resolutionAmount: 0,
    resolvedAt: NOW - DAY,
    resolvedBy: "original_1",
    decisionRecord: {
      version: 1,
      actorUid: "original_1",
      status: "RESOLVED",
      resolutionType: "NO_ACTION",
      resolutionAmount: 0,
      resolvedAt: NOW - DAY,
      recordedAtMillis: NOW - DAY,
    },
    ...overrides,
  };
}

function seed(overrides = {}) {
  return new FakeFirestore({ disputes: { dispute_01: resolved(overrides) } });
}

const raisePayload = (overrides = {}) => ({
  disputeId: "dispute_01",
  action: "raise",
  grounds: "The decision did not consider the submitted completion timestamps.",
  requestId: "appeal_raise_0001",
  ...overrides,
});

async function callable(store) {
  return loadBackendWithFakeFirestore(store);
}

function audits(store) {
  return [...(store.collections.get("admin_audit")?.values() ?? [])];
}

function assertCode(expected) {
  return error => {
    assert.equal(errorCodeAndDetails(error).code, expected);
    return true;
  };
}

test("GAP-015 raise commits once with its audit, keeps legacy aliases, and snapshots the original decision", async () => {
  const store = seed();
  const { lib } = await callable(store);
  const result = await lib.appealDispute.run(raisePayload(), CLIENT);
  const dispute = store.collections.get("disputes").get("dispute_01");
  assert.equal(result.status, "ESCALATED");
  assert.equal(result.idempotent, false);
  assert.equal(dispute.workflowStatus, "APPEALED");
  assert.equal(dispute.jobRef, "job_01");
  assert.equal(dispute.raisedBy, "client_01");
  assert.equal(dispute.respondentUid, "worker_01");
  assert.equal(dispute.appeal.originalDecision.resolverUid, "original_1");
  assert.equal(dispute.appeal.originalDecision.resolutionType, "NO_ACTION");
  assert.equal(dispute.appeal.originalDecision.resolutionAmount, 0);
  const [audit] = audits(store);
  assert.equal(audit.action, "DISPUTE_APPEAL_RAISE");
  assert.equal(audit.actor, "client_01");
  assert.equal(audit.after.disputeId, "dispute_01");
  assert.equal(store.writes.filter(write => write.collection === "admin_audit").length, 1);
});

test("GAP-015 same raise request is idempotent; another request cannot create a second appeal", async () => {
  const store = seed();
  const { lib } = await callable(store);
  const first = await lib.appealDispute.run(raisePayload(), CLIENT);
  const retry = await lib.appealDispute.run(raisePayload(), CLIENT);
  assert.equal(first.idempotent, false);
  assert.equal(retry.idempotent, true);
  await assert.rejects(
    () => lib.appealDispute.run(raisePayload({ requestId: "appeal_raise_0002" }), CLIENT),
    assertCode("already-exists"),
  );
  assert.equal(audits(store).filter(row => row.action === "DISPUTE_APPEAL_RAISE").length, 1);
});

test("GAP-015 two concurrent raises produce one transition and one raise audit", async () => {
  const store = seed();
  const { lib } = await callable(store);
  const outcomes = await Promise.allSettled([
    lib.appealDispute.run(raisePayload({ requestId: "appeal_race_0001" }), CLIENT),
    lib.appealDispute.run(raisePayload({ requestId: "appeal_race_0002" }), CLIENT),
  ]);
  assert.equal(outcomes.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter(result => result.status === "rejected").length, 1);
  assert.equal(audits(store).filter(row => row.action === "DISPUTE_APPEAL_RAISE").length, 1);
  assert.equal(store.collections.get("disputes").get("dispute_01").status, "ESCALATED");
});

test("GAP-015 only either dispute party may raise an appeal; unauthorized requests write nothing", async () => {
  const store = seed();
  const { lib } = await callable(store);
  await assert.rejects(() => lib.appealDispute.run(raisePayload(), STRANGER), assertCode("permission-denied"));
  await assert.rejects(() => lib.appealDispute.run(raisePayload(), {}), assertCode("unauthenticated"));
  assert.equal(store.collections.get("disputes").get("dispute_01").status, "RESOLVED");
  assert.equal(audits(store).length, 0);
});

test("GAP-015 a server-owned decisionRecord can establish the resolver; client resolver claims are ignored", async () => {
  const store = seed({ resolvedBy: "", decisionRecord: {
    version: 1,
    actorUid: "original_1",
    status: "RESOLVED",
    resolutionType: "NO_ACTION",
    resolutionAmount: 0,
    resolvedAt: NOW - DAY,
  } });
  const { lib } = await callable(store);
  await lib.appealDispute.run(raisePayload(), WORKER);
  await assert.rejects(
    () => lib.appealDispute.run({
      disputeId: "dispute_01", action: "decide", outcome: "UPHELD",
      requestId: "appeal_decide_0001", resolvedBy: "reviewer_02",
    }, ORIGINAL_DECIDER),
    assertCode("permission-denied"),
  );
  const result = await lib.appealDispute.run({
    disputeId: "dispute_01", action: "decide", outcome: "UPHELD", requestId: "appeal_decide_0002",
  }, OTHER_DECIDER);
  assert.equal(result.outcome, "UPHELD");
});

test("GAP-015 missing resolver identity fails closed instead of permitting arbitrary review", async () => {
  const store = seed({ resolvedBy: "", decisionRecord: undefined });
  const { lib } = await callable(store);
  await lib.appealDispute.run(raisePayload(), CLIENT);
  const before = structuredClone(store.collections.get("disputes").get("dispute_01"));
  await assert.rejects(
    () => lib.appealDispute.run({
      disputeId: "dispute_01", action: "decide", outcome: "OVERTURNED",
      requestId: "appeal_decide_0003", originalResolverUid: "original_1",
    }, OTHER_DECIDER),
    assertCode("failed-precondition"),
  );
  assert.deepEqual(store.collections.get("disputes").get("dispute_01"), before);
  assert.equal(audits(store).filter(row => row.action === "DISPUTE_APPEAL_DECIDE").length, 0);
});

test("GAP-015 the original resolver and either dispute party cannot decide the appeal", async () => {
  const store = seed();
  const { lib } = await callable(store);
  await lib.appealDispute.run(raisePayload(), CLIENT);
  const payload = { disputeId: "dispute_01", action: "decide", outcome: "OVERTURNED", requestId: "appeal_decide_0004" };
  await assert.rejects(() => lib.appealDispute.run(payload, ORIGINAL_DECIDER), assertCode("permission-denied"));
  await assert.rejects(() => lib.appealDispute.run(payload, WORKER), assertCode("permission-denied"));
  assert.equal(store.collections.get("disputes").get("dispute_01").status, "ESCALATED");
});

test("GAP-015 overturn retains original decision in the appeal and audit while clearing transient settlement fields", async () => {
  const store = seed();
  const { lib } = await callable(store);
  await lib.appealDispute.run(raisePayload(), CLIENT);
  const result = await lib.appealDispute.run({
    disputeId: "dispute_01", action: "decide", outcome: "OVERTURNED", requestId: "appeal_decide_0005",
  }, OTHER_DECIDER);
  const dispute = store.collections.get("disputes").get("dispute_01");
  assert.equal(result.status, "UNDER_REVIEW");
  assert.equal(dispute.status, "UNDER_REVIEW");
  assert.equal(dispute.resolutionType, undefined);
  assert.equal(dispute.resolutionAmount, undefined);
  assert.equal(dispute.resolvedBy, undefined);
  assert.equal(dispute.appeal.originalDecision.resolverUid, "original_1");
  assert.equal(dispute.appeal.outcome, "OVERTURNED");
  assert.equal(dispute.jobRef, "job_01");
  assert.equal(dispute.raisedBy, "client_01");
  assert.equal(dispute.respondentUid, "worker_01");
  assert.deepEqual(dispute.recusedAdministrators.map(row => row.administratorUid), ["original_1"]);
  const decisionAudit = audits(store).find(row => row.action === "DISPUTE_APPEAL_DECIDE");
  assert.equal(decisionAudit.actor, "reviewer_02");
  assert.equal(decisionAudit.before.withdrawn.resolutionType, "NO_ACTION");
  assert.equal(decisionAudit.before.withdrawn.resolutionAmount, 0);
});

test("GAP-015 the same decision request is idempotent and a competing decision is rejected", async () => {
  const store = seed();
  const { lib } = await callable(store);
  await lib.appealDispute.run(raisePayload(), CLIENT);
  const payload = { disputeId: "dispute_01", action: "decide", outcome: "UPHELD", requestId: "appeal_decide_0006" };
  const first = await lib.appealDispute.run(payload, OTHER_DECIDER);
  const retry = await lib.appealDispute.run(payload, OTHER_DECIDER);
  assert.equal(first.idempotent, false);
  assert.equal(retry.idempotent, true);
  await assert.rejects(
    () => lib.appealDispute.run({ ...payload, requestId: "appeal_decide_0007" }, OTHER_DECIDER),
    assertCode("failed-precondition"),
  );
  assert.equal(audits(store).filter(row => row.action === "DISPUTE_APPEAL_DECIDE").length, 1);
});

test("GAP-015 concurrent decisions cannot both act on the same pending appeal", async () => {
  const store = seed();
  const { lib } = await callable(store);
  await lib.appealDispute.run(raisePayload(), CLIENT);
  const outcomes = await Promise.allSettled([
    lib.appealDispute.run({ disputeId: "dispute_01", action: "decide", outcome: "UPHELD", requestId: "appeal_race_decide_1" }, OTHER_DECIDER),
    lib.appealDispute.run({ disputeId: "dispute_01", action: "decide", outcome: "OVERTURNED", requestId: "appeal_race_decide_2" }, DECIDER),
  ]);
  assert.equal(outcomes.filter(result => result.status === "fulfilled").length, 1, JSON.stringify(outcomes));
  assert.equal(outcomes.filter(result => result.status === "rejected").length, 1, JSON.stringify(outcomes));
  assert.equal(audits(store).filter(row => row.action === "DISPUTE_APPEAL_DECIDE").length, 1);
});

test("GAP-015 audit failure rolls the dispute transition back atomically", async () => {
  const store = seed();
  const run = store.runTransaction.bind(store);
  store.runTransaction = callback => run(tx => callback({
    ...tx,
    create(ref, value) {
      if (ref.collectionPath === "admin_audit") throw new Error("simulated audit write failure");
      return tx.create(ref, value);
    },
  }));
  await assert.rejects(() => commitDisputeAppealTransition(store, {
    action: "raise",
    disputeId: "dispute_01",
    actorUid: "client_01",
    grounds: "The decision did not consider the submitted completion timestamps.",
    requestId: "appeal_atomic_0001",
  }), /simulated audit write failure/);
  assert.equal(store.collections.get("disputes").get("dispute_01").status, "RESOLVED");
  assert.equal(audits(store).length, 0);
});

test("GAP-015 admin decision requires the dispute.decide capability", async () => {
  const store = seed();
  const { lib } = await callable(store);
  await lib.appealDispute.run(raisePayload(), CLIENT);
  const support = { auth: { uid: "support_01", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "support_01", adminRoles: ["support_officer"] } } };
  await assert.rejects(
    () => lib.appealDispute.run({ disputeId: "dispute_01", action: "decide", outcome: "UPHELD", requestId: "appeal_no_cap_1" }, support),
    assertCode("permission-denied"),
  );
  assert.equal(store.collections.get("disputes").get("dispute_01").status, "ESCALATED");
});

test("GAP-015 appeal grounds and request identities reject malformed values before mutation", async () => {
  const store = seed();
  const { lib } = await callable(store);
  for (const invalid of [
    { grounds: "short" },
    { grounds: "valid grounds text", requestId: "bad/id" },
    { grounds: "x".repeat(2_001) },
  ]) {
    await assert.rejects(() => lib.appealDispute.run(raisePayload(invalid), CLIENT), assertCode("invalid-argument"));
  }
  assert.equal(store.collections.get("disputes").get("dispute_01").status, "RESOLVED");
  assert.equal(audits(store).length, 0);
});

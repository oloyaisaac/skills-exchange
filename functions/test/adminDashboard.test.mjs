import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  ADMIN_DASHBOARD_QUEUE_KINDS,
  dashboardStatus,
  dashboardTimestamp,
  isDashboardRoleSetAllowlisted,
  projectDashboardDisputeRow,
  projectDashboardKycRow,
  projectDashboardSosRow,
  projectDashboardSupportRow,
  projectDashboardTrainingRow,
} from "../lib/adminDashboard.js";

const keys = (value) => Object.keys(value).sort();

test("the dashboard queue contract exposes only the supported read-only feeds", () => {
  assert.deepEqual(ADMIN_DASHBOARD_QUEUE_KINDS, ["kyc", "training", "disputes", "support", "sos"]);
});

test("REM-082: the SOS summary projection carries state and timing only, never location or parties", () => {
  const row = projectDashboardSosRow({
    status: "ACTIVE",
    raisedAt: 1_700_000_100_000,
    acknowledgedAt: null,
    // Everything below must be dropped: the precise-location desk surface is getSosQueue.
    latitude: 0.3476,
    longitude: 32.5825,
    address: "Somewhere identifying",
    notes: "free text",
    uid: "person-1",
    jobId: "job-1",
  });
  assert.deepEqual(keys(row), ["createdAt", "deadline", "status", "updatedAt"]);
  assert.equal(row.status, "ACTIVE");
  assert.equal(row.createdAt, 1_700_000_100_000);
  assert.equal(row.updatedAt, null);
  assert.equal(row.deadline, null);
  assert.equal(projectDashboardSosRow({ status: "ACKNOWLEDGED", raisedAt: 1_700_000_000_000 }).status, "ACKNOWLEDGED");
  assert.equal(projectDashboardSosRow({ status: "RESOLVED-ish-secret", raisedAt: 1 }).status, "UNKNOWN");
  assert.equal(projectDashboardSosRow(null).status, "UNKNOWN");
});

test("the dashboard client callable names match the Functions source exports", () => {
  // Static source parity only; this does not substitute for a deployed or staging callable test.
  const clientSource = readFileSync(new URL("../../admin-dashboard/src/firebase/adminApi.ts", import.meta.url), "utf8");
  const backendSource = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const declaration = clientSource.match(/export type ReadCallableName\s*=\s*([^;]+);/)?.[1];
  assert.ok(declaration, "the dashboard client must keep an explicit callable allowlist");
  const clientNames = [...declaration.matchAll(/\"([^\"]+)\"/g)].map((match) => match[1]).sort();
  assert.deepEqual(clientNames, ["getAdminAccess", "getOperatorDashboardQueue"]);
  for (const name of clientNames) {
    assert.match(backendSource, new RegExp(`export const ${name}\\s*=`), `${name} must be exported by Functions`);
  }
});

test("the dashboard role gate accepts only non-empty unique subsets of the current allowlist", () => {
  for (const roles of [
    ["super_admin"],
    ["verification_officer", "operations_manager"],
    ["support_officer", "dispute_investigator"],
  ]) {
    assert.equal(isDashboardRoleSetAllowlisted(roles), true, `${roles.join(",")} should be allowlisted`);
  }
  for (const roles of [
    [],
    ["payment_administrator"],
    ["super_admin", "safety_officer"],
    ["super_admin", "read_only_auditor"],
    ["super_admin", "super_admin"],
    "super_admin",
    null,
  ]) {
    assert.equal(isDashboardRoleSetAllowlisted(roles), false, `${JSON.stringify(roles)} should be rejected`);
  }
});

test("status output is a fixed allowlist and never echoes arbitrary record text", () => {
  assert.equal(dashboardStatus("under investigation"), "UNDER_INVESTIGATION");
  assert.equal(dashboardStatus("WAITING_FOR_USER"), "WAITING_FOR_USER");
  for (const value of [
    "NIN-SECRET-42",
    "a-person@example.invalid",
    "private note",
    "x".repeat(80),
    42,
    null,
  ]) {
    assert.equal(dashboardStatus(value), "UNKNOWN", `${String(value)} must not reach the response`);
  }
});

test("timestamp conversion accepts only positive finite supported timestamps", () => {
  assert.equal(dashboardTimestamp(1_700_000_000_000), 1_700_000_000_000);
  assert.equal(dashboardTimestamp("2026-11-24T00:00:00.000Z"), Date.parse("2026-11-24T00:00:00.000Z"));
  assert.equal(dashboardTimestamp({ toMillis: () => 1_700_000_000_000 }), 1_700_000_000_000);
  assert.equal(dashboardTimestamp({ toMillis: () => { throw new Error("bad timestamp"); } }), null);
  assert.equal(dashboardTimestamp(Number.POSITIVE_INFINITY), null);
  assert.equal(dashboardTimestamp(0), null);
  assert.equal(dashboardTimestamp("not a timestamp"), null);
});

test("KYC projection drops every unapproved identifier, document field, and review note", () => {
  const row = projectDashboardKycRow({
    status: "SUBMITTED",
    createdAt: 1_000,
    deadline: 2_000,
    guarantorsAwaitingReview: true,
    userId: "worker-private-01",
    fullName: "Private Person",
    nin: "NIN-PRIVATE-123",
    frontStoragePath: "users/worker-private-01/kyc/front.jpg",
    feedback: "Private review details",
  });
  assert.deepEqual(row, {
    status: "SUBMITTED",
    createdAt: 1_000,
    updatedAt: null,
    deadline: 2_000,
    reviewType: "GUARANTOR",
  });
  assert.deepEqual(keys(row), ["createdAt", "deadline", "reviewType", "status", "updatedAt"]);
  assert.doesNotMatch(JSON.stringify(row), /worker-private|Private Person|NIN-PRIVATE|front\.jpg|Private review/);
});

test("training projection drops worker IDs, evidence, and arbitrary status values", () => {
  const row = projectDashboardTrainingRow({
    status: "IN_PROGRESS",
    reviewRequestedAt: 1_500,
    workerId: "worker-private-02",
    trainingEvidencePath: "private/training/evidence.mp4",
    reviewerNote: "Private training note",
  });
  assert.deepEqual(row, {
    status: "IN_PROGRESS",
    createdAt: 1_500,
    updatedAt: null,
    deadline: null,
  });
  assert.deepEqual(keys(row), ["createdAt", "deadline", "status", "updatedAt"]);
  assert.doesNotMatch(JSON.stringify(row), /worker-private|evidence\.mp4|Private training/);
  assert.equal(projectDashboardTrainingRow({ status: "NIN-PRIVATE-123" }).status, "UNCONFIRMED");
});

test("dispute projection emits only a validated reference, safe state, timestamps, and appeal enum", () => {
  const row = projectDashboardDisputeRow({
    reference: " dsp-261124-222 ",
    status: "ESCALATED",
    createdAt: 1_000,
    updatedAt: 2_000,
    responseDeadline: 3_000,
    appeal: { submittedAt: 4_000, outcome: "OVERTURNED", grounds: "Private appeal grounds" },
    disputeId: "internal-case-id",
    reportedBy: "customer-private-uid",
    reportedUserId: "worker-private-uid",
    description: "Private statement",
    evidence: [{ path: "private/dispute/photo.jpg" }],
    resolutionAmount: 800_000,
    paymentReference: "secret-payment-ref",
  });
  assert.deepEqual(row, {
    reference: "DSP-261124-222",
    status: "ESCALATED",
    createdAt: 1_000,
    updatedAt: 2_000,
    deadline: 3_000,
    appealState: "OVERTURNED",
  });
  assert.deepEqual(keys(row), ["appealState", "createdAt", "deadline", "reference", "status", "updatedAt"]);
  assert.doesNotMatch(JSON.stringify(row), /internal-case-id|customer-private|worker-private|Private statement|photo\.jpg|800000|secret-payment|appeal grounds/);

  const malformed = projectDashboardDisputeRow({ reference: "internal-case-id", status: "private note" });
  assert.equal("reference" in malformed, false);
  assert.equal(malformed.status, "UNKNOWN");
  assert.equal(malformed.appealState, "NONE");
});

test("support projection drops document IDs, owner identity, subject, and message content", () => {
  const row = projectDashboardSupportRow({
    reference: "SUP-261124-222",
    status: "OPEN",
    createdAt: 1_000,
    updatedAt: 2_000,
    documentId: "private-document-id",
    ownerUid: "customer-private-uid",
    subject: "Contains private information",
    message: "Private ticket message",
    email: "person@example.invalid",
  });
  assert.deepEqual(row, {
    reference: "SUP-261124-222",
    status: "OPEN",
    createdAt: 1_000,
    updatedAt: 2_000,
    deadline: null,
  });
  assert.deepEqual(keys(row), ["createdAt", "deadline", "reference", "status", "updatedAt"]);
  assert.doesNotMatch(JSON.stringify(row), /private-document|customer-private|private information|Private ticket|person@example/);
  assert.equal("reference" in projectDashboardSupportRow({ reference: "customer-private-uid", status: "OPEN" }), false);
});

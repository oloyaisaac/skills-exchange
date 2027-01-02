/**
 * The reconciliation utility runs only against FakeFirestore in this suite. It is never pointed at a
 * Firebase project or production records. These checks pin dry-run immutability, source-history fidelity,
 * bounded pagination, no-lift behavior, retry safety, partial-page recovery and decision races.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { FakeFirestore } from "./support/fakeFirestore.mjs";

// The module receives its database explicitly. Importing it directly avoids loading the Firebase
// Functions entrypoint; the test database below is an in-memory object only.
const { reconcileEnforcementPage } = await import("../lib/enforcementReconciliation.js");
const {
  buildEnforcement,
  buildEnforcementState,
  enforcementStateDocumentPath,
  isRestrictedAt,
} = await import("../lib/enforcement.js");

const NOW = 1_850_000_000_000;
const DAY = 86_400_000;
const RECONCILIATION_SCRIPT = fileURLToPath(
  new URL("../../scripts/reconcile_enforcement_states.mjs", import.meta.url),
);
const ADMIN = "reviewer_1";
const restriction = (uid, enforcementRef, overrides = {}) => buildEnforcement({
  enforcementRef,
  targetUid: uid,
  action: "RESTRICTION",
  policyRef: "POLICY-SAFETY-1",
  actorUid: ADMIN,
  issuedAt: NOW - DAY,
  expiresAt: NOW + 3 * DAY,
  appealable: true,
  ...overrides,
});

function rowsFor(uid) {
  return {
    users: { [uid]: { uid, fullName: "test-only identity" } },
  };
}

function tsMillis(value) {
  return typeof value?.toMillis === "function" ? value.toMillis() : value;
}

function dbWithTransactionHook(fake, hook) {
  const runTransaction = fake.runTransaction.bind(fake);
  fake.runTransaction = async (...args) => hook(runTransaction, ...args);
  return fake;
}

function runReconciliationCli(args, environment) {
  return spawnSync(process.execPath, [RECONCILIATION_SCRIPT, ...args], {
    cwd: process.cwd(),
    env: { ...process.env, ...environment },
    encoding: "utf8",
  });
}

test("dry-run reports a missing existing-account projection without creating a state or fence", async () => {
  const fake = new FakeFirestore(rowsFor("existing_user"));
  const writesBefore = fake.writes.length;

  const report = await reconcileEnforcementPage(fake, {
    dryRun: true,
    pageSize: 10,
    retryDelayMs: 0,
  });

  assert.equal(report.dryRun, true);
  assert.equal(report.counts.wouldCreate, 1);
  assert.equal(report.items[0].uid, "existing_user");
  assert.equal(report.items[0].outcome, "WOULD_CREATE");
  assert.equal(fake.writes.length, writesBefore, "dry-run must not perform any Firestore write");
  assert.equal(fake.rows("users/existing_user/enforcement").has("current"), false);
  assert.equal(fake.rows("enforcement_fences").has("existing_user"), false);
});

test("apply creates an empty projection for a clean account and an exact retry is a no-op", async () => {
  const fake = new FakeFirestore(rowsFor("clean_user"));

  const first = await reconcileEnforcementPage(fake, { dryRun: false, pageSize: 10, retryDelayMs: 0 });
  const state = fake.rows("users/clean_user/enforcement").get("current");
  assert.equal(first.counts.created, 1);
  assert.deepEqual(state.permanentCapabilities, []);
  assert.deepEqual(state.restrictionUntil, {});
  assert.equal(state.targetUid, "clean_user");
  assert.equal(state.revision, 1);
  assert.equal(fake.rows("enforcement_fences").get("clean_user").revision, 1);

  const beforeStateVersion = fake.versionOf(fake.doc(enforcementStateDocumentPath("clean_user")));
  const beforeFenceVersion = fake.versionOf(fake.collection("enforcement_fences").doc("clean_user"));
  const retry = await reconcileEnforcementPage(fake, { dryRun: false, pageSize: 10, retryDelayMs: 0 });
  assert.equal(retry.counts.unchanged, 1);
  assert.equal(fake.versionOf(fake.doc(enforcementStateDocumentPath("clean_user"))), beforeStateVersion);
  assert.equal(fake.versionOf(fake.collection("enforcement_fences").doc("clean_user")), beforeFenceVersion);
});

test("history pagination reconstructs overlapping restrictions and preserves an expired record", async () => {
  const uid = "worker_history";
  const activeShort = restriction(uid, "ENF-A", { expiresAt: NOW + 4 * DAY });
  const activeLong = restriction(uid, "ENF-B", { expiresAt: NOW + 14 * DAY });
  const expired = restriction(uid, "ENF-C", {
    issuedAt: NOW - 10 * DAY,
    expiresAt: NOW - DAY,
  });
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    enforcement_records: {
      [activeShort.enforcementRef]: activeShort,
      [activeLong.enforcementRef]: activeLong,
      [expired.enforcementRef]: expired,
    },
  });

  const report = await reconcileEnforcementPage(fake, {
    dryRun: false,
    pageSize: 10,
    historyPageSize: 1,
    retryDelayMs: 0,
  });

  const state = fake.rows(`users/${uid}/enforcement`).get("current");
  assert.equal(report.counts.created, 1);
  assert.equal(report.items[0].historyCount, 3);
  assert.equal(tsMillis(state.restrictionUntil.accept_job), NOW + 14 * DAY,
    "the longest overlapping record remains authoritative");
  assert.equal(isRestrictedAt(state, uid, "accept_job", NOW), true);
  assert.ok(fake.reads.filter((read) => read.collection === "enforcement_records").length >= 3,
    "all history pages were fetched, rather than only the first result");
  assert.ok(fake.reads.some((read) => read.collection === "enforcement_records" && read.cursor !== null),
    "subsequent history pages use a stable document cursor");
  assert.equal(fake.rows("enforcement_fences").get(uid).revision, 1);
});

test("expired history remains in the projection but is not an active restriction", async () => {
  const uid = "worker_expired";
  const old = restriction(uid, "ENF-OLD", {
    issuedAt: NOW - 20 * DAY,
    expiresAt: NOW - 5 * DAY,
  });
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    enforcement_records: { [old.enforcementRef]: old },
  });

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });
  const state = fake.rows(`users/${uid}/enforcement`).get("current");
  assert.equal(report.counts.created, 1);
  assert.equal(tsMillis(state.restrictionUntil.post_job), NOW - 5 * DAY,
    "the tool records the original deadline instead of dropping or replacing it");
  assert.equal(isRestrictedAt(state, uid, "post_job", NOW), false);
});

test("malformed matching history is reported for review and never creates a permissive projection", async () => {
  const uid = "worker_bad_history";
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    enforcement_records: {
      BROKEN: {
        targetUid: uid,
        action: "SUSPENSION",
        issuedAt: NOW - DAY,
        // Missing the policy/actor/expiry/appeal/revocation contract.
      },
    },
  });
  const writesBefore = fake.writes.length;

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });
  assert.equal(report.counts.needsReview, 1);
  assert.equal(report.items[0].reason, "malformed_or_inconsistent_authoritative_history");
  assert.match(report.items[0].decisionRequired, /authorized audit trail/);
  assert.equal(fake.writes.length, writesBefore);
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false,
    "missing canonical state continues to fail closed");
  assert.equal(fake.rows("enforcement_fences").has(uid), false);
});

test("an empty or incomplete history can never erase a stronger existing projection", async () => {
  const uid = "worker_restricted_legacy";
  const active = restriction(uid, "ENF-KNOWN");
  const existingState = buildEnforcementState([active], uid, 7);
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    [`users/${uid}/enforcement`]: { current: existingState },
  });
  const original = structuredClone(fake.rows(`users/${uid}/enforcement`).get("current"));
  const writesBefore = fake.writes.length;

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });
  assert.equal(report.counts.needsReview, 1);
  assert.equal(report.items[0].reason, "rebuild_would_remove_or_shorten_an_existing_restriction");
  assert.deepEqual(fake.rows(`users/${uid}/enforcement`).get("current"), original);
  assert.equal(fake.writes.length, writesBefore);
  assert.equal(isRestrictedAt(fake.rows(`users/${uid}/enforcement`).get("current"), uid, "accept_job", NOW), true);
});

test("malformed existing projections are left untouched for explicit reconciliation", async () => {
  const uid = "worker_malformed_projection";
  const malformed = { schemaVersion: 9, targetUid: uid, revision: 1, permanentCapabilities: [], restrictionUntil: {} };
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    [`users/${uid}/enforcement`]: { current: malformed },
  });
  const writesBefore = fake.writes.length;

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });
  assert.equal(report.counts.needsReview, 1);
  assert.equal(report.items[0].reason, "malformed_canonical_projection");
  assert.deepEqual(fake.rows(`users/${uid}/enforcement`).get("current"), malformed);
  assert.equal(fake.writes.length, writesBefore);
});

test("legacy, malformed, and inactive-provider holds are not turned into empty grants", async () => {
  const fake = new FakeFirestore({
    users: {
      old_flag: { uid: "old_flag", isSuspended: true },
      malformed_flag: { uid: "malformed_flag", isRestricted: "false" },
      inactive_provider: { uid: "inactive_provider" },
      malformed_activation: { uid: "malformed_activation" },
    },
    providers: {
      inactive_provider: { isActivated: false },
      malformed_activation: { isActivated: "false" },
    },
  });

  const report = await reconcileEnforcementPage(fake, { dryRun: false, pageSize: 10, retryDelayMs: 0 });
  const byUid = new Map(report.items.map((item) => [item.uid, item]));
  assert.equal(byUid.get("old_flag").reason, "legacy_suspension_flag_without_canonical_semantics");
  assert.match(byUid.get("old_flag").decisionRequired, /capabilities, duration, appeal route/);
  assert.equal(byUid.get("malformed_flag").reason, "legacy_suspension_flag_without_canonical_semantics");
  assert.match(byUid.get("malformed_flag").decisionRequired, /non-boolean/);
  assert.equal(byUid.get("inactive_provider").reason, "legacy_provider_deactivation_semantics_unresolved");
  assert.equal(byUid.get("malformed_activation").reason, "malformed_legacy_provider_activation_state");
  for (const uid of ["old_flag", "malformed_flag", "inactive_provider", "malformed_activation"]) {
    assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  }
  assert.equal(fake.rows("enforcement_fences").size, 0);
});

test("an overturned warning does not explain an inactive provider deactivation", async () => {
  const uid = "inactive_provider_with_appealed_warning";
  const warning = buildEnforcement({
    enforcementRef: "ENF-WARNING",
    targetUid: uid,
    action: "WARNING",
    policyRef: "POLICY-SAFETY-1",
    actorUid: ADMIN,
    issuedAt: NOW - DAY,
    appealable: true,
  });
  const appealedWarning = { ...warning, liftedByAppeal: "APPEAL-WARNING" };
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    providers: { [uid]: { isActivated: false } },
    enforcement_records: { [appealedWarning.enforcementRef]: appealedWarning },
  });

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });

  assert.equal(report.items[0].reason, "legacy_provider_deactivation_semantics_unresolved",
    "a lifted WARNING never revoked accept_job and cannot explain an inactive provider");
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  assert.equal(fake.rows("enforcement_fences").has(uid), false);
});

test("a legacy WORKER_SUSPEND audit entry is reported instead of synthesized into a new policy", async () => {
  const uid = "worker_audit_hold";
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    admin_audit: {
      suspension: {
        targetUid: uid,
        action: "WORKER_SUSPEND",
        reason: "test-only audit content must not be loaded by the projection reader",
        after: { isActivated: false },
      },
    },
  });

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });
  assert.equal(report.items[0].reason, "legacy_worker_suspension_audit_without_canonical_mapping");
  assert.match(report.items[0].decisionRequired, /duration, appeal route/);
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  const auditRead = fake.reads.find((read) => read.collection === "admin_audit" &&
    read.filters.some((filter) => filter.field === "targetUid" && filter.value === uid));
  assert.deepEqual(auditRead.selectedFields, ["action", "after.suspendedByIncident"]);
});

test("incident WORKER_SUSPEND audit correlates only to its exact canonical incident decision", async () => {
  const uid = "worker_incident_audit";
  const incidentId = "incident_known_1";
  const incidentRecord = {
    ...buildEnforcement({
      enforcementRef: `SAFETY-${incidentId}`,
      targetUid: uid,
      action: "SUSPENSION",
      policyRef: "POLICY-SAFETY-1",
      evidenceRef: incidentId,
      actorUid: "system:safety-intake",
      issuedAt: NOW,
      expiresAt: NOW + 3 * DAY,
      appealable: true,
    }),
    sourceIncidentId: incidentId,
  };
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    providers: {
      [uid]: { isActivated: false, suspendedByIncident: incidentId, suspendedAt: NOW },
    },
    enforcement_records: { [`SAFETY-${incidentId}`]: incidentRecord },
    admin_audit: {
      incident_suspension: {
        targetUid: uid,
        action: "WORKER_SUSPEND",
        reason: "safety intake narrative is not needed for reconciliation",
        after: { isActivated: false, suspendedByIncident: incidentId },
      },
    },
  });

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });

  assert.equal(report.counts.created, 1);
  assert.equal(report.items[0].outcome, "CREATED");
  assert.equal(fake.rows(`users/${uid}/enforcement`).get("current").restrictionUntil.accept_job.toMillis(), NOW + 3 * DAY);
  assert.equal(fake.rows("enforcement_fences").get(uid).revision, 1);
  assert.equal(fake.rows("enforcement_records").size, 1, "reconciliation projects the canonical record without inventing history");
  const auditRead = fake.reads.find((read) => read.collection === "admin_audit" &&
    read.filters.some((filter) => filter.field === "targetUid" && filter.value === uid));
  assert.deepEqual(auditRead.selectedFields, ["action", "after.suspendedByIncident"]);
});

test("an incident-looking WORKER_SUSPEND audit without its exact canonical source record still needs review", async () => {
  const uid = "worker_incident_audit_unlinked";
  const incidentId = "incident_unlinked_1";
  const wrongRecord = {
    ...buildEnforcement({
      enforcementRef: `SAFETY-${incidentId}`,
      targetUid: uid,
      action: "SUSPENSION",
      policyRef: "POLICY-SAFETY-1",
      evidenceRef: incidentId,
      actorUid: "reviewer_1",
      issuedAt: NOW,
      expiresAt: NOW + 3 * DAY,
      appealable: true,
    }),
    sourceIncidentId: incidentId,
  };
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    enforcement_records: { [`SAFETY-${incidentId}`]: wrongRecord },
    admin_audit: {
      incident_suspension: {
        targetUid: uid,
        action: "WORKER_SUSPEND",
        after: { isActivated: false, suspendedByIncident: incidentId },
      },
    },
  });

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });

  assert.equal(report.items[0].reason, "legacy_worker_suspension_audit_without_canonical_mapping");
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  assert.equal(fake.rows("enforcement_fences").has(uid), false);
});

test("legacy WORKER_SUSPENDED dispute and reporter-keyed audit block an empty projection", async () => {
  const uid = "worker_legacy_dispute";
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    disputes: {
      dispute_legacy: {
        reportedBy: "resident_legacy",
        reportedUserId: uid,
        status: "RESOLVED",
        resolutionType: "WORKER_SUSPENDED",
        adminNotes: "private operator notes are not needed by reconciliation",
        evidence: [{ narrative: "private evidence must not be loaded" }],
      },
    },
    admin_audit: {
      old_dispute_resolution: {
        targetUid: "resident_legacy",
        action: "DISPUTE_RESOLVE",
        reason: "private audit rationale is not needed by reconciliation",
        after: { suspendedWorker: uid, resolutionType: "WORKER_SUSPENDED" },
      },
    },
  });
  const writesBefore = fake.writes.length;

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });

  assert.equal(report.items[0].reason, "legacy_worker_suspension_dispute_without_canonical_mapping");
  assert.match(report.items[0].decisionRequired, /appeal\/provider transition/);
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  assert.equal(fake.rows("enforcement_fences").has(uid), false);
  assert.equal(fake.writes.length, writesBefore);
  const disputeRead = fake.reads.find((read) => read.collection === "disputes" &&
    read.filters.some((filter) => filter.field === "reportedUserId" && filter.value === uid));
  assert.deepEqual(disputeRead.selectedFields, [
    "resolutionType",
    "decisionRecord.resolutionType",
    "appeal.originalDecision.resolutionType",
  ]);
  assert.equal(disputeRead.selectedFields.includes("adminNotes"), false);
  const legacyAuditRead = fake.reads.find((read) => read.collection === "admin_audit" &&
    read.filters.some((filter) => filter.field === "after.suspendedWorker" && filter.value === uid));
  assert.deepEqual(legacyAuditRead.selectedFields, ["action", "after.suspendedWorker"]);
});

test("a legacy dispute decision arriving after inspection forces a marker-only rescan before commit", async () => {
  const uid = "worker_dispute_marker_race";
  const fake = new FakeFirestore(rowsFor(uid));
  let injected = false;
  dbWithTransactionHook(fake, async (runTransaction, ...args) => {
    if (!injected) {
      injected = true;
      await fake.collection("disputes").doc("dispute_raced").set({
        reportedUserId: uid,
        resolutionType: "WORKER_SUSPENDED",
        adminNotes: "private narrative is not read inside the reconciliation transaction",
      });
    }
    return runTransaction(...args);
  });
  const writesBefore = fake.writes.length;

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });

  assert.equal(report.items[0].attempts, 2, "the transaction detects the newly committed marker and rescans");
  assert.equal(report.items[0].reason, "legacy_worker_suspension_dispute_without_canonical_mapping");
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  assert.equal(fake.rows("enforcement_fences").has(uid), false);
  assert.equal(fake.writes.length, writesBefore + 1, "only the injected dispute write occurred");
  const transactionalDisputeRead = fake.reads.find((read) => read.collection === "disputes" &&
    read.filters.some((filter) => filter.field === "reportedUserId" && filter.value === uid) &&
    read.limit === 1_001);
  assert.ok(transactionalDisputeRead, "commit rechecks the bounded decision fields inside its transaction");
  assert.deepEqual(transactionalDisputeRead.selectedFields, [
    "resolutionType",
    "decisionRecord.resolutionType",
    "appeal.originalDecision.resolutionType",
  ]);
});

test("an overturned legacy suspension remains discoverable in the appeal's original-decision snapshot", async () => {
  const uid = "worker_legacy_appeal";
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    disputes: {
      dispute_appealed: {
        respondentUid: uid,
        status: "UNDER_REVIEW",
        appeal: {
          outcome: "OVERTURNED",
          grounds: "private appeal grounds are not needed by reconciliation",
          originalDecision: { resolutionType: "worker_suspended" },
        },
      },
    },
  });

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });

  assert.equal(report.items[0].reason, "legacy_worker_suspension_dispute_without_canonical_mapping");
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  assert.equal(fake.rows("enforcement_fences").has(uid), false);
  const disputeRead = fake.reads.find((read) => read.collection === "disputes" &&
    read.filters.some((filter) => filter.field === "respondentUid" && filter.value === uid));
  assert.ok(disputeRead, "the additive respondent alias is also scanned");
  assert.equal(disputeRead.selectedFields.includes("appeal.originalDecision.resolutionType"), true);
  assert.equal(disputeRead.selectedFields.includes("appeal.grounds"), false);
});

test("dispute history above the per-account cap cannot be treated as proof of no legacy suspension", async () => {
  const uid = "worker_large_dispute_history";
  const disputes = {};
  for (let index = 0; index < 1_001; index += 1) {
    disputes[`DISPUTE-${String(index).padStart(4, "0")}`] = {
      reportedUserId: uid,
      resolutionType: "NO_ACTION",
      adminNotes: "test-only private prose is not selected",
    };
  }
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    disputes,
  });
  const writesBefore = fake.writes.length;

  const report = await reconcileEnforcementPage(fake, {
    dryRun: false,
    historyPageSize: 200,
    retryDelayMs: 0,
  });

  assert.equal(report.items[0].reason, "dispute_history_exceeds_reconciliation_cap");
  assert.equal(report.counts.needsReview, 1);
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  assert.equal(fake.rows("enforcement_fences").has(uid), false);
  assert.equal(fake.writes.length, writesBefore);
  const reportedDisputeReads = fake.reads.filter((read) => read.collection === "disputes" &&
    read.filters.some((filter) => filter.field === "reportedUserId" && filter.value === uid));
  assert.ok(reportedDisputeReads.length <= 6, "the capped reportedUserId scan reads no more than cap plus sentinel pages");
  assert.ok(fake.reads.filter((read) => read.collection === "disputes")
    .every((read) => !read.selectedFields.includes("adminNotes")));
});

test("a transient Firestore transaction failure retries the whole UID and completes safely", async () => {
  const fake = new FakeFirestore(rowsFor("worker_retry"));
  let calls = 0;
  dbWithTransactionHook(fake, async (runTransaction, ...args) => {
    calls += 1;
    if (calls === 1) {
      const error = new Error("temporary emulator failure");
      error.code = 14;
      throw error;
    }
    return runTransaction(...args);
  });

  const report = await reconcileEnforcementPage(fake, {
    dryRun: false,
    maxRetries: 3,
    retryDelayMs: 0,
  });
  assert.equal(report.counts.created, 1);
  assert.equal(report.items[0].attempts, 2);
  assert.equal(calls, 2);
});

test("a concurrent restriction decision invalidates the empty-history plan and is preserved on retry", async () => {
  const uid = "worker_concurrent_decision";
  const fake = new FakeFirestore(rowsFor(uid));
  const concurrent = restriction(uid, "ENF-CONCURRENT", { expiresAt: NOW + 21 * DAY });
  const stateRef = fake.doc(enforcementStateDocumentPath(uid));
  const fenceRef = fake.collection("enforcement_fences").doc(uid);
  const recordRef = fake.collection("enforcement_records").doc(concurrent.enforcementRef);
  let injected = false;
  dbWithTransactionHook(fake, async (runTransaction, ...args) => {
    if (!injected) {
      injected = true;
      await runTransaction(async (tx) => {
        const [priorState, priorFence] = await Promise.all([tx.get(stateRef), tx.get(fenceRef)]);
        assert.equal(priorState.exists, false);
        assert.equal(priorFence.exists, false);
        tx.create(recordRef, concurrent);
        tx.create(stateRef, {
          ...buildEnforcementState([concurrent], uid, 1),
          updatedAt: NOW,
        });
        tx.create(fenceRef, { revision: 1, updatedAt: NOW });
      });
    }
    return runTransaction(...args);
  });

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });
  const state = fake.rows(`users/${uid}/enforcement`).get("current");
  assert.equal(report.counts.unchanged, 1,
    "the retry must rescan and observe the concurrent authoritative record, not overwrite it");
  assert.equal(report.items[0].attempts, 2);
  assert.equal(fake.rows("enforcement_records").size, 1);
  assert.equal(tsMillis(state.restrictionUntil.accept_job), NOW + 21 * DAY);
  assert.equal(fake.rows("enforcement_fences").get(uid).revision, 1,
    "the reconciliation retry did not overwrite or double-advance the decision fence");
});

test("two concurrent reconcilers yield one create and one unchanged result", async () => {
  const uid = "worker_two_reconcilers";
  const fake = new FakeFirestore(rowsFor(uid));
  const runTransaction = fake.runTransaction.bind(fake);
  let callers = 0;
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  fake.runTransaction = async (...args) => {
    callers += 1;
    if (callers <= 2) {
      if (callers === 2) release();
      await barrier;
    }
    return runTransaction(...args);
  };

  const [left, right] = await Promise.all([
    reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 }),
    reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 }),
  ]);
  const outcomes = [left.items[0].outcome, right.items[0].outcome].sort();
  assert.deepEqual(outcomes, ["CREATED", "UNCHANGED"]);
  assert.equal(fake.rows(`users/${uid}/enforcement`).get("current").revision, 1);
  assert.equal(fake.rows("enforcement_fences").get(uid).revision, 1);
});

test("a failed middle UID preserves the contiguous resume cursor while later successful work is reported", async () => {
  const fake = new FakeFirestore({
    users: {
      alpha: { uid: "alpha" },
      beta: { uid: "beta" },
      gamma: { uid: "gamma" },
    },
  });
  const baseCollection = fake.collection.bind(fake);
  fake.collection = (path) => {
    const collection = baseCollection(path);
    if (path !== "users") return collection;
    return new Proxy(collection, {
      get(target, property) {
        if (property === "doc") {
          return (id) => {
            const ref = target.doc(id);
            if (id !== "beta") return ref;
            return new Proxy(ref, {
              get(reference, referenceProperty) {
                if (referenceProperty === "get") {
                  return async () => {
                    const error = new Error("test-only permanent query/read failure");
                    error.code = 3;
                    throw error;
                  };
                }
                const value = Reflect.get(reference, referenceProperty, reference);
                return typeof value === "function" ? value.bind(reference) : value;
              },
            });
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  };

  const report = await reconcileEnforcementPage(fake, {
    dryRun: false,
    pageSize: 3,
    maxRetries: 2,
    retryDelayMs: 0,
  });
  assert.equal(report.retryRequired, true);
  assert.equal(report.counts.created, 2, "alpha and gamma may commit independently around the failed row");
  assert.equal(report.counts.failed, 1);
  assert.equal(report.nextAfterUid, "alpha", "cursor must stop before beta so a retry cannot skip it");
  assert.equal(report.hasMore, true);
  assert.equal(fake.rows("users/alpha/enforcement").has("current"), true);
  assert.equal(fake.rows("users/beta/enforcement").has("current"), false);
  assert.equal(fake.rows("users/gamma/enforcement").has("current"), true);
});

test("pagination uses a stable document-ID cursor and bounded user pages", async () => {
  const fake = new FakeFirestore({
    users: {
      a_user: { uid: "a_user" },
      b_user: { uid: "b_user" },
      c_user: { uid: "c_user" },
    },
  });

  const first = await reconcileEnforcementPage(fake, { dryRun: true, pageSize: 2, retryDelayMs: 0 });
  assert.equal(first.scanned, 2);
  assert.equal(first.nextAfterUid, "b_user");
  assert.equal(first.hasMore, true);
  const second = await reconcileEnforcementPage(fake, {
    dryRun: true,
    afterUid: first.nextAfterUid,
    pageSize: 2,
    retryDelayMs: 0,
  });
  assert.equal(second.scanned, 1);
  assert.equal(second.items[0].uid, "c_user");
  assert.equal(second.nextAfterUid, null);
  assert.equal(second.hasMore, false);
  assert.ok(fake.reads.some((read) => read.collection === "users" && read.cursor?.[0] === "users/b_user"));
});

test("a changed user snapshot after page enumeration is freshly read, not misreported as a missing account", async () => {
  const uid = "worker_changed_during_scan";
  const fake = new FakeFirestore(rowsFor(uid));
  const baseCollection = fake.collection.bind(fake);
  let changedBetweenPageAndInspection = false;
  fake.collection = (path) => {
    const collection = baseCollection(path);
    if (path !== "users") return collection;
    return new Proxy(collection, {
      get(target, property) {
        if (property === "doc") {
          return (id) => {
            const reference = target.doc(id);
            if (id !== uid) return reference;
            return new Proxy(reference, {
              get(inner, innerProperty) {
                if (innerProperty === "get") {
                  return async () => {
                    if (!changedBetweenPageAndInspection) {
                      changedBetweenPageAndInspection = true;
                      await inner.set({ displayName: "updated while the page was being scanned" }, { merge: true });
                    }
                    return inner.get();
                  };
                }
                const value = Reflect.get(inner, innerProperty, inner);
                return typeof value === "function" ? value.bind(inner) : value;
              },
            });
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  };

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });
  assert.equal(changedBetweenPageAndInspection, true);
  assert.equal(report.counts.accountMissing, 0);
  assert.equal(report.counts.created, 1);
  assert.equal(fake.rows("users").get(uid).displayName, "updated while the page was being scanned");
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), true);
});

test("history above the per-account row cap is reported as a review case without a partial projection", async () => {
  const uid = "worker_large_history";
  const history = {};
  for (let index = 0; index < 1_001; index += 1) {
    const enforcementRef = `ENF-${String(index).padStart(4, "0")}`;
    history[enforcementRef] = restriction(uid, enforcementRef);
  }
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    enforcement_records: history,
  });
  const writesBefore = fake.writes.length;

  const report = await reconcileEnforcementPage(fake, {
    dryRun: false,
    historyPageSize: 200,
    retryDelayMs: 0,
  });
  assert.equal(report.counts.needsReview, 1);
  assert.equal(report.items[0].reason, "enforcement_history_exceeds_reconciliation_cap");
  assert.equal(report.items[0].historyCount, 1_001, "the report exposes the cap plus its overflow sentinel");
  assert.equal(report.items[0].historyCountCapped, true);
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  assert.equal(fake.rows("enforcement_fences").has(uid), false);
  assert.equal(fake.writes.length, writesBefore);
  assert.ok(fake.reads.filter((read) => read.collection === "enforcement_records").length <= 6,
    "the reader stops at the first row beyond the configured total-account cap");
});

test("an oversized audit trail is capped and cannot be mistaken for an account with no suspension audit", async () => {
  const uid = "worker_large_audit";
  const audit = {};
  for (let index = 0; index < 1_001; index += 1) {
    audit[`AUDIT-${String(index).padStart(4, "0")}`] = {
      targetUid: uid,
      action: "PROFILE_REVIEW",
      reason: "test-only prose must not be projected",
    };
  }
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    admin_audit: audit,
  });
  const writesBefore = fake.writes.length;

  const report = await reconcileEnforcementPage(fake, {
    dryRun: false,
    historyPageSize: 200,
    retryDelayMs: 0,
  });
  assert.equal(report.counts.needsReview, 1);
  assert.equal(report.items[0].reason, "admin_audit_history_exceeds_reconciliation_cap");
  assert.equal(report.items[0].historyCount, 0);
  assert.equal(report.items[0].historyCountCapped, false);
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  assert.equal(fake.writes.length, writesBefore);
  const auditReads = fake.reads.filter((read) => read.collection === "admin_audit");
  assert.ok(auditReads.every((read) => read.selectedFields?.includes("action") && !read.selectedFields.includes("reason")),
    "audit marker scans load only the action and, for legacy dispute lookup, its subject link");
  assert.ok(auditReads.some((read) => read.filters.some((filter) => filter.field === "targetUid")) &&
    auditReads.some((read) => read.filters.some((filter) => filter.field === "after.suspendedWorker")),
  "both direct suspension and reporter-keyed legacy dispute audits are bounded and inspected");
});

test("an inactive provider with only a WARNING record is not treated as a known reviewed deactivation", async () => {
  const uid = "worker_warning_only";
  const warning = buildEnforcement({
    enforcementRef: "ENF-WARNING",
    targetUid: uid,
    action: "WARNING",
    policyRef: "POLICY-SAFETY-1",
    actorUid: ADMIN,
    issuedAt: NOW - DAY,
    appealable: true,
  });
  const fake = new FakeFirestore({
    ...rowsFor(uid),
    providers: { [uid]: { isActivated: false } },
    enforcement_records: { [warning.enforcementRef]: warning },
  });

  const report = await reconcileEnforcementPage(fake, { dryRun: false, retryDelayMs: 0 });
  assert.equal(report.items[0].reason, "legacy_provider_deactivation_semantics_unresolved");
  assert.equal(fake.rows(`users/${uid}/enforcement`).has("current"), false);
  assert.equal(fake.rows("enforcement_fences").has(uid), false);
});

test("the operational wrapper refuses every non-demo project and non-loopback emulator host", () => {
  const wrongProject = runReconciliationCli(["--apply", "--page-size", "0"], {
    GCLOUD_PROJECT: "skills-exchange-production",
    GOOGLE_CLOUD_PROJECT: "skills-exchange-production",
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  });
  assert.equal(wrongProject.status, 2);
  assert.match(wrongProject.stderr, /must be a Firebase demo-\* project/);

  const remoteHost = runReconciliationCli(["--apply", "--page-size", "0"], {
    GCLOUD_PROJECT: "demo-reconciliation-test",
    GOOGLE_CLOUD_PROJECT: "demo-reconciliation-test",
    FIRESTORE_EMULATOR_HOST: "192.0.2.1:8080",
  });
  assert.equal(remoteHost.status, 2);
  assert.match(remoteHost.stderr, /must point to localhost, 127\.0\.0\.1, or ::1/);

  const lookalikeHost = runReconciliationCli(["--apply", "--page-size", "0"], {
    GCLOUD_PROJECT: "demo-reconciliation-test",
    GOOGLE_CLOUD_PROJECT: "demo-reconciliation-test",
    FIRESTORE_EMULATOR_HOST: "localhost.attacker.invalid:8080",
  });
  assert.equal(lookalikeHost.status, 2);
  assert.match(lookalikeHost.stderr, /must point to localhost, 127\.0\.0\.1, or ::1/);

  for (const emulatorHost of ["localhost:8080", "127.0.0.1:8080", "[::1]:8080"]) {
    const acceptedLoopback = runReconciliationCli(["--apply", "--page-size", "0"], {
      GCLOUD_PROJECT: "demo-reconciliation-test",
      GOOGLE_CLOUD_PROJECT: "demo-reconciliation-test",
      FIRESTORE_EMULATOR_HOST: emulatorHost,
    });
    assert.equal(acceptedLoopback.status, 1, `${emulatorHost} passes the emulator guard then fails page-size validation before any query`);
    assert.match(acceptedLoopback.stderr, /pageSize must be an integer between 1 and 100/);
  }

  const conflictingModes = runReconciliationCli(["--dry-run", "--apply"], {});
  assert.equal(conflictingModes.status, 2);
  assert.match(conflictingModes.stderr, /Choose either --dry-run or --apply/);
});

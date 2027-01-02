/**
 * SAFETY-013: both appeal discovery and decisions use `appeal.decide`, not `incident.investigate`.
 *
 * `decideSafetyAppeal` previously authorized on `incident.investigate`, while its grant-matrix contract
 * reserves `appeal.decide` to `dispute_investigator`. After the decision gate was corrected, the queue
 * still used the incident capability, leaving the named decision-maker unable to load it and letting a
 * safety officer see actionable rows they could not decide. These callable regressions pin the role
 * boundary and the sensitive-read audit classification together.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";
import { buildEnforcementState } from "../../lib/enforcement.js";

const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid, adminRoles: roles } } });
const SAFETY = TOKEN("safety_1", ["safety_officer"]);
const INVESTIGATOR = TOKEN("investigator_1", ["dispute_investigator"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);
const AUDITOR = TOKEN("auditor_1", ["read_only_auditor"]);
const SUPER = TOKEN("super_1", ["super_admin"]);
const LEGACY = { auth: { uid: "legacy_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "legacy_1" } } };
const NOT_ADMIN = { auth: { uid: "worker_1", token: {} } };

/** The sanction an appeal is about, plus the appeal itself, both seeded in the fake store. */
function withCanonicalStates(seed) {
  const rows = seed.enforcement_records ?? {};
  const records = Object.entries(rows).map(([enforcementRef, data]) => ({ ...data, enforcementRef }));
  const uids = new Set(["worker-1", ...records.map(record => record.targetUid).filter(uid => typeof uid === "string")]);
  const states = Object.fromEntries([...uids].map(uid => [
    `users/${uid}/enforcement`,
    { current: buildEnforcementState(records.filter(record => record.targetUid === uid), uid, 1) },
  ]));
  return { ...seed, ...states };
}

function seeded(overrides = {}) {
  const now = Date.now();
  return withCanonicalStates({
    enforcement_records: {
      "SAFETY-1": {
        enforcementRef: "SPOOFED-REFERENCE",
        targetUid: "worker-1",
        action: "SUSPENSION",
        policyRef: "SAFETY_INCIDENT",
        evidenceRef: "inc-1",
        actorUid: "officer-1",       // the officer who ISSUED the sanction
        issuedAt: now - 86_400_000,
        expiresAt: now + 86_400_000,
        appealable: true,
        revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
        status: "ACTIVE",
      },
    },
    enforcement_appeals: {
      "APPEAL-1": {
        enforcementRef: "SAFETY-1",
        submittedBy: "worker-1",     // a different party; self-review is a separate rule
        submittedAt: now - 3_600_000,
        // Legacy pending shape: the core continues to treat a missing outcome as pending, while new
        // submissions now write explicit null. A string outcome is a decision; the deadline closes the window.
        deadline: now + 3_600_000,
      },
    },
    ...overrides,
  });
}

const DECISION = { appealRef: "APPEAL-1", outcome: "UPHELD", rationale: "The evidence supports the sanction that was imposed." };

async function decide(caller, data = DECISION, store = seeded()) {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore(store));
  return lib.decideSafetyAppeal.run(data, caller);
}

test("a dispute_investigator commits the appeal atomically without clearing an independent restriction", async () => {
  const initial = seeded({
    providers: { "worker-1": { isActivated: false } },
    worker_kyc: { "worker-1": { status: "APPROVED" } },
    worker_training: { "worker-1": { status: "COMPLETED" } },
  });
  const independentExpiresAt = Date.now() + 172_800_000;
  initial.enforcement_records["SAFETY-OTHER"] = {
    targetUid: "worker-1",
    action: "SUSPENSION",
    policyRef: "INDEPENDENT_SAFETY_CASE",
    actorUid: "another-officer",
    issuedAt: Date.now() - 60_000,
    expiresAt: independentExpiresAt,
    appealable: true,
    revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
  };
  const allInitialRecords = Object.entries(initial.enforcement_records)
    .map(([enforcementRef, data]) => ({ ...data, enforcementRef }));
  initial["users/worker-1/enforcement"].current =
    buildEnforcementState(allInitialRecords, "worker-1", 1);
  const store = new FakeFirestore(initial);
  let failAuditCommit = true;
  const runTransaction = store.runTransaction.bind(store);
  store.runTransaction = (callback, ...args) => runTransaction((transaction) => callback({
    ...transaction,
    set(ref, value, options) {
      if (failAuditCommit && ref.collectionPath === "admin_audit") {
        const set = ref.set.bind(ref);
        ref.set = async (...setArgs) => {
          if (failAuditCommit) throw new Error("injected safety appeal decision audit failure");
          return set(...setArgs);
        };
      }
      return transaction.set(ref, value, options);
    },
  }), ...args);

  const { lib } = await loadBackendWithFakeFirestore(store);
  const input = { ...DECISION, outcome: "OVERTURNED" };
  const originalExpiresAt = store.rows("enforcement_records").get("SAFETY-1").expiresAt;
  await assert.rejects(
    () => lib.decideSafetyAppeal.run(input, INVESTIGATOR),
    (error) => {
      assert.equal(error.code, "internal");
      assert.match(error.message, /could not confirm.*saved together/i);
      return true;
    },
  );
  const afterFailure = store.rows("enforcement_appeals").get("APPEAL-1");
  assert.equal("outcome" in afterFailure, false, "the failed transaction must leave the appeal pending");
  assert.equal(afterFailure.rationale, undefined);
  const recordAfterFailure = store.rows("enforcement_records").get("SAFETY-1");
  assert.equal(recordAfterFailure.expiresAt, originalExpiresAt, "the failed transaction must not lift the restriction");
  assert.equal(recordAfterFailure.liftedByAppeal, undefined);
  assert.equal(store.rows("enforcement_fences").size, 0, "the failed transaction must not advance the activation fence");
  assert.equal(store.rows("admin_audit").size, 0, "the failed transaction must not leave an audit-only row");

  failAuditCommit = false;
  const result = await lib.decideSafetyAppeal.run(input, INVESTIGATOR);
  assert.deepEqual(result, { appealRef: "APPEAL-1", outcome: "OVERTURNED", restrictionLifted: true });
  const decidedAppeal = store.rows("enforcement_appeals").get("APPEAL-1");
  assert.equal(decidedAppeal.outcome, "OVERTURNED");
  assert.equal(decidedAppeal.rationale, input.rationale);
  assert.equal(decidedAppeal.decidedBy, INVESTIGATOR.auth.uid);
  const liftedRecord = store.rows("enforcement_records").get("SAFETY-1");
  assert.equal(liftedRecord.expiresAt, originalExpiresAt, "overturning clears this record rather than rewriting its original term");
  assert.deepEqual(liftedRecord.revoked, []);
  assert.equal(liftedRecord.liftedByAppeal, "APPEAL-1");
  assert.equal(store.rows("users/worker-1/enforcement").get("current").restrictionUntil.accept_job.toMillis(), independentExpiresAt,
    "the aggregate keeps the independent overlapping restriction after one appeal is overturned");
  assert.equal(store.rows("enforcement_fences").get("worker-1").revision, 1,
    "the appeal lift and activation fence advance in one transaction");
  assert.equal(store.rows("admin_audit").size, 1);
  const [audit] = store.rows("admin_audit").values();
  assert.equal(audit.action, "SAFETY_APPEAL_DECIDE");
  assert.equal(audit.targetUid, "worker-1");
  assert.equal(audit.actor, INVESTIGATOR.auth.uid);
  assert.equal(audit.capability, "appeal.decide");
  assert.equal(audit.after.outcome, "OVERTURNED");
  const independent = store.rows("enforcement_records").get("SAFETY-OTHER");
  assert.equal(independent.expiresAt, independentExpiresAt, "overturning one appeal cannot shorten another restriction");
  assert.equal(independent.liftedByAppeal, undefined);
  assert.equal(store.rows("providers").get("worker-1").isActivated, false, "appeal lift does not auto-reactivate the worker");

  await assert.rejects(
    () => lib.setWorkerActivationStatus.run({
      userId: "worker-1", activate: true, reason: "A separate active restriction still applies to this worker.",
    }, SUPER),
    error => error.code === "failed-precondition" && /active account restriction/i.test(error.message),
  );
  assert.equal(store.rows("providers").get("worker-1").isActivated, false);
  assert.equal([...store.rows("admin_audit").values()].filter(row => row.action === "WORKER_ACTIVATE").length, 0);
  assert.equal(store.rows("notifications").size, 0);

  await assert.rejects(
    () => lib.decideSafetyAppeal.run(input, INVESTIGATOR),
    (error) => error.code === "failed-precondition",
  );
  assert.equal(store.rows("admin_audit").size, 1, "a duplicate decision must not create another audit row");
});

test("a safety_officer is REFUSED an appeal decision", async () => {
  // The regression. This caller previously succeeded because the gate asked for incident.investigate.
  await assert.rejects(
    () => decide(SAFETY),
    (error) => {
      const { code, message } = errorCodeAndDetails(error);
      assert.equal(code, "permission-denied");
      assert.match(message, /appeal\.decide/, "the refusal must name the capability the operator needs");
      return true;
    },
  );
});

test("a support officer cannot decide an appeal", async () => {
  await assert.rejects(() => decide(SUPPORT), (e) => errorCodeAndDetails(e).code === "permission-denied");
});

test("a read-only auditor cannot decide an appeal", async () => {
  await assert.rejects(() => decide(AUDITOR), (e) => errorCodeAndDetails(e).code === "permission-denied");
});

test("a non-administrator cannot decide an appeal", async () => {
  await assert.rejects(() => decide(NOT_ADMIN), (e) => errorCodeAndDetails(e).code === "permission-denied");
});

test("UPHELD is a denied appeal outcome and leaves the original restriction active", async () => {
  const store = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(store);
  const originalExpiresAt = store.rows("enforcement_records").get("SAFETY-1").expiresAt;
  const result = await lib.decideSafetyAppeal.run(DECISION, SUPER);
  assert.deepEqual(result, { appealRef: "APPEAL-1", outcome: "UPHELD", restrictionLifted: false });
  const appeal = store.rows("enforcement_appeals").get("APPEAL-1");
  assert.equal(appeal.outcome, "UPHELD");
  const record = store.rows("enforcement_records").get("SAFETY-1");
  assert.equal(record.expiresAt, originalExpiresAt, "denying the appeal cannot end the restriction early");
  assert.equal(record.liftedByAppeal, undefined);
});

test("REDUCED is refused without an approved reduced-expiry rule and leaves the appeal pending", async () => {
  const store = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(store);
  const originalAppeal = structuredClone(store.rows("enforcement_appeals").get("APPEAL-1"));
  const originalRecord = structuredClone(store.rows("enforcement_records").get("SAFETY-1"));
  const originalState = structuredClone(store.rows("users/worker-1/enforcement").get("current"));

  await assert.rejects(
    () => lib.decideSafetyAppeal.run({ ...DECISION, outcome: "REDUCED" }, INVESTIGATOR),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      assert.match(error.message, /approved reduced-expiry policy/i);
      assert.match(error.message, /No appeal outcome or restriction change was recorded/);
      return true;
    },
  );

  assert.deepEqual(store.rows("enforcement_appeals").get("APPEAL-1"), originalAppeal,
    "the appeal remains byte-for-byte pending rather than claiming a reduced decision");
  assert.deepEqual(store.rows("enforcement_records").get("SAFETY-1"), originalRecord,
    "the historical decision and its expiry/revocations are unchanged");
  assert.deepEqual(store.rows("users/worker-1/enforcement").get("current"), originalState,
    "the canonical aggregate and revision are unchanged");
  assert.equal(store.rows("enforcement_fences").size, 0, "a refused reduction must not advance the activation fence");
  assert.equal(store.rows("admin_audit").size, 0, "a refused reduction must not record a decision that did not happen");
});

test("a legacy admin token still passes the migration boundary", async () => {
  // The fallback must keep working until the migration completes; otherwise this hardening would be
  // the outage the design warns about.
  assert.equal(typeof (await decide(LEGACY)), "object");
});

test("a refusal writes nothing: the appeal is still PENDING afterwards", async () => {
  const store = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(store);
  await assert.rejects(() => lib.decideSafetyAppeal.run(DECISION, SAFETY));
  const after = store.collections.get("enforcement_appeals").get("APPEAL-1");
  assert.equal("outcome" in after, false, "a refused decision must not record an outcome");
});

test("the appeal queue and decision use the same grant-matrix capability", async () => {
  const investigatorSeed = seeded();
  investigatorSeed.enforcement_appeals["APPEAL-1"].outcome = null;
  const investigatorStore = new FakeFirestore(investigatorSeed);
  const { lib: investigatorLib } = await loadBackendWithFakeFirestore(investigatorStore);
  const queue = await investigatorLib.getSafetyAppealQueue.run({}, INVESTIGATOR);
  assert.equal(queue.rows.length, 1);
  assert.equal(queue.rows[0].appealRef, "APPEAL-1");
  assert.equal(queue.rows[0].actionable, true, "the queue's decision role can act on an eligible row");
  const grantedRead = [...investigatorStore.rows("sensitive_access_ledger").values()]
    .flatMap((ledger) => ledger.entries ?? [])
    .find((entry) => entry.recordType === "safety_appeal");
  assert.equal(grantedRead?.outcome, "GRANTED");
  assert.equal(grantedRead?.purposeRef, "safety_appeal_queue");

  const safetySeed = seeded();
  safetySeed.enforcement_appeals["APPEAL-1"].outcome = null;
  const safetyStore = new FakeFirestore(safetySeed);
  const { lib: safetyLib } = await loadBackendWithFakeFirestore(safetyStore);
  await assert.rejects(
    () => safetyLib.getSafetyAppealQueue.run({}, SAFETY),
    (error) => {
      const { code, message } = errorCodeAndDetails(error);
      assert.equal(code, "permission-denied");
      assert.match(message, /appeal\.decide/);
      return true;
    },
  );
  const deniedRead = [...safetyStore.rows("sensitive_access_ledger").values()]
    .flatMap((ledger) => ledger.entries ?? [])
    .find((entry) => entry.recordType === "safety_appeal");
  assert.equal(deniedRead?.outcome, "DENIED", "the refused queue read is attributed with the correct record type");
  assert.equal(deniedRead?.resultCount, 0);
});

test("newly filed appeals use explicit null and appear in the pending queue", async () => {
  const now = Date.now();
  const store = new FakeFirestore(withCanonicalStates({
    enforcement_records: {
      "SAFETY-NEW": {
        targetUid: "worker-1",
        action: "SUSPENSION",
        policyRef: "SAFETY_INCIDENT",
        evidenceRef: "incident-new",
        actorUid: "officer-original",
        issuedAt: now - 60_000,
        expiresAt: now + 86_400_000,
        appealable: true,
        revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
      },
    },
  }));
  const { lib } = await loadBackendWithFakeFirestore(store);
  const originalExpiresAt = store.rows("enforcement_records").get("SAFETY-NEW").expiresAt;
  const filed = await lib.appealSafetyDecision.run(
    { enforcementRef: "SAFETY-NEW", statement: "I have additional context for this incident." },
    { auth: { uid: "worker-1", token: {} } },
  );
  const persisted = store.collections.get("enforcement_appeals").get(filed.appealRef);
  assert.equal(persisted.outcome, null);
  assert.equal(store.rows("enforcement_records").get("SAFETY-NEW").expiresAt, originalExpiresAt, "pending appeal cannot change enforcement expiry");
  assert.equal(store.rows("enforcement_records").get("SAFETY-NEW").liftedByAppeal, undefined);

  const queue = await lib.getSafetyAppealQueue.run({}, INVESTIGATOR);
  assert.equal(queue.rows.length, 1);
  assert.equal(queue.rows[0].appealRef, filed.appealRef);
  assert.equal(queue.rows[0].decided, false);
});

test("appeal and audit commit atomically; an audit failure leaves the appeal retryable", async () => {
  const now = Date.now();
  const store = new FakeFirestore(withCanonicalStates({
    enforcement_records: {
      "SAFETY-ATOMIC": {
        targetUid: "worker-1",
        action: "SUSPENSION",
        policyRef: "SAFETY_INCIDENT",
        evidenceRef: "incident-atomic",
        actorUid: "officer-original",
        issuedAt: now - 60_000,
        expiresAt: now + 86_400_000,
        appealable: true,
        revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
      },
    },
  }));
  let failAuditCommit = true;
  const runTransaction = store.runTransaction.bind(store);
  store.runTransaction = (callback, ...args) => runTransaction((transaction) => callback({
    ...transaction,
    create(ref, value) {
      if (failAuditCommit && ref.collectionPath === "audit_logs") {
        const create = ref.create.bind(ref);
        ref.create = async (document) => {
          if (failAuditCommit) throw new Error("injected appeal audit write failure");
          return create(document);
        };
      }
      return transaction.create(ref, value);
    },
  }), ...args);

  const { lib } = await loadBackendWithFakeFirestore(store);
  const input = {
    enforcementRef: "SAFETY-ATOMIC",
    statement: "I have additional context for this incident.",
  };
  const caller = { auth: { uid: "worker-1", token: {} } };
  await assert.rejects(
    () => lib.appealSafetyDecision.run(input, caller),
    (error) => {
      assert.equal(error.code, "internal");
      assert.match(error.message, /could not confirm.*saved together/i);
      return true;
    },
  );
  assert.equal(store.rows("enforcement_appeals").size, 0, "the failed transaction must roll back the appeal");
  assert.equal(store.rows("audit_logs").size, 0, "the failed transaction must not leave an audit-only row");

  failAuditCommit = false;
  const filed = await lib.appealSafetyDecision.run(input, caller);
  assert.equal(filed.appealRef, "APL-SAFETY-ATOMIC");
  assert.equal(store.rows("enforcement_appeals").size, 1);
  assert.equal(store.rows("audit_logs").size, 1);
  const [audit] = store.rows("audit_logs").values();
  assert.equal(audit.appealRef, filed.appealRef);
  assert.equal(audit.action, "SAFETY_APPEAL_SUBMITTED");

  await assert.rejects(
    () => lib.appealSafetyDecision.run(input, caller),
    (error) => error.code === "already-exists",
  );
  assert.equal(store.rows("enforcement_appeals").size, 1, "a retry cannot replace the submitted statement");
  assert.equal(store.rows("audit_logs").size, 1, "a retry cannot duplicate the audit row");
});

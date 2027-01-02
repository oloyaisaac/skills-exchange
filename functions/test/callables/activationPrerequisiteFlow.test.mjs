import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { buildEnforcementState } from "../../lib/enforcement.js";
const VERIFIER = { auth: { uid: "verifier", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["verification_officer"] } } };
const SAFETY = { auth: { uid: "safety", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["safety_officer"] } } };
const REPORTER = { auth: { uid: "reporter", token: {} } };
const request = { userId: "worker", activate: true, reason: "KYC and training verified by the operator" };
async function fixture(options = {}) {
  const history = Object.entries(options.enforcement_records ?? {}).map(([enforcementRef, data]) => ({
    ...data,
    enforcementRef,
  }));
  const store = new FakeFirestore({ users: { worker: {} }, worker_kyc: { worker: { status: "APPROVED" } },
    worker_training: { worker: { status: "COMPLETED" } }, providers: { worker: { isActivated: false, name: "Worker" } },
    "users/worker/enforcement": { current: buildEnforcementState(history.filter(row => row.targetUid === "worker"), "worker", 1) },
    ...options });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return {
    store,
    activate: (data = request, context = VERIFIER) => lib.setWorkerActivationStatus.run(data, context),
    suspend: (data = { userId: "worker", activate: false, reason: "Safety review requires a temporary hold." }, context = SAFETY) =>
      lib.setWorkerActivationStatus.run(data, context),
    report: (data, context = REPORTER) => lib.reportIncident.run(data, context),
  };
}
function mutateBeforeCommit(store, change) {
  const run = store.runTransaction.bind(store);
  let injected = false;
  store.runTransaction = fn => run(async tx => {
    const result = await fn(tx);
    if (!injected) {
      injected = true;
      await change();
    }
    return result;
  });
  return () => injected;
}

test("FULL-055: activation rejects training revoked between prerequisite read and provider commit", async () => {
  const { store, activate } = await fixture();
  const injected = mutateBeforeCommit(store, () => store.collection("worker_training").doc("worker").update({ status: "IN_PROGRESS" }));
  await assert.rejects(activate(), e => e.code === "failed-precondition");
  assert.equal(injected(), true);
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("notifications").size, 0);
});

test("FULL-055: activation rejects KYC revoked between prerequisite read and provider commit", async () => {
  const { store, activate } = await fixture();
  const injected = mutateBeforeCommit(store, () => store.collection("worker_kyc").doc("worker").update({ status: "REJECTED" }));
  await assert.rejects(activate(), e => e.code === "failed-precondition");
  assert.equal(injected(), true);
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("notifications").size, 0);
});

test("FULL-055: account-deletion locks refuse worker activation", async () => {
  for (const status of ["PURGING", "PURGED"]) {
    const { store, activate } = await fixture({
      account_deletion_locks: { worker: { status, startedAt: Date.now() } },
    });
    await assert.rejects(
      activate(),
      error => error.code === "failed-precondition" && /being deleted or has been purged/i.test(error.message),
    );
    assert.equal(store.rows("providers").get("worker").isActivated, false);
    assert.equal(store.rows("admin_audit").size, 0);
    assert.equal(store.rows("notifications").size, 0);
    assert.equal(store.rows("enforcement_fences").size, 0);
  }
});

test("SAFETY-003 / INT-013: legacy hold markers block activation and cannot become empty canonical grants", async () => {
  const cases = [
    { label: "user suspended", users: { worker: { suspended: true } } },
    { label: "user malformed restriction", users: { worker: { isRestricted: "false" } } },
    { label: "provider suspended", providers: { worker: { isActivated: false, isSuspended: true } } },
    { label: "provider malformed restriction", providers: { worker: { isActivated: false, isRestricted: null } } },
  ];
  for (const scenario of cases) {
    const { label, ...state } = scenario;
    const { store, activate } = await fixture(state);
    const writesBefore = store.writes.length;
    await assert.rejects(activate(), error => error.code === "failed-precondition" && /retained account hold/i.test(error.message), label);
    assert.notEqual(store.rows("providers").get("worker").isActivated, true, `${label}: no grant`);
    assert.equal(store.rows("admin_audit").size, 0, `${label}: no activation audit`);
    assert.equal(store.rows("notifications").size, 0, `${label}: no activation notice`);
    assert.equal(store.rows("enforcement_records").size, 0, `${label}: no inferred canonical decision`);
    assert.equal(store.writes.length, writesBefore, `${label}: no protected write`);

    const initializationStore = new FakeFirestore({
      users: { worker: state.users?.worker ?? {} },
      providers: { worker: state.providers?.worker ?? {} },
    });
    const { lib: initializationLib } = await loadBackendWithFakeFirestore(initializationStore);
    const eventSnapshot = await initializationStore.collection("users").doc("worker").get();
    const initializationWritesBefore = initializationStore.writes.length;
    await initializationLib.initializeUserEnforcementState.run(eventSnapshot, { params: { uid: "worker" } });
    assert.equal(initializationStore.rows("users/worker/enforcement").has("current"), false,
      `${label}: profile creation must not materialize an unrestricted projection`);
    assert.equal(initializationStore.writes.length, initializationWritesBefore,
      `${label}: ambiguous legacy state stays review-only and causes no write`);
  }

  // A hold can be written after the Firestore onCreate event was captured. The initializer's current
  // transaction read must conflict/retry instead of trusting that stale event image.
  const racedStore = new FakeFirestore({ users: { worker: {} } });
  const { lib: racedLib } = await loadBackendWithFakeFirestore(racedStore);
  const staleEventSnapshot = await racedStore.collection("users").doc("worker").get();
  const injected = mutateBeforeCommit(racedStore, () => racedStore.collection("users").doc("worker")
    .update({ isSuspended: true }));
  await racedLib.initializeUserEnforcementState.run(staleEventSnapshot, { params: { uid: "worker" } });
  assert.equal(injected(), true);
  assert.equal(racedStore.rows("users").get("worker").isSuspended, true);
  assert.equal(racedStore.rows("users/worker/enforcement").has("current"), false,
    "a concurrent hold cannot be laundered into an empty canonical grant");

  const cleanStore = new FakeFirestore({ users: { clean_user: {} } });
  const { lib: cleanLib } = await loadBackendWithFakeFirestore(cleanStore);
  const cleanSnapshot = await cleanStore.collection("users").doc("clean_user").get();
  await cleanLib.initializeUserEnforcementState.run(cleanSnapshot, { params: { uid: "clean_user" } });
  assert.equal(cleanStore.rows("users/clean_user/enforcement").has("current"), true,
    "an unmarked new profile still receives its empty canonical state");
  assert.deepEqual(cleanStore.rows("users/clean_user/enforcement").get("current").permanentCapabilities, []);
});

test("SAFETY-003 / INT-013: a user-side legacy hold arriving during activation forces a safe retry", async () => {
  const { store, activate } = await fixture();
  const injected = mutateBeforeCommit(store, () => store.collection("users").doc("worker").update({ isRestricted: true }));

  await assert.rejects(activate(), error => error.code === "failed-precondition" && /retained account hold/i.test(error.message));
  assert.equal(injected(), true);
  assert.equal(store.rows("users").get("worker").isRestricted, true);
  assert.notEqual(store.rows("providers").get("worker").isActivated, true);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("notifications").size, 0);
  assert.equal(store.rows("enforcement_fences").size, 0);
  assert.equal(store.writes.length, 1, "only the independently injected hold is written");
});

test("FULL-055: an account-deletion lock created during activation forces a safe retry and refusal", async () => {
  const { store, activate } = await fixture();
  const injected = mutateBeforeCommit(store, () => store.collection("account_deletion_locks").doc("worker")
    .create({ status: "PURGING", startedAt: Date.now() }));

  await assert.rejects(
    activate(),
    error => error.code === "failed-precondition" && /being deleted or has been purged/i.test(error.message),
  );
  assert.equal(injected(), true);
  assert.equal(store.rows("account_deletion_locks").get("worker").status, "PURGING");
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("notifications").size, 0);
  assert.equal(store.rows("enforcement_fences").size, 0,
    "the activation retry may not leave a coordination marker or grant behind");
});

test("SAFETY-003 / INT-013: an administrative suspension fences a concurrent activation", async () => {
  const { store, activate, suspend } = await fixture();
  const injected = mutateBeforeCommit(store, () => suspend());

  await assert.rejects(
    activate(),
    error => error.code === "aborted" && /changed by someone else/i.test(error.message),
  );
  assert.equal(injected(), true);
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.equal(store.rows("enforcement_fences").get("worker").revision, 1,
    "the suspension and its fence token commit together");
  assert.equal([...store.rows("admin_audit").values()].filter(row => row.action === "WORKER_SUSPEND").length, 1);
  assert.equal([...store.rows("admin_audit").values()].filter(row => row.action === "WORKER_ACTIVATE").length, 0,
    "the stale activation may not commit an audit or grant");
  assert.deepEqual([...store.rows("notifications").values()].map(row => row.type), ["SUSPENDED"]);
});

test("SAFETY-003 / INT-013: overlapping restrictions and a pending appeal cannot authorize repeated activation", async () => {
  const now = Date.now();
  const { store, activate } = await fixture({
    enforcement_records: {
      "SAFETY-active": {
        targetUid: "worker", action: "SUSPENSION", policyRef: "SAFETY_INCIDENT",
        actorUid: "system:safety-intake", issuedAt: now - 1_000, expiresAt: now + 60_000,
        appealable: true, revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
      },
      "OTHER-active": {
        targetUid: "worker", action: "RESTRICTION", policyRef: "OTHER_POLICY",
        actorUid: "another-admin", issuedAt: now - 1_000, expiresAt: now + 120_000,
        appealable: true, revoked: ["post_job", "accept_job", "send_message", "submit_review"],
      },
    },
    enforcement_appeals: {
      "APPEAL-pending": {
        enforcementRef: "SAFETY-active", submittedBy: "worker", submittedAt: now - 500,
        deadline: now + 60_000, outcome: null,
      },
    },
  });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    await assert.rejects(activate(), error => error.code === "failed-precondition" && /active account restriction/i.test(error.message));
  }
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.equal(store.rows("enforcement_records").get("SAFETY-active").expiresAt, now + 60_000);
  assert.equal(store.rows("enforcement_records").get("OTHER-active").expiresAt, now + 120_000);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("notifications").size, 0);
  assert.equal(store.writes.length, 0, "retries must not create side effects or clear either restriction");

  const unavailable = await fixture();
  const run = unavailable.store.runTransaction.bind(unavailable.store);
  unavailable.store.runTransaction = callback => run(transaction => callback({
    ...transaction,
    get: async reference => {
      if (reference.collectionPath === "users/worker/enforcement" && reference.id === "current") {
        throw new Error("injected enforcement aggregate failure");
      }
      return transaction.get(reference);
    },
  }));
  await assert.rejects(
    unavailable.activate(),
    error => error.code === "internal" && error.details?.reason === "ACTIVATION_COMMIT_UNCONFIRMED",
  );
  assert.equal(unavailable.store.rows("providers").get("worker").isActivated, false);
  assert.equal(unavailable.store.rows("admin_audit").size, 0);
  assert.equal(unavailable.store.rows("notifications").size, 0);
  assert.equal(unavailable.store.rows("admin_audit_reconciliation").size, 1, "the failed read is visible for reconciliation");

  const intake = await fixture({
    jobs: { job_1: { postedByUid: REPORTER.auth.uid, assignedProviderUid: "worker", status: "IN_PROGRESS" } },
  });
  const filed = await intake.report({
    type: "assault_or_threat", severity: "HIGH",
    narrative: "The worker threatened me during the visit and would not leave when I asked.",
    subjectUid: "worker", jobId: "job_1",
  });
  assert.equal(filed.immediateAction, "FREEZE_ACCOUNT");
  assert.equal(intake.store.rows("providers").get("worker").isActivated, false);
  assert.equal(intake.store.rows("enforcement_records").size, 1);
  assert.equal(intake.store.rows("enforcement_fences").get("worker").revision, 1);
  await assert.rejects(
    intake.activate(),
    error => error.code === "failed-precondition" && /active account restriction/i.test(error.message),
  );
  assert.equal(intake.store.rows("providers").get("worker").isActivated, false);
});

test("SAFETY-003 / INT-013: missing or malformed canonical state refuses reactivation without writes", async () => {
  const path = "users/worker/enforcement/current";
  const cases = [
    {
      label: "missing projection",
      prepare: store => store.doc(path).delete(),
    },
    {
      label: "projection bound to another account",
      prepare: store => store.doc(path).set({
        schemaVersion: 1,
        targetUid: "different-worker",
        revision: 1,
        permanentCapabilities: [],
        restrictionUntil: {},
      }),
    },
    {
      label: "projection with malformed expiry",
      prepare: store => store.doc(path).set({
        schemaVersion: 1,
        targetUid: "worker",
        revision: 1,
        permanentCapabilities: [],
        restrictionUntil: { accept_job: "tomorrow" },
      }),
    },
  ];

  for (const scenario of cases) {
    const { store, activate } = await fixture();
    await scenario.prepare(store);
    const writesBeforeActivation = store.writes.length;

    await assert.rejects(
      activate(),
      error => error.code === "failed-precondition" && /restriction state could not be confirmed/i.test(error.message),
      scenario.label,
    );
    assert.equal(store.rows("providers").get("worker").isActivated, false, `${scenario.label}: no activation`);
    assert.equal(store.rows("admin_audit").size, 0, `${scenario.label}: no activation audit`);
    assert.equal(store.rows("notifications").size, 0, `${scenario.label}: no activation notification`);
    assert.equal(store.writes.length, writesBeforeActivation, `${scenario.label}: no protected write`);
  }
});

test("SAFETY-003 / INT-013: expiry permits only an explicit eligible activation, not automatic restoration", async () => {
  const now = Date.now();
  const { store, activate } = await fixture({
    enforcement_records: {
      "SAFETY-expired": {
        targetUid: "worker", action: "SUSPENSION", policyRef: "SAFETY_INCIDENT",
        actorUid: "system:safety-intake", issuedAt: now - 120_000, expiresAt: now - 60_000,
        appealable: true, revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
      },
    },
  });

  assert.equal(store.rows("providers").get("worker").isActivated, false, "expiry alone does not restore activation");
  assert.deepEqual(await activate(), { success: true, userId: "worker", isActivated: true });
  assert.equal(store.rows("providers").get("worker").isActivated, true, "only this explicit, authorized call activates");
  assert.equal(store.rows("enforcement_records").get("SAFETY-expired").expiresAt, now - 60_000, "historical evidence is preserved");
});

test("SAFETY-003 / INT-013: reportIncident fences an empty activation query when no provider exists", async () => {
  const { store, activate, report } = await fixture({
    providers: {},
    jobs: { job_1: { postedByUid: REPORTER.auth.uid, assignedProviderUid: "worker", status: "IN_PROGRESS" } },
  });
  let incident;
  const injected = mutateBeforeCommit(store, async () => {
    incident = await report({
      type: "assault_or_threat", severity: "HIGH",
      narrative: "The worker threatened me during the visit and would not leave when I asked.",
      subjectUid: "worker", jobId: "job_1",
    });
  });

  await assert.rejects(activate(), error => error.code === "failed-precondition" && /active account restriction/i.test(error.message));
  assert.equal(injected(), true);
  assert.equal(incident.immediateAction, "FREEZE_ACCOUNT");
  assert.equal(store.rows("enforcement_records").size, 1);
  assert.equal(store.rows("enforcement_fences").get("worker").revision, 1);
  assert.equal(store.rows("providers").has("worker"), false,
    "the retry must refuse before creating a provider projection for a restricted account");
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("notifications").size, 0);
});

test("FULL-055: audit failure cannot commit an activation before a later compensation", async () => {
  const { store, activate } = await fixture();
  const collection = store.collection.bind(store);
  let observedGrant = false;
  store.collection = path => {
    const col = collection(path);
    if (path !== "admin_audit") return col;
    return { doc: () => ({ id: "audit-failure", collectionPath: path,
      set: async () => { throw Error("audit unavailable"); } }) };
  };
  // Observe only after the transaction resolves/rejects: fake commit visibility is not real isolation.
  const run = store.runTransaction.bind(store);
  store.runTransaction = async fn => {
    try { return await run(fn); }
    finally { observedGrant ||= store.rows("providers").get("worker").isActivated === true; }
  };
  const before = structuredClone(store.rows("providers").get("worker"));
  await assert.rejects(activate(), e => e.code === "internal");
  assert.equal(observedGrant, false);
  const [marker] = store.rows("admin_audit_reconciliation").values();
  assert.equal(marker.compensationStatus, "not_required");
  assert.equal(marker.auditStatus, "UNCONFIRMED");
  assert.equal(marker.requiresManualReconciliation, true);
  assert.deepEqual(store.rows("providers").get("worker"), before);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("notifications").size, 0);
});

test("FULL-055: successful activation, audit and notification are staged in the same transaction", async () => {
  const { store, activate } = await fixture();
  const run = store.runTransaction.bind(store);
  const batches = [];
  store.runTransaction = fn => run(async tx => {
    const paths = [];
    const instrumented = { ...tx };
    for (const method of ["create", "set", "update"]) instrumented[method] = (ref, ...args) => { paths.push(ref.path ?? `${ref.collectionPath}/${ref.id}`); return tx[method](ref, ...args); };
    const result = await fn(instrumented); batches.push(paths); return result;
  });
  assert.deepEqual(await activate(), { success: true, userId: "worker", isActivated: true });
  assert.ok(batches.some(paths => paths.includes("providers/worker") && paths.some(p => p.startsWith("admin_audit/"))));
  assert.ok(batches.some(paths => paths.includes("providers/worker") && paths.some(p => p.startsWith("notifications/"))));
  const [audit] = store.rows("admin_audit").values();
  assert.equal(audit.actor, "verifier"); assert.equal(audit.targetUid, "worker");
  assert.equal(audit.action, "WORKER_ACTIVATE"); assert.equal(audit.reason, request.reason);
  assert.deepEqual(audit.before, { isActivated: false }); assert.deepEqual(audit.after, { isActivated: true });
});

test("FULL-055: current already-active retry is read-only, not a second grant/audit/notification", async () => {
  const { store, activate } = await fixture();
  await activate(); const writes = store.writes.length;
  assert.deepEqual(await activate(), { success: true, userId: "worker", isActivated: true });
  assert.equal(store.writes.length, writes);
  await store.collection("worker_training").doc("worker").update({ status: "IN_PROGRESS" });
  await assert.rejects(activate(), e => e.code === "failed-precondition");
});

test("FULL-055: concurrent provider change is not overwritten by activation transaction retry", async () => {
  const { store, activate } = await fixture();
  const injected = mutateBeforeCommit(store, () => store.collection("providers").doc("worker").update({ isActivated: false, decision: "new safety hold" }));
  await assert.rejects(activate(), e => e.code === "aborted");
  assert.equal(injected(), true);
  assert.equal(store.rows("providers").get("worker").decision, "new safety hold");
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.equal(store.rows("admin_audit").size, 0);
});

test("FULL-055: deleted or malformed prerequisites never activate", async () => {
  for (const [collection, value] of [["worker_training", undefined], ["worker_kyc", undefined], ["worker_training", { status: "completed" }], ["worker_kyc", { status: true }]]) {
    const { store, activate } = await fixture({ [collection]: value ? { worker: value } : {} });
    await assert.rejects(activate(), e => e.code === "failed-precondition");
    assert.equal(store.rows("providers").get("worker").isActivated, false);
    assert.equal(store.writes.length, 0);
  }
});

test("FULL-055: auth/capability refusals precede all business-state reads and writes", async () => {
  for (const context of [{}, { auth: { uid: "worker", token: {} } }, SAFETY]) {
    const { store, activate } = await fixture();
    await assert.rejects(activate(request, context), e => e.code === "permission-denied");
    assert.equal(store.writes.filter(w => ["providers", "worker_kyc", "worker_training", "notifications"].includes(w.collection)).length, 0);
    assert.equal(store.reads.some(r => r.doc?.startsWith("worker_training/")), false);
  }
});

test("FULL-055: transport-uncertain transaction response never claims rollback or definite no change", async () => {
  const { store, activate } = await fixture();
  const run = store.runTransaction.bind(store);
  let first = true;
  store.runTransaction = async fn => { const result = await run(fn); if (first) { first = false; throw Error("commit response lost"); } return result; };
  await assert.rejects(activate(), e => e.code === "internal" && /could not be confirmed/i.test(e.message) && !/undone|nothing.*changed/i.test(e.message));
  assert.equal(store.rows("providers").get("worker").isActivated, true);
  assert.equal(store.rows("admin_audit").size, 1);
  assert.equal([...store.rows("admin_audit_reconciliation").values()][0].auditStatus, "UNCONFIRMED");
  const writes = store.writes.length;
  await activate();
  assert.equal(store.writes.length, writes);
});

test("FULL-055: duplicate concurrent activation has one grant/audit, stale loser aborts", async () => {
  const { store, activate } = await fixture();
  const results = await Promise.allSettled([activate(), activate()]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.find(r => r.status === "rejected").reason.code, "aborted");
  assert.equal(store.rows("providers").get("worker").isActivated, true);
  assert.equal(store.rows("admin_audit").size, 1);
  assert.equal(store.rows("notifications").size, 1);
});

test("FULL-055: provider write failure cannot leave an orphan successful activation audit", async () => {
  const { store, activate } = await fixture();
  const collection = store.collection.bind(store);
  store.collection = path => {
    const col = collection(path);
    if (path !== "providers") return col;
    const doc = col.doc.bind(col);
    col.doc = id => { const ref = doc(id); ref.update = async () => { throw Error("provider unavailable"); }; return ref; };
    return col;
  };
  await assert.rejects(activate(), e => e.code === "internal");
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("notifications").size, 0);
});

test("FULL-055: notification reference allocation failure refuses before grant and safe retry persists all records", async () => {
  const { store, activate } = await fixture();
  const collection = store.collection.bind(store);
  store.collection = path => path === "notifications" ? { doc: () => { throw Error("notification unavailable"); } } : collection(path);
  await assert.rejects(activate(), e => e.code === "internal" && e.details?.reason === "ACTIVATION_COMMIT_UNCONFIRMED");
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("notifications").size, 0);
  store.collection = collection;
  await activate();
  assert.equal(store.rows("providers").get("worker").isActivated, true);
  assert.equal(store.rows("admin_audit").size, 1);
  assert.equal(store.rows("notifications").size, 1);
  const writes = store.writes.length;
  await activate();
  assert.equal(store.writes.length, writes);
});

test("FULL-055: strict target/decision schema rejects path and privilege injection before writes", async () => {
  const { store, activate } = await fixture();
  for (const payload of [null, [], "bad", { ...request, userId: 42 }, { ...request, userId: "../worker" },
    { ...request, userId: "worker/nested/other" }, { ...request, userId: "" }, { ...request, userId: "worker\n" },
    { ...request, userId: "a".repeat(129) }, { ...request, activate: "true" }, { ...request, status: "APPROVED" }]) {
    await assert.rejects(activate(payload), e => e.code === "invalid-argument");
  }
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});


test("FULL-055: Android checks the bound activation receipt and reports unknown rather than refused", () => {
  const root = new URL("../../../", import.meta.url);
  const service = readFileSync(new URL("app/src/main/java/com/example/data/remote/FirebaseService.kt", root), "utf8");
  const section = service.slice(service.indexOf("    suspend fun setWorkerActivationStatus("), service.indexOf("    suspend fun getReportsQueue("));
  assert.ok(section.includes('data["success"] == true && data["userId"] == userId && data["isActivated"] == activate'));
  assert.ok(section.includes("throw cancelled"));
  const ui = readFileSync(new URL("app/src/main/java/com/example/ui/components/AdminQueueSheet.kt", root), "utf8");
  assert.ok(ui.includes("if (activate && !canReviewVerification)"));
  assert.ok(ui.includes("else if (!activate && !canSuspendUser)"));
  assert.ok(ui.includes("The decision could not be confirmed. Check the worker state and audit before retrying."));
  assert.ok(!ui.includes("The decision was refused. Check your capability and retry."));
});

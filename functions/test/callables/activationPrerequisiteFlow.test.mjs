import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const VERIFIER = { auth: { uid: "verifier", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["verification_officer"] } } };
const SAFETY = { auth: { uid: "safety", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["safety_officer"] } } };
const request = { userId: "worker", activate: true, reason: "KYC and training verified by the operator" };
async function fixture(options = {}) {
  const store = new FakeFirestore({ users: { worker: {} }, worker_kyc: { worker: { status: "APPROVED" } },
    worker_training: { worker: { status: "COMPLETED" } }, providers: { worker: { isActivated: false, name: "Worker" } }, ...options });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, activate: (data = request, context = VERIFIER) => lib.setWorkerActivationStatus.run(data, context) };
}
function mutateBeforeCommit(store, change) {
  const run = store.runTransaction.bind(store);
  let injected = false;
  store.runTransaction = fn => run(async tx => {
    const result = await fn(tx);
    if (!injected) { injected = true; await change(); }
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

import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { buildEnforcementState } from "../../lib/enforcement.js";

const VERIFIER = { auth: { uid: "verifier", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["verification_officer"] } } };
const SAFETY = { auth: { uid: "safety", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["safety_officer"] } } };
const request = { userId: "worker", activate: true, reason: "KYC and training verified by the operator" };
async function fixture() {
  const store = new FakeFirestore({ providers: { worker: { isActivated: false, name: "Worker" } },
    "users/worker/enforcement": { current: buildEnforcementState([], "worker", 1) },
    worker_kyc: { worker: { status: "APPROVED" } }, worker_training: { worker: { status: "COMPLETED" } } });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, activate: (data = request, context = VERIFIER) => lib.setWorkerActivationStatus.run(data, context) };
}
const notes = store => [...store.rows("notifications")].filter(([, note]) => note.type === "ACTIVATED");

// These execute the real compiled callable. Fake rollback/conflict behavior does not prove real
// Firestore visibility/isolation; matching emulator cases remain a separate execution requirement.
test("FULL-055: in-app notification, grant and audit are staged in the same commit", async () => {
  const { store, activate } = await fixture();
  const run = store.runTransaction.bind(store);
  const batches = [];
  store.runTransaction = fn => run(async tx => {
    const paths = [];
    const instrumented = { ...tx };
    for (const method of ["create", "set", "update"]) instrumented[method] = (ref, ...args) => {
      paths.push(ref.path); return tx[method](ref, ...args);
    };
    const result = await fn(instrumented); batches.push(paths); return result;
  });
  await activate();
  assert.ok(batches.some(paths => paths.includes("providers/worker") &&
    paths.some(p => p.startsWith("admin_audit/")) && paths.some(p => p.startsWith("notifications/"))));
  const [[, note]] = notes(store);
  assert.equal(note.userId, "worker");
  assert.equal(note.read, false);
  assert.ok(note.createdAt);
  assert.match(note.message, /was activated/i);
  assert.doesNotMatch(note.message, /can now|delivered|received|push sent/i);
});

test("FULL-055: notification persistence failure commits neither grant nor audit, then a safe retry succeeds", async () => {
  const { store, activate } = await fixture();
  const collection = store.collection.bind(store);
  store.collection = path => {
    const col = collection(path);
    if (path !== "notifications") return col;
    const doc = col.doc.bind(col);
    col.doc = id => {
      const ref = doc(id);
      ref.create = ref.set = async () => { throw Error("notification persistence unavailable"); };
      return ref;
    };
    col.add = async () => { throw Error("notification persistence unavailable"); };
    return col;
  };
  const before = (await collection("providers").doc("worker").get()).updateTime;
  await assert.rejects(activate(), e => e.code === "internal" && /could not be confirmed/i.test(e.message));
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.ok((await collection("providers").doc("worker").get()).updateTime.isEqual(before));
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(notes(store).length, 0);
  const [marker] = store.rows("admin_audit_reconciliation").values();
  assert.equal(marker.auditStatus, "UNCONFIRMED");
  assert.equal(marker.compensationStatus, "not_required");
  store.collection = collection;
  await activate();
  assert.equal(store.rows("providers").get("worker").isActivated, true);
  assert.equal(store.rows("admin_audit").size, 1);
  assert.equal(notes(store).length, 1);
});

test("FULL-055: a lost commit response still leaves one durable notification and retry preserves read state", async () => {
  const { store, activate } = await fixture();
  const run = store.runTransaction.bind(store);
  let first = true;
  store.runTransaction = async fn => {
    const result = await run(fn);
    if (first) { first = false; throw Error("commit response lost"); }
    return result;
  };
  await assert.rejects(activate(), e => e.details?.reason === "ACTIVATION_COMMIT_UNCONFIRMED");
  assert.equal(store.rows("providers").get("worker").isActivated, true);
  assert.equal(store.rows("admin_audit").size, 1);
  assert.equal(notes(store).length, 1);
  const [[id]] = notes(store);
  await store.collection("notifications").doc(id).update({ read: true });
  const writes = store.writes.length;
  await activate();
  assert.equal(store.writes.length, writes);
  assert.equal(notes(store)[0][0], id);
  assert.equal(notes(store)[0][1].read, true);
});

test("FULL-055: transaction callback retry uses one notification identity and creates no orphan", async () => {
  const { store, activate } = await fixture();
  const run = store.runTransaction.bind(store);
  const stagedIds = [];
  let callbacks = 0;
  store.runTransaction = fn => run(async tx => {
    callbacks++;
    const instrumented = { ...tx };
    for (const method of ["create", "set"]) instrumented[method] = (ref, ...args) => {
      if (ref.collectionPath === "notifications") stagedIds.push(ref.id);
      return tx[method](ref, ...args);
    };
    const result = await fn(instrumented);
    if (callbacks === 1) await store.collection("worker_training").doc("worker").update({ reviewed: true });
    return result;
  });
  await activate();
  assert.equal(callbacks, 2);
  assert.equal(stagedIds.length, 2);
  assert.equal(new Set(stagedIds).size, 1);
  assert.equal(notes(store).length, 1);
  assert.equal(notes(store)[0][0], stagedIds[0]);
  assert.equal(store.rows("admin_audit").size, 1);
});

test("FULL-055: concurrent duplicate calls persist only the winning grant notification", async () => {
  const { store, activate } = await fixture();
  const outcomes = await Promise.allSettled([activate(), activate()]);
  assert.equal(outcomes.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(outcomes.find(r => r.status === "rejected").reason.code, "aborted");
  assert.equal(notes(store).length, 1);
  assert.equal(store.rows("admin_audit").size, 1);
  const writes = store.writes.length;
  await activate();
  assert.equal(store.writes.length, writes);
});

test("FULL-055: a later activation gets a new notification without resetting the earlier read receipt", async () => {
  const { store, activate } = await fixture();
  await activate();
  const [[oldId]] = notes(store);
  await store.collection("notifications").doc(oldId).update({ read: true });
  await activate({ ...request, activate: false, reason: "Temporary safety hold pending review" }, SAFETY);
  await activate();
  const current = notes(store);
  assert.equal(current.length, 2);
  assert.notEqual(current[1][0], oldId);
  assert.equal(store.rows("notifications").get(oldId).read, true);
  assert.equal(current[1][1].read, false);
  assert.equal([...store.rows("admin_audit").values()].filter(a => a.action === "WORKER_ACTIVATE").length, 2);
});

test("FULL-055: interruption before transaction commit leaves no notification and retry makes exactly one", async () => {
  const { store, activate } = await fixture();
  const run = store.runTransaction.bind(store);
  store.runTransaction = async fn => { throw Error("connection interrupted before commit"); };
  await assert.rejects(activate(), e => e.details?.reason === "ACTIVATION_COMMIT_UNCONFIRMED");
  assert.equal(store.rows("providers").get("worker").isActivated, false);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(notes(store).length, 0);
  store.runTransaction = run;
  await activate();
  assert.equal(notes(store).length, 1);
  assert.equal(store.rows("admin_audit").size, 1);
});

test("FULL-055: legacy active rows do not fabricate or backfill a notification on read-only retry", async () => {
  const { store, activate } = await fixture();
  await store.collection("providers").doc("worker").update({ isActivated: true });
  const writes = store.writes.length;
  assert.deepEqual(await activate(), { success: true, userId: "worker", isActivated: true });
  assert.equal(store.writes.length, writes);
  assert.equal(notes(store).length, 0);
  assert.equal(store.rows("admin_audit").size, 0);
});

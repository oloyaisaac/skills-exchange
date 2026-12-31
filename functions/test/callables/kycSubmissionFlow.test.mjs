import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const OWNER = { auth: { uid: "worker", token: {} } };
const payload = extra => ({ photos: ["users/worker/guarantors/kyc_test.jpg"], dateOfBirth: "1990-01-01", adultConfirmed: true, ...extra });
async function fixture(rows = {}, users = { worker: { fullName: "Test Worker" } }) {
  const store = new FakeFirestore({ users, worker_kyc: rows });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, lib, submit: (data = payload(), context = OWNER) => lib.submitWorkerKyc.run(data, context) };
}

test("FULL-036 production callable: auth is required before any read", async () => {
  const { store, submit } = await fixture();
  await assert.rejects(submit(payload(), {}), e => e.code === "unauthenticated");
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-036/FULL-054 production callable: initial receipt writes server-owned canonical queue fields and cannot activate", async () => {
  const { store, submit, lib } = await fixture();
  assert.deepEqual(await submit(), { success: true, status: "SUBMITTED", alreadySubmitted: false });
  const row = store.rows("worker_kyc").get("worker");
  assert.equal(row.workerId, "worker");
  assert.equal(row.status, "SUBMITTED");
  assert.equal(row.kycStatus, "SUBMITTED");
  assert.ok(row.submittedAt);
  assert.equal(typeof row.submissionTimestamp, "number");
  assert.equal(row.dateOfBirth, "1990-01-01");
  assert.equal(row.reviewedBy, undefined);
  assert.equal(store.rows("providers").size, 0);
  // Real operator queue query must discover this writer's status/submittedAt shape.
  const queue = await lib.getPendingVerificationQueue.run({}, { auth: { uid: "verifier", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["verification_officer"] } } });
  assert.ok(JSON.stringify(queue).includes("worker"));
});

test("FULL-036 production callable: exact lost-response retry is read-only", async () => {
  const { store, submit } = await fixture();
  await submit();
  const written = store.writes.length;
  const before = { ...store.rows("worker_kyc").get("worker") };
  assert.deepEqual(await submit(), { success: true, status: "SUBMITTED", alreadySubmitted: true });
  assert.equal(store.writes.length, written);
  assert.deepEqual(store.rows("worker_kyc").get("worker"), before);
});

test("FULL-036 production callable: changed retry and every reviewed/legacy state are not overwritten", async () => {
  const { store, submit } = await fixture();
  await submit();
  await assert.rejects(submit(payload({ dateOfBirth: "1991-01-01" })), e => e.code === "failed-precondition");
  for (const status of ["APPROVED", "REJECTED", "CHANGES_REQUIRED", "UNDER_REVIEW"]) {
    await store.collection("worker_kyc").doc("worker").update({ status, reviewedBy: "verifier" });
    const before = { ...store.rows("worker_kyc").get("worker") };
    await assert.rejects(submit(), e => e.code === "failed-precondition");
    assert.deepEqual(store.rows("worker_kyc").get("worker"), before);
  }
});

test("FULL-036 production callable: forged owner/review fields and invalid age/path are refused without writes", async () => {
  const { store, submit } = await fixture();
  for (const data of [null, [], payload({ status: "APPROVED" }), payload({ workerId: "victim" }),
    payload({ photos: ["users/victim/guarantors/a.jpg"] }), payload({ adultConfirmed: false }),
    payload({ dateOfBirth: "2015-01-01" })]) {
    await assert.rejects(submit(data), e => e.code === "invalid-argument");
  }
  assert.equal(store.writes.length, 0);
});

test("FULL-036 production callable: a missing account cannot create a KYC orphan", async () => {
  const { store, submit } = await fixture({}, {});
  await assert.rejects(submit(), e => e.code === "not-found");
  assert.equal(store.writes.length, 0);
});

test("FULL-036 production callable: concurrent identical submissions converge to one created record", async () => {
  const { store, submit } = await fixture();
  const results = await Promise.all([submit(), submit()]);
  assert.equal(results.filter(r => !r.alreadySubmitted).length, 1);
  assert.equal(store.rows("worker_kyc").size, 1);
  assert.equal(store.writes.filter(w => w.collection === "worker_kyc").length, 1);
});

test("FULL-036 production callable: conflicting concurrent evidence has one winner without silent replacement", async () => {
  const { store, submit } = await fixture();
  const results = await Promise.allSettled([submit(), submit(payload({ dateOfBirth: "1991-01-01" }))]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.find(r => r.status === "rejected").reason.code, "failed-precondition");
  assert.equal(store.rows("worker_kyc").size, 1);
});

test("FULL-036 production callable: transaction failure cannot return a successful receipt", async () => {
  const { store, submit } = await fixture();
  store.runTransaction = async () => { throw Error("database unavailable"); };
  await assert.rejects(submit(), /database unavailable/);
  assert.equal(store.rows("worker_kyc").size, 0);
});

test("FULL-036 production callable: interrupted commit leaves no successful submission", async () => {
  const { store, submit } = await fixture();
  const collection = store.collection.bind(store);
  store.collection = path => {
    const ref = collection(path);
    if (path === "worker_kyc") {
      const doc = ref.doc.bind(ref);
      ref.doc = id => { const row = doc(id); row.create = async () => { throw Error("commit interrupted"); }; return row; };
    }
    return ref;
  };
  await assert.rejects(submit(), /commit interrupted/);
  assert.equal(store.rows("worker_kyc").size, 0);
});

test("FULL-036 production callable: review winning the initial-create race is preserved", async () => {
  const { store, submit } = await fixture();
  const run = store.runTransaction.bind(store);
  let first = true;
  store.runTransaction = async fn => run(async tx => {
    const result = await fn(tx);
    if (first) {
      first = false;
      await store.collection("worker_kyc").doc("worker").set({ workerId: "worker", status: "APPROVED", reviewedBy: "verifier" });
    }
    return result;
  });
  await assert.rejects(submit(), e => e.code === "failed-precondition");
  assert.deepEqual(store.rows("worker_kyc").get("worker"), { workerId: "worker", status: "APPROVED", reviewedBy: "verifier" });
});

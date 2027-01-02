import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const AUTH = { auth: { uid: "owner_1", token: {} } };
const request = (extra = {}) => ({ requestId: "req", uid: "owner_1", status: "VERIFIED", verifiedBy: "officer", verifiedAt: 100,
  requestedAt: 10, dueAt: 9999999999999, deliveryRef: "", deliveredAt: 0, reason: "COPY_OF_MY_DATA", ...extra });
async function fixture(extra = {}, req = request()) {
  const store = new FakeFirestore({ users: { owner_1: { fullName: "Own Person" } }, data_access_requests: { req }, ...extra });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, lib, produce: (data = { requestId: "req" }, context = AUTH) => lib.exportMyData.run(data, context),
    ack: (deliveryRef, context = AUTH) => lib.getMyDataAccessRequest.run({ requestId: "req", action: "ACKNOWLEDGE_EXPORT", deliveryRef }, context) };
}

test("FULL-042/043 callable: authentication and owner verification precede private data reads", async () => {
  const { store, produce } = await fixture();
  await assert.rejects(produce({ requestId: "req" }, {}), e => e.code === "unauthenticated");
  assert.equal(store.reads.length, 0);
  await assert.rejects(produce({ requestId: "req" }, { auth: { uid: "other" } }), e => e.code === "not-found");
  assert.ok(store.reads.every(r => r.doc === "data_access_requests/req"));
  assert.equal(store.writes.length, 0);
});

test("FULL-042/043 callable: pending, closed and malformed/self-verification records cannot prepare exports", async () => {
  for (const change of [{ status: "RECEIVED" }, { status: "CANCELLED" }, { status: "DELIVERED" }, { status: "REFUSED" },
    { verifiedBy: "owner_1" }, { verifiedBy: "" }, { verifiedAt: 0 }, { verifiedAt: "100" }]) {
    const { store, produce } = await fixture({}, request(change));
    await assert.rejects(produce(), e => e.code === "failed-precondition");
    assert.ok(store.reads.every(r => r.doc === "data_access_requests/req"));
    assert.equal(store.writes.length, 0);
  }
});

test("FULL-042/043 callable: invalid path references are rejected before any database read", async () => {
  const { store, produce, lib } = await fixture();
  for (const requestId of ["bad/id", "..", "a".repeat(129), "bad\u0000id"]) {
    await assert.rejects(produce({ requestId }), e => e.code === "invalid-argument");
    await assert.rejects(lib.getMyDataAccessRequest.run({ requestId }, AUTH), e => e.code === "invalid-argument");
  }
  assert.equal(store.reads.length, 0);
});

test("FULL-042/043 callable: preparation is audited but never claims response delivery or full account coverage", async () => {
  const { store, produce } = await fixture();
  const out = await produce();
  assert.equal(out.data.profile.fullName, "Own Person");
  assert.equal(out.data.manifest.requiresOperatorReview, true);
  assert.equal(out.data.retention.approvalStatus, "REQUIRES_LEGAL_REVIEW");
  assert.equal(out.slaDueAt, 9999999999999, "preserve original statutory deadline, not generation plus thirty days");
  assert.match(out.receipt.deliveryRef, /^export_[0-9a-f]{64}$/);
  assert.equal(out.receipt.acknowledgementRequired, true);
  const saved = store.rows("data_access_requests").get("req");
  assert.equal(saved.status, "VERIFIED");
  assert.equal(saved.deliveredAt, 0);
  assert.equal(saved.preparedExport.deliveryRef, out.receipt.deliveryRef);
  assert.equal(store.rows("admin_audit").size, 1);
  assert.equal(JSON.stringify([...store.rows("admin_audit").values()]).includes("Own Person"), false);
});

test("FULL-043 callable: losing a response leaves the verified request retryable with the exact same audited receipt", async () => {
  const { store, produce } = await fixture();
  const lost = await produce(); const writes = store.writes.length;
  const retry = await produce();
  assert.deepEqual(retry, lost);
  assert.equal(store.writes.length, writes);
  assert.equal(store.rows("admin_audit").size, 1);
});

test("FULL-043 callable: explicit acknowledgement is owner-bound, idempotent, and closes further preparation", async () => {
  const { store, produce, ack } = await fixture();
  const out = await produce();
  await assert.rejects(ack(out.receipt.deliveryRef, { auth: { uid: "other" } }), e => e.code === "not-found");
  assert.equal(store.rows("data_access_requests").get("req").status, "VERIFIED");
  const first = await ack(out.receipt.deliveryRef); const writes = store.writes.length;
  assert.equal(first.status, "DELIVERED");
  assert.deepEqual(await ack(out.receipt.deliveryRef), first);
  assert.equal(store.writes.length, writes);
  assert.equal(store.rows("admin_audit").size, 2);
  await assert.rejects(produce(), e => e.code === "failed-precondition");
});

test("FULL-043 callable: changed data produces a new audited receipt and an older acknowledgement cannot close it", async () => {
  const { store, produce, ack } = await fixture();
  const first = await produce();
  await store.collection("notifications").doc("new").set({ userId: "owner_1", body: "Changed since first generation" });
  const second = await produce();
  assert.notEqual(second.receipt.deliveryRef, first.receipt.deliveryRef);
  await assert.rejects(ack(first.receipt.deliveryRef), e => e.code === "failed-precondition");
  assert.equal(store.rows("data_access_requests").get("req").status, "VERIFIED");
  assert.equal((await ack(second.receipt.deliveryRef)).status, "DELIVERED");
  assert.equal(store.rows("admin_audit").size, 3);
});

test("FULL-043 callable: concurrent unchanged preparations converge under the fake's document-conflict retries", async () => {
  const { store, produce } = await fixture();
  const out = await Promise.all([produce(), produce()]);
  assert.deepEqual(out[0], out[1]);
  assert.equal(store.rows("admin_audit").size, 1);
  assert.equal(store.rows("data_access_requests").get("req").status, "VERIFIED");
});

test("FULL-043 callable: cancellation during collection is rechecked transactionally and cannot release a response", async () => {
  const { store, produce } = await fixture();
  const transaction = store.runTransaction.bind(store);
  store.runTransaction = async body => {
    await store.collection("data_access_requests").doc("req").update({ status: "CANCELLED" });
    return transaction(body);
  };
  await assert.rejects(produce(), e => e.code === "failed-precondition");
  assert.equal(store.rows("data_access_requests").get("req").preparedExport, undefined);
  assert.equal(store.rows("admin_audit").size, 0);
});

test("FULL-042 callable: revoked job membership during collection prevents nested-chat disclosure", async () => {
  const { store, produce } = await fixture({ jobs: { job: { postedByUid: "owner_1" } },
    "jobs/job/messages": { message: { senderId: "other", text: "thread" } } });
  const transaction = store.runTransaction.bind(store);
  store.runTransaction = async body => {
    await store.collection("jobs").doc("job").update({ postedByUid: "other" });
    return transaction(body);
  };
  await assert.rejects(produce(), e => e.code === "failed-precondition");
  assert.equal(store.rows("data_access_requests").get("req").preparedExport, undefined);
  assert.equal(store.rows("admin_audit").size, 0);
});

test("FULL-043 callable: failed mandatory preparation audit rolls back the receipt and permits recovery", async () => {
  const { store, produce } = await fixture();
  const collection = store.collection.bind(store);
  store.collection = path => {
    const ref = collection(path);
    if (path === "admin_audit") { const doc = ref.doc.bind(ref); ref.doc = id => { const row = doc(id); row.set = async () => { throw Error("injected audit commit failure"); }; return row; }; }
    return ref;
  };
  await assert.rejects(produce(), /injected audit commit failure/);
  assert.equal(store.rows("data_access_requests").get("req").preparedExport, undefined);
  assert.equal(store.rows("admin_audit").size, 0);
  store.collection = collection;
  assert.ok((await produce()).receipt.deliveryRef);
});

test("FULL-043 callable: failed acknowledgement audit cannot mark delivered and exact retry can recover", async () => {
  const { store, produce, ack } = await fixture();
  const out = await produce(); const collection = store.collection.bind(store);
  store.collection = path => {
    const ref = collection(path);
    if (path === "admin_audit") { const doc = ref.doc.bind(ref); ref.doc = id => { const row = doc(id); row.set = async () => { throw Error("injected acknowledgement commit failure"); }; return row; }; }
    return ref;
  };
  await assert.rejects(ack(out.receipt.deliveryRef), /injected acknowledgement commit failure/);
  assert.equal(store.rows("data_access_requests").get("req").status, "VERIFIED");
  assert.equal(store.rows("admin_audit").size, 1);
  store.collection = collection;
  assert.equal((await ack(out.receipt.deliveryRef)).status, "DELIVERED");
});

test("FULL-042/043 callable: oversized or unavailable data never emits partial success or a preparation audit", async () => {
  const { store, produce } = await fixture({ notifications: Object.fromEntries(Array.from({ length: 5001 }, (_, i) => [String(i), { userId: "owner_1" }])) });
  await assert.rejects(produce(), e => e.code === "resource-exhausted");
  assert.equal(store.rows("data_access_requests").get("req").status, "VERIFIED");
  assert.equal(store.rows("data_access_requests").get("req").preparedExport, undefined);
  assert.equal(store.rows("admin_audit").size, 0);
  const { store: offline, produce: retry } = await fixture();
  const collection = offline.collection.bind(offline);
  offline.collection = path => { if (path === "notifications") throw Error("unavailable export page"); return collection(path); };
  await assert.rejects(retry(), /unavailable export page/);
  assert.equal(offline.rows("data_access_requests").get("req").preparedExport, undefined);
});

test("FULL-043 callable: cancellation and malformed/unknown receipt actions cannot claim delivery", async () => {
  const { store, lib, produce, ack } = await fixture();
  const out = await produce();
  await assert.rejects(ack("not-a-receipt"), e => e.code === "invalid-argument");
  await assert.rejects(lib.getMyDataAccessRequest.run({ requestId: "req", action: "DELIVERED" }, AUTH), e => e.code === "invalid-argument");
  await assert.rejects(ack(`export_${"0".repeat(64)}`), e => e.code === "failed-precondition");
  await lib.getMyDataAccessRequest.run({ requestId: "req", action: "CANCEL" }, AUTH);
  await assert.rejects(ack(out.receipt.deliveryRef), e => e.code === "failed-precondition");
  assert.equal(store.rows("data_access_requests").get("req").status, "CANCELLED");
});

test("FULL-043 callable: same-day request retry cannot reset verification, deadline or a delivered receipt", async () => {
  const { store, lib } = await fixture();
  const input = { reason: "COPY_OF_MY_DATA" };
  const first = await lib.requestDataAccess.run(input, AUTH);
  await store.collection("data_access_requests").doc(first.requestId).update({ status: "DELIVERED", deliveryRef: "preserved-receipt", deliveredAt: 123 });
  const before = { ...store.rows("data_access_requests").get(first.requestId) };
  const retry = await lib.requestDataAccess.run(input, AUTH);
  assert.equal(retry.status, "DELIVERED");
  assert.equal(retry.dueAt, first.dueAt);
  assert.deepEqual(store.rows("data_access_requests").get(first.requestId), before);
  await assert.rejects(lib.requestDataAccess.run({ reason: "CHECK_WHAT_YOU_HOLD" }, AUTH), e => e.code === "failed-precondition");
  assert.deepEqual(store.rows("data_access_requests").get(first.requestId), before);
});

test("FULL-043 callable: operator verification audit is atomic and terminal requests cannot be reopened", async () => {
  const { store, lib, produce, ack } = await fixture({}, request({ status: "RECEIVED", verifiedBy: "", verifiedAt: 0 }));
  const officer = { auth: { uid: "officer_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["support_officer"] } } };
  const collection = store.collection.bind(store);
  store.collection = path => {
    const ref = collection(path);
    if (path === "admin_audit") { const doc = ref.doc.bind(ref); ref.doc = id => { const row = doc(id); row.set = async () => { throw Error("injected verify audit failure"); }; return row; }; }
    return ref;
  };
  const input = { requestId: "req", action: "VERIFY", method: "DOCUMENT_CHECK" };
  await assert.rejects(lib.decideDataAccessRequest.run(input, officer), /injected verify audit failure/);
  assert.equal(store.rows("data_access_requests").get("req").status, "RECEIVED");
  store.collection = collection;
  assert.equal((await lib.decideDataAccessRequest.run(input, officer)).status, "VERIFIED");
  const out = await produce(); await ack(out.receipt.deliveryRef);
  const before = { ...store.rows("data_access_requests").get("req") };
  await assert.rejects(lib.decideDataAccessRequest.run(input, officer), e => e.code === "failed-precondition");
  await assert.rejects(lib.decideDataAccessRequest.run({ requestId: "req", action: "REFUSE", reason: "A proper explanation that cannot replace a delivered receipt" }, officer), e => e.code === "failed-precondition");
  assert.deepEqual(store.rows("data_access_requests").get("req"), before);
});

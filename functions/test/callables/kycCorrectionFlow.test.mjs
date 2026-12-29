import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const OWNER = { auth: { uid: "worker", token: {} } };
const payload = extra => ({ photos: ["users/worker/guarantors/corrected.jpg"], dateOfBirth: "1990-01-01", adultConfirmed: true, ...extra });
async function fixture(extra = {}) {
  const original = { workerId: "worker", status: "CHANGES_REQUIRED", kycStatus: "SUBMITTED",
    photos: ["users/worker/guarantors/old.jpg"], dateOfBirth: "1990-01-01", adultConfirmed: true,
    reviewedBy: "verifier", reviewedAt: { seconds: 1700000000, nanoseconds: 123456789 }, reviewFeedback: "Replace the blurred photo", ...extra };
  const store = new FakeFirestore({ users: { worker: {} }, worker_kyc: { worker: original } });
  const { lib } = await loadBackendWithFakeFirestore(store);
  const state = () => lib.getMyKycSubmissionState.run({}, OWNER);
  const correct = (data, context = OWNER) => lib.resubmitWorkerKyc.run(data, context);
  return { store, lib, state, correct, original };
}

test("FULL-037: correction and state APIs require authentication before any read", async () => {
  const { store, lib, correct } = await fixture();
  await assert.rejects(correct(payload({ expectedRevision: "0:0" }), {}), e => e.code === "unauthenticated");
  await assert.rejects(lib.getMyKycSubmissionState.run({}, {}), e => e.code === "unauthenticated");
  assert.equal(store.reads.length, 0);
});

test("FULL-037: owner state returns an exact revision without identity evidence or arbitrary UID lookup", async () => {
  const { store, state, lib } = await fixture();
  const result = await state();
  assert.deepEqual(Object.keys(result).sort(), ["exists", "revision", "status"]);
  assert.equal(result.status, "CHANGES_REQUIRED");
  assert.match(result.revision, /^\d+:\d+$/);
  await assert.rejects(lib.getMyKycSubmissionState.run({ uid: "victim" }, OWNER), e => e.code === "invalid-argument");
  await store.collection("worker_kyc").doc("worker").delete();
  assert.deepEqual(await state(), { exists: false, status: null, revision: null });
});

test("FULL-037: current changes-required correction atomically preserves review history and returns to the real operator queue", async () => {
  const { store, lib, state, correct, original } = await fixture();
  const { revision } = await state();
  const result = await correct(payload({ expectedRevision: revision }));
  assert.equal(result.success, true);
  assert.equal(result.status, "SUBMITTED");
  const current = store.rows("worker_kyc").get("worker");
  assert.equal(current.status, "SUBMITTED");
  assert.equal(current.kycStatus, "SUBMITTED");
  assert.equal(current.reviewedBy, undefined);
  assert.equal(current.reviewFeedback, undefined);
  assert.deepEqual(current.photos, payload().photos);
  assert.equal(store.rows("providers").size, 0);
  const history = Object.values(store.rows("worker_kyc").get("worker").correctionReceipts ?? {});
  assert.equal(history.length, 1);
  assert.equal(history[0].previousReview.reviewedBy, original.reviewedBy);
  assert.equal(history[0].previousReview.reviewFeedback, original.reviewFeedback);
  assert.deepEqual(history[0].previousReview.reviewedAt, original.reviewedAt);
  assert.equal(history[0].photos, undefined);
  assert.equal(history[0].dateOfBirth, undefined);
  const queue = await lib.getPendingVerificationQueue.run({}, { auth: { uid: "verifier", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["verification_officer"] } } });
  assert.ok(JSON.stringify(queue).includes("worker"));
});

test("FULL-037: exact lost-response retry is read-only and cannot replace evidence", async () => {
  const { store, state, correct } = await fixture();
  const request = payload({ expectedRevision: (await state()).revision });
  await correct(request);
  const written = store.writes.length;
  const retry = await correct(request);
  assert.equal(retry.alreadySubmitted, true);
  assert.equal(store.writes.length, written);
  await assert.rejects(correct({ ...request, dateOfBirth: "1991-01-01" }), e => e.code === "failed-precondition");
  assert.equal(store.writes.length, written);
});

test("FULL-037: a reviewed-since-retry receipt never reports the old submitted state as current", async () => {
  const { store, state, correct } = await fixture();
  const request = payload({ expectedRevision: (await state()).revision });
  await correct(request);
  await store.collection("worker_kyc").doc("worker").update({ status: "APPROVED" });
  await assert.rejects(correct(request), e => e.code === "failed-precondition");
  assert.equal(store.rows("worker_kyc").get("worker").status, "APPROVED");
});

test("FULL-037: stale revision, closed states and foreign owner cannot be overwritten", async () => {
  const { store, state, correct } = await fixture();
  const revision = (await state()).revision;
  await store.collection("worker_kyc").doc("worker").update({ reviewFeedback: "A newer review" });
  await assert.rejects(correct(payload({ expectedRevision: revision })), e => e.code === "failed-precondition");
  for (const status of ["APPROVED", "REJECTED", "UNDER_REVIEW", "SUBMITTED"]) {
    await store.collection("worker_kyc").doc("worker").update({ status });
    await assert.rejects(correct(payload({ expectedRevision: (await state()).revision })), e => e.code === "failed-precondition");
  }
  await store.collection("worker_kyc").doc("worker").update({ status: "CHANGES_REQUIRED", workerId: "victim" });
  await assert.rejects(correct(payload({ expectedRevision: (await state()).revision })), e => e.code === "failed-precondition");
  assert.equal(Object.keys(store.rows("worker_kyc").get("worker").correctionReceipts ?? {}).length, 0);
});

test("FULL-037: correction rejects schema/age/private-path injection before writing", async () => {
  const { store, state, correct } = await fixture();
  const revision = (await state()).revision;
  for (const extra of [{ expectedRevision: "bad" }, { expectedRevision: 1 }, { status: "APPROVED" },
    { reviewedBy: "attacker" }, { photos: ["users/victim/guarantors/id.jpg"] }, { adultConfirmed: false }, { dateOfBirth: "2015-01-01" }]) {
    await assert.rejects(correct(payload({ expectedRevision: revision, ...extra })), e => e.code === "invalid-argument");
  }
  assert.equal(store.writes.length, 0);
});

test("FULL-037: duplicate concurrency converges; conflicting corrections have one winner", async () => {
  const { store, state, correct } = await fixture();
  const request = payload({ expectedRevision: (await state()).revision });
  const results = await Promise.all([correct(request), correct(request)]);
  assert.equal(results.filter(r => !r.alreadySubmitted).length, 1);
  assert.equal(Object.keys(store.rows("worker_kyc").get("worker").correctionReceipts ?? {}).length, 1);
  await store.collection("worker_kyc").doc("worker").update({ status: "CHANGES_REQUIRED" });
  const next = payload({ expectedRevision: (await state()).revision });
  const race = await Promise.allSettled([correct(next), correct({ ...next, dateOfBirth: "1991-01-01" })]);
  assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(race.find(r => r.status === "rejected").reason.code, "failed-precondition");
  assert.equal(Object.keys(store.rows("worker_kyc").get("worker").correctionReceipts ?? {}).length, 2);
});

test("FULL-037: an interrupted history write cannot commit an evidence replacement", async () => {
  const { store, state, correct, original } = await fixture();
  const request = payload({ expectedRevision: (await state()).revision });
  // Receipt history and replacement are one document update in the same transaction.
  const collection = store.collection.bind(store);
  store.collection = path => {
    const ref = collection(path);
    if (path === "worker_kyc") {
      const doc = ref.doc.bind(ref);
      ref.doc = id => { const row = doc(id); row.update = async () => { throw Error("history unavailable"); }; return row; };
    }
    return ref;
  };
  await assert.rejects(correct(request), /history unavailable/);
  assert.deepEqual(store.rows("worker_kyc").get("worker"), original);
  assert.equal(Object.keys(store.rows("worker_kyc").get("worker").correctionReceipts ?? {}).length, 0);
});

test("FULL-037: a review racing the correction wins without overwritten decision", async () => {
  const { store, state, correct } = await fixture();
  const request = payload({ expectedRevision: (await state()).revision });
  const run = store.runTransaction.bind(store);
  let first = true;
  store.runTransaction = async fn => run(async tx => {
    const result = await fn(tx);
    if (first) { first = false; await store.collection("worker_kyc").doc("worker").update({ status: "REJECTED", reviewedBy: "other-reviewer" }); }
    return result;
  });
  await assert.rejects(correct(request), e => e.code === "failed-precondition");
  assert.equal(store.rows("worker_kyc").get("worker").status, "REJECTED");
  assert.equal(Object.keys(store.rows("worker_kyc").get("worker").correctionReceipts ?? {}).length, 0);
});


test("FULL-037: bounded or malformed history refuses replacement without dropping prior receipts", async () => {
  for (const history of ["invalid", [], Object.fromEntries(Array.from({length: 32}, (_, i) => [`receipt${i}`, { action: "prior" }]))]) {
    const { store, state, correct, original } = await fixture({ correctionReceipts: history });
    await assert.rejects(correct(payload({ expectedRevision: (await state()).revision })), e => e.code === "failed-precondition");
    assert.deepEqual(store.rows("worker_kyc").get("worker"), original);
    assert.equal(store.writes.length, 0);
  }
});

test("FULL-037: missing account or application cannot create a correction or orphan history", async () => {
  for (const path of ["users", "worker_kyc"]) {
    const { store, state, correct } = await fixture();
    const revision = (await state()).revision;
    await store.collection(path).doc("worker").delete();
    const writes = store.writes.length;
    await assert.rejects(correct(payload({ expectedRevision: revision })), e => e.code === "not-found");
    assert.equal(store.writes.length, writes);
  }
});

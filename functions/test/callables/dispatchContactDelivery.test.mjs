import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { encode } from "../../lib/matching/geohash.js";
import { attemptDocumentId } from "../../lib/matching/persistence.js";
import { blockIdFor } from "../../lib/blocking.js";
import { buildPending } from "../../lib/messaging/queue.js";
import { buildEnforcementState } from "../../lib/enforcement.js";

async function fixture({ delayed = false, prefs = {}, job = {}, blocks = {}, user = {}, kyc = { status: "APPROVED" } } = {}) {
  const now = Date.now();
  const attemptId = attemptDocumentId("job", 1);
  const pending = buildPending({ messageId: "jobalert_job_worker_1", notificationId: "jobalert_job_worker_1",
    jobId: "job", workerUid: "worker", attemptNumber: 1, recipientMasked: "2567*****001",
    body: "An opportunity is available. Open the app.", now: now - 95000 });
  const store = new FakeFirestore({
    jobs: { job: { postedByUid: "owner", status: "REQUESTED", dispatchEnabled: true,
      category: "Plumbing", latitude: 0.3476, longitude: 32.5825, createdAt: now - 1000, ...job } },
    providers: { worker: { isActivated: true, isAvailable: true,
      category: "Plumbing", latitude: 0.3477, longitude: 32.5826, lastLocationAt: now - 1000,
      geohash: encode({ lat: 0.3477, lng: 32.5826 }, 4) } },
    worker_kyc: kyc == null ? {} : { worker: kyc },
    users: { worker: { phoneNumber: "256700000001", notificationPrefs: prefs, ...user } },
    "users/worker/enforcement": { current: buildEnforcementState([], "worker", 1) },
    // Private pushes require a real registered device. Four-hour-old registration keeps the
    // uncertain-channel timing exercised below, without the removed profile-only bookkeeping.
    "users/worker/push_tokens": { device: {token:"fcm_worker_token_0123456789abcdefgh",notificationsAllowed:true,updatedAt:now-4*60*60*1000,createdAt:now-4*60*60*1000} },
    blocked_users: blocks,
    dispatch_attempts: delayed ? { [attemptId]: { jobId: "job", attemptNumber: 1, status: "ACTIVE",
      radiusKm: 5, candidateUids: ["worker"], createdAt: now - 1000, deadline: now + 25000 } } : {},
    sms_pending: delayed ? { [pending.id]: pending } : {},
  });
  const { lib, admin } = await loadBackendWithFakeFirestore(store);
  return { lib, admin, store, pending, attemptId };
}

async function transports(t, admin, { sms = false, afterPush } = {}) {
  const pushes = [], sends = [];
  const descriptor = Object.getOwnPropertyDescriptor(admin, "messaging");
  Object.defineProperty(admin, "messaging", { configurable: true, get: () => () => ({
    send: async message => { pushes.push(message); if (afterPush) await afterPush(); return "fake-fcm-id"; },
    sendEachForMulticast: async message => { pushes.push(message); if (afterPush) await afterPush(); return { successCount: 1, responses: [] }; },
  }) });
  t.after(() => { if (descriptor) Object.defineProperty(admin, "messaging", descriptor); else delete admin.messaging; });
  // In-memory transport only: no real FCM, UgaText, wallet or network operation.
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    sends.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ success: true, message_id: "fake-sms-id", status: "sent",
      mode: "sandbox", cost_ugx: 0 }), { status: 200 });
  });
  function env(key, value) {
    const before = process.env[key];
    process.env[key] = value;
    t.after(() => { if (before === undefined) delete process.env[key]; else process.env[key] = before; });
  }
  env("DISPATCH_ACCEPTANCE_WINDOW_MS", "");
  env("UGATEXT_CLIENT_ID", sms ? "test-client-only" : "");
  env("UGATEXT_CLIENT_SECRET", sms ? "test-only-not-a-real-secret" : "");
  env("UGATEXT_SENDER_ID", sms ? "Skills" : "");
  env("JOB_REFERENCE_SECRET", "test-only-reference-signing-secret");
  env("UGATEXT_WEBHOOK_SECRET", "test-only-reference-signing-secret");
  return { pushes, sends };
}

test("A1 production sweep: canonical KYC approves a normal provider row without a KYC mirror", async t => {
  const { lib, admin, store } = await fixture();
  assert.equal(store.rows("providers").get("worker").kycStatus, undefined);
  assert.equal(store.rows("worker_kyc").get("worker").status, "APPROVED");
  const { pushes, sends } = await transports(t, admin);
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].data.jobId, "job");
  assert.equal(sends.length, 0);
  assert.equal(store.rows("dispatch_attempts").size, 1);
});

test("A1 production discovery: canonical rejection beats stale provider and legacy approvals", async t => {
  const { lib, admin, store } = await fixture({ kyc: { status: "REJECTED", kycStatus: "APPROVED" } });
  await store.collection("providers").doc("worker").update({ kycStatus: "APPROVED" });
  const { pushes, sends } = await transports(t, admin);
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length, 0);
  assert.equal(sends.length, 0);
  assert.equal(store.rows("dispatch_attempts").size, 0);
});

test("A1 production discovery: missing canonical KYC fails closed", async t => {
  const { lib, admin, store } = await fixture({ kyc: null });
  await store.collection("providers").doc("worker").update({ kycStatus: "APPROVED" });
  const { pushes, sends } = await transports(t, admin);
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length, 0);
  assert.equal(sends.length, 0);
  assert.equal(store.rows("dispatch_attempts").size, 0);
});

test("A1 production discovery: canonical KYC lookup failure fails closed", async t => {
  const { lib, admin, store } = await fixture();
  const getAll = store.getAll.bind(store);
  store.getAll = async (...refs) => {
    if (refs.some(ref => ref.collectionPath === "worker_kyc")) throw Error("KYC lookup unavailable");
    return getAll(...refs);
  };
  const { pushes, sends } = await transports(t, admin);
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length, 0);
  assert.equal(sends.length, 0);
  assert.equal(store.rows("dispatch_attempts").size, 0);
});

test("FULL-025 production discovery: current user/provider legacy holds exclude candidates before an attempt", async () => {
  for (const scenario of [
    { user: { suspended: true } },
    { user: { isRestricted: "false" } },
    { provider: { isRestricted: true } },
    { provider: { isSuspended: null } },
  ]) {
    const { lib, store } = await fixture({ user: scenario.user ?? {} });
    if (scenario.provider) await store.collection("providers").doc("worker").update(scenario.provider);
    await lib.sweepDispatchWindows.run({});
    assert.equal(store.rows("dispatch_attempts").size, 0, "held candidates do not occupy a dispatch attempt");
  }
});

test("FULL-025 production discovery: active/missing/malformed canonical accept_job state excludes candidates", async t => {
  const now = Date.now();
  const active = { schemaVersion: 1, targetUid: "worker", revision: 2, permanentCapabilities: [],
    restrictionUntil: { accept_job: now + 60_000 } };
  const malformed = { schemaVersion: 1, targetUid: "someone-else", revision: 2,
    permanentCapabilities: [], restrictionUntil: {} };
  for (const state of [active, malformed, null]) {
    const { lib, store } = await fixture();
    const stateRef = store.doc("users/worker/enforcement/current");
    if (state === null) await stateRef.delete();
    else await stateRef.set(state);
    await lib.sweepDispatchWindows.run({});
    assert.equal(store.rows("dispatch_attempts").size, 0, `state ${JSON.stringify(state)} must fail closed`);
  }

  const expired = { ...active, restrictionUntil: { accept_job: now - 1000 } };
  const { lib, admin, store } = await fixture();
  await store.doc("users/worker/enforcement/current").set(expired);
  const { pushes, sends } = await transports(t, admin);
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length, 1, "an expired canonical restriction does not suppress a valid invitation");
  assert.equal(sends.length, 0);
  assert.equal(store.rows("dispatch_attempts").size, 1);
});

test("FULL-025 production discovery: user hold lookup failure fails closed", async () => {
  const { lib, store } = await fixture();
  const getAll = store.getAll.bind(store);
  store.getAll = async (...refs) => {
    if (refs.some(ref => ref.collectionPath === "users")) throw Error("user hold lookup unavailable");
    return getAll(...refs);
  };
  await lib.sweepDispatchWindows.run({});
  assert.equal(store.rows("dispatch_attempts").size, 0);
});

test("FULL-025 production discovery: canonical enforcement lookup failure fails closed", async () => {
  const { lib, store } = await fixture();
  const getAll = store.getAll.bind(store);
  store.getAll = async (...refs) => {
    if (refs.some(ref => ref.collectionPath === "users/worker/enforcement" && ref.id === "current")) {
      throw Error("canonical enforcement lookup unavailable");
    }
    return getAll(...refs);
  };
  await lib.sweepDispatchWindows.run({});
  assert.equal(store.rows("dispatch_attempts").size, 0);
});

test("FULL-025 production discovery: incoming block prevents attempts and opportunity delivery", async t => {
  const { lib, admin, store } = await fixture({ blocks: {
    [blockIdFor("worker", "owner")]: { blockerUid: "worker", blockedUid: "owner" },
  } });
  const { pushes, sends } = await transports(t, admin);
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length, 0);
  assert.equal(sends.length, 0);
  assert.equal(store.rows("dispatch_attempts").size, 0);
});

test("FULL-025 production push: block created after discovery suppresses final delivery", async t => {
  const { lib, admin, store } = await fixture();
  const { pushes } = await transports(t, admin);
  const collection = store.collection.bind(store);
  store.collection = path => {
    const ref = collection(path);
    if (path === "dispatch_attempts") {
      const doc = ref.doc.bind(ref);
      ref.doc = id => {
        const row = doc(id), set = row.set.bind(row);
        row.set = async (...args) => {
          const result = await set(...args);
          await collection("blocked_users").doc(blockIdFor("worker", "owner")).set({ blockerUid: "worker", blockedUid: "owner" });
          return result;
        };
        return row;
      };
    }
    return ref;
  };
  await lib.sweepDispatchWindows.run({});
  assert.equal(store.rows("dispatch_attempts").size, 1);
  assert.equal(pushes.length, 0);
});

test("A1 production delivery: KYC revoked after discovery blocks the final push boundary", async t => {
  const { lib, admin, store } = await fixture();
  const { pushes, sends } = await transports(t, admin);
  const collection = store.collection.bind(store);
  store.collection = path => {
    const ref = collection(path);
    if (path === "dispatch_attempts") {
      const doc = ref.doc.bind(ref);
      ref.doc = id => {
        const row = doc(id), set = row.set.bind(row);
        row.set = async (...args) => {
          const result = await set(...args);
          await collection("worker_kyc").doc("worker").update({ status: "REJECTED", kycStatus: "APPROVED" });
          return result;
        };
        return row;
      };
    }
    return ref;
  };
  await lib.sweepDispatchWindows.run({});
  assert.equal(store.rows("dispatch_attempts").size, 1, "discovery saw the initial approved KYC snapshot");
  assert.equal(pushes.length, 0, "the final transaction re-read the changed canonical decision");
  assert.equal(sends.length, 0);
});

test("FULL-025 production SMS: blocked queued worker is dropped without calling transport", async t => {
  const { lib, admin, store, pending } = await fixture({ delayed: true, job: { status: "POSTED" }, blocks: {
    [blockIdFor("worker", "owner")]: { blockerUid: "worker", blockedUid: "owner" },
  } });
  const { sends } = await transports(t, admin, { sms: true });
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 0);
  assert.equal(store.rows("sms_pending").get(pending.id).status, "dropped");
  assert.equal(store.rows("sms_pending").get(pending.id).droppedReason, "not_eligible");
});

test("FULL-025 production SMS: eligible live queued attempt reaches only the fake transport", async t => {
  const { lib, admin, store, pending } = await fixture({ delayed: true, job: { status: "POSTED" } });
  const { sends } = await transports(t, admin, { sms: true });
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 1);
  assert.equal(store.rows("sms_pending").get(pending.id).status, "sent");
});

test("FULL-052 production SMS: canonical REQUESTED job can deliver immediate fallback", async t => {
  const { lib, admin, store } = await fixture({ prefs: { pushEnabled: false } });
  const { sends, pushes } = await transports(t, admin, { sms: true });
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length, 0);
  assert.equal(sends.length, 1);
  assert.equal(store.rows("sms_messages").get("jobalert_job_worker_1").status, "sent");
});

test("FULL-052 production SMS: canonical QUOTED job can deliver a live queued attempt", async t => {
  const { lib, admin, store, pending } = await fixture({ delayed: true, job: { status: "QUOTED" } });
  const { sends } = await transports(t, admin, { sms: true });
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 1);
  assert.equal(store.rows("sms_pending").get(pending.id).status, "sent");
});

test("FULL-025 production SMS: block added while preparing immediate SMS suppresses transport", async t => {
  const { lib, admin, store } = await fixture({ prefs: { pushEnabled: false } });
  const { sends } = await transports(t, admin, { sms: true });
  const collection = store.collection.bind(store);
  store.collection = path => {
    const ref = collection(path);
    if (path === "opportunity_refs") {
      const doc = ref.doc.bind(ref);
      ref.doc = id => {
        const row = doc(id), set = row.set.bind(row);
        row.set = async (...args) => {
          const result = await set(...args);
          await collection("blocked_users").doc(blockIdFor("worker", "owner")).set({ blockerUid: "worker", blockedUid: "owner" });
          return result;
        };
        return row;
      };
    }
    return ref;
  };
  await lib.sweepDispatchWindows.run({});
  assert.equal(store.rows("opportunity_refs").size, 1);
  assert.equal(sends.length, 0);
});

test("FULL-025 production SMS: an expired acceptance attempt cannot be revived by a pending row", async t => {
  const { lib, admin, store, pending, attemptId } = await fixture({ delayed: true });
  const { sends } = await transports(t, admin, { sms: true });
  await store.collection("dispatch_attempts").doc(attemptId).update({ deadline: Date.now() - 1 });
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 0);
  assert.equal(store.rows("sms_pending").get(pending.id).droppedReason, "not_eligible");
});

test("FULL-025 production SMS: changed channel preferences suppress queued delivery", async t => {
  const { lib, admin, store, pending } = await fixture({ delayed: true });
  const { sends } = await transports(t, admin, { sms: true });
  await store.collection("users").doc("worker").update({ notificationPrefs: { smsEnabled: false } });
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 0);
  assert.equal(store.rows("sms_pending").get(pending.id).droppedReason, "not_eligible");
});

const VIRTUAL_NOW = Date.UTC(2026, 10, 24, 9);
const uncertainUser = () => ({ hasPushToken: true, lastAppOpenAt: Date.now() - 4 * 60 * 60 * 1000 });
const acceptWorker = lib => lib.acceptDispatch.run({ jobId: "job", attemptNumber: 1 }, { auth: { uid: "worker", token: {} } });

test("FULL-053 connected clock: default uncertain push falls back now and acceptance retains original deadline", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: VIRTUAL_NOW });
  const { lib, admin, store, attemptId } = await fixture({ user: uncertainUser() });
  const { pushes, sends } = await transports(t, admin, { sms: true });
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length, 1);
  assert.equal(sends.length, 1);
  assert.equal(store.rows("sms_pending").size, 0);
  assert.equal(store.rows("dispatch_attempts").get(attemptId).deadline.toMillis(), VIRTUAL_NOW + 25000);
  await lib.sweepDispatchWindows.run({}); // a repeat tick cannot re-send the same active offer
  assert.equal(sends.length, 1);
  t.mock.timers.tick(1000);
  await acceptWorker(lib);
  assert.equal(store.rows("jobs").get("job").assignedProviderUid, "worker");
  assert.equal(store.rows("dispatch_attempts").get(attemptId).deadline.toMillis(), VIRTUAL_NOW + 25000);
});

test("FULL-053 connected clock: a push taking the whole offer window suppresses SMS and acceptance", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: VIRTUAL_NOW });
  const { lib, admin, store } = await fixture({ user: uncertainUser() });
  const { sends } = await transports(t, admin, { sms: true, afterPush: async () => t.mock.timers.tick(25000) });
  await lib.sweepDispatchWindows.run({});
  assert.equal(sends.length, 0);
  assert.equal(store.rows("sms_pending").size, 0);
  await assert.rejects(acceptWorker(lib), e => e.code === "deadline-exceeded");
  assert.equal(store.rows("jobs").get("job").assignedProviderUid, undefined);
});

test("FULL-053 connected clock: decline recorded during push suppresses fallback", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: VIRTUAL_NOW });
  const { lib, admin, store, attemptId } = await fixture({ user: uncertainUser() });
  const { sends } = await transports(t, admin, { sms: true, afterPush: async () => {
    await store.collection("dispatch_attempts").doc(attemptId).update({ declinedUids: ["worker"] });
  } });
  await lib.sweepDispatchWindows.run({});
  assert.equal(sends.length, 0);
  assert.equal(store.rows("sms_pending").size, 0);
});

test("FULL-053 connected clock: consent revoked during push suppresses immediate fallback", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: VIRTUAL_NOW });
  const { lib, admin, store } = await fixture({ user: uncertainUser() });
  const { sends } = await transports(t, admin, { sms: true, afterPush: async () => {
    await store.collection("users").doc("worker").update({ notificationPrefs: { smsEnabled: false } });
  } });
  await lib.sweepDispatchWindows.run({});
  assert.equal(sends.length, 0);
  assert.equal(store.rows("sms_pending").size, 0);
});

test("FULL-053 connected clock: a longer configured offer queues, sweeps once, then accepts without deadline extension", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: VIRTUAL_NOW });
  const { lib, admin, store, attemptId } = await fixture({ user: uncertainUser() });
  const { pushes, sends } = await transports(t, admin, { sms: true });
  process.env.DISPATCH_ACCEPTANCE_WINDOW_MS = "180000";
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length, 1);
  assert.equal(sends.length, 0);
  assert.equal(store.rows("sms_pending").size, 1);
  const row = [...store.rows("sms_pending").values()][0];
  assert.equal(row.dueAt, VIRTUAL_NOW + 90000);
  assert.equal(row.attemptDeadline, VIRTUAL_NOW + 180000);
  t.mock.timers.tick(60000);
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 0);
  t.mock.timers.tick(60000);
  await store.collection("providers").doc("worker").update({ lastLocationAt: Date.now() });
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 1);
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 1);
  await acceptWorker(lib);
  assert.equal(store.rows("jobs").get("job").assignedProviderUid, "worker");
  assert.equal(store.rows("dispatch_attempts").get(attemptId).deadline.toMillis(), row.attemptDeadline);
});

test("FULL-053 connected clock: late queued sweep expires the pinned offer rather than reviving it", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: VIRTUAL_NOW });
  const { lib, admin, store } = await fixture({ user: uncertainUser() });
  const { sends } = await transports(t, admin, { sms: true });
  process.env.DISPATCH_ACCEPTANCE_WINDOW_MS = "180000";
  await lib.sweepDispatchWindows.run({});
  t.mock.timers.tick(180000);
  await store.collection("providers").doc("worker").update({ lastLocationAt: Date.now() });
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 0);
  assert.equal([...store.rows("sms_pending").values()][0].droppedReason, "window_elapsed");
  await assert.rejects(acceptWorker(lib), e => e.code === "deadline-exceeded");
});

test("FULL-053 connected clock: cancellation between enqueue and due sweep drops the offer", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: VIRTUAL_NOW });
  const { lib, admin, store } = await fixture({ user: uncertainUser() });
  const { sends } = await transports(t, admin, { sms: true });
  process.env.DISPATCH_ACCEPTANCE_WINDOW_MS = "180000";
  await lib.sweepDispatchWindows.run({});
  await store.collection("jobs").doc("job").update({ status: "CANCELLED" });
  t.mock.timers.tick(120000);
  await lib.sendPendingSms.run({});
  assert.equal(sends.length, 0);
  assert.equal([...store.rows("sms_pending").values()][0].droppedReason, "job_cancelled");
});

test("FULL-053 connected clock: uncertain SMS outcome never creates a new attempt or transfer key", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: VIRTUAL_NOW });
  const { lib, admin, store } = await fixture({ user: uncertainUser() });
  await transports(t, admin, { sms: true });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; throw Object.assign(Error("fake transport timeout"), { name: "TimeoutError" }); });
  await lib.sweepDispatchWindows.run({});
  await lib.sweepDispatchWindows.run({});
  assert.equal(calls, 1);
  assert.equal(store.rows("dispatch_attempts").size, 1);
  assert.equal(store.rows("sms_messages").size, 1);
  assert.notEqual(store.rows("sms_messages").get("jobalert_job_worker_1").status, "sent");
  assert.equal(store.rows("sms_messages").get("jobalert_job_worker_1").idempotencyKey, "jobalert_job_worker_1");
  assert.equal(store.rows("sms_pending").size, 0);
});


test("viewing this exact offer during push suppresses fallback without accepting the job", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: VIRTUAL_NOW });
  const {lib,admin,store}=await fixture();
  const {sends}=await transports(t,admin,{sms:true,afterPush:async()=>{
    await lib.recordOpportunityViewed.run({jobId:"job",attemptNumber:1},{auth:{uid:"worker",token:{}}});
  }});
  await lib.sweepDispatchWindows.run({});
  assert.equal(sends.length,0);
  assert.equal(store.rows("jobs").get("job").assignedProviderUid,undefined);
});
test("a recently registered device no longer receives SMS because profile flags are absent", async t => {
  const {lib,admin,store}=await fixture();
  await store.collection("users/worker/push_tokens").doc("device").update({updatedAt:Date.now()});
  const {sends,pushes}=await transports(t,admin,{sms:true});
  await lib.sweepDispatchWindows.run({});
  assert.equal(pushes.length,1);
  assert.equal(sends.length,0);
  assert.equal(store.rows("sms_pending").size,0);
});

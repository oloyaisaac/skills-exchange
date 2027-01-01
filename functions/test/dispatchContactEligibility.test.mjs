import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { blockIdFor } from "../lib/blocking.js";
import { attemptDocumentId } from "../lib/matching/persistence.js";
import { buildEnforcementState } from "../lib/enforcement.js";
import { dispatchContactAllowed, loadMutualBlockedUids, withDispatchContactPermission,
  MUTUAL_BLOCK_READ_LIMIT } from "../lib/matching/contactEligibility.js";
const NOW = 1800000000000;
const attemptId = attemptDocumentId("job", 1);
const canonicalState = (restrictionUntil = {}) => ({ schemaVersion: 1, targetUid: "worker", revision: 1,
  permanentCapabilities: [], restrictionUntil });
function fixture({ job = {}, worker = {}, userFields = {}, kyc = { status: "APPROVED" }, attempt = {}, prefs = {}, blocks = {} } = {}) {
  return new FakeFirestore({
    jobs: { job: { postedByUid: "owner", status: "REQUESTED", dispatchEnabled: true,
      category: "Plumbing", latitude: 0.3476, longitude: 32.5825, ...job } },
    providers: { worker: { isActivated: true, isAvailable: true,
      category: "Plumbing", latitude: 0.3477, longitude: 32.5826, lastLocationAt: NOW - 1000, ...worker } },
    worker_kyc: kyc == null ? {} : { worker: kyc },
    users: { worker: { notificationPrefs: prefs, ...userFields } },
    "users/worker/enforcement": { current: buildEnforcementState([], "worker", 1) },
    dispatch_attempts: { [attemptId]: { jobId: "job", attemptNumber: 1, status: "ACTIVE",
      radiusKm: 5, candidateUids: ["worker"], deadline: NOW + 25000, ...attempt } },
    blocked_users: blocks,
  });
}
const input = (extra = {}) => ({ jobId: "job", workerUid: "worker", attemptNumber: 1, channel: "push", now: NOW, ...extra });
async function delivered(store, extra = {}) {
  let calls = 0;
  const outcome = await withDispatchContactPermission(store, input(extra), async () => { calls++; return "fake provider accepted"; });
  return { calls, outcome };
}

test("FULL-025: discovery unions both block directions with a bounded read and deduplicates", async () => {
  const store = fixture({ blocks: {
    a: { blockerUid: "owner", blockedUid: "w1" }, b: { blockerUid: "w2", blockedUid: "owner" },
    c: { blockerUid: "w1", blockedUid: "owner" }, d: { blockerUid: "other", blockedUid: "unrelated" },
  } });
  assert.deepEqual((await loadMutualBlockedUids(store, "owner")).sort(), ["w1", "w2"]);
  const queries = store.reads.filter(r => r.collection === "blocked_users");
  assert.equal(queries.length, 2);
  assert.ok(queries.every(q => q.limit === MUTUAL_BLOCK_READ_LIMIT));
});

test("FULL-025: incomplete or malformed discovery block lists fail closed", async () => {
  const blocks = Object.fromEntries(Array.from({ length: MUTUAL_BLOCK_READ_LIMIT }, (_, i) =>
    [`b${i}`, { blockerUid: `w${i}`, blockedUid: "owner" }]));
  await assert.rejects(loadMutualBlockedUids(fixture({ blocks }), "owner"), /read ceiling/);
  await assert.rejects(loadMutualBlockedUids(fixture({ blocks: { bad: { blockerUid: "owner", blockedUid: "" } } }), "owner"), /Malformed/);
  await assert.rejects(loadMutualBlockedUids(fixture(), ""), /authoritative poster/);
});

test("FULL-025: coherent eligible push/SMS snapshots invoke the delivery callback once", async () => {
  for (const channel of ["push", "sms"]) {
    const { calls, outcome } = await delivered(fixture(), { channel });
    assert.equal(calls, 1);
    assert.deepEqual(outcome, { allowed: true, result: "fake provider accepted" });
  }
});

test("FULL-025: either block direction suppresses both channels before delivery", async () => {
  for (const [blockerUid, blockedUid] of [["owner", "worker"], ["worker", "owner"]]) {
    for (const channel of ["push", "sms"]) {
      const store = fixture({ blocks: { [blockIdFor(blockerUid, blockedUid)]: { blockerUid, blockedUid } } });
      assert.deepEqual(await delivered(store, { channel }), { calls: 0, outcome: { allowed: false } });
    }
  }
});

test("FULL-025: current worker status, skill, position and freshness gate contact", async () => {
  for (const worker of [{ isActivated: false }, { isAvailable: false },
    { suspended: true }, { isSuspended: true }, { isRestricted: true }, { suspended: null }, { busy: true }, { category: "Electrical" },
    { latitude: 1.3476 }, { latitude: null }, { lastLocationAt: NOW - 120001 }]) {
    assert.equal((await delivered(fixture({ worker }))).calls, 0, JSON.stringify(worker));
  }
});

test("FULL-025: user-side legacy holds suppress push and SMS before delivery", async () => {
  for (const userFields of [{ suspended: true }, { isSuspended: "false" }, { isRestricted: null }]) {
    for (const channel of ["push", "sms"]) {
      const { calls, outcome } = await delivered(fixture({ userFields }), { channel });
      assert.equal(calls, 0, `${channel}: ${JSON.stringify(userFields)}`);
      assert.deepEqual(outcome, { allowed: false });
    }
  }
});

test("canonical accept_job restrictions block both final contact channels; missing/malformed state fails closed", async () => {
  for (const channel of ["push", "sms"]) {
    const active = fixture();
    await active.doc("users/worker/enforcement/current").set(canonicalState({ accept_job: NOW + 1000 }));
    assert.deepEqual(await delivered(active, { channel }), { calls: 0, outcome: { allowed: false } });

    const missing = fixture();
    await missing.doc("users/worker/enforcement/current").delete();
    assert.deepEqual(await delivered(missing, { channel }), { calls: 0, outcome: { allowed: false } });

    const malformed = fixture();
    await malformed.doc("users/worker/enforcement/current").set(canonicalState({ accept_job: "later" }));
    assert.deepEqual(await delivered(malformed, { channel }), { calls: 0, outcome: { allowed: false } });

    const expired = fixture();
    await expired.doc("users/worker/enforcement/current").set(canonicalState({ accept_job: NOW - 1000 }));
    assert.deepEqual(await delivered(expired, { channel }), {
      calls: 1, outcome: { allowed: true, result: "fake provider accepted" },
    });
  }
});

test("A1: final contact uses canonical KYC, not an absent or stale provider mirror", async () => {
  const approvedWithoutMirror = await delivered(fixture({ worker: { kycStatus: "REJECTED" },
    kyc: { status: "APPROVED" } }));
  assert.equal(approvedWithoutMirror.calls, 1, "current canonical approval wins over a stale catalogue value");

  for (const kyc of [null, { status: "REJECTED", kycStatus: "APPROVED" }]) {
    const result = await delivered(fixture({ worker: { kycStatus: "APPROVED" }, kyc }));
    assert.equal(result.calls, 0, JSON.stringify(kyc));
    assert.deepEqual(result.outcome, { allowed: false });
  }
});

test("MATCH-003: a worker who starts a temporary pause after discovery is not contacted", async () => {
  for (const channel of ["push", "sms"]) {
    const { calls, outcome } = await delivered(fixture({ worker: { unavailableUntil: NOW + 60_000 } }), { channel });
    assert.equal(calls, 0);
    assert.deepEqual(outcome, { allowed: false });
  }
});

test("FULL-025: paused/closed/assigned/expired/unowned and non-opted-in jobs cannot notify", async () => {
  for (const job of [{ moneyMovementFrozen: true }, { timersSuspended: true }, { status: "CANCELLED" },
    { assignedProviderUid: "somebody" }, { assignedProviderId: "provider" }, { expiresAt: NOW },
    { expiresAt: "bad" }, { dispatchEnabled: false }, { postedByUid: null }, { postedByUid: "worker" }]) {
    assert.equal((await delivered(fixture({ job }))).calls, 0, JSON.stringify(job));
  }
});

test("FULL-025: uncontacted, declined, closed, malformed or expired attempts cannot notify", async () => {
  for (const attempt of [{ candidateUids: [] }, { candidateUids: null }, { declinedUids: ["worker"] },
    { declinedUids: {} }, { status: "FILLED" }, { deadline: NOW }, { deadline: null },
    { jobId: "other" }, { attemptNumber: 2 }, { radiusKm: 0 }, { radiusKm: "5" }]) {
    assert.equal((await delivered(fixture({ attempt }))).calls, 0, JSON.stringify(attempt));
  }
});

test("FULL-025: channel preferences are re-read and do not disable the other channel", async () => {
  assert.equal((await delivered(fixture({ prefs: { pushEnabled: false } }))).calls, 0);
  assert.equal((await delivered(fixture({ prefs: { smsEnabled: false } }), { channel: "sms" })).calls, 0);
  assert.equal((await delivered(fixture({ prefs: { smsEnabled: false } }), { channel: "push" })).calls, 1);
  for (const channel of ["push", "sms"]) assert.equal((await delivered(fixture({ prefs: { jobAlerts: false } }), { channel })).calls, 0);
});

test("FULL-025: a block or opt-out after discovery is observed again at the delivery boundary", async () => {
  const store = fixture();
  assert.equal(await dispatchContactAllowed(store, input()), true);
  await store.collection("blocked_users").doc(blockIdFor("worker", "owner")).set({ blockerUid: "worker", blockedUid: "owner" });
  assert.equal((await delivered(store)).calls, 0);
  await store.collection("blocked_users").doc(blockIdFor("worker", "owner")).delete();
  await store.collection("providers").doc("worker").update({ isAvailable: false });
  assert.equal((await delivered(store)).calls, 0);
});

test("FULL-025: database failures propagate without authorizing a send", async () => {
  const store = fixture();
  const collection = store.collection.bind(store);
  store.collection = path => { if (path === "blocked_users") throw Error("unavailable"); return collection(path); };
  let calls = 0;
  await assert.rejects(withDispatchContactPermission(store, input(), async () => { calls++; }), /unavailable/);
  assert.equal(calls, 0);
  await assert.rejects(loadMutualBlockedUids(store, "owner"), /unavailable/);

  const enforcementStore = fixture();
  const runTransaction = enforcementStore.runTransaction.bind(enforcementStore);
  enforcementStore.runTransaction = (callback, ...args) => runTransaction((transaction) => callback({
    ...transaction,
    get: async ref => {
      if (ref.collectionPath === "users/worker/enforcement" && ref.id === "current") {
        throw Error("enforcement lookup unavailable");
      }
      return transaction.get(ref);
    },
  }), ...args);
  calls = 0;
  await assert.rejects(withDispatchContactPermission(enforcementStore, input(), async () => { calls++; }), /enforcement lookup unavailable/);
  assert.equal(calls, 0, "an unreadable canonical state cannot authorize an external contact");
});

test("FULL-025: missing snapshots and invalid identities/attempts never authorize contact", async () => {
  for (const [collection, id] of [["jobs", "job"], ["providers", "worker"], ["dispatch_attempts", attemptId]]) {
    const store = fixture();
    await store.collection(collection).doc(id).delete();
    assert.equal((await delivered(store)).calls, 0);
  }
  for (const extra of [{ jobId: "jobs/job" }, { workerUid: "" }, { workerUid: "users/worker" }, { attemptNumber: 1.5 }]) {
    const store = fixture();
    assert.equal(await dispatchContactAllowed(store, input(extra)), false);
    assert.equal(store.reads.length, 0);
  }
});

test("FULL-025: delivery failure propagates; authorization is not delivery success", async () => {
  await assert.rejects(withDispatchContactPermission(fixture(), input(), async () => { throw Error("transport failed"); }), /transport failed/);
});

test("FULL-025: push, immediate SMS and delayed SMS adapters all invoke the final gate", () => {
  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const sections = [
    source.slice(source.indexOf("notifyCandidates: async (input)"), source.indexOf("async function sendJobAlertFallbackSms")),
    source.slice(source.indexOf("async function sendJobAlertFallbackSms"), source.indexOf("function readNotificationPrefs")),
    source.slice(source.indexOf("export const sendPendingSms ="), source.indexOf("async function workerAcknowledged")),
  ];
  for (const section of sections) assert.match(section, /withDispatchContactPermission\(db,/);
  assert.match(source, /loadBlockedUids:.*loadMutualBlockedUids\(db, posterUid\)/);
});

test("FULL-025: candidate discovery hydrates bounded user holds and canonical accept_job state", () => {
  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  assert.match(source, /db\.getAll\(\.\.\.snapshot\.docs\.map\(\(doc\) => db\.collection\("users"\)\.doc\(doc\.id\)\)\)/);
  assert.match(source, /db\.getAll\(\.\.\.snapshot\.docs\.map\(\(doc\) => enforcementStateDocument\(doc\.id\)\)\)/);
  assert.match(source, /suspended: hasLegacyEnforcementHold\(data\) \|\| legacyHoldByUid\.get\(doc\.id\) === true/);
  assert.match(source, /acceptJobRestricted: acceptJobRestrictedByUid\.get\(doc\.id\) !== false/);
});

test("FULL-025: a transaction retry re-evaluates revocation and never delivers inside its callback", async () => {
  for (const revoke of [false, true]) {
    const store = fixture();
    const run = store.runTransaction.bind(store);
    let inside = false, rounds = 0, sends = 0;
    store.runTransaction = async fn => run(async tx => {
      inside = true;
      const result = await fn(tx);
      rounds++;
      if (rounds === 1) await store.collection("users").doc("worker").update({ notificationPrefs: { pushEnabled: !revoke } });
      inside = false;
      return result;
    });
    const result = await withDispatchContactPermission(store, input(), async () => {
      assert.equal(inside, false);
      sends++;
    });
    assert.equal(rounds, 2);
    assert.equal(sends, revoke ? 0 : 1);
    assert.equal(result.allowed, !revoke);
  }
});

test("A1: transaction retry re-reads canonical KYC before a notification can send", async () => {
  const store = fixture();
  const run = store.runTransaction.bind(store);
  let rounds = 0, sends = 0;
  store.runTransaction = fn => run(async tx => {
    const result = await fn(tx);
    rounds++;
    if (rounds === 1) {
      await store.collection("worker_kyc").doc("worker").update({ status: "REJECTED", kycStatus: "APPROVED" });
    }
    return result;
  });
  const result = await withDispatchContactPermission(store, input(), async () => { sends++; });
  assert.equal(rounds, 2);
  assert.equal(sends, 0);
  assert.deepEqual(result, { allowed: false });
});

test("a canonical accept_job restriction committed during contact authorization forces a retry", async () => {
  const store = fixture();
  const run = store.runTransaction.bind(store);
  let rounds = 0, sends = 0;
  store.runTransaction = fn => run(async tx => {
    const result = await fn(tx);
    rounds++;
    if (rounds === 1) {
      await store.doc("users/worker/enforcement/current").set(canonicalState({ accept_job: NOW + 1000 }));
    }
    return result;
  });
  const result = await withDispatchContactPermission(store, input(), async () => { sends++; });
  assert.equal(rounds, 2);
  assert.equal(sends, 0);
  assert.deepEqual(result, { allowed: false });
});

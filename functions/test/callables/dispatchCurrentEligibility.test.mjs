import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { blockIdFor } from "../../lib/blocking.js";
import { attemptDocumentId } from "../../lib/matching/persistence.js";

async function fixture({ provider = {}, kyc = { status: "APPROVED" }, job = {}, missing = false, blockedBy = null, enforcementRecords = {} } = {}) {
  const now = Date.now();
  const attemptId = attemptDocumentId("job", 1);
  const store = new FakeFirestore({
    jobs: { job: { status: "REQUESTED", category: "Plumbing", dispatchEnabled: true,
      postedByUid: "owner", latitude: 0.3476, longitude: 32.5825, createdAt: now - 1000, ...job } },
    providers: missing ? {} : { worker: { isActivated: true, isAvailable: true, category: "Plumbing", skillsCsv: "plumbing", latitude: 0.3477, longitude: 32.5826, lastLocationAt: now - 1000, ...provider } },
    worker_kyc: kyc == null ? {} : { worker: kyc },
    blocked_users: blockedBy ? { [blockIdFor(blockedBy, blockedBy === "owner" ? "worker" : "owner")]: { blockerUid: blockedBy } } : {},
    dispatch_attempts: { [attemptId]: { jobId: "job", attemptNumber: 1, radiusKm: 5,
      candidateUids: ["worker"], status: "ACTIVE", deadline: now + 25000, createdAt: now } },
    enforcement_records: enforcementRecords,
  });
  const { lib } = await loadBackendWithFakeFirestore(store);
  const accept = (context = { auth: { uid: "worker", token: {} } }, payload = { jobId: "job", attemptNumber: 1, workerUid: "attacker" }) =>
    lib.acceptDispatch.run(payload, context);
  return { store, accept, attemptId };
}


  test(`FULL-025 real callable: missing provider refuses historical contact without mutation`, async () => {
    const f = await fixture({ missing: true });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    const job = (await f.store.collection("jobs").doc("job").get()).data();
    assert.equal(job.status, "REQUESTED");
    assert.equal(job.assignedProviderUid, undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test(`FULL-025 real callable: deactivated refuses historical contact without mutation`, async () => {
    const f = await fixture({ provider: { isActivated: false } });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    const job = (await f.store.collection("jobs").doc("job").get()).data();
    assert.equal(job.status, "REQUESTED");
    assert.equal(job.assignedProviderUid, undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test(`FULL-025 real callable: canonical rejected KYC beats a stale approved legacy alias`, async () => {
    const f = await fixture({ kyc: { status: "REJECTED", kycStatus: "APPROVED" },
      provider: { kycStatus: "APPROVED" } });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    const job = (await f.store.collection("jobs").doc("job").get()).data();
    assert.equal(job.status, "REQUESTED");
    assert.equal(job.assignedProviderUid, undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test(`FULL-025 real callable: missing canonical KYC refuses even with an approved provider mirror`, async () => {
    const f = await fixture({ kyc: null, provider: { kycStatus: "APPROVED" } });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  });

  test(`FULL-025 real callable: canonical approval works without a provider KYC mirror`, async () => {
    const f = await fixture();
    assert.equal((await f.store.collection("providers").doc("worker").get()).get("kycStatus"), undefined);
    assert.equal((await f.store.collection("worker_kyc").doc("worker").get()).get("status"), "APPROVED");
    assert.equal((await f.accept()).workerUid, "worker");
  });

  test(`FULL-025 real callable: opted out refuses historical contact without mutation`, async () => {
    const f = await fixture({ provider: { isAvailable: false } });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    const job = (await f.store.collection("jobs").doc("job").get()).data();
    assert.equal(job.status, "REQUESTED");
    assert.equal(job.assignedProviderUid, undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test(`FULL-025 real callable: suspended refuses historical contact without mutation`, async () => {
    const f = await fixture({ provider: { suspended: true } });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    const job = (await f.store.collection("jobs").doc("job").get()).data();
    assert.equal(job.status, "REQUESTED");
    assert.equal(job.assignedProviderUid, undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test("an active enforcement record blocks new accept_job even if the provider profile is active", async () => {
    const now = Date.now();
    const f = await fixture({
      enforcementRecords: {
        safety_freeze: {
          targetUid: "worker",
          action: "SUSPENSION",
          policyRef: "SAFETY_INCIDENT",
          actorUid: "system:safety-intake",
          issuedAt: now - 1_000,
          expiresAt: now + 60_000,
          appealable: true,
          revoked: ["accept_job"],
        },
      },
    });

    await assert.rejects(f.accept(), error => error.code === "failed-precondition");
    assert.equal((await f.store.collection("providers").doc("worker").get()).get("isActivated"), true);
    assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test("an expired enforcement record no longer blocks accept_job", async () => {
    const now = Date.now();
    const f = await fixture({
      enforcementRecords: {
        old_safety_freeze: {
          targetUid: "worker",
          action: "SUSPENSION",
          policyRef: "SAFETY_INCIDENT",
          actorUid: "system:safety-intake",
          issuedAt: now - 120_000,
          expiresAt: now - 60_000,
          appealable: true,
          revoked: ["accept_job"],
        },
      },
    });

    assert.equal((await f.accept()).workerUid, "worker");
    assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), "worker");
  });

  test(`FULL-025 real callable: legacy suspension refuses historical contact without mutation`, async () => {
    const f = await fixture({ provider: { isSuspended: true } });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    const job = (await f.store.collection("jobs").doc("job").get()).data();
    assert.equal(job.status, "REQUESTED");
    assert.equal(job.assignedProviderUid, undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test(`FULL-025 real callable: busy refuses historical contact without mutation`, async () => {
    const f = await fixture({ provider: { busy: true } });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    const job = (await f.store.collection("jobs").doc("job").get()).data();
    assert.equal(job.status, "REQUESTED");
    assert.equal(job.assignedProviderUid, undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test(`FULL-025 real callable: money frozen refuses historical contact without mutation`, async () => {
    const f = await fixture({ job: { moneyMovementFrozen: true } });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    const job = (await f.store.collection("jobs").doc("job").get()).data();
    assert.equal(job.status, "REQUESTED");
    assert.equal(job.assignedProviderUid, undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test(`FULL-025 real callable: timers suspended refuses historical contact without mutation`, async () => {
    const f = await fixture({ job: { timersSuspended: true } });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    const job = (await f.store.collection("jobs").doc("job").get()).data();
    assert.equal(job.status, "REQUESTED");
    assert.equal(job.assignedProviderUid, undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

test("FULL-025 real callable: approved contacted worker wins as auth identity and retry is read-only", async () => {
  const f = await fixture();
  const won = await f.accept();
  assert.equal(won.workerUid, "worker");
  const job = await f.store.collection("jobs").doc("job").get();
  assert.equal(job.get("assignedProviderUid"), "worker");
  assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "FILLED");
  await f.store.collection("providers").doc("worker").update({ isActivated: false });
  await f.store.collection("jobs").doc("job").update({ moneyMovementFrozen: true });
  const retry = await f.accept();
  assert.equal(retry.alreadyWon, true);
  assert.equal((await f.store.collection("jobs").doc("job").get()).get("moneyMovementFrozen"), true);
});

test("FULL-025 real callable: unauthenticated caller cannot accept", async () => {
  const f = await fixture();
  await assert.rejects(f.accept({}), e => e.code === "unauthenticated");
});

test("A1: KYC revoked between transaction read and assignment is rechecked before acceptance", async () => {
  const f = await fixture();
  const run = f.store.runTransaction.bind(f.store);
  let injected = false;
  f.store.runTransaction = fn => run(async tx => {
    const result = await fn(tx);
    if (!injected) {
      injected = true;
      await f.store.collection("worker_kyc").doc("worker").update({ status: "REJECTED", kycStatus: "APPROVED" });
    }
    return result;
  });
  await assert.rejects(f.accept(), error => error.code === "failed-precondition");
  assert.equal(injected, true);
  assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
});

test("FULL-025: current skill and radius, not historical contact, gate acceptance", async () => {
  for (const options of [
    { provider: { category: "Electrician", skillsCsv: "wiring" } },
    { provider: { latitude: 1.3476 } },
    { provider: { latitude: null } },
    { provider: { longitude: 181 } },
    { job: { latitude: null } },
    { job: { longitude: Infinity } },
    { provider: { lastLocationAt: Date.now() - 121000 } },
    { provider: { lastLocationAt: Date.now() + 60000 } },
  ]) {
    const f = await fixture(options);
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  }
});

test("FULL-025: either direction of block refuses acceptance without disclosing the blocker", async () => {
  const messages = [];
  for (const blockedBy of ["owner", "worker"]) {
    const f = await fixture({ blockedBy });
    await assert.rejects(f.accept(), e => { messages.push(e.message); return e.code === "failed-precondition"; });
    assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  }
  assert.equal(messages[0], messages[1]);
  assert.doesNotMatch(messages[0], /block|owner|worker/i);
});

test("FULL-025: revoked dispatch opt-in, missing poster and self-assignment fail closed", async () => {
  for (const job of [{ dispatchEnabled: false }, { postedByUid: null }, { postedByUid: "worker" }]) {
    const f = await fixture({ job });
    await assert.rejects(f.accept(), e => e.code === "failed-precondition");
    assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  }
});


test("FULL-025: acceptance rejects path injection and malformed identifiers before database access", async () => {
  const f = await fixture();
  const context = { auth: { uid: "worker", token: {} } };
  for (const jobId of [null, 1, {}, "", ".", "..", "jobs/job", "job\u0000", "a".repeat(1501), "é".repeat(751)]) {
    const readsBefore = f.store.reads.length;
    await assert.rejects(f.accept(context, { jobId, attemptNumber: 1 }), e => e.code === "invalid-argument");
    assert.equal(f.store.reads.length, readsBefore);
  }
});

test("FULL-025: acceptance attempts are safe integers, not coerced booleans or strings", async () => {
  const f = await fixture();
  const context = { auth: { uid: "worker", token: {} } };
  for (const attemptNumber of [null, "1", true, 0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const readsBefore = f.store.reads.length;
    await assert.rejects(f.accept(context, { jobId: "job", attemptNumber }), e => e.code === "invalid-argument");
    assert.equal(f.store.reads.length, readsBefore);
  }
});

test("FULL-025: failed block lookup is not treated as nobody blocked", async () => {
  const f = await fixture();
  const collection = f.store.collection.bind(f.store);
  f.store.collection = path => {
    if (path === "blocked_users") throw new Error("block lookup unavailable");
    return collection(path);
  };
  await assert.rejects(f.accept(), /block lookup unavailable/);
  assert.equal((await collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  assert.equal((await collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
});

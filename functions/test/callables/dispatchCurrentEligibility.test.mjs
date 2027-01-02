import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { blockIdFor } from "../../lib/blocking.js";
import { attemptDocumentId } from "../../lib/matching/persistence.js";
import { buildEnforcementState } from "../../lib/enforcement.js";

async function fixture({ provider = {}, user = {}, kyc = { status: "APPROVED" }, job = {}, missing = false, blockedBy = null, enforcementRecords = {} } = {}) {
  const now = Date.now();
  const attemptId = attemptDocumentId("job", 1);
  const history = Object.entries(enforcementRecords).map(([enforcementRef, data]) => ({ ...data, enforcementRef }));
  const store = new FakeFirestore({
    jobs: { job: { status: "REQUESTED", category: "Plumbing", dispatchEnabled: true,
      postedByUid: "owner", latitude: 0.3476, longitude: 32.5825, createdAt: now - 1000, ...job } },
    users: { worker: user },
    "users/worker/enforcement": { current: buildEnforcementState(history, "worker", 1) },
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
  return { store, lib, accept, attemptId };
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

  test("FULL-025: retained user/provider hold markers refuse dispatch assignment without mutation", async () => {
    for (const options of [
      { user: { suspended: true } },
      { user: { isRestricted: "false" } },
      { provider: { isSuspended: true } },
      { provider: { isRestricted: null } },
    ]) {
      const f = await fixture(options);
      const writesBefore = f.store.writes.length;
      await assert.rejects(f.accept(), error => error.code === "failed-precondition");
      assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
      assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
      assert.equal(f.store.writes.length, writesBefore, "a legacy hold never mutates the job or attempt");
    }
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
          revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
        },
      },
    });

    await assert.rejects(f.accept(), error => error.code === "failed-precondition");
    assert.equal((await f.store.collection("providers").doc("worker").get()).get("isActivated"), true);
    assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
    assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  });

  test("missing or malformed canonical state refuses dispatch assignment without mutation", async () => {
    const path = "users/worker/enforcement/current";
    for (const scenario of [
      { label: "missing projection", prepare: store => store.doc(path).delete() },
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
    ]) {
      const f = await fixture();
      await scenario.prepare(f.store);
      const writesBeforeAcceptance = f.store.writes.length;

      await assert.rejects(f.accept(), error => error.code === "failed-precondition", scenario.label);
      assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined,
        `${scenario.label}: no assignment`);
      assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE",
        `${scenario.label}: attempt remains open`);
      assert.equal(f.store.writes.length, writesBeforeAcceptance, `${scenario.label}: no protected write`);
    }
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
          revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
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

test("FULL-025: KYC and enforcement changes between transaction read and assignment are rechecked", async () => {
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

  // A separate transaction: an existing harmless record changes into a suspension after its query read.
  // The fake tracks query results as transaction reads, so the conflicting commit retries and sees the
  // now-active record rather than committing stale eligibility.
  const restriction = await fixture({ enforcementRecords: {
    "SAFETY-changing": {
      targetUid: "worker", action: "WARNING", policyRef: "SAFETY_INCIDENT",
      actorUid: "system:safety-intake", issuedAt: Date.now() - 1_000, appealable: true, revoked: [],
    },
  } });
  const runWithRestrictionRace = restriction.store.runTransaction.bind(restriction.store);
  let restrictionInjected = false;
  restriction.store.runTransaction = fn => runWithRestrictionRace(async tx => {
    const result = await fn(tx);
    if (!restrictionInjected) {
      restrictionInjected = true;
      await restriction.store.collection("enforcement_records").doc("SAFETY-changing").update({
        action: "SUSPENSION", expiresAt: Date.now() + 60_000,
        revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
      });
      const priorState = restriction.store.rows("users/worker/enforcement").get("current");
      const updatedHistory = [...restriction.store.rows("enforcement_records")]
        .map(([enforcementRef, data]) => ({ ...data, enforcementRef }));
      await restriction.store.collection("users/worker/enforcement").doc("current").set(
        buildEnforcementState(updatedHistory, "worker", priorState.revision + 1),
      );
    }
    return result;
  });
  await assert.rejects(restriction.accept(), error => error.code === "failed-precondition");
  assert.equal(restrictionInjected, true);
  assert.equal((await restriction.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  assert.equal((await restriction.store.collection("dispatch_attempts").doc(restriction.attemptId).get()).get("status"), "ACTIVE");
});

test("FULL-025: a user-side legacy hold arriving after discovery is rechecked before assignment", async () => {
  const f = await fixture();
  const run = f.store.runTransaction.bind(f.store);
  let injected = false;
  f.store.runTransaction = callback => run(async transaction => {
    const result = await callback(transaction);
    if (!injected) {
      injected = true;
      await f.store.collection("users").doc("worker").update({ suspended: true });
    }
    return result;
  });

  await assert.rejects(f.accept(), error => error.code === "failed-precondition");
  assert.equal(injected, true);
  assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  assert.equal(f.store.writes.length, 1, "only the independently injected hold write is committed");
});

test("SAFETY-003 / INT-013: incident-created restriction fences a dispatch acceptance", async () => {
  const f = await fixture();
  await f.store.collection("jobs").doc("safety-job").set({
    postedByUid: "owner", assignedProviderUid: "worker", status: "IN_PROGRESS",
  });
  const run = f.store.runTransaction.bind(f.store);
  let injected = false;
  f.store.runTransaction = callback => run(async transaction => {
    const result = await callback(transaction);
    if (!injected) {
      injected = true;
      await f.lib.reportIncident.run({
        type: "assault_or_threat", severity: "HIGH",
        narrative: "The worker threatened me during the visit and would not leave when asked.",
        subjectUid: "worker", jobId: "safety-job",
      }, { auth: { uid: "owner", token: {} } });
    }
    return result;
  });

  await assert.rejects(
    f.accept(),
    error => error.code === "failed-precondition" && /no longer available/i.test(error.message),
  );
  assert.equal(injected, true);
  assert.equal((await f.store.collection("enforcement_fences").doc("worker").get()).get("revision"), 1);
  assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  assert.ok(f.store.reads.some(read => read.doc === "enforcement_fences/worker"),
    "acceptance retains coordination with operational activation changes");
  assert.ok(f.store.reads.some(read => read.doc === "users/worker/enforcement/current"),
    "acceptance reads the canonical restriction aggregate");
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

test("FULL-025: failed block or enforcement lookup is not treated as a clear account", async () => {
  const blocked = await fixture();
  const blockedCollection = blocked.store.collection.bind(blocked.store);
  blocked.store.collection = path => {
    if (path === "blocked_users") throw new Error("blocked_users lookup unavailable");
    return blockedCollection(path);
  };
  await assert.rejects(blocked.accept(), /blocked_users lookup unavailable/);
  assert.equal((await blockedCollection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  assert.equal((await blockedCollection("dispatch_attempts").doc(blocked.attemptId).get()).get("status"), "ACTIVE");

  const unavailable = await fixture();
  const originalDoc = unavailable.store.doc.bind(unavailable.store);
  unavailable.store.doc = path => {
    if (path === "users/worker/enforcement/current") throw new Error("enforcement aggregate lookup unavailable");
    return originalDoc(path);
  };
  await assert.rejects(unavailable.accept(), /enforcement aggregate lookup unavailable/);
  assert.equal((await unavailable.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  assert.equal((await unavailable.store.collection("dispatch_attempts").doc(unavailable.attemptId).get()).get("status"), "ACTIVE");
});

test("dispatch acceptance refuses an enforcement snapshot read failure without assignment writes", async () => {
  const f = await fixture();
  const runTransaction = f.store.runTransaction.bind(f.store);
  f.store.runTransaction = callback => runTransaction(transaction => callback({
    ...transaction,
    get: async reference => {
      if (reference.collectionPath === "users/worker/enforcement" && reference.id === "current") {
        const error = new Error("injected enforcement snapshot read failure");
        error.code = "unavailable";
        throw error;
      }
      return transaction.get(reference);
    },
  }));
  const writesBeforeAcceptance = f.store.writes.length;

  await assert.rejects(f.accept(), error => error.code === "unavailable");
  assert.equal((await f.store.collection("jobs").doc("job").get()).get("assignedProviderUid"), undefined);
  assert.equal((await f.store.collection("dispatch_attempts").doc(f.attemptId).get()).get("status"), "ACTIVE");
  assert.equal(f.store.writes.length, writesBeforeAcceptance);
});

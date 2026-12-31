/**
 * INT-013 / SAFETY-003: a server-side restriction must follow the caller into every wired capability.
 *
 * This slice adds record-backed `submit_review` and public-provider `send_message` gates. It does not
 * claim the direct Firestore job-chat Rules path or `users/{uid}/enforcement` schema mismatch is solved;
 * those need a separate approved persistence/Rules design and Emulator evidence.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";
import { buildEnforcementState } from "../../lib/enforcement.js";

const RESIDENT = { auth: { uid: "resident_1", token: {} } };
const WORKER = { auth: { uid: "worker_1", token: {} } };
const REVIEW = { jobId: "job_1", subjectUid: "worker_1", stars: 5, review: "Clear communication and careful work." };
const THREAD_ID = "thread_1";

function record(targetUid, {
  action = "RESTRICTION",
  issuedAt = Date.now() - 60_000,
  expiresAt = Date.now() + 60_000,
} = {}) {
  const revoked = action === "SUSPENSION"
    ? ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"]
    : ["post_job", "accept_job", "send_message", "submit_review"];
  return {
    targetUid,
    action,
    policyRef: "TEST_POLICY",
    actorUid: "reviewer_1",
    issuedAt,
    expiresAt,
    appealable: true,
    revoked,
  };
}

function seedBase(extra = {}) {
  const recordRows = Object.entries(extra.enforcement_records ?? {}).map(([enforcementRef, data]) => ({
    ...data,
    enforcementRef,
  }));
  const stateFor = uid => buildEnforcementState(recordRows.filter(record => record.targetUid === uid), uid, 1);
  return {
    users: {
      resident_1: { initialRole: "RESIDENT" },
      worker_1: { initialRole: "WORKER" },
    },
    "users/resident_1/enforcement": { current: stateFor("resident_1") },
    "users/worker_1/enforcement": { current: stateFor("worker_1") },
    jobs: {
      job_1: {
        postedByUid: "resident_1",
        assignedProviderUid: "worker_1",
        status: "COMPLETED",
      },
    },
    provider_contact_threads: {
      [THREAD_ID]: {
        requesterUid: "resident_1",
        providerUid: "worker_1",
        participantUids: ["resident_1", "worker_1"],
        providerDisplayName: "Worker",
        createdAt: 1_700_000_000_000,
        updatedAt: 1_700_000_000_000,
        lastMessageAt: 1_700_000_000_000,
        lastMessagePreview: "Previous message",
        schemaVersion: 1,
      },
    },
    ...extra,
  };
}

async function backend(seed = seedBase()) {
  const store = new FakeFirestore(seed);
  const { lib } = await loadBackendWithFakeFirestore(store);
  return {
    store,
    rate: (data = REVIEW, context = RESIDENT) => lib.submitRating.run(data, context),
    send: (data = { threadId: THREAD_ID, message: "The worker can visit after lunch." }, context = RESIDENT) =>
      lib.sendPublicProviderContactMessage.run(data, context),
    report: (data, context = WORKER) => lib.reportIncident.run(data, context),
  };
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return errorCodeAndDetails(error);
  }
  assert.fail("the callable resolved; it must have refused");
}

function injectIncidentAfterEnforcementRead(fixture) {
  const run = fixture.store.runTransaction.bind(fixture.store);
  let injected = false;
  fixture.store.runTransaction = (callback, ...args) => run(async (transaction) => {
    let checkedRestrictionQuery = false;
    const observed = {
      ...transaction,
      get: async (reference) => {
        if (reference.collectionPath === "users/resident_1/enforcement" && reference.id === "current") {
          checkedRestrictionQuery = true;
        }
        return transaction.get(reference);
      },
    };
    const result = await callback(observed);
    if (checkedRestrictionQuery && !injected) {
      injected = true;
      await fixture.report({
        type: "assault_or_threat",
        severity: "HIGH",
        narrative: "A serious safety report needs an immediate temporary restriction.",
        subjectUid: "resident_1",
        jobId: "job_1",
      });
    }
    return result;
  }, ...args);
  return () => injected;
}

function failEnforcementLookup(fixture) {
  const run = fixture.store.runTransaction.bind(fixture.store);
  fixture.store.runTransaction = (callback, ...args) => run((transaction) => callback({
    ...transaction,
    get: async (reference) => {
      if (reference.collectionPath === "users/resident_1/enforcement" && reference.id === "current") {
        throw new Error("injected enforcement aggregate outage");
      }
      return transaction.get(reference);
    },
  }), ...args);
}

test("submit_review stays restricted with overlapping records and pending or upheld appeals", async () => {
  const now = Date.now();
  const fixture = await backend(seedBase({
    enforcement_records: {
      "SAFETY-1": record("resident_1", { action: "SUSPENSION", issuedAt: now - 1_000, expiresAt: now + 60_000 }),
      "OTHER-2": record("resident_1", { issuedAt: now - 1_000, expiresAt: now + 120_000 }),
    },
    enforcement_appeals: {
      "APPEAL-1": {
        enforcementRef: "SAFETY-1",
        submittedBy: "resident_1",
        submittedAt: now - 500,
        deadline: now + 60_000,
        outcome: null,
      },
    },
  }));

  for (const stage of ["PENDING", "UPHELD"]) {
    const error = await refusal(fixture.rate());
    assert.equal(error.code, "failed-precondition", stage);
    assert.equal(error.details?.code, "ACCOUNT_RESTRICTED", stage);
    if (stage === "PENDING") {
      await fixture.store.collection("enforcement_appeals").doc("APPEAL-1").update({
        outcome: "UPHELD",
        decidedBy: "investigator_1",
        decidedAt: now,
      });
    }
  }

  assert.equal(fixture.store.rows("ratings").size, 0);
  assert.equal(fixture.store.rows("worker_stats").size, 0);
  assert.equal(fixture.store.rows("enforcement_records").size, 2, "neither independent restriction was modified");
});

test("an expired restriction no longer blocks review submission", async () => {
  const now = Date.now();
  const fixture = await backend(seedBase({
    enforcement_records: {
      "SAFETY-expired": record("resident_1", { issuedAt: now - 60_000, expiresAt: now - 1_000 }),
    },
  }));

  const result = await fixture.rate();
  assert.equal(result.recorded, true);
  assert.equal(fixture.store.rows("ratings").size, 1);
  assert.equal(fixture.store.rows("worker_stats").get("worker_1").count, 1);
  assert.ok(fixture.store.reads.some((read) => read.doc === "enforcement_fences/resident_1"),
    "the absent fence is still part of the rating transaction's read set");
});

test("send_message refuses an active restriction and allows an expired one", async () => {
  const now = Date.now();
  const active = await backend(seedBase({
    enforcement_records: {
      "SAFETY-active": record("resident_1", { issuedAt: now - 1_000, expiresAt: now + 60_000 }),
    },
  }));
  const previousThread = { ...active.store.rows("provider_contact_threads").get(THREAD_ID) };
  const denied = await refusal(active.send());
  assert.equal(denied.code, "failed-precondition");
  assert.equal(denied.details?.code, "ACCOUNT_RESTRICTED");
  assert.equal(active.store.rows(`provider_contact_threads/${THREAD_ID}/messages`).size, 0);
  assert.deepEqual(active.store.rows("provider_contact_threads").get(THREAD_ID), previousThread,
    "a blocked message may not update the thread preview or timestamp");
  assert.equal(active.store.rows("notifications").size, 0);

  const expired = await backend(seedBase({
    enforcement_records: {
      "SAFETY-expired": record("resident_1", { issuedAt: now - 60_000, expiresAt: now - 1_000 }),
    },
  }));
  const accepted = await expired.send();
  assert.equal(accepted.sent, true);
  assert.equal(expired.store.rows(`provider_contact_threads/${THREAD_ID}/messages`).size, 1);
});

test("concurrent incident restrictions retry and refuse review and message writes", async () => {
  for (const capability of ["submit_review", "send_message"]) {
    const fixture = await backend(seedBase({
      jobs: {
        job_1: {
          postedByUid: "resident_1",
          assignedProviderUid: "worker_1",
          status: capability === "submit_review" ? "COMPLETED" : "IN_PROGRESS",
        },
      },
    }));
    const injected = injectIncidentAfterEnforcementRead(fixture);
    const operation = capability === "submit_review" ? fixture.rate() : fixture.send();
    const error = await refusal(operation);

    assert.equal(injected(), true, capability);
    assert.equal(error.code, "failed-precondition", capability);
    assert.equal(fixture.store.rows("enforcement_records").size, 1, capability);
    assert.equal(fixture.store.rows("enforcement_fences").get("resident_1").revision, 1, capability);
    if (capability === "submit_review") {
      assert.equal(fixture.store.rows("ratings").size, 0);
      assert.equal(fixture.store.rows("worker_stats").size, 0);
    } else {
      assert.equal(fixture.store.rows(`provider_contact_threads/${THREAD_ID}/messages`).size, 0);
      assert.equal(fixture.store.rows("notifications").size, 0);
    }
  }
});

test("an unavailable enforcement aggregate fails closed for review and public-contact message writes", async () => {
  const review = await backend();
  failEnforcementLookup(review);
  await assert.rejects(review.rate(), /injected enforcement aggregate outage/);
  assert.equal(review.store.rows("ratings").size, 0);
  assert.equal(review.store.rows("worker_stats").size, 0);

  const message = await backend();
  failEnforcementLookup(message);
  await assert.rejects(message.send(), /injected enforcement aggregate outage/);
  assert.equal(message.store.rows(`provider_contact_threads/${THREAD_ID}/messages`).size, 0);
  assert.deepEqual(message.store.rows("provider_contact_threads").get(THREAD_ID).lastMessagePreview, "Previous message");
});

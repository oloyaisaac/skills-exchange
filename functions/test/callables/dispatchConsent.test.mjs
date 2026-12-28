import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const JOB_ID = "job_dispatch";
const OWNER = { auth: { uid: "owner_uid", token: {} } };
const OTHER = { auth: { uid: "other_uid", token: {} } };

async function fixture(jobs = {}) {
  const store = new FakeFirestore({ jobs });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return {
    store,
    set: (data, context = OWNER) => lib.setJobDispatchEnabled.run(data, context),
  };
}

function openJob(overrides = {}) {
  return {
    postedByUid: "owner_uid",
    status: "REQUESTED",
    ...overrides,
  };
}

test("D-2026-11-24-3: dispatch choice requires authentication before any read", async () => {
  const { store, set } = await fixture({ [JOB_ID]: openJob() });
  await assert.rejects(set({ jobId: JOB_ID, enabled: true }, {}), error => error.code === "unauthenticated");
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});

test("D-2026-11-24-3: payload accepts only a valid job id and explicit boolean", async () => {
  const { store, set } = await fixture({ [JOB_ID]: openJob() });
  for (const data of [
    {},
    { jobId: JOB_ID },
    { jobId: JOB_ID, enabled: "true" },
    { jobId: JOB_ID, enabled: 1 },
    { jobId: JOB_ID, enabled: true, dispatchEnabled: true },
    { jobId: "jobs/other", enabled: true },
    null,
    [],
  ]) {
    await assert.rejects(set(data), error => error.code === "invalid-argument");
  }
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});

test("D-2026-11-24-3: absent dispatchEnabled is default-off and an off request leaves legacy rows untouched", async () => {
  const legacy = openJob({ createdAt: 10, dispatchOutcome: "NO_LOCATION" });
  const { store, set } = await fixture({
    [JOB_ID]: openJob(),
    legacy_job: legacy,
  });

  assert.deepEqual(await set({ jobId: JOB_ID, enabled: false }), {
    ok: true,
    enabled: false,
    changed: false,
  });
  assert.equal(store.rows("jobs").get(JOB_ID).dispatchEnabled, undefined);
  assert.deepEqual(store.rows("jobs").get("legacy_job"), legacy);
  assert.equal(store.writes.length, 0);
});

test("D-2026-11-24-3: only the owner of an open, unassigned job may change matching", async () => {
  const { store, set } = await fixture({
    [JOB_ID]: openJob(),
    assigned: openJob({ assignedProviderUid: "worker_uid" }),
    hired: openJob({ status: "ACCEPTED_FUNDED" }),
    cancelled: openJob({ status: "CANCELLED" }),
  });

  await assert.rejects(set({ jobId: JOB_ID, enabled: true }, OTHER), error => error.code === "permission-denied");
  await assert.rejects(set({ jobId: "missing_job", enabled: true }), error => error.code === "not-found");
  for (const jobId of ["assigned", "hired", "cancelled"]) {
    await assert.rejects(set({ jobId, enabled: true }), error => error.code === "failed-precondition");
  }
  assert.equal(store.writes.length, 0);
  assert.equal(store.rows("jobs").get(JOB_ID).dispatchEnabled, undefined);
});

test("D-2026-11-24-3: explicit opt-in is server-stamped and starts a fresh outcome snapshot", async () => {
  const staleAttempts = { dispatch_job_dispatch_1: { jobId: JOB_ID, status: "CLOSED" } };
  const { store, set } = await fixture({
    [JOB_ID]: openJob({
      status: "QUOTED",
      dispatchEnabled: false,
      dispatchOutcome: "NO_LOCATION",
      dispatchOutcomeReason: "old outcome",
      dispatchOutcomeAt: 123,
    }),
  });
  store.collections.set("dispatch_attempts", new Map(Object.entries(staleAttempts)));

  assert.deepEqual(await set({ jobId: JOB_ID, enabled: true }), {
    ok: true,
    enabled: true,
    changed: true,
  });
  const job = store.rows("jobs").get(JOB_ID);
  assert.equal(job.dispatchEnabled, true);
  assert.equal(job.dispatchOptInByUid, "owner_uid");
  assert.ok(job.dispatchOptInAt, "the server supplies the opt-in timestamp");
  assert.equal(job.dispatchOutcome, undefined);
  assert.equal(job.dispatchOutcomeReason, undefined);
  assert.equal(job.dispatchOutcomeAt, undefined);
  assert.equal(store.rows("dispatch_attempts").get("dispatch_job_dispatch_1").status, "CLOSED");
  assert.equal(store.rows("providers").size, 0);
  assert.equal(store.rows("messages").size, 0);
});

test("D-2026-11-24-3: explicit opt-out is server-stamped and does not claim to retract delivered offers", async () => {
  const activeAttempt = { jobId: JOB_ID, attemptNumber: 1, status: "ACTIVE", candidateUids: ["worker_uid"] };
  const { store, set } = await fixture({
    [JOB_ID]: openJob({
      dispatchEnabled: true,
      dispatchOptInByUid: "owner_uid",
      dispatchOptInAt: 100,
    }),
  });
  store.collections.set("dispatch_attempts", new Map([["dispatch_job_dispatch_1", activeAttempt]]));

  assert.deepEqual(await set({ jobId: JOB_ID, enabled: false }), {
    ok: true,
    enabled: false,
    changed: true,
  });
  const job = store.rows("jobs").get(JOB_ID);
  assert.equal(job.dispatchEnabled, false);
  assert.equal(job.dispatchOptInByUid, "owner_uid");
  assert.equal(job.dispatchOptOutByUid, "owner_uid");
  assert.ok(job.dispatchOptOutAt, "the server supplies the opt-out timestamp");
  assert.deepEqual(store.rows("dispatch_attempts").get("dispatch_job_dispatch_1"), activeAttempt);
  assert.equal(store.rows("messages").size, 0);
});

test("D-2026-11-24-3: repeated and concurrent choices are idempotent", async () => {
  const { store, set } = await fixture({ [JOB_ID]: openJob() });
  const results = await Promise.all([
    set({ jobId: JOB_ID, enabled: true }),
    set({ jobId: JOB_ID, enabled: true }),
  ]);
  assert.equal(results.every(result => result.ok && result.enabled), true);
  assert.equal(results.filter(result => result.changed).length, 1);
  assert.equal(store.writes.filter(write => write.collection === "jobs").length, 1);
  assert.equal(store.rows("jobs").get(JOB_ID).dispatchEnabled, true);
});

test("D-2026-11-24-3: Android mirror, policy, callable contract, and Firestore rules agree on dispatch ownership", () => {
  const rules = readFileSync(new URL("../../../firestore.rules", import.meta.url), "utf8");
  const policy = readFileSync(new URL("../../../app/src/main/java/com/example/data/remote/JobSyncPolicy.kt", import.meta.url), "utf8");
  const client = readFileSync(new URL("../../../app/src/main/java/com/example/data/remote/FirebaseService.kt", import.meta.url), "utf8");
  const contracts = readFileSync(new URL("../../../app/src/main/java/com/example/data/remote/CallableContracts.kt", import.meta.url), "utf8");
  const screen = readFileSync(new URL("../../../app/src/main/java/com/example/ui/screens/MainScreen.kt", import.meta.url), "utf8");
  const card = readFileSync(new URL("../../../app/src/main/java/com/example/ui/components/MatchingStateCard.kt", import.meta.url), "utf8");
  const escrowSheet = readFileSync(new URL("../../../app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt", import.meta.url), "utf8");
  const viewModel = readFileSync(new URL("../../../app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt", import.meta.url), "utf8");
  const stateReader = readFileSync(new URL("../../../app/src/main/java/com/example/util/CustomerMatchingState.kt", import.meta.url), "utf8");
  const updateBoundary = rules
    .split("function serverOwnedJobFieldsTouched() {")[1]
    ?.split("function jobSnapshotFieldsAbsentOnCreate()")[0] ?? "";
  const createBoundary = rules
    .split("function dispatchFieldsAbsentOnCreate() {")[1]
    ?.split("// A new job must not pre-seed or impersonate an incapacity freeze")[0] ?? "";
  const policyBoundary = policy
    .split("val SERVER_ONLY_DISPATCH_FIELDS = setOf(")[1]
    ?.split(")")[0] ?? "";
  const mirror = client
    .split("suspend fun syncJobToFirestore")[1]
    ?.split("suspend fun syncProviderToFirestore")[0] ?? "";
  const fields = [
    "dispatchEnabled",
    "dispatchOptInAt",
    "dispatchOptInByUid",
    "dispatchOptOutAt",
    "dispatchOptOutByUid",
    "dispatchOutcome",
    "dispatchOutcomeReason",
    "dispatchOutcomeAt",
  ];

  assert.match(rules, /dispatchFieldsAbsentOnCreate\(\)\s*&&/);
  assert.ok(mirror, "the Android job mirror must be found");
  assert.doesNotMatch(mirror, /[\"']dispatchEnabled[\"']\s+to/, "the client mirror must not set dispatch authorization");
  assert.match(contracts, /name = \"setJobDispatchEnabled\",\s*required = mapOf\(\s*\"jobId\" to CallableValueType\.STRING,\s*\"enabled\" to CallableValueType\.BOOLEAN/);
  for (const field of fields) {
    assert.ok(updateBoundary.includes(`'${field}'`), `updates must protect ${field}`);
    assert.ok(createBoundary.includes(`'${field}'`), `creates must omit ${field}`);
    assert.ok(policyBoundary.includes(`\"${field}\"`), `Android payload policy must filter ${field}`);
  }

  // The owner UI reaches only the callable. Local identity/status checks hide the control for other
  // viewers, assigned jobs, and closed/unknown states; the callable repeats all authorization.
  assert.match(screen, /uid == liveJob\.postedByUid/);
  assert.match(screen, /liveJob\.assignedProviderUid\.isNullOrBlank\(\)/);
  assert.match(screen, /liveJob\.assignedProviderId\.isNullOrBlank\(\)/);
  assert.match(screen, /canonicalDispatchStatus == \"POSTED\" \|\| canonicalDispatchStatus == \"QUOTING\"/);
  assert.match(screen, /onSetDispatchEnabled = if \(canManageDispatchConsent\)/);
  assert.match(screen, /viewModel\.setJobDispatchEnabled\(liveJob\.id, enabled\)/);
  assert.match(escrowSheet, /onSetDispatchEnabled = onSetDispatchEnabled/);
  assert.match(card, /CustomerMatchingState\.NotDispatched -> true/);
  assert.match(card, /CustomerMatchingState\.Searching, is CustomerMatchingState\.NotMatched -> false/);
  assert.match(viewModel, /firebaseService\.setJobDispatchEnabled\(jobId, enabled\)/);
  assert.match(stateReader, /if \(!dispatchEnabled\) return CustomerMatchingState\.NotDispatched/);
  assert.match(stateReader, /dispatchOutcome/);
  assert.match(card, /R\.string\.matching_opt_in/);
  assert.match(card, /R\.string\.matching_opt_out/);
  assert.match(card, /R\.string\.matching_consent_unconfirmed/);
});

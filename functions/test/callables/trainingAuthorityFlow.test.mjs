import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const OWNER = { auth: { uid: "worker", token: {} } };
const REVIEWER = { auth: { uid: "reviewer", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: ["verification_officer"] } } };

async function fixture(seed = {}) {
  const store = new FakeFirestore({
    worker_kyc: { worker: { status: "APPROVED" } },
    worker_training: {},
    users: { worker: { trainingCompleted: true } },
    ...seed,
  });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return {
    store,
    read: (data = {}, context = OWNER) => lib.getMyWorkerTrainingState.run(data, context),
    request: (data = {}, context = OWNER) => lib.requestMyWorkerTrainingReview.run(data, context),
    queue: (data = {}, context = REVIEWER) => lib.getPendingWorkerTrainingReviews.run(data, context),
    review: (data, context = REVIEWER) => lib.reviewWorkerTraining.run(data, context),
  };
}

const approval = {
  userId: "worker",
  decision: "APPROVE",
  reason: "Attendance record checked by the verification officer",
};

test("FULL-038: training state requires auth before any read", async () => {
  const { store, read } = await fixture();
  await assert.rejects(read({}, {}), e => e.code === "unauthenticated");
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: status read accepts no account selector, module evidence, score or completion claim", async () => {
  const { store, read } = await fixture();
  for (const data of [
    { uid: "victim" }, { userId: "victim" }, { status: "COMPLETED" },
    { completedModules: [1, 2, 3] }, { score: 100 }, [], "", true,
  ]) {
    await assert.rejects(read(data), e => e.code === "invalid-argument");
  }
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: only the owner's canonical status and review state are projected", async () => {
  const { store, read } = await fixture({ worker_training: {
    worker: { status: "IN_PROGRESS", reviewStatus: "PENDING_REVIEW", privateNotes: "not returned", completedModules: [1, 2] },
    victim: { status: "COMPLETED", reviewStatus: "APPROVED" },
  } });
  assert.deepEqual(await read(), { status: "IN_PROGRESS", reviewStatus: "PENDING_REVIEW" });
  assert.deepEqual(store.reads, [{ doc: "worker_training/worker" }]);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: absence and profile flags cannot imply completion", async () => {
  const { store, read } = await fixture();
  assert.deepEqual(await read(), { status: "NOT_STARTED", reviewStatus: "NOT_REQUESTED" });
  assert.equal(store.rows("worker_training").size, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: malformed server status and review status fail closed", async () => {
  for (const status of ["completed", "COMPLETED ", true, 1, null, {}, ["COMPLETED"], "PENDING_REVIEW"]) {
    const { store, read } = await fixture({ worker_training: { worker: { status } } });
    assert.deepEqual(await read(), { status: "UNCONFIRMED", reviewStatus: "NOT_REQUESTED" });
    assert.equal(store.writes.length, 0);
  }
  const malformedReview = await fixture({ worker_training: { worker: { status: "IN_PROGRESS", reviewStatus: "APPROVED " } } });
  assert.deepEqual(await malformedReview.read(), { status: "IN_PROGRESS", reviewStatus: "UNCONFIRMED" });
});

test("FULL-038: worker review request authenticates before reads and rejects caller-selected identities/evidence", async () => {
  const { store, request } = await fixture();
  await assert.rejects(request({}, {}), e => e.code === "unauthenticated");
  assert.equal(store.reads.length, 0);
  for (const data of [
    { uid: "victim" }, { userId: "victim" }, { status: "COMPLETED" },
    { completedModules: ["platform_rules", "escrow_guidelines", "customer_etiquette"] },
    { score: 100 }, { reviewedBy: "worker" }, [], "", true,
  ]) {
    await assert.rejects(request(data), e => e.code === "invalid-argument");
  }
  assert.equal(store.writes.length, 0);
});

test("FULL-038: KYC must be approved before the worker can request operator verification", async () => {
  const { store, request } = await fixture({ worker_kyc: { worker: { status: "PENDING_REVIEW" } } });
  await assert.rejects(request(), e => e.code === "failed-precondition");
  assert.equal(store.rows("worker_training").size, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: authenticated request derives its UID, records only a pending review and cannot activate", async () => {
  const { store, request } = await fixture({
    worker_kyc: { worker: { status: "APPROVED" }, victim: { status: "APPROVED" } },
    users: { worker: { trainingCompleted: true }, victim: {} },
  });
  assert.deepEqual(await request(), {
    status: "IN_PROGRESS", reviewStatus: "PENDING_REVIEW", alreadyCompleted: false, alreadyPending: false,
  });
  const row = store.rows("worker_training").get("worker");
  assert.equal(row.status, "IN_PROGRESS");
  assert.equal(row.reviewStatus, "PENDING_REVIEW");
  assert.equal(row.reviewRequestedBy, "worker");
  assert.ok(row.reviewRequestedAt);
  assert.equal(row.completionTimestamp, undefined);
  assert.equal(store.rows("worker_training").has("victim"), false);
  assert.equal(store.rows("providers").size, 0);
  assert.equal(store.writes.some(write => write.collection === "providers"), false);
});

test("FULL-038: repeated and concurrent review requests are idempotent", async () => {
  const { store, request } = await fixture();
  const results = await Promise.all([request(), request(), request()]);
  assert.equal(results.every(result => result.status === "IN_PROGRESS" && result.reviewStatus === "PENDING_REVIEW"), true);
  assert.equal(results.filter(result => result.alreadyPending === false).length, 1);
  assert.equal(results.filter(result => result.alreadyPending === true).length, 2);
  assert.equal(store.writes.filter(write => write.collection === "worker_training").length, 1);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("providers").size, 0);
});

test("FULL-038: reviewers need verification.review before training records are read", async () => {
  const { store, queue, review } = await fixture();
  await assert.rejects(queue({}, {}), e => e.code === "unauthenticated");
  await assert.rejects(queue({}, OWNER), e => e.code === "permission-denied");
  await assert.rejects(review(approval, OWNER), e => e.code === "permission-denied");
  assert.equal(store.reads.some(read => read.doc?.startsWith("worker_training/")), false);
  assert.equal(store.writes.filter(write => ["worker_training", "providers"].includes(write.collection)).length, 0);
});

test("FULL-038: admin queue returns pending owner ids only and validates its query", async () => {
  const { store, queue } = await fixture({ worker_training: {
    worker: { status: "IN_PROGRESS", reviewStatus: "PENDING_REVIEW", reviewRequestedAt: 1, privateNotes: "never returned" },
    other: { status: "COMPLETED", reviewStatus: "APPROVED" },
  } });
  const result = await queue();
  assert.equal(result.count, 1);
  assert.deepEqual(result.reviews[0], { userId: "worker", requestedAt: 1, status: "IN_PROGRESS" });
  await assert.rejects(queue({ userId: "worker" }), e => e.code === "invalid-argument");
  assert.equal(store.writes.length, 0);
});

test("FULL-038: reviewer cannot smuggle client status, scores, module flags or actor identity", async () => {
  const { store, review } = await fixture();
  for (const extra of [
    { status: "COMPLETED" }, { score: 100 }, { completedModules: [1, 2, 3] },
    { reviewedBy: "worker" }, { uid: "victim" }, { evidenceReference: "training-register:cohort-2026-11" },
  ]) {
    await assert.rejects(review({ ...approval, ...extra }), e => e.code === "invalid-argument");
  }
  assert.equal(store.reads.some(read => read.doc?.startsWith("worker_training/") || read.doc?.startsWith("worker_kyc/")), false);
  assert.equal(store.writes.filter(write => ["worker_training", "admin_audit", "providers"].includes(write.collection)).length, 0);
});

test("FULL-038: incomplete or unrequested training cannot receive an operator decision", async () => {
  const { store, review } = await fixture();
  const changes = { userId: "worker", decision: "CHANGES_REQUIRED", reason: "Attendance evidence is not available" };
  await assert.rejects(review(changes), e => e.code === "failed-precondition");
  assert.equal(store.rows("worker_training").size, 0);
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("providers").size, 0);
});

test("FULL-038: KYC must be approved before a reviewer may change a pending training request", async () => {
  const { store, review } = await fixture({
    worker_kyc: { worker: { status: "REJECTED" } },
    worker_training: { worker: { status: "IN_PROGRESS", reviewStatus: "PENDING_REVIEW" } },
  });
  const changes = { userId: "worker", decision: "CHANGES_REQUIRED", reason: "Attendance evidence is not available" };
  await assert.rejects(review(changes), e => e.code === "failed-precondition");
  assert.equal(store.rows("worker_training").get("worker").reviewStatus, "PENDING_REVIEW");
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("providers").size, 0);
});

test("FULL-038: approval is blocked until a trusted training evidence source exists", async () => {
  const { store, request, review } = await fixture();
  await request();
  const writesBefore = store.writes.length;
  const protectedReadCount = () => store.reads.filter(read =>
    read.doc?.startsWith("worker_training/") || read.doc?.startsWith("worker_kyc/") || read.collection === "worker_training"
  ).length;
  const protectedReadsBefore = protectedReadCount();
  await assert.rejects(review(approval), e =>
    e.code === "failed-precondition" && e.message.includes("trusted course and attendance evidence source")
  );
  assert.equal(protectedReadCount(), protectedReadsBefore, "blocked approval does not inspect training/KYC records or pretend to verify evidence");
  const row = store.rows("worker_training").get("worker");
  assert.equal(row.status, "IN_PROGRESS");
  assert.equal(row.reviewStatus, "PENDING_REVIEW");
  assert.equal(row.completionTimestamp, undefined);
  assert.equal(row.completionEvidence, undefined);
  assert.equal(row.reviewedBy, undefined);
  assert.equal(store.writes.length, writesBefore, "blocked approval is read/write free");
  assert.equal(store.rows("admin_audit").size, 0);
  assert.equal(store.rows("providers").size, 0, "training requests cannot activate a worker");
  assert.equal(store.writes.some(write => write.collection === "providers"), false);
});

test("FULL-038: reviewer can request changes without creating completion, and worker retry reopens review", async () => {
  const { store, request, review } = await fixture();
  await request();
  const decision = { userId: "worker", decision: "CHANGES_REQUIRED", reason: "Attendance detail is missing" };
  assert.deepEqual(await review(decision), {
    success: true, userId: "worker", status: "IN_PROGRESS", reviewStatus: "CHANGES_REQUIRED", alreadyReviewed: false,
  });
  assert.equal(store.rows("worker_training").get("worker").completionTimestamp, undefined);
  assert.equal(store.rows("worker_training").get("worker").reviewFeedback, decision.reason);
  assert.equal(store.rows("providers").size, 0);
  const writesAfterReview = store.writes.length;
  assert.deepEqual(await review(decision), {
    success: true, userId: "worker", status: "IN_PROGRESS", reviewStatus: "CHANGES_REQUIRED", alreadyReviewed: true,
  });
  assert.equal(store.writes.length, writesAfterReview);
  assert.equal(store.rows("admin_audit").size, 1, "duplicate reviewer decisions do not duplicate the audit");
  assert.deepEqual(await request(), {
    status: "IN_PROGRESS", reviewStatus: "PENDING_REVIEW", alreadyCompleted: false, alreadyPending: false,
  });
  assert.equal(store.rows("worker_training").get("worker").reviewFeedback, undefined);
});

test("FULL-038: Android requests review and caches only a current server observation; local notes stay non-authoritative", () => {
  const root = new URL("../../../", import.meta.url);
  const read = path => readFileSync(new URL(path, root), "utf8");
  const repo = read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt");
  const request = repo.slice(repo.indexOf("    suspend fun requestMyWorkerTrainingReview("), repo.indexOf("    private suspend fun applyServerTrainingState(", repo.indexOf("    suspend fun requestMyWorkerTrainingReview(")));
  assert.ok(request.includes("firebaseService.requestMyWorkerTrainingReview()"));
  assert.ok(request.includes("firebaseService.getCurrentUser()?.uid != userId"));
  assert.ok(request.includes("!isCurrent()"));
  assert.doesNotMatch(request, /workerTrainingDao\(\)\.completeTraining|updateTrainingStatus\(userId, true\)|completedModulesCsv.*call/);
  const apply = repo.slice(repo.indexOf("    private suspend fun applyServerTrainingState("), repo.indexOf("    companion object", repo.indexOf("    private suspend fun applyServerTrainingState(")));
  assert.ok(apply.includes("state.status == WorkerTrainingStatus.COMPLETED"));
  assert.ok(apply.indexOf("if (firebaseService.getCurrentUser()?.uid != userId || !isCurrent())") < apply.indexOf("userProfileDao().updateTrainingStatus("));
  const vm = read("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt");
  assert.ok(vm.includes("fun requestTrainingReview()"));
  assert.ok(vm.includes("fun refreshTrainingStatus()"));
  assert.ok(vm.includes("TrainingReviewRequestOutcome.SUBMITTING"));
  assert.ok(vm.includes("repository.getTrainingForUser(user.uid)"));
  assert.ok(!vm.includes("repository.currentTraining.collect"));
  const screen = read("app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt");
  assert.ok(screen.includes("serverStatus == WorkerTrainingStatus.COMPLETED"));
  assert.ok(screen.includes("WorkerTrainingReviewStatus.PENDING_REVIEW"));
  assert.ok(screen.includes("onRequestTrainingReview"));
  assert.ok(!screen.includes('val status = training?.status ?: "NOT_STARTED"'));
  const service = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  assert.ok(service.includes('getHttpsCallable("getMyWorkerTrainingState")'));
  assert.ok(service.includes('getHttpsCallable("requestMyWorkerTrainingReview")'));
  assert.ok(service.includes("val trainingState = fetchMyWorkerTrainingState()"));
  assert.ok(service.includes("trainingCompleted = trainingState.status == WorkerTrainingStatus.COMPLETED"));
  const rules = read("firestore.rules");
  const trainingRules = rules.slice(rules.indexOf("match /worker_training/{userId}"), rules.indexOf("match /guarantors/{docId}"));
  assert.match(trainingRules, /allow create: if false;/);
  assert.match(trainingRules, /allow update: if false;/);
  assert.match(trainingRules, /allow delete: if false;/);
});

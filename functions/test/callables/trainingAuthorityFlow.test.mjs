import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const OWNER = { auth: { uid: "worker", token: {} } };
async function fixture(training = {}) {
  const store = new FakeFirestore({ worker_training: training, users: { worker: { trainingCompleted: true } } });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, read: (data = {}, context = OWNER) => lib.getMyWorkerTrainingState.run(data, context) };
}

test("FULL-038: training state requires auth before any read", async () => {
  const { store, read } = await fixture();
  await assert.rejects(read({}, {}), e => e.code === "unauthenticated");
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: no account selector, completion claim or module evidence is accepted", async () => {
  const { store, read } = await fixture();
  for (const data of [{ uid: "victim" }, { userId: "victim" }, { status: "COMPLETED" }, { completedModules: [1, 2, 3] }, [], "", true]) {
    await assert.rejects(read(data), e => e.code === "invalid-argument");
  }
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: only owner's protected training status is returned, no evidence or profile fallback", async () => {
  const { store, read } = await fixture({ worker: { status: "IN_PROGRESS", privateNotes: "not returned", completedModules: [1, 2] }, victim: { status: "COMPLETED" } });
  assert.deepEqual(await read(), { status: "IN_PROGRESS" });
  assert.deepEqual(store.reads, [{ doc: "worker_training/worker" }]);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: absent training is not completion even if profile says completed", async () => {
  const { store, read } = await fixture();
  assert.deepEqual(await read(), { status: "NOT_STARTED" });
  assert.equal(store.rows("worker_training").size, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: only exact canonical server status is recognized", async () => {
  for (const status of ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "completed", "COMPLETED ", true, 1, null, {}, ["COMPLETED"], "PENDING_REVIEW"]) {
    const { store, read } = await fixture({ worker: { status } });
    assert.deepEqual(await read(), { status: ["NOT_STARTED", "IN_PROGRESS", "COMPLETED"].includes(status) ? status : "UNCONFIRMED" });
    assert.equal(store.writes.length, 0);
  }
});

test("FULL-038: repeated/concurrent reads cannot create training, audit or activation writes", async () => {
  const { store, read } = await fixture({ worker: { status: "COMPLETED" } });
  const before = structuredClone([...store.rows("worker_training")]);
  assert.deepEqual(await Promise.all([read(), read(), read()]), Array(3).fill({ status: "COMPLETED" }));
  assert.deepEqual([...store.rows("worker_training")], before);
  assert.equal(store.writes.length, 0);
  assert.equal(store.rows("providers").size, 0);
});

test("FULL-038: read failure is never fabricated completion or absence", async () => {
  const { store, read } = await fixture({ worker: { status: "COMPLETED" } });
  store.collection = () => ({ doc: () => ({ get: async () => { throw Error("unavailable"); } }) });
  await assert.rejects(read(), /unavailable/);
  assert.equal(store.writes.length, 0);
});

test("FULL-038: refresh observes server revocation rather than cached completion", async () => {
  const { store, read } = await fixture({ worker: { status: "COMPLETED" } });
  assert.deepEqual(await read(), { status: "COMPLETED" });
  await store.collection("worker_training").doc("worker").update({ status: "IN_PROGRESS" });
  const writes = store.writes.length;
  assert.deepEqual(await read(), { status: "IN_PROGRESS" });
  assert.equal(store.writes.length, writes);
});

test("FULL-038: Android completion is server readback, not a local study grant", () => {
  const root = new URL("../../../", import.meta.url);
  const read = path => readFileSync(new URL(path, root), "utf8");
  const repo = read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt");
  const completion = repo.slice(repo.indexOf("    suspend fun completeTraining("), repo.indexOf("    companion object", repo.indexOf("    suspend fun completeTraining(")));
  assert.ok(completion.includes("fetchMyWorkerTrainingStatus()"));
  assert.ok(completion.includes("status == WorkerTrainingStatus.COMPLETED"));
  assert.ok(completion.includes("firebaseService.getCurrentUser()?.uid != userId"));
  assert.ok(completion.indexOf("if (!isCurrent())") < completion.indexOf("userProfileDao().updateTrainingStatus("));
  assert.doesNotMatch(completion, /workerTrainingDao\(\)\.completeTraining|updateTrainingStatus\(userId, true\)|Training Completed|now be activated/);
  const vm = read("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt");
  assert.ok(vm.includes("trainingCompleted = privileges.trainingCompleted"));
  assert.ok(vm.includes("repository.getTrainingForUser(user.uid)"));
  assert.ok(!vm.includes("repository.currentTraining.collect"));
  const screen = read("app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt");
  assert.ok(screen.includes("serverStatus == WorkerTrainingStatus.COMPLETED"));
  assert.ok(!screen.includes('val status = training?.status ?: "NOT_STARTED"'));
  const service = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  assert.ok(service.includes('getHttpsCallable("getMyWorkerTrainingState")'));
  assert.ok(service.includes("trainingCompleted = trainingStatus == WorkerTrainingStatus.COMPLETED"));
});

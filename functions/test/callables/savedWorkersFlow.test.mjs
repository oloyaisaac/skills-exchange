import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const auth = uid => ({ auth: { uid, token: {} } });

async function fixture({ kyc = { status: "APPROVED" }, provider = {} } = {}) {
  const store = new FakeFirestore({
    providers: { worker: { name: "Worker", category: "Plumbing", isActivated: true, isAvailable: true, ...provider } },
    worker_kyc: kyc == null ? {} : { worker: kyc },
    saved_workers: {},
    jobs: {},
  });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return {
    store,
    save: (data = { providerId: "worker" }) => lib.toggleSavedWorker.run(data, auth("resident")),
    list: () => lib.getSavedWorkers.run({}, auth("resident")),
  };
}
const savedRows = store => store.rows("saved_workers");

test("A1: favorite authorization and verified display use canonical KYC without a provider mirror", async () => {
  const { store, save, list } = await fixture();
  assert.equal(store.rows("providers").get("worker").kycStatus, undefined);
  assert.deepEqual(await save(), { saved: true, workerId: "resident__worker", hireCount: 0 });
  assert.equal((await list()).workers[0].verified, true);
});

test("A1: a stale provider or legacy approval cannot override a canonical rejection", async () => {
  const { store, save } = await fixture({
    kyc: { status: "REJECTED", kycStatus: "APPROVED" },
    provider: { kycStatus: "APPROVED" },
  });
  await assert.rejects(save(), error => error.code === "failed-precondition");
  assert.equal(savedRows(store).size, 0);
});

test("A1: missing canonical KYC fails closed even when a provider mirror claims approval", async () => {
  const { store, save } = await fixture({ kyc: null, provider: { kycStatus: "APPROVED" } });
  await assert.rejects(save(), error => error.code === "failed-precondition");
  assert.equal(savedRows(store).size, 0);
});

test("A1: a saved worker's verified display follows the current canonical decision", async () => {
  const { store, save, list } = await fixture({ provider: { kycStatus: "APPROVED" } });
  await save();
  await store.collection("worker_kyc").doc("worker").update({ status: "REJECTED", kycStatus: "APPROVED" });
  assert.equal((await list()).workers[0].verified, false);
});

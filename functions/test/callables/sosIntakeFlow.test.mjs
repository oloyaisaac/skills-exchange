import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { sosOriginPath } from "../../lib/sosIntake.js";

const PARTICIPANT = { auth: { uid: "worker", token: {} } };
const job = { postedByUid: "owner", assignedProviderUid: "worker", district: "Kampala" };
const payload = (overrides = {}) => ({
  sessionUid: "worker", incidentId: "sos_job_1", jobId: "job_1",
  latitude: 0.3, longitude: 32.6, originMode: "authenticated_raise", expectedStatus: "ACTIVE",
  ...overrides,
});
async function fixture() {
  const fake = new FakeFirestore({ jobs: { job_1: job } });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  return { fake, raise: (data, context = PARTICIPANT) => lib.raiseSosIncident.run(data, context) };
}

test("raiseSosIncident requires authentication and does not write before sign-in", async () => {
  const f = await fixture();
  await assert.rejects(f.raise(payload(), {}), error => error.code === "unauthenticated");
  assert.equal(f.fake.writes.length, 0);
});

test("raiseSosIncident binds its payload to the authenticated session", async () => {
  const f = await fixture();
  await assert.rejects(f.raise(payload({ sessionUid: "owner" })), error => error.code === "permission-denied");
  assert.equal(f.fake.writes.length, 0);
});

test("raiseSosIncident records only the authenticated participant as the verified raiser", async () => {
  const f = await fixture();
  const result = await f.raise(payload({ actorUid: "owner", postedByUid: "forged" }));
  assert.deepEqual(result, { recorded: true, existing: false });
  const incident = (await f.fake.doc("sosIncidents/sos_job_1").get()).data();
  assert.equal(incident.postedByUid, "owner");
  assert.equal(incident.assignedProviderUid, "worker");
  const origin = (await f.fake.doc(sosOriginPath("sos_job_1")).get()).data();
  assert.equal(origin.actorUid, "worker");
  assert.equal(origin.submittedByUid, "worker");
  assert.equal(origin.source, "authenticated_callable");
});

test("raiseSosIncident legacy mirror keeps the uploader separate from unknown raiser", async () => {
  const f = await fixture();
  await f.raise(payload({ originMode: "legacy_mirror" }));
  const origin = (await f.fake.doc(sosOriginPath("sos_job_1")).get()).data();
  assert.equal(origin.actorUid, "");
  assert.equal(origin.submittedByUid, "worker");
  assert.equal(origin.source, "legacy_mirror");
});

test("raiseSosIncident maps non-participant refusal without creating an incident", async () => {
  const f = await fixture();
  await assert.rejects(
    f.raise(payload({ sessionUid: "owner" }), { auth: { uid: "stranger", token: {} } }),
    error => error.code === "permission-denied"
  );
  assert.equal((await f.fake.doc("sosIncidents/sos_job_1").get()).exists, false);
});

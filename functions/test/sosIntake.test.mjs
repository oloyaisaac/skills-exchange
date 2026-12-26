import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { firestoreStore } from "../lib/messaging/service.js";
import { recordAuthenticatedSos, sosOriginPath, SosIntakeError } from "../lib/sosIntake.js";
import { claimSosDispatch } from "../lib/sosDispatchClaim.js";

const NOW = Date.UTC(2026, 10, 24, 12);
const job = { postedByUid: "owner", assignedProviderUid: "worker", district: "Kampala" };
const setup = (seed = {}) => {
  const db = new FakeFirestore({ jobs: { j: job }, ...seed });
  return { db, store: firestoreStore(db) };
};
const intake = (store, actor, extra = {}) => recordAuthenticatedSos(store, actor, {
  incidentId: "sos_j", jobId: "j", latitude: 0.3, longitude: 32.6,
  originMode: "authenticated_raise", expectedStatus: "ACTIVE", ...extra,
}, NOW);

test("authenticated raise records the server-side raiser and canonical job identities", async () => {
  const { db, store } = setup();
  const result = await intake(store, "worker");
  assert.deepEqual(result, { recorded: true, existing: false });
  const incident = (await db.doc("sosIncidents/sos_j").get()).data();
  assert.equal(incident.postedByUid, "owner");
  assert.equal(incident.jobOwnerUid, "owner");
  assert.equal(incident.assignedProviderUid, "worker");
  assert.equal(incident.status, "ACTIVE");
  const origin = (await db.doc(sosOriginPath("sos_j")).get()).data();
  assert.equal(origin.actorUid, "worker");
  assert.equal(origin.submittedByUid, "worker");
  assert.equal(origin.source, "authenticated_callable");
  assert.equal(origin.jobId, "j");
  const rate = (await db.doc("users/worker/sosRateLimits/intake").get()).data();
  assert.equal(rate.count, 1);
});

test("legacy mirror never promotes the uploader to historical raiser", async () => {
  const { db, store } = setup();
  await intake(store, "owner", { originMode: "legacy_mirror" });
  const origin = (await db.doc(sosOriginPath("sos_j")).get()).data();
  assert.equal(origin.actorUid, "");
  assert.equal(origin.submittedByUid, "owner");
  assert.equal(origin.source, "legacy_mirror");
});

test("non-participants and invalid locations are refused without writing", async () => {
  const { db, store } = setup();
  await assert.rejects(intake(store, "stranger"), e => e instanceof SosIntakeError && e.code === "permission-denied");
  await assert.rejects(intake(store, "owner", { latitude: 91 }), e => e instanceof SosIntakeError && e.code === "invalid-argument");
  await assert.rejects(intake(store, "owner", { jobId: "missing" }), e => e instanceof SosIntakeError && e.code === "not-found");
  assert.equal(db.rows("sosIncidents").size, 0);
  assert.equal(db.rows("sos_incident_origins").size, 0);
});

test("retry of an existing incident preserves dispatch, origin and rate evidence", async () => {
  const { db, store } = setup({
    sosIncidents: { sos_j: { id: "sos_j", jobId: "j", status: "ACTIVE", dispatch: { status: "SENT", accepted: 1 } } },
  });
  await db.doc(sosOriginPath("sos_j")).set({ actorUid: "owner", submittedByUid: "owner", jobId: "j", source: "authenticated_callable", recordedAt: NOW - 1000 });
  const result = await intake(store, "worker");
  assert.deepEqual(result, { recorded: true, existing: true });
  const incident = (await db.doc("sosIncidents/sos_j").get()).data();
  assert.equal(incident.dispatch.status, "SENT");
  const origin = (await db.doc(sosOriginPath("sos_j")).get()).data();
  assert.equal(origin.actorUid, "owner");
  assert.equal((await db.doc("users/worker/sosRateLimits/intake").get()).exists, false);
});

test("a missing incident cannot be recreated with lifecycle state", async () => {
  const { store } = setup();
  await assert.rejects(intake(store, "owner", { expectedStatus: "ACKNOWLEDGED" }),
    e => e instanceof SosIntakeError && e.code === "failed-precondition");
});

test("intake throttles new incidents per authenticated actor", async () => {
  const { store } = setup();
  for (let i = 0; i < 3; i++) await intake(store, "owner", { incidentId: `sos_${i}` });
  await assert.rejects(intake(store, "owner", { incidentId: "sos_3" }),
    e => e instanceof SosIntakeError && e.code === "resource-exhausted");
});

test("dispatch claim exposes the verified raiser only for authenticated origins", async () => {
  const { db, store } = setup();
  await intake(store, "worker");
  const claim = await claimSosDispatch(store, "sos_j", NOW + 1000);
  assert.equal(claim.allowed, true);
  assert.equal(claim.data.verifiedRaiserUid, "worker");
});

test("legacy origins stay unattributed through dispatch claim", async () => {
  const { db, store } = setup();
  await intake(store, "owner", { originMode: "legacy_mirror" });
  const claim = await claimSosDispatch(store, "sos_j", NOW + 1000);
  assert.equal(claim.allowed, true);
  assert.equal(claim.data.verifiedRaiserUid, "");
});

// REM-034 — "Implement real SOS dispatch" (priority CRITICAL).
//
// `sosIntake.ts` is the server-side door an emergency alarm comes through. It decides who may raise one,
// binds the alarm to the job it is about, refuses replay of an incident identity, and throttles new
// alarms per account. A branch-coverage run measured it at 78.72% branch coverage: the refusals that
// matter most — the ones an attacker or a retry storm would hit — were the unreached paths.
//
// `sosIntake.test.mjs` covers the happy path, the legacy mirror, a non-participant, an invalid latitude,
// a missing job, a retry of a live incident, a missing incident with lifecycle state, the throttle
// refusal, and the dispatch claim. This file covers the rest of the boundary.
//
// NO PRODUCTION CODE WAS CHANGED FOR THIS FILE. Every assertion describes behaviour that already exists.
// No SMS is sent, no provider is called, no operator is invented and no alarm is raised anywhere real.

import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { firestoreStore } from "../lib/messaging/service.js";
import { recordAuthenticatedSos, sosOriginPath, SosIntakeError } from "../lib/sosIntake.js";

const NOW = Date.UTC(2026, 10, 24, 12);
const JOB = { postedByUid: "owner", assignedProviderUid: "worker", district: "Kampala" };

const setup = (seed = {}, job = JOB) => {
  const db = new FakeFirestore({ jobs: { j: job }, ...seed });
  return { db, store: firestoreStore(db) };
};

const intake = (store, actor, extra = {}) => recordAuthenticatedSos(store, actor, {
  incidentId: "sos_j",
  jobId: "j",
  latitude: 0.3,
  longitude: 32.6,
  originMode: "authenticated_raise",
  expectedStatus: "ACTIVE",
  ...extra,
}, NOW);

const isIntake = (code) => (error) => error instanceof SosIntakeError && error.code === code;

// --- the store contract ---------------------------------------------------------------------------

test("REM-034: intake refuses a store that cannot transact, rather than half-writing an alarm", async () => {
  // An alarm that is created but not bound to its rate counter and origin record cannot be trusted for
  // replay or throttling, and a half-written SOS is worse than a refused one. The module requires a
  // transactional store and says so rather than degrading.
  await assert.rejects(
    recordAuthenticatedSos({}, "owner", {
      incidentId: "sos_j", jobId: "j", latitude: 0.3, longitude: 32.6,
      originMode: "authenticated_raise", expectedStatus: "ACTIVE",
    }, NOW),
    /requires a transactional store/,
  );
  await assert.rejects(
    recordAuthenticatedSos({ atomic: null }, "owner", { incidentId: "sos_j", jobId: "j" }, NOW),
    /requires a transactional store/,
  );
});

// --- identity shape: the ids are keys, so their shape is a security property -----------------------

test("REM-034: malformed incident, job and actor identifiers are refused", async () => {
  const { db, store } = setup();
  const bad = ["", " ", " leading", "trailing ", "a/b", ".", "..", "x".repeat(181)];
  for (const value of bad) {
    await assert.rejects(intake(store, "owner", { incidentId: value }), isIntake("invalid-argument"), `incidentId=${JSON.stringify(value)}`);
    await assert.rejects(intake(store, "owner", { jobId: value }), isIntake("invalid-argument"), `jobId=${JSON.stringify(value)}`);
    // The actor uid comes from the verified server adapter, never the request — a malformed one means
    // the adapter is wrong, and that must not become a writable path under a traversal-shaped id.
    await assert.rejects(intake(store, value), isIntake("invalid-argument"), `actorUid=${JSON.stringify(value)}`);
  }
  // Nothing was written by any of the refusals.
  assert.equal(db.rows("sosIncidents").size, 0);
  assert.equal(db.rows("sos_incident_origins").size, 0);
});

test("REM-034: the identifier length bound is inclusive at 180 and refuses 181", async () => {
  const { db, store } = setup();
  await intake(store, "owner", { incidentId: "i".repeat(180), jobId: "j" });
  assert.equal(db.rows("sosIncidents").size, 1);
  await assert.rejects(intake(store, "owner", { incidentId: "i".repeat(181), jobId: "j" }), isIntake("invalid-argument"));
  assert.equal(db.rows("sosIncidents").size, 1);
});

// --- location and lifecycle shape -----------------------------------------------------------------

test("REM-034: a non-finite or out-of-range location is refused, never rounded to a guess", async () => {
  const { db, store } = setup();
  for (const [field, value] of [
    ["latitude", Number.NaN],
    ["latitude", Number.POSITIVE_INFINITY],
    ["latitude", -91],
    ["latitude", "0.3"],
    ["longitude", Number.NaN],
    ["longitude", Number.NEGATIVE_INFINITY],
    ["longitude", 181],
    ["longitude", -181],
    ["longitude", null],
  ]) {
    await assert.rejects(
      intake(store, "owner", { [field]: value }),
      isIntake("invalid-argument"),
      `${field}=${String(value)}`,
    );
  }
  // The exact bounds are permitted: 90 and 180 are real places, not errors.
  await intake(store, "owner", { incidentId: "sos_edge", latitude: 90, longitude: 180 });
  assert.equal(db.rows("sosIncidents").size, 1);
});

test("REM-034: an unknown lifecycle state or origin mode is refused rather than defaulted", async () => {
  const { store } = setup();
  for (const expectedStatus of ["BOGUS", "active", "", null, undefined, 1]) {
    await assert.rejects(intake(store, "owner", { expectedStatus }), isIntake("invalid-argument"), `expectedStatus=${String(expectedStatus)}`);
  }
  for (const originMode of ["BOGUS", "", null, undefined, "AUTHENTICATED_RAISE"]) {
    await assert.rejects(intake(store, "owner", { originMode }), isIntake("invalid-argument"), `originMode=${String(originMode)}`);
  }
  // An unusable clock is refused: the alarm's own timestamp is evidence.
  await assert.rejects(
    recordAuthenticatedSos(store, "owner", {
      incidentId: "sos_j", jobId: "j", latitude: 0.3, longitude: 32.6,
      originMode: "authenticated_raise", expectedStatus: "ACTIVE",
    }, Number.NaN),
    isIntake("invalid-argument"),
  );
});

// --- ownership binding ----------------------------------------------------------------------------

test("REM-034: a job whose owner cannot be identified refuses the alarm", async () => {
  // Without an owner there is nobody to alert, and an alarm nobody receives is a false promise. This is
  // a failed precondition rather than a permission error, because the caller may well be legitimate.
  for (const job of [{ assignedProviderUid: "worker" }, { postedByUid: "   ", assignedProviderUid: "worker" }, { postedByUid: 7 }]) {
    const { db, store } = setup({}, job);
    await assert.rejects(intake(store, "worker"), isIntake("failed-precondition"), JSON.stringify(job));
    assert.equal(db.rows("sosIncidents").size, 0);
  }
});

test("REM-034: the legacy clientId spelling still identifies the owner", async () => {
  // Older job documents carry `clientId` instead of `postedByUid`. A guard that only knew the new
  // spelling would refuse every real alarm on a legacy job — the same class of defect the repository
  // records as REM-109.
  const { db, store } = setup({}, { clientId: "legacy_owner", assignedProviderUid: "worker", district: "Kampala" });
  await intake(store, "legacy_owner");
  const incident = (await db.doc("sosIncidents/sos_j").get()).data();
  assert.equal(incident.postedByUid, "legacy_owner");
  assert.equal(incident.jobOwnerUid, "legacy_owner");
});

// --- replay protection ----------------------------------------------------------------------------

test("REM-034: an incident identity already bound to another job is refused", async () => {
  // This is the replay guard: reusing an incident id must not let a second job inherit an alarm, or an
  // operator reading the dispatch queue would be looking at the wrong address.
  const { db, store } = setup({ sosIncidents: { sos_j: { id: "sos_j", jobId: "other_job", status: "ACTIVE" } } });
  await assert.rejects(intake(store, "owner"), isIntake("permission-denied"));
  assert.equal((await db.doc("sosIncidents/sos_j").get()).data().jobId, "other_job");
});

test("REM-034: a retry of a live incident is accepted while a closed one is refused", async () => {
  // ACTIVE may be retried into ACKNOWLEDGED (an operator picked it up while the caller retried), but a
  // CLEARED incident is over and must not be reopened by a retry.
  const live = setup({ sosIncidents: { sos_j: { id: "sos_j", jobId: "j", status: "ACKNOWLEDGED" } } });
  assert.deepEqual(await intake(live.store, "owner"), { recorded: true, existing: true });

  const closed = setup({ sosIncidents: { sos_j: { id: "sos_j", jobId: "j", status: "CLEARED" } } });
  await assert.rejects(intake(closed.store, "owner"), isIntake("failed-precondition"));

  // A caller expecting a specific lifecycle state gets it, exactly.
  const matching = setup({ sosIncidents: { sos_j: { id: "sos_j", jobId: "j", status: "ACKNOWLEDGED" } } });
  assert.deepEqual(
    await intake(matching.store, "owner", { expectedStatus: "ACKNOWLEDGED" }),
    { recorded: true, existing: true },
  );
  const mismatched = setup({ sosIncidents: { sos_j: { id: "sos_j", jobId: "j", status: "ACTIVE" } } });
  await assert.rejects(intake(mismatched.store, "owner", { expectedStatus: "ACKNOWLEDGED" }), isIntake("failed-precondition"));
});

test("REM-034: an incident identity whose origin record survives cannot be re-minted", async () => {
  // The origin document is written once per incident and never deleted. If the incident itself is gone
  // but the origin remains, the id is spent: a caller must not be able to recreate an alarm that support
  // has already seen and closed.
  const { db, store } = setup();
  await db.doc(sosOriginPath("sos_j")).set({ actorUid: "owner", submittedByUid: "owner", jobId: "j", source: "authenticated_callable", recordedAt: NOW - 1000 });
  await assert.rejects(intake(store, "owner"), isIntake("failed-precondition"));
  assert.equal(db.rows("sosIncidents").size, 0);
});

// --- the rate counter is trusted only when it is well-formed ---------------------------------------

test("REM-034: a corrupt rate counter fails loudly instead of resetting the throttle", async () => {
  // A counter that cannot be read is not the same as a counter that is zero. Treating corruption as
  // "reset" would hand an attacker unlimited alarms by poisoning the counter; treating it as "exhausted"
  // would silently deny a real emergency. The module refuses and lets the caller surface an error.
  for (const counter of [
    { count: -1, windowStart: NOW },
    { count: 1.5, windowStart: NOW },
    { count: 1, windowStart: "now" },
    { count: 1, windowStart: Number.NaN },
    { count: "1", windowStart: NOW },
  ]) {
    const { db, store } = setup({ "users/owner/sosRateLimits": { intake: counter } });
    await assert.rejects(intake(store, "owner"), /Invalid SOS intake counter/, JSON.stringify(counter));
    assert.equal(db.rows("sosIncidents").size, 0);
  }
});

test("REM-034: an exhausted throttle writes no incident and no origin", async () => {
  // The refusal must be complete: an incident row without an origin row would bypass the replay guard on
  // the next attempt, and an origin row without an incident would spend an id for nothing.
  const { db, store } = setup({ "users/owner/sosRateLimits": { intake: { count: 3, windowStart: NOW } } });
  await assert.rejects(intake(store, "owner"), isIntake("resource-exhausted"));
  assert.equal(db.rows("sosIncidents").size, 0);
  assert.equal(db.rows("sos_incident_origins").size, 0);
});

// --- the recorded incident is complete enough for dispatch ------------------------------------------

test("REM-034: absent optional job fields are stored as empty, never as undefined or a guess", async () => {
  // The dispatch planner and the message builder read these straight off the record. An `undefined` that
  // serialises away would make the record silently different in Firestore than in the writer's head.
  const { db, store } = setup({}, { postedByUid: "owner" });
  await intake(store, "owner");
  const incident = (await db.doc("sosIncidents/sos_j").get()).data();
  assert.equal(incident.assignedProviderUid, "");
  assert.equal(incident.district, "");
  assert.equal(incident.status, "ACTIVE");
  assert.equal(incident.latitude, 0.3);
  assert.equal(incident.longitude, 32.6);
  assert.equal(incident.raisedAt, NOW);
  assert.equal(incident.id, "sos_j");
  assert.equal(incident.jobId, "j");

  // A non-string provider field must not be copied through as an object.
  const numeric = setup({}, { postedByUid: "owner", assignedProviderUid: 42, district: 99 });
  await numeric.store.atomic(async () => {});
  await intake(numeric.store, "owner");
  const second = (await numeric.db.doc("sosIncidents/sos_j").get()).data();
  assert.equal(second.assignedProviderUid, "");
  assert.equal(second.district, "");
});

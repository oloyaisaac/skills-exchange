/**
 * REM-093: the incident callables were gated on `admin: true` and nothing else.
 *
 * `adminRoles.ts` declares 21 capabilities and a grant matrix that says, in as many words,
 * `incident.read` belongs to `safety_officer` (plus `super_admin`'s wildcard) and that `support_officer`
 * has NO incident capability at all. Until this change that sentence was documentation: every one of
 * these four callables authorised on the flat claim, so a support officer -- whose role exists to look
 * at an account and resolve a complaint -- could read the live SOS queue (precise GPS of a person who
 * just pressed the alarm) and could acknowledge or clear the incident.
 *
 * What is pinned here, and why each one is at the callable level rather than the module level:
 *
 *   - the REFUSAL names the capability, so an operator learns which role they need;
 *   - the refusal happens BEFORE anything is written. A gate that runs after the state change would
 *     look identical in a unit test of the module and would still be a hole;
 *   - a `safety_officer` still works, because narrowing a gate until the people who do the job cannot
 *     do it is not a fix;
 *   - a legacy `admin: true` token with no `adminRoles` still works. That is the migration boundary:
 *     the 15 flat-gated callables and the seven deployed administrators were authorised by that claim
 *     alone, and a deployment that locked them out at once would be an outage, not a hardening.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid, adminRoles: roles } } });

const SAFETY = TOKEN("safety_1", ["safety_officer"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);
const PAYMENTS = TOKEN("payments_1", ["payment_administrator"]);
const AUDITOR = TOKEN("auditor_1", ["read_only_auditor"]);
const SOS_QUEUE_PURPOSE_REF = "operator_sos_queue_refresh";
/** Pre-migration administrator: verified admin claim, no role list. */
const LEGACY = { auth: { uid: "legacy_admin_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "legacy_admin_1" } } };
const NOT_ADMIN = { auth: { uid: "worker_1", token: {} } };

const INCIDENT = {
  status: "ACTIVE",
  raisedAt: Date.now() - 60_000,
  raisedByUid: "resident_1",
  latitude: 0.3476,
  longitude: 32.5825,
  district: "Kampala",
};

function seeded(extra = {}) {
  return {
    sosIncidents: { sos_1: { ...INCIDENT } },
    ...extra,
  };
}

function withBackend(seed = seeded()) {
  const fake = new FakeFirestore(seed);
  return { fake, load: () => loadBackendWithFakeFirestore(fake) };
}

/** Every write the callable made to `collection`, whatever its operation. */
function writes(fake, collection) {
  return fake.writes.filter((entry) => entry.collection === collection);
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return errorCodeAndDetails(error);
  }
  assert.fail("the callable resolved; it must have refused");
}

test("a support officer cannot acknowledge a live emergency", async () => {
  // The grant matrix gives `support_officer` user.read, privacy.request.read and audit.read. It has
  // never had `incident.investigate`; the flat claim was the only reason this worked.
  const { fake, load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(lib.acknowledgeSos.run({ sosIncidentId: "sos_1" }, SUPPORT));
  assert.equal(refused.code, "permission-denied");
  assert.match(refused.message, /incident\.investigate/);

  // Fail-before, checked on the data: the incident is untouched and no audit line claims a review
  // happened. A refusal that had already moved the incident would read as success in the response and
  // as a covered-up gap in the trail.
  assert.deepEqual(writes(fake, "sosIncidents"), []);
  assert.deepEqual(writes(fake, "admin_audit"), []);
});

test("a payment administrator cannot read, acknowledge or clear an emergency", async () => {
  // This is the role the matrix's own comment singles out as money-only. Nothing about releasing
  // escrow should let an account see where a person pressed SOS.
  const { fake, load } = withBackend();
  const { lib } = await load();

  const queue = await refusal(lib.getSosQueue.run({ status: "ACTIVE", purposeRef: SOS_QUEUE_PURPOSE_REF }, PAYMENTS));
  assert.equal(queue.code, "permission-denied");
  assert.match(queue.message, /incident\.read/);

  const ack = await refusal(lib.acknowledgeSos.run({ sosIncidentId: "sos_1" }, PAYMENTS));
  assert.equal(ack.code, "permission-denied");
  assert.match(ack.message, /incident\.investigate/);

  const cleared = await refusal(lib.resolveSosIncident.run({ sosIncidentId: "sos_1" }, PAYMENTS));
  assert.equal(cleared.code, "permission-denied");
  assert.match(cleared.message, /incident\.investigate/);

  const metrics = await refusal(lib.getSafetyMetrics.run({ windowDays: 30 }, PAYMENTS));
  assert.equal(metrics.code, "permission-denied");
  assert.match(metrics.message, /incident\.read/);

  assert.deepEqual(writes(fake, "sosIncidents"), []);
  assert.deepEqual(writes(fake, "admin_audit"), []);
});

test("a read-only auditor may not read the live queue without incident.read", async () => {
  // `read_only_auditor` holds user.read and audit.read. Audit access is not emergency access: the
  // ledger a reviewer reads is retrospective, while this queue is a live location.
  const { fake, load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(lib.getSosQueue.run({ purposeRef: SOS_QUEUE_PURPOSE_REF }, AUDITOR));
  assert.equal(refused.code, "permission-denied");
  assert.match(refused.message, /incident\.read/);
  assert.deepEqual(writes(fake, "sensitive_access_ledger"), []);
});

test("a safety officer can acknowledge and then clear the same incident", async () => {
  // The sequence the SOS feature exists for (REM-038): acknowledge the review step, then clear.
  const { fake, load } = withBackend();
  const { lib } = await load();

  const acked = await lib.acknowledgeSos.run({ sosIncidentId: "sos_1" }, SAFETY);
  assert.equal(acked.success, true);
  assert.equal(fake.rows("sosIncidents").get("sos_1").status, "ACKNOWLEDGED");
  assert.equal(fake.rows("sosIncidents").get("sos_1").acknowledgedBy, "safety_1");

  const cleared = await lib.resolveSosIncident.run({ sosIncidentId: "sos_1" }, SAFETY);
  assert.equal(cleared.success, true);
  assert.equal(fake.rows("sosIncidents").get("sos_1").status, "CLEARED");
  assert.equal(fake.rows("sosIncidents").get("sos_1").clearedBy, "safety_1");

  // Both actions are attributed, and the ids sort in the order they happened.
  const audit = [...fake.rows("admin_audit").keys()].sort();
  assert.deepEqual(audit, ["SOS_ACKNOWLEDGED_sos_1_0001", "SOS_CLEARED_sos_1_0001"]);
});

test("a safety officer reads the queue, and the read is still recorded", async () => {
  // REM-081 wired the sensitive-read ledger to this callable. The capability gate is a second lock on
  // the same door, not a replacement: the ledger says who looked, the gate says who may.
  const { fake, load } = withBackend();
  const { lib } = await load();
  const result = await lib.getSosQueue.run({ status: "ACTIVE", purposeRef: SOS_QUEUE_PURPOSE_REF }, SAFETY);
  assert.equal(result.success, true);
  assert.equal(result.incidents.length, 1);
  assert.equal(result.incidents[0].id, "sos_1");

  const ledgers = [...fake.rows("sensitive_access_ledger").values()];
  assert.equal(ledgers.length, 1);
  assert.equal(ledgers[0].entries.length, 1);
  assert.equal(ledgers[0].entries[0].recordType, "sos_incident");
  assert.equal(ledgers[0].entries[0].outcome, "GRANTED");
  assert.equal(ledgers[0].entries[0].actorUid, "safety_1");
  assert.equal(ledgers[0].entries[0].purposeRef, SOS_QUEUE_PURPOSE_REF);
});

test("the SOS queue rejects invalid purposes before reading and never logs caller-supplied text", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  for (const data of [{}, { purposeRef: "NIN-PRIVATE-123" }]) {
    const refused = await refusal(lib.getSosQueue.run(data, SAFETY));
    assert.equal(refused.code, "invalid-argument");
    assert.match(refused.message, /valid purpose reference/i);
  }

  assert.equal(fake.reads.some((read) => read.collection === "sosIncidents"), false);
  const entries = [...fake.rows("sensitive_access_ledger").values()].flatMap((row) => row.entries ?? []);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.map((entry) => entry.denialReason).sort(), ["invalid_purpose", "purpose_required"]);
  assert.ok(entries.every((entry) => entry.outcome === "DENIED" && entry.purposeRef === SOS_QUEUE_PURPOSE_REF));
  assert.doesNotMatch(JSON.stringify(entries), /NIN-PRIVATE-123/);
});

test("a safety officer receives no SOS data when the sensitive-read audit commit fails", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  const originalRunTransaction = fake.runTransaction.bind(fake);
  fake.runTransaction = (callback, ...args) => originalRunTransaction((tx) => callback({
    ...tx,
    get: async (ref) => {
      if (ref.collectionPath === "sensitive_access_ledger") throw new Error("injected sensitive-read audit failure");
      return tx.get(ref);
    },
  }), ...args);

  const refused = await refusal(lib.getSosQueue.run({ purposeRef: SOS_QUEUE_PURPOSE_REF }, SAFETY));
  assert.equal(refused.code, "internal");
  assert.match(refused.message, /could not be audited/i);
  assert.match(refused.message, /no incident data was returned/i);
  assert.deepEqual(writes(fake, "sensitive_access_ledger"), []);
});

test("a safety officer reads the metrics", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  const metrics = await lib.getSafetyMetrics.run({ windowDays: 30 }, SAFETY);
  assert.equal(metrics.sosRaised, 1);
  assert.equal(metrics.sosUnacknowledged, 1);
});

test("the pre-migration admin claim still passes every incident gate", async () => {
  // The hardening must not become an outage. `actorFromToken` resolves a token with no `adminRoles` to
  // LEGACY_ADMIN_ROLES -- every capability -- precisely so this claim keeps working while roles are
  // rolled out. If this test ever fails, the deployment order is wrong, not the test.
  const { fake, load } = withBackend();
  const { lib } = await load();

  const queue = await lib.getSosQueue.run({ status: "ACTIVE", purposeRef: SOS_QUEUE_PURPOSE_REF }, LEGACY);
  assert.equal(queue.success, true);
  const metrics = await lib.getSafetyMetrics.run({ windowDays: 30 }, LEGACY);
  assert.equal(metrics.sosRaised, 1);
  const acked = await lib.acknowledgeSos.run({ sosIncidentId: "sos_1" }, LEGACY);
  assert.equal(acked.success, true);
  const cleared = await lib.resolveSosIncident.run({ sosIncidentId: "sos_1" }, LEGACY);
  assert.equal(cleared.success, true);
  assert.equal(fake.rows("sosIncidents").get("sos_1").status, "CLEARED");
});

test("a caller who is not an administrator at all is refused with the same reason as before", async () => {
  // `requireCapability` runs `authorizeAdmin` first. A worker with no admin claim must still get
  // `permission-denied`, not `unauthenticated` and not a capability lecture -- their refusal reason is
  // part of the app's error handling and must not change because the gate moved.
  const { fake, load } = withBackend();
  const { lib } = await load();
  for (const call of [
    () => lib.acknowledgeSos.run({ sosIncidentId: "sos_1" }, NOT_ADMIN),
    () => lib.resolveSosIncident.run({ sosIncidentId: "sos_1" }, NOT_ADMIN),
    () => lib.getSosQueue.run({ purposeRef: SOS_QUEUE_PURPOSE_REF }, NOT_ADMIN),
    () => lib.getSafetyMetrics.run({ windowDays: 30 }, NOT_ADMIN),
  ]) {
    const refused = await refusal(call());
    assert.equal(refused.code, "permission-denied");
  }
  assert.deepEqual(writes(fake, "sosIncidents"), []);
});

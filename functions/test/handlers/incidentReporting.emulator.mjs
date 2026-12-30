/**
 * INCIDENT-01: filing a safety incident, against the real Firestore emulator.
 *
 * `incidentReporting.ts` decided which severities freeze an account and what SLA a triage owes, and
 * nothing imported it. (`reports` has its own shipped pipeline in `fileReport`/`reports.ts`; an
 * incident is a different record -- it carries a severity that freezes an account -- so it lives in
 * `safety_incidents`.) So in the shipped
 * product there was no way to report a safety incident at all: the SOS button paged a personal
 * contact, and everything the safety policy promised -- a record, a triage, a freeze, a page to the
 * safety officer -- had no entry point. Every test in `incidentReporting.test.mjs` passed the whole
 * time, because they test the module, and the module was unreachable.
 *
 * These tests assert what the CALLABLE does, which is what makes the policy real:
 *
 *  - a valid report is written, and it is the reporter's id that is recorded;
 *  - the reporter is never able to name themselves as the subject (the policy refuses it), so a
 *    report cannot lock its own author out;
 *  - a HIGH report freezes the named account by writing an enforcement record whose `revoked` list
 *    comes from `enforcement.ts` -- the freeze is real, not a flag this callable invented;
 *  - a CRITICAL report also pages the safety officer through the channel the monitors already use;
 *  - a LOW report writes the report and freezes nobody;
 *  - no subject means no freeze (there is nobody to freeze);
 *  - the incident id is generated, never supplied, so a caller cannot overwrite another report.
 *
 * Run with `npm run test:handlers` under
 * `firebase emulators:exec --only firestore --project demo-skills-exchange`.
 */
const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.FIREBASE_CONFIG = process.env.FIREBASE_CONFIG || JSON.stringify({ projectId: PROJECT_ID });
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";

import test from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import functionsTest from "firebase-functions-test";

const lib = await import("../../lib/index.js");

const REPORTER = "reporter-uid-incident";
const SUBJECT = "subject-uid-incident";

const report = (callerUid, data) =>
  functionsTest({ projectId: PROJECT_ID }).wrap(lib.reportIncident)(data, {
    auth: callerUid ? { uid: callerUid, token: {} } : undefined,
  });

async function reset(db) {
  for (const name of [
    "safety_incidents",
    "enforcement_records",
    "sms_admin_alerts",
    "providers",
    "admin_audit",
    "jobs",
    "callable_rate_limits",
  ]) {
    const snap = await db.collection(name).get().catch(() => ({ docs: [] }));
    await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  }
}

const narrative = "The worker threatened me when I asked about the quote and I want this recorded.";
const INCIDENT_JOB = "incident-job-for-emulator";

async function seedIncidentJob(db, { subjectIsResident = false } = {}) {
  await db.collection("jobs").doc(INCIDENT_JOB).set({
    postedByUid: subjectIsResident ? SUBJECT : REPORTER,
    assignedProviderUid: subjectIsResident ? REPORTER : SUBJECT,
    status: "IN_PROGRESS",
  });
}

test("a valid report is written, attributed to the reporter, and returns a reference", async () => {
  const db = admin.firestore();
  await reset(db);

  const result = await report(REPORTER, {
    type: "assault_or_threat",
    severity: "LOW",
    narrative,
  });

  assert.equal(result.success, true);
  assert.ok(result.reference, "the reporter needs a reference to quote back");

  const doc = (await db.collection("safety_incidents").doc(result.incidentId).get()).data();
  assert.equal(doc.reporterUid, REPORTER);
  assert.equal(doc.status, "REPORTED");
  assert.equal(doc.type, "assault_or_threat");
  assert.equal(doc.severity, "LOW");
  // A LOW report is a record and nothing else.
  assert.equal(doc.immediateAction, "NONE");
  assert.equal(doc.enforcementRef, undefined, "a LOW report must not freeze anyone");
});

test("an unauthenticated caller is refused", async () => {
  const db = admin.firestore();
  await reset(db);
  await assert.rejects(
    () => report(null, { type: "harassment", severity: "HIGH", narrative }),
    (error) => error.code === "unauthenticated",
  );
});

test("a report cannot name its own author, so it cannot lock the reporter out", async () => {
  // The policy refuses this, and the callable surfaces that refusal. A self-report that froze the
  // author would turn the safety channel into a way to be silenced by your own report.
  const db = admin.firestore();
  await reset(db);
  await seedIncidentJob(db);

  await assert.rejects(
    () => report(REPORTER, { type: "harassment", severity: "HIGH", narrative, subjectUid: REPORTER, jobId: INCIDENT_JOB }),
    (error) => error.code === "invalid-argument" && /its own author/i.test(String(error.message)),
  );

  const docs = await db.collection("safety_incidents").get();
  assert.equal(docs.size, 0, "a refused report must write nothing");
});

test("a narrative shorter than the policy's minimum is refused", async () => {
  const db = admin.firestore();
  await reset(db);
  await assert.rejects(
    () => report(REPORTER, { type: "harassment", severity: "HIGH", narrative: "too short" }),
    (error) => error.code === "invalid-argument",
  );
});

test("a HIGH report freezes the named account with the capability list from enforcement.ts", async () => {
  const db = admin.firestore();
  await reset(db);
  await seedIncidentJob(db);

  const result = await report(REPORTER, {
    type: "theft_or_property_damage",
    severity: "HIGH",
    narrative,
    subjectUid: SUBJECT,
    jobId: INCIDENT_JOB,
  });

  assert.equal(result.immediateAction, "FREEZE_ACCOUNT");

  const docs = await db.collection("enforcement_records").get();
  assert.equal(docs.size, 1, "a HIGH report must create exactly one enforcement record");
  const record = docs.docs[0].data();

  assert.equal(record.targetUid, SUBJECT);
  assert.equal(record.action, "SUSPENSION");
  assert.equal(record.policyRef, "SAFETY_INCIDENT");
  // The capability list must be the one `enforcement.ts` defines for a SUSPENSION, not a second
  // opinion invented here. `sign_in` is deliberately NOT in it: §18(2) requires the frozen person to
  // be able to log in and appeal.
  assert.deepEqual(
    [...record.revoked].sort(),
    ["accept_job", "post_job", "receive_payout", "send_message", "submit_review"].sort(),
  );
  assert.ok(!record.revoked.includes("sign_in"), "a frozen account must still be able to sign in");
  assert.equal(record.appealable, true, "the frozen person must be able to challenge it");
  // A freeze with no expiry is a permanent ban decided by an algorithm.
  assert.ok(record.expiresAt > record.issuedAt, "an intake freeze is temporary and says when it ends");

  // The record points back at the report, so an investigator can find the evidence.
  assert.equal(record.sourceIncidentId, result.incidentId);

  // And the report records the freeze it caused.
  const doc = (await db.collection("safety_incidents").doc(result.incidentId).get()).data();
  assert.equal(doc.enforcementRef, record.enforcementRef);
});

test("a HIGH report actually stops the worker accepting work, not just records a freeze", async () => {
  // The record alone freezes nothing. `eligibility.exclusionReason` checks `providers/{uid}.suspended`,
  // a field NOTHING in this codebase writes, and the dispatcher's real gate is `isActivated`. So the
  // freeze has to land on the field the dispatcher honours, or the whole mechanism is a document in a
  // collection nobody reads.
  const db = admin.firestore();
  await reset(db);
  await seedIncidentJob(db);
  await db.collection("providers").doc(SUBJECT).set({
    userId: SUBJECT,
    isActivated: true,
    category: "plumbing",
  });

  await report(REPORTER, {
    type: "assault_or_threat",
    severity: "HIGH",
    narrative,
    subjectUid: SUBJECT,
    jobId: INCIDENT_JOB,
  });

  const provider = (await db.collection("providers").doc(SUBJECT).get()).data();
  assert.equal(provider.isActivated, false, "a frozen worker must lose the flag the dispatcher reads");
  assert.ok(provider.suspendedByIncident, "the provider record must say which incident froze it");

  // And the suspension names the worker. Revoking a worker's income with no attributable record is
  // the defect the audit guard exists for; an automatic freeze is still a decision about a person.
  const audits = await db.collection("admin_audit").get();
  const suspend = audits.docs.map((d) => d.data()).find((r) => r.action === "WORKER_SUSPEND");
  assert.ok(suspend, "a safety freeze must leave a WORKER_SUSPEND record");
  assert.equal(suspend.targetUid, SUBJECT, "the record must name the worker it was applied to");
  assert.equal(suspend.actor, "system:safety-intake", "the actor is the policy, not the reporter");
  assert.doesNotMatch(String(suspend.actor), /reporter|admin_uid/, "the reporter must not be credited");
});

test("a HIGH report does not invent a provider record for a resident", async () => {
  // A resident has no bidding access to revoke. Creating a provider document for them would turn a
  // safety report into a worker profile.
  const db = admin.firestore();
  await reset(db);
  await seedIncidentJob(db, { subjectIsResident: true });

  await report(REPORTER, {
    type: "harassment",
    severity: "HIGH",
    narrative,
    subjectUid: SUBJECT,
    jobId: INCIDENT_JOB,
  });

  const provider = await db.collection("providers").doc(SUBJECT).get();
  assert.equal(provider.exists, false, "a report must not create a provider document");
  // The enforcement record is still written: the freeze is recorded even when there is nothing to
  // suspend, so a later activation can be checked against it.
  assert.equal((await db.collection("enforcement_records").get()).size, 1);
});

test("a CRITICAL report also pages the safety officer", async () => {
  const db = admin.firestore();
  await reset(db);
  await seedIncidentJob(db);

  const result = await report(REPORTER, {
    type: "assault_or_threat",
    severity: "CRITICAL",
    narrative,
    subjectUid: SUBJECT,
    jobId: INCIDENT_JOB,
  });

  assert.equal(result.immediateAction, "FREEZE_AND_PAGE_SAFETY_OFFICER");

  const alerts = await db.collection("sms_admin_alerts").get();
  assert.equal(alerts.size, 1, "a CRITICAL incident must not wait for someone to open a dashboard");
  const alert = alerts.docs[0].data();
  assert.equal(alert.kind, "SAFETY_INCIDENT_CRITICAL");
  assert.equal(alert.incidentId, result.incidentId);
  // The page is an SMS: it must not carry the narrative, which may name a person who has not been
  // told they are the subject.
  const serialised = JSON.stringify(alert);
  assert.ok(!serialised.includes("threatened"), "the page must not reproduce the narrative");
});

test("a report with no subject freezes nobody", async () => {
  // A person who felt unsafe at a location reports it without naming anyone. There is nobody to
  // freeze, and freezing the reporter is not a thing the product may ever do.
  const db = admin.firestore();
  await reset(db);

  const result = await report(REPORTER, {
    type: "unsafe_conditions",
    severity: "CRITICAL",
    narrative,
  });

  assert.equal(result.success, true);
  assert.equal(result.immediateAction, "PAGE_SAFETY_OFFICER");
  assert.match(result.message, /no account was frozen/i);
  assert.match(result.message, /safety officer has been paged/i);
  assert.doesNotMatch(result.message, /account you named cannot accept new work/i);

  const records = await db.collection("enforcement_records").get();
  assert.equal(records.size, 0, "no subject means no freeze");
  const incident = (await db.collection("safety_incidents").doc(result.incidentId).get()).data();
  assert.equal(incident.immediateAction, "PAGE_SAFETY_OFFICER");
  // The page still goes out: a critical incident at a location is still critical.
  const alerts = await db.collection("sms_admin_alerts").get();
  assert.equal(alerts.size, 1);
});

test("the incident id is generated, never chosen by the caller", async () => {
  // A caller-supplied id would let an author overwrite a report they do not own, and reports are
  // immutable safety records.
  const db = admin.firestore();
  await reset(db);

  const first = await report(REPORTER, {
    type: "fraud_or_scam",
    severity: "LOW",
    narrative,
    incidentId: "my-chosen-id",
  });
  assert.notEqual(first.incidentId, "my-chosen-id");

  const doc = (await db.collection("safety_incidents").doc(first.incidentId).get()).data();
  assert.equal(doc.reporterUid, REPORTER);
  const hijack = await db.collection("safety_incidents").doc("my-chosen-id").get();
  assert.equal(hijack.exists, false, "the supplied id must not be used");
});

test("an unknown incident type is refused before anything is written", async () => {
  const db = admin.firestore();
  await reset(db);
  await seedIncidentJob(db);
  await assert.rejects(
    () => report(REPORTER, { type: "not_a_real_type", severity: "HIGH", narrative, subjectUid: SUBJECT, jobId: INCIDENT_JOB }),
    (error) => error.code === "invalid-argument",
  );
  assert.equal((await db.collection("safety_incidents").get()).size, 0);
  assert.equal((await db.collection("enforcement_records").get()).size, 0);
});

test("an unknown severity is refused, so nothing can carry an unfreezable 'CRITICAL!'", async () => {
  const db = admin.firestore();
  await reset(db);
  await seedIncidentJob(db);
  await assert.rejects(
    () => report(REPORTER, { type: "harassment", severity: "critical", narrative, subjectUid: SUBJECT, jobId: INCIDENT_JOB }),
    (error) => error.code === "invalid-argument",
  );
  assert.equal((await db.collection("enforcement_records").get()).size, 0);
});

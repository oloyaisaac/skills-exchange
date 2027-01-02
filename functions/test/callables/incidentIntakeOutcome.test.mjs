/**
 * INCIDENT-01: the callable must report the action it actually took, not the severity's intended action.
 *
 * A HIGH/CRITICAL report with no subject cannot freeze an account. CRITICAL still pages the safety officer,
 * so the response needs a page-only action rather than a false freeze claim.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const REPORTER = { auth: { uid: "reporter-no-subject", token: {} } };
const NARRATIVE = "The place was unsafe, poorly lit, and I could not safely continue the visit.";

test("HIGH/CRITICAL reports without a subject never claim a freeze; CRITICAL still reports the page", async () => {
  const store = new FakeFirestore();
  const { lib } = await loadBackendWithFakeFirestore(store);

  const high = await lib.reportIncident.run(
    { type: "unsafe_conditions", severity: "HIGH", narrative: NARRATIVE },
    REPORTER,
  );
  const critical = await lib.reportIncident.run(
    { type: "unsafe_conditions", severity: "CRITICAL", narrative: NARRATIVE },
    REPORTER,
  );

  assert.equal(high.immediateAction, "NONE");
  assert.doesNotMatch(high.message, /frozen|freeze|cannot accept new work/i);
  assert.equal(critical.immediateAction, "PAGE_SAFETY_OFFICER");
  assert.match(critical.message, /no account was frozen/i);
  assert.match(critical.message, /safety officer has been paged/i);
  assert.doesNotMatch(critical.message, /account you named cannot accept new work/i);

  assert.equal(store.rows("safety_incidents").get(high.incidentId).immediateAction, "NONE");
  assert.equal(
    store.rows("safety_incidents").get(critical.incidentId).immediateAction,
    "PAGE_SAFETY_OFFICER",
  );
  assert.equal(store.rows("enforcement_records").size, 0, "no subject means there is no account to freeze");
  assert.equal(store.rows("enforcement_fences").size, 0, "page-only reports do not create account coordination state");
  assert.equal(store.rows("sms_admin_alerts").size, 1, "the CRITICAL report still pages safety");
});

test("a failed suspension audit still persists the incident and critical page before reporting the freeze", async () => {
  const subjectUid = "provider-with-audit-failure";
  const store = new FakeFirestore({
    jobs: { job_1: { postedByUid: REPORTER.auth.uid, assignedProviderUid: subjectUid, status: "IN_PROGRESS" } },
    providers: { [subjectUid]: { isActivated: true, category: "plumbing" } },
  });
  const runTransaction = store.runTransaction.bind(store);
  store.runTransaction = (callback, ...args) => runTransaction((transaction) => callback({
    ...transaction,
    set(ref, value, options) {
      if (ref.collectionPath === "admin_audit") throw new Error("injected suspension audit failure");
      return transaction.set(ref, value, options);
    },
  }), ...args);

  const { lib } = await loadBackendWithFakeFirestore(store);
  await assert.rejects(
    () => lib.reportIncident.run(
      { type: "assault_or_threat", severity: "CRITICAL", narrative: NARRATIVE, subjectUid, jobId: "job_1" },
      REPORTER,
    ),
    (error) => {
      assert.equal(error.code, "internal");
      assert.match(error.message, /incident .* was recorded and the account was frozen/i);
      assert.match(error.message, /freeze stands/i);
      return true;
    },
  );

  assert.equal(store.rows("providers").get(subjectUid).isActivated, false);
  assert.equal(store.rows("admin_audit").size, 0, "the injected audit failure must not leave a false audit row");
  const [incident] = store.rows("safety_incidents").values();
  const [enforcement] = store.rows("enforcement_records").values();
  assert.ok(incident, "the incident is still durable when the audit write fails");
  assert.ok(enforcement, "the enforcement record remains durable");
  assert.equal(incident.immediateAction, "FREEZE_AND_PAGE_SAFETY_OFFICER");
  assert.equal(incident.enforcementRef, enforcement.enforcementRef);
  assert.equal(enforcement.sourceIncidentId, incident.incidentId);
  assert.equal(store.rows("enforcement_fences").get(subjectUid).revision, 1,
    "the retained enforcement record and its transaction fence survive a later audit failure");
  assert.equal(store.rows("sms_admin_alerts").size, 1, "the CRITICAL page is committed before the error returns");
});

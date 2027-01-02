/**
 * INCIDENT-01 intake boundary: an incident may name an account only when the authenticated reporter
 * and subject are both participants in the referenced job. This callable can create an automatic
 * enforcement record, so a caller-supplied UID is not authority to freeze an unrelated account.
 *
 * The real compiled callable runs over FakeFirestore. The fake covers the Admin SDK boundary here; this
 * is local regression evidence, not a Firebase Emulator authorization result.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { RATE_POLICIES } from "../../lib/rateLimit.js";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const REPORTER = { auth: { uid: "resident_1", token: {} } };
const NARRATIVE = "They threatened me during the visit and would not leave when I asked.";
const JOB = { postedByUid: "resident_1", assignedProviderUid: "worker_1", status: "IN_PROGRESS" };

async function fixture(seed = {}) {
  const store = new FakeFirestore(seed);
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, report: (data, context = REPORTER) => lib.reportIncident.run(data, context) };
}

function assertNoSafetyEffects(store) {
  for (const collection of ["safety_incidents", "enforcement_records", "sms_admin_alerts", "admin_audit"]) {
    assert.equal(store.rows(collection).size, 0, `${collection} must remain untouched on refusal`);
  }
  assert.equal(store.rows("providers").get("worker_1")?.isActivated, true, "the provider remains active");
}

test("a named subject without a job is refused before an account can be frozen", async () => {
  const { store, report } = await fixture({
    providers: { worker_1: { isActivated: true } },
  });

  await assert.rejects(
    report({
      type: "assault_or_threat",
      severity: "CRITICAL",
      narrative: NARRATIVE,
      subjectUid: "worker_1",
    }),
    (error) => {
      assert.equal(error.code, "failed-precondition");
      assert.match(error.message, /include a job you participated in/i);
      return true;
    },
  );

  assertNoSafetyEffects(store);
});

test("a caller cannot attach an unrelated job or name a non-participant", async (t) => {
  await t.test("the authenticated reporter is not on the job", async () => {
    const { store, report } = await fixture({
      jobs: { job_1: { postedByUid: "someone_else", assignedProviderUid: "worker_1" } },
      providers: { worker_1: { isActivated: true } },
    });

    await assert.rejects(
      report({ type: "assault_or_threat", severity: "CRITICAL", narrative: NARRATIVE, subjectUid: "worker_1", jobId: "job_1" }),
      (error) => error.code === "permission-denied",
    );
    assertNoSafetyEffects(store);
  });

  await t.test("the named subject is not a participant in the reporter's job", async () => {
    const { store, report } = await fixture({
      jobs: { job_1: { ...JOB, assignedProviderId: "unrelated_worker" } },
      providers: {
        worker_1: { isActivated: true },
        unrelated_worker: { isActivated: true },
      },
    });

    await assert.rejects(
      report({ type: "assault_or_threat", severity: "CRITICAL", narrative: NARRATIVE, subjectUid: "unrelated_worker", jobId: "job_1" }),
      (error) => {
        assert.equal(error.code, "permission-denied");
        assert.match(error.message, /another participant/i);
        return true;
      },
    );
    assertNoSafetyEffects(store);
    assert.equal(store.rows("providers").get("unrelated_worker")?.isActivated, true);

    // A malformed present canonical UID cannot be treated as absence and replaced by a caller-chosen
    // legacy alias when the resident names the subject of an automatic safety action.
    for (const malformedCanonicalUid of [false, 0, " "]) {
      const malformed = await fixture({
        jobs: { job_1: { ...JOB, assignedProviderUid: malformedCanonicalUid, assignedProviderId: "worker_1" } },
        providers: { worker_1: { isActivated: true } },
      });
      await assert.rejects(
        malformed.report({
          type: "assault_or_threat",
          severity: "CRITICAL",
          narrative: NARRATIVE,
          subjectUid: "worker_1",
          jobId: "job_1",
        }),
        (error) => error.code === "permission-denied" && /another participant/i.test(error.message),
      );
      assertNoSafetyEffects(malformed.store);
    }
  });
});

test("the server binds reporter identity and permits a named freeze only for the verified counterpart", async () => {
  const { store, report } = await fixture({
    jobs: { job_1: { ...JOB, assignedProviderId: "stale_catalogue_alias" } },
    providers: { worker_1: { isActivated: true, category: "plumbing" } },
  });
  const batches = [];
  const runTransaction = store.runTransaction.bind(store);
  store.runTransaction = operation => runTransaction(async transaction => {
    const paths = [];
    const instrumented = { ...transaction };
    for (const method of ["create", "set", "update"]) {
      instrumented[method] = (reference, ...args) => {
        paths.push(`${reference.collectionPath}/${reference.id}`);
        return transaction[method](reference, ...args);
      };
    }
    const value = await operation(instrumented);
    batches.push(paths);
    return value;
  });

  const result = await report({
    type: "assault_or_threat",
    severity: "HIGH",
    narrative: NARRATIVE,
    reporterUid: "forged_reporter",
    subjectUid: "worker_1",
    jobId: "job_1",
  });

  assert.equal(result.immediateAction, "FREEZE_ACCOUNT");
  const [incident] = store.rows("safety_incidents").values();
  assert.equal(incident.reporterUid, "resident_1", "the caller cannot override the authenticated reporter");
  assert.equal(incident.jobId, "job_1");
  assert.equal(incident.subjectUid, "worker_1");
  assert.equal(store.rows("providers").get("worker_1").isActivated, false);
  assert.equal(store.rows("enforcement_records").size, 1);
  assert.equal(store.rows("enforcement_fences").get("worker_1").revision, 1,
    "the record and provider projection advance the shared activation fence atomically");
  assert.ok(batches.some(paths =>
    paths.includes("enforcement_records/SAFETY-" + result.incidentId) &&
    paths.includes("enforcement_fences/worker_1") && paths.includes("providers/worker_1")),
  "the incident record, fencing token and active-provider deactivation share one transaction");
});

test("a job reference without caller participation is refused even when no subject is named", async () => {
  const { store, report } = await fixture({
    jobs: { job_1: { postedByUid: "someone_else", assignedProviderUid: "worker_1" } },
    providers: { worker_1: { isActivated: true } },
  });

  await assert.rejects(
    report({ type: "unsafe_conditions", severity: "LOW", narrative: NARRATIVE, jobId: "job_1" }),
    (error) => error.code === "permission-denied",
  );
  assertNoSafetyEffects(store);
});

test("reportIncident has a narrow per-caller rate policy and refuses the eleventh intake", async () => {
  assert.deepEqual(RATE_POLICIES.reportIncident, { limit: 10, windowMs: 60_000 });
  const { store, report } = await fixture();
  const payload = { type: "unsafe_conditions", severity: "LOW", narrative: NARRATIVE };

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const result = await report(payload);
    assert.equal(result.success, true);
  }
  await assert.rejects(
    report(payload),
    (error) => error.code === "resource-exhausted",
  );

  assert.equal(store.rows("safety_incidents").size, 10, "the refused eleventh call must not reach intake");
  assert.equal(store.rows("callable_rate_limits").get("reportIncident__resident_1").count, 10);
});

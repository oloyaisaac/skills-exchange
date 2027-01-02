/**
 * Scenario 3, WIRED: a worker becomes incapacitated during a job.
 *
 * These drive the REAL compiled callables against `FakeFirestore`, so what is under test is the production
 * path: authenticate -> bind to the job -> refuse a stranger -> refuse a duplicate -> write the report ->
 * freeze the money -> answer with the emergency notice.
 *
 * The pure module already had 25 tests and none of them could tell you whether a person in a kitchen could
 * reach it. These are the missing half: they fail if the callable is deleted, exported but unregistered, or
 * wired to the wrong participant check.
 *
 * WHAT IS DELIBERATELY NOT TESTED HERE: nothing claims an ambulance was called, because nothing calls one.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const RESIDENT = { auth: { uid: "resident_1" } };
const WORKER = { auth: { uid: "worker_1" } };
const STRANGER = { auth: { uid: "stranger_1" } };
const SUPPORT = { auth: { uid: "support_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "support_1", adminRoles: ["support_officer"] } } };
const SAFETY = { auth: { uid: "safety_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "safety_1", adminRoles: ["safety_officer"] } } };
const PAYMENTS = { auth: { uid: "payments_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "payments_1", adminRoles: ["payment_administrator"] } } };

const NOW = Date.now();

function job(overrides = {}) {
  return {
    postedByUid: "resident_1",
    assignedProviderUid: "worker_1",
    status: "IN_PROGRESS",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    escrowAmount: 50_000,
    ...overrides,
  };
}

function seeded(extra = {}) {
  return { jobs: { job_1: job() }, ...extra };
}

function withBackend(seed = seeded()) {
  const fake = new FakeFirestore(seed);
  return { fake, load: () => loadBackendWithFakeFirestore(fake) };
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return errorCodeAndDetails(error);
  }
  return assert.fail("the callable resolved; it must have refused");
}

function writes(fake, collection) {
  return fake.writes.filter((entry) => entry.collection === collection);
}

// ------------------------------------------------------------------------------------------------
// The report reaches the server, and the person is told the truth about what it did.
// ------------------------------------------------------------------------------------------------

test("a resident can report that the worker is incapacitated, and the job is paused", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  const result = await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He collapsed in the kitchen" }, RESIDENT);

  assert.equal(result.success, true);
  assert.equal(result.jobPaused, true);
  assert.equal(result.status, "OPEN");
  // THE most important assertion in this file. An in-app button that could be mistaken for calling an
  // ambulance is dangerous, so the sentence must be present in the response the UI renders.
  assert.match(result.emergencyNotice, /does not contact an ambulance or the police/i);
  assert.match(result.emergencyNotice, /call emergency services now/i);
  // The resident is reporting on someone else's behalf, and must not be told the worker confirmed anything.
  assert.match(result.residentMessage, /support/i);

  assert.equal(writes(fake, "worker_incapacity_reports").length, 1);
  const report = writes(fake, "worker_incapacity_reports")[0].value;
  assert.equal(report.reporterRole, "RESIDENT");
  assert.equal(report.raisedOnWorkersBehalf, true);
  assert.equal(report.status, "OPEN");
  // The medical notice is stored WITH the report, so a reader of the record cannot mistake it for dispatch.
  assert.match(String(report.emergencyNotice), /does not contact an ambulance/i);
});

test("reporting freezes money movement and suspends timers on the job", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "Collapsed, ambulance on the way" }, RESIDENT);

  const jobWrite = writes(fake, "jobs").at(-1);
  assert.equal(jobWrite.value.moneyMovementFrozen, true, "money must be frozen, not merely 'pending'");
  assert.equal(jobWrite.value.timersSuspended, true, "the no-show and auto-cancel clocks must stop");
  assert.ok(jobWrite.value.incapacityReportId, "the report id must be on the job so a reader can find it");
});

test("the worker can raise it one-handed, with a note as short as one word", async () => {
  const { load } = withBackend();
  const { lib } = await load();

  const result = await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "collapsed" }, WORKER);
  assert.equal(result.success, true);
  assert.equal(result.workerMessage !== undefined, true);
  assert.match(result.workerMessage, /nothing will be charged or cancelled/i);
});

// ------------------------------------------------------------------------------------------------
// Unauthorised requests. The dangerous failure is a stranger learning about, or stopping, someone's job.
// ------------------------------------------------------------------------------------------------

test("a stranger cannot report incapacity on a job they are not on", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  const refused = await refusal(
    lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He collapsed in the kitchen" }, STRANGER)
  );
  assert.equal(refused.code, "permission-denied");

  // Fail-BEFORE: nothing was written and the job was not paused by a stranger.
  assert.deepEqual(writes(fake, "worker_incapacity_reports"), []);
  assert.deepEqual(writes(fake, "jobs"), []);
});

test("an unauthenticated caller cannot report", async () => {
  const { load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "collapsed" }, {}));
  assert.equal(refused.code, "unauthenticated");
  assert.match(refused.message, /emergency services/i, "even the refusal must tell them what to do for real help");
});

test("a job that does not exist cannot be reported on, and the answer does not confirm it exists", async () => {
  const { load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(
    lib.reportWorkerIncapacity.run({ jobId: "no_such_job", note: "collapsed in the kitchen" }, RESIDENT)
  );
  // A stranger probing ids must not be able to tell "no such job" from "not your job".
  assert.equal(refused.code, "permission-denied");
});

test("filing revalidates job status and every participant before writing a report", async () => {
  const scenarios = [
    { patch: { assignedProviderUid: "worker_2" }, actor: WORKER, code: "permission-denied" },
    { patch: { assignedProviderUid: "worker_2" }, actor: RESIDENT, code: "failed-precondition" },
    { patch: { postedByUid: "resident_2" }, actor: WORKER, code: "failed-precondition" },
    { patch: { status: "COMPLETED" }, actor: RESIDENT, code: "failed-precondition" },
    { remove: true, actor: RESIDENT, code: "permission-denied" },
  ];
  for (const scenario of scenarios) {
    const { fake, load } = withBackend();
    const { lib } = await load();
    const original = fake.runTransaction.bind(fake);
    let injected = false;
    fake.runTransaction = fn => original(async tx => {
      const get = tx.get.bind(tx);
      tx.get = async ref => {
        // The callable rate-limit reservation is also transactional; inject only at the business
        // transaction's job read so this still tests revalidation after the handler's preflight.
        if (!injected && ref.collectionPath === "jobs" && ref.id === "job_1") {
          injected = true;
          if (scenario.remove) await ref.delete(); else await ref.update(scenario.patch);
        }
        return get(ref);
      };
      return fn(tx);
    });
    const refused = await refusal(lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "The worker fell" }, scenario.actor));
    assert.equal(refused.code, scenario.code, JSON.stringify(scenario));
    assert.equal((await fake.collection("worker_incapacity_reports").get()).size, 0);
    assert.equal((await fake.collection("admin_audit").get()).size, 0);
    const after = await fake.collection("jobs").doc("job_1").get();
    if (!scenario.remove) assert.notEqual(after.get("moneyMovementFrozen"), true);
  }
});

test("a filing transaction retries its job read and refuses a newly finished job", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  const original = fake.runTransaction.bind(fake);
  let injected = false;
  let jobReads = 0;
  fake.runTransaction = fn => original(tx => fn({ ...tx, get: async ref => {
    const snapshot = await tx.get(ref);
    if (ref.collectionPath === "jobs" && ref.id === "job_1") {
      jobReads++;
      if (!injected) {
        injected = true;
        await ref.update({ status: "COMPLETED" });
      }
    }
    return snapshot;
  } }));
  const refused = await refusal(lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "The worker fell" }, RESIDENT));
  assert.equal(refused.code, "failed-precondition");
  assert.ok(jobReads >= 2, "the version conflict must cause a fresh read");
  assert.equal((await fake.collection("worker_incapacity_reports").get()).size, 0);
  assert.equal((await fake.collection("admin_audit").get()).size, 0);
  assert.notEqual((await fake.collection("jobs").doc("job_1").get()).get("moneyMovementFrozen"), true);
});

// ------------------------------------------------------------------------------------------------
// Duplicates and abuse.
// ------------------------------------------------------------------------------------------------

test("a double tap does not queue the same emergency twice", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He collapsed in the kitchen" }, RESIDENT);
  const refused = await refusal(
    lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He collapsed in the kitchen" }, RESIDENT)
  );
  assert.equal(refused.code, "already-exists");
  assert.match(refused.message, /already raised/i);
  assert.equal(writes(fake, "worker_incapacity_reports").length, 1, "a retry must not create a second report");
});

test("filing sees a duplicate committed after preliminary job checks", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  const original = fake.runTransaction.bind(fake);
  let injected = false;
  fake.runTransaction = async fn => {
    if (!injected) {
      injected = true;
      await fake.collection("worker_incapacity_reports").doc("winner").set({
        jobId: "job_1", reportedByUid: "resident_1", createdAt: Date.now(), status: "OPEN" });
    }
    return original(fn);
  };
  const result = await refusal(lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "The worker fell" }, RESIDENT));
  assert.equal(injected, true);
  assert.equal(result.code, "already-exists");
  assert.equal((await fake.collection("worker_incapacity_reports").get()).size, 1);
  assert.equal((await fake.collection("admin_audit").get()).size, 0);
  assert.notEqual((await fake.collection("jobs").doc("job_1").get()).get("moneyMovementFrozen"), true);
});

test("old history cannot hide a recent nonwithdrawn incapacity report", async () => {
  for (const status of ["OPEN", "ACKNOWLEDGED", "RESOLVED", "UNKNOWN"]) {
    const reports = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`old-${i}`, {
      jobId: "job_1", reportedByUid: "resident_1", createdAt: Date.now() - 300000, status: "OPEN" }]));
    reports.latest = { jobId: "job_1", reportedByUid: "resident_1", createdAt: Date.now(), status };
    const { fake, load } = withBackend(seeded({ worker_incapacity_reports: reports }));
    const { lib } = await load();
    assert.equal((await refusal(lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He fell" }, RESIDENT))).code,
      "already-exists", status);
    assert.equal((await fake.collection("worker_incapacity_reports").get()).size, 13);
    assert.equal((await fake.collection("admin_audit").get()).size, 0);
  }
});

test("withdrawn and out-of-window reports do not suppress a new filing", async () => {
  const { fake, load } = withBackend(seeded({ worker_incapacity_reports: {
    withdrawn: { jobId: "job_1", reportedByUid: "worker_1", createdAt: Date.now(), status: "WITHDRAWN" },
    old: { jobId: "job_1", reportedByUid: "worker_1", createdAt: Date.now() - 300000, status: "OPEN" },
    future: { jobId: "job_1", reportedByUid: "worker_1", createdAt: Date.now() + 300000, status: "OPEN" },
    otherJob: { jobId: "job_2", reportedByUid: "worker_1", createdAt: Date.now(), status: "OPEN" },
  } }));
  const { lib } = await load();
  assert.equal((await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "I fell" }, WORKER)).success, true);
  assert.equal((await fake.collection("worker_incapacity_reports").get()).size, 5);
  assert.equal((await fake.collection("admin_audit").get()).size, 1);
});

test("a saturated recent report page refuses without partial freeze or audit", async () => {
  const reports = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`withdrawn-${i}`, {
    jobId: "job_1", reportedByUid: "worker_1", createdAt: Date.now(), status: "WITHDRAWN" }]));
  const { fake, load } = withBackend(seeded({ worker_incapacity_reports: reports }));
  const { lib } = await load();
  const result = await refusal(lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "I fell" }, WORKER));
  assert.equal(result.code, "failed-precondition");
  assert.match(result.message, /call emergency services now/i);
  assert.equal((await fake.collection("worker_incapacity_reports").get()).size, 100);
  assert.equal((await fake.collection("admin_audit").get()).size, 0);
  assert.notEqual((await fake.collection("jobs").doc("job_1").get()).get("moneyMovementFrozen"), true);
});

test("the OTHER party reporting the same job is not treated as a duplicate", async () => {
  // The resident reports; seconds later the worker's own phone raises it too. That is two people telling us
  // about one emergency, which is corroboration, not a duplicate.
  const { fake, load } = withBackend();
  const { lib } = await load();
  await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He collapsed in the kitchen" }, RESIDENT);
  const second = await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "I am the worker, I fell" }, WORKER);
  assert.equal(second.success, true);
  assert.equal(writes(fake, "worker_incapacity_reports").length, 2);
});

test("a report on a finished job is refused, so it cannot reopen a settled payment", async () => {
  const { load } = withBackend(seeded({ jobs: { job_1: job({ status: "COMPLETED" }) } }));
  const { lib } = await load();
  const refused = await refusal(
    lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He collapsed in the kitchen" }, RESIDENT)
  );
  assert.equal(refused.code, "failed-precondition");
  assert.match(refused.message, /already finished/i);
  assert.match(refused.message, /emergency services/i);
});

test("a report with an empty note is refused with something a person can act on", async () => {
  const { load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "" }, RESIDENT));
  assert.equal(refused.code, "invalid-argument");
  assert.match(refused.message, /few words/i);
});

// ------------------------------------------------------------------------------------------------
// The freeze must actually bite. A freeze that nothing reads is a comment.
// ------------------------------------------------------------------------------------------------

test("a frozen job cannot release escrow, even for its own owner", async () => {
  const { load } = withBackend(seeded({
    jobs: { job_1: job({ status: "COMPLETED", moneyMovementFrozen: true, incapacityReportId: "report_1" }) },
    users: { worker_1: { phoneNumber: "+256700000000" } },
  }));
  const { lib } = await load();

  const refused = await refusal(lib.releaseEscrowToWorker.run({ jobId: "job_1", workerId: "worker_1" }, RESIDENT));
  assert.equal(refused.code, "failed-precondition");
  assert.match(refused.message, /paused|frozen/i);
  assert.match(refused.message, /medical emergency/i);
  // The message must say the money is not lost -- a resident reading "paused" worries it is gone.
  assert.match(refused.message, /escrow stays exactly where it is/i);
  assert.match(refused.message, /report_1/, "the message names the report so support can find it");
});

test("the alias cannot bypass the freeze either", async () => {
  // `createMoMoPayout` is a documented alias over the same core. AUDIT-R32 found a bypass here for the
  // revocation check, and the same shape applies: a guard in one door is not a guard.
  const { load } = withBackend(seeded({
    jobs: { job_1: job({ status: "COMPLETED", moneyMovementFrozen: true, incapacityReportId: "report_1" }) },
    users: { worker_1: { phoneNumber: "+256700000000" } },
  }));
  const { lib } = await load();
  const refused = await refusal(lib.createMoMoPayout.run({ jobId: "job_1", workerId: "worker_1" }, RESIDENT));
  assert.equal(refused.code, "failed-precondition");
  assert.match(refused.message, /medical emergency|paused|frozen/i);
});

test("refund callable refuses coercible amounts before the frozen-job guard", async () => {
  const { load } = withBackend(seeded({
    jobs: { job_1: job({ moneyMovementFrozen: true, incapacityReportId: "report_1" }) },
    momo_transactions: { tx_1: { jobId: "job_1", status: "SUCCESS", amount: 50_000 } },
  }));
  const { lib } = await load();
  for (const amount of ["50000", true, null, 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    const invalid = await refusal(
      lib.refundEscrow.run({ jobId: "job_1", amount, reason: "resident asked" }, PAYMENTS)
    );
    assert.equal(invalid.code, "invalid-argument", `amount ${String(amount)} must not be coerced or accepted`);
  }

  // A valid typed amount still reaches the independent job-safety gate. No provider request or refund
  // record is produced by this FakeFirestore-only fixture.
  const refused = await refusal(
    lib.refundEscrow.run({ jobId: "job_1", amount: 50_000, reason: "resident asked" }, PAYMENTS)
  );
  assert.equal(refused.code, "failed-precondition");
  assert.match(refused.message, /frozen|hospital/i);
});

test("a job WITHOUT the freeze still releases, so the guard is not simply blocking everything", async () => {
  // The inversion probe. A guard that refused every release would pass every test above and break payouts
  // for the whole platform -- which is exactly the defect this PR series already shipped once with
  // `payments.payout`. This asserts the permissive path still works up to the next gate it hits.
  const { load } = withBackend(seeded({
    jobs: { job_1: job({ status: "COMPLETED" }) },
    users: { worker_1: { phoneNumber: "+256700000000" } },
  }));
  const { lib } = await load();
  const refused = await refusal(lib.releaseEscrowToWorker.run({ jobId: "job_1", workerId: "worker_1" }, RESIDENT));
  // It is refused by the platform payout switch (outbound payouts are off), NOT by the freeze.
  assert.doesNotMatch(refused.message, /medical emergency|frozen on this job/i);
  assert.match(refused.message, /safety review/i);
});

test("withdrawing a report lifts the freeze, so the money is not held indefinitely", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  const filed = await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "I fell, I am fine now" }, WORKER);

  const withdrawn = await lib.withdrawIncapacityReport.run({ reportId: filed.reportId }, WORKER);
  assert.equal(withdrawn.success, true);
  assert.equal(withdrawn.status, "WITHDRAWN");

  const jobWrite = writes(fake, "jobs").at(-1);
  assert.equal(jobWrite.value.moneyMovementFrozen, false, "the freeze must be cleared, not left set forever");
  assert.equal(jobWrite.value.timersSuspended, false);
});

test("withdrawing one report cannot clear another open report or uncertain history", async () => {
  for (const [status, count, marker] of [["OPEN", 1, "worker-report"], ["ACKNOWLEDGED", 1, "worker-report"],
    ["UNKNOWN", 1, "worker-report"], ["WITHDRAWN", 99, "worker-report"], ["WITHDRAWN", 1, "other-marker"]]) {
    const reports = { "worker-report": { reportId: "worker-report", jobId: "job_1", status: "OPEN",
      reporterRole: "WORKER", reportedByUid: "worker_1" } };
    for (let i = 0; i < count; i++) reports[`other-${i}`] = { reportId: `other-${i}`, jobId: "job_1", status,
      reporterRole: "RESIDENT", reportedByUid: "resident_1" };
    const { fake, load } = withBackend(seeded({ jobs: { job_1: job({ moneyMovementFrozen: true,
      timersSuspended: true, incapacityReportId: marker }) }, worker_incapacity_reports: reports }));
    const { lib } = await load();
    const result = await lib.withdrawIncapacityReport.run({ reportId: "worker-report" }, WORKER);
    assert.equal(result.success, true);
    assert.equal(result.freezeReleased, false, `${status}, ${count}, ${marker}`);
    const after = await fake.collection("jobs").doc("job_1").get();
    assert.equal(after.get("moneyMovementFrozen"), true);
    assert.equal(after.get("timersSuspended"), true);
    assert.equal((await fake.collection("worker_incapacity_reports").doc("worker-report").get()).get("status"), "WITHDRAWN");
    assert.equal((await fake.collection("worker_incapacity_reports").doc("other-0").get()).get("status"), status);
  }
});

test("withdrawal leaves report and job unchanged if the transaction cannot commit", async () => {
  const before = { reportId: "worker-report", jobId: "job_1", status: "OPEN",
    reporterRole: "WORKER", reportedByUid: "worker_1" };
  const { fake, load } = withBackend(seeded({ jobs: { job_1: job({ moneyMovementFrozen: true,
    timersSuspended: true, incapacityReportId: "worker-report" }) },
    worker_incapacity_reports: { "worker-report": before } }));
  const { lib } = await load();
  const original = fake.runTransaction.bind(fake);
  fake.runTransaction = fn => original(async tx => {
    await fn(tx);
    throw new Error("injected commit failure");
  });
  await assert.rejects(lib.withdrawIncapacityReport.run({ reportId: "worker-report" }, WORKER), /injected commit failure/);
  assert.equal((await fake.collection("worker_incapacity_reports").doc("worker-report").get()).get("status"), "OPEN");
  const after = await fake.collection("jobs").doc("job_1").get();
  assert.equal(after.get("moneyMovementFrozen"), true);
  assert.equal(after.get("timersSuspended"), true);
  assert.deepEqual(writes(fake, "worker_incapacity_reports"), []);
  assert.deepEqual(writes(fake, "jobs"), []);
});

test("the WORKER cannot withdraw a report the RESIDENT raised", async () => {
  // The worker is a party and can see this report, but it is not theirs to withdraw: a resident who tells us
  // someone collapsed must not have their account of it deleted by the person it is about.
  const { load } = withBackend();
  const { lib } = await load();
  const filed = await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He collapsed in the kitchen" }, RESIDENT);
  const refused = await refusal(lib.withdrawIncapacityReport.run({ reportId: filed.reportId }, WORKER));
  // Masked as not-found on purpose: the withdrawal check keys on the REPORTER, and telling a non-reporter that
  // a report exists is the thing the mask prevents. Either code is defensible; what must not happen is a
  // withdrawal, which the next assertion proves did not occur.
  assert.equal(refused.code, "not-found");
  const stillOpen = await lib.getIncapacityReport.run({ reportId: filed.reportId }, RESIDENT);
  assert.equal(stillOpen.status, "OPEN", "the report must still be open after a refused withdrawal");
});

test("a stranger probing a report id learns nothing, not even whether it exists", async () => {
  const { load } = withBackend();
  const { lib } = await load();
  const filed = await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He collapsed in the kitchen" }, RESIDENT);
  for (const call of [
    lib.getIncapacityReport.run({ reportId: filed.reportId }, STRANGER),
    lib.withdrawIncapacityReport.run({ reportId: filed.reportId }, STRANGER),
  ]) {
    const refused = await refusal(call);
    assert.equal(refused.code, "not-found");
    assert.doesNotMatch(JSON.stringify(refused), /collapse|kitchen/i, "the answer must disclose nothing");
  }
});

// ------------------------------------------------------------------------------------------------
// The support desk's side.
// ------------------------------------------------------------------------------------------------

test("the incapacity queue requires incident.read", async () => {
  const { load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(lib.getIncapacityQueue.run({ status: "OPEN" }, SUPPORT));
  assert.equal(refused.code, "permission-denied");
  assert.match(refused.message, /incident\.read/);
});

test("a safety officer can read the queue, and the rows carry no medical detail", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "He collapsed, there is blood" }, RESIDENT);

  const queue = await lib.getIncapacityQueue.run({ status: "OPEN" }, SAFETY);
  assert.equal(queue.count, 1);
  assert.equal(queue.rows[0].reporterRole, "RESIDENT");
  assert.equal(queue.rows[0].noteRedacted, true);
  // The note must NOT travel to a list view: a support agent needs to know someone is waiting, not the
  // medical detail, and the detail view is where reading it is recorded.
  assert.equal(queue.rows[0].note, undefined);
  assert.doesNotMatch(JSON.stringify(queue.rows), /blood/);

  // Reading a queue of someone's emergency is a disclosure, and it is recorded as one.
  const audit = writes(fake, "sensitive_access_ledger");
  assert.ok(audit.length >= 1, "the read must be recorded in the access ledger");
});

// ---------------------------------------------------------------------------
// The deployed NAME is part of the contract.
// ---------------------------------------------------------------------------

test("every client contract names an export that actually exists", async () => {
  // This exists because of a defect that shipped into a green build: the backend exported
  // `withdrawIncapacityReportCallable` while the client contract -- and any caller -- said
  // `withdrawIncapacityReport`. The tests passed because they referenced the same wrong name, so the suite
  // was consistent with itself and wrong about production. A callable under the wrong name is not a broken
  // call, it is a `NOT_FOUND` at runtime with everything on both sides looking correct.
  //
  // The rule: the Kotlin contract names a string, and the TypeScript export name must equal it exactly,
  // because the Firebase function's deployed name IS the export name.
  const loaded = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  const lib = loaded.lib;
  const cwd = process.cwd();
  const contracts = readFileSync(path.join(cwd, "../app/src/main/java/com/example/data/remote/CallableContracts.kt"), "utf8");
  const exported = Object.keys(lib);

  // Only the incapacity contracts are checked here -- they are the ones this file is about, and asserting
  // over all 87 would put this test in the way of every unrelated client change.
  const names = ["reportWorkerIncapacity", "withdrawIncapacityReport", "getIncapacityReport", "getIncapacityQueue"];
  for (const name of names) {
    assert.ok(
      contracts.includes(`name = "${name}"`),
      `${name} must be registered in CallableContracts.kt`
    );
    assert.ok(
      exported.includes(name),
      `CallableContracts.kt names "${name}", but index.ts exports no such callable. The deployed name is ` +
        `the export name, so this would be a NOT_FOUND at runtime. Exports seen: ${exported
          .filter((n) => /Incapacity/i.test(n))
          .join(", ")}`
    );
  }

  // And the reverse: no incapacity export may carry a name the client does not send. A `...Callable`
  // suffix is how this went wrong -- it looks like an internal detail and is actually the public name.
  for (const name of exported.filter((n) => /Incapacity/.test(n))) {
    assert.ok(names.includes(name), `export "${name}" has no matching client contract`);
    assert.ok(!name.endsWith("Callable"), `export "${name}" carries a suffix, so the deployed name is wrong`);
  }
});


test("an active incapacity pause prevents cancellation by either party without changing the job", async () => {
  for (const patch of [{ moneyMovementFrozen: true }, { timersSuspended: true }]) {
    for (const actor of [RESIDENT, WORKER]) {
      const { fake, load } = withBackend(seeded({ jobs: { job_1: job({ escrowLockedAt: 1234, ...patch }) } }));
      const { lib } = await load();
      const before = (await fake.collection("jobs").doc("job_1").get()).data();
      const result = await refusal(lib.cancelJob.run({ jobId: "job_1" }, actor));
      assert.equal(result.code, "failed-precondition");
      assert.match(result.message, /paused/i);
      assert.deepEqual((await fake.collection("jobs").doc("job_1").get()).data(), before);
      assert.equal((await fake.collection("refunds").get()).size, 0);
    }
  }
});

test("cancellation rechecks pause and collection evidence committed after preliminary reads", async () => {
  for (const scenario of [
    { freeze: true, changeCollection: false },
    { freeze: false, changeCollection: true },
    { freeze: false, changeCollection: false },
  ]) {
    const payment = { transactionId: "payment_1", jobId: "job_1", clientUid: "resident_1", provider: "MTN_MOMO",
      providerReferenceId: "collection-ref", providerExternalId: "job_1", jobReferenceEvidenceVersion: 1,
      status: "SUCCESSFUL", successEvidenceVersion: 1, amount: 50_000, currency: "UGX", escrowLockedAt: 1234 };
    const funded = job({ escrowLockedAt: 1234, activeCollectionId: "payment_1",
      escrowLockedByTransactionId: "payment_1" });
    const { fake, load } = withBackend(seeded({ jobs: { job_1: funded }, momo_transactions: { payment_1: payment } }));
    const { lib } = await load();
    const original = fake.runTransaction.bind(fake);
    fake.runTransaction = async fn => {
      if (scenario.freeze) await fake.collection("jobs").doc("job_1").update({ moneyMovementFrozen: true });
      if (scenario.changeCollection) {
        await fake.collection("momo_transactions").doc("payment_1").update({ amount: 49_000 });
      }
      return original(fn);
    };
    if (scenario.freeze) {
      assert.equal((await refusal(lib.cancelJob.run({ jobId: "job_1" }, RESIDENT))).code, "failed-precondition");
      const record = await fake.collection("jobs").doc("job_1").get();
      assert.equal(record.get("status"), "IN_PROGRESS");
      assert.equal(record.get("escrowStatus"), "FUNDS_LOCKED_IN_ESCROW");
      assert.equal(record.get("refundOwedUgx"), undefined);
    } else if (scenario.changeCollection) {
      const result = await refusal(lib.cancelJob.run({ jobId: "job_1" }, RESIDENT));
      assert.equal(result.code, "failed-precondition");
      assert.match(result.message, /collection changed/i);
      const record = await fake.collection("jobs").doc("job_1").get();
      assert.equal(record.get("status"), "IN_PROGRESS");
      assert.equal(record.get("refundOwedUgx"), undefined);
    } else {
      assert.equal((await lib.cancelJob.run({ jobId: "job_1" }, RESIDENT)).success, true);
      assert.equal((await fake.collection("jobs").doc("job_1").get()).get("status"), "CANCELLED");
    }
  }
});

test("closed transactional incapacity query restarts all checks and commits evidence exactly once", async () => {
  const { fake, load } = withBackend();const { lib } = await load();const original = fake.runTransaction.bind(fake);
  let attempts = 0;let injected = false;
  fake.runTransaction = fn => original(async tx => {
    const get = tx.get.bind(tx);
    tx.get = async ref => {
      if (ref.collectionPath === "worker_incapacity_reports") {
        attempts++;
        if (!injected) {
          injected = true;throw Object.assign(Error("3 INVALID_ARGUMENT: Transaction is invalid or closed."), { code: 3 });
        }
      }
      return get(ref);
    };return fn(tx);
  });
  const result = await lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "The worker fell" }, RESIDENT);
  assert.equal(result.success, true);assert.equal(injected, true);assert.equal(attempts, 2);
  assert.equal(fake.rows("worker_incapacity_reports").size, 1);assert.equal(fake.rows("admin_audit").size, 1);
  assert.equal(fake.rows("jobs").get("job_1").incapacityReportId, result.reportId);
});
test("closed incapacity query retries revalidate participation instead of freezing an unrelated job", async () => {
  const { fake, load } = withBackend();const { lib } = await load();const original = fake.runTransaction.bind(fake);let injected = false;
  fake.runTransaction = fn => original(async tx => {
    const get = tx.get.bind(tx);tx.get = async ref => {
      if (ref.collectionPath === "worker_incapacity_reports" && !injected) {
        injected = true;await fake.collection("jobs").doc("job_1").update({ assignedProviderUid: "replacement" });
        throw Object.assign(Error("Transaction is invalid or closed."), { code: 3 });
      }
      return get(ref);
    };return fn(tx);
  });
  await assert.rejects(lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "The worker fell" }, WORKER), e => e.code === "permission-denied");
  assert.equal(injected, true);assert.equal(fake.rows("worker_incapacity_reports").size, 0);
  assert.equal(fake.rows("admin_audit").size, 0);assert.notEqual(fake.rows("jobs").get("job_1").moneyMovementFrozen, true);
});
test("repeated closed incapacity queries fail bounded with no report freeze audit or manufactured success", async () => {
  const { fake, load } = withBackend();const { lib } = await load();const original = fake.runTransaction.bind(fake);
  const failure = Object.assign(Error("Transaction is invalid or closed."), { code: 3 });let attempts = 0;
  fake.runTransaction = fn => original(async tx => {
    const get = tx.get.bind(tx);tx.get = async ref => {
      if (ref.collectionPath === "worker_incapacity_reports") { attempts++;throw failure; }
      return get(ref);
    };return fn(tx);
  });
  await assert.rejects(lib.reportWorkerIncapacity.run({ jobId: "job_1", note: "The worker fell" }, RESIDENT), e => e === failure);
  assert.equal(attempts, 3);assert.equal(fake.rows("worker_incapacity_reports").size, 0);assert.equal(fake.rows("admin_audit").size, 0);
  assert.notEqual(fake.rows("jobs").get("job_1").moneyMovementFrozen, true);
});

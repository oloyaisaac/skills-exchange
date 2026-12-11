/**
 * REM-032: the stuck-escrow sweep, executed against the real Firestore emulator.
 *
 * The pure grading module has 18 unit tests, and none of them can tell you whether the QUERY is
 * right. The first draft of this function had two query defects that no unit test could see:
 *
 *  1. `.limit(500)` with no pagination silently ignored every funded job past the limit, in an
 *     unspecified order — a monitor that reports "checked=500 ok=500" while 19,500 jobs go unread.
 *  2. ordering by `escrowLockedAt` (the obvious choice) would have dropped exactly the rows the
 *     monitor exists to catch, because Firestore omits documents that lack the orderBy field AND a
 *     row with no `escrowLockedAt` is the one whose age is unknowable.
 *
 * So this file asserts the properties of the QUERY and the WRITES, not the arithmetic:
 *
 *  - more than one page of funded jobs is fully scanned;
 *  - a funded job with no `escrowLockedAt` is still seen, and counted as unreadable;
 *  - a released or refunded job is never reported;
 *  - alerts land in `sms_admin_alerts`, one per (job, grade, day), and a second run the same day
 *    converges instead of duplicating;
 *  - a healthy page writes a summary and no alerts;
 *  - the sweep never mutates a job. It is read-only with respect to money, and that is asserted
 *    rather than promised.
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

const DAY = 24 * 60 * 60 * 1000;

/**
 * Load the backend BEFORE touching `admin.firestore()`.
 *
 * `lib/index.js` initialises the default admin app (as it does in Cloud Functions) and the existing
 * `handlers.emulator.mjs` relies on that: importing it first is what makes `admin.firestore()` valid.
 * This file's first draft called `admin.firestore()` at module top level, so whether it worked depended
 * on which test file `node --test` loaded first -- it passed alone and failed in CI with "The default
 * Firebase app does not exist". Ordering a dependency on file registration order is not a test.
 */
const lib = await import("../../lib/index.js");
void lib;


/**
 * The scheduled handler, wrapped so it can be invoked directly.
 *
 * `functionsTest({ projectId })` and not a bare `functionsTest()`: the neighbouring suite passes the
 * project id, and a bare call leaves the test harness without one to resolve `admin.firestore()`
 * against -- the first draft here did that and failed in CI with credential errors from a *real*
 * Google auth path, because with no project it fell through to application default credentials
 * instead of the emulator.
 */
async function runSweep() {
  const wrapped = functionsTest({ projectId: PROJECT_ID }).wrap(lib.monitorStuckEscrow);
  return wrapped();
}

async function clearCollections(db) {
  for (const name of ["jobs", "sms_admin_alerts", "reconciliation_reports"]) {
    const snap = await db.collection(name).get();
    await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  }
}

/** A funded job. `lockedAt` omitted on purpose in the unreadable case. */
function fundedJob(id, overrides = {}) {
  const base = {
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    status: "COMPLETED",
    grandTotal: 132_000,
    escrowLockedAt: admin.firestore.Timestamp.fromMillis(Date.now() - 10 * DAY),
  };
  return { id, data: { ...base, ...overrides } };
}

test("the sweep scans past a single page of funded jobs", async () => {
  const db = admin.firestore();
  await clearCollections(db);

  // 600 funded jobs is deliberately more than PAGE (500) so the cursor path is exercised. If
  // pagination regressed to a single `.limit(500)`, the report would say checked=500.
  const batch = db.batch();
  const total = 600;
  for (let i = 0; i < total; i += 1) {
    const { id, data } = fundedJob(`job_page_${String(i).padStart(4, "0")}`, {
      // Half of them are stuck, half are simply fresh, so the summary is not trivially all-one-grade.
      escrowLockedAt: admin.firestore.Timestamp.fromMillis(
        Date.now() - (i % 2 === 0 ? 10 : 0.5) * DAY
      ),
    });
    batch.set(db.collection("jobs").doc(id), data);
  }
  await batch.commit();

  await runSweep();

  const reports = await db
    .collection("reconciliation_reports")
    .where("kind", "==", "ESCROW")
    .get();
  assert.equal(reports.size, 1, "one summary per run");
  const report = reports.docs[0].data();
  assert.equal(report.checked, total, `every funded job was checked, not just the first page`);
  assert.equal(report.flagged, total / 2, "the 300 stale ones are flagged and the 300 fresh are not");
  assert.equal(report.atRiskUgx, (total / 2) * 132_000, "and the money at risk is the stale half");

  // Alerts are one per stuck job, not one per sweep.
  const alerts = await db.collection("sms_admin_alerts").where("kind", "==", "stuck_escrow").get();
  assert.equal(alerts.size, total / 2);
});

test("a funded job with no escrowLockedAt is seen and counted, not ordered away", async () => {
  const db = admin.firestore();
  await clearCollections(db);

  // This is the row an `orderBy("escrowLockedAt")` would have made invisible.
  await db.collection("jobs").doc("job_no_timestamp").set({
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    status: "COMPLETED",
    grandTotal: 250_000,
  });

  await runSweep();

  const reports = await db.collection("reconciliation_reports").where("kind", "==", "ESCROW").get();
  const report = reports.docs[0].data();
  assert.equal(report.checked, 1, "the row is in scope despite having no orderBy field");
  assert.equal(report.unreadable, 1, "and its blindness is reported rather than hidden");
  assert.equal(report.items[0].jobId, "job_no_timestamp");

  // An unreadable row must not page, but it must be visible in the report.
  const alerts = await db.collection("sms_admin_alerts").where("kind", "==", "stuck_escrow").get();
  assert.equal(alerts.size, 0, "an unknown age never pages");
});

test("settled escrow is never reported or alerted", async () => {
  const db = admin.firestore();
  await clearCollections(db);

  const batch = db.batch();
  for (const [id, escrowStatus] of [
    ["job_released", "RELEASED_TO_WORKER"],
    ["job_refunded", "REFUNDED"],
    ["job_quote", "QUOTE_PENDING"],
    ["job_prompted", "DEPOSIT_PROMPTED"],
  ]) {
    batch.set(db.collection("jobs").doc(id), {
      escrowStatus,
      status: "COMPLETED",
      grandTotal: 900_000,
      escrowLockedAt: admin.firestore.Timestamp.fromMillis(Date.now() - 90 * DAY),
    });
  }
  await batch.commit();

  await runSweep();

  const alerts = await db.collection("sms_admin_alerts").get();
  assert.equal(alerts.size, 0, "no money is held, so nothing can be frozen");

  const reports = await db.collection("reconciliation_reports").where("kind", "==", "ESCROW").get();
  // The query filters on escrowStatus, so these rows are out of scope entirely.
  const report = reports.docs[0].data();
  assert.equal(report.checked, 0);
  assert.equal(report.atRiskUgx, 0);
});

test("a live dispute is left to the dispute queue", async () => {
  const db = admin.firestore();
  await clearCollections(db);

  await db.collection("jobs").doc("job_disputed").set({
    escrowStatus: "PROOF_SUBMITTED",
    status: "DISPUTED",
    grandTotal: 400_000,
    disputeId: "dispute_1",
    escrowLockedAt: admin.firestore.Timestamp.fromMillis(Date.now() - 30 * DAY),
  });

  await runSweep();

  const alerts = await db.collection("sms_admin_alerts").get();
  assert.equal(alerts.size, 0, "the dispute queue owns this one");
});

test("a stalled refund is critical, and says it is a provider problem", async () => {
  const db = admin.firestore();
  await clearCollections(db);

  await db.collection("jobs").doc("job_refund_stuck").set({
    escrowStatus: "REFUND_PENDING",
    status: "CANCELLED",
    grandTotal: 75_000,
    escrowLockedAt: admin.firestore.Timestamp.fromMillis(Date.now() - 5 * DAY),
  });

  await runSweep();

  const alerts = await db.collection("sms_admin_alerts").where("kind", "==", "stuck_escrow").get();
  assert.equal(alerts.size, 1);
  const alert = alerts.docs[0].data();
  assert.equal(alert.grade, "STALLED_REFUND");
  assert.equal(alert.severity, "critical");
  assert.equal(alert.amountUgx, 75_000);
  assert.match(alert.body, /UGX 75000/, "the operator is told what is at stake");
  assert.match(alert.body, /provider/i);
  assert.doesNotMatch(alert.body, /contact the resident/i);
});

test("alert ids are stable within a day, so an hourly sweep does not pile up documents", async () => {
  const db = admin.firestore();
  await clearCollections(db);

  await db.collection("jobs").doc("job_repeat").set({
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    status: "COMPLETED",
    grandTotal: 132_000,
    escrowLockedAt: admin.firestore.Timestamp.fromMillis(Date.now() - 10 * DAY),
  });

  await runSweep();
  const first = await db.collection("sms_admin_alerts").where("kind", "==", "stuck_escrow").get();
  await runSweep();
  const second = await db.collection("sms_admin_alerts").where("kind", "==", "stuck_escrow").get();

  assert.equal(first.size, 1);
  assert.equal(second.size, 1, "the same job on the same day converges on one document");
  assert.equal(first.docs[0].id, second.docs[0].id);
});

test("the sweep never mutates a job — it reports and nothing else", async () => {
  const db = admin.firestore();
  await clearCollections(db);

  const original = {
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    status: "COMPLETED",
    grandTotal: 132_000,
    escrowLockedAt: admin.firestore.Timestamp.fromMillis(Date.now() - 10 * DAY),
  };
  await db.collection("jobs").doc("job_untouched").set(original);

  await runSweep();

  const after = (await db.collection("jobs").doc("job_untouched").get()).data();
  assert.deepEqual(after, original, "a monitor that releases escrow is a business decision, not a cron");
});

test("a healthy page writes a summary and no alerts, so silence is distinguishable from death", async () => {
  const db = admin.firestore();
  await clearCollections(db);

  await db.collection("jobs").doc("job_fresh").set({
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    status: "IN_PROGRESS",
    grandTotal: 132_000,
    escrowLockedAt: admin.firestore.Timestamp.fromMillis(Date.now() - 60_000),
  });

  await runSweep();

  const alerts = await db.collection("sms_admin_alerts").get();
  assert.equal(alerts.size, 0);
  const reports = await db.collection("reconciliation_reports").where("kind", "==", "ESCROW").get();
  assert.equal(reports.size, 1, "the run is recorded even when nothing is wrong");
  assert.equal(reports.docs[0].data().checked, 1);
});

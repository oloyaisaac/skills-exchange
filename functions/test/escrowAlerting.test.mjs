/**
 * REM-032: stuck-escrow triage. These tests are about the two ways an alert system fails —
 * crying wolf, and staying quiet when it matters — rather than about arithmetic.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  gradeEscrowJob,
  gradeEscrowSweep,
  escrowAlertId,
  escrowSweepLine,
  DEFAULT_ESCROW_THRESHOLDS,
  escrowHeldUgx,
} from "../lib/escrowAlerting.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 24, 12, 0, 0);

const job = (overrides = {}) => ({
  jobId: "job-1",
  escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
  status: "COMPLETED",
  escrowLockedAt: NOW - 10 * DAY,
  grandTotal: 132_000,
  ...overrides,
});

test("a terminal escrow is never stuck, however old", () => {
  for (const escrowStatus of ["RELEASED_TO_WORKER", "REFUNDED"]) {
    const alert = gradeEscrowJob(job({ escrowStatus, escrowLockedAt: NOW - 4000 * DAY }), NOW);
    assert.equal(alert.grade, "OK", `${escrowStatus} must not alert`);
    assert.equal(alert.alertId, undefined);
  }
});

test("an unfunded job holds no money, so there is nothing to freeze", () => {
  for (const escrowStatus of ["QUOTE_PENDING", "DEPOSIT_PROMPTED", ""]) {
    const alert = gradeEscrowJob(job({ escrowStatus }), NOW);
    assert.equal(alert.grade, "OK", `${escrowStatus} holds nothing and must stay quiet`);
  }
});

test("an unrecognised escrow status is REPORTED, not graded healthy", () => {
  // This test previously asserted the opposite, and it was wrong. It listed "SOMETHING_NEW" among the
  // statuses that hold no money -- on a fixture whose grandTotal is 132,000 -- so the suite certified
  // that a job with money in it and a status the monitor did not recognise was fine. That is the
  // fail-open default: a status written by a newer client or a half-finished migration would be
  // silently unwatched, which is the same class of bug as a monitor that only watches the states
  // someone remembered to list.
  //
  // `SETTLEMENT_REVIEW` is the concrete case that surfaced it: a cancelled job owing the worker part
  // of the balance and the resident the rest was graded OK, so neither party's money would ever page.
  for (const escrowStatus of ["SOMETHING_NEW", "SETTLEMENT_REVIEW"]) {
    const alert = gradeEscrowJob(job({ escrowStatus }), NOW);
    assert.equal(alert.grade, "STUCK", `${escrowStatus} with money in it must not grade OK`);
    assert.equal(alert.amountUgx, 132_000);
  }
  // An unknown status with NO amount and NO lock time is unreadable rather than alerting: the monitor
  // cannot say money is at risk when it cannot read an amount, and alerting on it would be crying
  // wolf on a row that may be empty.
  const unreadable = gradeEscrowJob(job({ escrowStatus: "SOMETHING_NEW", escrowLockedAt: undefined }), NOW);
  assert.equal(unreadable.grade, "UNREADABLE");
  // And an unknown status carrying no money stays quiet -- the rule is about money, not about names.
  const empty = gradeEscrowJob(job({ escrowStatus: "SOMETHING_NEW", grandTotal: 0 }), NOW);
  assert.equal(empty.grade, "OK");
});

test("a job inside its window is silent -- an alert per sweep is an alert nobody reads", () => {
  const fresh = gradeEscrowJob(job({ escrowLockedAt: NOW - 1 * HOUR }), NOW);
  assert.equal(fresh.grade, "OK");
  // Just inside the aging threshold: still quiet.
  const almost = gradeEscrowJob(job({ escrowLockedAt: NOW - (DEFAULT_ESCROW_THRESHOLDS.agingAfterMs - HOUR) }), NOW);
  assert.equal(almost.grade, "OK");
});

test("aging and stuck are distinct grades, and stuck is not just 'older aging'", () => {
  const aging = gradeEscrowJob(job({ escrowLockedAt: NOW - (DEFAULT_ESCROW_THRESHOLDS.agingAfterMs + HOUR) }), NOW);
  assert.equal(aging.grade, "AGING");
  const stuck = gradeEscrowJob(job({ escrowLockedAt: NOW - (DEFAULT_ESCROW_THRESHOLDS.stuckAfterMs + HOUR) }), NOW);
  assert.equal(stuck.grade, "STUCK");
  assert.ok(stuck.ageHours > aging.ageHours);
});

test("every alert carries the money at stake and a next action, never 'investigate'", () => {
  for (const ageMs of [DEFAULT_ESCROW_THRESHOLDS.agingAfterMs + HOUR, DEFAULT_ESCROW_THRESHOLDS.stuckAfterMs + HOUR]) {
    const alert = gradeEscrowJob(job({ escrowLockedAt: NOW - ageMs }), NOW);
    assert.equal(typeof alert.amountUgx, "number");
    assert.equal(alert.amountUgx, 132_000);
    assert.equal(typeof alert.overdueAction, "string");
    assert.ok(alert.overdueAction.length > 40, "the action must say what to do");
    assert.doesNotMatch(alert.overdueAction, /^investigate\.?$/i);
  }
});

test("an alert with no readable amount is unreadable, not a graded alert", () => {
  for (const grandTotal of [undefined, null, "132000", 1.5, NaN, Infinity]) {
    const alert = gradeEscrowJob(job({ grandTotal, escrowAmount: undefined, escrowLockedAt: NOW - 30 * DAY }), NOW);
    assert.equal(alert.grade, "UNREADABLE");
    assert.equal(alert.alertId, undefined, "unreadable must not emit an actionable alert id");
  }
});

test("a missing or unparseable funding timestamp never alerts", () => {
  for (const escrowLockedAt of [undefined, null, 0, -1, "2026-01-01", {}, { seconds: "x" }]) {
    const alert = gradeEscrowJob(job({ escrowLockedAt }), NOW);
    assert.equal(alert.grade, "UNREADABLE");
    assert.equal(alert.amountUgx, 132_000);
  }
});

test("a Firestore Timestamp is read, not ignored", () => {
  const asSeconds = { seconds: Math.floor((NOW - 10 * DAY) / 1000) };
  const asToMillis = { toMillis: () => NOW - 10 * DAY };
  for (const escrowLockedAt of [asSeconds, asToMillis]) {
    const alert = gradeEscrowJob(job({ escrowLockedAt }), NOW);
    assert.equal(alert.grade, "STUCK");
  }
});

test("a clock skew or future timestamp is ignored rather than becoming permanent", () => {
  const alert = gradeEscrowJob(job({ escrowLockedAt: NOW + 5 * DAY }), NOW);
  assert.equal(alert.grade, "OK");
});

test("a stalled refund is its own grade, and is critical", () => {
  const alert = gradeEscrowJob(
    job({ escrowStatus: "REFUND_PENDING", escrowLockedAt: NOW - (DEFAULT_ESCROW_THRESHOLDS.refundStalledAfterMs + HOUR) }),
    NOW
  );
  assert.equal(alert.grade, "STALLED_REFUND");
  assert.equal(alert.severity, "critical");
  assert.match(alert.overdueAction, /provider/i);
  // And it must not be mistaken for a resident who has not confirmed.
  assert.doesNotMatch(alert.overdueAction, /contact the resident/i);
});

test("a refund that is merely slow is quiet", () => {
  const alert = gradeEscrowJob(job({ escrowStatus: "REFUND_PENDING", escrowLockedAt: NOW - HOUR }), NOW);
  assert.equal(alert.grade, "OK");
});

test("a live dispute explains the wait and is left to the dispute queue", () => {
  const alert = gradeEscrowJob(
    job({ escrowStatus: "PROOF_SUBMITTED", disputeId: "disp-1", escrowLockedAt: NOW - 60 * DAY }),
    NOW
  );
  assert.equal(alert.grade, "OK");
});

test("large amounts escalate, so a 1,000 UGX job and a 1,000,000 UGX job are not the same page", () => {
  const small = gradeEscrowJob(job({ grandTotal: 50_000, escrowLockedAt: NOW - 10 * DAY }), NOW);
  const large = gradeEscrowJob(job({ grandTotal: 900_000, escrowLockedAt: NOW - 10 * DAY }), NOW);
  assert.equal(small.grade, large.grade);
  assert.equal(small.severity, "warning");
  assert.equal(large.severity, "critical");
});

test("the alert id is stable within a day and changes across days", () => {
  const a = escrowAlertId("job-1", "STUCK", NOW);
  const b = escrowAlertId("job-1", "STUCK", NOW + 6 * HOUR);
  const c = escrowAlertId("job-1", "STUCK", NOW + DAY);
  assert.equal(a, b, "an hourly sweep must converge on one document, not twenty-four");
  assert.notEqual(a, c, "but a row stuck for a week must remind someone daily");
  assert.equal(a, "2026-11-24_STUCK_job-1");
});

test("the sweep sums only money that needs attention", () => {
  const jobs = [
    job({ jobId: "a", escrowLockedAt: NOW - 10 * DAY, grandTotal: 100_000 }), // STUCK
    job({ jobId: "b", escrowLockedAt: NOW - 4 * DAY, grandTotal: 200_000 }), // AGING
    job({ jobId: "c", escrowLockedAt: NOW - HOUR, grandTotal: 400_000 }), // OK
    job({ jobId: "d", escrowStatus: "RELEASED_TO_WORKER", grandTotal: 800_000 }), // OK
    job({ jobId: "e", escrowStatus: "REFUND_PENDING", escrowLockedAt: NOW - 3 * DAY, grandTotal: 50_000 }),
  ];
  const report = gradeEscrowSweep(jobs, NOW);
  assert.equal(report.checked, 5);
  assert.equal(report.stuck, 1);
  assert.equal(report.aging, 1);
  assert.equal(report.stalledRefund, 1);
  assert.equal(report.ok, 2);
  assert.equal(report.atRiskUgx, 350_000, "healthy and settled escrow must not inflate the number");
  assert.match(escrowSweepLine(report), /atRiskUgx=350000/);
});

test("the sweep reports its blind spots rather than hiding them", () => {
  const report = gradeEscrowSweep(
    [job({ jobId: "a", escrowLockedAt: undefined }), job({ jobId: "b", grandTotal: undefined, escrowAmount: undefined })],
    NOW
  );
  assert.equal(report.unreadable, 2);
  assert.equal(report.atRiskUgx, 0);
  assert.match(escrowSweepLine(report), /unreadable=2/);
});

test("critical alerts sort ahead of warnings so a truncated list keeps the page-worthy ones", () => {
  const report = gradeEscrowSweep(
    [
      job({ jobId: "mild", escrowLockedAt: NOW - 4 * DAY, grandTotal: 10_000 }),
      job({ jobId: "urgent", escrowStatus: "REFUND_PENDING", escrowLockedAt: NOW - 5 * DAY, grandTotal: 10_000 }),
      job({ jobId: "bad", escrowLockedAt: NOW - 30 * DAY, grandTotal: 900_000 }),
    ],
    NOW
  );
  assert.equal(report.alerts[0].grade, "STALLED_REFUND");
  assert.equal(report.alerts[1].grade, "STUCK");
  assert.equal(report.alerts[2].grade, "AGING");
});

test("an empty page is a healthy page, not a crash", () => {
  const report = gradeEscrowSweep([], NOW);
  assert.equal(report.checked, 0);
  assert.equal(report.alerts.length, 0);
  assert.equal(report.atRiskUgx, 0);
});

// ---------------------------------------------------------------------------------------------
// TASK 11: a job priced under D-2026-11-24-48 carries `customerTotalUgx` and NEITHER of the two
// fields this monitor used to read. Money sitting in escrow graded UNREADABLE with no amount, so
// the sweep reported `atRiskUgx: 0` -- a stuck escrow with no alert, from a job the pricing policy
// writes every day.
// ---------------------------------------------------------------------------------------------

test("a snapshot-priced job's escrow is read from customerTotalUgx, not graded unreadable", () => {
  // Exactly what `pricingSnapshotJobFields` writes: no grandTotal, no escrowAmount. Before the fix
  // this graded UNREADABLE with no amountUgx, so nothing paged and atRiskUgx was 0.
  const snapshotJob = {
    jobId: "job-snapshot",
    escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    status: "COMPLETED",
    escrowLockedAt: NOW - 10 * DAY,
    customerTotalUgx: 150_000,
  };

  const alert = gradeEscrowJob(snapshotJob, NOW);
  assert.notEqual(alert.grade, "UNREADABLE", "money in a policy-priced job must be readable");
  assert.equal(alert.grade, "STUCK");
  assert.equal(alert.amountUgx, 150_000, "the committed customer total is what is at risk");

  const sweep = gradeEscrowSweep([snapshotJob], NOW);
  assert.equal(sweep.atRiskUgx, 150_000, "the sweep must count it, not report 0");
});

test("escrowHeldUgx prefers customerTotalUgx, then grandTotal, then escrowAmount", () => {
  assert.equal(escrowHeldUgx({ jobId: "a", customerTotalUgx: 150_000, grandTotal: 132_000 }), 150_000);
  assert.equal(escrowHeldUgx({ jobId: "b", grandTotal: 132_000, escrowAmount: 100_000 }), 132_000);
  assert.equal(escrowHeldUgx({ jobId: "c", escrowAmount: 100_000 }), 100_000);
  // Unreadable stays unreadable: a string, a fraction or a missing field is undefined, never 0 --
  // 0 would read as "nothing at risk".
  assert.equal(escrowHeldUgx({ jobId: "d", customerTotalUgx: "150000" }), undefined);
  assert.equal(escrowHeldUgx({ jobId: "e", customerTotalUgx: 150_000.5 }), undefined);
  assert.equal(escrowHeldUgx({ jobId: "f" }), undefined);
});

test("the escrow sweep's job projection carries customerTotalUgx into the monitor", () => {
  // `gradeEscrowSweep` grades what the CALLER projected from Firestore, and the projection in
  // `index.ts` listed grandTotal and escrowAmount but not customerTotalUgx. A fix inside
  // `escrowHeldUgx` is invisible without this -- the field never reaches it.
  //
  // A source assertion, which is weaker than running the query and is chosen deliberately: the
  // projection sits in a Firestore callback no test here can execute. It is paired with the
  // behavioural test above, which proves the monitor grades a snapshot-priced job correctly once
  // the field is present. Together they cover the two halves; neither covers the other.
  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const from = source.indexOf("jobs.push({");
  // Slice to the closing `});` of that literal rather than a byte count: the projection carries a
  // comment block, and a fixed window silently stops covering the fields it was written for.
  const projection = source.slice(from, source.indexOf("});", from) + 3);
  assert.match(projection, /customerTotalUgx: data\.customerTotalUgx/);
  assert.match(projection, /grandTotal: data\.grandTotal/);
  assert.match(projection, /escrowAmount: data\.escrowAmount/);
});

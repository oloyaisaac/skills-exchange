/** REM-061: collection settlement push, and the polling budget that must stay bounded. */
import test from "node:test";
import assert from "node:assert/strict";

import {
  TERMINAL_COLLECTION_STATES,
  buildCollectionSettlementPush,
  collectionPollBudget,
  isTerminalCollectionState,
} from "../lib/collectionStatusPush.js";

const base = { escrowLocked: true, transactionRef: "tx-1", jobId: "job_1", amountUgx: 50000, serviceLabel: "plumbing" };

test("a successful collection tells the payer the money moved and is held", () => {
  const push = buildCollectionSettlementPush({ ...base, status: "SUCCESSFUL" });
  assert.equal(push.title, "Payment confirmed");
  assert.match(push.body, /UGX 50000/);
  assert.match(push.body, /plumbing/);
  assert.match(push.body, /escrow/);
  assert.deepEqual(push.data, {
    type: "MOMO_COLLECTION_SETTLED",
    jobId: "job_1",
    transactionRef: "tx-1",
    status: "SUCCESSFUL",
    escrowLocked: "true",
    deepLink: "skillsexchange://job/job_1/payment/tx-1",
  });
});

test("only terminal states are pushed", () => {
  for (const status of TERMINAL_COLLECTION_STATES) {
    assert.equal(isTerminalCollectionState(status), true, status);
    assert.ok(buildCollectionSettlementPush({ ...base, status }), status);
  }
  for (const status of ["PENDING", "NEEDS_RECONCILIATION", "", null, undefined, 7, {}]) {
    assert.equal(isTerminalCollectionState(status), false, String(status));
    assert.equal(buildCollectionSettlementPush({ ...base, status }), null, String(status));
  }
});

test("a reconciliation state never produces a confirmation or a failure sentence", () => {
  // NEEDS_RECONCILIATION means the platform does not know what happened. "Payment confirmed" and
  // "payment did not go through" are both guesses dressed as facts, and one of them is wrong.
  assert.equal(buildCollectionSettlementPush({ ...base, status: "NEEDS_RECONCILIATION" }), null);
});

test("a timed-out payment must not invite a retry", () => {
  // "Timed out" is not "failed": MTN may still settle it. Telling the payer to try again is how a
  // payer gets charged twice, which is the failure mode that costs real money.
  const push = buildCollectionSettlementPush({ ...base, status: "TIMEOUT" });
  assert.equal(push.data.status, "TIMEOUT");
  assert.match(push.body, /check your moMo messages/i);
  assert.doesNotMatch(push.body, /try again/i);
  assert.match(push.body, /twice/i);
});

test("a failed payment does say the payer may try again", () => {
  const push = buildCollectionSettlementPush({ ...base, status: "FAILED" });
  assert.match(push.body, /try again/i);
  assert.match(push.body, /not completed/i);
});

test("a push that cannot name the transaction is not sent", () => {
  // The transaction reference is the client's idempotency key for stopping its poll. A push without
  // it could only make the app reload everything.
  assert.equal(buildCollectionSettlementPush({ ...base, status: "SUCCESSFUL", transactionRef: "" }), null);
  assert.equal(buildCollectionSettlementPush({ ...base, status: "SUCCESSFUL", transactionRef: undefined }), null);
  assert.equal(buildCollectionSettlementPush({ ...base, status: "SUCCESSFUL", jobId: "" }), null);
});

test("an unknown amount or label degrades to a sentence that is still true", () => {
  const push = buildCollectionSettlementPush({
    escrowLocked: true, status: "SUCCESSFUL", transactionRef: "tx-1", jobId: "job_9",
  });
  assert.match(push.body, /your payment/i);
  assert.match(push.body, /job #job_9/);
  assert.doesNotMatch(push.body, /undefined|NaN|null/);

  const negative = buildCollectionSettlementPush({ ...base, status: "SUCCESSFUL", amountUgx: -5 });
  assert.doesNotMatch(negative.body, /UGX/);
  assert.match(negative.body, /^Your payment/i);
});

test("the deep link encodes both ids so a hostile one cannot escape the path", () => {
  const push = buildCollectionSettlementPush({
    escrowLocked: true, status: "SUCCESSFUL", transactionRef: "../users/x", jobId: "a/b",
  });
  assert.equal(push.data.deepLink, "skillsexchange://job/a%2Fb/payment/..%2Fusers%2Fx");
  assert.ok(!push.data.deepLink.includes("../"));
});

test("the polling budget is bounded no matter what a caller asks for", () => {
  // The criterion says "polling bounded". A caller passing 10_000 attempts would turn a bounded poll
  // into a background drain -- the exact bug the criterion names.
  const wild = collectionPollBudget(100000, 1);
  assert.equal(wild.attempts, 20);
  assert.equal(wild.intervalMs, 2000);
  assert.equal(wild.totalMs, 40_000);

  const zero = collectionPollBudget(0, 0);
  assert.equal(zero.attempts, 1);
  assert.equal(zero.intervalMs, 2000);

  const sane = collectionPollBudget();
  assert.equal(sane.attempts, 8);
  assert.equal(sane.intervalMs, 5_000);
  assert.equal(sane.totalMs, 40_000);
});

test("the default budget matches the constant the Android client uses", async () => {
  // The client hard-codes MOMO_STATUS_POLL_ATTEMPTS. If these drift, the server and the app disagree
  // about how long a payment takes and neither is obviously wrong.
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(
    new URL("../../app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt", import.meta.url),
    "utf8"
  );
  const attempts = source.match(/const val MOMO_STATUS_POLL_ATTEMPTS = (\d+)/);
  const interval = source.match(/const val MOMO_STATUS_POLL_INTERVAL_MS = ([\d_]+)L/);
  assert.ok(attempts, "the client attempts constant must exist");
  assert.ok(interval, "the client interval constant must exist");
  const budget = collectionPollBudget();
  assert.equal(Number(attempts[1]), budget.attempts);
  // The interval too: matching only the attempt count let my first draft claim 15s while the client
  // waits 5s, which is a drift the test was written to catch and did not.
  assert.equal(Number(interval[1].replace(/_/g, "")), budget.intervalMs);
  assert.equal(budget.totalMs, 40_000);
});


test("FULL-051: provider success without an explicit escrow effect never claims funded success", () => {
  for (const escrowLocked of [undefined, null, false, "true", 1]) {
    const push = buildCollectionSettlementPush({ ...base, status: "SUCCESSFUL", escrowLocked });
    assert.equal(push, null, "an old APK must never receive a SUCCESSFUL push without a lock");
  }
});

test("FULL-051: non-success cannot claim an escrow effect even with a contradictory input", () => {
  for (const status of ["FAILED", "CANCELLED", "TIMEOUT"]) {
    assert.equal(buildCollectionSettlementPush({ ...base, status, escrowLocked: true }).data.escrowLocked, "false");
  }
});

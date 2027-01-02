import test from "node:test";
import assert from "node:assert/strict";

import { CANCELLATION_CASES, cancelJob, policyUsableInProduction, validatePolicy } from "../lib/cancellation.js";

// A draft policy: every number is a placeholder awaiting a business decision.
const draft = {
  policyVersion: "DRAFT-1",
  approvedForProduction: false,
  clientLateCancellationBps: 0,
  providerNoShowCompensationBps: 0,
  platformMayRetainCancellationFee: false,
};

const approved = { ...draft, policyVersion: "APPROVED-2026-04", approvedForProduction: true };

const facts = (over = {}) => ({
  cancelledBy: "client",
  scenario: "A",
  collectedUgx: 250_000,
  laborTotalUgx: 250_000,
  agreedNonRefundableCostsUgx: 0,
  workStarted: false,
  completedBps: 0,
  ...over,
});

const balances = (o, collected) =>
  o.refundUgx + o.providerReceivesUgx + o.platformRetainsUgx === collected;

test("the module contains no invented percentage", () => {
  // The brief forbids automatic forfeiture percentages. Every rate here comes from the policy.
  const withZero = cancelJob(facts({ scenario: "B" }), draft);
  assert.equal(withZero.platformRetainsUgx, 0);
  assert.equal(withZero.providerReceivesUgx, 0);
  assert.equal(withZero.refundUgx, 250_000);
});

test("case A: client cancels before acceptance - full refund", () => {
  const o = cancelJob(facts(), approved);
  assert.equal(o.refundUgx, 250_000);
  assert.equal(o.requiresReview, false);
  assert.ok(balances(o, 250_000));
});

test("case A is a client cancellation only", () => {
  assert.throws(() => cancelJob(facts({ cancelledBy: "provider" }), approved), /case A is a client/);
});

test("case B with no configured fee refunds in full", () => {
  const o = cancelJob(facts({ scenario: "B", cancelledBy: "client" }), approved);
  assert.equal(o.refundUgx, 250_000);
  assert.ok(balances(o, 250_000));
});

test("case B applies an approved fee and still balances", () => {
  const policy = { ...approved, clientLateCancellationBps: 1500, platformMayRetainCancellationFee: true };
  const o = cancelJob(facts({ scenario: "B", cancelledBy: "client" }), policy);
  assert.equal(o.platformRetainsUgx, 37_500); // 15% of 250,000 - configured, not hardcoded
  assert.equal(o.refundUgx, 212_500);
  assert.ok(balances(o, 250_000));
});

test("case B pays agreed non-refundable costs to the provider", () => {
  const o = cancelJob(facts({ scenario: "B", cancelledBy: "client", agreedNonRefundableCostsUgx: 40_000 }), approved);
  assert.equal(o.providerReceivesUgx, 40_000);
  assert.equal(o.refundUgx, 210_000);
  assert.ok(balances(o, 250_000));
});

test("case B after work started is refused", () => {
  assert.throws(
    () => cancelJob(facts({ scenario: "B", cancelledBy: "client", workStarted: true }), approved),
    /use case E/,
  );
});

test("case C: provider cancels - client refunded in full", () => {
  const o = cancelJob(facts({ scenario: "C", cancelledBy: "provider" }), approved);
  assert.equal(o.refundUgx, 250_000);
  assert.equal(o.providerReceivesUgx, 0);
  assert.ok(/request another provider/.test(o.explanation));
});

test("case C pays goodwill compensation out of platform funds only", () => {
  const policy = { ...approved, providerNoShowCompensationBps: 500 };
  const o = cancelJob(facts({ scenario: "C", cancelledBy: "provider" }), policy);
  assert.equal(o.compensationUgx, 12_500);
  // Compensation must not come out of the client's refund.
  assert.equal(o.refundUgx, 250_000);
  assert.ok(balances(o, 250_000));
});

test("case D without evidence is refused", () => {
  assert.throws(
    () => cancelJob(facts({ scenario: "D", cancelledBy: "client" }), approved),
    /evidence reference/,
  );
});

test("case D with evidence refunds fully and flags review", () => {
  const o = cancelJob(
    facts({ scenario: "D", cancelledBy: "client", nonAttendanceEvidenceRef: "EV-77" }),
    approved,
  );
  assert.equal(o.refundUgx, 250_000);
  assert.equal(o.requiresReview, true);
  assert.ok(balances(o, 250_000));
});

test("case E pays for the completed share plus agreed costs", () => {
  const o = cancelJob(
    facts({ scenario: "E", workStarted: true, completedBps: 5000, agreedNonRefundableCostsUgx: 20_000 }),
    approved,
  );
  // 50% of 250,000 = 125,000 labour + 20,000 costs = 145,000 to the provider.
  assert.equal(o.providerReceivesUgx, 145_000);
  assert.equal(o.refundUgx, 105_000);
  assert.equal(o.requiresReview, true);
  assert.ok(balances(o, 250_000));
});

test("case E never pays the provider more than was collected", () => {
  const o = cancelJob(
    facts({ scenario: "E", workStarted: true, completedBps: 10_000, agreedNonRefundableCostsUgx: 250_000 - 1_000 }),
    approved,
  );
  assert.ok(o.providerReceivesUgx <= 250_000);
  assert.ok(o.refundUgx >= 0);
  assert.ok(balances(o, 250_000));
});

test("case F never records a payment", () => {
  const o = cancelJob(facts({ scenario: "F" }), approved);
  assert.equal(o.refundUgx, 0);
  assert.equal(o.providerReceivesUgx, 0);
  assert.ok(/not marked paid/.test(o.explanation));
  assert.ok(/idempotency/.test(o.nextAction));
});

test("case G refunds only the duplicate amount and requires review", () => {
  const o = cancelJob(
    facts({ scenario: "G", collectedUgx: 500_000, laborTotalUgx: 250_000, duplicateTransactionRefs: ["MOMO-1", "MOMO-1"] }),
    approved,
  );
  assert.equal(o.refundUgx, 250_000);
  assert.equal(o.providerReceivesUgx, 250_000);
  assert.equal(o.requiresReview, true);
  assert.ok(balances(o, 500_000));
});

test("every case balances when money was collected", () => {
  const policy = { ...approved, clientLateCancellationBps: 1000, platformMayRetainCancellationFee: true, providerNoShowCompensationBps: 500 };
  const cases = [
    facts({ scenario: "A" }),
    facts({ scenario: "B" }),
    facts({ scenario: "C", cancelledBy: "provider" }),
    facts({ scenario: "D", nonAttendanceEvidenceRef: "EV-1" }),
    facts({ scenario: "E", workStarted: true, completedBps: 3300, agreedNonRefundableCostsUgx: 12_345 }),
    facts({ scenario: "G", collectedUgx: 500_000, duplicateTransactionRefs: ["X"] }),
  ];
  for (const f of cases) {
    const o = cancelJob(f, policy);
    assert.ok(balances(o, f.collectedUgx), `case ${f.scenario} does not balance`);
    assert.ok(o.refundUgx >= 0 && o.providerReceivesUgx >= 0 && o.platformRetainsUgx >= 0);
  }
});

test("a fee above 100% is refused", () => {
  assert.throws(
    () => validatePolicy({ ...approved, clientLateCancellationBps: 10_001, platformMayRetainCancellationFee: true }),
    /basis points/,
  );
});

test("a fee with the retain flag off is refused as incoherent", () => {
  assert.throws(
    () => validatePolicy({ ...approved, clientLateCancellationBps: 500, platformMayRetainCancellationFee: false }),
    /one of the two is wrong/,
  );
});

test("a non-integer rate is refused", () => {
  assert.throws(() => validatePolicy({ ...approved, providerNoShowCompensationBps: 5.5 }), /integer/);
});

test("costs above what was collected are refused", () => {
  assert.throws(
    () => cancelJob(facts({ scenario: "B", agreedNonRefundableCostsUgx: 999_999 }), approved),
    /exceed what was collected/,
  );
});

test("an unapproved policy is reported as unusable in production", () => {
  assert.equal(policyUsableInProduction(draft).ok, false);
  assert.ok(/business decision/.test(policyUsableInProduction(draft).reason));
  assert.equal(policyUsableInProduction(approved).ok, true);
});

test("all seven cases are addressed", () => {
  assert.deepEqual([...CANCELLATION_CASES], ["A", "B", "C", "D", "E", "F", "G"]);
});

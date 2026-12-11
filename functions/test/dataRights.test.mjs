import test from "node:test";
import assert from "node:assert/strict";

import {
  DATA_CATEGORIES,
  RETENTION_CATALOGUE,
  createHold,
  deletionPermitted,
  deletionSummary,
  planDeletion,
  releaseHold,
  retentionDecision,
  ruleFor,
} from "../lib/dataRights.js";

const NOW = Date.parse("2026-06-01T00:00:00Z");
const DAY = 86_400_000;
const daysAgo = (n) => NOW - n * DAY;

test("every category has exactly one rule", () => {
  assert.equal(RETENTION_CATALOGUE.length, DATA_CATEGORIES.length);
  for (const category of DATA_CATEGORIES) assert.ok(ruleFor(category));
});

test("a rule states purpose and access, not just a duration", () => {
  for (const rule of RETENTION_CATALOGUE) {
    assert.ok(rule.purpose.length > 10, `${rule.category} has no purpose`);
    assert.ok(rule.access.length > 3, `${rule.category} has no access model`);
  }
});

test("a record inside its period is retained", () => {
  assert.deepEqual(
    retentionDecision({ category: "location_history", createdAt: daysAgo(10), now: NOW, subjectUid: "u", holds: [] }),
    { action: "RETAIN", reason: "WITHIN_PERIOD" },
  );
});

test("a record past its period is deleted or anonymised per its rule", () => {
  assert.deepEqual(
    retentionDecision({ category: "location_history", createdAt: daysAgo(40), now: NOW, subjectUid: "u", holds: [] }),
    { action: "DELETE", category: "location_history" },
  );
  assert.deepEqual(
    retentionDecision({ category: "profile", createdAt: daysAgo(400), now: NOW, subjectUid: "u", holds: [] }),
    { action: "ANONYMISE", category: "profile" },
  );
});

test("a category with no expiry is never auto-deleted", () => {
  assert.deepEqual(
    retentionDecision({ category: "admin_audit_log", createdAt: daysAgo(10_000), now: NOW, subjectUid: "u", holds: [] }),
    { action: "RETAIN", reason: "NO_EXPIRY" },
  );
});

test("an active legal hold beats an expired period", () => {
  const hold = createHold({
    holdRef: "HOLD-1",
    category: "message",
    subjectUid: "u",
    reason: "active_dispute",
    createdUid: "admin-1",
    createdAt: daysAgo(1),
  });
  assert.deepEqual(
    retentionDecision({ category: "message", createdAt: daysAgo(400), now: NOW, subjectUid: "u", holds: [hold] }),
    { action: "RETAIN", reason: "LEGAL_HOLD", holdRef: "HOLD-1" },
  );
});

test("a hold is scoped to its subject and category", () => {
  const hold = createHold({
    holdRef: "HOLD-1", category: "message", subjectUid: "u1", reason: "active_dispute", createdUid: "admin-1", createdAt: daysAgo(1),
  });
  // a different user's messages are not held
  assert.equal(
    retentionDecision({ category: "message", createdAt: daysAgo(400), now: NOW, subjectUid: "u2", holds: [hold] }).action,
    "DELETE",
  );
  // a different category for the same user is not held
  assert.equal(
    retentionDecision({ category: "profile", createdAt: daysAgo(400), now: NOW, subjectUid: "u1", holds: [hold] }).action,
    "ANONYMISE",
  );
});

test("a released hold no longer blocks deletion", () => {
  const hold = releaseHold(
    createHold({ holdRef: "H1", category: "message", subjectUid: "u", reason: "active_dispute", createdUid: "a", createdAt: daysAgo(10) }),
    daysAgo(1),
  );
  assert.equal(
    retentionDecision({ category: "message", createdAt: daysAgo(400), now: NOW, subjectUid: "u", holds: [hold] }).action,
    "DELETE",
  );
});

test("a hold needs a reference and an author", () => {
  assert.throws(
    () => createHold({ holdRef: " ", category: "message", subjectUid: "u", reason: "active_dispute", createdUid: "a", createdAt: NOW }),
    /needs a reference/,
  );
  assert.throws(
    () => createHold({ holdRef: "H", category: "message", subjectUid: "u", reason: "active_dispute", createdUid: "", createdAt: NOW }),
    /who created it/,
  );
});

test("a hold cannot be released twice or before creation", () => {
  const hold = createHold({ holdRef: "H", category: "message", subjectUid: "u", reason: "active_dispute", createdUid: "a", createdAt: NOW });
  assert.throws(() => releaseHold(hold, NOW - DAY), /before it was created/);
  const released = releaseHold(hold, NOW + DAY);
  assert.throws(() => releaseHold(released, NOW + 2 * DAY), /already released/);
});

test("an unknown category is refused rather than defaulted", () => {
  assert.throws(() => ruleFor("passwords"), /no retention rule/);
});

// Deletion workflow
const cleanRequest = () => ({
  uid: "u",
  requestedAt: NOW,
  blockers: [],
  holds: [],
  recordCreatedAt: { profile: daysAgo(10), payment_record: daysAgo(10) },
});

test("a clean account may be deleted", () => {
  const req = planDeletion(cleanRequest());
  assert.equal(deletionPermitted(req).ok, true);
});

test("each blocker prevents execution and is reported", () => {
  for (const blocker of ["OPEN_JOB", "PENDING_PAYMENT", "OPEN_DISPUTE", "ACTIVE_INVESTIGATION", "OUTSTANDING_REFUND"]) {
    const req = planDeletion({ ...cleanRequest(), blockers: [blocker] });
    const p = deletionPermitted(req);
    assert.equal(p.ok, false, `${blocker} must block`);
    assert.deepEqual(p.blockers, [blocker]);
  }
});

test("the plan covers every category", () => {
  const req = planDeletion(cleanRequest());
  assert.equal(req.plan.length, DATA_CATEGORIES.length);
});

test("the plan keeps a payment record longer than a profile", () => {
  const req = planDeletion({
    uid: "u", requestedAt: NOW, blockers: [], holds: [],
    recordCreatedAt: { profile: daysAgo(400), payment_record: daysAgo(400) },
  });
  const profile = req.plan.find((p) => p.category === "profile").decision;
  const payment = req.plan.find((p) => p.category === "payment_record").decision;
  assert.equal(profile.action, "ANONYMISE");
  assert.equal(payment.action, "RETAIN");
});

test("a hold inside a deletion request preserves that category", () => {
  const hold = createHold({ holdRef: "H", category: "message", subjectUid: "u", reason: "fraud_investigation", createdUid: "a", createdAt: NOW });
  const req = planDeletion({ ...cleanRequest(), holds: [hold], recordCreatedAt: { message: daysAgo(900) } });
  const msg = req.plan.find((p) => p.category === "message").decision;
  assert.equal(msg.action, "RETAIN");
  assert.equal(msg.reason, "LEGAL_HOLD");
});

test("the summary tells the user what survives", () => {
  const hold = createHold({ holdRef: "H", category: "message", subjectUid: "u", reason: "active_dispute", createdUid: "a", createdAt: NOW });
  const req = planDeletion({
    uid: "u", requestedAt: NOW, blockers: [], holds: [hold],
    recordCreatedAt: { profile: daysAgo(400), location_history: daysAgo(40), message: daysAgo(400) },
  });
  const s = deletionSummary(req);
  assert.ok(/Anonymised: profile/.test(s));
  assert.ok(/Deleted: location_history/.test(s));
  assert.ok(/Retained under a legal hold: message/.test(s));
});

test("deletion requires a uid", () => {
  assert.throws(() => planDeletion({ ...cleanRequest(), uid: "  " }), /uid is required/);
});

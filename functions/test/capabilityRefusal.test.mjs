/**
 * GAP-006 §3: authorization refusal auditing.
 *
 * `requireCapability` threw `permission-denied` and wrote nothing, so an administrator attempting a
 * capability they do not hold left no trace. For most capabilities that is correct. For the
 * consequential ones it is the single most interesting row an insider-threat review could find: someone
 * without `role.assign` trying to assign a role, or someone attempting `recovery.decide` on a request
 * they also reviewed.
 *
 * The pure planning half is tested exhaustively here, because it is where every rule that matters lives
 * and because it needs no Firestore. The callable-level half -- that a refused callable writes the entry
 * and STILL refuses, and that a failure to write does not change the refusal -- is in
 * `test/callables/refusalAuditing.test.mjs`.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  CONSEQUENTIAL_CAPABILITIES,
  REFUSALS_PER_ACTOR_HOUR,
  REFUSAL_RECORD_TYPE,
  findRepeatedDenials,
  isConsequential,
  planRefusal,
  refusalCounterId,
  refusalEvent,
  refusalHourBucket,
  refusalLedgerId,
  refusalReasonFor,
} from "../lib/capabilityRefusal.js";
import { ADMIN_CAPABILITIES } from "../lib/adminRoles.js";
import { AUDIT_ACTIONS } from "../lib/sensitiveAccess.js";

const NOW = 1_700_000_000_000;
const ACTOR = "operator_1";

/* ------------------------------------------------------- the consequential list */

test("every consequential capability is a real capability", () => {
  // A typo here would make a consequential refusal silently take the counter tier -- the check would run
  // and record the wrong thing, which is worse than not recording at all.
  for (const capability of CONSEQUENTIAL_CAPABILITIES) {
    assert.ok(
      ADMIN_CAPABILITIES.includes(capability),
      `${capability} is listed as consequential but is not in the grant matrix`
    );
  }
});

test("the capabilities that move money or power are all consequential", () => {
  // Named explicitly so deleting one from the list is a conscious act with a failing test.
  for (const capability of ["role.assign", "payment.refund", "user.suspend", "recovery.decide", "evidence.read", "kyc.document.read"]) {
    assert.equal(isConsequential(capability), true, `${capability} must record at full fidelity`);
  }
});

test("a read capability is NOT consequential and takes the counter tier", () => {
  // Otherwise every failed button press by a read-only auditor writes a hash-chained row.
  assert.equal(isConsequential("user.read"), false);
  assert.equal(isConsequential("audit.read"), false);
});

test("an unknown capability takes the counter tier, not the ledger", () => {
  // The capability comes from a constant; an unknown name means the code and the matrix disagree, and a
  // full-fidelity entry for something that does not exist is noise in the tier meant to be signal.
  assert.equal(isConsequential("wizard.teleport"), false);
});

/* ------------------------------------------------------------------- the tiers */

test("a consequential refusal under the cap writes one ledger entry", () => {
  const plan = planRefusal({ actorUid: ACTOR, capability: "role.assign", now: NOW, entriesThisHour: 0 });
  assert.equal(plan.tier, "ledger");
  assert.equal(plan.suppressCount, 0);
});

test("a consequential refusal AT the cap is throttled, not written", () => {
  const plan = planRefusal({
    actorUid: ACTOR,
    capability: "role.assign",
    now: NOW,
    entriesThisHour: REFUSALS_PER_ACTOR_HOUR,
  });
  assert.equal(plan.tier, "ledger-throttled");
  assert.ok(plan.suppressCount > 0);
});

test("the suppressed count accumulates across the hour", () => {
  // The marker reports a RUNNING TOTAL, not "1". A trail that says "1 suppressed" when 400 were is the
  // kind of quietly-wrong record this repository keeps finding.
  const first = planRefusal({
    actorUid: ACTOR, capability: "role.assign", now: NOW,
    entriesThisHour: REFUSALS_PER_ACTOR_HOUR, suppressedSoFar: 0,
  });
  const tenth = planRefusal({
    actorUid: ACTOR, capability: "role.assign", now: NOW,
    entriesThisHour: REFUSALS_PER_ACTOR_HOUR, suppressedSoFar: 9,
  });
  assert.equal(first.suppressCount, 1);
  assert.equal(tenth.suppressCount, 10);
});

test("an inconsequential refusal writes only a counter", () => {
  const plan = planRefusal({ actorUid: ACTOR, capability: "user.read", now: NOW, entriesThisHour: 0 });
  assert.equal(plan.tier, "counter");
});

test("a loop of inconsequential refusals produces ONE document, not one per attempt", () => {
  // This is the denial-of-service property. Every refusal in the same hour for the same actor and
  // capability must resolve to the same counter id.
  const ids = new Set();
  for (let i = 0; i < 500; i += 1) {
    const plan = planRefusal({ actorUid: ACTOR, capability: "user.read", now: NOW + i * 1000, entriesThisHour: 0 });
    ids.add(plan.counterId);
  }
  assert.equal(ids.size, 1, "500 refusals in one hour must share one counter document");
});

test("the counter rolls over on the hour boundary", () => {
  const a = refusalCounterId(ACTOR, "user.read", refusalHourBucket(NOW));
  const b = refusalCounterId(ACTOR, "user.read", refusalHourBucket(NOW + 3_600_000));
  assert.notEqual(a, b, "a counter per hour, not a counter forever");
});

test("counters for DIFFERENT actors or capabilities never collide", () => {
  const bucket = refusalHourBucket(NOW);
  const ids = new Set([
    refusalCounterId("actor_a", "user.read", bucket),
    refusalCounterId("actor_b", "user.read", bucket),
    refusalCounterId("actor_a", "audit.read", bucket),
  ]);
  assert.equal(ids.size, 3);
});

test("a uid containing a slash cannot escape its collection", () => {
  // A document id with a `/` is a path traversal into another collection. A uid is opaque, and a future
  // identity provider could hand us one.
  const id = refusalCounterId("../../admin_audit/x", "role.assign", 1);
  assert.equal(id.includes("/"), false);
  assert.equal(refusalLedgerId("../../admin_audit/x", NOW).includes("/"), false);
});

test("the ledger id is per-actor-day, matching the sensitive-read chain", () => {
  const id = refusalLedgerId(ACTOR, NOW);
  assert.match(id, /^operator_1_\d{4}-\d{2}-\d{2}$/);
});

/* ------------------------------------------------------------------ the event */

test("the refusal event is shaped for the existing hash chain", () => {
  const event = refusalEvent({
    actorUid: ACTOR,
    capability: "role.assign",
    reason: "NOT_GRANTED",
    operation: "assignAdminRole",
  });
  assert.equal(event.action, "CAPABILITY_REFUSED");
  assert.equal(event.recordType, REFUSAL_RECORD_TYPE);
  assert.equal(event.outcome, "DENIED");
  assert.equal(event.denialReason, "NOT_GRANTED");
  assert.equal(event.resultCount, 0);
  assert.equal(event.purposeRef, "capability:role.assign");
  assert.equal(event.operation, "assignAdminRole");
});

test("CAPABILITY_REFUSED is a declared audit action", () => {
  // The chain's own action list must know it, or a future reader of the trail cannot classify the row.
  assert.ok(AUDIT_ACTIONS.includes("CAPABILITY_REFUSED"));
});

test("the event carries NO subject and no payload", () => {
  // A refusal happens before the target is resolved. Recording a client-supplied id would write
  // attacker-controlled data into a tamper-evident trail.
  const event = refusalEvent({ actorUid: ACTOR, capability: "role.assign", reason: "NO_ROLE", operation: "x" });
  assert.equal(event.subjectUid, "");
  assert.equal("targetUid" in event, false);
  assert.equal("data" in event, false);
  assert.deepEqual(Object.keys(event).sort(), [
    "action", "actorUid", "denialReason", "operation", "outcome", "purposeRef", "recordType", "resultCount", "subjectUid",
  ]);
});

test("the event carries no role list", () => {
  // `NOT_GRANTED` is sufficient; the roles the caller holds are useful to them in the thrown message and
  // unnecessary in a durable store.
  const event = refusalEvent({ actorUid: ACTOR, capability: "role.assign", reason: "NOT_GRANTED", operation: "x" });
  const serialised = JSON.stringify(event);
  assert.equal(/held|roles|super_admin/.test(serialised), false);
});

test("a long operation name is truncated rather than rejected", () => {
  const event = refusalEvent({ actorUid: ACTOR, capability: "role.assign", reason: "NOT_GRANTED", operation: "x".repeat(500) });
  assert.equal(event.operation.length, 96);
});

/* ---------------------------------------------------------------- the reasons */

test("a non-administrator refusal is NO_ROLE", () => {
  assert.equal(refusalReasonFor({ hasAdminClaim: false }), "NO_ROLE");
});

test("an administrator without the capability is NOT_GRANTED", () => {
  // The overwhelmingly common case, and not by itself suspicious. Conflating it with NO_ROLE would make
  // every read-only auditor's stray click look like an outsider probe.
  assert.equal(refusalReasonFor({ hasAdminClaim: true }), "NOT_GRANTED");
});

test("a revoked administrator is REVOKED, not NOT_GRANTED", () => {
  // `adminRevoked` is read from the token, so the distinction is available. A revoked account still
  // pressing buttons is a different signal from a scoped one.
  assert.equal(refusalReasonFor({ hasAdminClaim: true, revoked: true }), "REVOKED");
});

test("a malformed role claim is UNKNOWN_ROLE", () => {
  assert.equal(refusalReasonFor({ hasAdminClaim: true, malformedRoles: true }), "UNKNOWN_ROLE");
});

test("revoked outranks malformed", () => {
  // Both present: the revocation is the reason access is gone, and it is the one an investigator needs.
  assert.equal(refusalReasonFor({ hasAdminClaim: true, revoked: true, malformedRoles: true }), "REVOKED");
});

/* ================================================================================================
 * §3.4: the repeated-refusal rule, and the reason `denialCount` was the wrong reader.
 * ==============================================================================================*/

test("the rule fires on the threshold and not below it", () => {
  // Five refusals of one capability in one hour is the insider signal the spec describes. Four is a
  // mistake; the boundary is asserted on both sides so a later refactor cannot move it silently.
  const bucket = 500_000;
  const rows = [
    { actorUid: "admin_a", capability: "payment.refund", hourBucket: bucket, count: 4 },
  ];
  assert.deepEqual(findRepeatedDenials(rows, [bucket], 5), [], "four is below the threshold");
  rows[0].count = 5;
  const findings = findRepeatedDenials(rows, [bucket], 5);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].denials, 5);
  assert.deepEqual(findings[0].capabilities, ["payment.refund"]);
});

test("counts SUM across capabilities for one actor", () => {
  // An attacker probing five different capabilities twice each is the same insider signal as one
  // capability five times, and per-capability thresholds would miss it entirely.
  const bucket = 500_000;
  const rows = [
    { actorUid: "admin_a", capability: "payment.refund", hourBucket: bucket, count: 2 },
    { actorUid: "admin_a", capability: "role.assign", hourBucket: bucket, count: 2 },
    { actorUid: "admin_a", capability: "recovery.decide", hourBucket: bucket, count: 1 },
  ];
  const findings = findRepeatedDenials(rows, [bucket], 5);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].denials, 5);
  // Most-refused first, so the operator reads the capability that was actually tried hardest.
  assert.deepEqual(findings[0].capabilities, ["payment.refund", "role.assign", "recovery.decide"]);
});

test("actors are counted separately, never pooled", () => {
  const bucket = 500_000;
  const rows = [
    { actorUid: "admin_a", capability: "payment.refund", hourBucket: bucket, count: 3 },
    { actorUid: "admin_b", capability: "payment.refund", hourBucket: bucket, count: 3 },
  ];
  assert.deepEqual(findRepeatedDenials(rows, [bucket], 5), [], "3 + 3 across two actors is not 6 for one");
});

test("a row OUTSIDE the window is ignored", () => {
  // The window is the discriminator: the same count one hour earlier must not fire.
  const current = 500_000;
  const rows = [{ actorUid: "admin_a", capability: "role.assign", hourBucket: current - 2, count: 99 }];
  assert.deepEqual(findRepeatedDenials(rows, [current - 1, current], 5), []);
});

test("both window buckets contribute, and the finding reports the window it covered", () => {
  const current = 500_000;
  const rows = [
    { actorUid: "admin_a", capability: "role.assign", hourBucket: current - 1, count: 3 },
    { actorUid: "admin_a", capability: "role.assign", hourBucket: current, count: 2 },
  ];
  const findings = findRepeatedDenials(rows, [current - 1, current], 5);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].denials, 5);
  assert.equal(findings[0].fromBucket, current - 1);
  assert.equal(findings[0].toBucket, current);
});

test("malformed counter data cannot manufacture a finding", () => {
  // These documents are written by our own code, but a corrupt or partially-written row must not page.
  // A false page on the insider-signal channel is how the channel gets ignored.
  const bucket = 500_000;
  const rows = [
    { actorUid: "admin_a", capability: "role.assign", hourBucket: bucket, count: Number.NaN },
    { actorUid: "admin_a", capability: "role.assign", hourBucket: bucket, count: -50 },
    { actorUid: "admin_a", capability: "role.assign", hourBucket: bucket, count: 0 },
    { actorUid: "admin_a", capability: "role.assign", hourBucket: bucket, count: Number.POSITIVE_INFINITY },
  ];
  assert.deepEqual(findRepeatedDenials(rows, [bucket], 5), []);
});

test("a malformed threshold disables the rule rather than firing on everything", () => {
  const bucket = 500_000;
  const rows = [{ actorUid: "admin_a", capability: "role.assign", hourBucket: bucket, count: 100 }];
  assert.deepEqual(findRepeatedDenials(rows, [bucket], 0), []);
  assert.deepEqual(findRepeatedDenials(rows, [bucket], Number.NaN), []);
  assert.deepEqual(findRepeatedDenials(rows, [bucket], -1), []);
});

test("findings are ordered loudest first, and the capability list is capped", () => {
  const bucket = 500_000;
  const rows = [
    { actorUid: "admin_quiet", capability: "user.read", hourBucket: bucket, count: 5 },
    { actorUid: "admin_loud", capability: "role.assign", hourBucket: bucket, count: 40 },
  ];
  for (let i = 0; i < 10; i += 1) {
    rows.push({ actorUid: "admin_loud", capability: `cap_${i}.read`, hourBucket: bucket, count: 1 });
  }
  const findings = findRepeatedDenials(rows, [bucket], 5);
  assert.equal(findings[0].actorUid, "admin_loud", "the loudest actor is the first thing an operator reads");
  assert.equal(findings[0].capabilities.length, 5, "the capability list is capped so a wide probe cannot bloat the alert");
  // The highest-count capability is never the one dropped by the cap.
  assert.equal(findings[0].capabilities[0], "role.assign");
});

test("an empty window produces no findings rather than throwing", () => {
  assert.deepEqual(findRepeatedDenials([], [1, 2], 5), []);
});

test("the aggregated tier really does not write a ledger row per refusal", () => {
  // The reason this rule reads COUNTERS: `planRefusal` returns `counter` for an inconsequential
  // capability, and the ledger is never touched. Counting ledger rows -- which is what
  // `sensitiveAccess.denialCount` takes -- would see zero and miss the loop entirely.
  const plan = planRefusal({
    actorUid: "admin_a",
    capability: "user.read",
    now: 1_700_000_000_000,
    entriesThisHour: 0,
  });
  assert.equal(plan.tier, "counter");
});

import test from "node:test";
import assert from "node:assert/strict";

import {
  RESTRICTABLE_CAPABILITIES,
  applyAppealOutcome,
  buildEnforcement,
  buildEnforcementState,
  checkAppealDecidable,
  decideAppeal,
  hasLegacyEnforcementHold,
  isRestrictedAt,
  restrictedCapabilities,
  submitAppeal,
  toAppealQueueRow,
  sortAppealQueue,
} from "../lib/enforcement.js";

const T0 = 1_800_000_000_000;
const DAY = 86_400_000;

const base = {
  enforcementRef: "ENF-1",
  targetUid: "worker-1",
  actorUid: "admin-1",
  policyRef: "POL-CONDUCT-3",
  issuedAt: T0,
  appealable: true,
};

const suspension = () =>
  buildEnforcement({ ...base, action: "SUSPENSION", expiresAt: T0 + 7 * DAY });
const stateOf = (records, uid = "worker-1", revision = 1) => buildEnforcementState(records, uid, revision);
const restricted = (records, uid, capability, now) =>
  isRestrictedAt(stateOf(records, uid), uid, capability, now);

test("legacy account holds remain fail-closed without being converted into canonical decisions", () => {
  for (const field of ["suspended", "isSuspended", "isRestricted"]) {
    assert.equal(hasLegacyEnforcementHold({}), false, `${field}: absent is not an invented hold`);
    assert.equal(hasLegacyEnforcementHold({ [field]: false }), false, `${field}: literal false is clear`);
    assert.equal(hasLegacyEnforcementHold({ [field]: true }), true, `${field}: true remains held`);
    for (const malformed of [null, "false", 0, {}]) {
      assert.equal(hasLegacyEnforcementHold({ [field]: malformed }), true, `${field}: malformed ${String(malformed)} fails closed`);
    }
  }
});

test("a warning records but restricts nothing", () => {
  const w = buildEnforcement({ ...base, action: "WARNING" });
  assert.deepEqual(w.revoked, []);
  assert.equal(restricted([w], "worker-1", "accept_job", T0 + DAY), false);
});

test("a suspension removes work capabilities but keeps sign_in so the user can appeal", () => {
  const s = suspension();
  assert.equal(restricted([s], "worker-1", "accept_job", T0 + DAY), true);
  assert.equal(restricted([s], "worker-1", "receive_payout", T0 + DAY), true);
  assert.equal(restricted([s], "worker-1", "sign_in", T0 + DAY), false);
  assert.ok(!s.revoked.includes("sign_in"));
});

test("a suspension expires on its own clock", () => {
  const s = suspension();
  assert.equal(restricted([s], "worker-1", "accept_job", T0 + 6 * DAY), true);
  assert.equal(restricted([s], "worker-1", "accept_job", T0 + 8 * DAY), false);
});

test("rebuilding an enforcement state rejects malformed matching history rather than losing a restriction", () => {
  const malformed = [
    { ...suspension(), revoked: undefined },
    { ...suspension(), expiresAt: "later" },
    { ...suspension(), action: "SUSPENSION", revoked: ["unknown_capability"] },
    { ...suspension(), action: "UNRECOGNIZED", revoked: [] },
  ];
  for (const record of malformed) {
    assert.throws(() => stateOf([record]), /malformed record/);
  }
});

test("expired or identity-malformed history is still rejected during projection rebuild", () => {
  const expired = { ...suspension(), issuedAt: T0 - 2 * DAY, expiresAt: T0 - DAY };
  const malformed = [
    { ...expired, issuedAt: undefined },
    { ...expired, issuedAt: "issued earlier" },
    { ...expired, expiresAt: T0 - 1, issuedAt: T0 },
    { ...expired, enforcementRef: " " },
    { ...expired, actorUid: " " },
    { ...expired, policyRef: " " },
    { ...expired, appealable: undefined },
    { ...expired, revoked: [] },
    { ...expired, revoked: ["post_job", "send_message", "receive_payout", "submit_review"] },
  ];
  for (const record of malformed) {
    assert.throws(() => stateOf([record]), /malformed record/);
  }
});

test("missing or malformed canonical state fails closed", () => {
  const valid = stateOf([suspension()]);
  const malformed = [
    undefined,
    null,
    { ...valid, schemaVersion: 2 },
    { ...valid, targetUid: "another-user" },
    { ...valid, revision: -1 },
    { ...valid, permanentCapabilities: ["unknown"] },
    { ...valid, restrictionUntil: { accept_job: "tomorrow" } },
    { ...valid, restrictionUntil: { accept_job: null } },
    { ...valid, restrictionUntil: { unknown_capability: T0 + DAY } },
  ];
  for (const state of malformed) {
    assert.equal(isRestrictedAt(state, "worker-1", "accept_job", T0 + DAY), true);
  }
});

test("enforcement creation refuses incomplete identity and appealability metadata", () => {
  assert.throws(() => buildEnforcement({ ...base, enforcementRef: " " , action: "WARNING" }), /stable reference/);
  assert.throws(() => buildEnforcement({ ...base, targetUid: " ", action: "WARNING" }), /target account/);
  assert.throws(() => buildEnforcement({ ...base, appealable: undefined, action: "WARNING" }), /appealable/);
});

test("a restriction is targeted: another user is unaffected", () => {
  const s = suspension();
  assert.equal(restricted([s], "worker-2", "accept_job", T0 + DAY), false);
});

test("termination removes sign_in and never expires", () => {
  const t = buildEnforcement({ ...base, action: "TERMINATION", evidenceRef: "EVID-9" });
  assert.equal(restricted([t], "worker-1", "sign_in", T0 + 10_000 * DAY), true);
  assert.deepEqual([...t.revoked].sort(), [...RESTRICTABLE_CAPABILITIES].sort());
});

test("termination requires evidence", () => {
  assert.throws(
    () => buildEnforcement({ ...base, action: "TERMINATION" }),
    /TERMINATION requires evidenceRef/,
  );
});

test("termination cannot carry an expiry", () => {
  assert.throws(
    () => buildEnforcement({ ...base, action: "TERMINATION", evidenceRef: "E", expiresAt: T0 + DAY }),
    /TERMINATION cannot carry expiresAt/,
  );
});

test("a timed restriction requires an end date", () => {
  assert.throws(() => buildEnforcement({ ...base, action: "SUSPENSION" }), /requires expiresAt/);
  assert.throws(
    () => buildEnforcement({ ...base, action: "RESTRICTION" }),
    /requires expiresAt/,
  );
});

test("an end date must be in the future", () => {
  assert.throws(
    () => buildEnforcement({ ...base, action: "SUSPENSION", expiresAt: T0 }),
    /expiresAt must be after issuedAt/,
  );
});

test("an enforcement act needs a policy reference", () => {
  assert.throws(
    () => buildEnforcement({ ...base, action: "WARNING", policyRef: "  " }),
    /policyRef is required/,
  );
});

test("an administrator cannot enforce against themselves", () => {
  assert.throws(
    () => buildEnforcement({ ...base, action: "WARNING", targetUid: "admin-1" }),
    /own account/,
  );
});

test("an act must name its administrator", () => {
  assert.throws(() => buildEnforcement({ ...base, action: "WARNING", actorUid: "" }), /administrator/);
});

test("restrictedCapabilities lists exactly what is blocked by the canonical state", () => {
  const s = suspension();
  assert.deepEqual(restrictedCapabilities(stateOf([s]), "worker-1", T0 + DAY).sort(), [
    "accept_job",
    "post_job",
    "receive_payout",
    "send_message",
    "submit_review",
  ]);
});

test("the canonical aggregate keeps the maximum expiry when timed records overlap", () => {
  const short = buildEnforcement({ ...base, action: "RESTRICTION", expiresAt: T0 + DAY });
  const longer = buildEnforcement({ ...base, enforcementRef: "ENF-2", action: "RESTRICTION", expiresAt: T0 + 30 * DAY });
  const state = stateOf([short, longer]);
  assert.equal(state.restrictionUntil.post_job, T0 + 30 * DAY);
  assert.equal(isRestrictedAt(state, "worker-1", "post_job", T0 + 5 * DAY), true);
  assert.equal(isRestrictedAt(state, "worker-1", "post_job", T0 + 40 * DAY), false);
});

test("expired timestamps remain deterministic in the aggregate and need no scheduled cleanup", () => {
  const expired = buildEnforcement({
    ...base,
    issuedAt: T0 - 2 * DAY,
    action: "RESTRICTION",
    expiresAt: T0 - DAY,
  });
  const state = buildEnforcementState([expired], "worker-1", 7);
  assert.equal(state.restrictionUntil.post_job, T0 - DAY);
  assert.equal(isRestrictedAt(state, "worker-1", "post_job", T0), false);
  assert.deepEqual(buildEnforcementState([expired], "worker-1", 7), state,
    "reconciling identical history does not depend on wall-clock time");
});

// Appeals
test("the subject may appeal within the window", () => {
  const a = submitAppeal(suspension(), { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0 + DAY, windowMs: 14 * DAY });
  assert.equal(a.deadline, T0 + 15 * DAY);
  assert.equal(a.outcome, null, "new pending appeals persist the explicit null used by the queue filter");
});

test("a third party cannot appeal someone else's decision", () => {
  assert.throws(
    () => submitAppeal(suspension(), { appealRef: "AP-1", submittedBy: "worker-2", submittedAt: T0, windowMs: DAY }),
    /only the subject/,
  );
});

test("appeal submission refuses missing identity and non-finite clocks", () => {
  const record = suspension();
  assert.throws(
    () => submitAppeal(record, { appealRef: " ", submittedBy: "worker-1", submittedAt: T0, windowMs: DAY }),
    /stable reference/,
  );
  assert.throws(
    () => submitAppeal(record, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: Number.NaN, windowMs: DAY }),
    /submission time/,
  );
});

test("a final decision cannot be appealed", () => {
  const final = buildEnforcement({ ...base, action: "SUSPENSION", expiresAt: T0 + DAY, appealable: false });
  assert.throws(() => submitAppeal(final, { appealRef: "A", submittedBy: "worker-1", submittedAt: T0, windowMs: DAY }), /not appealable/);
});

test("the issuing administrator cannot decide the appeal", () => {
  const s = suspension();
  const a = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY });
  assert.deepEqual(checkAppealDecidable(a, s, { outcome: "UPHELD", decidedBy: "admin-1", decidedAt: T0 + DAY }), {
    ok: false,
    reason: "SELF_REVIEW",
  });
});

test("appeal decisions require a valid subject, decision link and finite in-window clocks", () => {
  const record = suspension();
  const appeal = submitAppeal(record, {
    appealRef: "AP-1",
    submittedBy: "worker-1",
    submittedAt: T0 + 1,
    windowMs: 14 * DAY,
  });
  const decision = { outcome: "UPHELD", decidedBy: "admin-2", decidedAt: T0 + DAY };

  assert.deepEqual(checkAppealDecidable({ ...appeal, enforcementRef: "ENF-OTHER" }, record, decision), {
    ok: false,
    reason: "NOT_APPEALABLE",
  });
  assert.deepEqual(checkAppealDecidable({ ...appeal, submittedBy: "worker-2" }, record, decision), {
    ok: false,
    reason: "WRONG_PARTY",
  });
  assert.deepEqual(checkAppealDecidable({ ...appeal, deadline: Number.NaN }, record, decision), {
    ok: false,
    reason: "NOT_APPEALABLE",
  });
  assert.deepEqual(checkAppealDecidable(appeal, record, { ...decision, decidedAt: Number.NaN }), {
    ok: false,
    reason: "NOT_APPEALABLE",
  });
});

test("an appeal is decided once", () => {
  const s = suspension();
  const a = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY });
  const decided = decideAppeal(a, s, { outcome: "UPHELD", decidedBy: "admin-2", decidedAt: T0 + DAY });
  assert.deepEqual(checkAppealDecidable(decided, s, { outcome: "OVERTURNED", decidedBy: "admin-3", decidedAt: T0 + DAY }), {
    ok: false,
    reason: "ALREADY_DECIDED",
  });
});

test("a different administrator may decide", () => {
  const s = suspension();
  const a = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY });
  const decided = decideAppeal(a, s, { outcome: "OVERTURNED", decidedBy: "admin-2", decidedAt: T0 + DAY });
  assert.equal(decided.outcome, "OVERTURNED");
  assert.equal(decided.decidedBy, "admin-2");
});

test("a decision after the deadline is refused", () => {
  const s = suspension();
  const a = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: DAY });
  assert.deepEqual(checkAppealDecidable(a, s, { outcome: "UPHELD", decidedBy: "admin-2", decidedAt: T0 + 9 * DAY }), {
    ok: false,
    reason: "WINDOW_CLOSED",
  });
});

test("OVERTURNED lifts the restriction but keeps the decision on record", () => {
  const s = suspension();
  const a = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY });
  const decided = decideAppeal(a, s, { outcome: "OVERTURNED", decidedBy: "admin-2", decidedAt: T0 + DAY });
  const lifted = applyAppealOutcome(s, decided);
  assert.deepEqual(lifted.revoked, []);
  assert.equal(lifted.liftedByAppeal, "AP-1", "an empty revoked set is accepted only with the appeal that cleared it");
  assert.equal(restricted([lifted], "worker-1", "accept_job", T0 + 2 * DAY), false);
  // The record still exists and still names the actor: the mistake is auditable.
  assert.equal(lifted.enforcementRef, s.enforcementRef);
  assert.equal(lifted.actorUid, "admin-1");
});

test("UPHELD leaves the restriction running", () => {
  const s = suspension();
  const a = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY });
  const decided = decideAppeal(a, s, { outcome: "UPHELD", decidedBy: "admin-2", decidedAt: T0 + DAY });
  const kept = applyAppealOutcome(s, decided);
  assert.equal(restricted([kept], "worker-1", "accept_job", T0 + 2 * DAY), true);
});

test("REDUCED uses a separate replacement expiry and keeps the restriction active until that deadline", () => {
  const s = suspension();
  const a = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY });
  const decided = decideAppeal(a, s, { outcome: "REDUCED", decidedBy: "admin-2", decidedAt: T0 + 2 * DAY });
  const reducedExpiresAt = T0 + 5 * DAY;
  const reduced = applyAppealOutcome(s, decided, reducedExpiresAt);
  const state = stateOf([reduced], "worker-1", 2);
  assert.equal(state.restrictionUntil.accept_job, reducedExpiresAt);
  assert.equal(isRestrictedAt(state, "worker-1", "accept_job", T0 + 3 * DAY), true);
  assert.equal(isRestrictedAt(state, "worker-1", "accept_job", T0 + 6 * DAY), false);
});

test("REDUCED without an explicit future, shorter expiry is refused", () => {
  const s = suspension();
  const a = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY });
  const decided = decideAppeal(a, s, { outcome: "REDUCED", decidedBy: "admin-2", decidedAt: T0 + 2 * DAY });
  assert.throws(() => applyAppealOutcome(s, decided), /explicit finite replacement expiry/);
  assert.throws(() => applyAppealOutcome(s, decided, T0 + 2 * DAY), /future and precede/);
  assert.throws(() => applyAppealOutcome(s, decided, T0 + 8 * DAY), /future and precede/);
});

test("a warning with no revoked capabilities cannot be reduced by changing an expiry", () => {
  const warning = buildEnforcement({ ...base, action: "WARNING" });
  const appeal = submitAppeal(warning, {
    appealRef: "AP-WARN", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY,
  });
  const decision = { outcome: "REDUCED", decidedBy: "admin-2", decidedAt: T0 + DAY };
  assert.deepEqual(checkAppealDecidable(appeal, warning, decision), { ok: false, reason: "NOT_APPEALABLE" });
  assert.throws(() => applyAppealOutcome(warning, { ...appeal, outcome: "REDUCED", ...decision }, T0 + 2 * DAY),
    /only a timed restriction/);
});

test("lifting one overlapping record preserves the other record's restriction", () => {
  const shorter = buildEnforcement({ ...base, action: "SUSPENSION", expiresAt: T0 + 2 * DAY });
  const longer = buildEnforcement({ ...base, enforcementRef: "ENF-2", action: "SUSPENSION", expiresAt: T0 + 8 * DAY });
  const appeal = submitAppeal(shorter, {
    appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0 + DAY, windowMs: 14 * DAY,
  });
  const decided = decideAppeal(appeal, shorter, {
    outcome: "OVERTURNED", decidedBy: "admin-2", decidedAt: T0 + DAY + 1,
  });
  const lifted = applyAppealOutcome(shorter, decided);
  const state = stateOf([lifted, longer], "worker-1", 3);
  assert.equal(state.restrictionUntil.accept_job, T0 + 8 * DAY);
  assert.equal(isRestrictedAt(state, "worker-1", "accept_job", T0 + 2 * DAY), true);
});

test("a permanent termination cannot be reduced into an undefined expiry policy", () => {
  const termination = buildEnforcement({ ...base, action: "TERMINATION", evidenceRef: "EVID-9" });
  const appeal = submitAppeal(termination, {
    appealRef: "AP-TERM", submittedBy: "worker-1", submittedAt: T0 + DAY, windowMs: 14 * DAY,
  });
  assert.deepEqual(checkAppealDecidable(appeal, termination, {
    outcome: "REDUCED", decidedBy: "admin-2", decidedAt: T0 + 2 * DAY,
  }), { ok: false, reason: "NOT_APPEALABLE" });
});

test("an appeal cannot be applied to a different decision", () => {
  const s = suspension();
  const other = buildEnforcement({ ...base, enforcementRef: "ENF-9", action: "SUSPENSION", expiresAt: T0 + DAY });
  const a = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY });
  const decided = decideAppeal(a, s, { outcome: "OVERTURNED", decidedBy: "admin-2", decidedAt: T0 + DAY });
  assert.throws(() => applyAppealOutcome(other, decided), /does not belong/);
});

test("a pending appeal with either null or a legacy-missing outcome cannot be applied", () => {
  const s = suspension();
  const pending = submitAppeal(s, { appealRef: "AP-1", submittedBy: "worker-1", submittedAt: T0, windowMs: 14 * DAY });
  const legacyPending = { ...pending };
  delete legacyPending.outcome;
  assert.throws(() => applyAppealOutcome(s, pending), /no outcome/);
  assert.throws(() => applyAppealOutcome(s, legacyPending), /no outcome/);
});

// ---------------------------------------------------------------------------------------------
// Requirement 48: the appeal route the safety freeze writes `appealable: true` for, and that
// nothing could reach until `appealSafetyDecision` existed.
// ---------------------------------------------------------------------------------------------

test("REQ-48: a safety freeze is appealable, and its subject can file an appeal", () => {
  // `reportIncident` writes the intake freeze with this exact shape. If the two ever disagree, a person is
  // told they can appeal a decision that `submitAppeal` will refuse, which is worse than no promise at all.
  const freeze = buildEnforcement({
    enforcementRef: "SAFETY-abc123",
    targetUid: "worker-1",
    action: "SUSPENSION",
    policyRef: "SAFETY_INCIDENT",
    evidenceRef: "abc123",
    actorUid: "system:safety-intake",
    issuedAt: 1_000,
    expiresAt: 1_000 + 72 * 3_600_000,
    appealable: true,
  });

  const appeal = submitAppeal(freeze, {
    appealRef: "APL-SAFETY-abc123",
    submittedBy: "worker-1",
    submittedAt: 5_000,
    windowMs: 28 * 24 * 3_600_000,
  });

  assert.equal(appeal.enforcementRef, "SAFETY-abc123");
  assert.equal(appeal.outcome, null, "filing an appeal marks it pending without inventing a decision");
  assert.ok(appeal.deadline > 5_000);
});

test("REQ-48: somebody other than the restricted person cannot appeal it for them", () => {
  const freeze = buildEnforcement({
    enforcementRef: "SAFETY-abc123",
    targetUid: "worker-1",
    action: "SUSPENSION",
    policyRef: "SAFETY_INCIDENT",
    evidenceRef: "abc123",
    actorUid: "system:safety-intake",
    issuedAt: 1_000,
    expiresAt: 2_000,
    appealable: true,
  });

  // A stranger appealing on someone's behalf would let a third party choose what statement is submitted, and
  // would let an account farm appeals against other people's restrictions.
  assert.throws(
    () =>
      submitAppeal(freeze, {
        appealRef: "APL-1",
        submittedBy: "worker-2",
        submittedAt: 5_000,
        windowMs: 1_000,
      }),
    /only the subject/
  );
});

test("REQ-48: the administrator who issued a decision cannot decide the appeal against it", () => {
  const freeze = buildEnforcement({
    enforcementRef: "SAFETY-abc123",
    targetUid: "worker-1",
    action: "SUSPENSION",
    policyRef: "SAFETY_INCIDENT",
    evidenceRef: "abc123",
    actorUid: "officer-1",
    issuedAt: 1_000,
    expiresAt: 2_000,
    appealable: true,
  });
  const appeal = submitAppeal(freeze, {
    appealRef: "APL-1",
    submittedBy: "worker-1",
    submittedAt: 5_000,
    windowMs: 1_000,
  });

  // Self-review is the failure mode that makes an appeal meaningless while looking like one.
  assert.throws(
    () => decideAppeal(appeal, freeze, { outcome: "OVERTURNED", decidedBy: "officer-1", decidedAt: 6_000 }),
    /SELF_REVIEW/
  );
});

// ---------------------------------------------------------------------------------------------
// Requirement 48: the operator queue. `decideSafetyAppeal` was writable and unreachable because
// nothing could LIST appeals, so an operator needed a reference from outside the system.
// ---------------------------------------------------------------------------------------------

function freezeRecord(overrides = {}) {
  return {
    ...buildEnforcement({
      enforcementRef: "SAFETY-1",
      targetUid: "worker-1",
      action: "SUSPENSION",
      policyRef: "SAFETY_INCIDENT",
      evidenceRef: "inc-1",
      actorUid: "officer-1",
      issuedAt: 1_000,
      expiresAt: 1_000 + 72 * 3_600_000,
      appealable: true,
    }),
    ...overrides,
  };
}

function appealFor(overrides = {}) {
  return {
    appealRef: "APL-1",
    enforcementRef: "SAFETY-1",
    submittedBy: "worker-1",
    submittedAt: 5_000,
    deadline: 5_000 + 28 * 24 * 3_600_000,
    ...overrides,
  };
}

test("REQ-48 queue: an unrelated operator gets an actionable row", () => {
  const row = toAppealQueueRow({
    appeal: appealFor(),
    record: freezeRecord(),
    operatorUid: "officer-2",
    now: 10_000,
  });
  assert.equal(row.actionable, true);
  assert.equal(row.conflict, false);
  assert.equal(row.blockedReason, "");
  assert.ok(row.msRemaining > 0);
});

test("REQ-48 queue: an explicit null outcome is still pending and omitted from the display projection", () => {
  const row = toAppealQueueRow({
    appeal: appealFor({ outcome: null }),
    record: freezeRecord(),
    operatorUid: "officer-2",
    now: 10_000,
  });
  assert.equal(row.decided, false);
  assert.equal(row.actionable, true);
  assert.equal(Object.hasOwn(row, "outcome"), false);
});

test("REQ-48 queue: the officer who issued the decision cannot decide the appeal", () => {
  // The queue must say so UP FRONT. Offering a button that the server refuses is a trap, and the person
  // waiting for the appeal pays for the round trip.
  const row = toAppealQueueRow({
    appeal: appealFor(),
    record: freezeRecord(),
    operatorUid: "officer-1",
    now: 10_000,
  });
  assert.equal(row.actionable, false);
  assert.equal(row.conflict, true);
  assert.match(row.blockedReason, /issued the decision/);
});

test("REQ-48 queue: the appellant cannot decide their own appeal", () => {
  const row = toAppealQueueRow({
    appeal: appealFor(),
    record: freezeRecord(),
    operatorUid: "worker-1",
    now: 10_000,
  });
  assert.equal(row.actionable, false);
  assert.equal(row.conflict, true);
  assert.match(row.blockedReason, /filed this appeal/);
});

test("REQ-48 queue: a closed window is reported, not silently offered", () => {
  const row = toAppealQueueRow({
    appeal: appealFor({ deadline: 9_000 }),
    record: freezeRecord(),
    operatorUid: "officer-2",
    now: 10_000,
  });
  assert.equal(row.expired, true);
  assert.equal(row.actionable, false);
  assert.match(row.blockedReason, /window has closed/);
});

test("REQ-48 queue: an already-decided appeal belongs in history, not the queue", () => {
  const row = toAppealQueueRow({
    appeal: appealFor({ outcome: "OVERTURNED", decidedBy: "officer-2", decidedAt: 6_000 }),
    record: freezeRecord(),
    operatorUid: "officer-2",
    now: 10_000,
  });
  assert.equal(row.decided, true);
  assert.equal(row.actionable, false);
  assert.equal(row.outcome, "OVERTURNED");
});

test("REQ-48 queue: a missing enforcement record blocks the row rather than throwing", () => {
  // A queue that throws on one bad row shows the operator NOTHING, and the bad row is exactly the one
  // somebody needs to look at.
  const row = toAppealQueueRow({
    appeal: appealFor({ enforcementRef: "SAFETY-GONE" }),
    record: undefined,
    operatorUid: "officer-2",
    now: 10_000,
  });
  assert.equal(row.actionable, false);
  assert.match(row.blockedReason, /no longer exists/);
});

test("REQ-48 queue: mismatched appeal identity and invalid deadlines are blocked", () => {
  const mismatched = toAppealQueueRow({
    appeal: appealFor({ enforcementRef: "SAFETY-OTHER" }),
    record: freezeRecord(),
    operatorUid: "officer-2",
    now: 10_000,
  });
  assert.equal(mismatched.actionable, false);
  assert.match(mismatched.blockedReason, /does not match/);

  const invalidDeadline = toAppealQueueRow({
    appeal: appealFor({ deadline: Number.NaN }),
    record: freezeRecord(),
    operatorUid: "officer-2",
    now: 10_000,
  });
  assert.equal(invalidDeadline.actionable, false);
  assert.match(invalidDeadline.blockedReason, /incomplete or does not match/);
  assert.equal(invalidDeadline.expired, true);
});

test("REQ-48 queue: urgency is time REMAINING, not time filed", () => {
  // Sorted by arrival, a three-week-old appeal with two days left hides behind a fresh one. The deadline
  // is the thing that runs out, so it is the thing that orders the work.
  const now = 1_000_000;
  const oldButClosingSoon = toAppealQueueRow({
    appeal: appealFor({ appealRef: "APL-OLD", submittedAt: 1_000, deadline: now + 2 * 3_600_000 }),
    record: freezeRecord(),
    operatorUid: "officer-2",
    now,
  });
  const freshWithWeeksLeft = toAppealQueueRow({
    appeal: appealFor({ appealRef: "APL-NEW", submittedAt: now - 1_000, deadline: now + 20 * 24 * 3_600_000 }),
    record: freezeRecord(),
    operatorUid: "officer-2",
    now,
  });
  const sorted = sortAppealQueue([freshWithWeeksLeft, oldButClosingSoon]);
  assert.equal(sorted[0].appealRef, "APL-OLD", "the one closing soonest must come first");
});

test("REQ-48 queue: rows this operator cannot action sink below the ones they can", () => {
  const now = 10_000;
  const mine = toAppealQueueRow({
    appeal: appealFor({ appealRef: "APL-CONFLICT", deadline: now + 3_600_000 }),
    record: freezeRecord(), // operator is the issuer -> conflict
    operatorUid: "officer-1",
    now,
  });
  const other = toAppealQueueRow({
    appeal: appealFor({ appealRef: "APL-OK", deadline: now + 5 * 3_600_000 }),
    record: freezeRecord(),
    operatorUid: "officer-2",
    now,
  });
  const sorted = sortAppealQueue([mine, other]);
  assert.equal(sorted[0].appealRef, "APL-OK");
  assert.equal(sorted[1].actionable, false);
});

test("REQ-48 queue: every blocked row carries a sentence, never an empty reason", () => {
  const cases = [
    { appeal: appealFor({ deadline: 1 }), record: freezeRecord(), uid: "officer-2", label: "expired" },
    { appeal: appealFor({ outcome: "UPHELD" }), record: freezeRecord(), uid: "officer-2", label: "decided" },
    { appeal: appealFor(), record: undefined, uid: "officer-2", label: "missing record" },
    { appeal: appealFor(), record: freezeRecord(), uid: "officer-1", label: "conflict" },
  ];
  for (const { appeal, record, uid, label } of cases) {
    const row = toAppealQueueRow({ appeal, record, operatorUid: uid, now: 10_000 });
    assert.equal(row.actionable, false, label);
    assert.ok(row.blockedReason.length > 0, `${label} must explain why`);
  }
});

/** REM-038: SOS throttling, deduplication and the admin audit trail. */
import test from "node:test";
import assert from "node:assert/strict";

import {
  SOS_DUPLICATE_MS,
  SOS_MAX_PER_WINDOW,
  SOS_WINDOW_MS,
  buildSosAuditEntry,
  evaluateSosRate,
  isDuplicateSos,
  planAdminSosTransition,
  refusalForSosTransition,
} from "../lib/sosAbuse.js";

const NOW = 1_800_000_000_000;

// ---------- throttle ----------

test("a user with no history may raise an SOS", () => {
  const decision = evaluateSosRate(undefined, NOW);
  assert.equal(decision.allowed, true);
  assert.deepEqual(decision.next, { windowStart: NOW, count: 1 });
});

test("raises accumulate inside the window and stop at the limit", () => {
  let record;
  for (let i = 1; i <= SOS_MAX_PER_WINDOW; i += 1) {
    const decision = evaluateSosRate(record, NOW + i * 1000);
    assert.equal(decision.allowed, true, `raise ${i} should be allowed`);
    assert.equal(decision.next.count, i);
    record = decision.next;
  }
  const refused = evaluateSosRate(record, NOW + 10_000);
  assert.equal(refused.allowed, false);
  assert.equal(refused.reason, "throttled");
});

test("a refused raise does not extend or refresh the window", () => {
  // The bug this prevents: a spam loop that keeps its own window alive by hammering. If the refused
  // decision returned a later windowStart, the throttle would never expire.
  const record = { windowStart: NOW, count: SOS_MAX_PER_WINDOW };
  const refused = evaluateSosRate(record, NOW + SOS_WINDOW_MS - 1);
  assert.equal(refused.allowed, false);
  assert.deepEqual(refused.next, record);
});

test("the window expires, and the next raise starts a fresh one", () => {
  const record = { windowStart: NOW, count: SOS_MAX_PER_WINDOW };
  const decision = evaluateSosRate(record, NOW + SOS_WINDOW_MS);
  assert.equal(decision.allowed, true);
  assert.deepEqual(decision.next, { windowStart: NOW + SOS_WINDOW_MS, count: 1 });
});

test("a clock that jumps backwards is treated as a fresh window, not a permanent lockout", () => {
  // An incident from apparent-future history must not deny forever: a device with a wrong clock
  // should not be able to lock a user out of the emergency button.
  const record = { windowStart: NOW + 60_000, count: SOS_MAX_PER_WINDOW };
  const decision = evaluateSosRate(record, NOW);
  assert.equal(decision.allowed, true);
  assert.deepEqual(decision.next, { windowStart: NOW, count: 1 });
});

// ---------- deduplication ----------

const openIncident = { jobId: "job_1", status: "ACTIVE", raisedAt: NOW };

test("a repeat raise on the same open job inside the duplicate window is suppressed", () => {
  assert.deepEqual(isDuplicateSos(openIncident, { jobId: "job_1", now: NOW + 1000 }), {
    duplicate: true,
    reason: "same_job_still_open",
  });
  // Exactly at the boundary is still a duplicate: the window is inclusive, so a retry that lands
  // on the millisecond is not silently allowed through.
  assert.equal(isDuplicateSos(openIncident, { jobId: "job_1", now: NOW + SOS_DUPLICATE_MS }).duplicate, true);
});

test("a different job is never a duplicate", () => {
  assert.equal(isDuplicateSos(openIncident, { jobId: "job_2", now: NOW + 1 }).duplicate, false);
});

test("a cleared incident does not suppress a new raise on the same job", () => {
  const cleared = { ...openIncident, status: "CLEARED" };
  assert.equal(isDuplicateSos(cleared, { jobId: "job_1", now: NOW + 1 }).duplicate, false);
});

test("an old raise is a new emergency, not a duplicate", () => {
  assert.equal(
    isDuplicateSos(openIncident, { jobId: "job_1", now: NOW + SOS_DUPLICATE_MS + 1 }).duplicate,
    false
  );
});

test("a missing or unreadable raisedAt never suppresses a real alarm", () => {
  // Suppressing a real emergency costs more than delivering a second alert. An absent timestamp is
  // not evidence that the alarm is stale.
  for (const raisedAt of [undefined, null, "yesterday", NaN]) {
    const incident = { jobId: "job_1", status: "ACTIVE", raisedAt };
    assert.equal(isDuplicateSos(incident, { jobId: "job_1", now: NOW }).duplicate, false, String(raisedAt));
  }
});

test("no existing incident is not a duplicate", () => {
  assert.equal(isDuplicateSos(undefined, { jobId: "job_1", now: NOW }).duplicate, false);
});

// ---------- audit ----------

test("an audit entry names the action, the incident, the actor and both states", () => {
  const entry = buildSosAuditEntry({
    action: "SOS_ACKNOWLEDGED",
    sosIncidentId: "sos_job_1",
    actorUid: "admin_1",
    now: NOW,
    previousStatus: "ACTIVE",
    newStatus: "ACKNOWLEDGED",
  });
  assert.deepEqual(entry, {
    id: "SOS_ACKNOWLEDGED_sos_job_1_0001",
    action: "SOS_ACKNOWLEDGED",
    sosIncidentId: "sos_job_1",
    actorUid: "admin_1",
    at: NOW,
    previousStatus: "ACTIVE",
    newStatus: "ACKNOWLEDGED",
    source: "callable",
  });
});

test("audit ids sort in the order the actions happened", () => {
  // A plain numeric suffix would order _10 before _2, which reads as a different history than the
  // one that took place.
  const ids = [1, 2, 10, 11].map(
    (sequence) =>
      buildSosAuditEntry({
        action: "SOS_CLEARED",
        sosIncidentId: "sos_job_1",
        actorUid: "admin_1",
        now: NOW,
        previousStatus: "ACTIVE",
        newStatus: "CLEARED",
        sequence,
      }).id
  );
  assert.deepEqual([...ids].sort(), ids);
});

test("two admins acting on one incident get two distinct audit ids", () => {
  // The immutability that matters: the second acknowledgement must be a new record, not a silent
  // overwrite of who acted first. A deterministic id plus `create()` gives that; `set()` would not.
  const first = buildSosAuditEntry({
    action: "SOS_ACKNOWLEDGED", sosIncidentId: "s", actorUid: "admin_1", now: NOW,
    previousStatus: "ACTIVE", newStatus: "ACKNOWLEDGED", sequence: 1,
  });
  const second = buildSosAuditEntry({
    action: "SOS_ACKNOWLEDGED", sosIncidentId: "s", actorUid: "admin_2", now: NOW + 1,
    previousStatus: "ACTIVE", newStatus: "ACKNOWLEDGED", sequence: 2,
  });
  assert.notEqual(first.id, second.id);
  assert.equal(second.actorUid, "admin_2");
});

test("a nonsense sequence falls back to the first slot rather than producing a malformed id", () => {
  for (const sequence of [0, -1, 1.5, NaN, undefined]) {
    const entry = buildSosAuditEntry({
      action: "SOS_CLEARED", sosIncidentId: "s", actorUid: "a", now: NOW,
      previousStatus: "ACTIVE", newStatus: "CLEARED", sequence,
    });
    assert.equal(entry.id, "SOS_CLEARED_s_0001", String(sequence));
  }
});

// ---------- admin transition ----------

test("an admin transition is planned only for an ACTIVE incident with a named actor", () => {
  assert.deepEqual(
    planAdminSosTransition({ action: "SOS_ACKNOWLEDGED", incident: { status: "ACTIVE" }, actorUid: "a" }),
    { ok: true, previousStatus: "ACTIVE", newStatus: "ACKNOWLEDGED" }
  );
  assert.deepEqual(
    planAdminSosTransition({ action: "SOS_CLEARED", incident: { status: "ACTIVE" }, actorUid: "a" }),
    { ok: true, previousStatus: "ACTIVE", newStatus: "CLEARED" }
  );
});

test("an admin transition is refused when it would be unauditable", () => {
  // An audit line attributed to "" looks like evidence and is not.
  assert.equal(
    planAdminSosTransition({ action: "SOS_ACKNOWLEDGED", incident: { status: "ACTIVE" }, actorUid: "" }).reason,
    "no_actor"
  );
  assert.equal(
    planAdminSosTransition({ action: "SOS_ACKNOWLEDGED", incident: { status: "ACTIVE" }, actorUid: 7 }).reason,
    "no_actor"
  );
  assert.equal(
    planAdminSosTransition({ action: "SOS_ACKNOWLEDGED", incident: undefined, actorUid: "a" }).reason,
    "not_found"
  );
  assert.equal(
    planAdminSosTransition({ action: "SOS_ACKNOWLEDGED", incident: { status: "CLEARED" }, actorUid: "a" }).reason,
    "not_active"
  );
});

test("acknowledging twice is refused, so the second admin learns they were beaten to it", () => {
  const first = planAdminSosTransition({
    action: "SOS_ACKNOWLEDGED", incident: { status: "ACTIVE" }, actorUid: "admin_1",
  });
  assert.equal(first.ok, true);
  const second = planAdminSosTransition({
    action: "SOS_ACKNOWLEDGED", incident: { status: first.newStatus }, actorUid: "admin_2",
  });
  assert.equal(second.ok, false);
  // `already_acknowledged`, not `not_active`: the second operator is told another administrator got
  // there first. "Only ACTIVE incidents can be acknowledged" is true and useless -- it names the row
  // as the problem when the problem is that a colleague acted.
  assert.equal(second.reason, "already_acknowledged");
});

test("an ACKNOWLEDGED incident can be resolved, and carries its previous status into the audit", () => {
  // The transition the feature exists for, refused until now: both actions required ACTIVE, so
  // acknowledging a live emergency made it permanently unclosable.
  const plan = planAdminSosTransition({
    action: "SOS_CLEARED", incident: { status: "ACKNOWLEDGED" }, actorUid: "admin_1",
  });
  assert.deepEqual(plan, { ok: true, previousStatus: "ACKNOWLEDGED", newStatus: "CLEARED" });
});

test("a closed incident cannot be moved again by either action", () => {
  for (const action of ["SOS_ACKNOWLEDGED", "SOS_CLEARED"]) {
    const plan = planAdminSosTransition({ action, incident: { status: "CLEARED" }, actorUid: "a" });
    assert.equal(plan.ok, false, action);
    assert.equal(plan.reason, "not_active", action);
  }
});

test("a refusal never tells a verified admin that they are not an admin", () => {
  // The call sites each ended their ternary chain in `permission-denied`, so every reason other than
  // `not_active`/`not_found` reported "Admin access required" to somebody who had already passed the
  // admin gate. With `already_acknowledged` added, a lost race would have been reported as a
  // permissions problem and sent the operator to audit the wrong thing.
  assert.equal(refusalForSosTransition("already_acknowledged", "SOS_ACKNOWLEDGED").code, "failed-precondition");
  assert.equal(refusalForSosTransition("not_active", "SOS_CLEARED").code, "failed-precondition");
  assert.equal(refusalForSosTransition("not_found", "SOS_CLEARED").code, "not-found");
  // A lost race is not a silence either: the operator is told what happened.
  assert.match(refusalForSosTransition("already_acknowledged", "SOS_ACKNOWLEDGED").message, /already acknowledged/i);
  assert.match(refusalForSosTransition("not_active", "SOS_CLEARED").message, /already been resolved/i);
});

// ---------- the sentence the user reads ----------

test("a suppressed raise never claims delivery, and always tells the user to call for help", async () => {
  // REM-038: the whole point of sosStatus.ts is that the app cannot invent a more comforting
  // sentence than the evidence supports. A suppressed alert reached nobody new, so the only honest
  // message states that and sends the person to emergency services.
  const { describeSosDispatch } = await import("../lib/sosStatus.js");
  const now = NOW;

  const throttled = describeSosDispatch({ status: "SUPPRESSED", suppressed: "THROTTLED", attemptedAt: now }, now);
  assert.equal(throttled.state, "SUPPRESSED");
  assert.equal(throttled.delivered, 0);
  assert.equal(throttled.recipients, 0);
  assert.equal(throttled.adviseDirectCall, true);
  assert.match(throttled.message, /not sent to operators/);
  assert.match(throttled.message, /call the police or an ambulance/);
  assert.doesNotMatch(throttled.message, /delivered to/);

  const duplicate = describeSosDispatch({ status: "SUPPRESSED", suppressed: "DUPLICATE", attemptedAt: now }, now);
  assert.equal(duplicate.state, "SUPPRESSED");
  assert.equal(duplicate.adviseDirectCall, true);
  assert.match(duplicate.message, /repeats one already open/);
  assert.doesNotMatch(duplicate.message, /delivered to/);
});

test("a suppressed raise is not reported as UNKNOWN or as still pending", async () => {
  const { describeSosDispatch, shouldKeepChecking } = await import("../lib/sosStatus.js");
  for (const suppressed of ["THROTTLED", "DUPLICATE"]) {
    const description = describeSosDispatch({ status: "SUPPRESSED", suppressed, attemptedAt: NOW }, NOW);
    assert.notEqual(description.state, "UNKNOWN", suppressed);
    // Nothing more is coming, so the app must stop polling and stop implying it is waiting.
    assert.equal(shouldKeepChecking(description), false, suppressed);
  }
});

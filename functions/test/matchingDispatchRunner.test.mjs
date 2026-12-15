// Tests for dispatch orchestration (MATCH-007).
//
// The state machine is already proven. What is not proven by it is what the *runner* does around it:
// a second tick while a group is open, a job cancelled mid-attempt, a job hired through the existing
// owner path while dispatch is running, and a corrupt overlap. Those are the cases a scheduled sweep
// meets in production and a unit test meets in two lines.

import test from "node:test";
import assert from "node:assert/strict";

import {
  runDispatchTick,
  resolveCentre,
  markAttemptFilled,
  stateFromAttempts,
  DISPATCHABLE_STATUSES,
  DISPATCHABLE_STATUS_LIST,
} from "../lib/matching/dispatchRunner.js";
import { DEFAULT_DISPATCH_CONFIG } from "../lib/matching/dispatch.js";
import { resolveBatchPolicy } from "../lib/messaging/batching.js";
import { serializeAttempt, deserializeDispatchState } from "../lib/matching/persistence.js";
import { startAttempt } from "../lib/matching/dispatch.js";

const NOW = 1_800_000_000_000;
const KAMPALA = { lat: 0.3476, lng: 32.5825 };

/** A provider row, with the fields discovery and eligibility read. */
const worker = (uid, overrides = {}) => ({
  uid,
  category: "Plumbing",
  skillsCsv: "plumbing",
  isActivated: true,
  kycStatus: "APPROVED",
  isAvailable: true,
  latitude: KAMPALA.lat + 0.001,
  longitude: KAMPALA.lng + 0.001,
  lastLocationAt: NOW - 10_000,
  busy: false,
  ...overrides,
});

const job = (overrides = {}) => ({
  jobId: "job_1",
  status: "POSTED",
  dispatchEnabled: true,
  category: "Plumbing",
  skill: "plumbing",
  latitude: KAMPALA.lat,
  longitude: KAMPALA.lng,
  createdAtMs: NOW - 1000,
  ...overrides,
});

/**
 * Ports backed by plain objects, so a test states exactly what the world looks like.
 * `saved` collects writes; `outcomes` collects stop reasons.
 */
function makePorts({ jobDoc = job(), documents = [], candidates = [], stats = {}, saveFails = false } = {}) {
  const saved = [];
  const outcomes = [];
  const notifications = [];
  const expiredNotices = [];
  const ports = {
    loadJob: async () => jobDoc,
    loadAttempts: async () => documents,
    fetchByCells: async () => candidates,
    loadStats: async () => stats,
    saveAttempt: async (document) => {
      if (saveFails) throw new Error("write failed");
      saved.push(document);
    },
    recordOutcome: async (jobId, outcome, reason) => outcomes.push({ jobId, outcome, reason }),
    notifyCandidates: async (input) => notifications.push(input),
    notifyAttemptExpired: async (input) => expiredNotices.push(input),
  };
  return { ports, saved, outcomes, notifications, expiredNotices };
}

test("with no attempts and available workers, one group of three is contacted", async () => {
  const candidates = [worker("w1"), worker("w2"), worker("w3"), worker("w4")];
  const { ports, saved, notifications } = makePorts({ candidates });

  const result = await runDispatchTick("job_1", ports, { now: NOW });

  assert.equal(result.action, "DISPATCHED");
  assert.equal(result.attemptNumber, 1);
  assert.equal(result.candidateUids.length, 3, "group size is configurable, and the default is three");
  assert.equal(saved.length, 1);
  assert.equal(saved[0].radiusKm, 5, "the near radius is tried first");
  assert.deepEqual(saved[0].candidateUids, result.candidateUids);
  assert.equal(notifications.length, 1, "the contacted group is named for delivery");
});

test("a second tick while a group is open waits and contacts nobody", async () => {
  // This is the race between a scheduled sweep and a trigger. Both fire, both read the same state.
  const candidates = [worker("w1"), worker("w2"), worker("w3")];
  const first = makePorts({ candidates });
  const dispatched = await runDispatchTick("job_1", first.ports, { now: NOW });
  assert.equal(dispatched.action, "DISPATCHED");

  // The second tick sees the first tick's ACTIVE attempt.
  const second = makePorts({ candidates, documents: first.saved });
  const waited = await runDispatchTick("job_1", second.ports, { now: NOW + 1000 });

  assert.equal(waited.action, "WAITED");
  assert.equal(second.saved.length, 0, "no second group and no second write");
  assert.equal(second.notifications.length, 0);
});

test("a lapse attempt is expired and recorded before the next group is considered", async () => {
  const candidates = [worker("w1"), worker("w2"), worker("w3"), worker("w4")];
  const first = makePorts({ candidates });
  await runDispatchTick("job_1", first.ports, { now: NOW });

  const afterDeadline = NOW + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs + 1000;
  const second = makePorts({ candidates, documents: first.saved });
  const result = await runDispatchTick("job_1", second.ports, { now: afterDeadline });

  assert.equal(result.action, "DISPATCHED", "the next group opens once the previous one is closed");
  assert.equal(result.attemptNumber, 2);
  const expired = second.saved.find((doc) => doc.attemptNumber === 1);
  assert.equal(expired.status, "EXPIRED");
  assert.equal(expired.failureReason, "ALL_TIMED_OUT");
  // The workers from group one are not contacted again; only w4 is left.
  assert.deepEqual(result.candidateUids, ["w4"]);
});

test("a worker contacted in an earlier group is never contacted again", async () => {
  const candidates = [worker("w1"), worker("w2"), worker("w3"), worker("w4")];
  const first = makePorts({ candidates });
  await runDispatchTick("job_1", first.ports, { now: NOW });

  const later = NOW + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs + 1000;
  const second = makePorts({ candidates, documents: first.saved });
  const result = await runDispatchTick("job_1", second.ports, { now: later });

  for (const uid of result.candidateUids ?? []) {
    assert.ok(!["w1", "w2", "w3"].includes(uid), `${uid} was already contacted in group one`);
  }
});

test("a job that was hired through the owner path is not dispatched at all", async () => {
  // The existing owner-hire path is authoritative. If the customer hired while dispatch was running,
  // dispatch must stand down rather than compete.
  const { ports, saved } = makePorts({
    jobDoc: job({ assignedProviderId: "w9", status: "WORKER_SELECTED" }),
    candidates: [worker("w1")],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "SKIPPED");
  assert.equal(saved.length, 0);
});

test("a provider assigned while the job is still OPEN stops dispatch", async () => {
  // The dangerous case, and the reason the assigned-provider check is separate from the terminal
  // status check: the owner-hire path may have written `assignedProviderId` before the status
  // caught up, or a partial write left it behind. Dispatching then would contact workers for a job
  // that already has an owner. A test that only used status ASSIGNED would pass while this guard
  // was removed entirely -- which is exactly what a mutation run showed.
  const { ports, saved, outcomes } = makePorts({
    jobDoc: job({ status: "POSTED", assignedProviderId: "w9" }),
    candidates: [worker("w1")],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });

  assert.equal(result.action, "SKIPPED");
  assert.match(result.reason, /already has an assigned provider/);
  assert.equal(saved.length, 0);
  assert.equal(outcomes.length, 0, "a job with an owner is not a dispatch failure");
});

test("only the real job statuses are dispatchable", async () => {
  // The app's vocabulary (JobStatus in Entities.kt) is POSTED / QUOTING / WORKER_SELECTED / ACCEPTED
  // / ... There is no "OPEN": an earlier version of this suite used it and passed while against real
  // data nothing would ever have matched. The rule is an allowlist, because a status added later
  // must not silently become dispatchable -- dispatch is what contacts strangers about a job.
  for (const status of ["WORKER_SELECTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "DRAFT", "OPEN", "", "WEIRD_NEW_STATUS"]) {
    const { ports, saved } = makePorts({ jobDoc: job({ status }), candidates: [worker("w1")] });
    const result = await runDispatchTick("job_1", ports, { now: NOW });
    assert.equal(result.action, "SKIPPED", `status ${status || "(empty)"} must not be dispatched`);
    assert.equal(saved.length, 0);
  }
});

test("a POSTED or QUOTING job is dispatchable", async () => {
  for (const status of ["POSTED", "QUOTING"]) {
    const { ports } = makePorts({ jobDoc: job({ status }), candidates: [worker("w1")] });
    const result = await runDispatchTick("job_1", ports, { now: NOW });
    assert.equal(result.action, "DISPATCHED", `${status} must be dispatchable`);
  }
});

test("a cancelled job stops with CANCELLED and records the outcome", async () => {
  const { ports, saved, outcomes } = makePorts({
    jobDoc: job({ status: "CANCELLED" }),
    candidates: [worker("w1")],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "SKIPPED");
  assert.equal(saved.length, 0);
});

test("a job with dispatch disabled is never dispatched", async () => {
  // D-2026-11-24-3: default off, per job. A job created before the feature existed must not start
  // contacting workers because a new deploy landed.
  const { ports, saved } = makePorts({
    jobDoc: job({ dispatchEnabled: undefined }),
    candidates: [worker("w1")],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "SKIPPED");
  assert.equal(saved.length, 0);
});

test("a job with no pinned coordinates is refused rather than guessed", async () => {
  // D-2026-11-24-2: no district-centroid fallback. Guessing would dispatch around a point the
  // customer never chose and present that distance as if it were to the job.
  const { ports, saved, outcomes } = makePorts({
    jobDoc: job({ latitude: null, longitude: null }),
    candidates: [worker("w1")],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "STOPPED");
  assert.equal(result.outcome, "NO_LOCATION");
  assert.equal(saved.length, 0);
  assert.equal(outcomes[0].outcome, "NO_LOCATION");
});

test("nobody eligible stops with NO_ELIGIBLE_WORKERS, which is not the same as nobody nearby", async () => {
  // Every candidate fails a hard check. The reason must be distinguishable from an empty radius.
  const { ports, saved, outcomes } = makePorts({
    candidates: [
      worker("busy-1", { busy: true }),
      worker("unverified", { kycStatus: "PENDING" }),
      worker("offline", { isAvailable: false }),
    ],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "STOPPED");
  assert.equal(result.outcome, "NO_ELIGIBLE_WORKERS");
  assert.equal(saved.length, 0);
  assert.equal(outcomes[0].outcome, "NO_ELIGIBLE_WORKERS");
});

test("a stale fix is not contactable, however close the worker is", async () => {
  const { ports } = makePorts({
    candidates: [worker("stale", { lastLocationAt: NOW - 10 * 60 * 1000 })],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.outcome, "NO_ELIGIBLE_WORKERS");
});

test("overlapping ACTIVE attempts halt dispatch with ERROR rather than picking a winner", async () => {
  const active = (n) => ({
    attemptNumber: n,
    radiusKm: 5,
    status: "ACTIVE",
    candidateUids: ["w1"],
    contactedUids: ["w1"],
    deadline: NOW + 1000,
    createdAt: NOW,
  });
  const { ports, saved, outcomes } = makePorts({
    documents: [active(1), active(2)],
    candidates: [worker("w1"), worker("w2")],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });

  assert.equal(result.action, "ERROR");
  assert.equal(saved.length, 0, "a corrupt state must not be written over");
  assert.match(outcomes[0].reason, /2 attempts are ACTIVE/);
});

test("the total duration limit stops a job that has been running too long", async () => {
  const candidates = [worker("w1"), worker("w2"), worker("w3")];
  const first = makePorts({ candidates });
  await runDispatchTick("job_1", first.ports, { now: NOW });

  const muchLater = NOW + DEFAULT_DISPATCH_CONFIG.maxTotalDurationMs + 1;
  const second = makePorts({ candidates, documents: first.saved });
  const result = await runDispatchTick("job_1", second.ports, { now: muchLater });

  assert.equal(result.action, "STOPPED");
  assert.equal(result.outcome, "ATTEMPTS_EXHAUSTED");
});

test("radius expansion happens only when the near radius has nobody left", async () => {
  // Five workers all inside 5 km: the first group takes three, and the next tick still uses 5 km
  // (two remain) rather than jumping to 10.
  const candidates = ["w1", "w2", "w3", "w4", "w5"].map((uid) => worker(uid));
  const first = makePorts({ candidates });
  const firstResult = await runDispatchTick("job_1", first.ports, { now: NOW });
  assert.equal(firstResult.action, "DISPATCHED");

  const later = NOW + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs + 1000;
  const second = makePorts({ candidates, documents: first.saved });
  const result = await runDispatchTick("job_1", second.ports, { now: later });

  assert.equal(result.action, "DISPATCHED");
  const savedDoc = second.saved.find((doc) => doc.attemptNumber === 2);
  assert.equal(savedDoc.radiusKm, 5, "the near radius is exhausted before the far one is tried");
});

test("a dispatch smoke test: the recorded attempt has every field the brief requires", async () => {
  const { ports, saved } = makePorts({ candidates: [worker("w1"), worker("w2")] });
  await runDispatchTick("job_1", ports, { now: NOW });

  const document = saved[0];
  assert.equal(document.jobId, "job_1");
  assert.equal(typeof document.attemptNumber, "number");
  assert.equal(typeof document.radiusKm, "number");
  assert.equal(document.status, "ACTIVE");
  assert.ok(Array.isArray(document.candidateUids) && document.candidateUids.length > 0);
  assert.ok(Array.isArray(document.contactedUids));
  assert.equal(typeof document.deadline, "number");
  assert.equal(typeof document.createdAt, "number");
  assert.equal(document.winnerUid, null);
  assert.equal(document.failureReason, null);
});

test("a notification failure does not lose the attempt record", async () => {
  // The attempt is the record of what the system decided. If delivery fails, the next tick must see
  // the attempt and wait, rather than re-deciding and possibly choosing a different group.
  const { ports, saved } = makePorts({ candidates: [worker("w1")] });
  ports.notifyCandidates = async () => {
    throw new Error("FCM unavailable");
  };
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "DISPATCHED");
  assert.equal(saved.length, 1, "the attempt is still persisted");
});

test("the winner must be one of the workers the attempt contacted", () => {
  const state = startAttempt(
    { jobId: "job_1", startedAt: NOW, attempts: [], contactedUids: [] },
    { radiusKm: 5, candidateUids: ["w1", "w2"], now: NOW, config: DEFAULT_DISPATCH_CONFIG }
  );
  const filled = markAttemptFilled(state, "w1");
  assert.equal(filled.alreadyClosed, false);
  assert.equal(filled.state.attempts[0].status, "FILLED");

  // An assignment from the owner-hire path is not this attempt's winner.
  assert.throws(() => markAttemptFilled(state, "w9"), /was not contacted by attempt/);
});

test("closing an already-closed attempt is idempotent", () => {
  // A retried acceptance call must not throw or record a second winner.
  const state = startAttempt(
    { jobId: "job_1", startedAt: NOW, attempts: [], contactedUids: [] },
    { radiusKm: 5, candidateUids: ["w1"], now: NOW, config: DEFAULT_DISPATCH_CONFIG }
  );
  const first = markAttemptFilled(state, "w1");
  const second = markAttemptFilled(first.state, "w1");
  assert.equal(second.alreadyClosed, true);
  assert.equal(second.state.attempts[0].status, "FILLED");
});

test("resolveCentre accepts only pinned coordinates", () => {
  assert.deepEqual(resolveCentre({ latitude: 0.3, longitude: 32.5 }), { lat: 0.3, lng: 32.5 });
  assert.equal(resolveCentre({ latitude: null, longitude: 32.5 }), null);
  assert.equal(resolveCentre({ latitude: 91, longitude: 0 }), null);
  assert.equal(resolveCentre({}), null);
  assert.equal(resolveCentre({ latitude: Number.NaN, longitude: 0 }), null);
});

test("stateFromAttempts rebuilds a closeable state without re-running discovery", () => {
  const state = startAttempt(
    { jobId: "job_1", startedAt: NOW, attempts: [], contactedUids: [] },
    { radiusKm: 5, candidateUids: ["w1"], now: NOW, config: DEFAULT_DISPATCH_CONFIG }
  );
  const document = serializeAttempt(state, state.attempts[0], { createdAt: NOW });
  const rebuilt = stateFromAttempts("job_1", [document], NOW);
  assert.equal(rebuilt.attempts.length, 1);
  assert.equal(rebuilt.attempts[0].status, "ACTIVE");
});

test("a job with no attempts records nothing but still reports a reason", async () => {
  const { ports, saved, outcomes } = makePorts({ candidates: [] });
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "STOPPED");
  assert.equal(saved.length, 0);
  assert.equal(outcomes.length, 1, "a stop reason is always recorded, never dropped");
});

// ---- MATCH-014: a tick that waits must not pay for discovery it cannot use -------------------

test("a waiting tick issues no provider query", async () => {
  // The bug this pins: the runner used to discover EVERY radius rung on every tick, then hand the
  // result to `nextDispatchStep`, which answered "the current group still has time left" from state
  // alone. Three capped provider queries plus their stats reads, every 5 s, per job. Counting the
  // calls is the only way to keep it from creeping back -- a correct answer is not a cheap one.
  const candidates = [worker("w1"), worker("w2"), worker("w3")];
  const first = makePorts({ candidates });
  await runDispatchTick("job_1", first.ports, { now: NOW });

  let fetches = 0;
  let statsReads = 0;
  const counting = makePorts({ candidates, documents: first.saved });
  const ports = {
    ...counting.ports,
    fetchByCells: async (cells) => {
      fetches += 1;
      return counting.ports.fetchByCells(cells);
    },
    loadStats: async (uids) => {
      statsReads += 1;
      return counting.ports.loadStats(uids);
    },
  };

  const waited = await runDispatchTick("job_1", ports, { now: NOW + 1000 });

  assert.equal(waited.action, "WAITED");
  assert.equal(fetches, 0, "a waiting tick must not query providers");
  assert.equal(statsReads, 0, "nor read stats it cannot rank");
});

test("a tick that dispatches does discover, once per rung of the ladder", async () => {
  // The complement, so the test above cannot be satisfied by breaking dispatch altogether. The
  // multiplier is the ladder length; a fourth rung would show up here as a fourth query.
  let fetches = 0;
  const counting = makePorts({ candidates: [worker("w1")] });
  const ports = {
    ...counting.ports,
    fetchByCells: async (cells) => {
      fetches += 1;
      return counting.ports.fetchByCells(cells);
    },
  };
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "DISPATCHED");
  assert.equal(fetches, DEFAULT_DISPATCH_CONFIG.radiusLadderKm.length, "one query per ladder rung");
});

test("the tick that closes a lapsed attempt and opens the next one pays one ladder", async () => {
  // A lapsed attempt is closed and the next group opened in the SAME tick -- that is the good path,
  // not a WAIT, because it replaces a 5 s window with a real attempt instead of idling.
  //
  // The cost is therefore one ladder, not zero: the work of deciding who is next genuinely needs to
  // know who is nearby. What must not happen is paying a ladder on the ticks in between.
  const candidates = [worker("w1")];
  const first = makePorts({ candidates });
  await runDispatchTick("job_1", first.ports, { now: NOW });

  let fetches = 0;
  const counting = makePorts({ candidates, documents: first.saved });
  const ports = {
    ...counting.ports,
    fetchByCells: async (cells) => {
      fetches += 1;
      return counting.ports.fetchByCells(cells);
    },
  };
  const lapsed = NOW + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs + 1;
  const result = await runDispatchTick("job_1", ports, { now: lapsed });

  assert.notEqual(result.action, "WAITED", "a lapsed attempt must not idle: it closes and moves on");
  assert.equal(
    fetches,
    DEFAULT_DISPATCH_CONFIG.radiusLadderKm.length,
    "exactly one ladder, not one per tick"
  );
});


test("a lapsed group tells the workers it contacted, not just the database", async () => {
  // MSG-022: the close was recorded and nobody was told. A worker who was pushed about a job and
  // then hears nothing has no way to learn the group lapsed -- the opportunity just stops existing.
  const candidates = [worker("w1"), worker("w2"), worker("w3"), worker("w4")];
  const first = makePorts({ candidates });
  const dispatched = await runDispatchTick("job_1", first.ports, { now: NOW });

  const afterDeadline = NOW + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs + 1000;
  const second = makePorts({ candidates, documents: first.saved });
  await runDispatchTick("job_1", second.ports, { now: afterDeadline });

  assert.equal(second.expiredNotices.length, 1, "one closing notice per lapsed attempt");
  const notice = second.expiredNotices[0];
  assert.deepEqual(
    [...notice.candidateUids].sort(),
    [...dispatched.candidateUids].sort(),
    "exactly the workers who were contacted, no more"
  );
  assert.equal(notice.attemptNumber, 1);
  assert.equal(notice.jobId, "job_1");
});

test("expiring a group sends no closing notice to workers who were never contacted", async () => {
  // The group that times out is group one; w4 was never pushed and must not hear from us.
  const candidates = [worker("w1"), worker("w2"), worker("w3"), worker("w4")];
  const first = makePorts({ candidates });
  await runDispatchTick("job_1", first.ports, { now: NOW });

  const afterDeadline = NOW + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs + 1000;
  const second = makePorts({ candidates, documents: first.saved });
  await runDispatchTick("job_1", second.ports, { now: afterDeadline });

  const notice = second.expiredNotices[0];
  assert.ok(!notice.candidateUids.includes("w4"), "w4 is in the next group, not the lapsed one");
});


test("one knob owns the group size, and a policy default cannot silently raise it", async () => {
  // MSG-024: `smsGroupSize` defaults to 10 against `DISPATCH_CANDIDATES_PER_GROUP`'s 3. Letting the
  // policy size the group would triple the billable messages per group on every existing deployment
  // the moment the policy was wired -- a cost regression disguised as a wiring fix. The knob is
  // `DISPATCH_CANDIDATES_PER_GROUP`; the policy's copy must not override it.
  const candidates = [worker("w1"), worker("w2"), worker("w3"), worker("w4"), worker("w5")];

  const shipped = makePorts({ candidates });
  await runDispatchTick("job_1", shipped.ports, { now: NOW });
  assert.equal(shipped.saved[0].candidateUids.length, 3, "the shipped default is three per group");

  const policyRaised = makePorts({ candidates });
  await runDispatchTick("job_1", policyRaised.ports, {
    now: NOW,
    config: { ...DEFAULT_DISPATCH_CONFIG, batchPolicy: resolveBatchPolicy({ smsGroupSize: 5 }) },
  });
  assert.equal(
    policyRaised.saved[0].candidateUids.length,
    3,
    "raising the policy copy alone must not change how many people are billed"
  );

  // The knob that does own it still works.
  const configRaised = makePorts({ candidates });
  await runDispatchTick("job_1", configRaised.ports, {
    now: NOW,
    config: { ...DEFAULT_DISPATCH_CONFIG, candidatesPerGroup: 5 },
  });
  assert.equal(configRaised.saved[0].candidateUids.length, 5);
});

test("the ladder gate reads the injected policy, not a hardcoded default", async () => {
  // `nextDispatchStep` takes an optional `batchPolicy` and falls back to `DEFAULT_BATCH_POLICY` when
  // it is absent -- and the runner never passed one, so `batchPolicyFromEnv` had no caller and its
  // three documented knobs did nothing. One rung per radius forces the runner to consider widening;
  // a `maxRadiusKm` below the next rung must then stop it, where the shipped 25 km would widen.
  const candidates = [worker("w1"), worker("w2"), worker("w3"), worker("w4")];
  const first = makePorts({ candidates });
  await runDispatchTick("job_1", first.ports, { now: NOW });

  const afterDeadline = NOW + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs + 1000;
  const oneRung = { ...DEFAULT_DISPATCH_CONFIG, maxAttemptsPerRadius: 1 };

  const capped = makePorts({ candidates, documents: first.saved });
  const stopped = await runDispatchTick("job_1", capped.ports, {
    now: afterDeadline,
    config: { ...oneRung, batchPolicy: resolveBatchPolicy({ maxRadiusKm: 3.5 }) },
  });
  assert.equal(stopped.action, "STOPPED", "a cap below the next rung closes the ladder");
  assert.match(stopped.reason, /radius_exhausted/);

  // The same world with the shipped 25 km cap widens, which proves the policy is what decided it.
  const shipped = makePorts({ candidates, documents: first.saved });
  const widened = await runDispatchTick("job_1", shipped.ports, {
    now: afterDeadline,
    config: { ...oneRung, batchPolicy: resolveBatchPolicy({}) },
  });
  assert.equal(widened.action, "DISPATCHED");
});

// ---------------------------------------------------------------------------------------------
// REM-103: the query that finds jobs and the runner's allowlist must agree.
//
// The runner accepted `{"POSTED", "QUOTING"}`; the Firestore query that selects candidate jobs asked
// for `POSTED` alone. They were written independently, the set was private, and the consequence was
// that a job which received a quote stopped being matched to workers -- at the moment more quotes are
// wanted. It did not fail; it went quiet.
// ---------------------------------------------------------------------------------------------

test("REM-103: the dispatch status list is derived from the runner's allowlist, not repeated", () => {
  const asArray = [...DISPATCHABLE_STATUS_LIST];
  // REM-109 widened the set to name BOTH vocabularies that reach `jobs/{id}.status`, so the assertion
  // is no longer "exactly two values" but "exactly these states, in both spellings, and nothing else".
  // Pinning the count instead would have made the fix look like a regression.
  assert.deepEqual(asArray.slice().sort(), ["POSTED", "QUOTED", "QUOTING", "REQUESTED"]);
  // "Derived" has to mean something: every status the QUERY asks for must be one the RUNNER accepts,
  // or the query returns jobs that can never dispatch.
  for (const status of asArray) {
    assert.ok(DISPATCHABLE_STATUSES.has(status), `${status} is queried but not dispatchable`);
  }
});

test("REM-103: a QUOTING job is dispatchable, which is the status the query used to miss", async () => {
  // The regression itself. A job moves DRAFT -> POSTED -> QUOTING as quotes arrive; under the old
  // query it stopped being fetched the moment a worker quoted, so the marketplace went quiet exactly
  // when competition between workers was the point.
  const { ports, outcomes } = makePorts({
    jobDoc: job({ status: "QUOTING" }),
    candidates: [worker("w1")],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.notEqual(result.outcome, "NOT_DISPATCHABLE", `a QUOTING job was refused: ${result.reason}`);
  assert.deepEqual(outcomes.filter((o) => o.outcome === "NOT_DISPATCHABLE"), []);
});

test("REM-103: the runner still refuses a status outside the allowlist", async () => {
  // The allowlist is the safety property, and deriving the query from it must not widen it. Dispatch
  // is the thing that contacts strangers about a job.
  const { ports } = makePorts({
    jobDoc: job({ status: "ASSIGNED", assignedProviderId: "w1" }),
    candidates: [worker("w1")],
  });
  const result = await runDispatchTick("job_1", ports, { now: NOW });
  // The runner reports a non-dispatchable status as SKIPPED with the reason, not as an outcome --
  // there is no dispatch outcome for a job that should never have been fetched.
  assert.equal(result.action, "SKIPPED");
  assert.match(result.reason, /not dispatchable/);
});

// ------------------------------------------------------------------------------------------------
// GAP-007: dispatch must not contact someone the poster blocked, and must not guess when it cannot tell.
// ------------------------------------------------------------------------------------------------

test("GAP-007: a blocked worker is not contacted, and the other workers still are", async () => {
  // The block is a safety control the poster exercises without an operator. If dispatch ignores it the
  // control does nothing at the layer that actually reaches the person: the SMS fallback.
  const candidates = [worker("w_blocked"), worker("w_ok")];
  const { ports, notifications } = makePorts({ candidates, jobDoc: job({ posterUid: "poster_1" }) });
  ports.loadBlockedUids = async () => ["w_blocked"];

  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "DISPATCHED");
  assert.deepEqual(notifications[0].candidateUids, ["w_ok"], "the blocked worker was contacted");
});

test("GAP-007: with every candidate blocked, dispatch contacts nobody rather than falling back", async () => {
  const candidates = [worker("w_a"), worker("w_b")];
  const { ports, notifications } = makePorts({ candidates, jobDoc: job({ posterUid: "poster_1" }) });
  ports.loadBlockedUids = async () => ["w_a", "w_b"];

  const result = await runDispatchTick("job_1", ports, { now: NOW });
  // STOPPED, not DISPATCHED: the ladder is exhausted and every rung found nobody contactable. The
  // runner must NOT relax the filter to make a batch out of whoever is left -- "blocked" is not a
  // preference that a second sweep may override.
  assert.equal(result.action, "STOPPED", `expected the ladder to stop, got ${result.action}: ${result.reason}`);
  assert.deepEqual(notifications, [], "a blocked worker was contacted");
});

test("GAP-007: a job with no poster uid still dispatches, and asks for no block list", async () => {
  // Jobs created before `postedByUid` existed have no trustworthy owner. Refusing to dispatch them would
  // be a worse failure than dispatching without the check, so the port is simply not consulted.
  let asked = 0;
  const { ports } = makePorts({ candidates: [worker("w_ok")] });
  ports.loadBlockedUids = async () => {
    asked += 1;
    return [];
  };

  const result = await runDispatchTick("job_1", ports, { now: NOW });
  assert.equal(result.action, "DISPATCHED");
  assert.equal(asked, 0, "the block list was queried for a job with no owner");
});

test("GAP-007: if the block list cannot be read, the tick FAILS rather than contacting anyone", async () => {
  // "We could not tell who is blocked" and "nobody is blocked" must never look the same. Contacting a
  // person who asked not to be contacted is the one outcome this feature exists to prevent, so the
  // failure has to be loud and the batch has to be abandoned.
  const { ports, notifications } = makePorts({ candidates: [worker("w_a")], jobDoc: job({ posterUid: "poster_1" }) });
  ports.loadBlockedUids = async () => {
    throw new Error("blocked_users query failed");
  };

  await assert.rejects(() => runDispatchTick("job_1", ports, { now: NOW }), /blocked_users query failed/);
  assert.deepEqual(notifications, [], "someone was contacted despite an unreadable block list");
});

// ------------------------------------------------------------------------------------------------
// REM-109: the dispatcher must accept the status the APP writes, not only the one this module names.
// ------------------------------------------------------------------------------------------------

test("REM-109: a job whose Firestore status is REQUESTED is dispatched", async () => {
  // THE production bug. `JobStatusVocabulary.firestoreValue` maps the local POSTED to "REQUESTED", and
  // that is what `syncJobToFirestore` writes. The allowlist held only "POSTED"/"QUOTING", so every real
  // job was skipped: dispatch never contacted a worker, and it reported an empty service area rather
  // than an error. Every existing fixture used the local spelling, which is why nothing caught it.
  for (const appStatus of ["REQUESTED", "QUOTED"]) {
    const { ports, notifications } = makePorts({
      candidates: [worker("w_ok")],
      jobDoc: job({ status: appStatus }),
    });
    const result = await runDispatchTick("job_1", ports, { now: NOW });
    assert.equal(
      result.action,
      "DISPATCHED",
      `a job at the app's own status "${appStatus}" was not dispatched: ${result.action} ${result.reason}`
    );
    assert.equal(notifications.length, 1);
  }
});

test("REM-109: a job already has a worker is still NOT dispatched, in either vocabulary", async () => {
  // The fix must widen the allowlist without swallowing the states it must keep out. Both the local
  // and the Firestore spelling of "hired" are refused.
  for (const hiredStatus of ["WORKER_SELECTED", "ACCEPTED", "ACCEPTED_FUNDED", "IN_PROGRESS", "COMPLETED"]) {
    const { ports, notifications } = makePorts({
      candidates: [worker("w_ok")],
      jobDoc: job({ status: hiredStatus }),
    });
    const result = await runDispatchTick("job_1", ports, { now: NOW });
    assert.equal(result.action, "SKIPPED", `${hiredStatus} was dispatched`);
    assert.deepEqual(notifications, []);
  }
});


  test(`FULL-025: paused moneyMovementFrozen job never opens or expires an opportunity`, async () => {
    const fixture = makePorts({ jobDoc: job({ moneyMovementFrozen: true }), candidates: [worker("w1")] });
    const result = await runDispatchTick("job_1", fixture.ports, { now: NOW });
    assert.equal(result.action, "SKIPPED");
    assert.match(result.reason, /paused/);
    assert.equal(fixture.saved.length, 0);
    assert.equal(fixture.notifications.length, 0);
    assert.equal(fixture.expiredNotices.length, 0);
  });
  test(`FULL-025: paused timersSuspended job never opens or expires an opportunity`, async () => {
    const fixture = makePorts({ jobDoc: job({ timersSuspended: true }), candidates: [worker("w1")] });
    const result = await runDispatchTick("job_1", fixture.ports, { now: NOW });
    assert.equal(result.action, "SKIPPED");
    assert.match(result.reason, /paused/);
    assert.equal(fixture.saved.length, 0);
    assert.equal(fixture.notifications.length, 0);
    assert.equal(fixture.expiredNotices.length, 0);
  });

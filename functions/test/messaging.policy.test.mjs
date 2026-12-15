/**
 * Notification policy: the brief's Part G "channel behaviour tests" and the nine matching fixtures.
 *
 * The nine cases the brief lists for "matching fixture tests (only eligible workers selected)" are
 * covered where they live — `matching/eligibility.ts` already gates them and has its own suite. What
 * this file proves is the layer *above* it: given a decided-eligible worker, whether they are told,
 * on what channel, and when the platform must stay silent.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_FRESHNESS,
  DEFAULT_PREFS,
  DEFAULT_FALLBACK_DELAY_MS,
  SINGLE_SEGMENT_GSM7,
  assessReachability,
  assessLocation,
  jobStopReason,
  kampalaHour,
  inQuietHours,
  notificationKey,
  decideChannel,
  shouldSendFallback,
  buildOpportunitySms,
  buildClosedSms,
  segmentsFor,
  isGsm7,
  smsWordingViolations,
} from "../lib/messaging/notificationPolicy.js";

const NOW = Date.UTC(2026, 10, 24, 9, 0); // 12:00 in Kampala (UTC+3)
const OPEN_JOB = { status: "POSTED", assigned: false };

function worker(overrides = {}) {
  return {
    uid: "uid1",
    eligible: true,
    prefs: { ...DEFAULT_PREFS },
    reachability: "push_reliable",
    hasPhone: true,
    optedOut: false,
    distanceKm: 2.5,
    locationState: "fresh",
    district: "Kawempe",
    attemptNumber: 1,
    ...overrides,
  };
}

function decide(overrides = {}) {
  return decideChannel({
    worker: worker(),
    job: OPEN_JOB,
    jobCategory: "Plumbing",
    priorSends: [],
    now: NOW,
    jobSmsCount: 0,
    maxSmsPerJob: 60,
    ...overrides,
  });
}

// ---------------------------------------------------------------------------------------------
// The honest online model
// ---------------------------------------------------------------------------------------------

test("an FCM token alone is not evidence of reachability", () => {
  // This is the defect the brief names directly: "FCM token is not the same as online".
  assert.equal(
    assessReachability({ hasPushToken: true, lastAppOpenAt: undefined, now: NOW }),
    "unknown"
  );
});

test("a recent app open makes push reliable", () => {
  assert.equal(
    assessReachability({
      hasPushToken: true,
      lastAppOpenAt: NOW - 30 * 60 * 1000,
      now: NOW,
    }),
    "push_reliable"
  );
});

test("reachability degrades through uncertain and stale as the app goes unopened", () => {
  const hour = 60 * 60 * 1000;
  assert.equal(
    assessReachability({ hasPushToken: true, lastAppOpenAt: NOW - 3 * hour, now: NOW }),
    "push_uncertain"
  );
  assert.equal(
    assessReachability({ hasPushToken: true, lastAppOpenAt: NOW - 100 * hour, now: NOW }),
    "push_stale"
  );
});

test("no token means unknown, not offline", () => {
  assert.equal(assessReachability({ hasPushToken: false, lastAppOpenAt: NOW, now: NOW }), "unknown");
});

test("a clock that runs backwards yields unknown rather than a false 'reliable'", () => {
  assert.equal(
    assessReachability({ hasPushToken: true, lastAppOpenAt: NOW + 60_000, now: NOW }),
    "unknown"
  );
});

test("location freshness distinguishes fresh, stale and missing", () => {
  const hour = 60 * 60 * 1000;
  assert.equal(assessLocation({ hasCoordinates: true, lastLocationAt: NOW - hour, now: NOW }), "fresh");
  assert.equal(
    assessLocation({ hasCoordinates: true, lastLocationAt: NOW - 48 * hour, now: NOW }),
    "stale"
  );
  assert.equal(assessLocation({ hasCoordinates: false, lastLocationAt: NOW, now: NOW }), "missing");
  // Coordinates with no timestamp cannot be trusted as fresh.
  assert.equal(assessLocation({ hasCoordinates: true, lastLocationAt: undefined, now: NOW }), "stale");
});

// ---------------------------------------------------------------------------------------------
// Stopping rules
// ---------------------------------------------------------------------------------------------

test("every terminal job state stops notifications, including to already-queued SMS", () => {
  assert.equal(jobStopReason({ status: "POSTED", assigned: true }, NOW), "job_assigned");
  assert.equal(jobStopReason({ status: "CANCELLED", assigned: false }, NOW), "job_cancelled");
  assert.equal(jobStopReason({ status: "CANCELED", assigned: false }, NOW), "job_cancelled");
  assert.equal(jobStopReason({ status: "EXPIRED", assigned: false }, NOW), "job_expired");
  assert.equal(jobStopReason({ status: "CLOSED", assigned: false }, NOW), "job_closed");
  assert.equal(jobStopReason({ status: "COMPLETED", assigned: false }, NOW), "job_closed");
  assert.equal(jobStopReason({ status: "DRAFT", assigned: false }, NOW), "job_not_open");
});

test("a job past its own expiry stops even while still marked POSTED", () => {
  assert.equal(
    jobStopReason({ status: "POSTED", assigned: false, expiresAt: NOW - 1 }, NOW),
    "job_expired"
  );
  assert.equal(
    jobStopReason({ status: "POSTED", assigned: false, expiresAt: NOW + 60_000 }, NOW),
    undefined
  );
});

test("an open job does not stop", () => {
  assert.equal(jobStopReason(OPEN_JOB, NOW), undefined);
  assert.equal(jobStopReason({ status: "OPEN", assigned: false }, NOW), undefined);
});

// ---------------------------------------------------------------------------------------------
// Preferences and consent
// ---------------------------------------------------------------------------------------------

test("an opted-out worker is suppressed regardless of every other preference", () => {
  const decision = decide({ worker: worker({ optedOut: true }) });
  assert.deepEqual(decision, { action: "suppress", reason: "worker_opted_out" });
});

test("job alerts switched off suppresses everything", () => {
  const decision = decide({ worker: worker({ prefs: { ...DEFAULT_PREFS, jobAlerts: false } }) });
  assert.deepEqual(decision, { action: "suppress", reason: "alerts_disabled" });
});

test("a category the worker does not want is suppressed", () => {
  const decision = decide({
    worker: worker({ prefs: { ...DEFAULT_PREFS, categories: ["Electrical"] } }),
    jobCategory: "Plumbing",
  });
  assert.deepEqual(decision, { action: "suppress", reason: "category_not_wanted" });
});

test("an empty category list means every category, not none", () => {
  const decision = decide({ worker: worker({ prefs: { ...DEFAULT_PREFS, categories: [] } }) });
  assert.notEqual(decision.action, "suppress");
});

test("a wanted category is not suppressed", () => {
  const decision = decide({
    worker: worker({ prefs: { ...DEFAULT_PREFS, categories: ["Plumbing"] } }),
    jobCategory: "Plumbing",
  });
  assert.notEqual(decision.action, "suppress");
});

test("a job beyond the worker's travel limit is suppressed", () => {
  const decision = decide({
    worker: worker({ prefs: { ...DEFAULT_PREFS, maxDistanceKm: 5 }, distanceKm: 9 }),
  });
  assert.deepEqual(decision, { action: "suppress", reason: "outside_max_distance" });
});

test("quiet hours are evaluated in Kampala time, not UTC", () => {
  // 22:00 UTC is 01:00 in Kampala.
  const late = Date.UTC(2026, 10, 24, 22, 0);
  assert.equal(kampalaHour(late), 1);
  assert.equal(inQuietHours({ ...DEFAULT_PREFS, quietHours: { startHour: 22, endHour: 6 } }, late), true);
  // Wrapping windows behave: 23:00 Kampala is quiet, 12:00 is not.
  assert.equal(
    inQuietHours({ ...DEFAULT_PREFS, quietHours: { startHour: 22, endHour: 6 } }, Date.UTC(2026, 10, 24, 20, 0)),
    true
  );
  assert.equal(inQuietHours({ ...DEFAULT_PREFS, quietHours: { startHour: 22, endHour: 6 } }, NOW), false);
  // A non-wrapping window.
  assert.equal(inQuietHours({ ...DEFAULT_PREFS, quietHours: { startHour: 9, endHour: 17 } }, NOW), true);
  assert.equal(inQuietHours({ ...DEFAULT_PREFS, quietHours: { startHour: 9, endHour: 17 } }, Date.UTC(2026, 10, 24, 19, 0)), false);
});

test("quiet hours suppress an in-hours notification", () => {
  const late = Date.UTC(2026, 10, 24, 22, 0); // 01:00 Kampala
  const decision = decide({
    worker: worker({ prefs: { ...DEFAULT_PREFS, quietHours: { startHour: 22, endHour: 6 } } }),
    now: late,
  });
  assert.deepEqual(decision, { action: "suppress", reason: "quiet_hours" });
});

// ---------------------------------------------------------------------------------------------
// Duplicate suppression — job + worker + stage
// ---------------------------------------------------------------------------------------------

test("the same worker at the same stage is never told twice", () => {
  const decision = decide({
    priorSends: [{ uid: "uid1", attemptNumber: 1, channel: "push" }],
  });
  assert.deepEqual(decision, { action: "suppress", reason: "already_notified" });
});

test("a wider-radius attempt is a genuinely new stage, not a duplicate", () => {
  const decision = decide({
    worker: worker({ attemptNumber: 2 }),
    priorSends: [{ uid: "uid1", attemptNumber: 1, channel: "push" }],
  });
  assert.notEqual(decision.action, "suppress");
});

test("one worker's send does not suppress another's", () => {
  const decision = decide({
    priorSends: [{ uid: "uid2", attemptNumber: 1, channel: "push" }],
  });
  assert.notEqual(decision.action, "suppress");
});

test("the suppression key includes job, worker and stage", () => {
  assert.equal(notificationKey("job1", "uid1", 2), "job1:uid1:2");
  assert.notEqual(notificationKey("job1", "uid1", 1), notificationKey("job1", "uid1", 2));
  assert.notEqual(notificationKey("job1", "uid1", 1), notificationKey("job1", "uid2", 1));
  assert.notEqual(notificationKey("job1", "uid1", 1), notificationKey("job2", "uid1", 1));
});

// ---------------------------------------------------------------------------------------------
// Channel selection — the brief's nine behaviours
// ---------------------------------------------------------------------------------------------

test("1. push reaches a reachable worker, with no SMS", () => {
  const decision = decide({ worker: worker({ reachability: "push_reliable" }) });
  assert.deepEqual(decision, { action: "push_only", reason: "push_reliable" });
});

test("2. an uncertain push schedules an SMS fallback rather than sending both at once", () => {
  const decision = decide({ worker: worker({ reachability: "push_uncertain" }) });
  assert.equal(decision.action, "push_then_sms");
  assert.equal(decision.reason, "push_uncertain");
});

test("3. a stale push falls back immediately after the delay", () => {
  const decision = decide({ worker: worker({ reachability: "push_stale" }) });
  assert.equal(decision.action, "push_then_sms");
  assert.equal(decision.reason, "push_stale");
});

test("4. no push token sends SMS directly", () => {
  const decision = decide({ worker: worker({ reachability: "unknown" }) });
  assert.equal(decision.action, "sms_immediate");
  assert.equal(decision.reason, "no_push_token");
});

test("5. push disabled but SMS allowed sends SMS", () => {
  const decision = decide({ worker: worker({ prefs: { ...DEFAULT_PREFS, pushEnabled: false } }) });
  assert.equal(decision.action, "sms_immediate");
  assert.equal(decision.reason, "push_disabled");
});

test("6. push disabled and SMS disabled suppresses", () => {
  const decision = decide({
    worker: worker({
      prefs: { ...DEFAULT_PREFS, pushEnabled: false, smsEnabled: false },
    }),
  });
  assert.deepEqual(decision, { action: "suppress", reason: "alerts_disabled" });
});

test("7. SMS off means push only, never silence when push works", () => {
  const decision = decide({ worker: worker({ prefs: { ...DEFAULT_PREFS, smsEnabled: false } }) });
  assert.deepEqual(decision, { action: "push_only", reason: "push_reliable" });
});

test("8. a worker with no phone number cannot get SMS", () => {
  const decision = decide({ worker: worker({ hasPhone: false, reachability: "unknown" }) });
  assert.notEqual(decision.action, "sms_immediate");
  assert.equal(decision.action, "push_only");
});

test("9. the per-job SMS cap refuses the fallback without silencing push", () => {
  const decision = decide({
    worker: worker({ reachability: "push_uncertain" }),
    jobSmsCount: 60,
    maxSmsPerJob: 60,
  });
  assert.deepEqual(decision, { action: "push_only", reason: "push_reliable" });
});

test("an SMS cap of zero means unlimited", () => {
  const decision = decide({
    worker: worker({ reachability: "push_uncertain" }),
    jobSmsCount: 9_999,
    maxSmsPerJob: 0,
  });
  assert.equal(decision.action, "push_then_sms");
});

// ---------------------------------------------------------------------------------------------
// Fallback suppression on acknowledgement
// ---------------------------------------------------------------------------------------------

test("an acknowledged push cancels the queued SMS", () => {
  assert.equal(
    shouldSendFallback({
      acknowledged: true,
      job: OPEN_JOB,
      decidedAt: NOW,
      delayMs: DEFAULT_FALLBACK_DELAY_MS,
      now: NOW + DEFAULT_FALLBACK_DELAY_MS + 1,
    }),
    false
  );
});

test("an unacknowledged fallback sends once the delay has elapsed", () => {
  assert.equal(
    shouldSendFallback({
      acknowledged: false,
      job: OPEN_JOB,
      decidedAt: NOW,
      delayMs: DEFAULT_FALLBACK_DELAY_MS,
      now: NOW + DEFAULT_FALLBACK_DELAY_MS + 1,
    }),
    true
  );
});

test("the fallback does not fire before its delay", () => {
  assert.equal(
    shouldSendFallback({
      acknowledged: false,
      job: OPEN_JOB,
      decidedAt: NOW,
      delayMs: DEFAULT_FALLBACK_DELAY_MS,
      now: NOW + 1_000,
    }),
    false
  );
});

test("a job that died during the delay stops the queued SMS", () => {
  for (const job of [
    { status: "POSTED", assigned: true },
    { status: "CANCELLED", assigned: false },
    { status: "EXPIRED", assigned: false },
  ]) {
    assert.equal(
      shouldSendFallback({
        acknowledged: false,
        job,
        decidedAt: NOW,
        delayMs: DEFAULT_FALLBACK_DELAY_MS,
        now: NOW + DEFAULT_FALLBACK_DELAY_MS + 1,
      }),
      false,
      `expected ${job.status} to stop the fallback`
    );
  }
});

// ---------------------------------------------------------------------------------------------
// Wording: no PII, no promises, one segment
// ---------------------------------------------------------------------------------------------

test("the opportunity SMS is one GSM-7 segment", () => {
  const text = buildOpportunitySms({
    serviceLabel: "Plumbing",
    areaLabel: "Kawempe",
    link: "https://skl.pw/j/abc123",
  });
  assert.equal(isGsm7(text), true);
  assert.equal(segmentsFor(text), 1);
  assert.ok(text.length <= SINGLE_SEGMENT_GSM7);
});

test("a long service or area name still fits one segment", () => {
  const text = buildOpportunitySms({
    serviceLabel: "Emergency plumbing and pipe replacement services",
    areaLabel: "Kawempe Division, Kampala District",
    link: "https://skl.pw/j/abc123",
  });
  assert.ok(text.length <= SINGLE_SEGMENT_GSM7, `got ${text.length}: ${text}`);
  assert.equal(smsWordingViolations(text).includes("multi_segment"), false);
});

test("truncation uses an ASCII ellipsis, because U+2026 would force UCS-2 and double the cost", () => {
  // A single non-GSM character anywhere in the body flips the whole message to UCS-2: the per-segment
  // budget drops from 160 to 70 characters, so the same alert costs two segments instead of one.
  // This is asserted directly because the failure is invisible to any test that does not count segments.
  const text = buildOpportunitySms({
    serviceLabel: "Emergency plumbing and pipe replacement services",
    areaLabel: "Kawempe Division, Kampala District",
    link: "https://skl.pw/j/abc123",
  });
  assert.equal(text.includes("\u2026"), false, "U+2026 forces UCS-2");
  assert.equal(text.includes("\u2018") || text.includes("\u2019"), false);
  assert.equal(isGsm7(text), true);
  assert.equal(segmentsFor(text), 1);
});

test("the opportunity SMS promises consideration, not selection", () => {
  const text = buildOpportunitySms({ serviceLabel: "Plumbing", areaLabel: "Kawempe", link: "https://skl.pw/j/x" });
  assert.match(text, /may be considered/i);
  assert.doesNotMatch(text, /you have been selected|you were chosen|you are hired/i);
  assert.deepEqual(smsWordingViolations(text), []);
});

test("the wording guard catches a selection promise", () => {
  assert.deepEqual(smsWordingViolations("You have been selected for the job"), ["promises_selection"]);
});

test("the wording guard catches a phone number", () => {
  assert.ok(smsWordingViolations("Call 0772123456 now").includes("contains_phone_number"));
  assert.ok(smsWordingViolations("Call +256772123456 now").includes("contains_phone_number"));
});

test("the wording guard catches a street address", () => {
  assert.ok(smsWordingViolations("Go to Plot 42 Kampala Road").includes("contains_street_address"));
  assert.ok(smsWordingViolations("House number 7, Ntinda").includes("contains_street_address"));
});

test("the wording guard catches a national ID", () => {
  assert.ok(smsWordingViolations("Bring your NIN").includes("contains_national_id"));
  assert.ok(smsWordingViolations("NIN: CM9001234ABCD").includes("contains_national_id"));
});

test("a multi-segment message is flagged, because it costs double", () => {
  const long = "A".repeat(200);
  assert.ok(smsWordingViolations(long).includes("multi_segment"));
  assert.equal(segmentsFor(long), 2);
});

test("non-GSM characters halve the budget and are detected", () => {
  const curly = "A".repeat(80) + "“quoted”";
  assert.equal(isGsm7(curly), false);
  // UCS-2: 70 characters per segment, so 89 characters is two.
  assert.equal(segmentsFor(curly), 2);
});

test("the closed-job SMS is also one segment with no PII", () => {
  const text = buildClosedSms({ serviceLabel: "Plumbing", link: "https://skl.pw/j/abc123" });
  assert.equal(segmentsFor(text), 1);
  assert.deepEqual(smsWordingViolations(text), []);
  assert.match(text, /no longer available/i);
});

test("the documented freshness defaults are the ones the brief asks to be configurable", () => {
  assert.equal(DEFAULT_FRESHNESS.pushFreshMs, 2 * 60 * 60 * 1000);
  assert.equal(DEFAULT_FRESHNESS.pushStaleMs, 72 * 60 * 60 * 1000);
  assert.equal(DEFAULT_FRESHNESS.locationMaxAgeMs, 24 * 60 * 60 * 1000);
});

test("FULL-052: SMS lifecycle shares canonical pre-hire statuses without opening later states", () => {
  for (const status of ["REQUESTED", "QUOTED", "POSTED", "QUOTING", "OPEN"]) {
    assert.equal(jobStopReason({ status, assigned: false }, NOW), undefined, status);
  }
  for (const status of ["ACCEPTED_FUNDED", "WORKER_SELECTED", "IN_PROGRESS", "UNKNOWN", "DRAFT"]) {
    assert.equal(jobStopReason({ status, assigned: false }, NOW), "job_not_open", status);
  }
});

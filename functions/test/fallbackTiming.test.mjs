import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planOpportunityFallback, PENDING_SMS_SWEEP_INTERVAL_MS } from "../lib/messaging/fallbackTiming.js";
import { DEFAULT_DISPATCH_CONFIG } from "../lib/matching/dispatch.js";
import { DEFAULT_FALLBACK_DELAY_MS } from "../lib/messaging/notificationPolicy.js";
import { buildPending, decideDispatch, failureDisposition } from "../lib/messaging/queue.js";
const NOW = Date.UTC(2026, 10, 24, 9);

test("FULL-053: default fallback is attempted now after push, without changing the offer window", () => {
  assert.equal(DEFAULT_FALLBACK_DELAY_MS, 90000);
  assert.equal(DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs, 25000);
  assert.deepEqual(planOpportunityFallback({ now: NOW, deadline: NOW + DEFAULT_DISPATCH_CONFIG.acceptanceWindowMs }),
    { action: "send_now", reason: "queue_cannot_fit" });
});

test("FULL-053: queue reserves delay plus a full sweep strictly before expiry", () => {
  assert.equal(PENDING_SMS_SWEEP_INTERVAL_MS, 60000);
  assert.deepEqual(planOpportunityFallback({ now: NOW, deadline: NOW + 150000 }), { action: "send_now", reason: "queue_cannot_fit" });
  assert.deepEqual(planOpportunityFallback({ now: NOW, deadline: NOW + 150001 }), { action: "queue", dueAt: NOW + 90000 });
  assert.deepEqual(planOpportunityFallback({ now: NOW, deadline: NOW + 180000, delayMs: 10000, sweepIntervalMs: 20000 }), { action: "queue", dueAt: NOW + 10000 });
});

test("FULL-053: expired or malformed timing never authorizes queue or send", () => {
  for (const deadline of [NOW, NOW - 1]) assert.deepEqual(planOpportunityFallback({ now: NOW, deadline }), { action: "suppress", reason: "window_elapsed" });
  for (const extra of [{ now: NaN }, { now: -1 }, { deadline: Infinity }, { deadline: "1800000000000" },
    { delayMs: -1 }, { delayMs: 0.5 }, { sweepIntervalMs: 0 }, { sweepIntervalMs: Infinity },
    { now: Number.MAX_SAFE_INTEGER - 10, deadline: Number.MAX_SAFE_INTEGER }]) {
    assert.deepEqual(planOpportunityFallback({ now: NOW, deadline: NOW + 180000, ...extra }), { action: "suppress", reason: "invalid_timing" });
  }
});

test("FULL-053: pinned queue deadline bounds late sweeps and transient retry while legacy rows retain compatibility", () => {
  const row = buildPending({ messageId: "m", notificationId: "m", jobId: "job", workerUid: "worker",
    attemptNumber: 1, recipientMasked: "masked", body: "opportunity", now: NOW, attemptDeadline: NOW + 180000 });
  assert.equal(row.attemptDeadline, NOW + 180000);
  const decide = (pending, now) => decideDispatch({ pending, now, acknowledged: false, optedOut: false, job: { status: "REQUESTED", assigned: false } });
  assert.deepEqual(decide(row, NOW + 60000), { action: "defer", dueAt: NOW + 90000 });
  assert.deepEqual(decide(row, NOW + 120000), { action: "send" });
  assert.deepEqual(decide(row, NOW + 180000), { action: "expire" });
  const retry = failureDisposition({ kind: "TIMEOUT", now: NOW + 120000, transientFailures: 0 });
  assert.equal(retry.action, "retry");
  assert.deepEqual(decide({ ...row, dueAt: retry.dueAt }, NOW + 180000), { action: "expire" });
  assert.deepEqual(decide({ ...row, attemptDeadline: "bad" }, NOW + 120000), { action: "expire" });
  const { attemptDeadline, ...legacy } = row;
  assert.deepEqual(decide(legacy, NOW + 180000), { action: "send" }); // production current-attempt gate still required
});

test("FULL-053: timing budget matches actual production pending-SMS schedule and adapter wiring", () => {
  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("export const sendPendingSms =");
  const scheduled = source.slice(start, source.indexOf(".onRun", start));
  assert.match(scheduled, /schedule\("every 1 minutes"\)/);
  assert.equal(PENDING_SMS_SWEEP_INTERVAL_MS, 60 * 1000);
  assert.match(source, /planOpportunityFallback\(\{ now: decidedAt, deadline: input.deadline \}\)/);
  assert.match(source, /attemptDeadline: input.deadline/);
});

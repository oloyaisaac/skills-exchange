import test from "node:test";
import assert from "node:assert/strict";
import { currentAcceptanceExclusion } from "../lib/matching/acceptanceEligibility.js";
const now = 1800000000000;
const provider = { category: "Plumbing", skillsCsv: "pipefitting", isActivated: true,
  kycStatus: "APPROVED", isAvailable: true, latitude: 0.3477, longitude: 32.5826, lastLocationAt: now - 1000 };
const job = { category: "Plumbing", skill: "plumbing", latitude: 0.3476, longitude: 32.5825 };
const check = (overrides = {}) => currentAcceptanceExclusion({ workerUid: "w", provider, job,
  radiusKm: 5, now, mutuallyBlocked: false, ...overrides });

test("FULL-025: current eligibility shares the discovery gates and supports Timestamp freshness", () => {
  assert.equal(check(), null);
  assert.equal(check({ provider: { ...provider, lastLocationAt: { toMillis: () => now - 1000 } } }), null);
  assert.equal(check({ provider: { ...provider, category: "Other", skillsCsv: "plumbing" } }), null);
  assert.equal(check({ job: { serviceCategory: "Plumbing", service: "plumbing", latitude: job.latitude, longitude: job.longitude } }), null);
});

test("FULL-025: missing/invalid locations and nonpositive radii are explicit refusals", () => {
  for (const radiusKm of [0, -1, NaN, Infinity]) assert.equal(check({ radiusKm }), "INVALID_RADIUS");
  for (const centre of [{ latitude: null }, { latitude: 91 }, { longitude: 181 }, { longitude: NaN }]) {
    assert.equal(check({ job: { ...job, ...centre } }), "INVALID_JOB_LOCATION");
  }
  for (const position of [{ latitude: null }, { latitude: -91 }, { longitude: 181 }, { longitude: Infinity }]) {
    assert.equal(check({ provider: { ...provider, ...position } }), "NO_LOCATION");
  }
});

test("FULL-025: stale/future/unreadable fix and changed skill fail closed", () => {
  for (const lastLocationAt of [now + 1, now - 120001, null, {}]) {
    assert.equal(check({ provider: { ...provider, lastLocationAt } }), "STALE_LOCATION");
  }
  assert.equal(check({ provider: { ...provider, category: "Electrician", skillsCsv: "wiring" } }), "SKILL_MISMATCH");
  assert.equal(check({ provider: { ...provider, latitude: 1.3477 } }), "OUTSIDE_RADIUS");
});

test("MATCH-003: a temporary pause is rechecked at acceptance and expires without a rank penalty", () => {
  assert.equal(check({ provider: { ...provider, unavailableUntil: now + 1 } }), "TEMPORARILY_UNAVAILABLE");
  assert.equal(check({ provider: { ...provider, unavailableUntil: now } }), null);
  assert.equal(check({ provider: { ...provider, unavailableUntil: "later" } }), "UNKNOWN");
});

test("FULL-025: blocks and each current provider gate are enforced", () => {
  assert.equal(check({ mutuallyBlocked: true }), "BLOCKED");
  assert.equal(check({ provider: null }), "NOT_ACTIVATED");
  for (const [change, expected] of [
    [{ isActivated: false }, "NOT_ACTIVATED"], [{ isAvailable: false }, "NOT_AVAILABLE"],
    [{ kycStatus: "REJECTED" }, "KYC_NOT_APPROVED"], [{ isSuspended: true }, "SUSPENDED"],
    [{ suspended: true }, "SUSPENDED"], [{ busy: true }, "BUSY"],
  ]) assert.equal(check({ provider: { ...provider, ...change } }), expected);
});

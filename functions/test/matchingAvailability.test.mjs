// Tests for worker availability and location publication (MATCH-003).
//
// The story's four acceptance criteria are about consent and correctness, and each has a test here:
// a worker can toggle availability and the backend honours it; location is published only while
// available; stale fixes are excluded by the backend; permission denial, revocation and GPS-off are
// handled. The last one is why revocation erases rather than merely expires.

import test from "node:test";
import assert from "node:assert/strict";

import {
  AVAILABILITY_DEFAULTS,
  GEOHASH_PRECISION,
  availabilityBlocker,
  buildAvailablePatch,
  buildLocationPatch,
  buildTemporaryUnavailablePatch,
  buildUnavailablePatch,
  failureEffect,
  isDispatchable,
  isValidUnavailabilityDuration,
  isValidUnavailabilityEnd,
  shouldPublishForMovement,
  unavailabilityBlocker,
  validatePublish,
  LOCATION_FIELD_NAMES,
  MAX_TEMPORARY_UNAVAILABILITY_MS,
  TEMPORARY_UNAVAILABILITY_FIELD_NAMES,
} from "../lib/matching/availability.js";
import { decodeCell, encode } from "../lib/matching/geohash.js";

const NOW = 1_800_000_000_000;
const KAMPALA = { latitude: 0.3476, longitude: 32.5825 };

test("a worker-selected pause duration is positive, integral, and capped at seven days", () => {
  assert.equal(isValidUnavailabilityDuration(1), true);
  assert.equal(isValidUnavailabilityDuration(MAX_TEMPORARY_UNAVAILABILITY_MS), true);
  for (const durationMs of [undefined, null, "60000", 0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, MAX_TEMPORARY_UNAVAILABILITY_MS + 1]) {
    assert.equal(isValidUnavailabilityDuration(durationMs), false, String(durationMs));
  }
});

test("a temporary unavailability window is explicit, future, and capped at seven days", () => {
  assert.equal(isValidUnavailabilityEnd(NOW + 1, NOW), true);
  assert.equal(isValidUnavailabilityEnd(NOW + MAX_TEMPORARY_UNAVAILABILITY_MS, NOW), true);
  for (const unavailableUntil of [undefined, null, "tomorrow", NOW, NOW - 1, NOW + MAX_TEMPORARY_UNAVAILABILITY_MS + 1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(isValidUnavailabilityEnd(unavailableUntil, NOW), false, String(unavailableUntil));
  }
  assert.equal(isValidUnavailabilityEnd(NOW + 1, Number.NaN), false);
});

test("a temporary pause is server-stamped and contains only the finite pause state", () => {
  const patch = buildTemporaryUnavailablePatch(NOW + 60_000, { now: NOW });
  assert.deepEqual(patch, {
    unavailableUntil: NOW + 60_000,
    unavailabilitySetAt: NOW,
    availabilityBlockedReason: null,
  });
  assert.deepEqual(TEMPORARY_UNAVAILABILITY_FIELD_NAMES, ["unavailableUntil", "unavailabilitySetAt"]);
  assert.throws(() => buildTemporaryUnavailablePatch(NOW, { now: NOW }), /within the next seven days/);
});

test("a temporary pause blocks matching until its server end, then expires", () => {
  const until = NOW + 60_000;
  assert.equal(unavailabilityBlocker(undefined, NOW), null);
  assert.equal(unavailabilityBlocker(until, NOW), "TEMPORARILY_UNAVAILABLE");
  assert.equal(unavailabilityBlocker(until, until), null, "the exact end instant is expired");
  assert.equal(unavailabilityBlocker(until, until + 1), null);
  assert.equal(unavailabilityBlocker("later", NOW), "UNKNOWN");
  assert.equal(unavailabilityBlocker(-1, NOW), "UNKNOWN");
  assert.equal(unavailabilityBlocker(NOW + MAX_TEMPORARY_UNAVAILABILITY_MS + 1, NOW), "UNKNOWN");
});

test("a paused worker cannot publish a fix early, but publishing resumes at expiry", () => {
  const publish = { ...KAMPALA };
  const until = NOW + 60_000;
  assert.equal(validatePublish(publish, { now: NOW, isAvailable: true, unavailableUntil: until }), "TEMPORARILY_UNAVAILABLE");
  assert.equal(validatePublish(publish, { now: until, isAvailable: true, unavailableUntil: until }), null);
});

test("a worker who never opted in is not available", () => {
  // The central claim of the story: availability is never inferred. Every value that is not a
  // literal `true` means the worker has not consented, including a row that predates the field.
  for (const state of [null, undefined, {}, { isAvailable: false }, { isAvailable: "true" }, { isAvailable: 1 }]) {
    assert.equal(availabilityBlocker(state, { now: NOW }), "NOT_AVAILABLE", JSON.stringify(state));
    assert.equal(isDispatchable(state, { now: NOW }), false);
  }
});

test("availability reports a temporary pause before considering location freshness", () => {
  const paused = { isAvailable: true, unavailableUntil: NOW + 60_000 };
  assert.equal(availabilityBlocker(paused, { now: NOW }), "TEMPORARILY_UNAVAILABLE");
  assert.equal(availabilityBlocker({ ...paused, unavailableUntil: NOW }, { now: NOW }), "NO_FIX_WRITTEN");
});

test("available with a fresh fix is dispatchable", () => {
  const state = {
    isAvailable: true,
    latitude: KAMPALA.latitude,
    longitude: KAMPALA.longitude,
    geohash: encode({ lat: KAMPALA.latitude, lng: KAMPALA.longitude }, GEOHASH_PRECISION),
    lastLocationAt: NOW - 10_000,
  };
  assert.equal(availabilityBlocker(state, { now: NOW }), null);
  assert.equal(isDispatchable(state, { now: NOW }), true);
});

test("the available-with-no-fix-yet state is named, not treated as stale", () => {
  // A worker who just toggled on but whose phone has not delivered a fix is a different condition
  // from one whose fix went stale. Both are not dispatchable, but only one is worth a retry prompt.
  const state = { isAvailable: true, latitude: null, longitude: null, geohash: null, lastLocationAt: null };
  assert.equal(availabilityBlocker(state, { now: NOW }), "NO_FIX_WRITTEN");
});

test("a stale fix is excluded by the backend", () => {
  const base = {
    isAvailable: true,
    latitude: KAMPALA.latitude,
    longitude: KAMPALA.longitude,
    geohash: encode({ lat: KAMPALA.latitude, lng: KAMPALA.longitude }, GEOHASH_PRECISION),
  };
  const fresh = { ...base, lastLocationAt: NOW - AVAILABILITY_DEFAULTS.locationStaleMs };
  const stale = { ...base, lastLocationAt: NOW - AVAILABILITY_DEFAULTS.locationStaleMs - 1 };

  assert.equal(availabilityBlocker(fresh, { now: NOW }), null, "exactly at the boundary is still fresh");
  assert.equal(availabilityBlocker(stale, { now: NOW }), "STALE_LOCATION");
});

test("a future timestamp is stale, not clamped to fresh", () => {
  // A device with a clock set forward would otherwise look fresh forever.
  const state = {
    isAvailable: true,
    latitude: KAMPALA.latitude,
    longitude: KAMPALA.longitude,
    geohash: encode({ lat: KAMPALA.latitude, lng: KAMPALA.longitude }, GEOHASH_PRECISION),
    lastLocationAt: NOW + 60_000,
  };
  assert.equal(availabilityBlocker(state, { now: NOW }), "STALE_LOCATION");
});

test("a malformed timestamp is stale rather than trusted", () => {
  const base = {
    isAvailable: true,
    latitude: KAMPALA.latitude,
    longitude: KAMPALA.longitude,
    geohash: encode({ lat: KAMPALA.latitude, lng: KAMPALA.longitude }, GEOHASH_PRECISION),
  };
  for (const lastLocationAt of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, "1800000000000"]) {
    assert.equal(availabilityBlocker({ ...base, lastLocationAt }, { now: NOW }), "STALE_LOCATION");
  }
});

test("publishing while unavailable is refused", () => {
  // This is the server-side enforcement of "published only while available". Without it, a client
  // could keep publishing a position after the worker opted out.
  assert.equal(validatePublish(KAMPALA, { now: NOW, isAvailable: false }), "NOT_AVAILABLE");
  assert.equal(validatePublish(KAMPALA, { now: NOW, isAvailable: true }), null);
});

test("an invalid coordinate is refused rather than encoded", () => {
  const ctx = { now: NOW, isAvailable: true };
  for (const bad of [
    { latitude: 91, longitude: 0 },
    { latitude: 0, longitude: 181 },
    { latitude: Number.NaN, longitude: 0 },
    { latitude: 0, longitude: Number.POSITIVE_INFINITY },
    { latitude: "0.3", longitude: 32.5 },
    {},
  ]) {
    assert.equal(validatePublish(bad, ctx), "NO_LOCATION", JSON.stringify(bad));
  }
});

test("an accuracy too poor to be a position is refused", () => {
  const ctx = { now: NOW, isAvailable: true };
  const withAccuracy = (accuracyMeters) => ({ ...KAMPALA, accuracyMeters });
  assert.equal(validatePublish(withAccuracy(50), ctx), null);
  assert.equal(validatePublish(withAccuracy(AVAILABILITY_DEFAULTS.maxAccuracyMeters), ctx), null);
  assert.equal(
    validatePublish(withAccuracy(AVAILABILITY_DEFAULTS.maxAccuracyMeters + 1), ctx),
    "NO_LOCATION",
    "a 1 km+ fix would put the worker in the wrong cell"
  );
  assert.equal(validatePublish(withAccuracy(-1), ctx), "NO_LOCATION");
  assert.equal(validatePublish(withAccuracy(Number.NaN), ctx), "NO_LOCATION");
  assert.equal(validatePublish({ ...KAMPALA, accuracyMeters: null }, ctx), null, "absence is not failure");
});

test("the stored timestamp is the server's, never the device's", () => {
  const deviceClaim = NOW + 24 * 60 * 60 * 1000; // a phone claiming to be a day ahead
  const patch = buildLocationPatch({ ...KAMPALA, deviceReportedAt: deviceClaim }, { now: NOW });
  assert.equal(patch.lastLocationAt, NOW, "the device clock must not set freshness");
  assert.notEqual(patch.lastLocationAt, deviceClaim);
});

test("the written geohash matches the written coordinates", () => {
  // The index and the query must agree. If these drift, discovery silently finds nobody.
  const patch = buildLocationPatch(KAMPALA, { now: NOW });
  assert.equal(patch.geohash, encode({ lat: patch.latitude, lng: patch.longitude }, GEOHASH_PRECISION));
  assert.equal(patch.geohash.length, GEOHASH_PRECISION);

  const box = decodeCell(patch.geohash);
  assert.ok(box.minLat <= patch.latitude && patch.latitude <= box.maxLat);
  assert.ok(box.minLng <= patch.longitude && patch.longitude <= box.maxLng);
});

test("going unavailable erases the fix and says which fields", () => {
  // Opting out must remove the position, not leave it for a later reader to interpret.
  const patch = buildUnavailablePatch();
  assert.equal(patch.isAvailable, false);
  for (const field of LOCATION_FIELD_NAMES) {
    assert.equal(patch[field], null, `${field} must be cleared on opt-out`);
  }
});

test("becoming available clears a previous refusal", () => {
  const patch = buildAvailablePatch({ now: NOW });
  assert.equal(patch.isAvailable, true);
  assert.equal(patch.availabilitySetAt, NOW);
  assert.equal(patch.availabilityBlockedReason, null, "a stale refusal must not outlive new consent");
});

test("permission denial, revocation and GPS-off each clear availability and erase the fix", () => {
  for (const failure of ["PERMISSION_DENIED", "PERMISSION_REVOKED", "PROVIDER_DISABLED", "SETTINGS_INSUFFICIENT"]) {
    const effect = failureEffect(failure);
    assert.equal(effect.clearAvailability, true, `${failure} must clear availability`);
    assert.equal(effect.eraseLocation, true, `${failure} must erase the stored fix`);
    assert.equal(effect.requiresUserAction, true, `${failure} is the worker's to fix`);
    assert.ok(effect.reason.length > 0, `${failure} must record a reason`);
  }
});

test("revocation erases rather than waiting for staleness", () => {
  // The specific defect this guards: a worker withdraws permission after publishing, the row keeps
  // a live position, and two minutes later it merely expires. Stale data is still data.
  const revoked = failureEffect("PERMISSION_REVOKED");
  assert.equal(revoked.eraseLocation, true);
  const afterErase = {
    isAvailable: false,
    latitude: null,
    longitude: null,
    geohash: null,
    lastLocationAt: null,
  };
  assert.equal(availabilityBlocker(afterErase, { now: NOW + 1000 }), "NOT_AVAILABLE");
});

test("the four failures have distinct reasons", () => {
  const reasons = ["PERMISSION_DENIED", "PERMISSION_REVOKED", "PROVIDER_DISABLED", "SETTINGS_INSUFFICIENT"].map(
    (f) => failureEffect(f).reason
  );
  assert.equal(new Set(reasons).size, reasons.length, "a generic reason makes the incident undiagnosable");
});

test("movement below the threshold does not force a publish", () => {
  const start = { lat: KAMPALA.latitude, lng: KAMPALA.longitude };
  const moved = (meters) => ({ lat: start.lat + meters / 111_320, lng: start.lng });
  assert.equal(shouldPublishForMovement(start, moved(10)), false);
  assert.equal(shouldPublishForMovement(start, moved(74)), false);
  assert.equal(shouldPublishForMovement(start, moved(100)), true);
});

test("a first fix always publishes", () => {
  assert.equal(shouldPublishForMovement(null, { lat: 0.3, lng: 32.5 }), true);
  assert.equal(shouldPublishForMovement(undefined, { lat: 0.3, lng: 32.5 }), true);
});

test("a malformed previous position does not force a publish", () => {
  assert.equal(shouldPublishForMovement({ lat: Number.NaN, lng: 0 }, { lat: 0, lng: 0 }), false);
  assert.equal(shouldPublishForMovement({ lat: 0, lng: 0 }, { lat: Number.NaN, lng: 0 }), false);
});

test("the stale window matches the one eligibility uses", () => {
  // Two constants for one policy drift. Eligibility and availability must agree on what "fresh" is,
  // or a worker is dispatchable to the dispatcher and ineligible to the filter.
  return import("../lib/matching/eligibility.js").then(({ DISPATCH_DEFAULTS }) => {
    assert.equal(
      AVAILABILITY_DEFAULTS.locationStaleMs,
      DISPATCH_DEFAULTS.locationStaleMs,
      "availability and eligibility must share one definition of a stale fix"
    );
  });
});

test("every blocker reason is one of the declared values", () => {
  const declared = new Set(["NOT_AVAILABLE", "TEMPORARILY_UNAVAILABLE", "NO_LOCATION", "STALE_LOCATION", "NO_FIX_WRITTEN", "UNKNOWN"]);
  const states = [
    null,
    { isAvailable: true, latitude: "x", longitude: 1, geohash: "s", lastLocationAt: NOW },
    { isAvailable: true },
  ];
  for (const state of states) {
    const reason = availabilityBlocker(state, { now: NOW });
    assert.ok(declared.has(reason), `${reason} is not a declared blocker`);
  }
});

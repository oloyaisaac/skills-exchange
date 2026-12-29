import test from "node:test";
import assert from "node:assert/strict";

import {
  PUBLIC_PROVIDER_FIELDS,
  approximate,
  distanceVerdict,
  haversineKm,
  isStale,
  maySeeExactLocation,
  publicProviderCard,
  whereaboutsDisclosure,
} from "../lib/locationPrivacy.js";

const NOW = Date.parse("2026-03-01T12:00:00Z");
const MIN = 60_000;

const exact = (over = {}) => ({ latitude: 0.35, longitude: 32.58, capturedAt: NOW - MIN, precision: "exact", ...over });

const job = (over = {}) => ({
  jobRef: "JOB-1",
  clientUid: "client-1",
  providerUid: "worker-1",
  status: "IN_PROGRESS",
  providerEnRoute: true,
  ...over,
});

test("a user may always see their own position", () => {
  assert.equal(maySeeExactLocation({ viewerUid: "worker-1" }, "worker-1"), true);
});

test("a stranger may not see a provider's position", () => {
  assert.equal(maySeeExactLocation({ viewerUid: "client-9" }, "worker-1"), false);
});

test("a client may see an en-route provider on the same job", () => {
  assert.equal(
    maySeeExactLocation({ viewerUid: "client-1", job: job() }, "worker-1"),
    true,
  );
});

test("a client may NOT see the provider before they are en route", () => {
  assert.equal(
    maySeeExactLocation({ viewerUid: "client-1", job: job({ providerEnRoute: false }) }, "worker-1"),
    false,
  );
});

test("a client may not see the provider once the job is closed", () => {
  for (const status of ["COMPLETED", "CANCELLED", "POSTED", "QUOTING"]) {
    assert.equal(
      maySeeExactLocation({ viewerUid: "client-1", job: job({ status }) }, "worker-1"),
      false,
      `status ${status} must not expose location`,
    );
  }
});

test("a provider may see the client's location while coordinating", () => {
  assert.equal(maySeeExactLocation({ viewerUid: "worker-1", job: job() }, "client-1"), true);
});

test("a non-party to the job sees nothing", () => {
  assert.equal(maySeeExactLocation({ viewerUid: "client-9", job: job() }, "worker-1"), false);
  assert.equal(maySeeExactLocation({ viewerUid: "worker-9", job: job() }, "client-1"), false);
});

test("an administrator needs an explicit purpose to see a location", () => {
  assert.equal(maySeeExactLocation({ viewerUid: "admin-1", isAdmin: true }, "worker-1"), false);
  assert.equal(
    maySeeExactLocation({ viewerUid: "admin-1", isAdmin: true, adminPurposeRef: "INC-9" }, "worker-1"),
    true,
  );
});

test("an approximate fix is stale sooner than an exact one", () => {
  assert.equal(isStale(exact({ capturedAt: NOW - 3 * MIN }), NOW), true);
  assert.equal(isStale({ ...exact({ capturedAt: NOW - 3 * MIN }), precision: "approximate" }, NOW), false);
});

test("an unknown-precision fix is always stale", () => {
  assert.equal(isStale({ ...exact(), precision: "unknown" }, NOW), true);
});

test("a future timestamp is treated as stale rather than trusted", () => {
  assert.equal(isStale(exact({ capturedAt: NOW + 10 * MIN }), NOW), true);
});

test("approximation rounds to about a kilometre and says so", () => {
  const a = approximate({ latitude: 0.3476, longitude: 32.5825, capturedAt: NOW, precision: "exact" });
  assert.equal(a.latitude, 0.35);
  assert.equal(a.longitude, 32.58);
  assert.equal(a.precision, "approximate");
});

test("the public card never carries a home address, NIN, phone or coordinate", () => {
  const profile = {
    uid: "worker-1",
    displayName: "Ssemakula",
    category: "Electrician",
    skills: ["wiring"],
    district: "Wakiso",
    serviceArea: ["Kira"],
    ratingAverage: 4.6,
    reviewCount: 12,
    kycStatus: "APPROVED",
    momoPhoneNumber: "+256772198420",
    nin: "CM1234567",
    homeAddress: "Plot 14, Kira",
    lastKnownLocation: { latitude: 0.35, longitude: 32.58 },
    phone: "+256700000000",
  };
  const card = publicProviderCard(profile);
  assert.deepEqual(Object.keys(card).sort(), [...PUBLIC_PROVIDER_FIELDS].sort());
  const serialised = JSON.stringify(card);
  for (const secret of ["+256772198420", "CM1234567", "Plot 14", "0.35", "32.58", "+256700000000"]) {
    assert.ok(!serialised.includes(secret), `public card leaked ${secret}`);
  }
});

test("a field added later is not published by accident", () => {
  const card = publicProviderCard({ uid: "w", displayName: "X", someNewSecret: "leak-me" });
  assert.ok(!JSON.stringify(card).includes("leak-me"));
});

test("verification requires canonical KYC approval, never a mirror or activation", () => {
  assert.equal(publicProviderCard({ uid: "w", canonicalKycStatus: "APPROVED" }).identityVerified, true);
  assert.equal(publicProviderCard({ uid: "w", canonicalKycStatus: "REJECTED" }).identityVerified, false);
  assert.equal(publicProviderCard({ uid: "w", kycStatus: "APPROVED" }).identityVerified, false);
  assert.equal(publicProviderCard({ uid: "w", isActivated: true }).identityVerified, false);
  assert.equal(publicProviderCard({ uid: "w", canonicalKycStatus: "PENDING", isActivated: true }).identityVerified, false);
  assert.equal(publicProviderCard({ uid: "w" }).identityVerified, false);
});

test("a missing rating is null, not zero", () => {
  assert.equal(publicProviderCard({ uid: "w" }).ratingAverage, null);
});

test("distance within radius is WITHIN", () => {
  const a = exact({ latitude: 0.35, longitude: 32.58 });
  const b = exact({ latitude: 0.36, longitude: 32.58 });
  const v = distanceVerdict(a, b, 5, NOW);
  assert.equal(v.kind, "WITHIN");
  assert.ok(v.distanceKm > 1 && v.distanceKm < 1.2);
});

test("distance beyond radius is TOO_FAR", () => {
  const a = exact({ latitude: 0.35, longitude: 32.58 });
  const b = exact({ latitude: 0.6, longitude: 32.58 });
  assert.equal(distanceVerdict(a, b, 5, NOW).kind, "TOO_FAR");
});

test("approximate coordinates never justify exclusion (§9)", () => {
  const a = exact();
  const b = { ...exact({ latitude: 0.6 }), precision: "approximate" };
  assert.deepEqual(distanceVerdict(a, b, 5, NOW), { kind: "UNKNOWN", reason: "APPROXIMATE" });
});

test("stale coordinates never justify exclusion (§9)", () => {
  const old = exact({ capturedAt: NOW - 60 * MIN });
  assert.deepEqual(distanceVerdict(old, exact(), 5, NOW), { kind: "UNKNOWN", reason: "STALE_LOCATION" });
});

test("a missing coordinate is UNKNOWN, not a denial", () => {
  assert.deepEqual(distanceVerdict(undefined, exact(), 5, NOW), { kind: "UNKNOWN", reason: "NO_LOCATION" });
});

test("haversine is symmetric and zero at a point", () => {
  const a = exact();
  const b = exact({ latitude: 0.5, longitude: 32.9 });
  assert.equal(haversineKm(a, a), 0);
  assert.ok(Math.abs(haversineKm(a, b) - haversineKm(b, a)) < 1e-9);
});

test("a stranger is told nothing about whereabouts", () => {
  const d = whereaboutsDisclosure({ viewerUid: "nobody" }, "worker-1", exact(), NOW);
  assert.equal(d.showsExact, false);
  assert.ok(/Approximate area/.test(d.text));
});

test("an en-route client gets a live marker but no coordinate", () => {
  const d = whereaboutsDisclosure({ viewerUid: "client-1", job: job() }, "worker-1", exact(), NOW);
  assert.equal(d.showsExact, true);
  assert.ok(!/\d+\.\d+/.test(d.text), "the disclosure text must not contain a coordinate");
});

test("a stale fix is described as an age, not as a position", () => {
  const d = whereaboutsDisclosure(
    { viewerUid: "client-1", job: job() },
    "worker-1",
    exact({ capturedAt: NOW - 40 * MIN }),
    NOW,
  );
  assert.equal(d.showsExact, false);
  assert.ok(/Last updated 40 minutes ago/.test(d.text));
});

test("no coordinate yields an explicit not-shared sentence", () => {
  assert.equal(whereaboutsDisclosure({ viewerUid: "client-1", job: job() }, "worker-1", undefined, NOW).text, "Location not shared");
});

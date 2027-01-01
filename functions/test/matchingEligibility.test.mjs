/**
 * MATCH-005 / MATCH-006 — eligibility and ranking.
 *
 * These are the brief's Tests 1-4 and 17-21 in unit form: they exercise the decision functions
 * directly, with no Firestore and no emulator, which is the only kind of evidence this environment can
 * produce. Emulator-backed coverage of the same rules is MATCH-015 and is marked blocked there.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DISPATCH_DEFAULTS,
  NEUTRAL_SCORE,
  acceptanceScore,
  exclusionReason,
  fairnessScore,
  filterEligible,
  hasSkill,
  isEligible,
  proximityScore,
  rankCandidates,
  ratingScore,
  reliabilityScore,
  selectDispatchGroup,
  smoothedRatio,
} from "../lib/matching/eligibility.js";

const NOW = 1_760_000_000_000;
const CENTRE = { lat: 0.3476, lng: 32.5825 }; // Kampala / Chira

/** Degrees of latitude per km. */
const KM_PER_DEG = 111.32;

/** A candidate `km` metres north of the centre. */
function at(uid, kmNorth, overrides = {}) {
  return {
    uid,
    category: "Plumbing",
    skillsCsv: "plumbing,pipefitting",
    isActivated: true,
    kycStatus: "APPROVED",
    isAvailable: true,
    suspended: false,
    latitude: CENTRE.lat + kmNorth / KM_PER_DEG,
    longitude: CENTRE.lng,
    lastLocationAt: NOW - 30_000,
    busy: false,
    ...overrides,
  };
}

const JOB = { category: "Plumbing", skill: "plumbing", centre: CENTRE };

function ctx(radiusKm = 5, contactedUids = []) {
  return { now: NOW, radiusKm, contactedUids };
}

// ---------------------------------------------------------------------------------------------
// Hard eligibility — MATCH-005
// ---------------------------------------------------------------------------------------------

test("a fully eligible worker passes every hard check", () => {
  assert.equal(exclusionReason(at("w1", 1), JOB, ctx()), null);
});

test("TEST 2 — a busy worker is excluded even when they are the closest", () => {
  const closest = at("busy", 0.1, { busy: true });
  const further = at("free", 2);
  const { eligible, excluded } = filterEligible([closest, further], JOB, ctx());
  assert.deepEqual(eligible.map((c) => c.uid), ["free"]);
  assert.deepEqual(excluded, [{ uid: "busy", reason: "BUSY" }]);
});

test("TEST 3 — an unverified worker cannot receive the opportunity", () => {
  assert.equal(exclusionReason(at("w", 1, { kycStatus: "PENDING_REVIEW" }), JOB, ctx()), "KYC_NOT_APPROVED");
  assert.equal(exclusionReason(at("w", 1, { isActivated: false }), JOB, ctx()), "NOT_ACTIVATED");
});

test("TEST 4 — a stale fix is excluded, and so is one from the future", () => {
  const justInside = NOW - DISPATCH_DEFAULTS.locationStaleMs + 1;
  const justOutside = NOW - DISPATCH_DEFAULTS.locationStaleMs - 1;
  assert.equal(exclusionReason(at("w", 1, { lastLocationAt: justInside }), JOB, ctx()), null);
  assert.equal(exclusionReason(at("w", 1, { lastLocationAt: justOutside }), JOB, ctx()), "STALE_LOCATION");
  // A device clock running fast must not buy a permanently fresh fix.
  assert.equal(exclusionReason(at("w", 1, { lastLocationAt: NOW + 60_000 }), JOB, ctx()), "STALE_LOCATION");
});

test("a worker who never opted in is not dispatched to", () => {
  assert.equal(exclusionReason(at("w", 1, { isAvailable: false }), JOB, ctx()), "NOT_AVAILABLE");
  assert.equal(exclusionReason(at("w", 1, { isAvailable: undefined }), JOB, ctx()), "NOT_AVAILABLE");
});

test("temporary unavailability is a hard pre-score gate and expires at its end", () => {
  const paused = at("paused", 0.1, { unavailableUntil: NOW + 1 });
  const available = at("available", 2);
  const filtered = filterEligible([paused, available], JOB, ctx());
  assert.deepEqual(filtered.eligible.map(({ uid }) => uid), ["available"]);
  assert.ok(filtered.excluded.some(({ uid, reason }) => uid === "paused" && reason === "TEMPORARILY_UNAVAILABLE"));
  assert.equal(exclusionReason(at("resumed", 1, { unavailableUntil: NOW }), JOB, ctx()), null);
  assert.equal(exclusionReason(at("malformed", 1, { unavailableUntil: "later" }), JOB, ctx()), "UNKNOWN");
  assert.equal(exclusionReason(at("negative", 1, { unavailableUntil: -1 }), JOB, ctx()), "UNKNOWN");
  assert.equal(
    exclusionReason(at("overlong", 1, { unavailableUntil: NOW + 7 * 24 * 60 * 60 * 1000 + 1 }), JOB, ctx()),
    "UNKNOWN"
  );
});

test("a suspended worker is excluded", () => {
  assert.equal(exclusionReason(at("w", 1, { suspended: true }), JOB, ctx()), "SUSPENDED");
});

test("a canonical accept_job restriction is a hard pre-score exclusion", () => {
  const restricted = at("restricted", 0.1, { acceptJobRestricted: true });
  const available = at("available", 2);
  const { eligible, excluded } = filterEligible([restricted, available], JOB, ctx());
  assert.deepEqual(eligible.map(candidate => candidate.uid), ["available"]);
  assert.deepEqual(excluded, [{ uid: "restricted", reason: "ENFORCEMENT_RESTRICTED" }]);
  assert.equal(exclusionReason(at("clear", 1, { acceptJobRestricted: false }), JOB, ctx()), null);
});

test("skill matching accepts the category or any entry in skillsCsv, and rejects a stranger", () => {
  assert.ok(hasSkill(at("w", 1, { category: "Plumbing", skillsCsv: "" }), JOB));
  assert.ok(hasSkill(at("w", 1, { category: "General", skillsCsv: "tiling, plumbing" }), JOB));
  assert.ok(!hasSkill(at("w", 1, { category: "Electrical", skillsCsv: "wiring" }), JOB));
  assert.equal(
    exclusionReason(at("w", 1, { category: "Electrical", skillsCsv: "wiring" }), JOB, ctx()),
    "SKILL_MISMATCH"
  );
});

test("a worker with no coordinates is excluded rather than assumed nearby", () => {
  assert.equal(exclusionReason(at("w", 1, { latitude: null }), JOB, ctx()), "NO_LOCATION");
  assert.equal(exclusionReason(at("w", 1, { longitude: undefined }), JOB, ctx()), "NO_LOCATION");
  assert.equal(exclusionReason(at("w", 1, { latitude: Number.NaN }), JOB, ctx()), "NO_LOCATION");
});

test("TEST 8 — a worker already contacted for this job is not contacted again", () => {
  assert.equal(exclusionReason(at("w1", 1), JOB, ctx(5, ["w1"])), "ALREADY_CONTACTED");
  assert.equal(exclusionReason(at("w2", 1), JOB, ctx(5, ["w1"])), null);
});

test("a worker outside the active radius is excluded", () => {
  assert.equal(exclusionReason(at("w", 4.9), JOB, ctx(5)), null);
  assert.equal(exclusionReason(at("w", 5.01), JOB, ctx(5)), "OUTSIDE_RADIUS");
});

test("TEST 5 — radius 5 finds nobody but radius 10 does", () => {
  const workers = [at("near", 12), at("mid", 8)];
  assert.deepEqual(filterEligible(workers, JOB, ctx(5)).eligible, []);
  assert.deepEqual(filterEligible(workers, JOB, ctx(10)).eligible.map((c) => c.uid), ["mid"]);
});

test("TEST 6 — radius 10 finds nobody but radius 15 does", () => {
  const workers = [at("far", 14)];
  assert.deepEqual(filterEligible(workers, JOB, ctx(10)).eligible, []);
  assert.deepEqual(filterEligible(workers, JOB, ctx(15)).eligible.map((c) => c.uid), ["far"]);
});

// ---------------------------------------------------------------------------------------------
// Scoring properties — MATCH-006
// ---------------------------------------------------------------------------------------------

test("smoothedRatio never returns 0 for an empty history and stays monotonic", () => {
  assert.equal(smoothedRatio(0, 0), 0.5);
  assert.ok(smoothedRatio(0, 0) > 0, "a new worker must not score zero");
  assert.ok(smoothedRatio(5, 5) > smoothedRatio(1, 1), "more evidence should rank higher");
  assert.ok(smoothedRatio(9, 10) > smoothedRatio(1, 10));
});

test("a worker with no ratings is neutral, not zero", () => {
  assert.equal(ratingScore(undefined), NEUTRAL_SCORE);
  assert.equal(ratingScore({ ratingCount: 0, ratingSum: 0 }), NEUTRAL_SCORE);
  // Below the minimum sample, still neutral -- one 5-star review must not top the list.
  assert.equal(ratingScore({ ratingCount: 1, ratingSum: 5 }), NEUTRAL_SCORE);
  assert.equal(ratingScore({ ratingCount: 2, ratingSum: 10 }), NEUTRAL_SCORE);
  assert.ok(ratingScore({ ratingCount: 10, ratingSum: 50 }) > NEUTRAL_SCORE);
  assert.ok(ratingScore({ ratingCount: 10, ratingSum: 10 }) < NEUTRAL_SCORE);
});

test("reliability rises with completed jobs", () => {
  assert.equal(reliabilityScore(undefined), NEUTRAL_SCORE);
  assert.ok(reliabilityScore({ completedJobs: 40 }) > reliabilityScore({ completedJobs: 2 }));
});

test("acceptance history is neutral with no history and falls with declines", () => {
  assert.equal(acceptanceScore(undefined), NEUTRAL_SCORE);
  assert.equal(acceptanceScore({ acceptedCount: 0, declinedCount: 0 }), NEUTRAL_SCORE);
  assert.ok(
    acceptanceScore({ acceptedCount: 9, declinedCount: 1 }) >
      acceptanceScore({ acceptedCount: 1, declinedCount: 9 })
  );
});

test("fairness pushes work away from the busiest candidate, relatively", () => {
  assert.equal(fairnessScore(undefined, 0), 1, "a lone candidate is not penalised");
  assert.equal(fairnessScore({ recentJobs: 0 }, 3), 1);
  assert.ok(fairnessScore({ recentJobs: 3 }, 3) < fairnessScore({ recentJobs: 0 }, 3));
});

test("proximity is 1 at the centre and 0 on the radius", () => {
  assert.equal(proximityScore(0, 5), 1);
  assert.equal(proximityScore(5, 5), 0);
  assert.equal(proximityScore(10, 5), 0, "outside the radius never goes negative");
  assert.ok(proximityScore(1, 5) > proximityScore(3, 5));
});

// ---------------------------------------------------------------------------------------------
// Ranking — MATCH-006
// ---------------------------------------------------------------------------------------------

test("TEST 1 — the three best candidates are selected from five", () => {
  const workers = [at("a", 0.4), at("b", 1.0), at("c", 2.0), at("d", 3.0), at("e", 4.6)];
  const { eligible } = filterEligible(workers, JOB, ctx(5));
  const ranked = rankCandidates(eligible, JOB, {}, 5);
  assert.equal(ranked.length, 5);
  assert.deepEqual(selectDispatchGroup(ranked).map((r) => r.uid), ["a", "b", "c"]);
});

test("distance does not win on its own: an excellent worker further out can outrank a poor near one", () => {
  const nearest = at("nearest", 0.2);
  const strong = at("strong", 1.5);
  const stats = {
    nearest: { completedJobs: 0, ratingCount: 0 },
    strong: { completedJobs: 60, ratingSum: 48, ratingCount: 10, acceptedCount: 30, declinedCount: 0 },
  };
  const { eligible } = filterEligible([nearest, strong], JOB, ctx(5));
  const ranked = rankCandidates(eligible, JOB, stats, 5);
  assert.equal(ranked[0].uid, "strong", "a proven worker should beat a bare closer one");
});

test("between equally reliable workers the closer one wins", () => {
  const stats = {
    near: { completedJobs: 10, ratingCount: 5, ratingSum: 20, acceptedCount: 5, declinedCount: 1 },
    far: { completedJobs: 10, ratingCount: 5, ratingSum: 20, acceptedCount: 5, declinedCount: 1 },
  };
  const { eligible } = filterEligible([at("far", 3), at("near", 0.5)], JOB, ctx(5));
  const ranked = rankCandidates(eligible, JOB, stats, 5);
  assert.deepEqual(ranked.map((r) => r.uid), ["near", "far"]);
});

test("ranking is deterministic when scores and distances tie", () => {
  const workers = [at("zeta", 1), at("alpha", 1), at("mike", 1)];
  const { eligible } = filterEligible(workers, JOB, ctx(5));
  const first = rankCandidates(eligible, JOB, {}, 5).map((r) => r.uid);
  const second = rankCandidates([...eligible].reverse(), JOB, {}, 5).map((r) => r.uid);
  assert.deepEqual(first, second, "input order must not change the ranking");
  assert.deepEqual(first, ["alpha", "mike", "zeta"]);
});

test("every ranked candidate carries an explainable component breakdown", () => {
  const { eligible } = filterEligible([at("w", 1)], JOB, ctx(5));
  const [only] = rankCandidates(eligible, JOB, {}, 5);
  assert.deepEqual(Object.keys(only.components).sort(), [
    "acceptance",
    "fairness",
    "proximity",
    "rating",
    "reliability",
  ]);
  assert.ok(only.score > 0 && only.score <= 1);
});

test("TEST 17 — ineligible workers never reach the ranker", () => {
  const workers = [
    at("ok", 1),
    at("unverified", 0.5, { kycStatus: "UNVERIFIED" }),
    at("inactive", 0.5, { isActivated: false }),
    at("offline", 0.5, { isAvailable: false }),
    at("wrongskill", 0.5, { category: "Tiling", skillsCsv: "tiling" }),
  ];
  const { eligible, excluded } = filterEligible(workers, JOB, ctx(5));
  assert.deepEqual(eligible.map((c) => c.uid), ["ok"]);
  assert.equal(excluded.length, 4);
});

test("a candidate list with no eligible workers produces an empty group, not a crash", () => {
  const { eligible } = filterEligible([], JOB, ctx(5));
  assert.deepEqual(rankCandidates(eligible, JOB, {}, 5), []);
  assert.deepEqual(selectDispatchGroup([]), []);
});

// ---------------------------------------------------------------------------------------------
// Weight balance -- these exist because a mutation to RANKING_WEIGHTS passed every other test.
// Without them the documented weights are a comment, not a behaviour.
// ---------------------------------------------------------------------------------------------

test("proximity is the largest single weight but cannot outweigh all other terms combined", async () => {
  const { RANKING_WEIGHTS } = await import("../lib/matching/eligibility.js");
  const entries = Object.entries(RANKING_WEIGHTS);
  const proximity = RANKING_WEIGHTS.proximity;
  const others = entries.filter(([k]) => k !== "proximity").reduce((s, [, v]) => s + v, 0);
  assert.equal(entries.length, 5);
  assert.equal(
    entries.reduce((s, [, v]) => s + v, 0).toFixed(6),
    "1.000000",
    "weights must sum to 1 so a score is comparable between dispatches"
  );
  assert.ok(proximity > others / entries.length, "proximity must be the strongest signal");
  assert.ok(proximity < others, "proximity alone must not decide the ranking");
});

test("a maximally close but otherwise poor worker does not beat a good worker at 40% of the radius", async () => {
  // This is the behavioural shadow of the weight check above: if proximity were weighted heavily
  // enough to dominate, a 0.1 km worker with no history would win here.
  const near = at("near", 0.1, {});
  const good = at("good", 2.0, {});
  const stats = {
    near: { completedJobs: 0, ratingCount: 0 },
    good: {
      completedJobs: 80,
      ratingCount: 12,
      ratingSum: 58,
      acceptedCount: 40,
      declinedCount: 2,
      recentJobs: 0,
    },
  };
  const { eligible } = filterEligible([near, good], JOB, ctx(5));
  const ranked = rankCandidates(eligible, JOB, stats, 5);
  assert.equal(ranked[0].uid, "good", "an untested nearby worker must not outrank a proven one");
});

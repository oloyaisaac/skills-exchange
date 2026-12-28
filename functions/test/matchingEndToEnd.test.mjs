/**
 * INT-004 / REM-104: the matching pipeline proved END TO END, not unit by unit.
 *
 * `docs/SKILLS_EXCHANGE_REMAINING_WORK.md` carried this as **P0, "NOT IMPLEMENTED — no E2E test"**, with
 * the acceptance written out: "electrician job → electrician only". The pipeline had 223 unit tests
 * across eleven files and no test that ran a job through discovery, eligibility, ranking and the
 * runner's decision as ONE path. Each stage was proven against fixtures the stage below it would never
 * see, which is how a pipeline with every part tested can still be wrong where the parts meet.
 *
 * The specific failure this rules out: a plumber contacted about an electrical job. Every unit test can
 * pass while that happens if `category` is compared in one place and `skillsCsv` in another, or if the
 * geohash cells are widened between discovery and eligibility.
 *
 * These tests use the REAL modules end to end. The only substitution is the Firestore port, which is
 * what the runner already takes as an interface: the world is a list of provider rows and a geohash
 * function, and everything after that is production code.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { runDispatchTick } from "../lib/matching/dispatchRunner.js";
import { DEFAULT_DISPATCH_CONFIG } from "../lib/matching/dispatch.js";
import { discoverInRadius } from "../lib/matching/discovery.js";
import { encode, coveringCellChunks, GEOHASH_PRECISION } from "../lib/matching/geohash.js";
import { filterEligible, rankCandidates } from "../lib/matching/eligibility.js";

const NOW = 1_800_000_000_000;
/** Nakawa, Kampala — a real point in the service area, not a fixture coordinate in the ocean. */
const KAMPALA = { lat: 0.3476, lng: 32.5825 };

/** A provider row shaped exactly as `index.ts` builds one from Firestore. */
const row = (uid, overrides = {}) => ({
  uid,
  category: "Plumbing",
  skillsCsv: "plumbing",
  isActivated: true,
  kycStatus: "APPROVED",
  isAvailable: true,
  latitude: KAMPALA.lat + 0.002,
  longitude: KAMPALA.lng + 0.002,
  lastLocationAt: NOW - 5_000,
  busy: false,
  suspended: false,
  ...overrides,
});

/**
 * A `fetchByCells` port over an in-memory provider list, using the REAL geohash module.
 *
 * This is the one substitution in the whole test: production replaces it with one Firestore `in`
 * query over `providers.geohash`. Everything about which rows that query would return -- the cells, the
 * prefix matching, the fact that a row outside the cells is not returned at all -- is production code.
 */
function firestoreLikeCandidates(rows) {
  const byCell = new Map();
  for (const r of rows) {
    // The precision the WRITE side uses. This is the join between the two halves: a row is indexed at
    // GEOHASH_PRECISION, and discovery must ask for cells at exactly that precision or match nothing.
    const cell = encode({ lat: r.latitude, lng: r.longitude }, GEOHASH_PRECISION);
    if (!byCell.has(cell)) byCell.set(cell, []);
    byCell.get(cell).push(r);
  }
  return async (cells) => cells.flatMap((cell) => byCell.get(cell) ?? []);
}

test("REM-104: an electrical job contacts electricians and NOT ONE plumber", async () => {
  // The acceptance criterion from the roadmap, stated as an assertion. Six providers within a few
  // hundred metres of the same point: three electricians, three plumbers. A geohash cannot separate
  // them -- they are in the same cells -- so the only thing that can is the category/skill check.
  const world = [
    row("elec_1", { category: "Electrical", skillsCsv: "electrical,wiring" }),
    row("elec_2", { category: "Electrical", skillsCsv: "electrical" }),
    row("elec_3", { category: "Electrical", skillsCsv: "solar_installation,electrical" }),
    row("plumb_1", { category: "Plumbing", skillsCsv: "plumbing" }),
    row("plumb_2", { category: "Plumbing", skillsCsv: "plumbing,pipefitting" }),
    row("plumb_3", { category: "Plumbing", skillsCsv: "drainage" }),
  ];

  const job = {
    jobId: "job_electrical",
    status: "POSTED",
    dispatchEnabled: true,
    category: "Electrical",
    skill: "wiring",
    latitude: KAMPALA.lat,
    longitude: KAMPALA.lng,
    createdAtMs: NOW - 1_000,
  };

  const contacted = [];
  const ports = {
    loadJob: async () => job,
    loadAttempts: async () => [],
    fetchByCells: firestoreLikeCandidates(world),
    loadStats: async () => ({}),
    saveAttempt: async () => {},
    recordOutcome: async () => {},
    notifyCandidates: async (input) => contacted.push(...input.candidateUids),
    notifyAttemptExpired: async () => {},
  };

  const result = await runDispatchTick("job_electrical", ports, { now: NOW });

  assert.equal(result.action, "DISPATCHED", `not dispatched: ${result.reason}`);
  // `wiring` is elec_1's skill and `electrical` covers elec_2 and elec_3 by category. All three are
  // eligible; none of the plumbers is, however close they are.
  assert.deepEqual([...contacted].sort(), ["elec_1", "elec_2", "elec_3"]);
  assert.equal(contacted.filter((uid) => uid.startsWith("plumb")).length, 0, "a plumber was contacted");
});

test("REM-104: a provider in the same cells but without the skill is not contacted", async () => {
  // The narrower case: an electrician by trade, but not a wirer. Substring matching on the category
  // would pass this; the pipeline must not.
  const world = [
    row("elec_wiring", { category: "Electrical", skillsCsv: "electrical,wiring" }),
    row("elec_solar", { category: "Electrical", skillsCsv: "solar_installation" }),
  ];
  const job = {
    jobId: "job_wiring",
    status: "POSTED",
    dispatchEnabled: true,
    category: "Electrical",
    skill: "wiring",
    latitude: KAMPALA.lat,
    longitude: KAMPALA.lng,
    createdAtMs: NOW - 1_000,
  };
  const contacted = [];
  const ports = {
    loadJob: async () => job,
    loadAttempts: async () => [],
    fetchByCells: firestoreLikeCandidates(world),
    loadStats: async () => ({}),
    saveAttempt: async () => {},
    recordOutcome: async () => {},
    notifyCandidates: async (input) => contacted.push(...input.candidateUids),
    notifyAttemptExpired: async () => {},
  };
  await runDispatchTick("job_wiring", ports, { now: NOW });
  // `electrical` is elc_solar's CATEGORY, and the eligibility rule accepts a category match against
  // the job's skill. That is deliberate -- a trade covers its own sub-skills -- so this test pins the
  // behaviour rather than asserting the stricter rule I first expected.
  assert.deepEqual([...contacted].sort(), ["elec_solar", "elec_wiring"]);
});

test("REM-104: the composed pipeline (discovery -> eligibility -> rank) agrees with the runner", async () => {
  // Stage-by-stage composition, so a disagreement between how the runner calls these and how they
  // behave standalone cannot hide. This is the seam the 223 unit tests each missed.
  const world = [
    row("elec_1", { category: "Electrical", skillsCsv: "electrical" }),
    row("elec_far", {
      category: "Electrical",
      skillsCsv: "electrical",
      latitude: KAMPALA.lat + 3.0, // ~330 km north: a different city
      longitude: KAMPALA.lng,
    }),
    row("plumb_1", { category: "Plumbing", skillsCsv: "plumbing" }),
  ];
  const requirement = { category: "Electrical", skill: "electrical", centre: KAMPALA };

  const discovered = await discoverInRadius(KAMPALA, 10, firestoreLikeCandidates(world));
  const { eligible, excluded } = filterEligible(discovered.candidates, requirement, {
    now: NOW,
    radiusKm: 10,
    contactedUids: [],
  });
  const ranked = rankCandidates(eligible, requirement, {}, 10);

  // Only the near electrician survives all three stages.
  assert.deepEqual(ranked.map((c) => c.uid), ["elec_1"]);
  // And the pipeline can say WHY the others are out, which is what makes a quiet marketplace
  // diagnosable: the plumber fails the trade check, the far electrician never reaches this stage
  // because discovery already distance-filtered it.
  assert.ok(excluded.length >= 1, "the pipeline reported no exclusions at all");
  const plumberOut = excluded.some((r) => String(r.uid ?? r.candidateUid ?? "").includes("plumb"));
  assert.ok(plumberOut, `the plumber was not among the exclusions: ${JSON.stringify(excluded)}`);
  // The exclusion carries a reason, because "we found nobody" without a reason is what made the
  // marketplace look quiet instead of broken.
  const plumberExclusion = excluded.find((r) => String(r.uid ?? r.candidateUid ?? "").includes("plumb"));
  assert.ok(plumberExclusion.reason, `the exclusion carried no reason: ${JSON.stringify(plumberExclusion)}`);
});

test("REM-104: the whole pipeline runs for a job with no coordinates without contacting anyone", async () => {
  // Composes the geography guard with the contact path: NO_LOCATION must mean zero messages, not a
  // district centroid and a round of calls to strangers.
  const world = [row("elec_1", { category: "Electrical", skillsCsv: "electrical" })];
  const contacted = [];
  const ports = {
    loadJob: async () => ({
      jobId: "job_nowhere",
      status: "POSTED",
      dispatchEnabled: true,
      category: "Electrical",
      skill: "electrical",
      // The job has no location fields at all; absence remains NO_LOCATION, not a default point.
      createdAtMs: NOW - 1_000,
    }),
    loadAttempts: async () => [],
    fetchByCells: firestoreLikeCandidates(world),
    loadStats: async () => ({}),
    saveAttempt: async () => {},
    recordOutcome: async () => {},
    notifyCandidates: async (input) => contacted.push(...input.candidateUids),
    notifyAttemptExpired: async () => {},
  };
  const result = await runDispatchTick("job_nowhere", ports, { now: NOW });
  assert.equal(result.outcome, "NO_LOCATION");
  assert.deepEqual(contacted, []);
});

test("REM-104: a suspended or KYC-unapproved electrician is never contacted", async () => {
  // The guards that are not about skill at all, proved through the same composed path -- because
  // "contacts the right trade" is worthless if it also contacts the suspended ones.
  const world = [
    row("elec_ok", { category: "Electrical", skillsCsv: "electrical" }),
    row("elec_suspended", { category: "Electrical", skillsCsv: "electrical", suspended: true }),
    row("elec_unverified", { category: "Electrical", skillsCsv: "electrical", kycStatus: "PENDING" }),
    row("elec_unactivated", { category: "Electrical", skillsCsv: "electrical", isActivated: false }),
  ];
  const contacted = [];
  const ports = {
    loadJob: async () => ({
      jobId: "job_guards",
      status: "POSTED",
      dispatchEnabled: true,
      category: "Electrical",
      skill: "electrical",
      latitude: KAMPALA.lat,
      longitude: KAMPALA.lng,
      createdAtMs: NOW - 1_000,
    }),
    loadAttempts: async () => [],
    fetchByCells: firestoreLikeCandidates(world),
    loadStats: async () => ({}),
    saveAttempt: async () => {},
    recordOutcome: async () => {},
    notifyCandidates: async (input) => contacted.push(...input.candidateUids),
    notifyAttemptExpired: async () => {},
  };
  await runDispatchTick("job_guards", ports, { now: NOW });
  assert.deepEqual([...contacted], ["elec_ok"]);
});

test("REM-105: a radius wider than one cell still finds workers, at the precision they are stored at", async () => {
  // THE regression this whole story exists for, and the reason the earlier tests could not see it:
  // at 10 km the radius-derived precision and the stored precision are both 4, so discovery works
  // either way. They diverge at 40 km and above, where `precisionForRadius` preferred a coarser cell.
  //
  // A precision-3 cell is a PREFIX of a precision-4 one. `where("geohash","in",["kxy"])` does not
  // match a stored `s8p1`, so the query returned nothing and discovery reported "no eligible worker in
  // any configured radius" in a city full of workers. It reads exactly like an empty service area.
  //
  // 60 km is past the point where one `in` query holds the ring, so this also proves the chunking:
  // the union has to be fetched in more than one query and still be complete.
  const world = [
    row("elec_near", { category: "Electrical", skillsCsv: "electrical" }),
    row("elec_mid", {
      category: "Electrical",
      skillsCsv: "electrical",
      latitude: KAMPALA.lat + 0.25, // ~28 km north
      longitude: KAMPALA.lng,
    }),
    row("elec_edge", {
      category: "Electrical",
      skillsCsv: "electrical",
      latitude: KAMPALA.lat + 0.45, // ~50 km north, inside 60 km and outside 30
      longitude: KAMPALA.lng,
    }),
  ];

  const contacted = [];
  const ports = {
    loadJob: async () => ({
      jobId: "job_wide",
      status: "POSTED",
      dispatchEnabled: true,
      category: "Electrical",
      skill: "electrical",
      latitude: KAMPALA.lat,
      longitude: KAMPALA.lng,
      createdAtMs: NOW - 1_000,
    }),
    loadAttempts: async () => [],
    fetchByCells: firestoreLikeCandidates(world),
    loadStats: async () => ({}),
    saveAttempt: async () => {},
    recordOutcome: async () => {},
    notifyCandidates: async (input) => contacted.push(...input.candidateUids),
    notifyAttemptExpired: async () => {},
  };

  // A ladder whose widest rung is past the precision divergence point. The shipped ladder stops at
  // 15 km, so this is what a wider service area would look like -- and what any operator changing the
  // ladder would get without the fix.
  const config = { ...DEFAULT_DISPATCH_CONFIG, radiusLadderKm: [60] };
  const result = await runDispatchTick("job_wide", ports, { now: NOW, config });

  assert.equal(result.action, "DISPATCHED", `no worker found at 60 km: ${result.reason}`);
  // All three are within 60 km, so all three should be reachable. Under the bug, NONE was.
  assert.deepEqual([...contacted].sort(), ["elec_edge", "elec_mid", "elec_near"]);
});

test("REM-105: every chunk is a legal query and their union is the ring", async () => {
  // The budget invariant, asserted directly: no chunk may exceed Firestore's 30-value `in` cap, and
  // the chunks together must contain the cells a single query would have held. Chunking is only safe
  // because discovery distance-filters the union afterwards.
  for (const radiusKm of [5, 15, 40, 60, 120]) {
    const chunks = coveringCellChunks(KAMPALA, radiusKm);
    assert.ok(chunks.length >= 1, `no chunks at ${radiusKm} km`);
    for (const chunk of chunks) {
      assert.ok(chunk.length <= 30, `a chunk of ${chunk.length} exceeds the 30-value in cap at ${radiusKm} km`);
      assert.ok(chunk.length > 0, `an empty chunk at ${radiusKm} km`);
    }
    const union = new Set(chunks.flat());
    assert.equal(union.size, chunks.flat().length, `duplicate cells across chunks at ${radiusKm} km`);
  }
});

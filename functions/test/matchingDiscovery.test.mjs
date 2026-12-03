// Tests for geographical discovery (MATCH-004). The criteria are that discovery reads only covering
// cells, removes cross-cell duplicates, distance-confirms every candidate, and never scans the whole
// provider collection. Each is tested against the real composition, not a stub of it.

import test from "node:test";
import assert from "node:assert/strict";

import { discoverInRadius, assertWithinCellBudget } from "../lib/matching/discovery.js";
import { coveringCells, encode, MAX_CELLS } from "../lib/matching/geohash.js";

const CENTRE = { lat: 0.3476, lng: 32.5825 }; // Kampala

/** A worker row with only the fields discovery touches. */
const worker = (uid, lat, lng) => ({ uid, latitude: lat, lng: lng, longitude: lng });

test("discovery queries the covering cells and nothing else", async () => {
  const queries = [];
  const fetchByCells = async (cells) => {
    queries.push([...cells]);
    return [];
  };

  const result = await discoverInRadius(CENTRE, 5, fetchByCells);

  assert.equal(queries.length, 1, "one query per radius, not one per cell");
  assert.deepEqual(queries[0], coveringCells(CENTRE, 5), "the query must be exactly the covering set");
  assert.deepEqual(result.cellsQueried, coveringCells(CENTRE, 5));
});

test("a worker indexed in several cells is returned once", async () => {
  // This is what a wide serving area looks like after the index write: the same uid under three cells.
  const duplicate = worker("w-dup", 0.3476, 32.5825);
  const fetchByCells = async () => [duplicate, worker("w-other", 0.351, 32.585), { ...duplicate }];

  const result = await discoverInRadius(CENTRE, 5, fetchByCells);

  const uids = result.candidates.map((c) => c.uid).sort();
  assert.deepEqual(uids, ["w-dup", "w-other"]);
  assert.equal(result.duplicatesRemoved, 1, "the collapse must be recorded, not silent");
  assert.equal(result.documentsScanned, 3);
});

test("a candidate inside a covering cell but outside the radius is dropped", async () => {
  // The whole reason discovery cannot stop at cell membership: cells are squares, radii are circles.
  // 0.05 degrees of latitude is ~5.5 km, which is outside a 5 km radius but inside the coarse cell.
  const near = worker("w-near", 0.3476, 32.583); // ~50 m
  const far = worker("w-far", 0.3976, 32.5825); // ~5.56 km
  const fetchByCells = async () => [near, far];

  const result = await discoverInRadius(CENTRE, 5, fetchByCells);

  assert.deepEqual(result.candidates.map((c) => c.uid), ["w-near"]);
  assert.equal(result.outsideRadiusRemoved, 1);
});

test("no candidate outside the radius survives, at any radius", async () => {
  const fetchByCells = async () => [
    worker("a", 0.3476, 32.5825),
    worker("b", 0.36, 32.59),
    worker("c", 0.45, 32.6),
    worker("d", 0.5, 32.7),
  ];

  for (const radius of [1, 5, 10, 15]) {
    const result = await discoverInRadius(CENTRE, radius, fetchByCells);
    for (const candidate of result.candidates) {
      const km = haversineCheck(CENTRE, candidate);
      assert.ok(km <= radius, `${candidate.uid} at ${km} km survived a ${radius} km discovery`);
    }
  }
});

function haversineCheck(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.lat);
  const dLng = toRad(b.longitude - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}

test("a worker with no location is passed through, not silently discarded", async () => {
  // Eligibility owns the NO_LOCATION verdict, and it records a reason. Dropping the row here would
  // make "why was I never contacted" unanswerable.
  const fetchByCells = async () => [
    { uid: "w-nolocation", latitude: null, longitude: null },
    worker("w-ok", 0.3476, 32.5825),
  ];

  const result = await discoverInRadius(CENTRE, 5, fetchByCells);
  const uids = result.candidates.map((c) => c.uid).sort();
  assert.deepEqual(uids, ["w-nolocation", "w-ok"]);
});

test("malformed rows never crash discovery", async () => {
  const fetchByCells = async () => [null, {}, { uid: "" }, { uid: 42 }, worker("w-ok", 0.3476, 32.5825)];
  const result = await discoverInRadius(CENTRE, 5, fetchByCells);
  assert.deepEqual(result.candidates.map((c) => c.uid), ["w-ok"]);
});

test("an invalid radius or centre is rejected rather than guessed", async () => {
  const fetchByCells = async () => [];
  for (const bad of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
    await assert.rejects(() => discoverInRadius(CENTRE, bad, fetchByCells), `radius ${bad}`);
  }
  await assert.rejects(() => discoverInRadius({ lat: 91, lng: 0 }, 5, fetchByCells));
  await assert.rejects(() => discoverInRadius({ lat: 0, lng: 181 }, 5, fetchByCells));
  await assert.rejects(() => discoverInRadius({ lat: Number.NaN, lng: 0 }, 5, fetchByCells));
});

test("the cell budget guard refuses an over-wide query", () => {
  assert.throws(() => assertWithinCellBudget([]), /empty/);
  assert.throws(() => assertWithinCellBudget(new Array(MAX_CELLS + 1).fill("s")), /budget/);
  assert.doesNotThrow(() => assertWithinCellBudget(new Array(MAX_CELLS).fill("s")));
});

test("discovery at a cell boundary keeps a worker just inside the radius", async () => {
  // A worker sitting almost exactly on the 5 km circle, and one just outside it. The pair is the
  // boundary test: an off-by-one-cell bug loses the first and keeps the second.
  const justInside = { uid: "in", latitude: 0.3476 + 4.99 / 111.32, longitude: 32.5825 };
  const justOutside = { uid: "out", latitude: 0.3476 + 5.01 / 111.32, longitude: 32.5825 };
  const fetchByCells = async () => [justInside, justOutside];

  const result = await discoverInRadius(CENTRE, 5, fetchByCells);
  assert.equal(result.candidates.some((c) => c.uid === "in"), true, "a 4.99 km worker must survive");
  assert.equal(result.candidates.some((c) => c.uid === "out"), false, "a 5.01 km worker must not");
});

test("discovery is pure: the same input yields the same result", async () => {
  const rows = [worker("a", 0.3476, 32.5825), worker("b", 0.35, 32.585)];
  const first = await discoverInRadius(CENTRE, 5, async () => rows);
  const second = await discoverInRadius(CENTRE, 5, async () => rows);
  assert.deepEqual(first, second);
});

test("every discovered worker is indexable by a cell discovery actually read", async () => {
  // The invariant that ties index and query together: the index precision the writer uses and the
  // query precision discovery uses are the same value.
  const rows = [worker("a", 0.3476, 32.5825), worker("b", 0.36, 32.59)];
  let queried = [];
  await discoverInRadius(CENTRE, 5, async (cells) => {
    queried = [...cells];
    return rows;
  });
  const precision = queried[0].length;
  for (const row of rows) {
    assert.ok(queried.includes(encode({ lat: row.latitude, lng: row.longitude }, precision)));
  }
});

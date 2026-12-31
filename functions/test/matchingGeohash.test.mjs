// Tests for the hand-rolled geohash (MATCH-004). No dependency: the values below are the published
// reference vectors and a sampled coverage proof, so the implementation is pinned to the standard
// rather than to itself.

import test from "node:test";
import assert from "node:assert/strict";

import {
  encode,
  decodeCell,
  haversineKm,
  cellNeighbours,
  precisionForRadius,
  cellExtentKm,
  coveringCells,
  MAX_CELLS,
} from "../lib/matching/geohash.js";

const close = (actual, expected, tolerance, message) => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message}: expected ${actual} to be within ${tolerance} of ${expected}`
  );
};

/** Deterministic pseudo-random source, so a failure is always reproducible. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CENTRES = [
  ["Kampala", 0.3476, 32.5825],
  ["Nairobi", -1.2921, 36.8219],
  ["London", 51.5074, -0.1278],
  ["Reykjavik", 64.1466, -21.9426],
  ["Sydney", -33.8688, 151.2093],
  ["Quito", -0.1807, -78.4678],
];

test("encode matches the published reference vectors", () => {
  // These strings appear in the geohash specification and in every reference implementation.
  assert.equal(encode({ lat: 57.64911, lng: 10.40744 }, 11), "u4pruydqqvj");
  assert.equal(encode({ lat: 57.64911, lng: 10.40744 }, 7), "u4pruyd");
  assert.equal(encode({ lat: 42.6, lng: -5.6 }, 5), "ezs42");
  assert.equal(encode({ lat: 0, lng: 0 }, 5), "s0000");
  assert.equal(encode({ lat: -25.382708, lng: -49.265506 }, 7), "6gkzwgj");
});

test("encode rejects impossible coordinates instead of coercing them", () => {
  assert.throws(() => encode({ lat: 91, lng: 0 }));
  assert.throws(() => encode({ lat: 0, lng: 181 }));
  assert.throws(() => encode({ lat: Number.NaN, lng: 0 }));
});

test("decodeCell returns the box that contains the encoded point", () => {
  const point = { lat: 0.3476, lng: 32.5825 };
  const box = decodeCell(encode(point, 7));
  assert.ok(box.minLat <= point.lat && point.lat <= box.maxLat, "latitude must be inside the cell");
  assert.ok(box.minLng <= point.lng && point.lng <= box.maxLng, "longitude must be inside the cell");
});

test("round trip error shrinks as precision grows", () => {
  const point = { lat: 0.3476, lng: 32.5825 };
  const errors = [4, 5, 6, 7].map((precision) => {
    const box = decodeCell(encode(point, precision));
    return haversineKm(point, {
      lat: (box.minLat + box.maxLat) / 2,
      lng: (box.minLng + box.maxLng) / 2,
    });
  });
  for (let i = 1; i < errors.length; i += 1) {
    assert.ok(errors[i] < errors[i - 1], `precision ${i + 4} must be more precise than ${i + 3}`);
  }
  // A precision-7 cell is roughly 150 m on a side, so its centre is at most ~80 m away.
  assert.ok(errors[3] < 0.1, `precision 7 error was ${errors[3]} km`);
});

test("haversine matches a known inter-city distance", () => {
  // Kampala to Entebbe is ~34-35 km by air. A geodesic function that returns something wildly
  // different is broken, and every radius decision built on it is broken with it.
  const km = haversineKm({ lat: 0.3476, lng: 32.5825 }, { lat: 0.0512, lng: 32.4637 });
  close(km, 35.5, 1.0, "Kampala to Entebbe");
});

test("haversine is symmetric and zero at a point", () => {
  const a = { lat: 0.3476, lng: 32.5825 };
  const b = { lat: -1.2921, lng: 36.8219 };
  assert.equal(haversineKm(a, a), 0);
  close(haversineKm(a, b), haversineKm(b, a), 1e-9, "symmetry");
});

test("cellNeighbours returns the cell plus its eight neighbours", () => {
  const cell = encode({ lat: 0.3476, lng: 32.5825 }, 6);
  const neighbours = cellNeighbours(cell);
  // Nine, not eight: the centre is included so callers can use one set without special-casing it.
  assert.equal(neighbours.length, 9, "cell plus its eight neighbours");
  assert.equal(new Set(neighbours).size, 9, "neighbours must be distinct");
  assert.ok(neighbours.includes(cell), "the cell itself is part of the ring");
  for (const neighbour of neighbours) {
    assert.equal(neighbour.length, cell.length, "neighbours must share the precision");
  }
});

test("precisionForRadius uses the coarsest grid that fits the query budget", () => {
  // Coarser is cheaper but leaks more candidates; the budget is the binding constraint.
  for (const radius of [1, 5, 10, 15]) {
    const precision = precisionForRadius(radius);
    assert.ok(Number.isInteger(precision) && precision >= 3 && precision <= 7, `r=${radius}`);
    assert.ok(cellExtentKm(precision) >= radius * 0.3, `r=${radius}: precision ${precision} too fine`);
  }
});

test("coveringCells stays inside the Firestore `in` budget at every supported radius", () => {
  for (const radius of [1, 2, 5, 10, 15]) {
    const cells = coveringCells({ lat: 0.3476, lng: 32.5825 }, radius);
    assert.ok(cells.length > 0, `r=${radius} produced no cells`);
    assert.ok(cells.length <= MAX_CELLS, `r=${radius} produced ${cells.length} cells`);
    assert.equal(new Set(cells).size, cells.length, `r=${radius} produced duplicate cells`);
  }
});

test("coveringCells actually covers the disc — 90,000 sampled points, six centres", () => {
  // The decisive test. Cell-size reasoning produced rings that missed 45% of in-radius points, so
  // coverage is established by sampling, not by argument.
  const random = mulberry32(20261124);
  let sampled = 0;
  let missed = 0;

  for (const [, centreLat, centreLng] of CENTRES) {
    const centre = { lat: centreLat, lng: centreLng };
    for (const radius of [1, 2, 5, 10, 15]) {
      const cells = new Set(coveringCells(centre, radius));
      for (let i = 0; i < 3000; i += 1) {
        // Uniform over the disc: sqrt keeps the density even instead of clustering at the centre.
        const bearing = random() * 2 * Math.PI;
        const distance = Math.sqrt(random()) * radius;
        const dLat = (distance / 111.32) * Math.cos(bearing);
        const dLng =
          (distance / (111.32 * Math.cos((centreLat * Math.PI) / 180))) * Math.sin(bearing);
        const point = { lat: centreLat + dLat, lng: centreLng + dLng };

        sampled += 1;
        assert.ok(
          haversineKm(centre, point) <= radius * 1.02,
          "sampling produced a point outside the radius — the test itself is wrong"
        );

        const precision = precisionForRadius(radius);
        if (!cells.has(encode(point, precision))) missed += 1;
      }
    }
  }

  assert.equal(missed, 0, `${missed} of ${sampled} in-radius points fell outside the covering set`);
  assert.equal(sampled, 90000);
});

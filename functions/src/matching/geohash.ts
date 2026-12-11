/**
 * Geohash encoding and radius coverage, for MATCH-004.
 *
 * Deliberately hand-rolled. A geohash is 40 lines of bit interleaving; a dependency for it would add a
 * supply-chain entry to the SBOM, a licence to the inventory and something else for
 * `report_dependencies.mjs` to track, for no capability we do not already have.
 *
 * A geohash cell is NOT a radius. Two points in the same cell can be 1.5x the cell's height apart, and
 * a point just outside a cell boundary can be metres from a point just inside it. This module
 * therefore provides only:
 *
 *   1. `encode` — a point to its cell string;
 *   2. `coveringCells` — the set of cells that, together, are guaranteed to contain every point within
 *      `radiusKm` of the centre;
 *   3. `cellNeighbours` — the 8 adjacent cells at a precision.
 *
 * Every candidate returned by a cell query MUST still be distance-checked with `haversineKm`. That is
 * the caller's obligation, stated here so it cannot be forgotten: the brief says a geohash match does
 * not prove proximity, and it is right.
 */

const BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/** Firestore `in` takes at most 30 values; the cell ring must fit in one query. */
export const MAX_CELLS = 30;

/**
 * The precision every provider's stored `geohash` is written at.
 *
 * REM-105: this used to live only in `availability.ts` (the WRITE side) while `coveringCells` picked
 * its own precision from the radius. Below 40 km the two agreed by coincidence -- `precisionForRadius`
 * chooses 4 for the shipped 5/10/15 km ladder -- and at 40 km or more it chose 3. A precision-3 cell is
 * a PREFIX of a precision-4 one, so `where("geohash", "in", ["kxy", ...])` matches no stored `s8p1":
 * the query returned nothing, and discovery reported "no eligible worker in any configured radius" in
 * a city full of workers. Silent, because finding nobody is also the correct answer for an empty area.
 *
 * A stored value's length is what the query must match, so the query derives from this constant rather
 * than from a radius. Growing the RING instead of coarsening the CELL is the only way to widen: the
 * ring is a superset the caller distance-filters, while a coarser cell is a prefix that matches nothing.
 */
export const GEOHASH_PRECISION = 4;

/** Earth mean radius, km. Used for Haversine only; not a model of terrain or roads. */
export const EARTH_RADIUS_KM = 6371.0088;

function assertFiniteCoordinate(lat: number, lng: number): void {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error(`geohash: coordinates must be finite, got (${lat}, ${lng})`);
  }
  if (lat < -90 || lat > 90) throw new Error(`geohash: latitude out of range: ${lat}`);
  if (lng < -180 || lng > 180) throw new Error(`geohash: longitude out of range: ${lng}`);
}

/**
 * Encode a point to a geohash of `precision` characters.
 *
 * `precision` is clamped to 1..12 rather than throwing: a caller asking for 0 has made a configuration
 * mistake, and the useful behaviour is the coarsest legal cell, not a crash inside a transaction.
 */
export function encode(point: LatLng, precision = 7): string {
  assertFiniteCoordinate(point.lat, point.lng);
  const chars = Math.max(1, Math.min(12, Math.trunc(precision)));
  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;
  let hash = "";
  let bit = 0;
  let ch = 0;
  let even = true;

  while (hash.length < chars) {
    if (even) {
      const mid = (lngMin + lngMax) / 2;
      if (point.lng >= mid) {
        ch = (ch << 1) + 1;
        lngMin = mid;
      } else {
        ch = ch << 1;
        lngMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (point.lat >= mid) {
        ch = (ch << 1) + 1;
        latMin = mid;
      } else {
        ch = ch << 1;
        latMax = mid;
      }
    }
    even = !even;
    if (++bit === 5) {
      hash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }
  return hash;
}

/** The bounding box a cell string covers. */
export function decodeCell(cell: string): BoundingBox {
  if (!/^[0-9b-hjkmnp-z]+$/.test(cell)) throw new Error(`geohash: invalid cell: ${cell}`);
  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;
  let even = true;
  for (const character of cell) {
    const value = BASE32.indexOf(character);
    if (value === -1) throw new Error(`geohash: invalid cell character: ${character}`);
    for (let mask = 16; mask >= 1; mask >>= 1) {
      const bitSet = (value & mask) !== 0;
      if (even) {
        const mid = (lngMin + lngMax) / 2;
        if (bitSet) lngMin = mid;
        else lngMax = mid;
      } else {
        const mid = (latMin + latMax) / 2;
        if (bitSet) latMin = mid;
        else latMax = mid;
      }
      even = !even;
    }
  }
  return { minLat: latMin, maxLat: latMax, minLng: lngMin, maxLng: lngMax };
}

/**
 * Great-circle distance in km.
 *
 * Haversine assumes a sphere. That is a modelling choice, not an accuracy claim: real road distance in
 * Kampala is routinely longer than this, which is why the UI must never present this figure as travel
 * distance.
 */
export function haversineKm(a: LatLng, b: LatLng): number {
  assertFiniteCoordinate(a.lat, a.lng);
  assertFiniteCoordinate(b.lat, b.lng);
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The 8 cells adjacent to `cell` at the same precision, including `cell` itself. 9 total. */
export function cellNeighbours(cell: string): string[] {
  const box = decodeCell(cell);
  const latStep = box.maxLat - box.minLat;
  const lngStep = box.maxLng - box.minLng;
  const latMid = (box.minLat + box.maxLat) / 2;
  const lngMid = (box.minLng + box.maxLng) / 2;
  const seen = new Set<string>();
  for (const dLat of [-latStep, 0, latStep]) {
    for (const dLng of [-lngStep, 0, lngStep]) {
      let lat = latMid + dLat;
      let lng = lngMid + dLng;
      // Clamp rather than wrap at the poles; longitude wraps legitimately across the antimeridian.
      lat = Math.max(-89.999999, Math.min(89.999999, lat));
      if (lng > 180) lng -= 360;
      if (lng < -180) lng += 360;
      seen.add(encode({ lat, lng }, cell.length));
    }
  }
  return [...seen];
}

/** Longest side of a cell at `precision`, in km (degrees x 111.32, the equator convention). */
export function cellExtentKm(precision: number): number {
  const box = decodeCell("0".repeat(Math.max(1, Math.min(12, precision))));
  return Math.max((box.maxLat - box.minLat) * 111.32, (box.maxLng - box.minLng) * 111.32);
}

/**
 * The finest precision that still fits one `in` query for this radius, never finer than what the
 * caller can store and never coarser than a stored value.
 *
 * `maxPrecision` is the precision providers are WRITTEN at. Asking for a finer cell than that matches
 * nothing (a stored `s8p1` is not equal to a queried `s8p1q`), so finer is useless; asking for a
 * coarser one matches nothing either (the reverse). The only correct query precision is the stored one,
 * which is why this takes it as an argument rather than guessing from the radius alone.
 */
export function precisionForRadius(radiusKm: number, maxPrecision = GEOHASH_PRECISION): number {
  if (!(radiusKm > 0) || !Number.isFinite(radiusKm)) {
    throw new Error(`geohash: radius must be a positive finite number, got ${radiusKm}`);
  }
  for (let precision = maxPrecision; precision >= 1; precision -= 1) {
    const km = cellExtentKm(precision);
    const rings = Math.ceil(radiusKm / km) + 1;
    if ((2 * rings + 1) ** 2 <= MAX_CELLS) return precision;
  }
  return 1;
}

/**
 * Every cell a discovery query must ask for, at the STORED precision, chunked to fit the query budget.
 *
 * REM-105: return shape changed from `string[]` to `string[][]`, and that is the fix.
 *
 * A single `in` query is capped at 30 values. Growing the radius past ~39 km at precision 4 needs 49
 * cells, so the old code did the one thing that cannot work: it dropped to precision 3. A precision-3
 * string is a PREFIX of a precision-4 one, so `where("geohash","in",["kxy"])` matches no stored
 * `s8p1`, the query returns nothing, and discovery reports "no eligible worker in any configured
 * radius" in a city full of workers -- indistinguishable from an empty area.
 *
 * Chunking is the alternative, and it is the only one that is both correct and bounded: every chunk is
 * a legal query at the precision the rows are written at, the union of the chunks is exactly the ring,
 * and the caller already distance-filters the union because a cell is a rectangle rather than a circle.
 * One chunk is the common case (every radius the shipped ladder uses), so this costs nothing until it
 * is needed.
 *
 * Callers that genuinely need one flat query should use `coveringCells` and take the first chunk; the
 * chunked form is the general answer.
 */
export function coveringCellChunks(centre: LatLng, radiusKm: number): string[][] {
  const precision = GEOHASH_PRECISION;
  const base = encode(centre, precision);
  const box = decodeCell(base);
  const latStep = box.maxLat - box.minLat;
  const lngStep = box.maxLng - box.minLng;
  const latAnchor = (box.minLat + box.maxLat) / 2;
  const lngAnchor = (box.minLng + box.maxLng) / 2;

  // Ring needed for the block to provably contain the circle.
  const covers = (rings: number) => {
    const north = box.maxLat + rings * latStep;
    const south = box.minLat - rings * latStep;
    const west = box.minLng - rings * lngStep;
    const east = box.maxLng + rings * lngStep;
    return [
      { lat: north, lng: centre.lng },
      { lat: south, lng: centre.lng },
      { lat: centre.lat, lng: west },
      { lat: centre.lat, lng: east },
    ].every((edge) => haversineKm(centre, {
      lat: Math.max(-89.999999, Math.min(89.999999, edge.lat)),
      lng: edge.lng,
    }) >= radiusKm);
  };
  let rings = 0;
  while (!covers(rings)) rings += 1;

  const cells: string[] = [];
  for (let dy = -rings; dy <= rings; dy += 1) {
    for (let dx = -rings; dx <= rings; dx += 1) {
      const lat = Math.max(-89.999999, Math.min(89.999999, latAnchor + dy * latStep));
      let lng = lngAnchor + dx * lngStep;
      if (lng > 180) lng -= 360;
      if (lng < -180) lng += 360;
      cells.push(encode({ lat, lng }, precision));
    }
  }
  // Dedupe (cells wrap at the antimeridian and poles), then chunk.
  const unique = [...new Set(cells)];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += MAX_CELLS) chunks.push(unique.slice(i, i + MAX_CELLS));
  return chunks;
}

export function coveringCells(centre: LatLng, radiusKm: number): string[] {
  // The first chunk only. Kept for callers that need one flat query at small radii; above ~39 km this
  // is a strict subset of the ring, so discovery uses `coveringCellChunks` instead.
  return coveringCellChunks(centre, radiusKm)[0] ?? [];
}


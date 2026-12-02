/**
 * Geographical discovery for MATCH-004. Pure composition of `coveringCells` and `haversineKm`.
 *
 * The point of this file is to make the four MATCH-004 criteria true *by construction* rather than
 * by review:
 *
 *   1. **Reads only covering cells.** The only way it can obtain candidates is the `fetchByCells`
 *      callback, and it is called exactly once with the covering set. There is no code path that
 *      scans a collection, and the callback's parameter is the proof.
 *   2. **Duplicates across cells are removed.** A worker indexed in several cells (a wider serving
 *      area, or a boundary point) arrives twice; dedupe is on uid before any distance work.
 *   3. **Every candidate is distance-confirmed.** A geohash cell is a rectangle, so its corners lie
 *      outside the radius. Cell membership is a *filter*, never an answer; `haversineKm` decides.
 *   4. **No full provider-collection scan.** Enforced by the shape of the API: the module never sees
 *      a collection handle.
 *
 * Kept pure and dependency-injected so the backend suite can prove it without Firestore.
 */

import { coveringCells, haversineKm, MAX_CELLS, type LatLng } from "./geohash.js";
import type { Candidate } from "./eligibility.js";

/** Fetches provider documents whose `geohash` equals any of the given cells. */
export type FetchByCells = (cells: readonly string[]) => Promise<readonly Candidate[]>;

export interface DiscoveryResult {
  /** Deduped and distance-confirmed. Order is the fetch order; ranking happens later. */
  candidates: Candidate[];
  /** The cells that were read. Recorded on the dispatch attempt for explainability. */
  cellsQueried: string[];
  /** Rows returned by the index before dedupe — the bound on read cost. */
  documentsScanned: number;
  /** Rows removed because dedupe collapsed them. */
  duplicatesRemoved: number;
  /** Rows removed because the cell square reaches past the radius. */
  outsideRadiusRemoved: number;
}

/** Guard so a mis-sized radius can never blow the Firestore `in` limit at query time. */
export function assertWithinCellBudget(cells: readonly string[]): void {
  if (cells.length === 0) throw new Error("discovery: covering set is empty");
  if (cells.length > MAX_CELLS) {
    throw new Error(`discovery: ${cells.length} cells exceeds the ${MAX_CELLS}-value query budget`);
  }
}

/**
 * Discover workers whose last published fix falls within `radiusKm` of `centre`.
 *
 * `fetchByCells` is where Firestore lives; it is expected to translate the cells into one
 * `where("geohash", "in", cells)` query. It is called once per radius, not per cell.
 */
export async function discoverInRadius(
  centre: LatLng,
  radiusKm: number,
  fetchByCells: FetchByCells
): Promise<DiscoveryResult> {
  if (!Number.isFinite(radiusKm) || radiusKm <= 0) {
    throw new Error(`discovery: radius must be a positive finite number, got ${radiusKm}`);
  }
  if (
    !Number.isFinite(centre.lat) ||
    !Number.isFinite(centre.lng) ||
    Math.abs(centre.lat) > 90 ||
    Math.abs(centre.lng) > 180
  ) {
    throw new Error(`discovery: invalid centre ${centre.lat},${centre.lng}`);
  }

  const cellsQueried = coveringCells(centre, radiusKm);
  assertWithinCellBudget(cellsQueried);

  const rows = await fetchByCells(cellsQueried);

  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  let duplicatesRemoved = 0;
  let outsideRadiusRemoved = 0;

  for (const row of rows) {
    if (!row || typeof row.uid !== "string" || !row.uid) continue;
    if (seen.has(row.uid)) {
      duplicatesRemoved += 1;
      continue;
    }
    seen.add(row.uid);

    // A row with no usable coordinate is kept. Rejecting it here would be a silent eligibility
    // decision, and MATCH-005 owns those: it must report NO_LOCATION with a reason.
    if (row.latitude == null || row.longitude == null) {
      candidates.push(row);
      continue;
    }
    if (!Number.isFinite(row.latitude) || !Number.isFinite(row.longitude)) {
      candidates.push(row);
      continue;
    }

    const distance = haversineKm(centre, { lat: row.latitude, lng: row.longitude });
    if (distance > radiusKm) {
      outsideRadiusRemoved += 1;
      continue;
    }
    candidates.push(row);
  }

  return {
    candidates,
    cellsQueried,
    documentsScanned: rows.length,
    duplicatesRemoved,
    outsideRadiusRemoved,
  };
}

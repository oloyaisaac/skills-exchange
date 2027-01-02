// PHASE 2 / brief §9: location and GPS privacy.
//
// The repository already has geohash matching (`matching/geohash.ts`) and a `NO_LOCATION` /
// `STALE_LOCATION` eligibility reason, so distance is computed. What did not exist is any rule about
// *who may see a location*. That is the risk the brief is pointing at: a matching engine that knows
// where every worker is, and a client document that carries an address, is one careless field away
// from publishing a provider's home.
//
// Pure core. Four rules, each written to prevent a specific, common disclosure:
//
//   1. **A provider's precise position is never visible to a client except while a job binds them.**
//      Not "usually", not "unless flagged": `maySeeExactLocation` returns false by default and every
//      true branch names a job relationship that must exist.
//   2. **A home address is never a public field.** `publicProviderCard` is an allow-list projection,
//      so a new field added to the profile document does not automatically become public. Allow-list,
//      never deny-list: a deny-list silently leaks every field added after it was written.
//   3. **Approximate is labelled approximate.** §9: "Do not claim exact distances when only
//      approximate location data is available." So a rounded result carries `precision: "approximate"`
//      and callers cannot render it as if it were exact.
//   4. **Stale coordinates do not silently pass as current** — they are reported as stale with an age,
//      and §9's rule that GPS must not be the sole basis for denial is enforced by `distanceVerdict`
//      returning `UNKNOWN` rather than `TOO_FAR` when it cannot know.

/** How precise a coordinate is, from the device's own report. Coarse by design. */
export type LocationPrecision = "exact" | "approximate" | "unknown";

export interface Coordinate {
  latitude: number;
  longitude: number;
  /** Epoch ms the fix was taken, not when it was uploaded. */
  capturedAt: number;
  precision: LocationPrecision;
}

export interface ViewerContext {
  viewerUid: string;
  /** Jobs binding the viewer and the subject, if any. */
  job?: {
    jobRef: string;
    clientUid: string;
    providerUid: string;
    status: string;
    /** Set once the provider has been engaged for the visit. */
    providerEnRoute?: boolean;
  };
  isAdmin?: boolean;
  /** The purpose reference an administrator must supply (see adminRoles.canAccessEvidence). */
  adminPurposeRef?: string;
}

/** Statuses during which the two parties are physically coordinating. */
/**
 * The job states in which the two parties are coordinating a visit, and a precise position may be
 * shared between them.
 *
 * The list was `WORKER_SELECTED, ACCEPTED, IN_PROGRESS, WORK_COMPLETED` -- which omits the two states
 * that exist *for* coordination. `WorkerJobStatus` in the client has thirteen values including
 * `WORKER_EN_ROUTE` and `ARRIVED`; neither appeared here, so the moment a worker sets off is the
 * moment they stop being visible, which is the inverse of what this rule is for. `WORK_COMPLETED` is
 * also not a status the client has (`COMPLETED` is, but a completed job is CLOSED and the position is
 * no longer owed -- `locationPrivacy.test.mjs` pins that, so it belongs on neither list).
 *
 * Kept as strings rather than an imported enum because the client and the backend have no shared
 * type; the `check_location_statuses` guard compares this list with `JobStatus` so the two cannot
 * drift again.
 */
const COORDINATION_STATUSES = [
  "WORKER_SELECTED",
  "ACCEPTED",
  "WORKER_EN_ROUTE",
  "ARRIVED",
  "IN_PROGRESS",
];

export const COORDINATION_JOB_STATUSES: readonly string[] = COORDINATION_STATUSES;

/** How old a fix may be and still be treated as current, by precision. */
export const STALE_AFTER_MS: Readonly<Record<LocationPrecision, number>> = {
  exact: 2 * 60_000,
  approximate: 15 * 60_000,
  unknown: 0,
};

export function isStale(coordinate: Coordinate, now: number): boolean {
  if (coordinate.precision === "unknown") return true;
  const age = now - coordinate.capturedAt;
  if (!Number.isFinite(age)) return true;
  return age < 0 || age > STALE_AFTER_MS[coordinate.precision];
}

/**
 * Whether `viewer` may see `subjectUid`'s exact coordinate.
 *
 * The only true branches are:
 *   - the viewer is the subject (you always know where you are);
 *   - an administrator with an explicit purpose (logged elsewhere);
 *   - a client and provider bound by a job that is in a coordination status.
 *
 * A provider may see the client's location only once engaged, and a client may see the provider's
 * only once a provider has been selected. Either way it is a *job* relationship, not a search result.
 */
export function maySeeExactLocation(viewer: ViewerContext, subjectUid: string): boolean {
  if (viewer.viewerUid === subjectUid) return true;

  if (viewer.isAdmin === true) {
    return typeof viewer.adminPurposeRef === "string" && viewer.adminPurposeRef.trim() !== "";
  }

  const job = viewer.job;
  if (!job) return false;
  if (job.clientUid !== viewer.viewerUid && job.providerUid !== viewer.viewerUid) return false;
  if (subjectUid !== job.clientUid && subjectUid !== job.providerUid) return false;
  if (!COORDINATION_STATUSES.includes(job.status)) return false;

  // The provider's position is shared with the client once they are travelling or on site, which is
  // what `providerEnRoute` records. Before that the client sees the provider's service area only.
  if (subjectUid === job.providerUid) return job.providerEnRoute === true;

  return true;
}

/**
 * Round a coordinate to a neighbourhood-sized cell for public display.
 *
 * Two decimal places is roughly 1.1 km at the equator, which is a district-level hint and not a
 * doorstep. It also caps the precision of what a scraped response could ever contain.
 */
export function approximate(c: Coordinate): { latitude: number; longitude: number; precision: "approximate" } {
  const round = (v: number) => Math.round(v * 100) / 100;
  return { latitude: round(c.latitude), longitude: round(c.longitude), precision: "approximate" };
}

/**
 * Input type for the public provider-card projection.
 *
 * `publicProviderCard()` is an output allow-list: extra input fields are ignored, including
 * `momoPhoneNumber`, `nin`, `homeAddress`, `kycDocuments` and every coordinate. The helper currently
 * has no production directory call site; if one is added, this projection must remain the only path
 * across that public boundary. It does not make the underlying source current or authoritative.
 */
export interface ProviderProfileRecord {
  uid: string;
  displayName?: unknown;
  category?: unknown;
  skills?: unknown;
  district?: unknown;
  serviceArea?: unknown;
  ratingAverage?: unknown;
  reviewCount?: unknown;
  /** Canonical status read from worker_kyc/{uid}, never a provider-document mirror. */
  canonicalKycStatus?: unknown;
  momoPhoneNumber?: unknown;
  nin?: unknown;
  homeAddress?: unknown;
  lastKnownLocation?: unknown;
  phone?: unknown;
  [key: string]: unknown;
}

export interface PublicProviderCard {
  uid: string;
  displayName: string;
  category: string;
  skills: string[];
  /** District only. Never a street address. */
  district: string;
  serviceArea: string[];
  ratingAverage: number | null;
  reviewCount: number;
  /** Whether the current KYC decision is explicitly approved. Activation is a separate operational decision. */
  identityVerified: boolean;
}

const asString = (v: unknown): string => (typeof v === "string" ? v : "");
const asList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

export function publicProviderCard(profile: ProviderProfileRecord): PublicProviderCard {
  const rating = profile.ratingAverage;
  return {
    uid: asString(profile.uid),
    displayName: asString(profile.displayName),
    category: asString(profile.category),
    skills: asList(profile.skills),
    district: asString(profile.district),
    serviceArea: asList(profile.serviceArea),
    ratingAverage: typeof rating === "number" && Number.isFinite(rating) ? rating : null,
    reviewCount: typeof profile.reviewCount === "number" && Number.isInteger(profile.reviewCount) ? profile.reviewCount : 0,
    identityVerified: profile.canonicalKycStatus === "APPROVED",
  };
}

/** Every field the public card is allowed to carry, for a test and a guard to assert against. */
export const PUBLIC_PROVIDER_FIELDS: readonly string[] = [
  "uid",
  "displayName",
  "category",
  "skills",
  "district",
  "serviceArea",
  "ratingAverage",
  "reviewCount",
  "identityVerified",
];

export type DistanceVerdict =
  | { kind: "WITHIN"; distanceKm: number }
  | { kind: "TOO_FAR"; distanceKm: number }
  | { kind: "UNKNOWN"; reason: "NO_LOCATION" | "STALE_LOCATION" | "APPROXIMATE" };

/**
 * The matching decision a distance may justify.
 *
 * §9: "Do not use inaccurate GPS information as the sole basis for denying a provider access to a
 * job." So an approximate or stale fix yields `UNKNOWN`, which the matcher treats as "do not exclude
 * on distance" rather than as an exclusion. An exact, current fix is the only input that can produce
 * `TOO_FAR`.
 */
export function distanceVerdict(
  origin: Coordinate | undefined,
  destination: Coordinate | undefined,
  radiusKm: number,
  now: number,
): DistanceVerdict {
  if (!origin || !destination) return { kind: "UNKNOWN", reason: "NO_LOCATION" };
  if (isStale(origin, now) || isStale(destination, now)) return { kind: "UNKNOWN", reason: "STALE_LOCATION" };
  if (origin.precision !== "exact" || destination.precision !== "exact") {
    return { kind: "UNKNOWN", reason: "APPROXIMATE" };
  }
  const km = haversineKm(origin, destination);
  return km <= radiusKm ? { kind: "WITHIN", distanceKm: km } : { kind: "TOO_FAR", distanceKm: km };
}

/** Great-circle distance. Duplicated deliberately: the matching engine's copy is not importable here. */
export function haversineKm(a: Coordinate, b: Coordinate): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * What a client may be shown about an assigned provider's whereabouts, as a sentence.
 *
 * Never a coordinate, never a distance below the approximation threshold, and never a home address.
 * The point is that the display layer *cannot* leak what this function does not return.
 */
export function whereaboutsDisclosure(
  viewer: ViewerContext,
  providerUid: string,
  coordinate: Coordinate | undefined,
  now: number,
): { text: string; showsExact: boolean } {
  if (!coordinate) return { text: "Location not shared", showsExact: false };
  if (!maySeeExactLocation(viewer, providerUid)) {
    return { text: "Approximate area only until the visit is confirmed", showsExact: false };
  }
  if (isStale(coordinate, now)) {
    const mins = Math.max(1, Math.round((now - coordinate.capturedAt) / 60_000));
    return { text: `Last updated ${mins} minutes ago`, showsExact: false };
  }
  return { text: "On the way — live location available", showsExact: true };
}

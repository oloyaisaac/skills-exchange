/**
 * Eligibility and ranking for MATCH-005 and MATCH-006. Pure: no Firestore, no clock, no I/O.
 *
 * Kept pure on purpose. The backend suite is the only executable evidence available in this
 * environment (no JDK, no Java, no Firebase project), so the part that decides who is contacted and in
 * what order has to be provable by `node --test` rather than by assertion.
 *
 * Two rules that shape the code:
 *
 *   1. **Eligibility is a gate, not a term.** Proximity is check 8 of 9, not a bonus added to a total.
 *      A worker who fails any hard check never reaches `score()`.
 *   2. **No reputation is read from the provider row.** `providers.rating` was writable by the worker's
 *      own device until AUDIT-R39 and is server-owned now, but the honest source is
 *      `worker_stats/{uid}`, which `submitRating` maintains inside a transaction. Scoring from the
 *      provider row would let a worker rank themselves first.
 */

import { haversineKm, type LatLng } from "./geohash.js";
import { unavailabilityBlocker } from "./availability.js";

// ---------------------------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------------------------

/** Ranking weights. The only place these numbers appear. */
export const RANKING_WEIGHTS = {
  proximity: 0.35,
  reliability: 0.25,
  rating: 0.2,
  acceptance: 0.1,
  fairness: 0.1,
} as const;

/** Dispatch shape. The only place these numbers appear. */
export const DISPATCH_DEFAULTS = {
  /** Candidates contacted per attempt. */
  candidatesPerGroup: 3,
  /** Radius ladder in km, in the order they are tried. */
  radiusLadderKm: [5, 10, 15],
  /** How long a group has to respond. */
  acceptanceWindowMs: 25_000,
  /** A worker's fix is stale after this long. */
  locationStaleMs: 2 * 60 * 1000,
  /** Laplace smoothing for ratio scores. */
  smoothingK: 5,
  /** Below this many ratings the rating term is neutral, not the worker's own average. */
  minRatingsForScore: 3,
  /** A candidate with no location is never eligible, whatever else is true. */
  maxAttemptsPerRadius: 10,
} as const;

export const NEUTRAL_SCORE = 0.5;

// ---------------------------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------------------------

/**
 * The slice of a worker the engine is allowed to see.
 *
 * Deliberately minimal: phone numbers, names and documents are absent by construction, so a bug in
 * ranking cannot leak them into a log line or a notification.
 */
export interface Candidate {
  uid: string;
  category: string;
  skillsCsv: string;
  isActivated: boolean;
  /** Canonical `worker_kyc/{uid}` decision, hydrated by the server; never read from providers. */
  kycStatus: string;
  /** Explicit opt-in. Absent/false means the worker never agreed to be dispatched to. */
  isAvailable?: boolean;
  /** Server-owned finite pause marker. Malformed present values fail closed. */
  unavailableUntil?: unknown;
  /** Legacy provider/user hold markers, combined by the Firestore discovery port. */
  suspended?: boolean;
  /** Canonical `accept_job` state, hydrated by the server; missing/malformed state maps to true. */
  acceptJobRestricted?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  /** Epoch ms of the fix, from the server, not the device. */
  lastLocationAt?: number | null;
  /** No active job. */
  busy?: boolean;
}

/** Server-maintained statistics. Absent means "no history", which is scored neutrally. */
export interface WorkerStats {
  completedJobs?: number;
  ratingSum?: number;
  ratingCount?: number;
  acceptedCount?: number;
  declinedCount?: number;
  /** Jobs assigned in the recent window, for the fairness term. */
  recentJobs?: number;
}

export interface JobRequirement {
  category: string;
  /** The required skill; matched against `category` and `skillsCsv`. */
  skill: string;
  centre: LatLng;
}

export type ExclusionReason =
  | "NOT_ACTIVATED"
  | "KYC_NOT_APPROVED"
  | "ENFORCEMENT_RESTRICTED"
  | "SUSPENDED"
  | "NOT_AVAILABLE"
  | "TEMPORARILY_UNAVAILABLE"
  | "SKILL_MISMATCH"
  | "BUSY"
  | "NO_LOCATION"
  | "STALE_LOCATION"
  | "OUTSIDE_RADIUS"
  | "ALREADY_CONTACTED"
  // GAP-007: the poster blocked this person, or this person blocked the poster. Either way dispatch
  // must not contact them -- a block that does not stop the platform from sending you their work is a
  // block that did not work.
  | "BLOCKED"
  | "UNKNOWN";

export interface Excluded {
  uid: string;
  reason: ExclusionReason;
}

export interface RankedCandidate {
  uid: string;
  distanceKm: number;
  score: number;
  /** Per-term contributions, so a dispatch can be explained rather than merely produced. */
  components: Record<keyof typeof RANKING_WEIGHTS, number>;
}

// ---------------------------------------------------------------------------------------------
// Eligibility — MATCH-005
// ---------------------------------------------------------------------------------------------

function normalise(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Does this worker's catalogue cover the required skill? Category OR the CSV list. */
export function hasSkill(candidate: Candidate, job: JobRequirement): boolean {
  const wanted = normalise(job.skill);
  if (!wanted) return false;
  const category = normalise(candidate.category ?? "");
  const jobCategory = normalise(job.category ?? "");
  if (category && (category === wanted || category === jobCategory)) return true;
  return (candidate.skillsCsv ?? "")
    .split(",")
    .map(normalise)
    .filter(Boolean)
    .some((skill) => skill === wanted);
}

/**
 * Every hard check, cheapest first, returning the first failure.
 *
 * Returning the reason rather than a boolean is not decoration: the dispatch record stores why a
 * candidate was excluded, so "nobody was found" can be explained months later.
 */
export function exclusionReason(
  candidate: Candidate,
  job: JobRequirement,
  context: { now: number; radiusKm: number; contactedUids?: readonly string[]; blockedUids?: readonly string[] }
): ExclusionReason | null {
  if (!candidate.isActivated) return "NOT_ACTIVATED";
  // KYC is an exact reviewer-controlled vocabulary, not user text to case-fold. The production port
  // obtains this value from `worker_kyc`, and malformed variants must fail closed.
  if (candidate.kycStatus !== "APPROVED") return "KYC_NOT_APPROVED";
  if (candidate.acceptJobRestricted === true) return "ENFORCEMENT_RESTRICTED";
  if (candidate.suspended === true) return "SUSPENDED";
  const pauseBlocker = unavailabilityBlocker(candidate.unavailableUntil, context.now);
  if (pauseBlocker === "UNKNOWN" || pauseBlocker === "TEMPORARILY_UNAVAILABLE") return pauseBlocker;
  if (candidate.isAvailable !== true) return "NOT_AVAILABLE";
  if (!hasSkill(candidate, job)) return "SKILL_MISMATCH";
  if (candidate.busy === true) return "BUSY";
  if (
    candidate.latitude == null ||
    candidate.longitude == null ||
    !Number.isFinite(candidate.latitude) ||
    !Number.isFinite(candidate.longitude)
  ) {
    return "NO_LOCATION";
  }
  if (candidate.lastLocationAt == null || !Number.isFinite(candidate.lastLocationAt)) {
    return "STALE_LOCATION";
  }
  const age = context.now - candidate.lastLocationAt;
  // A future timestamp is as untrustworthy as an old one: it would make a stale fix look fresh
  // forever. Treated as stale rather than clamped, because clamping invents a freshness we cannot
  // evidence.
  if (age < 0 || age > DISPATCH_DEFAULTS.locationStaleMs) return "STALE_LOCATION";
  if (context.contactedUids?.includes(candidate.uid)) return "ALREADY_CONTACTED";
  // Checked BEFORE distance and after the contract checks: an ineligible or suspended worker is already
  // out for a reason that matters more, and the block should not mask it.
  if (context.blockedUids?.includes(candidate.uid)) return "BLOCKED";
  const distance = haversineKm(job.centre, { lat: candidate.latitude, lng: candidate.longitude });
  if (distance > context.radiusKm) return "OUTSIDE_RADIUS";
  return null;
}

export function isEligible(
  candidate: Candidate,
  job: JobRequirement,
  context: { now: number; radiusKm: number; contactedUids?: readonly string[] }
): boolean {
  return exclusionReason(candidate, job, context) === null;
}

/** Split a candidate list into eligible and excluded-with-reason. */
export function filterEligible(
  candidates: readonly Candidate[],
  job: JobRequirement,
  context: { now: number; radiusKm: number; contactedUids?: readonly string[]; blockedUids?: readonly string[] }
): { eligible: Candidate[]; excluded: Excluded[] } {
  const eligible: Candidate[] = [];
  const excluded: Excluded[] = [];
  for (const candidate of candidates) {
    const reason = exclusionReason(candidate, job, context);
    if (reason) excluded.push({ uid: candidate.uid, reason });
    else eligible.push(candidate);
  }
  return { eligible, excluded };
}

// ---------------------------------------------------------------------------------------------
// Scoring — MATCH-006
// ---------------------------------------------------------------------------------------------

/**
 * `x / (x + k)`. Laplace-style smoothing so a worker with no history scores 0.5 rather than 0.
 *
 * The brief asks for two things this satisfies: a worker with no reviews must not automatically score
 * zero, and a worker with one review must not outrank a consistent record. A raw ratio fails both.
 */
export function smoothedRatio(numerator: number, denominator: number, k = DISPATCH_DEFAULTS.smoothingK): number {
  const n = Math.max(0, numerator);
  const d = Math.max(0, denominator);
  return (n + k / 2) / (d + k);
}

/** Proximity in 0..1, where 1 is at the centre and 0 is exactly on the radius. */
export function proximityScore(distanceKm: number, radiusKm: number): number {
  if (!(radiusKm > 0)) return 0;
  return Math.max(0, Math.min(1, 1 - distanceKm / radiusKm));
}

export function ratingScore(stats: WorkerStats | undefined): number {
  if (!stats) return NEUTRAL_SCORE;
  const count = stats.ratingCount ?? 0;
  const sum = stats.ratingSum ?? 0;
  if (count < DISPATCH_DEFAULTS.minRatingsForScore || count <= 0) return NEUTRAL_SCORE;
  const average = sum / count;
  if (!Number.isFinite(average)) return NEUTRAL_SCORE;
  // Ratings are 1..5; map to 0..1.
  return Math.max(0, Math.min(1, (average - 1) / 4));
}

export function reliabilityScore(stats: WorkerStats | undefined): number {
  if (!stats) return NEUTRAL_SCORE;
  return smoothedRatio(stats.completedJobs ?? 0, stats.completedJobs ?? 0);
}

export function acceptanceScore(stats: WorkerStats | undefined): number {
  if (!stats) return NEUTRAL_SCORE;
  const accepted = stats.acceptedCount ?? 0;
  const declined = stats.declinedCount ?? 0;
  if (accepted + declined === 0) return NEUTRAL_SCORE;
  return smoothedRatio(accepted, accepted + declined);
}

/**
 * Fairness: workers with recent assignments score lower so the same three people do not receive every
 * opportunity. `maxRecent` is the busiest candidate in this pool, so the term is relative and needs no
 * global constant. A lone candidate scores 1.
 */
export function fairnessScore(stats: WorkerStats | undefined, maxRecent: number): number {
  if (maxRecent <= 0) return 1;
  const recent = Math.max(0, stats?.recentJobs ?? 0);
  return Math.max(0, Math.min(1, 1 - recent / maxRecent));
}

/** Score one eligible candidate. Assumes eligibility already passed. */
export function scoreCandidate(
  candidate: Candidate,
  job: JobRequirement,
  stats: WorkerStats | undefined,
  maxRecent: number,
  radiusKm: number
): RankedCandidate {
  const distanceKm = haversineKm(job.centre, {
    lat: candidate.latitude as number,
    lng: candidate.longitude as number,
  });
  const components = {
    proximity: proximityScore(distanceKm, radiusKm),
    reliability: reliabilityScore(stats),
    rating: ratingScore(stats),
    acceptance: acceptanceScore(stats),
    fairness: fairnessScore(stats, maxRecent),
  } as Record<keyof typeof RANKING_WEIGHTS, number>;

  let weighted = 0;
  let totalWeight = 0;
  for (const key of Object.keys(RANKING_WEIGHTS) as (keyof typeof RANKING_WEIGHTS)[]) {
    weighted += components[key] * RANKING_WEIGHTS[key];
    totalWeight += RANKING_WEIGHTS[key];
  }
  return { uid: candidate.uid, distanceKm, score: totalWeight > 0 ? weighted / totalWeight : 0, components };
}

/**
 * Rank eligible candidates, best first.
 *
 * Tie-breaking is deterministic: score desc, then distance asc, then uid asc. The uid term exists so
 * the result is reproducible in a test and does not depend on the order Firestore returned documents
 * for an `in` query.
 */
export function rankCandidates(
  eligible: readonly Candidate[],
  job: JobRequirement,
  statsByUid: Record<string, WorkerStats | undefined>,
  radiusKm: number
): RankedCandidate[] {
  const maxRecent = eligible.reduce((max, c) => Math.max(max, statsByUid[c.uid]?.recentJobs ?? 0), 0);
  return eligible
    .map((candidate) => scoreCandidate(candidate, job, statsByUid[candidate.uid], maxRecent, radiusKm))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0;
    });
}

/** The next dispatch group: the best `size` candidates not yet contacted. */
export function selectDispatchGroup(
  ranked: readonly RankedCandidate[],
  size = DISPATCH_DEFAULTS.candidatesPerGroup
): RankedCandidate[] {
  return ranked.slice(0, Math.max(0, size));
}

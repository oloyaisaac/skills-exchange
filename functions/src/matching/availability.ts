/**
 * Worker availability and location publication for MATCH-003. Pure: no Firestore, no clock, no I/O.
 *
 * The story exists because "available" is a consent decision, not an inference. Every rule here is
 * built from that claim:
 *
 *   - **Availability is opt-in and explicit.** A missing or non-`true` flag means *not available*.
 *     Nothing is inferred from the worker being online, activated, or recently active. Inferring it
 *     is exactly how workers end up tracked without agreeing to it.
 *
 *   - **The backend owns the timestamp.** `lastLocationAt` is stamped by the server at write time, so
 *     a device with a wrong clock (or a modified one) cannot make a stale fix look fresh. A client
 *     value is never trusted, and a *future* timestamp is treated as stale rather than clamped,
 *     because clamping invents freshness we cannot evidence.
 *
 *   - **Turning availability off erases the fix.** If `isAvailable` goes false the coordinates are
 *     removed, not just ignored. Keeping a worker's last known position after they opted out would
 *     mean the platform holds location data it has no consent to hold.
 *
 *   - **Permission denial, revocation and GPS-off are states the system handles**, not errors it
 *     logs and forgets. Each maps to a specific outcome that clears availability for that worker.
 *
 * Kept pure so the rules that decide whether someone is tracked can be proven by `node --test`
 * rather than by assertion — the same reason the eligibility core is pure.
 */

import { encode, haversineKm, GEOHASH_PRECISION, type LatLng } from "./geohash.js";

// ---------------------------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------------------------

/** Availability and location rules. The only place these numbers appear. */
export const AVAILABILITY_DEFAULTS = {
  /**
   * A fix older than this is stale and the worker is not dispatchable.
   *
   * 2 minutes at the agreed 30-60 s publish interval means two consecutive failures to publish are
   * tolerated before the worker drops out of dispatch. Longer and a genuinely offline phone looks
   * present; shorter and normal jitter drops active workers for no reason.
   */
  locationStaleMs: 2 * 60 * 1000,
  /** Longest gap the client is asked to observe between publishes. */
  publishIntervalMs: 45 * 1000,
  /** Movement that justifies publishing before the interval elapses. */
  publishMovementMeters: 75,
  /**
   * Accuracy worse than this is refused rather than published. A 2 km "fix" from a cell tower would
   * put the worker in the wrong cell entirely and rank them against the wrong customers.
   */
  maxAccuracyMeters: 1000,
} as const;

/** Why a worker is not currently dispatchable, from the availability point of view only. */
export type AvailabilityBlocker =
  | "NOT_AVAILABLE"
  | "TEMPORARILY_UNAVAILABLE"
  | "NO_LOCATION"
  | "STALE_LOCATION"
  | "NO_FIX_WRITTEN"
  | "UNKNOWN";

/** Server-owned fields for a finite matching pause. They are never added to the provider client allowlist. */
export const TEMPORARY_UNAVAILABILITY_FIELD_NAMES = ["unavailableUntil", "unavailabilitySetAt"] as const;
/** Hard cap prevents a nominally temporary pause from becoming an effectively permanent opt-out. */
export const MAX_TEMPORARY_UNAVAILABILITY_MS = 7 * 24 * 60 * 60 * 1000;

/** Validate the server-derived end; an absent, malformed, or out-of-range window is refused. */
export function isValidUnavailabilityEnd(unavailableUntil: unknown, now: number): unavailableUntil is number {
  return Number.isSafeInteger(now) && now >= 0 &&
    Number.isSafeInteger(unavailableUntil) &&
    Number(unavailableUntil) > now &&
    Number(unavailableUntil) - now <= MAX_TEMPORARY_UNAVAILABILITY_MS;
}

/** The client chooses a duration; the server adds it to its own clock to produce the durable end. */
export function isValidUnavailabilityDuration(durationMs: unknown): durationMs is number {
  return Number.isSafeInteger(durationMs) && Number(durationMs) > 0 &&
    Number(durationMs) <= MAX_TEMPORARY_UNAVAILABILITY_MS;
}

/** Interpret the durable pause marker against server time; malformed persisted state blocks rather than becoming absence. */
export function unavailabilityBlocker(unavailableUntil: unknown, now: number): AvailabilityBlocker | null {
  if (unavailableUntil === undefined || unavailableUntil === null) return null;
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(unavailableUntil) || Number(unavailableUntil) < 0) {
    return "UNKNOWN";
  }
  if (Number(unavailableUntil) > now + MAX_TEMPORARY_UNAVAILABILITY_MS) return "UNKNOWN";
  return Number(unavailableUntil) > now ? "TEMPORARILY_UNAVAILABLE" : null;
}

/** The only fields the timed-pause callable writes; the caller separately deletes the previously stored location. */
export function buildTemporaryUnavailablePatch(unavailableUntil: unknown, context: { now: number }): {
  unavailableUntil: number;
  unavailabilitySetAt: number;
  availabilityBlockedReason: null;
} {
  if (!isValidUnavailabilityEnd(unavailableUntil, context.now)) {
    throw new Error("unavailability must have a safe end time within the next seven days");
  }
  return {
    unavailableUntil,
    unavailabilitySetAt: context.now,
    availabilityBlockedReason: null,
  };
}

// ---------------------------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------------------------

/** A location publish as it arrives from the device, before any server decision. */
export interface LocationPublish {
  latitude: number;
  longitude: number;
  /** Metres, radius of 68% confidence. Optional because not every provider reports it. */
  accuracyMeters?: number | null;
  /**
   * The device's idea of the time. Recorded for diagnostics only. It is never used to compute
   * freshness and must never be stored as `lastLocationAt`.
   */
  deviceReportedAt?: number | null;
}

export interface AvailabilityState {
  isAvailable?: boolean;
  /** Server-owned epoch milliseconds. An expired marker is inert; a malformed present marker fails closed. */
  unavailableUntil?: unknown;
  latitude?: number | null;
  longitude?: number | null;
  lastLocationAt?: number | null;
  /** The geohash the row is indexed under. */
  geohash?: string | null;
  /** Why the last publish was refused, if it was. Cleared on a successful publish. */
  availabilityBlockedReason?: string | null;
}

// ---------------------------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------------------------

/**
 * Validate a publish. Returns a reason, or null when the fix is usable.
 *
 * Order matters for the message the worker sees: "turn on availability" is actionable, "your GPS is
 * off" is actionable, "we have no coordinates" is not something they can act on.
 */
export function validatePublish(
  publish: LocationPublish,
  context: { now: number; isAvailable: boolean; unavailableUntil?: unknown }
): AvailabilityBlocker | null {
  // Publishing while unavailable is not a soft error: accepting the fix would store a position the
  // worker has not consented to publish. This is the check that makes "publish only while
  // available" true on the server rather than only in the client.
  if (context.isAvailable !== true) return "NOT_AVAILABLE";

  if (!Number.isFinite(context.now)) return "UNKNOWN";
  const pause = unavailabilityBlocker(context.unavailableUntil, context.now);
  if (pause) return pause;

  const { latitude, longitude, accuracyMeters } = publish;
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return "NO_LOCATION";
  }

  if (accuracyMeters != null) {
    if (typeof accuracyMeters !== "number" || !Number.isFinite(accuracyMeters) || accuracyMeters < 0) {
      return "NO_LOCATION";
    }
    if (accuracyMeters > AVAILABILITY_DEFAULTS.maxAccuracyMeters) return "NO_LOCATION";
  }

  return null;
}

// ---------------------------------------------------------------------------------------------
// The write
// ---------------------------------------------------------------------------------------------

/**
 * Index precision. One value for every worker, so one `in` query can span a radius.
 *
 * REM-105: re-exported from `geohash.ts`, where the QUERY side now reads it too. It lived only here
 * while `coveringCells` chose its own precision, and the two disagreed at 40 km and above.
 */
export { GEOHASH_PRECISION };

/**
 * Build the provider-row patch for a successful publish.
 *
 * `lastLocationAt` is `now`, passed in from the server, never from the payload. `geohash` is derived
 * here so the row a discovery query reads and the cell discovery asks for cannot drift apart.
 */
export function buildLocationPatch(
  publish: LocationPublish,
  context: { now: number }
): {
  latitude: number;
  longitude: number;
  geohash: string;
  lastLocationAt: number;
  accuracyMeters: number | null;
} {
  const latitude = publish.latitude;
  const longitude = publish.longitude;
  return {
    latitude,
    longitude,
    geohash: encode({ lat: latitude, lng: longitude }, GEOHASH_PRECISION),
    // Server time. The device's own clock is recorded elsewhere for diagnostics and is never used
    // to decide freshness.
    lastLocationAt: context.now,
    accuracyMeters: typeof publish.accuracyMeters === "number" ? publish.accuracyMeters : null,
  };
}

/**
 * Build the patch for going unavailable.
 *
 * Erasure, not a flag. `FieldValue.delete()` cannot be expressed in pure code, so the caller maps
 * the `null`s to deletes; the point is that the coordinates are named for removal in one place,
 * rather than left behind for a future reader to interpret.
 */
export function buildUnavailablePatch(): {
  isAvailable: false;
  latitude: null;
  longitude: null;
  geohash: null;
  lastLocationAt: null;
} {
  return {
    isAvailable: false,
    latitude: null,
    longitude: null,
    geohash: null,
    lastLocationAt: null,
  };
}

/** Fields removed when a worker goes unavailable. Kept next to the patch that names them. */
export const LOCATION_FIELD_NAMES = ["latitude", "longitude", "geohash", "lastLocationAt"] as const;

/** Build the patch for making a worker available. Coordinates are not set by this call. */
export function buildAvailablePatch(context: { now: number }): {
  isAvailable: true;
  availabilitySetAt: number;
  availabilityBlockedReason: null;
} {
  return {
    isAvailable: true,
    availabilitySetAt: context.now,
    // A stale refusal from a previous session must not outlive the new consent.
    availabilityBlockedReason: null,
  };
}

// ---------------------------------------------------------------------------------------------
// Reading state back
// ---------------------------------------------------------------------------------------------

/**
 * Is this worker dispatchable right now?
 *
 * Deliberately answers with a reason rather than a boolean. "Nobody was found" is a support
 * question, and "there were eleven available workers but every fix was stale" is a different
 * incident from "there were no available workers".
 */
export function availabilityBlocker(
  state: AvailabilityState | null | undefined,
  context: { now: number }
): AvailabilityBlocker | null {
  if (!state) return "NOT_AVAILABLE";
  const pause = unavailabilityBlocker(state.unavailableUntil, context.now);
  if (pause) return pause;
  // Strict true. `undefined`, false, "true" and 1 are all "did not opt in".
  if (state.isAvailable !== true) return "NOT_AVAILABLE";

  const { latitude, longitude, lastLocationAt, geohash } = state;
  if (latitude == null || longitude == null || geohash == null) return "NO_FIX_WRITTEN";
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return "NO_LOCATION";
  }

  if (lastLocationAt == null || typeof lastLocationAt !== "number" || !Number.isFinite(lastLocationAt)) {
    return "STALE_LOCATION";
  }
  const age = context.now - lastLocationAt;
  // A future stamp is as untrustworthy as an old one: it would look fresh forever.
  if (age < 0 || age > AVAILABILITY_DEFAULTS.locationStaleMs) return "STALE_LOCATION";

  return null;
}

export function isDispatchable(
  state: AvailabilityState | null | undefined,
  context: { now: number }
): boolean {
  return availabilityBlocker(state, context) === null;
}

// ---------------------------------------------------------------------------------------------
// Permission, revocation and GPS
// ---------------------------------------------------------------------------------------------

/**
 * The client-side reasons a worker stops publishing. Modelled explicitly so each one has a defined
 * effect rather than being an anonymous `onError`.
 */
export type LocationFailure =
  | "PERMISSION_DENIED"
  | "PERMISSION_REVOKED"
  | "PROVIDER_DISABLED"
  | "SETTINGS_INSUFFICIENT";

export interface FailureEffect {
  /** Clear the worker from dispatch immediately. */
  clearAvailability: boolean;
  /** Delete the stored coordinates. */
  eraseLocation: boolean;
  /** The worker must act before dispatch resumes. */
  requiresUserAction: boolean;
  /** Machine-readable reason stored on the row. */
  reason: string;
}

/**
 * What the server does when the client reports it cannot get a fix.
 *
 * The decisive case is revocation: permission granted this morning and withdrawn this afternoon
 * leaves a live `isAvailable: true` row with a position the worker no longer agrees to share. The
 * old location must be *erased*, not merely allowed to go stale, because stale data is still data.
 */
export function failureEffect(failure: LocationFailure): FailureEffect {
  switch (failure) {
    case "PERMISSION_DENIED":
      return {
        clearAvailability: true,
        eraseLocation: true,
        requiresUserAction: true,
        reason: "LOCATION_PERMISSION_DENIED",
      };
    case "PERMISSION_REVOKED":
      return {
        clearAvailability: true,
        eraseLocation: true,
        requiresUserAction: true,
        reason: "LOCATION_PERMISSION_REVOKED",
      };
    case "PROVIDER_DISABLED":
      return {
        clearAvailability: true,
        eraseLocation: true,
        requiresUserAction: true,
        reason: "LOCATION_SERVICES_OFF",
      };
    case "SETTINGS_INSUFFICIENT":
      return {
        clearAvailability: true,
        eraseLocation: true,
        requiresUserAction: true,
        reason: "LOCATION_SETTINGS_INSUFFICIENT",
      };
  }
}

/** Whether a position has moved far enough to justify publishing before the next interval. */
export function shouldPublishForMovement(
  previous: LatLng | null | undefined,
  next: LatLng,
  movementMeters = AVAILABILITY_DEFAULTS.publishMovementMeters
): boolean {
  if (!previous) return true;
  if (
    !Number.isFinite(previous.lat) ||
    !Number.isFinite(previous.lng) ||
    !Number.isFinite(next.lat) ||
    !Number.isFinite(next.lng)
  ) {
    return false;
  }
  return haversineKm(previous, next) * 1000 >= movementMeters;
}

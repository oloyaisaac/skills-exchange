/**
 * AUDIT-R19/R17: resolve a worker's mobile-money number from `users/{uid}`.
 *
 * The client's only writer of that document (`FirebaseService.saveUserIdentity`) persists the field
 * as `phoneNumber`. Nothing in the tree ever writes a top-level `momoNumber` or `phone` field -- but
 * every payout path read only those two, so the lookup always came back empty and
 * `decideEscrowRelease` rejected every release with "The worker has no valid mobile-money number on
 * file". The seed provider rows (`service_providers.momoNumber`) are a different collection and were
 * never the source here.
 *
 * `phoneNumber` is therefore the PRIMARY source; the legacy names stay as fallbacks for documents
 * written by an older build. Ordering matters: a stale `phone` must not shadow the real
 * `phoneNumber`.
 *
 * Lives outside `index.ts` on purpose. The unit tests import it directly, and importing the
 * emulator-backed entry point from a unit test drags every callable into the coverage denominator
 * (`test:coverage` gates at 90%).
 */

/** The minimal shape of a Firestore document snapshot this helper needs. */
export interface MsisdnSource {
  get: (field: string) => unknown;
}

/** Candidate fields, most authoritative first. */
export const MSISDN_FIELDS = ["phoneNumber", "momoNumber", "phone"] as const;

/**
 * Returns the trimmed mobile-money number on file, or `""` when the account has none.
 * Never throws: a missing/renamed field is an absent number, not a crash on the payout path.
 */
export function readWorkerMsisdn(doc: MsisdnSource): string {
  for (const field of MSISDN_FIELDS) {
    const value = doc.get(field);
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return "";
}

/**
 * AUDIT-R19: the exact document shape a successful OTP verification writes to `users/{uid}`.
 *
 * Extracted so the write and the cashout gate can be tested against each other. Keeping this as a
 * literal inside the callable is what let the two drift: the gate required `phoneVerified`, nothing
 * wrote it, and no test could see the gap because the fixture seeded the flag directly.
 */
export function verifyOtpDestinationFields(phone: string, verifiedAt: number) {
  return {
    phoneNumber: phone,
    phoneVerified: true,
    momoNumber: phone,
    momoNumberVerified: true,
    momoNumberUpdatedAt: verifiedAt,
    updatedAtTimestamp: verifiedAt,
  };
}

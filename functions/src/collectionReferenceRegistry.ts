import { createHash } from "node:crypto";

/**
 * Admin-SDK-only, prospective claims for every public locator of a collection payment.
 *
 * Firestore transactions can serialize writes to a deterministic claim document, but an empty
 * `providerReferenceId` query is not a global uniqueness lock for inserts with different document IDs.
 * New collection reservations therefore claim both the internal document ID and provider reference
 * in this registry in the same transaction as the payment row and job marker. Historical rows are not
 * backfilled here; until an authorized history migration is completed, reservation also retains its
 * bounded legacy-row collision checks and lookup remains fail-closed on ambiguity. Admin-SDK writes can
 * bypass Firestore rules, so any future importer or other payment creator must use this claim protocol;
 * no separate production import/create path was found in the current source inventory.
 */
export const COLLECTION_REFERENCE_REGISTRY = "momo_transaction_reference_registry";

/** A path-safe, deterministic key; the exact alias is stored in the claim for collision verification. */
export function collectionReferenceRegistryDocumentId(reference: string): string {
  if (typeof reference !== "string" || !reference || reference.trim() !== reference || reference.includes("/")) {
    throw new TypeError("Collection reference registry requires an exact, path-safe reference.");
  }
  return `v1_${createHash("sha256").update(reference, "utf8").digest("hex")}`;
}

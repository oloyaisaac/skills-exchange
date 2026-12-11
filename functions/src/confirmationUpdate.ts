import type { Firestore, Timestamp } from "firebase-admin/firestore";
import { TERMINAL_CONFIRMATION_STATUSES, type StoredCollectionRecord } from "./momoConfirmation";

/** Exact server document revision; never supplied by an external caller. */
export function confirmationRevision(timestamp: Timestamp | undefined): string | null {
  return timestamp ? `${timestamp.seconds}:${timestamp.nanoseconds}` : null;
}

/**
 * Apply a provider result only to the exact record used to query it. Firestore retries the
 * transaction on contention; the retry detects a changed revision instead of overwriting a
 * terminal result or applying a response to different payment bindings.
 */
export async function updateConfirmationIfUnchanged(
  db: Firestore, stored: StoredCollectionRecord, patch: Record<string, unknown>
): Promise<boolean> {
  if (!stored.revision) return false;
  const ref = db.collection("momo_transactions").doc(stored.transactionId);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || confirmationRevision(snap.updateTime) !== stored.revision) return false;
    const status = String(snap.get("status") || "").trim().toUpperCase();
    if (TERMINAL_CONFIRMATION_STATUSES.includes(status)) return false;
    tx.update(ref, patch as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return true;
  });
}

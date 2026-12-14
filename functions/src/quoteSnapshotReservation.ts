import type { DocumentReference, Firestore } from "firebase-admin/firestore";
import { decidePricingSnapshot, type SnapshotCandidate, type SnapshotDecision } from "./quoteSnapshotTrigger";

export type QuoteSnapshotCommit = SnapshotDecision | { kind: "STALE" };

/**
 * An onUpdate event is only a historical snapshot. Commit its price only if the job still matches
 * every decision input and every field the trigger would write. The transaction detects competing
 * job writes and concurrent trigger deliveries; a retry observes the winner. A stale event never
 * overwrites a newer price, even if another writer omitted a version marker. This does not prevent
 * the agreement writer itself from overwriting a snapshot after this transaction commits.
 */
export async function commitQuotePricingSnapshot(
  db: Firestore,
  jobRef: DocumentReference,
  observed: SnapshotCandidate & Record<string, unknown>,
): Promise<QuoteSnapshotCommit> {
  const decision = decidePricingSnapshot(observed);
  if (decision.kind !== "WRITE") return decision;

  const pinned = new Set([
    "status", "additionalChargesUgx", "grandTotal", "budget", "escrowStatus",
    ...Object.keys(decision.fields),
  ]);
  return db.runTransaction(async tx => {
    const snapshot = await tx.get(jobRef);
    if (!snapshot.exists) return { kind: "STALE" as const };
    const current = snapshot.data() ?? {};
    if ([...pinned].some(field => !Object.is(current[field], observed[field]))) {
      return { kind: "STALE" as const };
    }
    tx.update(jobRef, decision.fields);
    return decision;
  });
}

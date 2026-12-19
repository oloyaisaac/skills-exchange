import { FieldPath, type Firestore, type DocumentSnapshot } from "firebase-admin/firestore";

/**
 * Bounded, read-only discovery of canonical participant jobs that may carry legacy collection evidence.
 * This is an eligibility budget, not an erasure scope: an account beyond the limit needs assisted review.
 */
export const DELETION_COLLECTION_JOB_PAGE_SIZE = 50;
export const DELETION_COLLECTION_MAX_JOBS_PER_ROLE = 200;
const COLLECTION_JOB_PROBE_CONCURRENCY = 10;
const COLLECTION_JOB_PARTICIPANT_FIELDS = ["postedByUid", "assignedProviderUid"] as const;

/**
 * Some older `momo_transactions` records have a `jobId` but no reliable `clientUid`. Discover them
 * through the job's canonical owner/assigned-worker identity instead of treating a missing direct
 * binding as proof that no collection exists. Every linked transaction status, including absent or
 * terminal-looking values, remains evidence for review until provider outcome and escrow application
 * are authoritative. This catches surviving parent jobs only; missing-parent rows and historical
 * assignment aliases remain unresolved. The check is not an atomic deletion/write fence.
 */
async function hasJobLinkedCollectionBlocker(db: Firestore, uid: string): Promise<boolean> {
  for (const field of COLLECTION_JOB_PARTICIPANT_FIELDS) {
    let count = 0;
    let cursor: DocumentSnapshot | null = null;
    for (;;) {
      let query = db.collection("jobs").where(field, "==", uid)
        .orderBy(FieldPath.documentId()).limit(DELETION_COLLECTION_JOB_PAGE_SIZE);
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      count += page.size;
      // Never infer clearance from a successfully scanned prefix of a larger inventory.
      if (count > DELETION_COLLECTION_MAX_JOBS_PER_ROLE) return true;
      for (let offset = 0; offset < page.docs.length; offset += COLLECTION_JOB_PROBE_CONCURRENCY) {
        const evidence = await Promise.all(page.docs.slice(offset, offset + COLLECTION_JOB_PROBE_CONCURRENCY)
          .map(job => db.collection("momo_transactions").where("jobId", "==", job.id).limit(1).get()));
        if (evidence.some(snapshot => !snapshot.empty)) return true;
      }
      // An exact full page is not EOF; use the snapshot as the next bound even if it is later deleted.
      if (page.size < DELETION_COLLECTION_JOB_PAGE_SIZE) break;
      cursor = page.docs[page.docs.length - 1];
    }
  }
  return false;
}

/**
 * FULL-044: deletion must not bypass the outbound-payment quarantine. Neither a historical FAILED
 * nor SUCCESSFUL status proves the provider outcome AND internal settlement. Until an authoritative
 * reconciliation/clearance workflow exists, any directly bound financial evidence requires review.
 * This is a read-only eligibility check, not permission to change or delete financial evidence.
 *
 * Equality-only existence probes include malformed/missing statuses without an unbounded scan or a
 * status exclusion (which would silently omit missing fields). Direct payer collections and immutable
 * wallet entries also block, even if their parent job or wallet aggregate is absent. UID comes only
 * from authenticated context. Historical identity aliases, other job-linked obligations and deletion/
 * write fencing remain separate unfinished work.
 */
export async function hasDeletionPaymentBlocker(db: Firestore, uid: string): Promise<boolean> {
  try {
    const [wallet, ...payments] = await Promise.all([
      db.collection("wallets").doc(uid).get(),
      db.collection("payouts").where("workerId", "==", uid).limit(1).get(),
      db.collection("payouts").where("clientUid", "==", uid).limit(1).get(),
      db.collection("momo_payouts").where("workerId", "==", uid).limit(1).get(),
      db.collection("momo_payouts").where("clientUid", "==", uid).limit(1).get(),
      db.collection("momo_payouts").where("releasedBy", "==", uid).limit(1).get(),
      db.collection("wallet_withdrawals").where("uid", "==", uid).limit(1).get(),
      // A collection can remain bound to its payer even after the parent job is missing.
      db.collection("momo_transactions").where("clientUid", "==", uid).limit(1).get(),
      // Detect ledger evidence that an absent/stale wallet aggregate alone cannot expose.
      db.collection("wallet_entries").where("uid", "==", uid).limit(1).get(),
    ]);
    // A missing wallet is valid for someone who has never had one. An existing but malformed,
    // negative, fractional or non-zero balance needs reconciliation; never coerce it into zero.
    const balance = wallet.data()?.balanceUgx;
    const clearWallet = !wallet.exists ||
      (typeof balance === "number" && Number.isSafeInteger(balance) && balance === 0);
    if (!clearWallet || payments.some(snapshot => !snapshot.empty)) return true;

    // Direct clientUid probes do not find legacy rows with only a jobId. Discover bounded, canonical
    // owner/worker jobs and probe each job's collection evidence before allowing eligibility through.
    return await hasJobLinkedCollectionBlocker(db, uid);
  } catch {
    // An unavailable probe is not evidence that the person has no financial obligations.
    return true;
  }
}

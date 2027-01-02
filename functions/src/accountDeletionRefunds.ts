import { FieldPath, type Firestore, type DocumentSnapshot } from "firebase-admin/firestore";

// Synchronous eligibility budgets, not erasure scope or retention rules. Exceeding any budget
// requires assisted review; a successfully scanned prefix is never proof of no refund obligation.
export const DELETION_REFUND_JOB_PAGE_SIZE = 50;
export const DELETION_REFUND_MAX_JOBS = 200;
const CONCURRENCY = 10;

/**
 * FULL-044: refund actors are often operators, NOT the customer whose money is being returned.
 * Discover customer jobs from Firestore rather than trusting the caller's capped/offline job list.
 * Any refund row or per-job reservation lock needs review while refunds remain quarantined: neither
 * FAILED nor SUCCESS alone establishes provider outcome AND escrow application. Do not clear/delete
 * these records as a bypass. This guard supplies no reconciliation/clearance or deletion/write fence.
 */
export async function hasDeletionRefundBlocker(db: Firestore, uid: string): Promise<boolean> {
  let jobs = 0;
  try {
    // Preserve the legacy directly attributed request check, including missing/ambiguous statuses.
    const direct = await db.collection("refunds").where("requestedBy", "==", uid).limit(1).get();
    if (!direct.empty) return true;

    let cursor: DocumentSnapshot | null = null;
    for (;;) {
      let query = db.collection("jobs").where("postedByUid", "==", uid)
        .orderBy(FieldPath.documentId()).limit(DELETION_REFUND_JOB_PAGE_SIZE);
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      jobs += page.size;
      if (jobs > DELETION_REFUND_MAX_JOBS) return true;
      for (let offset = 0; offset < page.docs.length; offset += CONCURRENCY) {
        const results = await Promise.all(page.docs.slice(offset, offset + CONCURRENCY).map(async job => {
          const [refunds, lock] = await Promise.all([
            db.collection("refunds").where("jobId", "==", job.id).limit(1).get(),
            db.collection("refund_reservation_locks").doc(job.id).get(),
          ]);
          return !refunds.empty || lock.exists;
        }));
        if (results.some(Boolean)) return true;
      }
      // Probe beyond an exact page boundary, using snapshot bounds even if the cursor is deleted.
      if (page.size < DELETION_REFUND_JOB_PAGE_SIZE) return false;
      cursor = page.docs[page.docs.length - 1];
    }
  } catch {
    // Read failures/technical limits are unresolved eligibility, never a no-refunds result.
    return true;
  }
}

import { FieldPath, type Firestore, type DocumentSnapshot } from "firebase-admin/firestore";
import { isTerminalForAccountDeletion } from "./matching/jobStatusVocabulary";

export const DELETION_JOB_PAGE_SIZE = 50;
export const DELETION_JOB_MAX_PER_ROLE = 200;

/**
 * FULL-044: inspect scoped participation rows, NOT a list of known active statuses. An active cloud
 * spelling, missing status or a newly introduced state must not make the job invisible to deletion.
 * These are synchronous eligibility budgets, not erasure scope. Oversize/unreadable accounts need
 * assisted review. No job mutation, terminal financial clearance, or deletion/write fence is supplied.
 */
export async function hasDeletionJobBlocker(db: Firestore, uid: string): Promise<boolean> {
  try {
    for (const field of ["postedByUid", "assignedProviderUid"] as const) {
      let count = 0;
      let cursor: DocumentSnapshot | null = null;
      for (;;) {
        let query = db.collection("jobs").where(field, "==", uid)
          .orderBy(FieldPath.documentId()).limit(DELETION_JOB_PAGE_SIZE);
        if (cursor) query = query.startAfter(cursor);
        const page = await query.get();
        count += page.size;
        if (count > DELETION_JOB_MAX_PER_ROLE) return true;
        if (page.docs.some(job => !isTerminalForAccountDeletion(job.get("status")))) return true;
        if (page.size < DELETION_JOB_PAGE_SIZE) break;
        cursor = page.docs[page.docs.length - 1];
      }
    }
    return false;
  } catch {
    // Failed discovery is unresolved eligibility, never proof that all the person's jobs are closed.
    return true;
  }
}

/** Why a server-side discovery of posted jobs could not be completed. */
export type PostedJobDiscoveryFailure = "read_failed" | "too_many_jobs";

/**
 * FULL-045: the set of jobs in which a field equals `uid`, discovered from the server, not supplied by
 * the caller. The deletion callable used to accept a caller-supplied, capped `jobIds` list and purge only
 * those jobs; a posted job the caller omitted kept its Storage photos, chat messages and document, so
 * "client-supplied capped job IDs" could not define the erasure scope.
 *
 * This reuses the same bounded cursor paging as `hasDeletionJobBlocker` and the same per-role budget,
 * because the two are the same inventory: `hasDeletionJobBlocker` already refused deletion above this
 * budget, so a healthy account returns `ok: true`. A read failure or an overflow (for example a job
 * inserted between the blocker check and this discovery) returns `ok: false` so the caller fails closed
 * and removes nothing rather than purging a partial scope.
 *
 * This function only READS; it never deletes, clears financial evidence, or writes the deletion fence.
 */
async function discoverJobIdsByField(
  db: Firestore,
  uid: string,
  field: "postedByUid" | "assignedProviderUid"
): Promise<{ ok: true; jobIds: string[] } | { ok: false; reason: PostedJobDiscoveryFailure }> {
  try {
    const jobIds: string[] = [];
    let count = 0;
    let cursor: DocumentSnapshot | null = null;
    for (;;) {
      let query = db.collection("jobs").where(field, "==", uid)
        .orderBy(FieldPath.documentId()).limit(DELETION_JOB_PAGE_SIZE);
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      for (const job of page.docs) jobIds.push(job.id);
      count += page.size;
      if (count > DELETION_JOB_MAX_PER_ROLE) return { ok: false, reason: "too_many_jobs" };
      if (page.size < DELETION_JOB_PAGE_SIZE) break;
      cursor = page.docs[page.docs.length - 1];
    }
    return { ok: true, jobIds };
  } catch {
    // An unreadable inventory is incomplete erasure scope, never proof that there are no jobs.
    return { ok: false, reason: "read_failed" };
  }
}

/** The set of jobs this account POSTED, discovered server-side (FULL-045). */
export async function discoverPostedJobIds(
  db: Firestore,
  uid: string
): Promise<{ ok: true; jobIds: string[] } | { ok: false; reason: PostedJobDiscoveryFailure }> {
  return discoverJobIdsByField(db, uid, "postedByUid");
}

/**
 * The set of jobs this account was ASSIGNED to, discovered server-side (FULL-045). The deletion callable
 * previously read this inventory with a hard `.limit(200)` and no overflow check, so a worker whose
 * assigned history exceeded the cap (or raced the blocker check) could leave their own chat messages
 * behind. These jobs are the OTHER party's; only the account's own messages are purged, and the job
 * document and its Storage are never deleted.
 */
export async function discoverAssignedJobIds(
  db: Firestore,
  uid: string
): Promise<{ ok: true; jobIds: string[] } | { ok: false; reason: PostedJobDiscoveryFailure }> {
  return discoverJobIdsByField(db, uid, "assignedProviderUid");
}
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

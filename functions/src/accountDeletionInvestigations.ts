import { FieldPath, type Firestore, type DocumentSnapshot } from "firebase-admin/firestore";
import { REPORT_STATUS } from "./reports";

export const DELETION_REPORT_PAGE_SIZE = 50;
export const DELETION_REPORT_MAX_PER_ROLE = 200;

/**
 * FULL-044: a subject/reporter must not erase identity while a moderation investigation needs it.
 * Inspect scoped reports rather than filtering known live statuses: missing/new states need review.
 * Terminal moderation decisions clear ONLY this investigation check, never financial obligations.
 * Wallet reconciliation cases have no implemented closure workflow; any matching case needs review.
 * Technical budgets/read failures block BEFORE purge, not a partial-success or indefinite hold.
 * This is not a complete investigation inventory, legal-policy decision or deletion/write fence.
 */
export async function hasDeletionInvestigationBlocker(db: Firestore, uid: string): Promise<boolean> {
  try {
    const walletCases = await db.collection("reconciliation_cases")
      .where("subjectId", "==", uid).where("subjectType", "==", "WALLET").limit(1).get();
    if (!walletCases.empty) return true;
    for (const field of ["subjectUid", "reportedBy"] as const) {
      let count = 0;
      let cursor: DocumentSnapshot | null = null;
      for (;;) {
        let query = db.collection("reports").where(field, "==", uid)
          .orderBy(FieldPath.documentId()).limit(DELETION_REPORT_PAGE_SIZE);
        if (cursor) query = query.startAfter(cursor);
        const page = await query.get();
        count += page.size;
        if (count > DELETION_REPORT_MAX_PER_ROLE) return true;
        if (page.docs.some(report => report.get("status") !== REPORT_STATUS.actioned &&
          report.get("status") !== REPORT_STATUS.dismissed)) return true;
        if (page.size < DELETION_REPORT_PAGE_SIZE) break;
        cursor = page.docs[page.docs.length - 1];
      }
    }
    return false;
  } catch {
    return true; // unavailable eligibility is not proof of no investigations
  }
}

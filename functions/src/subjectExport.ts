import { FieldPath, Timestamp, type Firestore, type Query, type DocumentSnapshot } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v1/https";
import { sanitiseGuarantorForExport } from "./compliance";
import { sanitiseGuarantorSubmissionForExport } from "./pii";

// Technical synchronous-response budgets, NOT a retention/eligibility policy. An oversized export
// must go through support-assisted delivery. Never return a truncated prefix as a completed copy.
export const EXPORT_PAGE_SIZE = 100;
export const EXPORT_MAX_RECORDS = 5_000;
export const EXPORT_MAX_QUERIES = 256;
export const EXPORT_MAX_BYTES = 4 * 1024 * 1024;

type Row = Record<string, unknown>;
const PAYMENT_FIELDS = ["jobId", "transactionId", "payoutId", "refundRef", "workerId", "clientUid",
  "provider", "status", "amount", "currency", "payoutKind", "createdAt", "updatedAt", "completedAt",
  "verifiedAt", "escrowAppliedAt", "commissionUgx", "maintenanceUgx", "platformFeeUgx"];
const QUOTE_FIELDS = ["jobId", "workerId", "workerName", "proposedRate", "proposedHours", "totalQuoteMinor",
  "notes", "status", "submittedAt", "respondedAt"];
const CHAT_FIELDS = ["senderId", "text", "timestamp"];
function pick(row: Row, fields: readonly string[]): Row {
  return Object.fromEntries(fields.filter(key => Object.prototype.hasOwnProperty.call(row, key))
    .map(key => {
      const value = row[key];
      if (!(value === null || typeof value === "string" || typeof value === "boolean" ||
          (typeof value === "number" && Number.isFinite(value)) || value instanceof Timestamp)) {
        throw new HttpsError("failed-precondition", "A stored record needs review before export. No partial copy was delivered; contact support.");
      }
      return [key, value];
    }));
}
function limitExceeded(): never {
  throw new HttpsError("resource-exhausted",
    "Your information exceeds the synchronous export limit. No partial copy was delivered. Contact support for a complete assisted export.");
}

/**
 * Exhaust the listed queries in document-name order. Missing/deleted cursor documents do not reset
 * paging: snapshot bounds carry their values. This is NOT a database-wide point-in-time snapshot;
 * concurrent inserts before a cursor/deletions can change membership. The manifest says so.
 * Auth/verification gates belong to the callable and must run before invoking this collector.
 */
export async function collectSubjectExport(db: Firestore, uid: string) {
  let records = 0;
  let queries = 0;
  let bytes = 0;
  const counts: Record<string, number> = {};
  const account = (value: unknown) => {
    records++;
    bytes += Buffer.byteLength(JSON.stringify(value), "utf8");
    if (records > EXPORT_MAX_RECORDS || bytes > EXPORT_MAX_BYTES) limitExceeded();
  };
  const probe = () => { if (++queries > EXPORT_MAX_QUERIES) limitExceeded(); };
  async function single(path: string, id: string, project: (row: Row) => Row | null = row => row): Promise<Row | null> {
    probe();
    const snapshot = await db.collection(path).doc(id).get();
    if (!snapshot.exists) { counts[path] = 0; return null; }
    const row = project({ ...snapshot.data(), id: snapshot.id });
    account(row); counts[path] = 1;
    return row;
  }
  async function rows(label: string, source: Query, project: (row: Row) => Row = row => row): Promise<Row[]> {
    const result: Row[] = [];
    let cursor: DocumentSnapshot | null = null;
    for (;;) {
      probe();
      // Look beyond an exact page boundary rather than guessing that a full page means EOF.
      let page = source.orderBy(FieldPath.documentId()).limit(EXPORT_PAGE_SIZE);
      if (cursor) page = page.startAfter(cursor);
      const snapshot = await page.get();
      for (const doc of snapshot.docs) {
        const row = project({ ...doc.data(), id: doc.id });
        account(row); result.push(row);
      }
      if (snapshot.size < EXPORT_PAGE_SIZE) break;
      cursor = snapshot.docs[snapshot.docs.length - 1];
    }
    counts[label] = result.length;
    return result;
  }
  const own = (collection: string, field: string) => db.collection(collection).where(field, "==", uid);
  const financial = (row: Row): Row => ({ id: row.id, ...pick(row, PAYMENT_FIELDS) });
  const profile = await single("users", uid);
  const jobsPosted = await rows("jobsPosted", own("jobs", "postedByUid"));
  const jobsAssigned = await rows("jobsAssigned", own("jobs", "assignedProviderUid"));
  const disputes = await rows("disputes", own("disputes", "reportedBy"));
  const reports = await rows("reports", own("reports", "reportedBy"));
  const notifications = await rows("notifications", own("notifications", "userId"));
  const payouts = await rows("payouts", own("payouts", "workerId"), financial);
  const legacyPayouts = await rows("legacyPayouts", own("momo_payouts", "workerId"), financial);
  const collections = await rows("collections", own("momo_transactions", "clientUid"), financial);
  const quotes = await rows("quotes", own("job_quotes", "workerId"), row => ({ id: row.id, ...pick(row, QUOTE_FIELDS) }));
  const guarantorSubmission = await single("guarantor_submissions", uid, sanitiseGuarantorSubmissionForExport);
  const guarantors = await rows("guarantors", own("guarantors", "workerKycId"), sanitiseGuarantorForExport);
  const consents = await rows("consents", db.collection("users").doc(uid).collection("consents"), row => ({ ...row, version: row.id }));
  const guarantorConsents = await rows("guarantorConsents", db.collection("users").doc(uid).collection("guarantor_consents"), row => ({ ...row, version: row.id }));

  // Refund rows do not carry a reliable subject uid. Resolve them through SERVER-owned parent jobs,
  // not a caller-provided job list, and never disclose the client's refund to the assigned worker.
  const refunds: Row[] = [];
  for (const job of jobsPosted) {
    refunds.push(...await rows(`refunds:${job.id}`, db.collection("refunds").where("jobId", "==", job.id), financial));
  }
  const chatMessages: Row[] = [];
  const jobs = new Map([...jobsPosted, ...jobsAssigned].map(job => [String(job.id), job]));
  for (const jobId of [...jobs.keys()].sort()) {
    chatMessages.push(...await rows(`messages:${jobId}`, db.collection("jobs").doc(jobId).collection("messages"),
      row => ({ id: row.id, jobId, ...pick(row, CHAT_FIELDS) })));
  }
  counts.refunds = refunds.length;
  counts.chatMessages = chatMessages.length;
  const body = {
    profile, jobsPosted, jobsAssigned, disputes, reports, notifications, payouts, legacyPayouts,
    collections, refunds, quotes, chatMessages, guarantorSubmission, guarantors, consents, guarantorConsents,
    manifest: {
      version: 1,
      coverage: "LISTED_QUERIES_ONLY",
      listedQueriesExhausted: true,
      snapshotConsistent: false,
      counts,
      // Explicit omissions are NOT a declaration that no such records exist. Complete rights-request
      // fulfilment still requires an operator inventory/review; never describe this as all account data.
      requiresOperatorReview: true,
      omittedRecordTypes: ["identity_and_training_records", "job_agreements", "reviews", "safety_incidents",
        "operator_and_investigation_records", "storage_file_contents", "historical_job_assignment_aliases",
        "disputes_and_reports_not_authored_by_subject", "authored_chat_on_jobs_no_longer_assigned"],
      redactions: ["third_party_guarantor_identifiers", "financial_provider_payloads_and_phone_numbers",
        "chat_fields_other_than_sender_text_timestamp", "quote_fields_not_in_projection", "other_unlisted_record_types_and_fields"],
      limits: { records: EXPORT_MAX_RECORDS, queries: EXPORT_MAX_QUERIES, bytes: EXPORT_MAX_BYTES },
    },
  };
  assertExportResponseFits(body);
  return body;
}

/** Also check the final envelope/retention/receipt, not just individual collected rows. */
export function assertExportResponseFits(body: unknown): void {
  if (Buffer.byteLength(JSON.stringify(body), "utf8") > EXPORT_MAX_BYTES) limitExceeded();
}

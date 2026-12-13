/**
 * REM-037: a dispute outlives the account of either party.
 *
 * ## The defect
 *
 * `deleteMyAccount` purged `disputes` by both `reportedBy` and `reportedUserId`, so deleting an account
 * destroyed every complaint **against** that account as well as every complaint it filed. That is
 * exactly backwards for the party a dispute exists to protect: a worker who has had three complaints
 * filed against them could delete their account and the complaints would go with it. The safety desk's
 * queue emptied itself, and the dispute history of a job — which is what an arbitrator reads — vanished
 * with whoever closed their account first.
 *
 * ## The constraint on the fix
 *
 * Keeping the document as-is would be the opposite failure: the departing account's name, phone number
 * and free-text accusation stay readable forever, which is the personal data erasure exists to remove.
 * So the record is **kept and redacted**: the complaint (its reason, the job, the timeline, the
 * resolution and the money) survives, and every field that identifies the departed person is replaced.
 *
 * The redaction is a pure function so that what survives is reviewable in one place rather than inferred
 * from a for-loop in the middle of a 400-line purge.
 */

/** What replaces an identified person. Not empty: an empty string reads as "no complaint". */
export const REDACTED = "[deleted account]";

/**
 * Fields that describe the *complainant* -- the person who filed it and wrote the words.
 *
 * Only these are cleared when the reporter departs. Everything not listed survives untouched, which is
 * the point: `disputeReason`, `jobId`, `status`, `resolutionType`, `resolutionAmount` and the timestamps
 * are what the record is *for*.
 */
const REPORTER_FIELDS = [
  "reportedBy",
  "reporterName",
  "reporterPhone",
  "description",
  "evidenceUrlsCsv",
] as const;

/**
 * Fields that describe the *subject* of the complaint.
 *
 * Cleared only when the subject is the departing account. When somebody else filed the complaint, this is
 * the one fact the desk needs and it must survive -- but as an opaque id, never as a name or a phone.
 */
const SUBJECT_FIELDS = ["reportedUserId", "reportedUserPhone"] as const;

/**
 * Redact one dispute document for a departing account.
 *
 * Fields are only cleared when they name the departing account. A dispute between two other people that
 * merely mentions the uid somewhere is not touched, and a dispute where the departing user is the
 * reporter keeps the reported party's uid — the desk still needs to know whom the complaint was about.
 *
 * @param dispute the stored document.
 * @param uid the account being deleted.
 * @returns the redacted document, plus whether anything changed.
 */
export function redactDisputeForDeletion(
  dispute: Record<string, unknown>,
  uid: string
): { redacted: Record<string, unknown>; changed: boolean } {
  const redacted: Record<string, unknown> = { ...dispute };
  let changed = false;

  const isReporter = dispute["reportedBy"] === uid;
  const isSubject = dispute["reportedUserId"] === uid;

  // A dispute that names the departing account in neither field is not this account's business: leave it
  // alone rather than redacting a stranger's complaint because it happened to be selected.
  if (!isReporter && !isSubject) return { redacted, changed: false };

  const clear = (field: string) => {
    const value = redacted[field];
    if (value === undefined || value === "") return;
    redacted[field] = REDACTED;
    changed = true;
  };

  // The complainant's own words and contact details go, whoever else is on the record.
  if (isReporter) for (const field of REPORTER_FIELDS) clear(field);
  // The subject's identity goes only if the subject is the one leaving. Otherwise the desk keeps the id
  // of the person the complaint was about, because that is what the complaint is for.
  if (isSubject) for (const field of SUBJECT_FIELDS) clear(field);

  // Free text is where a name, a phone number or an address actually appears in practice; the structured
  // fields are the easy half. The description and the evidence links are both cleared above.
  redacted["redactedForDeletion"] = true;
  redacted["redactedAt"] = null; // written by the caller with a server timestamp
  changed = true;

  return { redacted, changed };
}

/**
 * Whether the purge should delete or redact a dispute.
 *
 * Suspended only for the empty case: a dispute filed by the departing account against *nobody* and with
 * no other party has no reader left, but that shape should not exist and deleting it silently would hide
 * the fact that it did.
 */
export function shouldRedact(dispute: Record<string, unknown>, uid: string): boolean {
  return dispute["reportedBy"] === uid || dispute["reportedUserId"] === uid;
}

/**
 * The message shown to the deleting user about their disputes.
 *
 * Erasure notice honesty: the user is told the complaint records are kept in redacted form, not that
 * "everything" was deleted. A notice that overstates deletion is a misrepresentation to the person
 * asking, and it is the one person the notice exists for.
 */
export function retainedDisputeNotice(): { category: string; reason: string; retentionDays: number } {
  return {
    category: "complaint and dispute records",
    reason:
      "A dispute is a record about a job and about the other party as much as about you, so it is kept " +
      "in redacted form: the accusation, timeline and outcome remain, and your identity is replaced",
    retentionDays: 2555,
  };
}

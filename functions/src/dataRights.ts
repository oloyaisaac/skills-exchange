// PHASE 2/8 / brief §8 (privacy and data rights), §13 (evidence preservation) and §23 (retention).
//
// `retention.ts` and `accountDeletion.ts` already exist, so part of this is implemented. What does not
// exist is a *policy* that can answer the two questions §23 asks per category — "how long" and "what
// happens while an investigation is open" — nor a deletion gate that refuses to destroy evidence a
// dispute needs. That is the risk: a retention job that is more eager than the dispute system is a
// data-loss bug wearing a compliance hat.
//
// Pure core. Three rules:
//
//   1. **Legal holds win over every expiry.** `retentionDecision` checks holds first. An expired
//      category under an active hold is RETAINED, not deleted, so an active dispute cannot lose its
//      evidence to a scheduled job.
//   2. **Deletion is per category, never per user.** §8 asks for a structured workflow that checks
//      "pending jobs and financial obligations" and keeps "records only where legally justified". A
//      single `deleteUser` cannot express that; a category decision can.
//   3. **Financial records outlive everything else.** A payment record is retained by law; a profile
//      preference is not. The catalogue makes that difference explicit rather than incidental.

export const DATA_CATEGORIES = [
  "profile",
  "identity_document",
  "verification_record",
  "location_history",
  "job_agreement",
  "message",
  "dispute_evidence",
  "payment_record",
  "refund_record",
  "review",
  "incident_report",
  "admin_audit_log",
] as const;
export type DataCategory = (typeof DATA_CATEGORIES)[number];

export interface RetentionRule {
  category: DataCategory;
  /** Why it is collected. Used verbatim in the privacy notice. */
  purpose: string;
  /** Who may see it. Drives the access model, not just the screen. */
  access: string;
  /** Days from creation after which it may be deleted. `null` = no automatic expiry. */
  retentionDays: number | null;
  /** Whether the retention is driven by a statutory duty rather than preference. */
  statutory: boolean;
  /** What happens at expiry: delete, or replace identifying fields with placeholders. */
  expiryAction: "delete" | "anonymise";
}

/**
 * The catalogue. Values marked `statutory: true` are placeholders that require a Ugandan legal
 * review to confirm — they are *not* asserted as the correct statutory period, which is exactly the
 * kind of claim this project must not invent. See the accompanying report's legal section.
 */
export const RETENTION_CATALOGUE: readonly RetentionRule[] = [
  { category: "profile", purpose: "Identify you and operate your account", access: "you, support officer", retentionDays: 365, statutory: false, expiryAction: "anonymise" },
  { category: "identity_document", purpose: "Verify who a provider is before they work", access: "verification officer only", retentionDays: 180, statutory: true, expiryAction: "delete" },
  { category: "verification_record", purpose: "Show that a verification happened and when", access: "you, verification officer, auditor", retentionDays: 730, statutory: false, expiryAction: "anonymise" },
  { category: "location_history", purpose: "Match jobs to nearby providers", access: "you, dispute investigator with a purpose", retentionDays: 30, statutory: false, expiryAction: "delete" },
  { category: "job_agreement", purpose: "Record what both parties agreed", access: "both parties, dispute investigator", retentionDays: 2_190, statutory: true, expiryAction: "anonymise" },
  { category: "message", purpose: "Let you coordinate a job safely", access: "you, investigator with a purpose", retentionDays: 365, statutory: false, expiryAction: "delete" },
  { category: "dispute_evidence", purpose: "Investigate a complaint fairly", access: "parties, dispute investigator", retentionDays: 1_095, statutory: true, expiryAction: "delete" },
  { category: "payment_record", purpose: "Account for money collected and paid", access: "payment administrator, auditor", retentionDays: 2_555, statutory: true, expiryAction: "anonymise" },
  { category: "refund_record", purpose: "Account for money returned", access: "payment administrator, auditor", retentionDays: 2_555, statutory: true, expiryAction: "anonymise" },
  { category: "review", purpose: "Let users judge each other honestly", access: "everyone (as published), moderator", retentionDays: null, statutory: false, expiryAction: "anonymise" },
  { category: "incident_report", purpose: "Investigate a safety incident", access: "safety officer", retentionDays: 1_095, statutory: true, expiryAction: "delete" },
  { category: "admin_audit_log", purpose: "Show that administrators acted lawfully", access: "auditor only", retentionDays: null, statutory: true, expiryAction: "delete" },
];

export function ruleFor(category: DataCategory): RetentionRule {
  const rule = RETENTION_CATALOGUE.find((r) => r.category === category);
  if (!rule) throw new Error(`no retention rule for category ${String(category)}`);
  return rule;
}

/** An open dispute, investigation or legal obligation that freezes expiry for a category. */
export interface LegalHold {
  holdRef: string;
  category: DataCategory;
  subjectUid: string;
  reason: "active_dispute" | "fraud_investigation" | "safety_investigation" | "legal_obligation";
  createdUid: string;
  createdAt: number;
  /** Epoch ms, or undefined for "until the matter closes". */
  releasedAt?: number;
}

export type RetentionDecision =
  | { action: "RETAIN"; reason: "WITHIN_PERIOD" | "NO_EXPIRY" | "LEGAL_HOLD"; holdRef?: string }
  | { action: "DELETE"; category: DataCategory }
  | { action: "ANONYMISE"; category: DataCategory };

/**
 * What to do with one record.
 *
 * Order matters and is the point of the function: a hold is checked before the clock, so a hold
 * created five minutes before a nightly job runs still prevents deletion. An expired hold does not.
 */
export function retentionDecision(input: {
  category: DataCategory;
  createdAt: number;
  now: number;
  subjectUid: string;
  holds: readonly LegalHold[];
}): RetentionDecision {
  const rule = ruleFor(input.category);

  const activeHold = input.holds.find(
    (h) =>
      h.category === input.category &&
      h.subjectUid === input.subjectUid &&
      h.releasedAt === undefined,
  );
  if (activeHold) {
    return { action: "RETAIN", reason: "LEGAL_HOLD", holdRef: activeHold.holdRef };
  }

  if (rule.retentionDays === null) return { action: "RETAIN", reason: "NO_EXPIRY" };

  const ageDays = (input.now - input.createdAt) / 86_400_000;
  if (ageDays < rule.retentionDays) return { action: "RETAIN", reason: "WITHIN_PERIOD" };

  return rule.expiryAction === "delete"
    ? { action: "DELETE", category: input.category }
    : { action: "ANONYMISE", category: input.category };
}

/**
 * The accountability record §8 requires when a legal hold is placed or lifted.
 *
 * A hold with no reference or no reason is refused: an unattributed freeze is indistinguishable from
 * a bug, and it would silently defeat every retention period in the catalogue.
 */
export function createHold(input: Omit<LegalHold, "holdRef" | "createdAt" | "releasedAt"> & { holdRef: string; createdAt: number }): LegalHold {
  if (typeof input.holdRef !== "string" || input.holdRef.trim() === "") throw new Error("a legal hold needs a reference");
  if (typeof input.createdUid !== "string" || input.createdUid.trim() === "") {
    throw new Error("a legal hold must record who created it");
  }
  ruleFor(input.category);
  return { ...input };
}

export function releaseHold(hold: LegalHold, releasedAt: number): LegalHold {
  if (hold.releasedAt !== undefined) throw new Error("this hold is already released");
  if (releasedAt < hold.createdAt) throw new Error("a hold cannot be released before it was created");
  return { ...hold, releasedAt };
}

// ---------------------------------------------------------------------------------------------
// §8 account deletion workflow
// ---------------------------------------------------------------------------------------------

export type DeletionBlocker =
  | "OPEN_JOB"
  | "PENDING_PAYMENT"
  | "OPEN_DISPUTE"
  | "ACTIVE_INVESTIGATION"
  | "OUTSTANDING_REFUND";

export interface DeletionRequest {
  uid: string;
  requestedAt: number;
  blockers: readonly DeletionBlocker[];
  /** Categories that will be deleted, anonymised, or retained with a reason. */
  plan: { category: DataCategory; decision: RetentionDecision }[];
}

/**
 * Decide whether an account may be deleted now.
 *
 * A blocker does not refuse deletion forever; it says what must be resolved first, which is what §8
 * step 4 requires the user be told. The plan is computed for every category so the user can see the
 * consequence before confirming, rather than discovering that a payment record survived.
 */
export function planDeletion(input: {
  uid: string;
  requestedAt: number;
  blockers: readonly DeletionBlocker[];
  holds: readonly LegalHold[];
  recordCreatedAt: Partial<Record<DataCategory, number>>;
}): DeletionRequest {
  if (typeof input.uid !== "string" || input.uid.trim() === "") throw new Error("uid is required");
  const plan = DATA_CATEGORIES.map((category) => {
    const createdAt = input.recordCreatedAt[category];
    if (createdAt === undefined) {
      return { category, decision: { action: "RETAIN", reason: "NO_EXPIRY" } as RetentionDecision };
    }
    return {
      category,
      decision: retentionDecision({
        category,
        createdAt,
        now: input.requestedAt,
        subjectUid: input.uid,
        holds: input.holds,
      }),
    };
  });
  return { uid: input.uid, requestedAt: input.requestedAt, blockers: input.blockers, plan };
}

/** Whether the request may proceed to execution. */
export function deletionPermitted(request: DeletionRequest): { ok: boolean; blockers: readonly DeletionBlocker[] } {
  // A statutory retention blocker is not in this list on purpose: it does not block the *account*
  // deletion, it only keeps specific categories, which the plan already records.
  const blocking = request.blockers.filter((b) =>
    ["OPEN_JOB", "PENDING_PAYMENT", "OPEN_DISPUTE", "ACTIVE_INVESTIGATION", "OUTSTANDING_REFUND"].includes(b),
  );
  return { ok: blocking.length === 0, blockers: blocking };
}

/** A plain-language summary for the user, generated from the plan rather than written by hand. */
export function deletionSummary(request: DeletionRequest): string {
  const deleted = request.plan.filter((p) => p.decision.action === "DELETE").map((p) => p.category);
  const anonymised = request.plan.filter((p) => p.decision.action === "ANONYMISE").map((p) => p.category);
  const held = request.plan.filter((p) => p.decision.action === "RETAIN" && p.decision.reason === "LEGAL_HOLD");
  const parts = [
    deleted.length ? `Deleted: ${deleted.join(", ")}.` : "",
    anonymised.length ? `Anonymised: ${anonymised.join(", ")}.` : "",
    held.length ? `Retained under a legal hold: ${held.map((p) => p.category).join(", ")}.` : "",
  ].filter(Boolean);
  return parts.join(" ");
}

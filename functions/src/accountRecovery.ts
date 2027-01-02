/**
 * Account recovery (T7): a way back in when the only credential is lost.
 *
 * The platform signs people in with a phone number and an OTP. That is one credential, and in Uganda it
 * is a SIM: a stolen handset, a lost SIM, a number reassigned by the carrier, or a person who moved
 * networks is locked out PERMANENTLY. There is no email fallback, no password, and no second factor. The
 * master audit names this explicitly -- "no permanent lockout" -- and the requirement is not merely
 * "someone can help": a recovery path that a support agent can improvise over the phone is a social
 * engineering channel into every account on the platform.
 *
 * ## The shape of the problem
 *
 * Whoever controls the recovery decision controls the account. So the decision must not be made by a
 * person reading a message; it must be made against EVIDENCE the operator collects, by a workflow that
 * records who decided and why, and with a delay that gives a genuine owner time to object. Two failure
 * directions matter equally:
 *
 *   - **Too easy** and an attacker takes over an account: a support agent asks "what is your name and
 *     district", the attacker answers from the public profile, and the payout destination moves.
 *   - **Too hard** and a real person loses their work history, their rating and their earnings record --
 *     the things that make the platform worth using -- because they changed networks.
 *
 * ## What this module does NOT do
 *
 * It does not move a number, reset a session, or change a credential. It produces a DECISION about
 * whether those are permitted, from evidence, for an operator to carry out with the Admin SDK. Keeping
 * the decision pure keeps it testable, and keeps the privileged operation in one audited place.
 */

/** What a person is asking for. Narrow on purpose: each has a different evidence bar. */
export const RECOVERY_KINDS = [
  /** Same person, new number. The common case. */
  "NUMBER_CHANGE",
  /** The SIM is gone and they cannot receive an OTP at all. */
  "SIM_LOST",
  /** Signed in on a new device, existing number still works. */
  "DEVICE_CHANGE",
] as const;
export type RecoveryKind = (typeof RECOVERY_KINDS)[number];

/** Evidence an operator can collect. Weighted: possession of a working credential beats a claim. */
export const EVIDENCE_KINDS = [
  /** An OTP was successfully received at a number the account ALREADY has on file. Decisive. */
  "OTP_AT_KNOWN_NUMBER",
  /** The applicant knows the ID document the KYC record was approved against. Strong. */
  "ID_DOCUMENT_MATCH",
  /** The account's own job history and counterparties corroborate the claim. Moderate. */
  "JOB_HISTORY_CORROBORATION",
  /** A guarantor recorded on the account vouches for the applicant. Moderate. */
  "GUARANTOR_VOUCH",
  /** The applicant states facts only the owner would know (last job, counterparty name). Weak alone. */
  "SECURITY_QUESTIONS",
  /** Nothing verifiable. */
  "SELF_DECLARATION",
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/**
 * How much each kind counts, out of 100.
 *
 * Chosen so that NO single weak check can reach the bar, and one decisive check can. `SELF_DECLARATION`
 * is worth nothing deliberately: it is recorded because refusing to record it would mean the operator's
 * notes disagree with the system, not because it is evidence.
 */
export const EVIDENCE_WEIGHT: Record<EvidenceKind, number> = {
  OTP_AT_KNOWN_NUMBER: 60,
  ID_DOCUMENT_MATCH: 45,
  JOB_HISTORY_CORROBORATION: 25,
  GUARANTOR_VOUCH: 25,
  SECURITY_QUESTIONS: 10,
  SELF_DECLARATION: 0,
};

/**
 * The bar for granting a recovery, per kind.
 *
 * `SIM_LOST` is highest because the OTP route is unavailable by definition, so the evidence is entirely
 * documentary. `DEVICE_CHANGE` is lowest because the existing number still receives OTPs, which is what
 * `OTP_AT_KNOWN_NUMBER` represents.
 */
export const RECOVERY_THRESHOLD: Record<RecoveryKind, number> = {
  NUMBER_CHANGE: 55,
  SIM_LOST: 70,
  DEVICE_CHANGE: 30,
};

export const RECOVERY_STATUSES = [
  "SUBMITTED",
  "AWAITING_EVIDENCE",
  "UNDER_REVIEW",
  "GRANTED",
  "REFUSED",
  "WITHDRAWN",
] as const;
export type RecoveryStatus = (typeof RECOVERY_STATUSES)[number];

export interface RecoveryEvidence {
  kind: EvidenceKind;
  /** Who collected it, and when. An unevidenced assertion is not evidence. */
  collectedBy: string;
  collectedAt: number;
  /** A short reference to whatever backs the claim (a KYC record id, a call reference). Never the evidence itself. */
  reference: string;
}

export interface RecoveryRequest {
  kind: RecoveryKind;
  status: RecoveryStatus;
  evidence: RecoveryEvidence[];
  /** Epoch millis the request was filed. */
  submittedAt: number;
  /** Epoch millis the account's owner was last active, used for the objection window. */
  lastOwnerActivityAt?: number;
}

/**
 * The objection window.
 *
 * A genuine owner whose account is being taken over is the ONLY person who can stop it, and they can
 * only do that if they are still receiving messages at the old number and are given time. A recovery
 * granted instantly is a recovery granted without that chance.
 *
 * 24 hours for a number change; 48 for a lost SIM, because that is the case an attacker is most likely
 * to manufacture (there is no OTP to disprove it).
 */
export const OBJECTION_WINDOW_MS: Record<RecoveryKind, number> = {
  NUMBER_CHANGE: 24 * 60 * 60_000,
  SIM_LOST: 48 * 60 * 60_000,
  DEVICE_CHANGE: 0,
};

export type RecoveryDecision =
  | { kind: "GRANT"; score: number; reason: string; requiresDualApproval: boolean }
  | { kind: "AWAIT"; score: number; reason: string }
  | { kind: "REFUSE"; score: number; reason: string };

/**
 * SAFETY-014: who has reviewed a recovery request, and who filed it -- read from the persisted
 * record. Separation of duties is decided from these values: an operator present in the reviewer
 * set may not also decide the same request.
 *
 * This extraction lived in `index.ts`, throwing `HttpsError` inline, which made the rule
 * untestable without a callable context. It is pure here and malformed history is a typed refusal;
 * the callable turns that refusal into its existing failed-precondition error, unchanged.
 */
export type RecoveryReviewerExtraction =
  | { ok: true; reviewers: ReadonlySet<string> }
  | { ok: false; reason: "MALFORMED_REVIEW_HISTORY" };

export function extractRecoveryReviewers(request: {
  reviewedBy?: unknown;
  reviewLog?: unknown;
}): RecoveryReviewerExtraction {
  const reviewers = new Set<string>();
  const addReviewer = (value: unknown): boolean => {
    if (typeof value !== "string" || !value.trim() || value !== value.trim()) return false;
    reviewers.add(value);
    return true;
  };
  if (request.reviewedBy !== undefined && !addReviewer(request.reviewedBy)) {
    return { ok: false, reason: "MALFORMED_REVIEW_HISTORY" };
  }
  const log = request.reviewLog;
  if (log !== undefined) {
    if (!Array.isArray(log)) return { ok: false, reason: "MALFORMED_REVIEW_HISTORY" };
    for (const entry of log) {
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        return { ok: false, reason: "MALFORMED_REVIEW_HISTORY" };
      }
      if (!addReviewer((entry as Record<string, unknown>).reviewedBy)) {
        return { ok: false, reason: "MALFORMED_REVIEW_HISTORY" };
      }
    }
  }
  return { ok: true, reviewers };
}

/** The applicant of a recovery, under either field name the writers have used. */
export function extractRecoveryApplicant(request: {
  applicantUid?: unknown;
  requestedBy?: unknown;
  uid?: unknown;
}): string {
  const applicant = request.applicantUid ?? request.requestedBy ?? request.uid;
  return typeof applicant === "string" ? applicant : "";
}

/** Sum of distinct evidence kinds. Duplicates count once: two notes of the same check are still one check. */
export function evidenceScore(evidence: RecoveryEvidence[]): number {
  const seen = new Set<EvidenceKind>();
  let total = 0;
  for (const item of evidence) {
    if (seen.has(item.kind)) continue;
    seen.add(item.kind);
    // An evidence item with no collector is not evidence -- it is a sentence in a form. Counting it would
    // let an operator grant a recovery by writing the word "OTP".
    if (!item.collectedBy || !item.reference) continue;
    total += EVIDENCE_WEIGHT[item.kind] ?? 0;
  }
  return Math.min(100, total);
}

/**
 * Decide a recovery request.
 *
 * `now` is supplied rather than read, so the objection window is testable and cannot drift with the
 * host's clock -- the same discipline `disputeWorkflow` uses for its deadlines.
 */
export function decideRecovery(request: RecoveryRequest, now: number): RecoveryDecision {
  if (request.status === "GRANTED") {
    return { kind: "REFUSE", score: evidenceScore(request.evidence), reason: "This request has already been granted." };
  }
  if (request.status === "WITHDRAWN") {
    return { kind: "REFUSE", score: evidenceScore(request.evidence), reason: "This request was withdrawn." };
  }

  const score = evidenceScore(request.evidence);
  const threshold = RECOVERY_THRESHOLD[request.kind];

  if (score < threshold) {
    return {
      kind: "REFUSE",
      score,
      reason:
        `Evidence scores ${score} of the ${threshold} required for a ${request.kind.toLowerCase().replace(/_/g, " ")}. ` +
        "Collect more before deciding; a recovery granted on a claim is an account takeover.",
    };
  }

  // The objection window. Not a formality: it is the only moment at which a genuine owner, still holding
  // the old number, can stop a takeover they did not ask for.
  const window = OBJECTION_WINDOW_MS[request.kind];
  const eligibleAt = request.submittedAt + window;
  if (now < eligibleAt) {
    return {
      kind: "AWAIT",
      score,
      reason:
        `Evidence is sufficient, but the objection window closes in ${Math.ceil((eligibleAt - now) / 3_600_000)} hour(s). ` +
        "The account owner is notified at their existing number during this window and may cancel.",
    };
  }

  // Dual approval for the cases that can move money or shed a verified identity. One operator's judgement
  // is not enough where an insider or a persuasive caller can be the whole attack; the second approver is
  // the control, so it is a property of the DECISION rather than a step the UI might skip.
  const requiresDualApproval = request.kind !== "DEVICE_CHANGE";
  return {
    kind: "GRANT",
    score,
    reason: requiresDualApproval
      ? `Evidence scores ${score} against a bar of ${threshold}, and the objection window has closed. A second approver is required.`
      : `Evidence scores ${score} against a bar of ${threshold}.`,
    requiresDualApproval,
  };
}

/** Whether a recovery has sat unattended long enough to need escalating. Support SLAs depend on this. */
export function isOverdue(request: RecoveryRequest, now: number, slaHours: number): boolean {
  const open: RecoveryStatus[] = ["SUBMITTED", "AWAITING_EVIDENCE", "UNDER_REVIEW"];
  if (!open.includes(request.status)) return false;
  return now - request.submittedAt > slaHours * 3_600_000;
}

/**
 * A public, non-committal acknowledgement for the applicant.
 *
 * Deliberately says nothing about the evidence collected or the score: telling an applicant "one more
 * piece of evidence gets you over the bar" is a checklist for an attacker, and telling them the score
 * lets them probe the threshold.
 */
export function applicantMessage(decision: RecoveryDecision): string {
  switch (decision.kind) {
    case "GRANT":
      return "Your recovery request has been approved. You will be contacted on the number you provided to complete it.";
    case "AWAIT":
      return "Your recovery request is being processed. We will contact you on the number you provided.";
    case "REFUSE":
      return "We could not approve this recovery request with the information provided. Reply to the support message to supply more.";
    default:
      return "Your recovery request has been received.";
  }
}

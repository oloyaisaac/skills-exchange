// PHASE 6 / brief §14 and §12: the dispute lifecycle and the cancellation policy.
//
// The repository has `disputeRetention.ts` (how long to keep a dispute) and a `DISPUTE_RESOLVE` audit
// action, but no lifecycle: there is no state machine, no response deadline, no appeal step, and no
// rule about evidence. Brief §14 lists fifteen steps and a fourteen-field record; this module is that
// record and its legal transitions.
//
// Pure core. Three properties are load-bearing:
//
//   1. **Money is never released because a status changed.** §14: "Do not automatically release
//      disputed funds merely because a job status changed." `settlementPermitted` is the only function
//      that may authorise a release, and it requires a decided, unappealed (or appeal-resolved)
//      dispute. This is deliberately the opposite of a status check.
//   2. **The clock is explicit.** Deadlines are computed and compared with a supplied `now`, so the
//      behaviour is testable and cannot drift with the host's timezone.
//   3. **A decision needs a reason and evidence.** A resolution without those cannot be appealed
//      meaningfully, which §14 requires and which an unexplained "REJECTED" silently defeats.

export const DISPUTE_CATEGORIES = [
  "non_completion",
  "partial_completion",
  "quality",
  "no_show",
  "damage",
  "overcharge",
  "safety",
  "fraud",
] as const;
export type DisputeCategory = (typeof DISPUTE_CATEGORIES)[number];

export const DISPUTE_STATUSES = [
  "SUBMITTED",
  "AWAITING_RESPONSE",
  "UNDER_INVESTIGATION",
  "DECIDED",
  "APPEALED",
  "RESOLVED",
  "WITHDRAWN",
] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

export const DISPUTE_OUTCOMES = ["REFUND_FULL", "REFUND_PARTIAL", "RELEASE_TO_PROVIDER", "NO_ACTION"] as const;
export type DisputeOutcome = (typeof DISPUTE_OUTCOMES)[number];

export interface EvidenceItem {
  evidenceRef: string;
  uploadedBy: string;
  uploadedAt: number;
  kind: "image" | "video" | "receipt" | "agreement" | "message" | "document";
  /** Bytes, for the size limit. */
  bytes: number;
  /** SHA-256, so an upload cannot be swapped after the fact. */
  contentHash: string;
}

export interface DisputeRecord {
  /** Internal Firestore/workflow identifier retained for existing callers and historical rows. */
  disputeRef: string;
  /** Public, server-minted support reference. Optional only when reading pre-reference historical rows. */
  reference?: string;
  jobRef: string;
  transactionRef?: string;
  raisedBy: string;
  respondentUid: string;
  category: DisputeCategory;
  description: string;
  submittedAt: number;
  responseDeadline: number;
  status: DisputeStatus;
  evidence: EvidenceItem[];
  response?: { body: string; submittedAt: number };
  assignedAdministrator?: string;
  /**
   * Administrators disqualified from deciding THIS dispute, and why.
   *
   * Overturning a decision reopens the investigation, and `decide` will accept whoever is assigned next --
   * so without this list the administrator the appeal just overruled can decide again and simply reach the
   * other verdict. That is not a theoretical loop: `decide` forces `assignedAdministrator` to be the decider,
   * and an overturn leaves that field untouched, so the SAME administrator is immediately eligible to
   * re-decide the dispute they just lost. A party who appeals successfully must not be handed back to the
   * same investigator.
   */
  recusedAdministrators?: Array<{ administratorUid: string; reason: string; at: number }>;
  investigationNotes?: string;
  decision?: {
    outcome: DisputeOutcome;
    reason: string;
    decidedAt: number;
    decidedBy: string;
    /** Whole UGX the outcome moves. Zero for NO_ACTION and RELEASE_TO_PROVIDER. */
    amountUgx: number;
  };
  appeal?: {
    submittedAt: number;
    grounds: string;
    decidedAt?: number;
    decidedBy?: string;
    outcome?: "UPHELD" | "OVERTURNED";
  };
  resolvedAt?: number;
}

const HASH = /^[0-9a-f]{64}$/;
export const MAX_EVIDENCE_BYTES = 25 * 1024 * 1024;
export const MAX_EVIDENCE_ITEMS = 40;

export interface OpenDisputeInput {
  disputeRef: string;
  jobRef: string;
  transactionRef?: string;
  raisedBy: string;
  respondentUid: string;
  category: DisputeCategory;
  description: string;
  submittedAt: number;
  responseWindowMs: number;
}

export function openDispute(input: OpenDisputeInput): DisputeRecord {
  if (!DISPUTE_CATEGORIES.includes(input.category)) {
    throw new Error(`unknown dispute category: ${String(input.category)}`);
  }
  for (const field of ["disputeRef", "jobRef", "raisedBy", "respondentUid"] as const) {
    if (typeof input[field] !== "string" || input[field].trim() === "") {
      throw new Error(`${field} is required`);
    }
  }
  if (input.raisedBy === input.respondentUid) {
    throw new Error("a dispute must be raised against the other party, not yourself");
  }
  if (typeof input.description !== "string" || input.description.trim().length < 20) {
    throw new Error("a dispute description must say what happened (at least 20 characters)");
  }
  if (!Number.isFinite(input.responseWindowMs) || input.responseWindowMs <= 0) {
    throw new Error("the response window must be a positive duration");
  }
  return {
    disputeRef: input.disputeRef,
    jobRef: input.jobRef,
    transactionRef: input.transactionRef,
    raisedBy: input.raisedBy,
    respondentUid: input.respondentUid,
    category: input.category,
    description: input.description.trim(),
    submittedAt: input.submittedAt,
    // §14 step 7: the deadline is recorded up front, not decided later.
    responseDeadline: input.submittedAt + input.responseWindowMs,
    status: "AWAITING_RESPONSE",
    evidence: [],
  };
}

export function addEvidence(
  dispute: DisputeRecord,
  item: EvidenceItem,
  actorUid: string,
): DisputeRecord {
  if (dispute.raisedBy !== actorUid && dispute.respondentUid !== actorUid) {
    throw new Error("only a party to the dispute may submit evidence");
  }
  if (dispute.status === "RESOLVED" || dispute.status === "WITHDRAWN") {
    throw new Error(`evidence cannot be added to a ${dispute.status} dispute`);
  }
  if (!HASH.test(item.contentHash)) throw new Error("evidence must carry a SHA-256 content hash");
  if (!Number.isSafeInteger(item.bytes) || item.bytes <= 0) throw new Error("evidence bytes must be positive");
  if (item.bytes > MAX_EVIDENCE_BYTES) {
    throw new Error(`evidence exceeds the ${MAX_EVIDENCE_BYTES} byte limit`);
  }
  if (dispute.evidence.length >= MAX_EVIDENCE_ITEMS) {
    throw new Error(`a dispute may carry at most ${MAX_EVIDENCE_ITEMS} evidence items`);
  }
  if (dispute.evidence.some((e) => e.contentHash === item.contentHash)) {
    throw new Error("this evidence has already been submitted");
  }
  return { ...dispute, evidence: [...dispute.evidence, item] };
}

export function respond(
  dispute: DisputeRecord,
  input: { body: string; submittedAt: number; actorUid: string },
): DisputeRecord {
  if (input.actorUid !== dispute.respondentUid) {
    throw new Error("only the respondent may reply to a dispute raised against them");
  }
  if (dispute.response !== undefined) throw new Error("a response has already been recorded");
  if (input.submittedAt > dispute.responseDeadline) {
    throw new Error("the response window has closed");
  }
  if (typeof input.body !== "string" || input.body.trim() === "") {
    throw new Error("a response must contain a statement");
  }
  return {
    ...dispute,
    response: { body: input.body.trim(), submittedAt: input.submittedAt },
    status: "UNDER_INVESTIGATION",
  };
}

export function assignAdministrator(
  dispute: DisputeRecord,
  input: { administratorUid: string; actorUid: string },
): DisputeRecord {
  if (input.actorUid === dispute.raisedBy || input.actorUid === dispute.respondentUid) {
    throw new Error("a party to a dispute cannot investigate it");
  }
  if (dispute.status === "RESOLVED" || dispute.status === "WITHDRAWN") {
    throw new Error(`cannot assign an administrator to a ${dispute.status} dispute`);
  }
  return { ...dispute, assignedAdministrator: input.administratorUid, status: "UNDER_INVESTIGATION" };
}

/** A decision requires an assigned investigator, a reason, and evidence on file. */
export function decide(
  dispute: DisputeRecord,
  input: { outcome: DisputeOutcome; reason: string; amountUgx: number; decidedBy: string; decidedAt: number },
): DisputeRecord {
  if (!DISPUTE_OUTCOMES.includes(input.outcome)) {
    throw new Error(`unknown dispute outcome: ${String(input.outcome)}`);
  }
  if (!dispute.assignedAdministrator) {
    throw new Error("a dispute must have an assigned administrator before it is decided");
  }
  if (input.decidedBy !== dispute.assignedAdministrator) {
    throw new Error("only the assigned administrator may decide this dispute");
  }
  if (input.decidedBy === dispute.raisedBy || input.decidedBy === dispute.respondentUid) {
    throw new Error("a party to a dispute cannot decide it");
  }
  // An administrator whose decision was overturned on appeal may not decide this dispute again. Without this
  // the appeal was a formality: the overturn reopens the investigation and leaves `assignedAdministrator`
  // pointing at the very person who was overruled, so `decide` would accept them straight back.
  const recusal = (dispute.recusedAdministrators ?? []).find((entry) => entry.administratorUid === input.decidedBy);
  if (recusal) {
    throw new Error(
      `this administrator cannot decide this dispute: ${recusal.reason}. Reassign it to another administrator.`
    );
  }
  if (typeof input.reason !== "string" || input.reason.trim().length < 10) {
    throw new Error("a decision must give a reason a party could appeal against");
  }
  if (dispute.evidence.length === 0) {
    throw new Error("a dispute cannot be decided with no evidence on file");
  }
  if (!Number.isSafeInteger(input.amountUgx) || input.amountUgx < 0) {
    throw new Error("amountUgx must be a non-negative whole number of UGX");
  }
  const refundsMoney = input.outcome === "REFUND_FULL" || input.outcome === "REFUND_PARTIAL";
  if (refundsMoney && input.amountUgx === 0) {
    throw new Error(`${input.outcome} must move a positive amount`);
  }
  if (!refundsMoney && input.amountUgx !== 0) {
    throw new Error(`${input.outcome} must not move money`);
  }
  if (input.decidedAt < dispute.submittedAt) {
    throw new Error("a dispute cannot be decided before it was submitted");
  }
  return {
    ...dispute,
    status: "DECIDED",
    decision: {
      outcome: input.outcome,
      reason: input.reason.trim(),
      decidedAt: input.decidedAt,
      decidedBy: input.decidedBy,
      amountUgx: input.amountUgx,
    },
  };
}

/**
 * ¶14 step 13: an appeal, if permitted.
 *
 * The appeal is against a *decided* dispute, within a window, and is reviewed by somebody other than
 * the original decider — the same rule `enforcement.ts` applies, for the same reason.
 */
export function appeal(
  dispute: DisputeRecord,
  input: { grounds: string; submittedAt: number; actorUid: string; windowMs: number },
): DisputeRecord {
  if (dispute.status !== "DECIDED") throw new Error("only a decided dispute may be appealed");
  if (input.actorUid !== dispute.raisedBy && input.actorUid !== dispute.respondentUid) {
    throw new Error("only a party to the dispute may appeal");
  }
  const decidedAt = dispute.decision!.decidedAt;
  if (input.submittedAt > decidedAt + input.windowMs) throw new Error("the appeal window has closed");
  if (typeof input.grounds !== "string" || input.grounds.trim().length < 10) {
    throw new Error("an appeal must state its grounds");
  }
  return {
    ...dispute,
    status: "APPEALED",
    appeal: { submittedAt: input.submittedAt, grounds: input.grounds.trim() },
  };
}

export function decideAppealOutcome(
  dispute: DisputeRecord,
  input: { outcome: "UPHELD" | "OVERTURNED"; decidedBy: string; decidedAt: number },
): DisputeRecord {
  if (dispute.status !== "APPEALED" || !dispute.appeal) {
    throw new Error("there is no appeal awaiting a decision");
  }
  if (input.decidedBy === dispute.decision!.decidedBy) {
    throw new Error("the original decider cannot review their own decision on appeal");
  }
  if (input.outcome === "UPHELD") {
    // Upheld means the original decision stands; the dispute is final and resolved.
    return {
      ...dispute,
      status: "RESOLVED",
      resolvedAt: input.decidedAt,
      appeal: { ...dispute.appeal, decidedAt: input.decidedAt, decidedBy: input.decidedBy, outcome: "UPHELD" },
    };
  }
  // Overturned reopens the investigation: the original decision is withdrawn, not edited.
  //
  // Two things must happen beyond clearing `decision`, and both are about who may decide next. The decider
  // whose decision was overturned joins the recusal list, so `decide` refuses them; and the assignment is
  // CLEARED rather than left pointing at them, so the next `decide` fails its "no assigned administrator"
  // check until somebody deliberately assigns a different one. Clearing alone would not be enough -- an
  // operator could reassign the same person -- and recusing alone would not be enough either, because the
  // stale assignment would satisfy the check on the way to the refusal.
  return {
    ...dispute,
    status: "UNDER_INVESTIGATION",
    decision: undefined,
    assignedAdministrator: undefined,
    recusedAdministrators: [
      ...(dispute.recusedAdministrators ?? []),
      {
        administratorUid: dispute.decision!.decidedBy,
        reason: "their decision was overturned on appeal",
        at: input.decidedAt,
      },
    ],
    appeal: { ...dispute.appeal, decidedAt: input.decidedAt, decidedBy: input.decidedBy, outcome: "OVERTURNED" },
  };
}

/**
 * Withdraw a dispute.
 *
 * Only possible while nothing has been decided. A `DECIDED` dispute that could be withdrawn would let
 * the raiser erase an adverse outcome — and with it the evidence and the `settlementPermitted` gate —
 * by withdrawing after the investigator ruled. So the guard is "no decision exists yet", not "not
 * resolved yet"; the test suite caught the weaker version of this.
 */
export function withdraw(dispute: DisputeRecord, actorUid: string, withdrawnAt: number): DisputeRecord {
  if (actorUid !== dispute.raisedBy) throw new Error("only the party who raised a dispute may withdraw it");
  if (dispute.decision !== undefined || ["DECIDED", "APPEALED", "RESOLVED", "WITHDRAWN"].includes(dispute.status)) {
    throw new Error(`a ${dispute.status.toLowerCase()} dispute cannot be withdrawn`);
  }
  return { ...dispute, status: "WITHDRAWN", resolvedAt: withdrawnAt };
}

export type SettlementDecision =
  | { permitted: true; outcome: DisputeOutcome; amountUgx: number }
  | { permitted: false; reason: "OPEN_DISPUTE" | "NO_DISPUTE" | "APPEAL_PENDING" | "NO_MONEY_MOVES" };

/**
 * The live `disputes` collection does not use this module's vocabulary.
 *
 * `disputeWorkflow.ts` was written against a designed schema (`jobRef`, `raisedBy`, `respondentUid`,
 * statuses SUBMITTED/AWAITING_RESPONSE/UNDER_INVESTIGATION/DECIDED/APPEALED/RESOLVED/WITHDRAWN). The
 * collection that the app has actually been writing since AUDIT-A-ARBITRATE uses `jobId`, `reportedBy`,
 * `reportedUserId`, and statuses OPEN/UNDER_REVIEW/RESOLVED/REJECTED/ESCALATED. Neither side is wrong;
 * they were built at different times against different documents, and nothing ever joined them -- which
 * is exactly why this module had no caller.
 *
 * The mapping below is deliberately explicit and total, and the money-relevant direction is the one
 * that matters: a status this function does not recognise is treated as LIVE, not as resolved. A
 * dispute nobody has heard of must not be able to release money.
 */
export function liveStatusToWorkflowStatus(status: unknown): DisputeStatus {
  switch (String(status ?? "").trim().toUpperCase()) {
    case "OPEN":
    case "SUBMITTED":
      return "SUBMITTED";
    case "AWAITING_RESPONSE":
      return "AWAITING_RESPONSE";
    case "UNDER_REVIEW":
    case "UNDER_INVESTIGATION":
    case "EVIDENCE":
      return "UNDER_INVESTIGATION";
    case "DECIDED":
      return "DECIDED";
    case "ESCALATED":
    case "APPEALED":
      return "APPEALED";
    case "RESOLVED":
      return "RESOLVED";
    case "REJECTED":
      // Rejected means the claim failed, so the money may move -- but on the record the decision is
      // what permits it, so this maps to RESOLVED with a NO_ACTION decision rather than to WITHDRAWN.
      // A withdrawal means the RAISER gave up, which is a different thing and still blocks settlement
      // until the other party is told.
      return "RESOLVED";
    case "WITHDRAWN":
      return "WITHDRAWN";
    default:
      // Anything unrecognised -- including a blank status, a status added later, or a document a
      // half-finished migration left behind -- is treated as live. Failing open here is what lets a
      // disputed job pay out.
      return "SUBMITTED";
  }
}

/** One live `disputes/{id}` document, as this module needs to see it. */
export interface LiveDisputeDoc {
  /** Legacy live binding retained for existing queries, callables and rules. */
  jobId?: unknown;
  /** Additive workflow binding; new filing writes it alongside `jobId`. */
  jobRef?: unknown;
  /** Legacy live filer identity retained for existing callables and audit paths. */
  reportedBy?: unknown;
  /** Additive workflow filer identity written alongside `reportedBy`. */
  raisedBy?: unknown;
  /** Legacy live respondent identity retained for existing callables and notifications. */
  reportedUserId?: unknown;
  /** Additive workflow respondent identity written alongside `reportedUserId`. */
  respondentUid?: unknown;
  /** Public reference added on new filings; absent only on historical records. */
  reference?: unknown;
  status?: unknown;
  resolutionType?: unknown;
  resolutionAmount?: unknown;
  resolvedAt?: unknown;
}

/**
 * Bind a live dispute document to a `DisputeRecord` -- or return null when neither its legacy nor
 * additive job binding names this job. During the additive migration, legacy-only and dual-written
 * records are both valid; contradictory bindings are treated as live rather than as permission to
 * settle.
 */
export function fromLiveDisputeDoc(id: string, doc: LiveDisputeDoc, jobId: string): DisputeRecord | null {
  // Attribute by a binding on the DOCUMENT, never by the query's argument alone. The Firestore query
  // still filters on the legacy `jobId` field so existing rows remain discoverable. If both aliases
  // disagree but either points at this job, keep the dispute live: a contradictory migration row must
  // not become permission to release money.
  const legacyJobId = typeof doc.jobId === "string" ? doc.jobId.trim() : "";
  const workflowJobRef = typeof doc.jobRef === "string" ? doc.jobRef.trim() : "";
  const bindingConflict = legacyJobId !== "" && workflowJobRef !== "" && legacyJobId !== workflowJobRef;
  if (bindingConflict) {
    if (legacyJobId !== jobId && workflowJobRef !== jobId) return null;
  } else if ((legacyJobId || workflowJobRef) !== jobId) {
    return null;
  }
  const status = bindingConflict ? "SUBMITTED" : liveStatusToWorkflowStatus(doc.status);
  const resolutionType = String(doc.resolutionType ?? "").toUpperCase();
  let decision: DisputeRecord["decision"] | undefined;
  if (status === "RESOLVED") {
    const amount = Number(doc.resolutionAmount ?? 0);
    const outcome: DisputeOutcome =
      resolutionType === "REFUND_FULL"
        ? "REFUND_FULL"
        : resolutionType === "REFUND_PARTIAL"
          ? "REFUND_PARTIAL"
          : resolutionType === "RELEASE_TO_PROVIDER"
            ? "RELEASE_TO_PROVIDER"
            : "NO_ACTION";
    decision = {
      outcome,
      reason: String(doc.resolutionType ?? "resolution recorded by an administrator"),
      decidedAt: Number(doc.resolvedAt ?? 0) || 0,
      decidedBy: "ADMIN",
      // A refund outcome with no recorded amount is NOT a zero-value settlement; it is an unreadable
      // record, and `decide` never permits an outcome that moves money to move none. Keep the amount
      // honest and let the caller fall back to the blocked path.
      amountUgx: Number.isSafeInteger(amount) && amount > 0 ? amount : 0,
    };
  }
  return {
    disputeRef: id,
    reference: typeof doc.reference === "string" && doc.reference.trim() ? doc.reference.trim() : undefined,
    jobRef: jobId,
    raisedBy: String(doc.raisedBy ?? doc.reportedBy ?? ""),
    respondentUid: String(doc.respondentUid ?? doc.reportedUserId ?? ""),
    category: "non_completion",
    description: "",
    submittedAt: 0,
    responseDeadline: 0,
    status,
    evidence: [],
    decision,
  };
}

/**
 * The reason recorded for a REJECTED dispute, which permits settlement.
 *
 * `settlementPermitted` returns `NO_ACTION` for a decision whose outcome moves nothing; that is the
 * correct answer for a rejected claim (the claimant was not owed anything) and for a withdrawal by the
 * respondent. The distinct reasons exist so the caller's audit row says which happened.
 */
export const SETTLEMENT_BLOCKED_REASONS = {
  openDispute: "An open dispute blocks settlement of this job.",
  appealPending: "An appeal is pending on this job; settlement stays blocked until it is decided.",
  noMoneyMoves: "The dispute's outcome moves no money, so the escrow release must not disburse.",
} as const;

/**
 * Whether money may move for a job.
 *
 * §14: "Do not automatically release disputed funds merely because a job status changed." This is the
 * gate that makes that sentence executable: any open dispute blocks every movement, and a resolved one
 * permits exactly its own outcome. A job with no dispute is not this function's business — the
 * escrow release path handles it — so it returns `NO_DISPUTE` rather than a permissive default.
 */
export function settlementPermitted(disputes: readonly DisputeRecord[], jobRef: string): SettlementDecision {
  const forJob = disputes.filter((d) => d.jobRef === jobRef);
  if (forJob.length === 0) return { permitted: false, reason: "NO_DISPUTE" };

  const live = forJob.filter((d) => !["RESOLVED", "WITHDRAWN"].includes(d.status));
  if (live.length > 0) {
    const appealing = live.some((d) => d.status === "APPEALED");
    return { permitted: false, reason: appealing ? "APPEAL_PENDING" : "OPEN_DISPUTE" };
  }

  // A WITHDRAWN dispute is not pending and not decided: the raiser gave up, so nothing is owed to
  // them and nothing is owed against them. It used to fall through to the OPEN_DISPUTE below and block
  // the job's escrow forever -- a withdrawal that leaves the money stuck is not a withdrawal.
  //
  // Only when EVERY dispute for the job is withdrawn or rejected does the ordinary path resume; one
  // live dispute among them still blocks, which the `live.length > 0` check above already guarantees.
  const final = forJob.filter((d) => d.status === "RESOLVED" && d.decision);
  if (final.length === 0) {
    const allSettledWithoutDecision = forJob.every((d) => ["WITHDRAWN", "RESOLVED"].includes(d.status));
    if (allSettledWithoutDecision) return { permitted: false, reason: "NO_MONEY_MOVES" };
    return { permitted: false, reason: "OPEN_DISPUTE" };
  }

  const decision = final[final.length - 1].decision!;
  if (decision.outcome === "NO_ACTION" || decision.outcome === "RELEASE_TO_PROVIDER") {
    return { permitted: false, reason: "NO_MONEY_MOVES" };
  }
  return { permitted: true, outcome: decision.outcome, amountUgx: decision.amountUgx };
}

/** The public view a party sees: never the investigator's private notes. */
export function partyView(dispute: DisputeRecord, actorUid: string): Omit<DisputeRecord, "investigationNotes"> {
  if (dispute.raisedBy !== actorUid && dispute.respondentUid !== actorUid) {
    throw new Error("only a party to the dispute may view it");
  }
  const { investigationNotes, ...rest } = dispute;
  return rest;
}

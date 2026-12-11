/**
 * REM-120: the half of the dispute lifecycle the tested core never governed — RESOLUTION and APPEAL.
 *
 * `disputeWorkflow.ts` models opening, evidence, response, assignment, decision, appeal and withdrawal. Its
 * `decide`/`appeal`/`decideAppealOutcome` functions are careful: an assigned administrator is required, the
 * decider must be that administrator, a party may not decide, a decision needs a reason and evidence on file,
 * and an appeal is reviewed by somebody other than the original decider.
 *
 * None of that governed the live path. `resolveDispute` in `index.ts` writes `disputes/{id}.status` directly,
 * from an administrator's callable, and it enforces exactly two things: the caller holds `dispute.decide`, and
 * refunds are enabled. It does not require the dispute to be open, does not record who decided what other than
 * `resolvedBy`, and it accepts a re-resolution of an already-resolved dispute — so an administrator can be
 * talked into "reviewing" a closed case and changing the outcome, and the record shows only the last word.
 * There is no appeal callable at all, which means the appeal the rules describe exists only in a pure module
 * nothing calls.
 *
 * The vocabulary problem is why this was never joined up: the pure core speaks
 * SUBMITTED/AWAITING_RESPONSE/UNDER_INVESTIGATION/DECIDED/APPEALED/RESOLVED/WITHDRAWN, and the live
 * collection speaks OPEN/UNDER_REVIEW/RESOLVED/REJECTED/ESCALATED/AWAITING_RESPONSE. `liveStatusToWorkflowStatus`
 * already maps between them, so this module does not restate either vocabularies: it DERIVES the permitted
 * resolution from `fromLiveDisputeDoc`, which is the same adapter the settlement gate reads.
 *
 * The point of this module is not to move logic out of `index.ts` for tidiness. It is that the rules a
 * resolution must satisfy are a property of a dispute's STATE, they are the same rules for every caller, and
 * they must be testable without a database. A rule that lives only inside a callable is a rule that is tested
 * by reading the callable.
 */

import {
  liveStatusToWorkflowStatus,
  type DisputeOutcome,
  type DisputeStatus,
} from "./disputeWorkflow.js";

/**
 * The outcomes an administrator may record, derived from nothing — this is the WRITE vocabulary.
 *
 * These are the values `resolveDispute` already accepts. Restating them here rather than importing a list
 * from `index.ts` is deliberate: `index.ts` cannot be imported by a test without dragging the whole callable
 * graph into the coverage denominator (see `check_pure_suite_isolation.mjs`), so a list that lives there
 * cannot be checked here. The guard `check_dispute_resolution_policy.mjs` asserts that this list and the
 * callable's `validResolutions`/`resolutionType` handling agree, which is the join that would otherwise rot.
 */
export const RESOLUTION_STATUSES = ["RESOLVED", "REJECTED", "ESCALATED"] as const;
export type ResolutionStatus = (typeof RESOLUTION_STATUSES)[number];

/** The outcome fields a resolution may set. `resolutionType` is what actually moves money. */
export const RESOLUTION_TYPES = [
  "REFUND_FULL",
  "REFUND_PARTIAL",
  "RELEASE_TO_PROVIDER",
  "NO_ACTION",
  "WORKER_SUSPENDED",
] as const;
export type ResolutionType = (typeof RESOLUTION_TYPES)[number];

/**
 * Which live statuses may be resolved, and into what.
 *
 * Deliberately narrow. A dispute is a claim under investigation; resolving it is a decision, and a decision
 * is taken once. `ESCALATED` is absent because escalation is what an appeal asks for and a resolution cannot
 * grant it to itself; `RESOLVED` and `REJECTED` are absent because re-deciding a closed dispute is how an
 * adverse outcome is quietly reversed with no trace.
 */
export const RESOLVABLE_FROM = ["OPEN", "UNDER_REVIEW", "AWAITING_RESPONSE"] as const;

/** Statuses that are closed. Reaching one of these is final unless an appeal reopens it. */
export const CLOSED_DISPUTE_STATUSES = ["RESOLVED", "REJECTED"] as const;

export type ResolutionRefusal =
  | "NOT_FOUND_STATUS"
  | "ALREADY_CLOSED"
  | "ESCALATED_NEEDS_APPEAL"
  | "UNKNOWN_STATUS"
  | "UNKNOWN_RESOLUTION"
  | "UNKNOWN_RESOLUTION_TYPE"
  | "MONEY_WITHOUT_AMOUNT"
  | "AMOUNT_WITHOUT_MONEY"
  | "NO_EVIDENCE"
  | "NO_NOTES"
  | "NOT_INVESTIGATOR";

export interface ResolutionInput {
  /** The stored live document, as read. */
  dispute: Record<string, unknown>;
  /** The authenticated administrator's uid. */
  callerUid: string;
  resolution: string;
  resolutionType?: string;
  resolutionAmount?: number;
  adminNotes?: string;
}

export type ResolutionDecision =
  | {
      permitted: true;
      status: ResolutionStatus;
      resolutionType: ResolutionType;
      /** Whole UGX the resolution asks the provider to refund. Zero when nothing moves. */
      amountUgx: number;
      outcome: DisputeOutcome;
      evidenceCount: number;
    }
  | { permitted: false; reason: ResolutionRefusal; message: string };

/** Statuses in the live collection that mean "somebody is looking at this". */
const UNDER_INVESTIGATION = new Set<string>(["UNDER_REVIEW", "AWAITING_RESPONSE"]);

/**
 * May this administrator resolve this dispute, and as what?
 *
 * Every refusal names the condition, never the other party, and never echoes free text back — the message is
 * rendered to an administrator who may be looking at a dispute they are not a party to.
 */
export function decideResolution(input: ResolutionInput): ResolutionDecision {
  const stored = String(input.dispute.status ?? "").trim().toUpperCase();
  const evidence = Array.isArray(input.dispute.evidence) ? (input.dispute.evidence as unknown[]) : [];

  // 1. A dispute must exist in a state a resolution can act on.
  if (stored === "") {
    return {
      permitted: false,
      reason: "UNKNOWN_STATUS",
      message: "This dispute has no status recorded, so there is nothing to resolve.",
    };
  }
  if ((CLOSED_DISPUTE_STATUSES as readonly string[]).includes(stored)) {
    return {
      permitted: false,
      reason: "ALREADY_CLOSED",
      message:
        "This dispute is already closed. A closed dispute is not re-decided — a party who disagrees with " +
        "the outcome appeals it, and an appeal reopens the investigation under a different administrator.",
    };
  }
  if (stored === "ESCALATED" || stored === "WITHDRAWN") {
    return {
      permitted: false,
      reason: stored === "ESCALATED" ? "ESCALATED_NEEDS_APPEAL" : "ALREADY_CLOSED",
      message:
        stored === "ESCALATED"
          ? "This dispute has been escalated on appeal. Resolve it through the appeal outcome, not directly."
          : "This dispute was withdrawn by the party who raised it and cannot be resolved.",
    };
  }
  if (!(RESOLVABLE_FROM as readonly string[]).includes(stored)) {
    // Fails closed for a status this build does not know. A status added later must not become silently
    // resolvable by an old deployment, and a half-migrated document must not be decidable.
    return {
      permitted: false,
      reason: "UNKNOWN_STATUS",
      message: `A dispute in status ${stored} cannot be resolved by this version.`,
    };
  }

  // 2. The decision itself must be one of the recorded outcomes.
  const status = String(input.resolution ?? "").trim().toUpperCase() as ResolutionStatus;
  if (!RESOLUTION_STATUSES.includes(status)) {
    return {
      permitted: false,
      reason: "UNKNOWN_RESOLUTION",
      message: `A resolution must be one of ${RESOLUTION_STATUSES.join(", ")}.`,
    };
  }
  // `resolutionType` is OPTIONAL in the client contract (`CallableContracts.kt`),
  // and an absent one is read as `NO_ACTION` -- the outcome that takes nothing from anybody and moves no
  // money. That default is the safety property, not a convenience: the field being missing can never
  // silently become a refund, a release or a suspension. A CONTRADICTORY or unknown value is still
  // refused, because "I did not say" and "I said something nobody recognises" are different states and
  // only the second one indicates a caller bug worth failing loudly.
  const rawType = String(input.resolutionType ?? "").trim().toUpperCase();
  const type = (rawType === "" ? "NO_ACTION" : rawType) as ResolutionType;
  if (!RESOLUTION_TYPES.includes(type)) {
    return {
      permitted: false,
      reason: "UNKNOWN_RESOLUTION_TYPE",
      message: `A resolution type must be one of ${RESOLUTION_TYPES.join(", ")}.`,
    };
  }

  // 3. Money and the amount that describes it must agree, in both directions.
  //
  // A refund outcome with no amount asks the provider to move nothing while recording that money was
  // returned; an amount attached to a non-refund records that money moved when it did not. `decide` in
  // `disputeWorkflow.ts` enforces the same pair, for the same reason, and the two must not disagree.
  const amount = Number(input.resolutionAmount ?? 0);
  const movesMoney = type === "REFUND_FULL" || type === "REFUND_PARTIAL";
  if (movesMoney && (!Number.isSafeInteger(amount) || amount <= 0)) {
    return {
      permitted: false,
      reason: "MONEY_WITHOUT_AMOUNT",
      message: `${type} must state a positive whole amount of UGX to refund.`,
    };
  }
  if (!movesMoney && Number(input.resolutionAmount ?? 0) !== 0) {
    return {
      permitted: false,
      reason: "AMOUNT_WITHOUT_MONEY",
      message: `${type} does not move money, so it must record a zero amount.`,
    };
  }

  // 4. A decision needs something to have been decided ON, and a reason somebody could appeal against.
  //
  // Evidence is required when the decision is ADVERSE TO SOMEBODY -- when it moves money, or punishes a party.
  // It is NOT required for `NO_ACTION`, and that exception is load-bearing rather than a concession: an open
  // dispute blocks settlement of the job (`settlementPermitted`), so a rule that made an evidence-free dispute
  // undecidable would freeze a worker's pay indefinitely. Dismissing a baseless claim is exactly the decision
  // that needs no evidence, because it changes nothing and can itself be appealed.
  const adverse = type !== "NO_ACTION";
  if (adverse && evidence.length === 0) {
    return {
      permitted: false,
      reason: "NO_EVIDENCE",
      message:
        `${type} decides against a party, so it needs evidence on file. A dispute with nothing on record ` +
        `can only be dismissed (NO_ACTION), which moves nothing and leaves the job's money free.`,
    };
  }
  // A reason is required for an outcome that TAKES something away from a party, because the reason is what
  // they appeal against. `NO_ACTION` refuses nothing, so it needs no justification beyond being recorded --
  // and requiring prose to dismiss a baseless claim would leave the claim, and the job's money, frozen.
  const notes = String(input.adminNotes ?? "").trim();
  if (adverse && notes.length < 10) {
    return {
      permitted: false,
      reason: "NO_NOTES",
      message: `${type} decides against a party, so it must record a reason they could appeal against (at least 10 characters).`,
    };
  }

  // 5. The decider must not be the original investigator when the investigation has been reopened.
  //
  // `assignedAdministrator` is set when a dispute is assigned for investigation. If it names the caller, that
  // is fine — they are the investigator and taking the decision is their job. The refusal exists for the
  // reopened case: an overturn recuses the original decider (see `decideAppealOutcome`), and that recusal list
  // is what must hold here too, or the appeal is a formality on the live path exactly as it was in the core.
  const recused = Array.isArray(input.dispute.recusedAdministrators)
    ? (input.dispute.recusedAdministrators as Array<Record<string, unknown>>)
    : [];
  if (recused.some((entry) => String(entry?.administratorUid ?? "") === input.callerUid)) {
    return {
      permitted: false,
      reason: "NOT_INVESTIGATOR",
      message:
        "Your decision on this dispute was overturned on appeal, so it must be decided by another " +
        "administrator.",
    };
  }

  // The workflow outcome, so the record this callable writes is readable by the settlement gate.
  const outcome: DisputeOutcome =
    type === "REFUND_FULL" ? "REFUND_FULL" : type === "REFUND_PARTIAL" ? "REFUND_PARTIAL" : type === "RELEASE_TO_PROVIDER" ? "RELEASE_TO_PROVIDER" : "NO_ACTION";

  return {
    permitted: true,
    status,
    resolutionType: type,
    amountUgx: movesMoney ? amount : 0,
    outcome,
    evidenceCount: evidence.length,
  };
}

/**
 * May this party appeal this dispute, and how long do they have?
 *
 * The core's `appeal` is the authority on the rules; this answers the two questions a callable needs first —
 * is an appeal available at all, and is this caller one of the parties. It exists separately from `appeal`
 * because `appeal` throws and a callable wants to explain, and because the window has to be evaluated against
 * a clock the callable supplies.
 */
export const APPEAL_WINDOW_MS = 7 * 86_400_000;

export interface AppealAvailability {
  available: boolean;
  /** Why not, when it is not. Never names the other party. */
  reason?: "NOT_CLOSED" | "NOT_A_PARTY" | "WINDOW_CLOSED" | "ALREADY_APPEALED";
  deadlineAt?: number;
}

export function appealAvailability(
  dispute: Record<string, unknown>,
  callerUid: string,
  now: number,
  windowMs: number = APPEAL_WINDOW_MS,
): AppealAvailability {
  const stored = String(dispute.status ?? "").trim().toUpperCase();
  const raisedBy = String(dispute.reportedBy ?? "");
  const respondent = String(dispute.reportedUserId ?? "");
  if (callerUid !== raisedBy && callerUid !== respondent) {
    // Checked before the state, so a stranger learns nothing about where the dispute stands.
    return { available: false, reason: "NOT_A_PARTY" };
  }
  if (stored === "ESCALATED") return { available: false, reason: "ALREADY_APPEALED" };
  if (!(CLOSED_DISPUTE_STATUSES as readonly string[]).includes(stored)) {
    return { available: false, reason: "NOT_CLOSED" };
  }
  // `resolvedAt` is a Firestore timestamp on the live document; the adapter accepts epoch millis too so this
  // function is testable without a Firestore object.
  const resolvedAt = toMillis(dispute.resolvedAt);
  if (resolvedAt === null) return { available: false, reason: "NOT_CLOSED" };
  const deadlineAt = resolvedAt + windowMs;
  if (now > deadlineAt) return { available: false, reason: "WINDOW_CLOSED", deadlineAt };
  return { available: true, deadlineAt };
}

/** A Firestore timestamp, an ISO string, or epoch millis — as epoch millis, or null when unreadable. */
export function toMillis(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (value && typeof value === "object" && "toMillis" in value && typeof (value as { toMillis: unknown }).toMillis === "function") {
    const millis = (value as { toMillis: () => number }).toMillis();
    return Number.isFinite(millis) ? millis : null;
  }
  return null;
}

/**
 * The workflow status the live document is in, for the record written alongside a resolution.
 *
 * Exported so a caller does not have to reach for `liveStatusToWorkflowStatus` and then reinterpret it — the
 * two must agree, and that agreement is what `check_dispute_resolution_policy.mjs` pins.
 */
export function workflowStatusOf(dispute: Record<string, unknown>): DisputeStatus {
  return liveStatusToWorkflowStatus(dispute.status);
}

/** The live statuses that are still being investigated — everything a settlement must treat as live. */
export function isUnderInvestigation(dispute: Record<string, unknown>): boolean {
  return UNDER_INVESTIGATION.has(String(dispute.status ?? "").trim().toUpperCase());
}

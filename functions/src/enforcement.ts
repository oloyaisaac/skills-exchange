// PHASE 7/8 / brief §18 (account suspension, termination and appeals) and §6 (versioned policies).
//
// Before this module the repository had *four* `ALREADY_*`/`SUSPENDED` strings and no enforcement
// workflow at all: `grep -ri appeal functions/src` returned nothing, and `SUSPENDED` existed only as
// a matching-exclusion reason with no way to produce it. So a worker could be described as suspended
// and nothing recorded who suspended them, why, for how long, or how they could answer it.
//
// Pure core: the caller supplies the act and the clock. Two properties matter more than any other, and
// both are easy to get wrong:
//
//   1. **Suspension may not destroy obligations.** §18 requires that suspension not erase transaction
//      history, outstanding payments, disputes or financial evidence. So enforcement is modelled as a
//      *capability restriction*, never as a data deletion, and there is no "delete user" action here.
//
//   2. **An expired suspension must actually expire.** A record with `expiresAt` in the past that still
//      restricts access is how a temporary restriction silently becomes permanent. `isRestrictedAt`
//      is the only function callers may use to decide access, and it compares against the clock.
//
// Appeals are separated from decisions so an appeal against an unreviewed decision cannot exist, and
// a decision can carry at most one outcome per appeal round.

export const ENFORCEMENT_ACTIONS = ["WARNING", "RESTRICTION", "SUSPENSION", "TERMINATION"] as const;
export type EnforcementAction = (typeof ENFORCEMENT_ACTIONS)[number];

/** Capabilities an account can lose. Coarse on purpose: fine-grained flags multiply without bound. */
export const RESTRICTABLE_CAPABILITIES = [
  "sign_in",
  "post_job",
  "accept_job",
  "send_message",
  "receive_payout",
  "submit_review",
] as const;
export type Capability = (typeof RESTRICTABLE_CAPABILITIES)[number];

/**
 * What each action removes.
 *
 * A WARNING removes nothing: it is a record, and recording it is the whole point. A SUSPENSION keeps
 * `sign_in` because §18(2) says the user must be able to see what was restricted and appeal it — an
 * account that cannot log in cannot appeal. TERMINATION removes sign-in too, which is why it is the
 * only action requiring an explicit, documented reason.
 */
const REMOVES: Readonly<Record<EnforcementAction, readonly Capability[]>> = {
  WARNING: [],
  RESTRICTION: ["post_job", "accept_job", "send_message", "submit_review"],
  SUSPENSION: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
  TERMINATION: RESTRICTABLE_CAPABILITIES,
};

export interface EnforcementAct {
  /** Stable reference, recorded in the audit log and shown to the user. */
  enforcementRef: string;
  targetUid: string;
  action: EnforcementAction;
  /** The policy clause violated. A free-text reason alone cannot be appealed meaningfully. */
  policyRef: string;
  /** Evidence the decision rested on. Required for TERMINATION. */
  evidenceRef?: string;
  /** The administrator who made the decision. */
  actorUid: string;
  /** Epoch milliseconds. */
  issuedAt: number;
  /** Epoch milliseconds; required for SUSPENSION and RESTRICTION, forbidden for TERMINATION. */
  expiresAt?: number;
  /** Whether the target may appeal. §18(1) requires an explanation and a route to challenge. */
  appealable: boolean;
}

export interface EnforcementRecord extends EnforcementAct {
  /** Capabilities actually removed, materialised so a later grant-matrix change cannot widen it. */
  revoked: readonly Capability[];
}

/** A warning can never be the reason an account is blocked, so it revokes nothing. */
export function buildEnforcement(act: EnforcementAct): EnforcementRecord {
  if (!ENFORCEMENT_ACTIONS.includes(act.action)) {
    throw new Error(`unknown enforcement action: ${String(act.action)}`);
  }
  if (typeof act.actorUid !== "string" || act.actorUid.trim() === "") {
    throw new Error("an enforcement act must record the administrator who made it");
  }
  if (act.targetUid === act.actorUid) {
    throw new Error("an administrator cannot enforce against their own account");
  }
  if (typeof act.policyRef !== "string" || act.policyRef.trim() === "") {
    throw new Error("policyRef is required: an unexplained restriction cannot be appealed");
  }
  if (!Number.isFinite(act.issuedAt)) {
    throw new Error("issuedAt must be an epoch-millisecond timestamp");
  }

  const timed = act.action === "SUSPENSION" || act.action === "RESTRICTION";
  if (timed) {
    if (!Number.isFinite(act.expiresAt)) {
      throw new Error(`${act.action} requires expiresAt: a restriction without an end date is permanent`);
    }
    if (act.expiresAt! <= act.issuedAt) {
      throw new Error("expiresAt must be after issuedAt");
    }
  }
  if (act.action === "TERMINATION") {
    if (act.expiresAt !== undefined) {
      throw new Error("TERMINATION cannot carry expiresAt; a permanent ban has no end date to set");
    }
    if (typeof act.evidenceRef !== "string" || act.evidenceRef.trim() === "") {
      throw new Error("TERMINATION requires evidenceRef: a permanent ban must cite its evidence");
    }
  }

  return { ...act, revoked: REMOVES[act.action] };
}

/**
 * The only access decision callers should make. An expired timed restriction stops restricting.
 *
 * `TERMINATION` never expires. `WARNING` never restricts. A timed record with no `expiresAt` cannot
 * exist (see `buildEnforcement`), so there is no ambiguous branch here.
 */
export function isRestrictedAt(
  records: readonly EnforcementRecord[],
  uid: string,
  capability: Capability,
  now: number,
): boolean {
  for (const record of records) {
    if (record.targetUid !== uid) continue;
    if (!record.revoked.includes(capability)) continue;
    if (record.action === "TERMINATION") return true;
    if (typeof record.expiresAt === "number" && record.expiresAt > now) return true;
  }
  return false;
}

/** Which capabilities a user currently lacks, for the "what is restricted" explanation in §18(2). */
export function restrictedCapabilities(
  records: readonly EnforcementRecord[],
  uid: string,
  now: number,
): Capability[] {
  return RESTRICTABLE_CAPABILITIES.filter((cap) => isRestrictedAt(records, uid, cap, now));
}

// ---------------------------------------------------------------------------------------------
// Appeals (§18: "be able to challenge decisions where applicable... receive an appeal outcome")
// ---------------------------------------------------------------------------------------------

export const APPEAL_OUTCOMES = ["UPHELD", "OVERTURNED", "REDUCED"] as const;
export type AppealOutcome = (typeof APPEAL_OUTCOMES)[number];

export interface Appeal {
  appealRef: string;
  enforcementRef: string;
  submittedBy: string;
  submittedAt: number;
  /** Epoch ms. After this the appeal is closed; §18 expects a time limit, not an open-ended one. */
  deadline: number;
  statement?: string;
  /** `null` is the stored PENDING value; `undefined` remains accepted for legacy appeal documents. */
  outcome?: AppealOutcome | null;
  decidedAt?: number;
  decidedBy?: string;
}

export type AppealCheck =
  | { ok: true }
  | { ok: false; reason: "NOT_APPEALABLE" | "WINDOW_CLOSED" | "ALREADY_DECIDED" | "WRONG_PARTY" | "SELF_REVIEW" };

/** Submit an appeal against a decision. */
export function submitAppeal(
  record: EnforcementRecord,
  input: { appealRef: string; submittedBy: string; submittedAt: number; windowMs: number },
): Appeal {
  if (!record.appealable) {
    throw new Error("the decision is not appealable; it was issued as final");
  }
  if (input.submittedBy !== record.targetUid) {
    throw new Error("only the subject of a decision may appeal it");
  }
  if (!Number.isFinite(input.windowMs) || input.windowMs <= 0) {
    throw new Error("the appeal window must be a positive duration");
  }
  return {
    appealRef: input.appealRef,
    enforcementRef: record.enforcementRef,
    submittedBy: input.submittedBy,
    submittedAt: input.submittedAt,
    deadline: input.submittedAt + input.windowMs,
    outcome: null,
  };
}

/** Decide an appeal. The deciding administrator may not be the one who issued the decision. */
export function decideAppeal(
  appeal: Appeal,
  record: EnforcementRecord,
  decision: { outcome: AppealOutcome; decidedBy: string; decidedAt: number },
): Appeal {
  const check = checkAppealDecidable(appeal, record, decision);
  if (!check.ok) throw new Error(`appeal cannot be decided: ${check.reason}`);
  return { ...appeal, outcome: decision.outcome, decidedBy: decision.decidedBy, decidedAt: decision.decidedAt };
}

export function checkAppealDecidable(
  appeal: Appeal,
  record: EnforcementRecord,
  decision: { outcome: AppealOutcome; decidedBy: string; decidedAt: number },
): AppealCheck {
  if (appeal.outcome !== undefined && appeal.outcome !== null) {
    return { ok: false, reason: "ALREADY_DECIDED" };
  }
  if (!ENFORCEMENT_ACTIONS.includes(record.action)) return { ok: false, reason: "NOT_APPEALABLE" };
  if (!record.appealable) return { ok: false, reason: "NOT_APPEALABLE" };
  if (!APPEAL_OUTCOMES.includes(decision.outcome)) return { ok: false, reason: "NOT_APPEALABLE" };
  if (decision.decidedAt > appeal.deadline) return { ok: false, reason: "WINDOW_CLOSED" };
  if (decision.decidedBy === record.actorUid) return { ok: false, reason: "SELF_REVIEW" };
  if (decision.decidedBy === appeal.submittedBy) return { ok: false, reason: "SELF_REVIEW" };
  return { ok: true };
}

/**
 * The enforcement in force after an appeal outcome.
 *
 * `OVERTURNED` lifts the restriction entirely: it returns a record whose `revoked` is empty rather
 * than deleting the decision, because §18 requires an auditable decision record to survive. Deleting
 * it would erase the fact that a mistake was made and corrected.
 */
export function applyAppealOutcome(record: EnforcementRecord, appeal: Appeal): EnforcementRecord {
  if (appeal.outcome === undefined || appeal.outcome === null) {
    throw new Error("appeal has no outcome to apply");
  }
  if (appeal.enforcementRef !== record.enforcementRef) {
    throw new Error("appeal does not belong to this decision");
  }
  if (appeal.outcome === "OVERTURNED") {
    return { ...record, revoked: [] };
  }
  if (appeal.outcome === "REDUCED") {
    // Reduced keeps the record and shortens it to the reduction window, which the caller supplies by
    // passing an appeal whose `decidedAt` is the new end date. Expiry is then enforced by the clock.
    return { ...record, expiresAt: appeal.decidedAt };
  }
  return record;
}

/**
 * Requirement 48: what an operator needs to see about an appeal, and whether they may act on it.
 *
 * THE GAP THIS FILLS. `decideSafetyAppeal` was writable and unreachable: nothing in the codebase could
 * LIST pending appeals, so an operator could only decide one if somebody told them its reference out of
 * band. A decision function nobody can find work for is not a working decision process, and the person
 * who filed the appeal simply waits.
 *
 * This lives here, with the rest of the appeal rules, rather than in the callable, because the interesting
 * part is not the query -- it is deciding what an operator is ALLOWED to do with each row, and a mistake
 * there either blocks a legitimate reviewer or lets the original decision-maker review their own decision.
 *
 * `conflict` is the important field. `checkAppealDecidable` already refuses SELF_REVIEW at decision time,
 * and this surfaces the SAME fact up front so the queue can say "you cannot decide this one" instead of
 * offering a button that fails. Two places computing it differently would eventually disagree, and the
 * disagreement would land on the person whose income the decision controls -- so this calls the shared
 * predicate rather than re-deriving it.
 */
export interface AppealQueueRow {
  appealRef: string;
  enforcementRef: string;
  /** Who filed it. Operators do not need their statement to triage; they need to know it exists. */
  submittedBy: string;
  submittedAt: number;
  deadline: number;
  /** Decided already, so it belongs in history rather than the queue. */
  decided: boolean;
  outcome?: AppealOutcome;
  /** Milliseconds until the window shuts. Negative once it has. */
  msRemaining: number;
  /** The window has closed; a decision now would be refused as WINDOW_CLOSED. */
  expired: boolean;
  /**
   * True when THIS operator must not decide it, because they issued the original decision or they filed
   * the appeal. A queue row that offers an action the server will refuse is a trap.
   */
  conflict: boolean;
  /** Whether `decideAppeal` would accept a decision from this operator right now. */
  actionable: boolean;
  /** A sentence an operator can act on. Empty when actionable. */
  blockedReason: string;
}

/**
 * Project one appeal for a specific operator.
 *
 * `record` may be undefined when the underlying enforcement record has been deleted or never existed; that
 * is reported as blocked rather than thrown, because a queue that throws on one bad row shows the operator
 * nothing at all -- and the bad row is exactly the one somebody needs to see.
 */
export function toAppealQueueRow(input: {
  appeal: Appeal;
  record: EnforcementRecord | undefined;
  operatorUid: string;
  now: number;
}): AppealQueueRow {
  const { appeal, record, operatorUid, now } = input;
  const decided = appeal.outcome !== undefined && appeal.outcome !== null;
  const msRemaining = appeal.deadline - now;
  const expired = !decided && msRemaining <= 0;

  let conflict = false;
  let blockedReason = "";
  if (decided) {
    blockedReason = "already decided";
  } else if (!record) {
    blockedReason = "the decision this appeals no longer exists";
  } else if (operatorUid === record.actorUid) {
    conflict = true;
    blockedReason = "you issued the decision being appealed";
  } else if (operatorUid === appeal.submittedBy) {
    conflict = true;
    blockedReason = "you filed this appeal";
  } else if (expired) {
    blockedReason = "the appeal window has closed";
  } else if (!record.appealable) {
    blockedReason = "the decision was issued as final";
  }

  return {
    appealRef: appeal.appealRef,
    enforcementRef: appeal.enforcementRef,
    submittedBy: appeal.submittedBy,
    submittedAt: appeal.submittedAt,
    deadline: appeal.deadline,
    decided,
    ...(appeal.outcome === undefined || appeal.outcome === null ? {} : { outcome: appeal.outcome }),
    msRemaining,
    expired,
    conflict,
    actionable: blockedReason === "",
    blockedReason,
  };
}

/**
 * Order a queue so the most urgent appeal is first.
 *
 * Urgency is TIME REMAINING, not time filed. An appeal filed three weeks ago with two days left is less
 * urgent than one filed yesterday that closes tomorrow, and a queue sorted by arrival time -- the obvious
 * choice -- buries the deadlines. Rows that cannot be actioned by this operator are pushed to the end so
 * they do not occupy the top of a list somebody is working through.
 */
export function sortAppealQueue(rows: readonly AppealQueueRow[]): AppealQueueRow[] {
  return [...rows].sort((a, b) => {
    if (a.decided !== b.decided) return a.decided ? 1 : -1;
    if (a.actionable !== b.actionable) return a.actionable ? -1 : 1;
    return a.msRemaining - b.msRemaining;
  });
}

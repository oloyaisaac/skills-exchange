import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { buildAdminAuditRecord } from "./admin";
import { isSafeIdentifier } from "./paymentContract";
import { appealAvailability } from "./disputeResolution";

const UID_PATTERN = /^[A-Za-z0-9_-]{6,128}$/;
const GROUNDS_MIN_LENGTH = 10;
const GROUNDS_MAX_LENGTH = 2_000;
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

type AppealOutcome = "UPHELD" | "OVERTURNED";

export interface OriginalDisputeDecision {
  resolverUid: string | null;
  resolutionType: string | null;
  resolutionAmount: number | null;
  resolvedAt: unknown;
  recordedAt: number;
}

export interface AppealTransitionResult {
  success: true;
  status: string;
  outcome?: AppealOutcome;
  idempotent: boolean;
}

export class DisputeAppealError extends Error {
  constructor(
    readonly code: "invalid-argument" | "not-found" | "permission-denied" | "failed-precondition" | "already-exists",
    message: string,
  ) {
    super(message);
    this.name = "DisputeAppealError";
  }
}

function uid(value: unknown): value is string {
  return typeof value === "string" && UID_PATTERN.test(value);
}

function safeAmount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function partyUids(dispute: Record<string, unknown>): { reporter: string; respondent: string } | null {
  const reporter = typeof dispute.reportedBy === "string" ? dispute.reportedBy
    : typeof dispute.raisedBy === "string" ? dispute.raisedBy : "";
  const respondent = typeof dispute.reportedUserId === "string" ? dispute.reportedUserId
    : typeof dispute.respondentUid === "string" ? dispute.respondentUid : "";
  if (!uid(reporter) || !uid(respondent) || reporter === respondent) return null;
  // When aliases coexist they must identify the same two parties; migration never grants a new actor.
  if (typeof dispute.reportedBy === "string" && typeof dispute.raisedBy === "string" && dispute.reportedBy !== dispute.raisedBy) return null;
  if (typeof dispute.reportedUserId === "string" && typeof dispute.respondentUid === "string" && dispute.reportedUserId !== dispute.respondentUid) return null;
  return { reporter, respondent };
}

function recordMap(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

/** Resolve only from server-owned dispute fields. No request field is ever consulted. */
export function trustedOriginalDecision(
  dispute: Record<string, unknown>,
  appeal?: Record<string, unknown>,
  nowMillis = Date.now(),
): OriginalDisputeDecision | null {
  const history = recordMap(dispute.decisionRecord);
  const appealSnapshot = recordMap(appeal?.originalDecision);
  const identities = [
    dispute.resolvedBy,
    history?.actorUid,
    history?.resolvedBy,
    appealSnapshot?.resolverUid,
  ].filter(uid);
  const uniqueIdentities = [...new Set(identities)];
  if (uniqueIdentities.length !== 1) return null;

  const typeCandidates = [dispute.resolutionType, history?.resolutionType, appealSnapshot?.resolutionType]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
  const amountCandidates = [dispute.resolutionAmount, history?.resolutionAmount, appealSnapshot?.resolutionAmount]
    .map(safeAmount)
    .filter((value): value is number => value !== null);
  const type = typeCandidates[0] ?? null;
  const amount = amountCandidates[0] ?? null;
  const resolvedAt = dispute.resolvedAt ?? history?.resolvedAt ?? appealSnapshot?.resolvedAt ?? null;
  const parties = partyUids(dispute);
  if (!parties || uniqueIdentities[0] === parties.reporter || uniqueIdentities[0] === parties.respondent) return null;
  if (typeCandidates.some(candidate => candidate !== type) || amountCandidates.some(candidate => candidate !== amount)) return null;

  return {
    resolverUid: uniqueIdentities[0],
    resolutionType: type,
    resolutionAmount: amount,
    resolvedAt,
    recordedAt: nowMillis,
  };
}

function snapshotOriginalDecision(
  dispute: Record<string, unknown>,
  appeal?: Record<string, unknown>,
  nowMillis = Date.now(),
): OriginalDisputeDecision {
  const trusted = trustedOriginalDecision(dispute, appeal, nowMillis);
  if (trusted) return trusted;
  const history = recordMap(dispute.decisionRecord);
  const appealSnapshot = recordMap(appeal?.originalDecision);
  const identities = [dispute.resolvedBy, history?.actorUid, history?.resolvedBy, appealSnapshot?.resolverUid]
    .filter(uid);
  const uniqueIdentities = [...new Set(identities)];
  const type = [dispute.resolutionType, history?.resolutionType, appealSnapshot?.resolutionType]
    .find(value => typeof value === "string" && value.trim().length > 0);
  const amount = [dispute.resolutionAmount, history?.resolutionAmount, appealSnapshot?.resolutionAmount]
    .map(safeAmount).find(value => value !== null) ?? null;
  return {
    resolverUid: uniqueIdentities.length === 1 ? uniqueIdentities[0] : null,
    resolutionType: typeof type === "string" ? type : null,
    resolutionAmount: amount,
    resolvedAt: dispute.resolvedAt ?? history?.resolvedAt ?? appealSnapshot?.resolvedAt ?? null,
    recordedAt: nowMillis,
  };
}

function appealRequest(input: { requestId: unknown }): string {
  if (typeof input.requestId !== "string" || !REQUEST_ID_PATTERN.test(input.requestId)) {
    throw new DisputeAppealError("invalid-argument", "A valid appeal request id is required.");
  }
  return input.requestId;
}

function asIdempotentResult(
  dispute: Record<string, unknown>,
  action: "raise" | "decide",
  actorUid: string,
  requestId: string,
  grounds?: string,
  outcome?: AppealOutcome,
): AppealTransitionResult | null {
  const appeal = recordMap(dispute.appeal);
  if (!appeal) return null;
  if (action === "raise") {
    const storedRequestId = appeal.raiseRequestId ?? appeal.requestId;
    if (storedRequestId === requestId && appeal.submittedBy === actorUid && appeal.grounds === grounds &&
        typeof appeal.submittedAt === "number" && dispute.status === "ESCALATED") {
      return { success: true, status: "ESCALATED", idempotent: true };
    }
    return null;
  }
  if (appeal.decisionRequestId === requestId && appeal.decidedBy === actorUid &&
      appeal.outcome === outcome && typeof appeal.decidedAt === "number") {
    return {
      success: true,
      status: typeof appeal.resultingStatus === "string" ? appeal.resultingStatus : String(dispute.status ?? ""),
      outcome,
      idempotent: true,
    };
  }
  return null;
}

/**
 * Apply one appeal transition with a Firestore transaction that owns the dispute update and audit row.
 *
 * The dispute document is the contention point: a concurrent raise or decision retries against the
 * newly committed status, then fails closed (or returns the same request's idempotent response). The
 * audit document is staged in the same transaction, so an audit create failure cannot leave an
 * unaudited state transition. No provider, payout, refund, or escrow operation is performed here.
 */
export async function commitDisputeAppealTransition(
  db: Firestore,
  input:
    | { action: "raise"; disputeId: string; actorUid: string; grounds: string; requestId: string }
    | { action: "decide"; disputeId: string; actorUid: string; outcome: AppealOutcome; requestId: string },
): Promise<AppealTransitionResult> {
  if (!isSafeIdentifier(input.disputeId) || !uid(input.actorUid)) {
    throw new DisputeAppealError("invalid-argument", "A valid dispute and authenticated actor are required.");
  }
  const requestId = appealRequest(input);
  const grounds = input.action === "raise" ? input.grounds.trim() : undefined;
  if (input.action === "raise" && (!grounds || grounds.length < GROUNDS_MIN_LENGTH || grounds.length > GROUNDS_MAX_LENGTH)) {
    throw new DisputeAppealError(
      "invalid-argument",
      `Appeal grounds must be between ${GROUNDS_MIN_LENGTH} and ${GROUNDS_MAX_LENGTH} characters.`,
    );
  }
  if (input.action === "decide" && input.outcome !== "UPHELD" && input.outcome !== "OVERTURNED") {
    throw new DisputeAppealError("invalid-argument", "An appeal outcome must be UPHELD or OVERTURNED.");
  }

  const disputeRef = db.collection("disputes").doc(input.disputeId);
  const auditRef = db.collection("admin_audit").doc();
  return db.runTransaction(async tx => {
    const snapshot = await tx.get(disputeRef);
    if (!snapshot.exists) throw new DisputeAppealError("not-found", "Dispute not found.");
    const dispute = snapshot.data() || {};
    const existingAppeal = recordMap(dispute.appeal) ?? undefined;
    const parties = partyUids(dispute);
    if (!parties) throw new DisputeAppealError("failed-precondition", "The dispute parties need reconciliation before an appeal transition.");
    const state = String(dispute.status ?? "").trim().toUpperCase();

    if (input.action === "raise" && input.actorUid !== parties.reporter && input.actorUid !== parties.respondent) {
      throw new DisputeAppealError("permission-denied", "Only a party to this dispute may appeal it.");
    }
    const idempotent = asIdempotentResult(dispute, input.action, input.actorUid, requestId, grounds, input.action === "decide" ? input.outcome : undefined);
    if (idempotent) return idempotent;

    if (input.action === "raise") {
      if (existingAppeal && (existingAppeal.submittedAt !== undefined || ["UPHELD", "OVERTURNED"].includes(String(existingAppeal.outcome ?? "")))) {
        throw new DisputeAppealError("already-exists", "This dispute has already been appealed once.");
      }
      const availability = appealAvailability({
        ...dispute,
        reportedBy: parties.reporter,
        reportedUserId: parties.respondent,
      }, input.actorUid, Date.now());
      if (!availability.available) {
        const message = availability.reason === "WINDOW_CLOSED"
          ? "The appeal window for this dispute has closed."
          : availability.reason === "ALREADY_APPEALED"
            ? "This dispute has already been appealed."
            : availability.reason === "NOT_A_PARTY"
              ? "Only a party to this dispute may appeal it."
              : "Only a decided dispute can be appealed.";
        throw new DisputeAppealError(
          availability.reason === "NOT_A_PARTY" ? "permission-denied" : "failed-precondition",
          message,
        );
      }
      const raisedAt = Date.now();
      const originalDecision = snapshotOriginalDecision(dispute, existingAppeal, raisedAt);
      const appeal = {
        submittedAt: raisedAt,
        grounds,
        submittedBy: input.actorUid,
        requestId,
        raiseRequestId: requestId,
        originalDecision,
      };
      const record = buildAdminAuditRecord({
        action: "DISPUTE_APPEAL_RAISE",
        targetUid: parties.reporter,
        actor: input.actorUid,
        reason: grounds,
        before: { status: state },
        after: { status: "ESCALATED", disputeId: input.disputeId, appealRequestId: requestId },
      }, raisedAt);
      // Order is deliberate for rollback tests; Firestore still commits both or neither.
      tx.update(disputeRef, {
        status: "ESCALATED",
        workflowStatus: "APPEALED",
        appeal,
        updatedAt: raisedAt,
      });
      tx.create(auditRef, record);
      return { success: true, status: "ESCALATED", idempotent: false };
    }

    if (state !== "ESCALATED" || !existingAppeal || typeof existingAppeal.submittedAt !== "number" ||
        existingAppeal.outcome !== undefined) {
      throw new DisputeAppealError("failed-precondition", "This dispute has no appeal awaiting a decision.");
    }
    if (input.actorUid === parties.reporter || input.actorUid === parties.respondent) {
      throw new DisputeAppealError("permission-denied", "A party to a dispute cannot review its appeal.");
    }
    const originalDecision = trustedOriginalDecision(dispute, existingAppeal);
    if (!originalDecision?.resolverUid) {
      throw new DisputeAppealError(
        "failed-precondition",
        "The original decision maker could not be verified. An authorized administrator must reconcile the original decision before this appeal can be decided.",
      );
    }
    if (input.actorUid === originalDecision.resolverUid) {
      throw new DisputeAppealError("permission-denied", "Your own decision cannot be reviewed on appeal by you.");
    }

    const decidedAt = Date.now();
    const withdrawn = {
      resolverUid: originalDecision.resolverUid,
      resolvedBy: String(dispute.resolvedBy ?? originalDecision.resolverUid),
      resolutionType: originalDecision.resolutionType,
      resolutionAmount: originalDecision.resolutionAmount,
      resolvedAt: originalDecision.resolvedAt,
    };
    const nextStatus = input.outcome === "UPHELD" ? "RESOLVED" : "UNDER_REVIEW";
    const nextAppeal = {
      ...existingAppeal,
      originalDecision,
      decidedAt,
      decidedBy: input.actorUid,
      outcome: input.outcome,
      resultingStatus: nextStatus,
      decisionRequestId: requestId,
    };
    const record = buildAdminAuditRecord({
      action: "DISPUTE_APPEAL_DECIDE",
      targetUid: parties.reporter,
      actor: input.actorUid,
      reason: input.outcome === "UPHELD"
        ? "appeal upheld; the original decision stands"
        : "appeal overturned; original decision retained in the appeal record and its author recused",
      before: { status: "ESCALATED", withdrawn },
      after: { status: nextStatus, outcome: input.outcome, disputeId: input.disputeId, appealRequestId: requestId },
    }, decidedAt);

    const patch: Record<string, unknown> = {
      status: nextStatus,
      workflowStatus: input.outcome === "UPHELD" ? "RESOLVED" : "UNDER_INVESTIGATION",
      appeal: nextAppeal,
      updatedAt: decidedAt,
    };
    if (input.outcome === "OVERTURNED") {
      const currentRecusals = Array.isArray(dispute.recusedAdministrators) ? dispute.recusedAdministrators : [];
      const nextRecusal = {
        administratorUid: originalDecision.resolverUid,
        reason: "their decision was overturned on appeal",
        at: decidedAt,
      };
      const alreadyRecused = currentRecusals.some(value => {
        const row = recordMap(value);
        return row?.administratorUid === originalDecision.resolverUid;
      });
      patch.recusedAdministrators = alreadyRecused ? currentRecusals : [...currentRecusals, nextRecusal];
      patch.resolutionType = FieldValue.delete();
      patch.resolutionAmount = FieldValue.delete();
      patch.resolvedAt = FieldValue.delete();
      patch.resolvedBy = FieldValue.delete();
      patch.decisionRecord = FieldValue.delete();
    }
    // As above, the audit write shares the transaction. If it cannot be created, no decision or
    // overturn is committed; the nested originalDecision remains on the dispute for later review.
    tx.update(disputeRef, patch as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    tx.create(auditRef, record);
    return { success: true, status: nextStatus, outcome: input.outcome, idempotent: false };
  });
}

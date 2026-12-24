// Requirement 50: a personal-data ACCESS request, replacing the one-button export.
//
// WHY THIS REPLACES THE BUTTON RATHER THAN SITTING BESIDE IT.
//
// The platform had two general-purpose export paths, and neither was a data-protection control:
//
//   1. `DataBackupDialog` serialised whatever tables happened to be on the device into JSON and handed
//      it to the share sheet. That is a FILE, not an access right: it went wherever the person sent it,
//      with no identity check, no record it had been produced, and a contents list that changed with
//      whichever local caches existed that day. It also could not answer the actual question ("what do
//      you hold about me") because the authoritative records are server-side.
//
//   2. `exportMyData` built a genuine server-side subject export -- correct format, retention basis
//      attached, third-party NINs redacted -- and then minted it in one call, to the holder of the
//      session, with no verification beyond "you are signed in" and no record that a copy had left.
//
// The second is the harder one to argue with, because it does respect the right. But the brief is
// specific: where a personal-data copy is required, the copy should come through a CONTROLLED,
// VERIFIED, SUPPORT-ASSISTED process, and no ordinary support account should hold unrestricted reach
// over every user's records. A self-service button on a phone that can be lost, shared or unlocked by
// someone else is the opposite of controlled -- and on this platform the credential is a PHONE NUMBER,
// so "signed in" is exactly the property an attacker who has the SIM also has.
//
// So: an access request is a RECORD with a lifecycle, a deadline, a verifying officer and an audit
// trail. The person asks; an operator confirms it is really them; the export is produced for that one
// verified request and the fact that it was produced is written down. Nothing is minted by the phone.
//
// What this module deliberately does NOT do: it does not decide what the export contains. That is
// `buildSubjectExport`, which already redacts third-party identifiers and attaches the retention basis.
// This module governs WHEN a copy may be produced and FOR WHOM, which is the part that was missing.

/**
 * Where an access request can be.
 *
 * Deliberately shorter than the correction lifecycle: an access request is granted or refused, and
 * "verified" and "delivered" are separate facts because a verified request that never delivered is
 * exactly the failure a deadline is supposed to catch.
 */
export const ACCESS_REQUEST_STATUSES = [
  "RECEIVED",
  "VERIFIED",
  "DELIVERED",
  "REFUSED",
  "CANCELLED",
] as const;
export type AccessRequestStatus = (typeof ACCESS_REQUEST_STATUSES)[number];

/**
 * The words the requester sees.
 *
 * No jargon. "Subject access request" is the statutory name and it is in the privacy policy for anyone
 * who needs it; the person asking for their own information reads plain language.
 */
export const ACCESS_STATUS_LABELS: Record<AccessRequestStatus, string> = {
  RECEIVED: "We have your request",
  VERIFIED: "We checked it was you",
  DELIVERED: "We have sent your information",
  REFUSED: "We could not carry this out",
  CANCELLED: "You cancelled this request",
};

/** How long the platform has to answer. Matches `DSAR_SLA_DAYS`; a copy of the constant would drift. */
export const ACCESS_SLA_DAYS = 30;

/**
 * Why an access request is raised. Kept as an allowlist so the purpose is recorded rather than guessed.
 *
 * The distinction matters for what an operator is allowed to do: a request for a copy of one's own data
 * is routine; a request that looks like it comes from a third party (a lawyer, an employer, a spouse) is
 * not, and must not be able to obtain records by describing themselves as one.
 */
export const ACCESS_REQUEST_REASONS = [
  "COPY_OF_MY_DATA",
  "CHECK_WHAT_YOU_HOLD",
  "CORRECT_BEFORE_ASKING",
] as const;
export type AccessRequestReason = (typeof ACCESS_REQUEST_REASONS)[number];

export interface AccessRequest {
  /** Server-minted. Never the requester's Firestore id, which would leak collection shape. */
  requestId: string;
  uid: string;
  reason: AccessRequestReason;
  status: AccessRequestStatus;
  /** When the platform's deadline falls. Stored, not recomputed, so an SLA breach is provable later. */
  dueAt: number;
  requestedAt: number;
  /** Who verified it, and when. Empty until an officer has decided the person is who they say. */
  verifiedBy: string;
  verifiedAt: number;
  /** Which export delivery this request produced. Empty until one exists. */
  deliveryRef: string;
  deliveredAt: number;
  /** A stated reason is mandatory for a refusal: "no" without a why is not an answer. */
  refusalReason: string;
  /** Set when the requester cancels their own request. */
  cancelledAt: number;
}

/** A phone number is a credential here, so a request id must not be guessable from one. */
export function accessRequestId(uid: string, now: number): string {
  // Deterministic per (uid, day) so a duplicate submission on the same day replaces rather than
  // piles up — the same reasoning as `correctionRequestId`. The uid is hashed rather than included so
  // the document id does not itself disclose who the request is about.
  const date = new Date(now);
  const stamp = `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(
    date.getUTCDate()
  ).padStart(2, "0")}`;
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }
  return `acc_${stamp}_${Math.abs(hash).toString(36)}`;
}

export interface AccessRequestInput {
  uid: string;
  reason: unknown;
  now: number;
  slaDays?: number;
}

/**
 * Build an access request, or say exactly why not.
 *
 * The refusal messages are specific because a person asking for their own data and getting "invalid
 * input" has been told the platform does not want to answer.
 */
export function createAccessRequest(
  input: AccessRequestInput
): { ok: true; request: AccessRequest } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  if (!input.uid) problems.push("Sign in to ask for your information.");

  const reason = input.reason;
  if (typeof reason !== "string" || !(ACCESS_REQUEST_REASONS as readonly string[]).includes(reason)) {
    problems.push("Choose why you are asking, so we send the right thing.");
  }

  if (problems.length > 0) return { ok: false, problems };

  const slaDays = input.slaDays ?? ACCESS_SLA_DAYS;
  return {
    ok: true,
    request: {
      requestId: accessRequestId(input.uid, input.now),
      uid: input.uid,
      reason: reason as AccessRequestReason,
      status: "RECEIVED",
      dueAt: input.now + slaDays * 86_400_000,
      requestedAt: input.now,
      verifiedBy: "",
      verifiedAt: 0,
      deliveryRef: "",
      deliveredAt: 0,
      refusalReason: "",
      cancelledAt: 0,
    },
  };
}

/**
 * Who may move a request from RECEIVED to VERIFIED.
 *
 * Two properties, and both are load-bearing:
 *
 *   - the VERIFIER is not the requester. Self-verification would reduce the whole control to the
 *     self-service button it replaced.
 *   - verification requires an explicit method. "I looked at the account" is not identity verification;
 *     the officer has to name what they checked (a call to the number on file, a document, an in-app
 *     challenge), because the difference between those is the difference between a control and a ritual.
 */
export const ACCESS_VERIFICATION_METHODS = [
  "CALLBACK_TO_NUMBER_ON_FILE",
  "DOCUMENT_CHECK",
  "IN_APP_CHALLENGE",
] as const;
export type AccessVerificationMethod = (typeof ACCESS_VERIFICATION_METHODS)[number];

/** The method an operator used, recorded so a later reviewer can judge whether it was adequate. */
export interface AccessVerification {
  verifiedBy: string;
  method: AccessVerificationMethod;
  now: number;
}

export function canVerifyAccessRequest(
  request: AccessRequest,
  verification: AccessVerification
): { ok: true } | { ok: false; reason: string } {
  if (request.status !== "RECEIVED") {
    return { ok: false, reason: `A ${request.status.toLowerCase()} request cannot be verified again.` };
  }
  if (!verification.verifiedBy) {
    return { ok: false, reason: "A verification must name the officer who performed it." };
  }
  if (verification.verifiedBy === request.uid) {
    // The one rule this whole module exists for.
    return { ok: false, reason: "A request cannot be verified by the person who made it." };
  }
  if (!(ACCESS_VERIFICATION_METHODS as readonly string[]).includes(verification.method)) {
    return { ok: false, reason: "Record how identity was checked before verifying." };
  }
  return { ok: true };
}

/**
 * Whether a verified request may produce a copy.
 *
 * A request that is RECEIVED has not been verified, and a request that is DELIVERED already has been.
 * Only VERIFIED produces. This is the gate the removed button did not have at all.
 */
export function mayProduceExport(request: AccessRequest): { ok: true } | { ok: false; reason: string } {
  if (request.status !== "VERIFIED") {
    return {
      ok: false,
      reason:
        request.status === "RECEIVED"
          ? "Confirm the person's identity before producing a copy."
          : `A ${request.status.toLowerCase()} request cannot produce a copy.`,
    };
  }
  return { ok: true };
}

/**
 * Refuse a request. A reason is mandatory and must be more than a placeholder.
 *
 * The refusal is the moment a person is most likely to conclude the platform is evading them, so the
 * reason is stored verbatim and shown back. A refusal with no stated basis is indistinguishable from
 * obstruction, and an operator who cannot articulate one has not made a decision.
 */
export function refuseAccessRequest(
  request: AccessRequest,
  reason: string,
  _now: number
): { ok: true; request: AccessRequest } | { ok: false; reason: string } {
  if (request.status !== "RECEIVED" && request.status !== "VERIFIED") {
    return { ok: false, reason: `A ${request.status.toLowerCase()} request cannot be refused.` };
  }
  const trimmed = (reason ?? "").trim();
  if (trimmed.length < 20) {
    return { ok: false, reason: "Give the person a real reason, in at least twenty characters." };
  }
  return { ok: true, request: { ...request, status: "REFUSED", refusalReason: trimmed, deliveredAt: 0 } };
}

/** The requester withdrawing their own request. Always allowed until it has been delivered or refused. */
export function cancelAccessRequest(
  request: AccessRequest,
  now: number
): { ok: true; request: AccessRequest } | { ok: false; reason: string } {
  if (request.status !== "RECEIVED" && request.status !== "VERIFIED") {
    return { ok: false, reason: `A ${request.status.toLowerCase()} request cannot be cancelled.` };
  }
  return { ok: true, request: { ...request, status: "CANCELLED", cancelledAt: now } };
}

/**
 * Whether an open request has passed its deadline.
 *
 * Reported, never used to auto-close: silence is not a decision, and a request that closes itself
 * because the platform ran out of time is a request that was never answered. The same rule as
 * `isOverdue` in `dataCorrection.ts`, for the same reason.
 */
export function isAccessOverdue(request: AccessRequest, now: number): boolean {
  if (request.status !== "RECEIVED" && request.status !== "VERIFIED") return false;
  return now > request.dueAt;
}

/**
 * One open access request, as an operator sees it in the queue.
 *
 * `decideDataAccessRequest` has taken a `requestId` since it was written, and nothing ever told an
 * operator one. The only way to find a request was to be handed an id from outside the system -- which
 * means that in practice the statutory deadline was being tracked in somebody's memory. This is the
 * missing half: a list of what is waiting, ordered by the deadline that is actually enforceable.
 */
export interface AccessRequestQueueRow {
  requestId: string;
  /** Who the copy would be about. An operator needs to know whose request they are opening. */
  uid: string;
  reason: AccessRequestReason;
  status: AccessRequestStatus;
  statusLabel: string;
  requestedAt: number;
  dueAt: number;
  /** Milliseconds until the deadline. Negative once it has passed. */
  msRemaining: number;
  /** Past the deadline and still open. Reported, never auto-closed. */
  overdue: boolean;
  /**
   * True when THIS operator must not verify it, because it is their own request.
   *
   * The rule lives in `canVerifyAccessRequest`; this mirrors it so the queue never offers a button the
   * server will refuse. A refusal action stays available either way -- an officer who cannot verify
   * their own request can still escalate it.
   */
  conflict: boolean;
  /**
   * Whether a VERIFY (or REFUSE) decision would be accepted from this operator right now.
   *
   * Only a RECEIVED request that is not the operator's own qualifies: a VERIFIED one has had its
   * decision and needs the copy delivered instead, which is a different callable.
   */
  actionable: boolean;
  /** A sentence an operator can act on. Empty when actionable. */
  blockedReason: string;
}

/**
 * Project one request for a specific operator.
 *
 * Closed requests are projected too, with a blocked reason rather than being filtered away here -- the
 * caller decides what to list, and a projection that silently drops rows is one that cannot be tested
 * for the rows it drops.
 */
export function toAccessQueueRow(input: {
  request: AccessRequest;
  operatorUid: string;
  now: number;
}): AccessRequestQueueRow {
  const { request, operatorUid, now } = input;
  const open = request.status === "RECEIVED" || request.status === "VERIFIED";
  const msRemaining = request.dueAt - now;
  const overdue = open && now > request.dueAt;
  const conflict = request.uid === operatorUid;

  let blockedReason = "";
  if (request.status === "VERIFIED") {
    // Verified is NOT finished. `mayProduceExport` only lets a VERIFIED request produce a copy, so this
    // row is the one that is most likely to breach the deadline: the identity check was done and the
    // copy still has not gone out. "Nothing left to decide" would be exactly wrong.
    blockedReason = "already checked — the copy still has to be sent";
  } else if (request.status !== "RECEIVED") {
    blockedReason = `${ACCESS_STATUS_LABELS[request.status].toLowerCase()} — nothing left to decide`;
  } else if (conflict) {
    blockedReason = "this is your own request — someone else has to check it";
  }

  return {
    requestId: request.requestId,
    uid: request.uid,
    reason: request.reason,
    status: request.status,
    statusLabel: ACCESS_STATUS_LABELS[request.status],
    requestedAt: request.requestedAt,
    dueAt: request.dueAt,
    msRemaining,
    overdue,
    conflict,
    actionable: blockedReason === "",
    blockedReason,
  };
}

/** Order: still worth acting on first, then the ones closest to breaching, then the oldest. */
export function sortAccessQueue(rows: AccessRequestQueueRow[]): AccessRequestQueueRow[] {
  return [...rows].sort((a, b) => {
    if (a.actionable !== b.actionable) return a.actionable ? -1 : 1;
    // Overdue before merely-urgent: a breach that has already happened outranks one that has not.
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    if (a.msRemaining !== b.msRemaining) return a.msRemaining - b.msRemaining;
    return a.requestedAt - b.requestedAt;
  });
}

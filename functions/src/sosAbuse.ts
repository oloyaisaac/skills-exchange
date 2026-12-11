// REM-038: SOS throttling, deduplication and an immutable admin audit trail.
//
// The SOS path had three holes, and they compose into a worse one than any of them alone:
//
//   1. NO THROTTLE. `sosIncidents` is written by the client and the create rule only checks that the
//      raiser is a party to the job. A participant -- or a script holding their token -- could create
//      incidents in a loop, and every one fans out an SMS to the on-call numbers and a topic push.
//      The cost lands on the people being paged, who learn to ignore the alerts.
//
//   2. NO DEDUPLICATION. The client's document id is `sos_<jobId>` (deterministic), so a repeat raise
//      from the same device overwrites rather than multiplies -- but that is a client-side accident,
//      not a guarantee. Two devices, or a stale retry with a different id, both page the desk again.
//
//   3. NO AUDIT. `acknowledgeSos` and `resolveSosIncident` set `acknowledgedBy` / `clearedBy` on the
//      incident itself. That records WHO, but the incident is then mutable by any admin, so the trail
//      is only as durable as the document it sits in. `admin_audit` is append-only by rule.
//
// This module is the whole decision surface, pure and clock-injected, so it can be tested without an
// emulator and so the trigger that calls it stays a delivery mechanism rather than a policy.

/**
 * Where a user's windowed raise count lives. A subcollection of the user, because the count is
 * per-user state and not part of the incident record: putting it on the incident meant a cleared
 * incident reset the throttle, which is the same as having no throttle.
 */
export const SOS_RATE_COLLECTION = "sosRateLimits";

export interface SosRateRecord {
  windowStart?: number;
  count?: number;
}

export interface SosRateDecision {
  allowed: boolean;
  reason?: "throttled";
  next: SosRateRecord;
}

/**
 * How many incidents one user may raise in a window, and how long the window is.
 *
 * A real emergency does not repeat: the incident is OPEN, the desk is paging, and pressing the button
 * again adds nothing. Three in an hour is room for a genuine second incident (the first could be a
 * different job) plus the retry a panicking person will make when the first press appears to do
 * nothing. Above that it is noise or it is abuse, and both should stop at the same place.
 */
export const SOS_MAX_PER_WINDOW = 3;
export const SOS_WINDOW_MS = 60 * 60 * 1000;

/**
 * A raise at or after this fraction of the window is a duplicate of the incident still open on the
 * same job, not a new emergency.
 */
export const SOS_DUPLICATE_MS = 10 * 60 * 1000;

/**
 * Count a raise against the caller's window.
 *
 * Same shape as `evaluateWebhookRate`, deliberately: one windowed-counter rule in this codebase, so a
 * reviewer who has read one has read both. A record whose window has expired is not an error -- it is
 * a fresh window, because the alternative is a user locked out permanently by their last emergency.
 */
export function evaluateSosRate(record: SosRateRecord | undefined, now: number): SosRateDecision {
  const current = record ?? {};
  const windowStart = typeof current.windowStart === "number" ? current.windowStart : 0;
  const inWindow = now >= windowStart && now - windowStart < SOS_WINDOW_MS;
  const count = inWindow ? current.count ?? 0 : 0;
  if (count >= SOS_MAX_PER_WINDOW) {
    // `next` is returned unchanged on refusal: being throttled must not extend the window, or a
    // rejected spam loop would keep refreshing its own sentence.
    return { allowed: false, reason: "throttled", next: { windowStart, count } };
  }
  return {
    allowed: true,
    next: { windowStart: inWindow ? windowStart : now, count: count + 1 },
  };
}

export interface SosDuplicateDecision {
  duplicate: boolean;
  reason?: "same_job_still_open";
}

/**
 * Is this raise a duplicate of an incident already open on the same job?
 *
 * `raisedAt` is compared as a number because that is what the client writes; a non-numeric or absent
 * value is NOT treated as a duplicate, because suppressing a real alarm costs more than delivering a
 * second one, and an unreadable timestamp is not evidence that an alarm is stale.
 */
export function isDuplicateSos(
  existing: { jobId?: unknown; status?: unknown; raisedAt?: unknown } | undefined,
  input: { jobId: string; now: number }
): SosDuplicateDecision {
  if (!existing) return { duplicate: false };
  if (existing.jobId !== input.jobId) return { duplicate: false };
  if (existing.status !== "ACTIVE") return { duplicate: false };
  if (typeof existing.raisedAt !== "number" || !Number.isFinite(existing.raisedAt)) {
    return { duplicate: false };
  }
  if (input.now - existing.raisedAt > SOS_DUPLICATE_MS) return { duplicate: false };
  return { duplicate: true, reason: "same_job_still_open" };
}

/**
 * The immutable audit record an admin action writes to `admin_audit`.
 *
 * The id is deterministic from the action and the incident, and includes the acknowledgement count,
 * so an incident cannot have two acknowledgements overwrite each other's audit line: `create()`
 * fails on an existing id rather than silently replacing the record of who did what first.
 */
export interface AdminSosAuditEntry {
  id: string;
  action: "SOS_ACKNOWLEDGED" | "SOS_CLEARED";
  sosIncidentId: string;
  actorUid: string;
  at: number;
  previousStatus: string;
  newStatus: string;
  /** Where the action came from, so a console action and an API action are distinguishable. */
  source: "callable";
}

export function buildSosAuditEntry(input: {
  action: AdminSosAuditEntry["action"];
  sosIncidentId: string;
  actorUid: string;
  now: number;
  previousStatus: string;
  newStatus: string;
  sequence?: number;
}): AdminSosAuditEntry {
  const sequence = Number.isInteger(input.sequence) && (input.sequence as number) >= 1
    ? (input.sequence as number)
    : 1;
  return {
    // Pad the sequence so ids sort in the order the actions happened; a plain number would put
    // _10 before _2 and read as a different history than the one that took place.
    id: `${input.action}_${input.sosIncidentId}_${String(sequence).padStart(4, "0")}`,
    action: input.action,
    sosIncidentId: input.sosIncidentId,
    actorUid: input.actorUid,
    at: input.now,
    previousStatus: input.previousStatus,
    newStatus: input.newStatus,
    source: "callable",
  };
}

/**
 * Refuse an admin action that names no actor.
 *
 * `checkAdminCaller` already guarantees a uid, so this is a belt on top of braces -- but the audit
 * line is written from `caller.value`, and an audit entry attributed to `""` is worse than no entry,
 * because it looks like evidence.
 */
export function planAdminSosTransition(input: {
  action: AdminSosAuditEntry["action"];
  incident: { status?: unknown } | undefined;
  actorUid: unknown;
}): { ok: true; previousStatus: string; newStatus: string } | { ok: false; reason: string } {
  if (typeof input.actorUid !== "string" || input.actorUid.length === 0) {
    return { ok: false, reason: "no_actor" };
  }
  if (!input.incident) return { ok: false, reason: "not_found" };
  const status = input.incident.status;
  // ACKNOWLEDGED -> CLEARED is the transition the whole feature exists for, and it was REFUSED.
  // Both actions required `ACTIVE`, so an operator who acknowledged a live emergency (the review
  // step, and the one that removes it from the "nobody has seen this" queue) could never then close
  // it. The incident sat at ACKNOWLEDGED permanently, and the only way past it was nothing.
  if (status === "ACKNOWLEDGED" && input.action === "SOS_CLEARED") {
    return { ok: true, previousStatus: "ACKNOWLEDGED", newStatus: "CLEARED" };
  }
  if (status === "ACKNOWLEDGED") {
    // A second acknowledgement is not a no-op to report as success: the second operator has to learn
    // they were beaten to it, or two people believe they are the one handling the incident.
    return { ok: false, reason: "already_acknowledged" };
  }
  if (status !== "ACTIVE") return { ok: false, reason: "not_active" };
  return {
    ok: true,
    previousStatus: "ACTIVE",
    newStatus: input.action === "SOS_ACKNOWLEDGED" ? "ACKNOWLEDGED" : "CLEARED",
  };
}

/**
 * The error an operator is shown when the transition is refused.
 *
 * This lives here rather than at each call site because the call sites had it as a nested ternary
 * ending in `permission-denied`, which meant every reason that was not `not_active` or `not_found`
 * told a verified admin "Admin access required" -- about the one thing they demonstrably have. With
 * `already_acknowledged` added, the fall-through would have reported a lost race as a permissions
 * problem and sent the operator looking in the wrong place.
 */
export function refusalForSosTransition(
  reason: string,
  action: AdminSosAuditEntry["action"]
): { code: "failed-precondition" | "not-found" | "permission-denied"; message: string } {
  const verb = action === "SOS_ACKNOWLEDGED" ? "acknowledged" : "resolved";
  switch (reason) {
    case "not_found":
      return { code: "not-found", message: "SOS incident not found." };
    case "not_active":
      return {
        code: "failed-precondition",
        message: `Only an open incident can be ${verb}. This one has already been resolved.`,
      };
    case "already_acknowledged":
      return {
        code: "failed-precondition",
        message: "Another administrator has already acknowledged this incident.",
      };
    default:
      // `no_actor`: the caller passed the admin gate with no uid, which the gate itself forbids.
      return {
        code: "permission-denied",
        message: `The administrator ${action === "SOS_ACKNOWLEDGED" ? "acknowledging" : "resolving"} this incident could not be identified.`,
      };
  }
}

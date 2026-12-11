// Item C: maintenance mode -- a switch an operator can pull when the platform must stop doing something.
//
// WHY THIS IS NOT A FEATURE FLAG. A feature flag says "the new thing is off". Maintenance mode says "the
// platform cannot do this right now, and it must say so plainly rather than fail halfway". The difference
// matters because the failure mode of a HALF-DONE write is worse than the failure mode of a refusal:
// a collection that starts and cannot confirm leaves a resident's money in a state neither they nor an
// operator can see, and a job poster who reaches an error screen after submitting does not know whether
// the job exists.
//
// WHAT AN OPERATOR ACTUALLY NEEDS AT 2AM, and why each piece is here:
//
//   1. ONE SWITCH PER CAPABILITY, not one global "everything off". During a payout-provider outage the
//      platform must stop MOVING MONEY, and it must keep letting people browse and message -- because a
//      worker who cannot be paid still needs to answer the customer who is waiting. A single global
//      switch forces an operator to make the outage much worse to make it safe.
//
//   2. A REASON, IN WORDS. "Maintenance" with no explanation is indistinguishable from a broken app, and
//      the support queue is what absorbs the difference. The reason is shown to the person who was
//      refused, in the same words the operator typed.
//
//   3. AN END. An indefinite maintenance window is how a temporary switch becomes permanent: nobody
//      remembers why it is on, and nobody dares turn it off. Every window here must carry the time an
//      operator EXPECTS to be done, which is a promise they can be held to rather than a guess.
//
//   4. A SIGN-OFF. A switch that changes what the whole market can do must say who pulled it. This is
//      the same rule as every other operator action on this platform.
//
// WHAT THIS MODULE DELIBERATELY DOES NOT DO. It does not stop anything by itself. It is the predicate and
// the record; the callables enforce it, and `maintenanceModeBlocks` is what they ask. Keeping the decision
// pure is what makes "does maintenance mode block payouts but not browsing" a test rather than a hope.

/**
 * The capabilities that can be suspended independently.
 *
 * Deliberately a short, hand-written list rather than "every callable". A maintenance switch that can be
 * pointed at any callable is a way to disable sign-in by accident, and the list is also the documentation:
 * an operator reading it learns what this platform can switch off without a deploy.
 */
export const MAINTAINABLE_CAPABILITIES = [
  /** Money leaving or entering escrow: collections, releases, refunds, cashouts. */
  "PAYMENTS",
  /** Accepting new work: dispatch, job acceptance, quotation submission. */
  "NEW_WORK",
  /** Sending messages. Almost always left ON, even during an incident. */
  "MESSAGING",
  /** New account creation and worker applications. */
  "ONBOARDING",
  /** Emergency dispatch. Should never be switched off; the list allows it only because keeping it out
   *  would be a special case an operator would route around by disabling something broader. */
  "EMERGENCY",
] as const;
export type MaintainableCapability = (typeof MAINTAINABLE_CAPABILITIES)[number];

/**
 * The longest a maintenance window may be declared for.
 *
 * Seven days. Beyond it nobody remembers to turn it off, and the switch has become the product. An
 * operator who genuinely needs longer can re-declare -- which is the point: re-declaring is a decision
 * somebody makes again, not a state that persists because it was never revisited.
 */
export const MAX_MAINTENANCE_DAYS = 7;

/** The minimum a reason must say. "Down" is not an explanation a support agent can use. */
export const MIN_REASON_LENGTH = 20;

export interface MaintenanceWindow {
  windowId: string;
  capability: MaintainableCapability;
  /** Shown verbatim to whoever is refused. Written for THEM, not for the operator's notes. */
  reason: string;
  startedAt: number;
  /**
   * When the operator EXPECTS to be done. Not when the switch turns itself off -- it does not -- but the
   * promise the support queue can quote, and the point at which the switch is visibly overdue.
   */
  expectedEndAt: number;
  /** Who pulled it. Required: an anonymous switch is indistinguishable from a bug. */
  startedBy: string;
  /** When it was turned off. Zero while it is on. */
  endedAt: number;
  endedBy: string;
}

export type MaintenanceValidation =
  | { ok: true; window: Omit<MaintenanceWindow, "windowId" | "startedAt" | "endedAt" | "endedBy"> }
  | { ok: false; problems: string[] };

/**
 * Validate a request to enter maintenance.
 *
 * Every rule is a rejection of a specific failure this platform would otherwise have to learn from.
 */
export function validateMaintenanceRequest(
  input: { capability?: unknown; reason?: unknown; expectedEndAt?: unknown; startedBy?: unknown },
  now: number
): MaintenanceValidation {
  const problems: string[] = [];

  const capability = typeof input.capability === "string" ? input.capability.toUpperCase() : "";
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  const startedBy = typeof input.startedBy === "string" ? input.startedBy.trim() : "";

  if (!(MAINTAINABLE_CAPABILITIES as readonly string[]).includes(capability)) {
    problems.push(`Capability must be one of ${MAINTAINABLE_CAPABILITIES.join(", ")}.`);
  }
  if (!startedBy) {
    // The caller passes this from the authenticated context, never from the request body. It is a
    // parameter here so the rule is testable as a rule.
    problems.push("A maintenance window must name the operator who started it.");
  }
  if (reason.length < MIN_REASON_LENGTH) {
    problems.push(
      `Write at least ${MIN_REASON_LENGTH} characters. The person who is refused reads this, and "down" tells them nothing.`
    );
  }
  if (reason.length > 400) {
    problems.push("A reason longer than 400 characters will be cut off on a phone screen.");
  }

  let expectedEndAt: number | null = null;
  if (typeof input.expectedEndAt === "number" && Number.isFinite(input.expectedEndAt)) {
    expectedEndAt = input.expectedEndAt;
  } else if (typeof input.expectedEndAt === "string" && input.expectedEndAt.trim()) {
    const parsed = Date.parse(input.expectedEndAt);
    if (!Number.isNaN(parsed)) expectedEndAt = parsed;
  }
  if (expectedEndAt === null) {
    problems.push("Say when you expect to be finished. An open-ended window never gets closed.");
  } else {
    if (expectedEndAt <= now) {
      problems.push("The expected end is already in the past, so this would start out overdue.");
    } else if (expectedEndAt - now > MAX_MAINTENANCE_DAYS * 86_400_000) {
      problems.push(
        `An expected end more than ${MAX_MAINTENANCE_DAYS} days away is a plan to stop, not an outage. Re-declare it if it runs long.`
      );
    }
  }

  if (problems.length > 0) return { ok: false, problems };

  return {
    ok: true,
    window: {
      capability: capability as MaintainableCapability,
      reason,
      expectedEndAt: expectedEndAt as number,
      startedBy,
    },
  };
}

/** True while the window is in force. */
export function isWindowOpen(window: MaintenanceWindow, now: number): boolean {
  if (window.endedAt > 0) return false;
  return now >= window.startedAt;
}

/**
 * Past the time the operator said they would be done, and still on.
 *
 * Reported, never auto-closed. The same rule as an overdue data request and an expired appeal window:
 * silence is not a decision, and a switch that turns itself off when an operator was wrong about the
 * timing would reopen a broken path without anyone having fixed it.
 */
export function isOverdue(window: MaintenanceWindow, now: number): boolean {
  return isWindowOpen(window, now) && now > window.expectedEndAt;
}

export interface MaintenanceCheck {
  blocked: boolean;
  /** The operator's own words. Empty when not blocked. */
  reason: string;
  /** How long the operator expects it to last, in plain language. Empty when not blocked. */
  expectedEnds: string;
}

/** Nothing is blocking anything. A shared constant so call sites read the same. */
export const NOT_IN_MAINTENANCE: MaintenanceCheck = Object.freeze({
  blocked: false,
  reason: "",
  expectedEnds: "",
});

/**
 * Whether a capability is currently blocked for a caller.
 *
 * Takes the windows as a parameter rather than reading storage: the callables load them once per request
 * and this stays pure, so "does PAYMENTS blocked stop a job acceptance" is a test and not a deployment.
 *
 * When more than one window is open for the same capability (an operator double-pulled the switch, or a
 * longer outage was declared beside a short one), the one with the LATEST expected end wins. That is the
 * honest answer: the caller will be blocked until the longest declared window closes, not until the
 * first one does.
 */
export function maintenanceModeBlocks(
  capability: MaintainableCapability,
  windows: MaintenanceWindow[],
  now: number
): MaintenanceCheck {
  const open = windows
    .filter((window) => window.capability === capability && isWindowOpen(window, now))
    .sort((a, b) => b.expectedEndAt - a.expectedEndAt);
  if (open.length === 0) return NOT_IN_MAINTENANCE;

  const governing = open[0];
  return {
    blocked: true,
    reason: governing.reason,
    expectedEnds: formatExpectedEnd(governing.expectedEndAt - now),
  };
}

/**
 * Which maintenance capability, if any, governs a FLAG capability.
 *
 * This is the seam between the two halves of the same feature, and it exists because the halves were
 * built months apart. `featureFlags.ts` (T46/T47, REM-113) owns the single decision point: a flag
 * capability, a global kill switch and a config document. `maintenanceMode.ts` (item C) owns the thing
 * that gate was missing: a switch that is per-capability, carries a reason written for the person who is
 * refused, and carries an expected end so a forgotten window becomes visible.
 *
 * They must not be two sources of truth. "Is this paused" answered in two places will disagree the first
 * time somebody flips one and not the other, and the disagreement will be silent -- so the flags module
 * asks THIS function rather than deciding for itself, and every call site keeps going through
 * `writeRefusal`.
 *
 * The mapping is deliberately explicit. A prefix rule (`payments.*`) would silently cover capabilities
 * nobody considered, and the point of a maintainable capability is that its blast radius is a decision.
 */
export const MAINTENANCE_CAPABILITY_FOR_FLAG: Readonly<Record<string, MaintainableCapability>> = Object.freeze({
  "payments.momo_collection": "PAYMENTS",
  "payments.payout": "PAYMENTS",
  // Deliberately short. Only flags that a CALLABLE consults are mapped, because an entry nothing asks
  // about reads like coverage and is not.
  //
  // `bookings.create` is absent on purpose: a job is written straight to Firestore by the client
  // (`FirebaseService` `db.collection("jobs").document(...).set(...)`), so no callable ever sees the
  // write and no server function can refuse it. NEW_WORK is therefore enforced in `firestore.rules`, at
  // the `jobs` create rule, which is the only code that runs before that document exists.
});

/**
 * The refusal for a flag capability, or null.
 *
 * Only the maintenance half: the flags module still applies its own per-flag decisions afterwards, so a
 * capability can be closed by an outage window, by a flag, or by both, and the caller sees the outage
 * reason first because it is the one written for them.
 */
export function maintenanceRefusalForFlag(
  flagKey: string,
  windows: MaintenanceWindow[],
  now: number
): string | null {
  const capability = MAINTENANCE_CAPABILITY_FOR_FLAG[flagKey];
  if (capability === undefined) return null;
  const check = maintenanceModeBlocks(capability, windows, now);
  return check.blocked ? refusalMessage(check) : null;
}

/**
 * "About 2 hours", not "7200000 ms".
 *
 * Rounded hard on purpose: an operator's expected end is an estimate and presenting it to the minute
 * would imply a precision nobody has. A caller who is told "about 2 hours" and waits an extra twenty
 * minutes is not surprised; one who is told "11:47" and is still blocked at 11:48 is.
 */
export function formatExpectedEnd(msRemaining: number): string {
  if (msRemaining <= 0) return "any moment now";
  const minutes = msRemaining / 60_000;
  if (minutes < 2) return "under 2 minutes";
  if (minutes < 90) {
    const rounded = Math.round(minutes / 15) * 15;
    return `about ${rounded} minutes`;
  }
  const hours = msRemaining / 3_600_000;
  if (hours < 20) {
    // Round DOWN in the hours band: an estimate that overstates the wait is worse than one that
    // understates it, because the caller can see when it passes and concludes the platform lied.
    const whole = Math.max(1, Math.floor(hours));
    return whole === 1 ? "about an hour" : `about ${whole} hours`;
  }
  return `about ${Math.round(hours / 24)} days`;
}

/** The sentence a refused caller is shown. */
export function refusalMessage(check: MaintenanceCheck): string {
  if (!check.blocked) return "";
  return `${check.reason} We expect this to be sorted in ${check.expectedEnds}.`;
}

/** Turning one off. A reason is not required to REOPEN -- closing a door is not a decision to explain. */
export function closeWindow(
  window: MaintenanceWindow,
  actorUid: string,
  now: number
): { ok: true; window: MaintenanceWindow } | { ok: false; reason: string } {
  if (window.endedAt > 0) {
    return { ok: false, reason: "That window is already closed." };
  }
  if (!actorUid) {
    return { ok: false, reason: "A closure must name who reopened the path." };
  }
  return { ok: true, window: { ...window, endedAt: now, endedBy: actorUid } };
}

/**
 * What is on right now, for the operator's own screen.
 *
 * `overdue` is surfaced first and separately because the only maintenance window that is a problem is
 * the one everyone has stopped thinking about.
 */
export interface MaintenanceStatus {
  overdue: MaintenanceWindow[];
  active: MaintenanceWindow[];
  closed: number;
}

export function maintenanceStatus(windows: MaintenanceWindow[], now: number): MaintenanceStatus {
  const open = windows.filter((window) => isWindowOpen(window, now));
  return {
    overdue: open.filter((window) => isOverdue(window, now)),
    active: open.filter((window) => !isOverdue(window, now)),
    closed: windows.filter((window) => window.endedAt > 0).length,
  };
}

/**
 * The capabilities that must NEVER be suspended, whatever the list above allows.
 *
 * `EMERGENCY` is in `MAINTAINABLE_CAPABILITIES` so an operator who wants to stop it cannot route around
 * the switch by suspending something broader -- but this function exists so the CALLABLE can refuse to
 * open one, and so the refusal is a decision written down rather than an absence.
 *
 * Distress reporting must survive any maintenance window: a person in danger does not read a maintenance
 * banner, and "the platform was down" is not an answer to a safety incident.
 */
/**
 * Capabilities an operator may actually pause, because something consults them.
 *
 * This list is deliberately shorter than `MAINTAINABLE_CAPABILITIES` and that is the point. Offering a
 * switch that changes nothing is worse than not offering it: the operator pulls MESSAGING, the banner says
 * messages are paused, the messages keep flowing, and the next incident teaches them the console cannot be
 * trusted.
 */
export const ENFORCED_CAPABILITIES: readonly MaintainableCapability[] = [
  "PAYMENTS", // createMoMoCollection + performEscrowRelease (the payout core, so the alias cannot bypass)
  "NEW_WORK", // firestore.rules, `jobs` create -- the client writes the job directly, so rules are the gate
  "MESSAGING", // firestore.rules, `jobs/{jobId}/messages` create -- chat is also client-written
  "ONBOARDING", // firestore.rules, `users` create -- the first write a new account makes
];

export function maySuspend(capability: MaintainableCapability): { ok: true } | { ok: false; reason: string } {
  if (capability === "EMERGENCY") {
    return {
      ok: false,
      reason:
        "Emergency reporting cannot be switched off. A person in danger does not read a maintenance banner.",
    };
  }
  if (!ENFORCED_CAPABILITIES.includes(capability)) {
    return {
      ok: false,
      reason:
        `${capability} is not enforced anywhere yet, so pausing it would show people an outage that does not ` +
        "happen. Nothing consults this capability; wire it to a call site before offering the switch.",
    };
  }
  return { ok: true };
}

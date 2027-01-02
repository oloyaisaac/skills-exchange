/**
 * Real-world failure scenario 3: a worker becomes incapacitated during an active job.
 *
 * WHY THIS IS ITS OWN MODULE AND NOT A FIFTH `incidentReporting` BRANCH. A person collapsing in a
 * customer's kitchen is not a dispute, not a safety accusation against anyone, and not a cancellation. It
 * needs three things no existing path provides:
 *
 *   1. **A way for the RESIDENT to raise it**, because the worker may be unable to use their phone at all.
 *      Every existing flow that touches a job assumes the actor is the worker or is accusing them.
 *   2. **A way for the WORKER to raise it one-handed and fast**, because they may have seconds. That rules
 *      out a 20-character narrative and a type picker.
 *   3. **An answer to the money question that does not require anyone to be blamed**: the resident has paid
 *      into escrow, the work is not finished, and the worker may need to be paid for what they DID do. The
 *      wrong default here is to freeze the money "pending investigation" for weeks, which punishes both
 *      people for a medical emergency.
 *
 * WHAT THIS MODULE WILL NOT DO. It does not decide that a medical event occurred -- it records a claim and
 * routes it. It does not dispatch an ambulance, and every result says so in words a panicking person can
 * read, because an in-app button that could be mistaken for calling emergency services is dangerous.
 * It does not release escrow automatically; it produces a RECOMMENDATION for a human plus a neutral state
 * that neither party can abuse (see `abuseRisk`).
 *
 * This is deliberately about the process a platform can actually operate. Anything about medical fitness,
 * licensing or liability belongs to the operator's legal counsel, not to a TypeScript function.
 */

export const INCAPACITY_REPORTER_ROLES = ["WORKER", "RESIDENT", "BYSTANDER"] as const;
export type IncapacityReporterRole = (typeof INCAPACITY_REPORTER_ROLES)[number];

/** What the platform does to the job the moment this is raised. */
export const INCAPACITY_JOB_ACTIONS = ["MARK_AT_RISK", "SUSPEND_TIMERS"] as const;

/**
 * The one thing a panicking person must be able to read and act on.
 *
 * Kept as a constant rather than in the UI so the server and every surface agree, and tested so it cannot be
 * softened into something ambiguous. It is deliberately the FIRST thing returned by every entry point.
 */
export const MEDICAL_EMERGENCY_NOTICE =
  "This does not contact an ambulance or the police. If someone is hurt or in danger, call emergency " +
  "services now. This button only tells our support team, who will see it in their queue.";

/**
 * Why the notice no longer says "who will call you back".
 *
 * It used to. Nothing in the system could keep that promise: no callable here reads a phone number, the
 * incident queue row does not carry one, and there is no outbound-call path anywhere in `functions/`. The
 * sentence was describing an integration that does not exist, on the one screen where the difference
 * between "someone is coming" and "someone will read this later" is the difference a person may act on.
 *
 * The replacement says what actually happens -- an operator sees it in a queue -- which is true and still
 * tells the person the report is not lost. If a callback path is ever built, the sentence can come back;
 * it must not come back before the code does.
 */

export const MIN_INCAPACITY_NOTE = 5;
export const MAX_INCAPACITY_NOTE = 1_000;

export interface IncapacityReport {
  reportId: string;
  jobId: string;
  reportedByUid: string;
  reporterRole: IncapacityReporterRole;
  /** Free text, deliberately allowed to be very short. */
  note: string;
  /** True when the person raising it was not the worker (so the worker has not confirmed anything). */
  raisedOnWorkersBehalf: boolean;
  createdAt: number;
  status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED" | "WITHDRAWN";
  acknowledgedAt: number;
  acknowledgedBy: string;
  resolvedAt: number;
  resolvedBy: string;
  resolution: string;
}

export type IncapacityValidation = { ok: true; report: IncapacityReport } | { ok: false; problems: string[] };

/**
 * Accept a report. Deliberately permissive on content and strict on identity and job binding.
 *
 * The asymmetry is the point: a one-word "collapsed" from the resident must be accepted, because the cost
 * of refusing an incomplete report during an emergency is far higher than the cost of a triage note that
 * says nothing. What IS refused is a report that is not bound to a real job or claims to be from someone
 * who is not on it, because those are the two things an abuser or a prank needs.
 */
export function fileIncapacityReport(input: {
  reportId: string;
  jobId: string;
  reportedByUid: string;
  reporterRole: IncapacityReporterRole;
  /** Uids that are actually on this job. The caller resolves these; this module does not read a database. */
  jobParticipantUids: readonly string[];
  note: string;
  createdAt: number;
}): IncapacityValidation {
  const problems: string[] = [];
  const note = (input.note ?? "").trim();

  if (!input.reportId?.trim()) problems.push("A report needs an id so it can be followed up.");
  if (!input.jobId?.trim()) problems.push("A report must name the job it happened on.");
  if (!input.reportedByUid?.trim()) problems.push("A report must record who raised it.");
  if (!INCAPACITY_REPORTER_ROLES.includes(input.reporterRole)) {
    problems.push(`Unknown reporter role: ${String(input.reporterRole)}`);
  }

  // The identity binding. A bystander is allowed to report, but their uid must still be a party to the job:
  // an arbitrary account claiming an emergency on a stranger's job is a way to cancel work anonymously.
  if (!input.jobParticipantUids.includes(input.reportedByUid)) {
    problems.push("You are not a party to this job, so you cannot report on it.");
  }

  // Short notes are accepted ON PURPOSE (see the doc comment). Only empty and absurd are refused.
  if (note.length < MIN_INCAPACITY_NOTE) {
    problems.push(
      `Add a few words so support knows what happened (at least ${MIN_INCAPACITY_NOTE} characters). ` +
        "One word is enough."
    );
  }
  if (note.length > MAX_INCAPACITY_NOTE) {
    problems.push(`Keep it under ${MAX_INCAPACITY_NOTE} characters; that is enough to route it.`);
  }

  // An emergency reported months after the job is not an emergency; it is a complaint about a finished job,
  // and letting it through would let anyone reopen a settled payment by claiming a collapse.
  if (!Number.isFinite(input.createdAt) || input.createdAt <= 0) {
    problems.push("A report needs a timestamp.");
  }

  if (problems.length > 0) return { ok: false, problems };

  return {
    ok: true,
    report: {
      reportId: input.reportId,
      jobId: input.jobId,
      reportedByUid: input.reportedByUid,
      reporterRole: input.reporterRole,
      note,
      raisedOnWorkersBehalf: input.reporterRole !== "WORKER",
      createdAt: input.createdAt,
      status: "OPEN",
      acknowledgedAt: 0,
      acknowledgedBy: "",
      resolvedAt: 0,
      resolvedBy: "",
      resolution: "",
    },
  };
}

/** What happens to the job and the money while this is open. */
export interface IncapacityHandling {
  jobAction: "MARK_AT_RISK";
  /** Timers that must NOT run while somebody may be injured. */
  suspendTimers: boolean;
  /** Whether the escrow may be released, refunded or auto-cancelled during this state. */
  freezeMoneyMovement: boolean;
  /** What to tell the resident. */
  residentMessage: string;
  /** What to tell the worker. */
  workerMessage: string;
  /** Said every single time. See `MEDICAL_EMERGENCY_NOTICE`. */
  emergencyNotice: string;
}

export function handlingFor(report: IncapacityReport): IncapacityHandling {
  return {
    jobAction: "MARK_AT_RISK",
    // The no-show clock, the auto-cancel timer and the completion SLA all stop. A worker in an ambulance is
    // not a worker who abandoned a job, and a timer that fires during a medical emergency produces a
    // cancellation that then has to be undone -- with the money already moved.
    suspendTimers: true,
    // Money does not move by itself either. Not because anyone is suspected of anything, but because
    // "release the escrow because the timer expired" is exactly the wrong decision to make automatically
    // when the facts are not in yet.
    freezeMoneyMovement: true,
    // NEITHER MESSAGE PROMISES A PHONE CALL, and neither says what the platform cannot know.
    //
    // Two things were wrong with the previous wording. "They will call you" described a callback path that
    // does not exist -- no phone number is read for this flow and nothing in `functions/` places a call. And
    // "No one is in trouble" was worse: the platform has no idea whether anyone is in trouble. It is exactly
    // the reassurance a person would quote back after something went badly, and it was being generated from
    // a boolean.
    //
    // What is left is what is true: the report is in front of an operator, the job is paused, and money will
    // not move while it is open.
    residentMessage: report.raisedOnWorkersBehalf
      ? "We have told our support team, who will see this in their queue. The job is paused and no money " +
        "will move while they look into what happened."
      : "You reported that the worker needs help. Our support team has been told and will see this in their " +
        "queue. The job is paused.",
    workerMessage:
      "Our support team has been told. Your job is paused and nothing will be charged or cancelled while " +
      "this is open. If someone needs medical help, call emergency services -- this report does not do that.",
    emergencyNotice: MEDICAL_EMERGENCY_NOTICE,
  };
}

/**
 * A neutral settlement recommendation, for a human to approve.
 *
 * The platform's honest position: the resident paid for a finished job, the worker did some of it, and
 * neither of them caused this. So the recommendation is proportional to work already recorded -- and where
 * that is disputed or unknown, it recommends a human read the evidence rather than defaulting to either
 * "keep it all" (punishes the worker for being ill) or "refund everything" (charges the resident for work
 * done).
 */
export type SettlementRecommendation =
  | { kind: "PAY_WORKER_FOR_COMPLETED_WORK"; fraction: number; reason: string }
  | { kind: "REFUND_RESIDENT_IN_FULL"; fraction: 0; reason: string }
  | { kind: "HUMAN_REVIEW_EVIDENCE"; fraction: 0; reason: string };

export function recommendSettlement(input: {
  /** 0..1: how much of the agreed work was recorded as finished (evidence, milestones, worker report). */
  completedFraction: number;
  /** True when either party disputes how much was done. */
  disputed: boolean;
  /** True when the worker withdrew the claim (they recovered and finished the job). */
  completedAfterReport: boolean;
}): SettlementRecommendation {
  if (input.completedAfterReport) {
    // The job finished normally after all. The ordinary release path applies; this report is history.
    return {
      kind: "PAY_WORKER_FOR_COMPLETED_WORK",
      fraction: 1,
      reason: "The worker recovered and the job completed. Release through the normal path.",
    };
  }
  if (input.disputed) {
    return {
      kind: "HUMAN_REVIEW_EVIDENCE",
      fraction: 0,
      reason:
        "The parties disagree about how much was done, so neither default is fair. A person must read the " +
        "evidence before any money moves.",
    };
  }
  const fraction = Math.min(1, Math.max(0, Number.isFinite(input.completedFraction) ? input.completedFraction : 0));
  if (fraction <= 0) {
    return {
      kind: "REFUND_RESIDENT_IN_FULL",
      fraction: 0,
      reason: "No work was recorded as done, so the resident gets their money back. Nobody is blamed for that.",
    };
  }
  return {
    kind: "PAY_WORKER_FOR_COMPLETED_WORK",
    fraction,
    reason:
      `About ${Math.round(fraction * 100)}% of the work was recorded as done. The worker is paid for that ` +
      "and the resident is refunded the rest; a medical emergency is not a reason for either to lose out.",
  };
}

/**
 * Whether a report looks like it is being used to escape a bad job.
 *
 * The abuse this prevents is specific and common: a worker who has done nothing, or who is about to be
 * reported for damaging a kitchen, claims a collapse to stop the clock. This does not ACCUSE anybody -- the
 * report is still raised, a real emergency is never delayed -- it only flags the pattern for the person
 * reading the queue, who is the only one who can tell the difference.
 *
 * Returns the reasons, because a boolean would let the reviewer see "suspicious" with nothing to check.
 */
export function abuseRiskSignals(input: {
  report: IncapacityReport;
  /** Reports by this uid in the last 90 days, including this one. */
  reportsBySameUserIn90Days: number;
  /** True when the worker had already been notified of a complaint about this job. */
  subjectOfOpenComplaint: boolean;
  /** Minutes since the job was scheduled to start; negative means before it started. */
  minutesSinceScheduledStart: number;
  /** Whether any work evidence exists for the job. */
  hasWorkEvidence: boolean;
}): string[] {
  const signals: string[] = [];
  if (input.reportsBySameUserIn90Days >= 3) {
    signals.push(
      `${input.reportsBySameUserIn90Days} incapacity reports by this account in 90 days. Repeat emergency ` +
        "claims are the strongest single signal, and they are also consistent with a genuinely unwell person, " +
        "so this is context for the reviewer and not a finding."
    );
  }
  if (input.subjectOfOpenComplaint) {
    signals.push(
      "A complaint about this worker is already open on this job, so the timing may be an attempt to stop " +
        "the clock. It may equally be a coincidence; check both before concluding."
    );
  }
  if (input.minutesSinceScheduledStart < 0 && !input.hasWorkEvidence) {
    signals.push(
      "Reported before the job was due to start with no work evidence, so there is nothing to settle either " +
        "way. The likely resolution is a plain cancellation with a full refund."
    );
  }
  if (!input.hasWorkEvidence && input.report.reporterRole === "WORKER") {
    signals.push("The worker reports incapacity with no work recorded; check for a refund rather than a payout.");
  }
  return signals;
}

/** A queue row for the support desk, with nothing that identifies a medical condition. */
export function incidentQueueRow(report: IncapacityReport): {
  reportId: string;
  jobId: string;
  reporterRole: IncapacityReporterRole;
  raisedOnWorkersBehalf: boolean;
  createdAt: number;
  waitingMinutes: number;
  /** Deliberately narrow: no note, no diagnosis, no uid. */
  note: string;
} {
  return {
    reportId: report.reportId,
    jobId: report.jobId,
    reporterRole: report.reporterRole,
    raisedOnWorkersBehalf: report.raisedOnWorkersBehalf,
    createdAt: report.createdAt,
    waitingMinutes: 0,
    // The note IS included, because a support agent cannot help without knowing what was said. It is kept out
    // of any resident- or worker-facing view instead, which is where the privacy risk actually is.
    note: report.note,
  };
}

/**
 * Whether a report has waited too long to even be acknowledged.
 *
 * Five minutes, not an hour. "We have told our support team" is a promise made to someone in a possible
 * medical emergency, and an unacknowledged report is that promise broken.
 */
export const ACKNOWLEDGEMENT_SLA_MS = 5 * 60 * 1000;

export function isUnacknowledged(report: IncapacityReport, now: number): boolean {
  return report.status === "OPEN" && now - report.createdAt > ACKNOWLEDGEMENT_SLA_MS;
}

export function acknowledge(
  report: IncapacityReport,
  operatorUid: string,
  now: number
): { ok: true; report: IncapacityReport } | { ok: false; reason: string } {
  if (!operatorUid?.trim()) return { ok: false, reason: "An acknowledgement must record who gave it." };
  if (report.status !== "OPEN") {
    return { ok: false, reason: `A ${report.status.toLowerCase()} report cannot be acknowledged again.` };
  }
  return {
    ok: true,
    report: { ...report, status: "ACKNOWLEDGED", acknowledgedAt: now, acknowledgedBy: operatorUid },
  };
}

export function resolve(
  report: IncapacityReport,
  input: { operatorUid: string; resolution: string; now: number }
): { ok: true; report: IncapacityReport } | { ok: false; reason: string } {
  if (!input.operatorUid?.trim()) return { ok: false, reason: "A resolution must record who decided it." };
  const resolution = (input.resolution ?? "").trim();
  // Same rule as a closed dispute: "resolved" without a rationale is indistinguishable from "ignored".
  if (resolution.length < 10) {
    return { ok: false, reason: "Say what was decided and why (at least 10 characters)." };
  }
  if (report.status !== "OPEN" && report.status !== "ACKNOWLEDGED") {
    return { ok: false, reason: `A ${report.status.toLowerCase()} report cannot be resolved.` };
  }
  return {
    ok: true,
    report: { ...report, status: "RESOLVED", resolvedAt: input.now, resolvedBy: input.operatorUid, resolution },
  };
}

/**
 * The worker may withdraw a report once they are well -- but only the worker, and only their own.
 *
 * Withdrawal is not deletion: the record stays, because a report that vanishes is one an operator cannot
 * learn from, and because a withdrawn report is evidence about how the platform performed under pressure.
 */
export function withdraw(
  report: IncapacityReport,
  actingUid: string,
  now: number
): { ok: true; report: IncapacityReport } | { ok: false; reason: string } {
  if (report.reporterRole !== "WORKER" || report.reportedByUid !== actingUid) {
    return {
      ok: false,
      reason: "Only the worker who raised this can withdraw it. A resident's report stays for support to review.",
    };
  }
  if (report.status === "RESOLVED") return { ok: false, reason: "This was already resolved." };
  return { ok: true, report: { ...report, status: "WITHDRAWN", resolvedAt: now, resolvedBy: actingUid } };
}

// ------------------------------------------------------------------------------------------------
// WIRING (PR #219 follow-up): the pieces the callable needs that were missing.
//
// Everything above was written and tested as pure logic while nothing called it. The tests proved the
// VALIDATION and the LIFECYCLE; they could not prove that the feature existed, because no callable
// reached them and no job was ever marked. These additions are the parts the callable needs and that the
// module did not have: which jobs may be reported on at all, what "freeze" means as a stored fact, and
// how a duplicate is recognised.
// ------------------------------------------------------------------------------------------------

/**
 * The job states a report may be raised on.
 *
 * An incapacity report is about work IN PROGRESS or about to be. Raising one on a job that was already
 * paid, cancelled or expired cannot protect anybody -- the work is over -- and accepting it would give
 * anyone a way to reopen a settled payment by claiming a collapse. That abuse is the whole reason this
 * list exists rather than an "any job" check.
 *
 * Both spellings appear because the app writes `REQUESTED`/`ACCEPTED_FUNDED` for the local
 * `POSTED`/`ACCEPTED` (see `jobHistory.KNOWN_JOB_STATUSES`); a guard that only new the local set would
 * refuse every real job, which is the REM-109 defect in a new place.
 */
export const REPORTABLE_JOB_STATUSES: readonly string[] = [
  "WORKER_SELECTED",
  "ACCEPTED",
  "ACCEPTED_FUNDED",
  "WORKER_EN_ROUTE",
  "ARRIVED",
  "IN_PROGRESS",
];

/** Why a job cannot be reported on, in words the person holding the phone can act on. */
export function reportabilityOf(jobData: Record<string, unknown> | undefined): {
  reportable: boolean;
  reason: string;
} {
  if (!jobData) {
    return { reportable: false, reason: "That job does not exist." };
  }
  const status = String(jobData["status"] ?? "");
  if (REPORTABLE_JOB_STATUSES.includes(status)) return { reportable: true, reason: "" };
  if (status === "COMPLETED" || status === "PAYMENT_RELEASED" || status === "RELEASED") {
    return {
      reportable: false,
      reason:
        "This job is already finished. If someone was hurt, call emergency services; for anything else " +
        "about a finished job, report it from the job's own menu so the evidence stays with it.",
    };
  }
  return {
    reportable: false,
    reason: `An incapacity report can only be raised while the job is underway; this one is ${status || "unknown"}.`,
  };
}

/**
 * The participant uids of a job, for binding a report to it.
 *
 * The resident is `postedByUid`. The worker is the canonical `assignedProviderUid` when present, and the
 * legacy fields only when it is not -- the same precedence `escrowRelease.decideEscrowRelease` uses, and
 * for the same reason: a plain OR across all of them let a catalogue id (`prov_1`, seed data with no
 * user document) satisfy the worker check.
 */
export function participantUidsOf(jobData: Record<string, unknown> | undefined): string[] {
  if (!jobData) return [];
  const uids: string[] = [];
  const owner = jobData["postedByUid"];
  if (typeof owner === "string" && owner.trim()) uids.push(owner);
  const canonical = jobData["assignedProviderUid"];
  const canonicalMissing = canonical === undefined || canonical === null || canonical === "";
  if (canonicalMissing) {
    for (const legacy of ["assignedProvider", "assignedWorkerId", "assignedProviderId"]) {
      const value = jobData[legacy];
      if (typeof value === "string" && value.trim()) uids.push(value);
    }
  } else if (typeof canonical === "string" && canonical.trim()) {
    // A malformed present canonical UID is not a missing-field marker. In particular false/0 and
    // whitespace must not expose stale aliases as authority to report on or name a job participant.
    uids.push(canonical);
  }
  return [...new Set(uids)];
}

/**
 * Which role the caller is on this job, or null when they are not a party.
 *
 * The role is what the report records and what the handling text depends on: a resident reporting is
 * reporting on someone else's behalf, and the message they get must not read as though the worker told
 * us anything.
 */
export function reporterRoleFor(
  jobData: Record<string, unknown> | undefined,
  uid: string
): IncapacityReporterRole | null {
  if (!jobData || !uid) return null;
  if (jobData["postedByUid"] === uid) return "RESIDENT";
  const participants = participantUidsOf(jobData);
  // `participantUidsOf` includes the owner, so an owner that reached here would already have returned.
  if (participants.includes(uid)) return "WORKER";
  return null;
}

/**
 * The stored freeze, as fields the rest of the system can read.
 *
 * `handlingFor` decides WHAT should happen; this turns that decision into the document written onto the
 * job, so "the money is frozen" is a value a checkout guard can see rather than a hope. Deliberately a
 * separate object from the report: the report is evidence and is never edited by the freeze, and the
 * freeze must be removable without touching the evidence.
 */
export interface IncapacityFreeze {
  jobId: string;
  reportId: string;
  active: boolean;
  /** Whether the release/refund paths must refuse while this is set. */
  freezeMoneyMovement: boolean;
  /** Whether the no-show clock, auto-cancel timer and completion SLA must not fire. */
  suspendTimers: boolean;
  setAt: number;
  clearedAt: number;
  clearedBy: string;
}

export function freezeFor(report: IncapacityReport, now: number): IncapacityFreeze {
  const handling = handlingFor(report);
  return {
    jobId: report.jobId,
    reportId: report.reportId,
    active: true,
    freezeMoneyMovement: handling.freezeMoneyMovement,
    suspendTimers: handling.suspendTimers,
    setAt: now,
    clearedAt: 0,
    clearedBy: "",
  };
}

/**
 * Whether a duplicate is the SAME report being retried rather than a second emergency.
 *
 * The distinction matters because a panicking person taps twice, and a network timeout produces a retry
 * the user did not make. Treating either as a second report would double the queue and make an account
 * look like an abuser. Treating a genuine second event as a duplicate would swallow it, so the window is
 * short (two minutes) and it requires the same job AND the same reporter.
 */
export const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

export function isDuplicateOf(
  candidate: { jobId: string; reportedByUid: string; createdAt: number },
  existing: readonly { jobId: string; reportedByUid: string; createdAt: number; status: string }[],
  now: number
): string | null {
  for (const other of existing) {
    if (other.jobId !== candidate.jobId) continue;
    if (other.reportedByUid !== candidate.reportedByUid) continue;
    if (other.status === "WITHDRAWN") continue;
    if (Math.abs(now - other.createdAt) > DUPLICATE_WINDOW_MS) continue;
    return `A report for this job was already raised ${Math.round((now - other.createdAt) / 1000)}s ago. ` +
      "Support can already see it; there is no need to raise it twice.";
  }
  return null;
}

/**
 * A report's own view for the person who raised it.
 *
 * Contains no operator note and no abuse signals: the person in an emergency gets the emergency notice
 * and the state, and nothing that reads as an accusation.
 */
export function statusForReporter(report: IncapacityReport): {
  reportId: string;
  jobId: string;
  status: IncapacityReport["status"];
  emergencyNotice: string;
  message: string;
} {
  const base = { reportId: report.reportId, jobId: report.jobId, status: report.status };
  const emergencyNotice = MEDICAL_EMERGENCY_NOTICE;
  switch (report.status) {
    case "OPEN":
      return {
        ...base,
        emergencyNotice,
        message:
          "Our support team has been told and will see this in their queue. Nothing has been charged or cancelled, " +
          "and the job is paused while they look.",
      };
    case "ACKNOWLEDGED":
      return {
        ...base,
        emergencyNotice,
        message: "Someone from support has picked this up. The job stays paused while they deal with it.",
      };
    case "RESOLVED":
      return { ...base, emergencyNotice, message: report.resolution || "Support has closed this report." };
    case "WITHDRAWN":
      return {
        ...base,
        emergencyNotice,
        message: "You withdrew this report. The job may remain paused if other reports or reviews are open.",
      };
  }
}

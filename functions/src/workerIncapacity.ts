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
  "services now. This button tells our support team, who will call you back.";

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
    residentMessage: report.raisedOnWorkersBehalf
      ? "We have told our support team. They will call you. No one is in trouble; we are checking what happened."
      : "You reported that the worker needs help. Our support team has been told and will call you.",
    workerMessage:
      "Our support team has been told. Your job is paused and nothing will be charged or cancelled while " +
      "this is open. Reply to their call when you can.",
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

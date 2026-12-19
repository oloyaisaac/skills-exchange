// R10-P2-02 / R10-P2-07: reports that reach an operator, and safety metrics that can be read.
//
// `reportUser` wrote to a Room table and nothing else: no Firestore collection, no rule, no admin
// queue. A report filed on a phone was invisible to every operator on every other device, and a
// reinstall erased it. The DSAR export even read a `reports` collection that nothing wrote.
//
// This module owns the shape, the priority, the triage state machine and the metrics. The callables
// in `index.ts` own identity and storage.

export const REPORT_CATEGORIES = [
  "SAFETY",
  "FRAUD",
  "HARASSMENT",
  "NO_SHOW",
  "PAYMENT_ABUSE",
  "OTHER",
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const REPORT_STATUS = {
  open: "OPEN",
  triaging: "TRIAGING",
  actioned: "ACTIONED",
  dismissed: "DISMISSED",
} as const;

export type ReportStatus = (typeof REPORT_STATUS)[keyof typeof REPORT_STATUS];

/** How long an operator has to first contact the reporter, by category. */
export const FIRST_RESPONSE_HOURS: Record<ReportCategory, number> = {
  SAFETY: 1,
  FRAUD: 4,
  HARASSMENT: 4,
  NO_SHOW: 24,
  PAYMENT_ABUSE: 24,
  OTHER: 48,
};

export const MAX_DETAILS_LENGTH = 2000;
/** A reporter cannot open an unlimited number of reports against the same person. */
export const MAX_OPEN_REPORTS_PER_SUBJECT = 5;

export interface ReportRecord {
  id: string;
  reportedBy: string;
  subjectUid: string;
  subjectName: string;
  jobId: string;
  category: ReportCategory;
  details: string;
  priority: "P0" | "P1" | "P2";
  status: ReportStatus;
  createdAt: number;
  updatedAt: number;
  slaDueAt: number;
  triagedBy: string;
  triagedAt: number;
  outcome: string;
  adminNotes: string;
  /**
   * REM-128: the message this report is about, when it is about one.
   *
   * An empty string for every ordinary account report. When present it is `jobs/{jobId}/messages/
   * {messageId}`, and it exists so a moderator reads the actual message -- timestamped, attributable
   * to its author -- instead of a retelling. The retelling is what `details` already was, and asking
   * a harassment victim to reproduce the harassment in their own words is both an extra burden and a
   * worse record.
   */
  messageRef?: {
    jobId: string;
    messageId: string;
    /** The author of the message, read from the message document and not from the report payload. */
    senderId: string;
    /** A snapshot of the text, so the report still means something if the message is ever purged. */
    text: string;
    /** The message's own timestamp, not the report's. */
    sentAt: number;
  };
}

export interface ReportDraftInput {
  subjectUid?: unknown;
  /**
   * REM-128: `{ jobId, messageId }` when the report is about a message. The message's AUTHOR, TEXT
   * and TIMESTAMP are deliberately not taken from here -- they are read server-side from the message
   * document, because a report that let its filer state what the message said is the retelling this
   * field exists to replace.
   */
  message?: unknown;
  subjectName?: unknown;
  jobId?: unknown;
  category?: unknown;
  details?: unknown;
}

/**
 * Validate and normalise a report a client is asking to file.
 *
 * Fail closed: an unknown category, a missing subject, a self-report or an empty explanation is
 * refused rather than stored as a vague row nobody can action.
 */
export function buildReportRecord(
  input: ReportDraftInput,
  context: {
    id: string;
    reporterUid: string;
    now: number;
    priorOpenReportsAgainstSubject: number;
    /**
     * REM-128: the message this report is about, already READ FROM FIRESTORE by the caller.
     *
     * Passed in rather than looked up here so this stays a pure function like its neighbours: the
     * caller owns identity and retrieval (see the note at the top of this module), and the rule that
     * the reporter must be able to read the message belongs with the code that can read it.
     */
    message?: { jobId: string; messageId: string; senderId: string; text: string; sentAt: number };
  }
): ReportRecord {
  const subjectUid = typeof input.subjectUid === "string" ? input.subjectUid.trim() : "";
  if (!subjectUid) throw new Error("a report needs the account it is about");
  if (!context.reporterUid) throw new Error("a report needs a signed-in reporter");
  if (subjectUid === context.reporterUid) throw new Error("an account cannot report itself");

  const category = String(input.category ?? "").trim().toUpperCase() as ReportCategory;
  if (!REPORT_CATEGORIES.includes(category)) {
    throw new Error(`category must be one of ${REPORT_CATEGORIES.join(", ")}`);
  }

  const hasMessage = Boolean(context.message);
  const details = typeof input.details === "string" ? input.details.trim().slice(0, MAX_DETAILS_LENGTH) : "";
  // REM-128: the explanation requirement exists so an operator has something to act on. When the
  // report carries the message itself, that requirement is already met by better evidence than the
  // reporter could type -- so requiring a description HERE would ask a harassment victim to
  // reproduce the harassment as the price of reporting it. A short note is still welcome.
  if (!hasMessage && details.length < 10) {
    throw new Error("describe what happened, in at least a sentence, so an operator can act on it");
  }

  if (context.priorOpenReportsAgainstSubject >= MAX_OPEN_REPORTS_PER_SUBJECT) {
    throw new Error("there are already several open reports about this account; support will follow up");
  }

  const jobId = typeof input.jobId === "string" ? input.jobId.trim() : "";
  const subjectName = typeof input.subjectName === "string" ? input.subjectName.trim().slice(0, 120) : "";
  const priority = reportPriority(category, context.priorOpenReportsAgainstSubject);

  return {
    id: context.id,
    reportedBy: context.reporterUid,
    subjectUid,
    subjectName,
    jobId,
    category,
    details,
    priority,
    status: REPORT_STATUS.open,
    createdAt: context.now,
    updatedAt: context.now,
    slaDueAt: context.now + FIRST_RESPONSE_HOURS[category] * 60 * 60 * 1000,
    triagedBy: "",
    triagedAt: 0,
    outcome: "",
    adminNotes: "",
    ...(context.message ? { messageRef: context.message } : {}),
  };
}

/**
 * Priority is a function of what the report is about and how often this subject has been reported.
 * A safety report is always P0; a repeat subject escalates one step even for a low-severity category.
 */
export function reportPriority(
  category: ReportCategory,
  priorOpenReportsAgainstSubject: number
): "P0" | "P1" | "P2" {
  if (category === "SAFETY") return "P0";
  if (category === "FRAUD" || category === "HARASSMENT") {
    return priorOpenReportsAgainstSubject >= 1 ? "P0" : "P1";
  }
  return priorOpenReportsAgainstSubject >= 2 ? "P1" : "P2";
}

export interface TriageCommand {
  report: ReportRecord;
  status: ReportStatus;
  outcome: string;
  notes?: string;
  adminUid: string;
  now: number;
}

/**
 * The triage state machine.
 *
 * Every transition names the operator and the moment, and a closed report cannot be re-opened by the
 * same call (a new report is filed instead) — an audit trail that can be rewritten is not one.
 */
export function decideTriage(command: TriageCommand): ReportRecord {
  const { report, status, outcome, adminUid, now } = command;
  if (!adminUid) throw new Error("a triage decision must be attributed to an operator");
  if (report.status === REPORT_STATUS.actioned || report.status === REPORT_STATUS.dismissed) {
    throw new Error("this report is already closed; file a new report rather than reopening it");
  }
  if (status === REPORT_STATUS.open) throw new Error("triage must move the report forward");
  if (status === REPORT_STATUS.actioned || status === REPORT_STATUS.dismissed) {
    if (!outcome || outcome.trim().length < 5) {
      throw new Error("closing a report needs an outcome an auditor can read");
    }
  }
  return {
    ...report,
    status,
    outcome: outcome.trim().slice(0, 500),
    adminNotes: (command.notes ?? report.adminNotes ?? "").trim().slice(0, 1000),
    triagedBy: adminUid,
    triagedAt: now,
    updatedAt: now,
  };
}

/**
 * The operator-facing sentence for a recorded triage decision.
 *
 * Composed on the server, from the stored record, so the console cannot show a success the database
 * did not take — and so the SLA verdict is the server's, not the device's clock.
 */
export function triageMessage(report: ReportRecord): string {
  const verdict =
    report.status === REPORT_STATUS.actioned || report.status === REPORT_STATUS.dismissed
      ? "closed"
      : "moved to triage";
  const metSla = report.triagedAt > 0 && report.triagedAt <= report.slaDueAt;
  return `Report ${report.id} ${verdict} (${report.status}, ${report.priority}); first response ${
    metSla ? "within" : "past"
  } the ${FIRST_RESPONSE_HOURS[report.category]}-hour target.`;
}

export interface SafetyIncidentSummary {
  id: string;
  status: string;
  raisedAt: number;
  acknowledgedAt?: number;
  dispatchStatus?: string;
}

export interface SafetyReportSummary {
  id: string;
  category: string;
  priority: string;
  status: string;
  createdAt: number;
  slaDueAt: number;
  triagedAt?: number;
  /**
   * Which vocabulary `status` belongs to.
   *
   * A `reports` record uses OPEN/TRIAGING/ACTIONED/DISMISSED; a `safety_incidents` record uses
   * REPORTED/TRIAGED/INVESTIGATING/ACTION_TAKEN/CLOSED/REJECTED. The counts below used to test only
   * the first vocabulary, so an incident awaiting triage matched neither "open" nor "closed" and
   * disappeared from the dashboard entirely -- an untriaged CRITICAL incident, the one case the page
   * exists for, was invisible to the numbers.
   *
   * Optional so existing callers keep working; absent means the report vocabulary.
   */
  vocabulary?: "REPORT" | "INCIDENT";
}

export interface SafetyMetrics {
  generatedAt: number;
  windowDays: number;
  sosRaised: number;
  sosAcknowledged: number;
  /** Median seconds from raise to operator acknowledgement, over acknowledged incidents only. */
  medianAckSeconds: number | null;
  /** Incidents never acknowledged, and how old the oldest is. */
  sosUnacknowledged: number;
  oldestUnacknowledgedSeconds: number | null;
  /** Incidents whose SMS dispatch never succeeded (FAILED or NO_RECIPIENTS) — a duty-of-care signal. */
  sosDispatchFailed: number;
  reportsOpen: number;
  reportsBreachingSla: number;
  reportsClosed: number;
  medianReportFirstResponseSeconds: number | null;
  byCategory: Record<string, number>;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[middle - 1] + sorted[middle]) / 2) : sorted[middle];
}

/**
 * The trust & safety numbers the reviewer asked for: how fast operators acknowledge an emergency,
 * how many emergencies were never answered, and how many reports are past their first-response SLA.
 *
 * Deliberately computes from the records the platform already keeps, so the metric cannot drift from
 * the data. A metric nobody can compute is a slogan.
 */
export function safetyMetrics(input: {
  now: number;
  windowDays?: number;
  incidents: SafetyIncidentSummary[];
  reports: SafetyReportSummary[];
}): SafetyMetrics {
  const windowDays = input.windowDays ?? 30;
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const from = input.now - windowMs;
  const incidents = input.incidents.filter((incident) => incident.raisedAt >= from);
  const reports = input.reports.filter((report) => report.createdAt >= from);

  const ackSeconds = incidents
    .filter((incident) => (incident.acknowledgedAt ?? 0) > incident.raisedAt)
    .map((incident) => Math.round(((incident.acknowledgedAt as number) - incident.raisedAt) / 1000));
  const unacknowledged = incidents.filter((incident) => !((incident.acknowledgedAt ?? 0) > incident.raisedAt));

  // Every non-terminal status counts as open, in whichever vocabulary the record uses. Terminal means
  // the desk is finished with it: ACTIONED/DISMISSED for a report, ACTION_TAKEN/CLOSED/REJECTED for an
  // incident. Anything else is still the desk's responsibility, and a record that is nobody's
  // responsibility is the definition of one that gets forgotten.
  const TERMINAL = new Set(["ACTIONED", "DISMISSED", "ACTION_TAKEN", "CLOSED", "REJECTED"]);
  const openReports = reports.filter((report) => !TERMINAL.has(report.status));
  const closed = reports.filter((report) => TERMINAL.has(report.status));
  const firstResponse = closed
    .filter((report) => (report.triagedAt ?? 0) > report.createdAt)
    .map((report) => Math.round(((report.triagedAt as number) - report.createdAt) / 1000));

  const byCategory: Record<string, number> = {};
  for (const report of reports) byCategory[report.category] = (byCategory[report.category] ?? 0) + 1;

  return {
    generatedAt: input.now,
    windowDays,
    sosRaised: incidents.length,
    sosAcknowledged: ackSeconds.length,
    medianAckSeconds: median(ackSeconds),
    sosUnacknowledged: unacknowledged.length,
    oldestUnacknowledgedSeconds:
      unacknowledged.length === 0
        ? null
        : Math.max(...unacknowledged.map((incident) => Math.round((input.now - incident.raisedAt) / 1000))),
    sosDispatchFailed: incidents.filter(
      (incident) => incident.dispatchStatus === "FAILED" || incident.dispatchStatus === "NO_RECIPIENTS"
    ).length,
    reportsOpen: openReports.length,
    reportsBreachingSla: openReports.filter((report) => input.now > report.slaDueAt).length,
    reportsClosed: closed.length,
    medianReportFirstResponseSeconds: median(firstResponse),
    byCategory,
  };
}

/** One line for the operator log and the admin console: counts only, never a person or a phone. */
export function metricsLine(metrics: SafetyMetrics): string {
  return (
    `safety: sos=${metrics.sosRaised} unacked=${metrics.sosUnacknowledged} ` +
    `medianAck=${metrics.medianAckSeconds ?? "n/a"}s dispatchFailed=${metrics.sosDispatchFailed} ` +
    `reportsOpen=${metrics.reportsOpen} breachingSla=${metrics.reportsBreachingSla}`
  );
}

/**
 * REM-128: may this reporter report THIS message, and on whose behalf does the report stand?
 *
 * The callable in `index.ts` reads the job and the message and hands the facts here. It lives in this
 * module, as a pure function, for the reason the whole audit has kept rediscovering: `index.ts` is a
 * fifteen-thousand-line file of side effects that no unit test can reach, so a security decision
 * written inline there is verified by reading it. A decision expressed as data in and data out is
 * verified by running it -- and the inline version of exactly this check was, in fact, silently
 * removable without failing a single test.
 *
 * The three refusals are the three ways a message report could be abused:
 *   - by a stranger, whose copy of somebody else's message would end up in a report they can read;
 *   - against an innocent third party, by attaching a message whose AUTHOR is someone else;
 *   - against oneself, which is either a mistake or an attempt to burn the report budget.
 */
export type MessageReportDecision =
  | { kind: "REPORT"; subjectUid: string; message: NonNullable<ReportRecord["messageRef"]> }
  | { kind: "REJECT"; reason: string; message: string };

export function decideMessageReport(input: {
  reporterUid: string;
  job: { postedByUid?: unknown; assignedProviderUid?: unknown } | undefined;
  /** `undefined` when the message document does not exist. */
  message:
    | { jobId: string; messageId: string; senderId?: unknown; text?: unknown; timestamp?: unknown }
    | undefined;
}): MessageReportDecision {
  const { reporterUid, job, message } = input;
  if (!reporterUid) {
    return { kind: "REJECT", reason: "unauthenticated", message: "Sign in to report a message." };
  }
  if (!job) {
    return { kind: "REJECT", reason: "not-found", message: "That job no longer exists." };
  }
  const isParticipant = job.postedByUid === reporterUid || job.assignedProviderUid === reporterUid;
  if (!isParticipant) {
    return {
      kind: "REJECT",
      reason: "permission-denied",
      message: "You can only report a message from a job you are part of.",
    };
  }
  if (!message) {
    return { kind: "REJECT", reason: "not-found", message: "That message no longer exists." };
  }
  const senderId = String(message.senderId ?? "").trim();
  if (!senderId) {
    // Attribution is the whole value of the reference; a message with no author cannot support a
    // report about its author, and guessing one would be worse than refusing.
    return {
      kind: "REJECT",
      reason: "failed-precondition",
      message: "That message has no recorded author, so it cannot be reported.",
    };
  }
  if (senderId === reporterUid) {
    return {
      kind: "REJECT",
      reason: "invalid-argument",
      message: "An account cannot report its own message.",
    };
  }
  return {
    kind: "REPORT",
    // The AUTHOR decides the subject. This is the field that stops a report being filed against an
    // innocent third party while carrying somebody else's message as its evidence.
    subjectUid: senderId,
    message: {
      jobId: message.jobId,
      messageId: message.messageId,
      senderId,
      text: String(message.text ?? "").slice(0, MAX_DETAILS_LENGTH),
      sentAt: Number(message.timestamp ?? 0) || 0,
    },
  };
}

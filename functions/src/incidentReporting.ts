// PHASE 7 / brief §13 (safety and trust) and §14 (moderation).
//
// The audit found no incident or safety-reporting core in the repository: a user who felt unsafe had
// no path that recorded a report, triaged it, or forced action. This module is that path.
//
// Design constraints that come from the brief and from how safety reporting actually fails in
// practice:
//
//   * **A report is accepted from anyone involved, and never requires the other party's consent.**
//     Blocking a safety report because the accused has not "confirmed" anything is the classic way a
//     reporting system becomes decorative.
//   * **Severity drives an immediate, mechanical action.** A named account is frozen for HIGH/CRITICAL,
//     and CRITICAL pages a safety officer; when no subject is named, the page still happens but the
//     response reports page-only rather than claiming an account was frozen.
//   * **The reporter is never shown to the reported party.** `publicIncidentView` strips reporter
//     identity, so an accused provider cannot learn who reported them through the UI.
//   * **A closing decision requires a rationale and an action**, so "closed" cannot mean "ignored".

import { isRestrictedAt, type EnforcementRecord } from "./enforcement.js";

export const INCIDENT_TYPES = [
  "assault_or_threat",
  "harassment",
  "theft_or_property_damage",
  "fraud_or_scam",
  "unsafe_conditions",
  "discrimination",
  "privacy_breach",
  "other",
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const INCIDENT_SEVERITY = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITY)[number];

export const INCIDENT_STATUS = ["REPORTED", "TRIAGED", "INVESTIGATING", "ACTION_TAKEN", "CLOSED", "REJECTED"] as const;
export type IncidentStatus = (typeof INCIDENT_STATUS)[number];

/** Action the platform takes immediately on receipt, before any human reads the report. */
export type ImmediateAction =
  | "NONE"
  | "FREEZE_ACCOUNT"
  | "FREEZE_AND_PAGE_SAFETY_OFFICER"
  | "PAGE_SAFETY_OFFICER";

export interface IncidentReport {
  incidentId: string;
  reporterUid: string;
  /** Who the report is about. May be a job counterparty or an unknown person at a location. */
  subjectUid?: string;
  jobId?: string;
  type: IncidentType;
  severity: IncidentSeverity;
  narrative: string;
  /** Evidence references (uploaded photo hashes, message ids). Not the evidence itself. */
  evidenceRefs: readonly string[];
  status: IncidentStatus;
  createdAt: number;
  /** Set when the report has been triaged; triage owns the SLA clock. */
  triagedAt?: number;
  /** Required to move out of INVESTIGATING. */
  decision?: {
    outcome: "ACTION_TAKEN" | "NO_ACTION" | "REJECTED";
    rationale: string;
    /** The enforcement record created, if any. Empty only for NO_ACTION/REJECTED. */
    enforcementRef?: string;
    decidedBy: string;
    decidedAt: number;
  };
}

export const IMMEDIATE_ACTION_BY_SEVERITY: Record<IncidentSeverity, ImmediateAction> = {
  LOW: "NONE",
  MEDIUM: "NONE",
  HIGH: "FREEZE_ACCOUNT",
  CRITICAL: "FREEZE_AND_PAGE_SAFETY_OFFICER",
};

const MIN_NARRATIVE = 20;
const MAX_NARRATIVE = 4_000;

/**
 * Accept a report.
 *
 * Validation here is deliberately narrow: length limits and a known type/severity. It does not
 * require evidence, does not require the subject's identity, and does not require the reporter to
 * have a completed job — a person who felt unsafe while a job was being arranged must be able to
 * report it.
 */
export function fileIncident(input: {
  incidentId: string;
  reporterUid: string;
  subjectUid?: string;
  jobId?: string;
  type: IncidentType;
  severity: IncidentSeverity;
  narrative: string;
  evidenceRefs?: readonly string[];
  createdAt: number;
}): { report: IncidentReport; immediateAction: ImmediateAction } {
  if (!input.incidentId?.trim()) throw new Error("incidentId is required");
  if (!input.reporterUid?.trim()) throw new Error("a report must record who filed it");
  if (!INCIDENT_TYPES.includes(input.type)) throw new Error(`unknown incident type: ${String(input.type)}`);
  if (!INCIDENT_SEVERITY.includes(input.severity)) throw new Error(`unknown severity: ${String(input.severity)}`);
  if (input.subjectUid && input.subjectUid === input.reporterUid) {
    throw new Error("a report cannot name its own author as the subject; file it as 'other' instead");
  }

  const narrative = (input.narrative ?? "").trim();
  if (narrative.length < MIN_NARRATIVE) {
    throw new Error(`describe what happened in at least ${MIN_NARRATIVE} characters`);
  }
  if (narrative.length > MAX_NARRATIVE) {
    throw new Error(`narrative is limited to ${MAX_NARRATIVE} characters`);
  }

  const report: IncidentReport = {
    incidentId: input.incidentId,
    reporterUid: input.reporterUid,
    subjectUid: input.subjectUid,
    jobId: input.jobId,
    type: input.type,
    severity: input.severity,
    narrative,
    evidenceRefs: [...(input.evidenceRefs ?? [])],
    status: "REPORTED",
    createdAt: input.createdAt,
  };

  const severityAction = IMMEDIATE_ACTION_BY_SEVERITY[input.severity];
  const immediateAction: ImmediateAction = input.subjectUid
    ? severityAction
    : severityAction === "FREEZE_AND_PAGE_SAFETY_OFFICER"
      ? "PAGE_SAFETY_OFFICER"
      : severityAction === "FREEZE_ACCOUNT"
        ? "NONE"
        : severityAction;

  return { report, immediateAction };
}

/** Triage: who owns it and when it must be picked up. */
export function triage(input: {
  report: IncidentReport;
  assignedTo: string;
  now: number;
  /** Hours within which first contact is required, by severity. Configurable by the business. */
  slaHours: Record<IncidentSeverity, number>;
}): IncidentReport & { dueAt: number } {
  if (!input.assignedTo?.trim()) throw new Error("triage must assign a named owner");
  if (input.report.status !== "REPORTED") {
    throw new Error(`only a newly reported incident can be triaged (status is ${input.report.status})`);
  }
  const hours = input.slaHours[input.report.severity];
  if (!Number.isFinite(hours) || hours <= 0) throw new Error(`no SLA configured for severity ${input.report.severity}`);
  return {
    ...input.report,
    status: "TRIAGED",
    triagedAt: input.now,
    dueAt: input.now + hours * 3_600_000,
  };
}

export function beginInvestigation(report: IncidentReport): IncidentReport {
  if (report.status !== "TRIAGED") throw new Error(`investigation starts from TRIAGED (status is ${report.status})`);
  return { ...report, status: "INVESTIGATING" };
}

/**
 * Close a report.
 *
 * `ACTION_TAKEN` requires an enforcement reference, because "action taken" with nothing to point at
 * is how a safety queue looks healthy while nothing changed. `NO_ACTION` and `REJECTED` require a
 * rationale of real length for the same reason.
 */
export function decideIncident(input: {
  report: IncidentReport;
  outcome: "ACTION_TAKEN" | "NO_ACTION" | "REJECTED";
  rationale: string;
  enforcementRef?: string;
  decidedBy: string;
  now: number;
}): IncidentReport {
  if (input.report.status !== "INVESTIGATING") {
    throw new Error(`a decision requires an investigation first (status is ${input.report.status})`);
  }
  if (!input.decidedBy?.trim()) throw new Error("a decision must record who made it");
  const rationale = (input.rationale ?? "").trim();
  if (rationale.length < 20) throw new Error("a decision needs a substantive rationale");
  if (input.outcome === "ACTION_TAKEN" && !input.enforcementRef?.trim()) {
    throw new Error("ACTION_TAKEN requires a reference to the enforcement record it created");
  }
  if (input.outcome !== "ACTION_TAKEN" && input.enforcementRef) {
    throw new Error("an enforcement reference cannot be attached to a no-action outcome");
  }

  return {
    ...input.report,
    status: input.outcome === "REJECTED" ? "REJECTED" : "CLOSED",
    decision: {
      outcome: input.outcome,
      rationale,
      enforcementRef: input.enforcementRef,
      decidedBy: input.decidedBy,
      decidedAt: input.now,
    },
  };
}

/**
 * The view shown to the reported party, if they are told anything at all.
 *
 * The reporter is absent by construction, and the incident id is not exposed — a sequential or
 * guessable id is enough to enumerate reports. Only the type, severity and outcome survive.
 */
export function publicIncidentView(report: IncidentReport): {
  type: IncidentType;
  severity: IncidentSeverity;
  status: IncidentStatus;
  outcome?: "ACTION_TAKEN" | "NO_ACTION" | "REJECTED";
} {
  // The optional key is spread in only when a decision exists. `outcome: undefined` would still be
  // an own property, and a serialiser that keeps nulls would then publish "outcome": null.
  const outcome = report.decision?.outcome;
  return {
    type: report.type,
    severity: report.severity,
    status: report.status,
    ...(outcome === undefined ? {} : { outcome }),
  };
}

/**
 * The `policyRef` written on an enforcement record created by a safety incident. It is the join key
 * between this module and `enforcement.ts`, so the two cannot drift apart without a test failing.
 */
export const SAFETY_POLICY_REF = "SAFETY_INCIDENT";

/**
 * Whether an account is currently frozen by a safety incident.
 *
 * Composes with `enforcement.isRestrictedAt` rather than keeping a second source of truth: an
 * incident's immediate freeze is expressed as an enforcement record, and this asks whether one of
 * the safety-driven records still bites. Two independent freeze flags would eventually disagree, and
 * the disagreement would be discovered by a person who is supposed to be protected.
 *
 * Note the capability: a safety freeze removes `accept_job`, not `sign_in`, so the accused person can
 * still log in, read why, and answer the report.
 */
export function isFrozenForSafety(input: {
  uid: string;
  records: readonly EnforcementRecord[];
  now: number;
}): boolean {
  const safetyRecords = input.records.filter(
    (r) => r.targetUid === input.uid && r.policyRef === SAFETY_POLICY_REF,
  );
  return isRestrictedAt(safetyRecords, input.uid, "accept_job", input.now);
}

/** Reports that have breached their SLA, for the safety dashboard. */
export function slaBreaches(
  reports: readonly (IncidentReport & { dueAt?: number })[],
  now: number,
): (IncidentReport & { dueAt: number })[] {
  return reports.filter(
    (r): r is IncidentReport & { dueAt: number } =>
      r.dueAt !== undefined &&
      now > r.dueAt &&
      !["CLOSED", "REJECTED"].includes(r.status),
  );
}

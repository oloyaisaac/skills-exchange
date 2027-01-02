import { toMillis } from "./disputeResolution";
import { INITIAL_DASHBOARD_ROLES } from "./adminRoles";
import { normalizeCaseReference } from "./caseReference";
import { normaliseSupportTicketReference } from "./supportTickets";

export const ADMIN_DASHBOARD_QUEUE_KINDS = ["kyc", "training", "disputes", "support", "sos"] as const;
export type AdminDashboardQueueKind = (typeof ADMIN_DASHBOARD_QUEUE_KINDS)[number];

const INITIAL_DASHBOARD_ROLE_SET = new Set<string>(INITIAL_DASHBOARD_ROLES);

const DASHBOARD_STATUSES = new Set([
  "UNKNOWN",
  "NOT_STARTED",
  "SUBMITTED",
  "UNDER_REVIEW",
  "PENDING_REVIEW",
  "PENDING",
  "IN_PROGRESS",
  "UNCONFIRMED",
  "UNDER_INVESTIGATION",
  "OPEN",
  "ESCALATED",
  "AWAITING_RESPONSE",
  "DECIDED",
  "APPEALED",
  "RESOLVED",
  "REJECTED",
  "CHANGES_REQUIRED",
  "APPROVED",
  "COMPLETED",
  "CLOSED",
  "WAITING_FOR_USER",
  "WITHDRAWN",
  "EVIDENCE",
  // REM-082: live SOS incident states, for the dashboard SOS summary feed.
  "ACTIVE",
  "ACKNOWLEDGED",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Returns true only for a non-empty, unique subset of the dashboard's current technical allowlist. */
export function isDashboardRoleSetAllowlisted(roles: unknown): boolean {
  return Array.isArray(roles) && roles.length > 0 &&
    roles.every((role) => typeof role === "string" && INITIAL_DASHBOARD_ROLE_SET.has(role)) &&
    new Set(roles).size === roles.length;
}

/** Status strings are server-allowlisted; malformed or future values never echo from a record. */
export function dashboardStatus(value: unknown): string {
  if (typeof value !== "string") return "UNKNOWN";
  const normalized = value.trim().toUpperCase().replace(/\s+/g, "_");
  return DASHBOARD_STATUSES.has(normalized) ? normalized : "UNKNOWN";
}

/** Convert supported persisted timestamp forms to a positive epoch-millisecond value. */
export function dashboardTimestamp(value: unknown): number | null {
  try {
    const millis = toMillis(value);
    return millis !== null && Number.isFinite(millis) && millis > 0 ? millis : null;
  } catch {
    return null;
  }
}

export interface DashboardQueueSummary {
  status: string;
  createdAt: number | null;
  updatedAt: number | null;
  deadline: number | null;
}

export interface DashboardKycQueueSummary extends DashboardQueueSummary {
  reviewType: "KYC" | "GUARANTOR";
}

export interface DashboardDisputeQueueSummary extends DashboardQueueSummary {
  reference?: string;
  appealState: "NONE" | "FILED" | "UPHELD" | "OVERTURNED";
}

export interface DashboardSupportQueueSummary extends DashboardQueueSummary {
  reference?: string;
}

function baseSummary(input: {
  status: unknown;
  createdAt: unknown;
  updatedAt: unknown;
  deadline: unknown;
}): DashboardQueueSummary {
  return {
    status: dashboardStatus(input.status),
    createdAt: dashboardTimestamp(input.createdAt),
    updatedAt: dashboardTimestamp(input.updatedAt),
    deadline: dashboardTimestamp(input.deadline),
  };
}

/** Emits only bounded KYC state/timing and a fixed review category; no worker identifier or detail. */
export function projectDashboardKycRow(input: unknown): DashboardKycQueueSummary {
  const row = isRecord(input) ? input : {};
  return {
    ...baseSummary({
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: null,
      deadline: row.deadline,
    }),
    reviewType: row.guarantorsAwaitingReview === true ? "GUARANTOR" : "KYC",
  };
}

/** Emits only the pending-review state and timestamp; worker-training evidence is never projected. */
export function projectDashboardTrainingRow(input: unknown): DashboardQueueSummary {
  const row = isRecord(input) ? input : {};
  return baseSummary({
    status: row.status === "IN_PROGRESS" ? "IN_PROGRESS" : "UNCONFIRMED",
    createdAt: row.reviewRequestedAt,
    updatedAt: null,
    deadline: null,
  });
}

/** Emits only an opaque validated case reference, state/timing, and an enum-valued appeal state. */
export function projectDashboardDisputeRow(input: unknown): DashboardDisputeQueueSummary {
  const row = isRecord(input) ? input : {};
  const appeal = isRecord(row.appeal) ? row.appeal : {};
  const appealSubmittedAt = dashboardTimestamp(appeal.submittedAt);
  const appealOutcome = appeal.outcome;
  const appealState: DashboardDisputeQueueSummary["appealState"] = appealSubmittedAt === null
    ? "NONE"
    : appealOutcome === "UPHELD" || appealOutcome === "OVERTURNED"
      ? appealOutcome
      : "FILED";
  const reference = normalizeCaseReference(row.reference, "DSP");
  return {
    ...(reference ? { reference } : {}),
    ...baseSummary({
      status: row.status ?? row.workflowStatus,
      createdAt: row.createdAt ?? row.submittedAt,
      updatedAt: row.updatedAt,
      deadline: row.responseDeadline,
    }),
    appealState,
  };
}

/**
 * REM-082: emits only live-incident state and timing for the dashboard summary feed.
 *
 * Deliberately NOT the location: `getSosQueue` is the desk surface that returns precise
 * coordinates under `incident.read` with its own audited purpose. This summary feed exists so a
 * web operator can SEE that live incidents exist (and how many, and since when) without the
 * dashboard becoming a second precise-location surface. Coordinates, address, notes and party
 * uids on the source document are never projected.
 */
export function projectDashboardSosRow(input: unknown): DashboardQueueSummary {
  const row = isRecord(input) ? input : {};
  return baseSummary({
    status: row.status,
    createdAt: row.raisedAt,
    updatedAt: row.acknowledgedAt,
    deadline: null,
  });
}

/** Emits only a validated opaque ticket reference, state, and timestamps. */
export function projectDashboardSupportRow(input: unknown): DashboardSupportQueueSummary {
  const row = isRecord(input) ? input : {};
  const reference = normaliseSupportTicketReference(row.reference);
  return {
    ...(reference ? { reference } : {}),
    ...baseSummary({
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      deadline: null,
    }),
  };
}

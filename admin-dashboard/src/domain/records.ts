export interface QueueRecord {
  id: string;
  label: string;
  status: string;
  createdAt: number | null;
  updatedAt: number | null;
  deadline: number | null;
  detail?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ALLOWED_STATUSES = new Set([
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
  // REM-082: live SOS incident states from the summary feed.
  "ACTIVE",
  "ACKNOWLEDGED",
  "UNKNOWN",
]);

function safeStatus(value: unknown): string {
  if (typeof value !== "string") return "UNKNOWN";
  const normalized = value.trim().toUpperCase();
  return ALLOWED_STATUSES.has(normalized) ? normalized : "UNKNOWN";
}

/** Callable responses already carry numeric timestamps; malformed values are discarded. */
export function toTimestamp(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  if (isRecord(value) && typeof value.toMillis === "function") {
    try {
      const result = (value.toMillis as () => unknown)();
      return typeof result === "number" && Number.isFinite(result) && result > 0 ? result : null;
    } catch {
      return null;
    }
  }
  if (isRecord(value) && typeof value._seconds === "number" && Number.isFinite(value._seconds) && value._seconds > 0) {
    return value._seconds * 1000;
  }
  return null;
}

type DashboardQueueKind = "kyc" | "training" | "disputes" | "support" | "sos";

function isNullableTimestamp(value: unknown): boolean {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value > 0);
}

function invalidQueueResponse(): Error {
  return new Error("The operator queue response could not be validated.");
}

/** Reject malformed envelopes/rows rather than presenting a protocol failure as an empty queue. */
function rowsFromPayload(payload: unknown, expectedKind: DashboardQueueKind): Record<string, unknown>[] {
  if (!isRecord(payload) || payload.kind !== expectedKind || !Array.isArray(payload.rows) ||
      typeof payload.count !== "number" || !Number.isSafeInteger(payload.count) || payload.count < 0 ||
      payload.count !== payload.rows.length || typeof payload.hasMore !== "boolean" ||
      payload.rows.some((row) => !isRecord(row))) {
    throw invalidQueueResponse();
  }

  const rows = payload.rows as Record<string, unknown>[];
  for (const row of rows) {
    if (typeof row.status !== "string" || row.status.trim() === "" ||
        !isNullableTimestamp(row.createdAt) || !isNullableTimestamp(row.updatedAt) ||
        !isNullableTimestamp(row.deadline)) {
      throw invalidQueueResponse();
    }
    if (expectedKind === "kyc" && row.reviewType !== "KYC" && row.reviewType !== "GUARANTOR") {
      throw invalidQueueResponse();
    }
    if (expectedKind === "training" && row.status !== "IN_PROGRESS" && row.status !== "UNCONFIRMED") {
      throw invalidQueueResponse();
    }
    if (expectedKind === "disputes" && row.appealState !== "NONE" && row.appealState !== "FILED" &&
        row.appealState !== "UPHELD" && row.appealState !== "OVERTURNED") {
      throw invalidQueueResponse();
    }
    if (expectedKind === "sos" && row.status !== "ACTIVE" && row.status !== "ACKNOWLEDGED") {
      throw invalidQueueResponse();
    }
  }
  return rows;
}

function safeQueueRecord(input: {
  id: string;
  label: string;
  row: Record<string, unknown>;
}): QueueRecord {
  return {
    id: input.id,
    label: input.label,
    status: safeStatus(input.row.status),
    createdAt: toTimestamp(input.row.createdAt),
    updatedAt: toTimestamp(input.row.updatedAt),
    deadline: toTimestamp(input.row.deadline),
  };
}

/** Re-project the server allowlist; never retain arbitrary callable response properties. */
export function projectKycRows(payload: unknown): QueueRecord[] {
  return rowsFromPayload(payload, "kyc").map((row, index) => ({
    ...safeQueueRecord({ id: `kyc-${index + 1}`, label: `KYC item ${index + 1}`, row }),
    detail: row.reviewType === "GUARANTOR" ? "Guarantor review pending" : "KYC submission",
  }));
}

export function projectTrainingRows(payload: unknown): QueueRecord[] {
  return rowsFromPayload(payload, "training").map((row, index) => ({
    ...safeQueueRecord({ id: `training-${index + 1}`, label: `Training review ${index + 1}`, row }),
    detail: "Training review requested",
  }));
}

function safeDisputeReference(value: unknown, index: number): string {
  if (typeof value === "string" && /^DSP-\d{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3,11}$/.test(value)) return value;
  return `Dispute case ${index + 1}`;
}

export function projectDisputeRows(payload: unknown): QueueRecord[] {
  return rowsFromPayload(payload, "disputes").map((row, index) => {
    const appealState = typeof row.appealState === "string" ? row.appealState : "NONE";
    const detail = appealState === "FILED"
      ? "Appeal filed"
      : appealState === "UPHELD" || appealState === "OVERTURNED"
        ? `Appeal ${appealState.toLowerCase()}`
        : "Case status only";
    return {
      ...safeQueueRecord({
        id: `dispute-${index + 1}`,
        label: safeDisputeReference(row.reference, index),
        row,
      }),
      detail,
    };
  });
}

function safeSupportReference(value: unknown, index: number): string {
  if (typeof value === "string" && /^SUP-\d{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3,11}$/.test(value)) return value;
  return `Support ticket ${index + 1}`;
}

export function projectSupportRows(payload: unknown): QueueRecord[] {
  return rowsFromPayload(payload, "support").map((row, index) => ({
    ...safeQueueRecord({
      id: `support-${index + 1}`,
      label: safeSupportReference(row.reference, index),
      row,
    }),
    detail: "Queue summary only",
  }));
}

/**
 * REM-082: live SOS incidents. Labels are positional on purpose -- the summary feed carries no
 * incident reference, location, or party identifier, and inventing one client-side from row
 * order would fabricate an identity the server did not provide.
 */
export function projectSosRows(payload: unknown): QueueRecord[] {
  return rowsFromPayload(payload, "sos").map((row, index) => ({
    ...safeQueueRecord({
      id: `sos-${index + 1}`,
      label: `SOS incident ${index + 1}`,
      row,
    }),
    detail: row.status === "ACKNOWLEDGED" ? "Acknowledged — awaiting response" : "Live — not yet acknowledged",
  }));
}

export function countFromPayload(payload: unknown, field: string, arrayField: string): number {
  if (!isRecord(payload)) throw invalidQueueResponse();
  const count = payload[field];
  const rows = payload[arrayField];
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0 ||
      !Array.isArray(rows) || count !== rows.length) {
    throw invalidQueueResponse();
  }
  return count;
}

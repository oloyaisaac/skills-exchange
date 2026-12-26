/** Server-side policy for ordinary account-support tickets (REM-132). */

import { createHash } from "node:crypto";
import { redact } from "./bugReporting.js";
import { makeCaseReferenceFor, normalizeCaseReference } from "./caseReference.js";

export const SUPPORT_TICKET_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_USER",
  "CLOSED",
] as const;
export type SupportTicketStatus = (typeof SUPPORT_TICKET_STATUSES)[number];

/** Status targets an operator may choose. CLOSED is terminal; OPEN is entered by the customer reply path. */
export const SUPPORT_OPERATOR_TARGET_STATUSES = [
  "IN_PROGRESS",
  "WAITING_FOR_USER",
  "CLOSED",
] as const satisfies readonly SupportTicketStatus[];

const CUSTOMER_REPLY_TRANSITIONS: Readonly<Record<SupportTicketStatus, readonly SupportTicketStatus[]>> = {
  OPEN: ["OPEN"],
  IN_PROGRESS: ["OPEN"],
  WAITING_FOR_USER: ["OPEN"],
  CLOSED: [],
};

const OPERATOR_TRANSITIONS: Readonly<Record<SupportTicketStatus, readonly SupportTicketStatus[]>> = {
  OPEN: ["IN_PROGRESS", "WAITING_FOR_USER", "CLOSED"],
  IN_PROGRESS: ["WAITING_FOR_USER", "CLOSED"],
  WAITING_FOR_USER: ["IN_PROGRESS", "CLOSED"],
  CLOSED: [],
};

export interface SupportTicketContent {
  subject: string;
  message: string;
}

export type SupportTicketContentResult =
  | { ok: true; content: SupportTicketContent }
  | { ok: false; problems: string[] };

/**
 * Clean free text and redact secrets before it can be stored. The server applies this even when a
 * modified or old client sends raw text; this is not a UI-side promise.
 */
export function sanitiseSupportText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
  return redact(cleaned);
}

/** Build validated new-ticket content, keeping the subject distinct from bug-report categories. */
export function buildSupportTicketContent(input: {
  subject?: unknown;
  description?: unknown;
}): SupportTicketContentResult {
  const subject = sanitiseSupportText(input.subject);
  const message = sanitiseSupportText(input.description);
  const problems: string[] = [];
  if (subject.length < 5) problems.push("Give your question a short subject, at least five characters.");
  if (subject.length > 120) problems.push("Keep the subject under 120 characters.");
  if (message.length < 20) problems.push("Describe what you need help with in at least twenty characters.");
  if (message.length > 4_000) problems.push("Keep the description under 4000 characters.");
  return problems.length > 0
    ? { ok: false, problems }
    : { ok: true, content: { subject, message } };
}

/** Build one reply. Replies remain short, plain text; no attachment or unreviewed upload path is implied. */
export function buildSupportTicketReply(raw: unknown): { ok: true; message: string } | { ok: false; problems: string[] } {
  const message = sanitiseSupportText(raw);
  if (message.length < 1) return { ok: false, problems: ["Write a reply before sending it."] };
  if (message.length > 2_000) return { ok: false, problems: ["Keep the reply under 2000 characters."] };
  return { ok: true, message };
}

export function makeSupportTicketReference(now: number, sequence: number): string {
  return makeCaseReferenceFor("SUPPORT_TICKET", now, sequence);
}

/** A reference identifies a case; it never grants access to one. */
export function normaliseSupportTicketReference(raw: unknown): string | null {
  return normalizeCaseReference(raw, "SUP");
}

export function isValidSupportRequestId(raw: unknown): raw is string {
  return typeof raw === "string" && /^[A-Za-z0-9_-]{16,80}$/.test(raw);
}

/** Deterministic private key for an idempotent create/reply action; raw client keys are never stored. */
export function supportIdempotencyDocumentId(uid: string, requestId: string): string {
  if (!uid.trim() || uid.includes("/") || !isValidSupportRequestId(requestId)) {
    throw new Error("support idempotency identity is invalid");
  }
  return createHash("sha256").update(`${uid}\u0000${requestId}`, "utf8").digest("hex");
}

/** Stable action/reply document id to prevent duplicate messages when a callable response is retried. */
export function supportActionDocumentId(uid: string, requestId: string, kind: "CUSTOMER" | "OPERATOR"): string {
  return `${kind.toLowerCase()}_${supportIdempotencyDocumentId(uid, requestId)}`;
}

export function isSupportTicketStatus(raw: unknown): raw is SupportTicketStatus {
  return typeof raw === "string" && (SUPPORT_TICKET_STATUSES as readonly string[]).includes(raw);
}

/** Customer replies on a closed ticket are refused, never interpreted as an implicit reopen. */
export function statusAfterCustomerReply(rawCurrent: unknown): SupportTicketStatus | null {
  if (!isSupportTicketStatus(rawCurrent)) return null;
  return CUSTOMER_REPLY_TRANSITIONS[rawCurrent][0] ?? null;
}

/** Operator transitions are a small explicit graph; unknown, malformed and terminal states fail closed. */
export function canSupportOperatorTransition(rawCurrent: unknown, rawTarget: unknown): boolean {
  if (!isSupportTicketStatus(rawCurrent) || !isSupportTicketStatus(rawTarget)) return false;
  if (!(SUPPORT_OPERATOR_TARGET_STATUSES as readonly string[]).includes(rawTarget)) return false;
  return OPERATOR_TRANSITIONS[rawCurrent].includes(rawTarget);
}

export function supportSequenceDocumentId(now: number): string {
  if (!Number.isSafeInteger(now) || now < 0) throw new Error("support ticket time must be a non-negative safe integer");
  const date = new Date(now);
  if (!Number.isFinite(date.getTime())) throw new Error("support ticket time is outside the supported date range");
  return `${String(date.getUTCFullYear()).slice(-2)}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

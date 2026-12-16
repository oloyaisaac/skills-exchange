/**
 * T43: bug reporting with diagnostics (Phase 12).
 *
 * A person has a problem and no way to tell anyone. What they do instead is write a one-star review
 * saying "doesn't work", which is unactionable, public, and permanent. A bug report is the private
 * channel that turns "it doesn't work" into a stack trace, a screen name and a build number.
 *
 * ## The constraint that shapes everything
 *
 * The report must carry DIAGNOSTICS -- a build number, a device, the screen, the last error -- or an
 * operator cannot reproduce the fault. But the same report must never carry a PASSWORD, an OTP, a session
 * token, an API key or a card number. Those two requirements point in opposite directions, and the naive
 * resolution ("trust the user, and the form") fails immediately: a person pasting an error message does
 * not know that the string in it is a bearer token.
 *
 * So redaction is not a filter at the edge -- it is applied HERE, to every free-text field and every
 * diagnostic value, and it is STRUCTURAL: a value whose field name says it is a secret is dropped
 * outright, and a value whose shape looks like a secret is replaced. The user is never asked to censor
 * themselves, because they cannot.
 *
 * ## What is deliberately not here
 *
 * No screenshot upload, no logcat dump, no "attach everything". A blob the user cannot inspect is a
 * privacy incident waiting for a support queue with wide read access. Diagnostics are a NAMED, SMALL set
 * of facts, each of which someone can explain to a data-protection officer.
 */

/** What kind of fault. Shapes the queue and the SLA, and decides who triages it. */
export const BUG_CATEGORIES = [
  "CRASH",
  "NOT_WORKING",
  "PAYMENT",
  "LOGIN",
  "LOCATION",
  "SLOW",
  "DISPLAY",
  "OTHER",
] as const;
export type BugCategory = (typeof BUG_CATEGORIES)[number];

/** Where a report is in its life. Deliberately short: a long list becomes a list nobody moves. */
export const BUG_STATUSES = [
  "SUBMITTED",
  "TRIAGED",
  "INVESTIGATING",
  "FIX_SCHEDULED",
  "FIXED",
  "CANNOT_REPRODUCE",
  "CLOSED",
] as const;
export type BugStatus = (typeof BUG_STATUSES)[number];

/** Statuses a reporter may see described in the app. The words matter: "FIXED" must be true. */
export const STATUS_LABELS: Record<BugStatus, string> = {
  SUBMITTED: "Received",
  TRIAGED: "Being looked at",
  INVESTIGATING: "We are investigating",
  FIX_SCHEDULED: "Fix scheduled for a coming release",
  FIXED: "Fixed in an update",
  CANNOT_REPRODUCE: "We could not reproduce it",
  CLOSED: "Closed",
};

/**
 * Diagnostic fields an operator may receive.
 *
 * An ALLOWLIST, not a denylist. The difference matters: a denylist of "don't send passwords" has to
 * anticipate every secret the app will ever hold, and the first one it misses leaks. An allowlist can only
 * be wrong by omission, which loses a repro detail rather than a credential.
 */
export const DIAGNOSTIC_FIELDS = [
  "appVersion",
  "appBuild",
  "androidVersion",
  "deviceModel",
  "screen",
  "locale",
  "networkType",
  "lastErrorCode",
  "lastActionAt",
  "jobId",
  "freeMemoryMb",
  "isLowRamDevice",
] as const;
export type DiagnosticField = (typeof DIAGNOSTIC_FIELDS)[number];

/**
 * Field names that may never appear in a report, whatever they contain.
 *
 * This list exists separately from the pattern scan because a secret can be well-formed as ordinary
 * text: a six-digit OTP is indistinguishable from a house number, and a session token pasted into a
 * description has no marker. The NAME is the only reliable signal.
 */
export const FORBIDDEN_FIELD_PATTERN =
  /pass(word|code|phrase)?|otp|pin\b|secret|token|credential|api[_-]?key|private[_-]?key|session|cookie|authorization|bearer|card|cvv|cvc|iban|account[_-]?number/i;

/** Shapes that are secrets regardless of the field they appear in. */
const SECRET_VALUE_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  // Firebase / Google API keys and OAuth client secrets.
  { pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g, replacement: "[redacted-key]" },
  // Bearer tokens, in the two places they actually show up: an error message and a copied header.
  { pattern: /\b(Bearer|bearer)\s+[A-Za-z0-9._~+/=-]{16,}/g, replacement: "$1 [redacted-token]" },
  // JWTs. Three base64url segments starting eyJ -- the `{}` header, base64url-encoded.
  { pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, replacement: "[redacted-token]" },
  // A long opaque run with digits and letters and no spaces: a key, a hash, a session id.
  { pattern: /\b(?=[A-Za-z0-9_-]{32,})(?=[^ ]*\d)(?=[^ ]*[A-Za-z])[A-Za-z0-9_-]{32,}\b/g, replacement: "[redacted-value]" },
  // Ugandan mobile numbers, with or without a country code. A report is not a place to widen the set of
  // people who can see someone's number beyond the parties already on the job.
  { pattern: /(\+?256|0)7\d{8}\b/g, replacement: "[redacted-phone]" },
  // A standalone 4-8 digit code that is very likely an OTP. Only redacted when the surrounding text says
  // so, because redacting every number would destroy the repro detail ("error 4001 on screen 3").
  { pattern: /\b(otp|code|pin|token)\b[^\d]{0,12}(\d{4,8})\b/gi, replacement: "$1 [redacted-code]" },
];

/**
 * Redact one string. Applied to the description, the title, and every diagnostic VALUE.
 *
 * Exported because the test suite is the only thing that can prove what it catches, and because a
 * second copy of this logic would be the defect: the redactor has to be the same one everywhere.
 */
export function redact(value: string): string {
  let output = value;
  for (const { pattern, replacement } of SECRET_VALUE_PATTERNS) {
    output = output.replace(pattern, replacement);
  }
  return output;
}

/** Why a diagnostic value was not recorded. Kept so a triager can tell "absent" from "withheld". */
export type DiagnosticDropReason = "UNKNOWN_FIELD" | "SECRET_FIELD" | "TOO_LONG" | "NOT_A_SCALAR";

export interface DiagnosticResult {
  accepted: Record<string, string | number | boolean>;
  dropped: Array<{ field: string; reason: DiagnosticDropReason }>;
}

/**
 * Filter a diagnostics bag to the allowlist, redacting every value and dropping secret-named fields.
 *
 * Values are coerced to scalars on purpose: an object or an array can hide an arbitrary payload, and a
 * nested bag of "extra" data is how an allowlist gets bypassed one level down.
 */
export function sanitiseDiagnostics(raw: Record<string, unknown> | undefined): DiagnosticResult {
  const accepted: Record<string, string | number | boolean> = {};
  const dropped: Array<{ field: string; reason: DiagnosticDropReason }> = [];
  if (!raw) return { accepted, dropped };

  for (const [field, value] of Object.entries(raw)) {
    if (FORBIDDEN_FIELD_PATTERN.test(field)) {
      dropped.push({ field, reason: "SECRET_FIELD" });
      continue;
    }
    if (!(DIAGNOSTIC_FIELDS as readonly string[]).includes(field)) {
      dropped.push({ field, reason: "UNKNOWN_FIELD" });
      continue;
    }
    if (typeof value === "object" && value !== null) {
      dropped.push({ field, reason: "NOT_A_SCALAR" });
      continue;
    }
    if (typeof value === "string") {
      if (value.length > 200) {
        dropped.push({ field, reason: "TOO_LONG" });
        continue;
      }
      accepted[field] = redact(value);
      continue;
    }
    if (typeof value === "number" || typeof value === "boolean") {
      accepted[field] = value;
      continue;
    }
    dropped.push({ field, reason: "NOT_A_SCALAR" });
  }

  return { accepted, dropped };
}

export interface BugReportInput {
  category: BugCategory;
  title: string;
  description: string;
  diagnostics?: Record<string, unknown>;
}

export interface BugReport {
  category: BugCategory;
  title: string;
  description: string;
  status: BugStatus;
  /** Human-readable reference the reporter can quote. Never the Firestore id, which leaks collection shape. */
  reference: string;
  createdAt: number;
  diagnostics: DiagnosticResult;
}

/**
 * A reference number a person can read out on the phone.
 *
 * Excludes `0`/`O` and `1`/`I`/`L`: it is dictated over a bad line, often in a noisy place, and a
 * reference someone mishears is a report that cannot be found. The date prefix makes an older report
 * findable without the app.
 */
export function makeReference(category: BugCategory, now: number, sequence: number): string {
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const date = new Date(now);
  const stamp = `${String(date.getUTCFullYear()).slice(2)}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
  let n = sequence;
  let suffix = "";
  do {
    suffix = alphabet[n % alphabet.length] + suffix;
    n = Math.floor(n / alphabet.length);
  } while (n > 0);
  return `${category.slice(0, 3)}-${stamp}-${suffix.padStart(3, "2")}`;
}

/**
 * Validate and build a report, or say exactly what is wrong.
 *
 * The refusals are specific because a bug report form that says "invalid input" is itself a bug: the
 * person has already decided something is broken, and an unhelpful error confirms it.
 */
export function buildBugReport(
  input: BugReportInput,
  now: number,
  sequence: number
): { ok: true; report: BugReport } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const title = (input.title ?? "").trim();
  const description = (input.description ?? "").trim();

  if (!(BUG_CATEGORIES as readonly string[]).includes(input.category)) {
    problems.push("Choose what kind of problem this is.");
  }
  if (title.length < 5) {
    problems.push("Give the problem a short title, at least five characters.");
  }
  if (title.length > 120) {
    problems.push("Keep the title under 120 characters.");
  }
  // A one-word description is the most common useless report: without what happened and what was
  // expected, nobody can reproduce it, and the reporter never hears back.
  if (description.length < 20) {
    problems.push("Describe what happened, in at least twenty characters, so it can be investigated.");
  }
  if (description.length > 4000) {
    problems.push("Keep the description under 4000 characters.");
  }
  if (problems.length > 0) return { ok: false, problems };

  return {
    ok: true,
    report: {
      category: input.category,
      title: redact(title),
      description: redact(description),
      status: "SUBMITTED",
      reference: makeReference(input.category, now, sequence),
      createdAt: now,
      diagnostics: sanitiseDiagnostics(input.diagnostics),
    },
  };
}

/** Legal status moves. Kept explicit rather than "any status to any status", which loses the history. */
const TRANSITIONS: Record<BugStatus, readonly BugStatus[]> = {
  SUBMITTED: ["TRIAGED", "CLOSED"],
  TRIAGED: ["INVESTIGATING", "CANNOT_REPRODUCE", "CLOSED"],
  INVESTIGATING: ["FIX_SCHEDULED", "FIXED", "CANNOT_REPRODUCE"],
  FIX_SCHEDULED: ["FIXED"],
  // FIXED is not terminal: a regression reopens the same reference rather than filing a new one, so the
  // count of "reported three times" is visible and the person does not lose their history.
  FIXED: ["INVESTIGATING"],
  CANNOT_REPRODUCE: ["INVESTIGATING", "CLOSED"],
  CLOSED: [],
};

export function canTransition(from: BugStatus, to: BugStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

/** Whether an open report has exceeded its triage SLA. Drives the escalation queue, and the guard. */
export function isTriageOverdue(status: BugStatus, createdAt: number, now: number, slaHours = 48): boolean {
  if (status !== "SUBMITTED") return false;
  return now - createdAt > slaHours * 3_600_000;
}

/**
 * T44: a suggested improvement.
 *
 * WHY THIS IS NOT A BUG CATEGORY.
 *
 * A bug report says "this is broken and here is how to reproduce it". A suggestion says "this could be
 * better", and it has no repro steps, no severity and no expectation that anything was ever working.
 * Folding suggestions into `BUG_CATEGORIES` was the cheap option and it is wrong for a specific reason: the
 * bug queue has a 48-hour triage SLA (`isTriageOverdue`). A suggestion is not overdue at 48 hours -- there
 * is no defect to fix -- so every suggestion would appear as a missed SLA, and the SLA number that
 * operators are judged on would drift upward for reasons nobody could act on. That is the same failure as
 * treating a support ticket as a chat message.
 *
 * So it is a separate collection with its own short lifecycle, and it deliberately reuses the parts that
 * ARE identical: the same redaction (a suggestion can contain a pasted token just as easily), the same
 * reference format (a person reading a number aloud needs the same unambiguous alphabet), and the same
 * diagnostics allowlist.
 */

/** Where a suggestion is in its life. Shorter than a bug's: accepted, or not. */
export const SUGGESTION_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "PLANNED",
  "DECLINED",
  "DELIVERED",
] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

/** The words a suggester sees. "PLANNED" must be a real commitment, so it is not offered lightly. */
export const SUGGESTION_STATUS_LABELS: Record<SuggestionStatus, string> = {
  SUBMITTED: "Received",
  UNDER_REVIEW: "We are considering it",
  PLANNED: "Planned for a coming release",
  DECLINED: "Not planned right now",
  DELIVERED: "Shipped",
};

export interface SuggestionInput {
  title: string;
  description: string;
  /** Which part of the product the idea concerns. Free text, but short. */
  area?: string;
  diagnostics?: Record<string, unknown>;
}

export interface Suggestion {
  title: string;
  description: string;
  area: string;
  status: SuggestionStatus;
  reference: string;
  createdAt: number;
  diagnostics: DiagnosticResult;
}

/**
 * Validate and build a suggestion, or say exactly what is wrong.
 *
 * The bar is deliberately lower than a bug's: a person with a good idea should not have to write twenty
 * characters of justification before the idea is recorded at all. But an empty idea is not recordable --
 * "make it better" cannot be planned.
 */
export function buildSuggestion(
  input: SuggestionInput,
  now: number,
  sequence: number
): { ok: true; suggestion: Suggestion } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const title = (input.title ?? "").trim();
  const description = (input.description ?? "").trim();
  const area = (input.area ?? "").trim().slice(0, 40);

  if (title.length < 5) {
    problems.push("Give the idea a short title, at least five characters.");
  }
  if (title.length > 120) {
    problems.push("Keep the title under 120 characters.");
  }
  if (description.length < 10) {
    problems.push("Add a sentence about what would work better.");
  }
  if (description.length > 4000) {
    problems.push("Keep the description under 4000 characters.");
  }
  if (problems.length > 0) return { ok: false, problems };

  // `makeReference` narrows on BugCategory only to slice three characters off it. "IDE" is the prefix a
  // person reads as "improvement", and it cannot collide with a bug whose category starts "IDE" because no
  // BUG_CATEGORIES entry does.
  return {
    ok: true,
    suggestion: {
      title: redact(title),
      description: redact(description),
      area,
      status: "SUBMITTED",
      reference: makeReference("IDE" as BugCategory, now, sequence),
      createdAt: now,
      diagnostics: sanitiseDiagnostics(input.diagnostics),
    },
  };
}

/** Legal suggestion moves. `DELIVERED` is terminal; `PLANNED` may fall back to review, not to nowhere. */
const SUGGESTION_TRANSITIONS: Record<SuggestionStatus, readonly SuggestionStatus[]> = {
  SUBMITTED: ["UNDER_REVIEW", "DECLINED"],
  UNDER_REVIEW: ["PLANNED", "DECLINED"],
  PLANNED: ["DELIVERED", "UNDER_REVIEW"],
  DECLINED: ["UNDER_REVIEW"],
  DELIVERED: [],
};

export function canTransitionSuggestion(from: SuggestionStatus, to: SuggestionStatus): boolean {
  return SUGGESTION_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Human-readable references for supportable case records.
 *
 * The alphabet is deliberately identical to bug reports: it excludes 0/O and 1/I/L, which are easily
 * confused when read over a phone. Keep the format UTC-based so the same receipt is rendered identically
 * across devices and the server. Case references identify records; they are never authorization tokens.
 */
export const CASE_REFERENCE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/** `Number.MAX_SAFE_INTEGER` in the 31-character alphabet needs at most eleven suffix characters. */
export const CASE_REFERENCE_MAX_SUFFIX_LENGTH = 11;

export const CASE_REFERENCE_KINDS = ["BUG_REPORT", "IMPROVEMENT_SUGGESTION", "DISPUTE", "SUPPORT_TICKET"] as const;
export type CaseReferenceKind = (typeof CASE_REFERENCE_KINDS)[number];

/** Every registered case kind must select a rule that produces a readable reference prefix. */
type CaseReferenceRule =
  | { readonly kind: "CATEGORY_PREFIX" }
  | { readonly kind: "FIXED_PREFIX"; readonly prefix: string };

/**
 * This exhaustive map is the compile-time guard: adding a case kind without assigning a formatter rule
 * fails the Functions build. Neither rule is nullable, so no registered case can silently lack a reference.
 */
export const CASE_REFERENCE_RULES = {
  // Bug reports are category-prefixed (CRASH -> CRA, DISPLAY -> DIS).
  BUG_REPORT: { kind: "CATEGORY_PREFIX" },
  IMPROVEMENT_SUGGESTION: { kind: "FIXED_PREFIX", prefix: "IDE" },
  DISPUTE: { kind: "FIXED_PREFIX", prefix: "DSP" },
  SUPPORT_TICKET: { kind: "FIXED_PREFIX", prefix: "SUP" },
} as const satisfies Readonly<Record<CaseReferenceKind, CaseReferenceRule>>;

type CategoryPrefixKind = {
  [K in CaseReferenceKind]: (typeof CASE_REFERENCE_RULES)[K] extends { readonly kind: "CATEGORY_PREFIX" } ? K : never;
}[CaseReferenceKind];
type FixedPrefixKind = Exclude<CaseReferenceKind, CategoryPrefixKind>;

/** The UTC date bucket used by the transactional daily sequence. */
export function caseReferenceDay(now: number): string {
  if (!Number.isSafeInteger(now) || now < 0) {
    throw new Error("case reference time must be a non-negative safe integer");
  }
  const date = new Date(now);
  if (!Number.isFinite(date.getTime())) throw new Error("case reference time is outside the supported date range");
  return `${String(date.getUTCFullYear()).slice(-2)}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Format a server-assigned sequence as PREFIX-YYMMDD-NNN in the bug-report alphabet.
 *
 * The transaction that owns the sequence must commit its counter update and case creation together.
 * Keeping this formatter pure makes the alphabet, date and rollover behaviour testable without Firebase.
 */
export function makeCaseReference(prefix: string, now: number, sequence: number): string {
  const normalizedPrefix = prefix.trim().toUpperCase();
  if (!/^[A-Z]{2,3}$/.test(normalizedPrefix)) {
    throw new Error("case reference prefix must contain two or three ASCII letters");
  }
  if (!Number.isSafeInteger(sequence) || sequence < 0) {
    throw new Error("case reference sequence must be a non-negative safe integer");
  }

  let remaining = sequence;
  let suffix = "";
  do {
    suffix = CASE_REFERENCE_ALPHABET[remaining % CASE_REFERENCE_ALPHABET.length] + suffix;
    remaining = Math.floor(remaining / CASE_REFERENCE_ALPHABET.length);
  } while (remaining > 0);

  return `${normalizedPrefix}-${caseReferenceDay(now)}-${suffix.padStart(3, "2")}`;
}

/** Generate a reference from a registered case kind; the overload follows each rule's prefix strategy. */
export function makeCaseReferenceFor(kind: CategoryPrefixKind, now: number, sequence: number, category: string): string;
export function makeCaseReferenceFor(kind: FixedPrefixKind, now: number, sequence: number): string;
export function makeCaseReferenceFor(
  kind: CaseReferenceKind,
  now: number,
  sequence: number,
  category?: string
): string {
  const rule = CASE_REFERENCE_RULES[kind];
  if (rule.kind === "CATEGORY_PREFIX") {
    const categoryText = category?.trim();
    if (!categoryText) throw new Error("category-prefixed case reference requires a category");
    return makeCaseReference(categoryText.slice(0, 3), now, sequence);
  }
  return makeCaseReference(rule.prefix, now, sequence);
}

/** Normalize a reference exactly; never guess whether a caller meant an excluded/ambiguous character. */
export function normalizeCaseReference(value: unknown, expectedPrefix?: string): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  const prefix = expectedPrefix ? expectedPrefix.trim().toUpperCase() : "[A-Z]{2,3}";
  if (!/^[A-Z]{2,3}$/.test(prefix) && expectedPrefix) return null;
  const prefixPattern = expectedPrefix ? prefix : "[A-Z]{2,3}";
  const pattern = new RegExp(
    `^${prefixPattern}-\\d{6}-[${CASE_REFERENCE_ALPHABET}]{3,${CASE_REFERENCE_MAX_SUFFIX_LENGTH}}$`
  );
  return pattern.test(normalized) ? normalized : null;
}

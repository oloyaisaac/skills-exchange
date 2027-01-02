/**
 * GAP-009: services this marketplace refuses, and the matcher that decides.
 *
 * ## Why the matcher is the hard part
 *
 * A list of banned words is easy and useless. What matters is the boundary rule, and it is wrong in
 * both directions by default:
 *
 *   - SUBSTRING matching fires on `grenadefree` and `pistolwhip`, which are paint finishes and
 *     fitness classes. A filter that refuses those is a filter the mechanics report as broken, and a
 *     broken filter gets disabled.
 *   - A NAIVE `\b` fires correctly on ASCII but not after a fold, and folds are not optional here.
 *
 * So a term matches only when it is not adjacent to a letter or digit, on the FOLDED text. Folding
 * lowercases and strips diacritics, so `PÍSTOL` and `pistol` are the same posting.
 *
 * ## Why there is a second implementation in firestore.rules
 *
 * The app writes `jobs` straight to Firestore (`FirebaseService.syncJobToFirestore`), so the create
 * rule is the only place that can REFUSE a posting -- a callable runs after the document already
 * exists. Firestore rules run on RE2, which has no lookarounds and no Unicode normalisation, so the
 * rules matcher must be written differently from this one. Two implementations of one policy is a
 * drift risk, and `scripts/check_prohibited_services_parity.mjs` exists to make that risk visible:
 * it EXECUTES both matchers over probe strings and fails on any disagreement. Comparing the term
 * lists would not catch the divergence that actually broke the first version of this feature.
 */

export type ProhibitedCategory = "weapons" | "drugs" | "forgery" | "adult" | "wildlife" | "gambling";

export interface ProhibitedRule {
  category: ProhibitedCategory;
  /** The words that make a posting prohibited when they appear as WHOLE terms. */
  terms: readonly string[];
  /** Shown to the poster. Says what is refused, not which word tripped it. */
  message: string;
}

/**
 * The policy. Every term is lowercase and unaccented: `foldText` normalises the haystack, so a term
 * written any other way would never match.
 */
export const PROHIBITED_RULES: readonly ProhibitedRule[] = [
  {
    category: "weapons",
    // `silencer` was considered and left out on purpose: a motorbike exhaust has one, and refusing
    // "fix the silencer on my exhaust" is a false positive a real user hits. Precision first; the
    // report path catches what the list misses.
    terms: ["firearm", "rifle", "pistol", "handgun", "ammunition", "grenade", "machete", "bayonet"],
    message: "Weapons and ammunition cannot be bought, sold or transported through this marketplace.",
  },
  {
    category: "drugs",
    terms: ["cocaine", "heroin", "methamphetamine", "marijuana", "cannabis", "mandrax", "tramadol", "khat"],
    message: "Controlled substances cannot be bought, sold or transported through this marketplace.",
  },
  {
    category: "forgery",
    // `fake id` rather than `fake`: "fake" alone refuses "fake grass installation", and "id" alone
    // refuses every posting that mentions an ID number.
    terms: ["fake id", "forged id", "forged document", "fake passport", "fake certificate", "counterfeit"],
    message: "Forged or counterfeit documents cannot be requested or supplied here.",
  },
  {
    category: "adult",
    terms: ["escort service", "prostitut", "brothel", "sex work"],
    message: "Adult services are not offered through this marketplace.",
  },
  {
    category: "wildlife",
    terms: ["ivory", "rhino horn", "pangolin", "bushmeat"],
    message: "Protected wildlife and wildlife products cannot be traded here.",
  },
  {
    category: "gambling",
    terms: ["betting slip", "sports betting", "casino chips"],
    message: "Gambling services cannot be offered through this marketplace.",
  },
];

/** Every term in the policy, flattened. The rules file must carry the same set. */
export const PROHIBITED_TERMS: readonly string[] = PROHIBITED_RULES.flatMap((rule) => rule.terms);

/**
 * Lowercase and strip diacritics.
 *
 * NFD decomposes `í` into `i` + U+0301, and the combining marks are removed, so the fold is
 * `pistol` from `pístol`. Without this, a poster defeats the whole policy by typing one accent.
 */
export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Whether `term` appears in `text` as a whole term.
 *
 * `\b` is not used: it is ASCII-oriented and behaves unexpectedly next to a folded string. The
 * boundary is stated explicitly instead -- the term must not be preceded or followed by a letter or
 * a digit -- which is exactly what the Firestore rules matcher states with `[^a-z0-9]`.
 */
export function containsWholeTerm(text: string, term: string): boolean {
  const haystack = foldText(text);
  const needle = foldText(term).trim();
  if (!needle) return false;
  // A term is a literal, not a pattern: `fake id` and `cocaine` contain no metacharacters today, but
  // escaping costs nothing and a future term with a `.` or `+` must not become a wildcard.
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i").test(haystack);
}

export type ProhibitedDecision =
  | { kind: "ALLOW" }
  | { kind: "REFUSE"; category: ProhibitedCategory; message: string; matchedTerm: string };

/**
 * Apply the policy to a job posting.
 *
 * Scans title AND description: the benign version of an offer is usually in the title and the
 * prohibited part is what the description was trying not to lead with. Returns the first rule hit in
 * policy order, which is deterministic -- a filter whose answer depends on iteration order cannot be
 * tested.
 */
export function screenForProhibitedServices(input: {
  title?: unknown;
  description?: unknown;
  extraText?: unknown;
}): ProhibitedDecision {
  const parts = [input.title, input.description, input.extraText].filter(
    (part): part is string => typeof part === "string" && part.trim().length > 0
  );
  const text = parts.join(" \n ");
  if (!text.trim()) return { kind: "ALLOW" };
  for (const rule of PROHIBITED_RULES) {
    for (const term of rule.terms) {
      if (containsWholeTerm(text, term)) {
        return { kind: "REFUSE", category: rule.category, message: rule.message, matchedTerm: term };
      }
    }
  }
  return { kind: "ALLOW" };
}

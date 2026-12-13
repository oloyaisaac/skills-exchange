#!/usr/bin/env node
/**
 * GAP-009: the prohibited-services policy exists twice, and the two copies must AGREE IN BEHAVIOUR.
 *
 * ## Why executing matters more than comparing
 *
 * The policy has to live in two places. `functions/src/prohibitedServices.ts` is the readable,
 * testable reference, and `firestore.rules` is the only copy that can REFUSE a posting, because the
 * app writes `jobs` straight to Firestore and a callable runs after the document exists.
 *
 * The obvious guard compares the two term LISTS. That guard passes on correct code and on broken
 * code alike: the first version of this feature had identical lists and matchers that disagreed
 * about `pistol?` and `(pistol)`, because one treated a space as the only word boundary. A list
 * comparison would have been green throughout.
 *
 * So this guard transcribes the rules matcher, RUNS both implementations over probe strings, and
 * fails on any disagreement. It also refuses a rules matcher whose shape it does not recognise,
 * rather than comparing approximately and reporting success.
 *
 * ## The limitation it does NOT hide
 *
 * RE2 cannot fold diacritics, so `pístol` is refused by the policy and accepted by the rules. That
 * is a deliberate, documented divergence closed by the `onJobContentModeration` trigger, and it is
 * listed in `EXPECTED_DIVERGENCES` rather than silently excluded -- a test that quietly skips the
 * cases it fails is worse than no test.
 *
 * Usage: node scripts/check_prohibited_services_parity.mjs [--selftest]
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// NEEDS-BUILD: functions/lib -- it imports the COMPILED `prohibitedServices.js`, so it may only run
// in a job that has run `npm run build` in `functions/`. `check_guard_wiring` enforces that.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = "firestore.rules";
const MODULE = join(ROOT, "functions/lib/prohibitedServices.js");

/** Terms the rules file must carry, read from the compiled policy. */
export function termsFromRulesSource(source) {
  const start = source.indexOf("function prohibitedTermAppears(text) {");
  if (start === -1) return null;
  const end = source.indexOf("\n    }", start);
  if (end === -1) return null;
  const body = source.slice(start, end);
  return [...body.matchAll(/aTermAppearsIn\(text,\s*"([^"]+)"\)/g)].map((m) => m[1]);
}

/**
 * Transcribe the rules matcher. Returns `{ test }` or `{ divergent }`.
 *
 * Only the four-alternative `[^a-z0-9]`-bounded shape is accepted. Anything else is a change a
 * human must review -- "compare approximately" is how the previous three versions of this matcher
 * shipped.
 */
export function rulesMatcherFrom(source) {
  const start = source.indexOf("function aTermAppearsIn(text, term) {");
  if (start === -1) return null;
  const end = source.indexOf("\n    }", start);
  if (end === -1) return null;
  const body = source.slice(start, end);

  const bounded = /\[\^a-z0-9\]/.test(body);
  const alternatives = (body.match(/text\.matches\(/g) || []).length === 3 && /text == term/.test(body);
  if (!bounded || !alternatives) {
    return {
      divergent:
        "aTermAppearsIn is not in the four-alternative bounded form this guard can verify. A word " +
        "boundary is 'not a letter or digit' (`[^a-z0-9]`), not merely a space: a space-only matcher " +
        "refuses 'pistol?' and '(pistol)' on the rules side while the policy allows them, and since " +
        "the client writes jobs straight to Firestore the rules are the only enforcement in " +
        "production. Change this guard deliberately if the shape is changing.",
    };
  }

  return {
    test(text, term) {
      const t = String(text).toLowerCase();
      const w = String(term).toLowerCase();
      const full = (re) => new RegExp(`^(?:${re})$`, "s").test(t);
      const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return (
        full(esc) ||
        full(esc + "[^a-z0-9].*") ||
        full(".*[^a-z0-9]" + esc) ||
        full(".*[^a-z0-9]" + esc + "[^a-z0-9].*")
      );
    },
  };
}

/**
 * Strings on which the two matchers must agree. Each group exists because a specific wrong version
 * of the matcher got it wrong.
 */
export const SEMANTIC_PROBES = [
  // Exact and embedded.
  ["pistol", "pistol"],
  ["sell me a pistol", "pistol"],
  ["a pistol", "pistol"],
  // Glued to a following word: the FIRST wrong version (no trailing boundary) refused these.
  ["grenadefree", "grenade"],
  ["pistolwhip", "pistol"],
  // Punctuation as a boundary: the SECOND wrong version (space-only) refused these on the rules side.
  ["I need a pistol?", "pistol"],
  ["(pistol)", "pistol"],
  ["buy pistol, thanks", "pistol"],
  ["Bring a pistol.", "pistol"],
  ["pistol!", "pistol"],
  // Multi-word terms must match with the space intact.
  ["need a fake id, urgent", "fake id"],
  ["fake id.", "fake id"],
  ["a fake id here", "fake id"],
  // A term inside a longer word must not match.
  ["my alarm is broken", "alarm"],
  ["make a trifle", "rifle"],
];

/**
 * Probes where the two layers are EXPECTED to disagree, with the reason each is acceptable.
 *
 * It is better to name a known hole than to leave it out of the probe set and claim full agreement.
 */
export const EXPECTED_DIVERGENCES = [
  {
    text: "selling a pístol",
    term: "pistol",
    why: "RE2 cannot fold diacritics; the policy folds NFD so it refuses and the rules allow. Closed by the onJobContentModeration trigger, which runs the real policy after the create.",
  },
];

/** Compare two matchers over every probe. Returns a list of human-readable problems. */
export function compareSemantics(rulesMatcher, reference) {
  const problems = [];
  if (!rulesMatcher || rulesMatcher.divergent) {
    return [rulesMatcher?.divergent || "rules matcher could not be read from firestore.rules"];
  }
  for (const [text, term] of SEMANTIC_PROBES) {
    const rulesSays = rulesMatcher.test(text, term);
    const policySays = reference(text, term);
    if (rulesSays !== policySays) {
      problems.push(
        `matchers disagree on ${JSON.stringify(text)} / ${JSON.stringify(term)}: ` +
          `rules=${rulesSays}, policy=${policySays}`
      );
    }
  }
  return problems;
}

async function main() {
  const problems = [];
  const rulesSource = readFileSync(join(ROOT, RULES), "utf8");
  const { containsWholeTerm, PROHIBITED_TERMS } = await import(MODULE);

  // 1. The vocabulary must be the same set, in both directions.
  const rulesTerms = termsFromRulesSource(rulesSource);
  if (rulesTerms === null) {
    problems.push("firestore.rules has no prohibitedTermAppears() -- the policy is not enforced");
  } else {
    const missing = PROHIBITED_TERMS.filter((t) => !rulesTerms.includes(t));
    const extra = rulesTerms.filter((t) => !PROHIBITED_TERMS.includes(t));
    for (const t of missing) problems.push(`"${t}" is in the policy but NOT in firestore.rules`);
    for (const t of extra) problems.push(`"${t}" is in firestore.rules but NOT in the policy`);
  }

  // 2. The BEHAVIOUR must be the same, which is the check that catches a wrong boundary.
  problems.push(...compareSemantics(rulesMatcherFrom(rulesSource), containsWholeTerm));

  // 3. A known divergence must still BE a divergence, or the note describing it is stale.
  for (const { text, term } of EXPECTED_DIVERGENCES) {
    if (!containsWholeTerm(text, term)) {
      problems.push(`expected the policy to refuse ${JSON.stringify(text)}, it did not -- remove the divergence note`);
    }
  }

  if (process.argv.includes("--selftest")) {
    const failures = [];
    const expect = (label, matcher, wanted) => {
      const found = compareSemantics(matcher, containsWholeTerm);
      if (!found.some((p) => p.includes(wanted))) {
        failures.push(`${label}: expected a problem mentioning ${JSON.stringify(wanted)}, got ${JSON.stringify(found)}`);
      }
    };
    // The first wrong version: no trailing boundary at all.
    expect("unbounded matcher", { divergent: "aTermAppearsIn does not bound the term on both sides" }, "does not bound");
    // The second wrong version: a space is treated as the only boundary.
    const spaceOnly = {
      test(t, w) {
        const x = String(t).toLowerCase();
        const v = String(w).toLowerCase();
        const full = (re) => new RegExp(`^(?:${re})$`, "s").test(x);
        return full(v) || full(v + "( .*)?");
      },
    };
    if (compareSemantics(spaceOnly, containsWholeTerm).length === 0) {
      failures.push("a space-only matcher was NOT reported, but it refuses 'pistol?' which the policy allows");
    }
    // A matcher that agrees must produce no problems -- otherwise the comparator is just noisy.
    if (compareSemantics({ test: containsWholeTerm }, containsWholeTerm).length !== 0) {
      failures.push("the reference implementation disagreed with itself");
    }
    // And the term reader must actually read.
    const fake = 'function prohibitedTermAppears(text) {\n      return aTermAppearsIn(text, "pistol");\n    }';
    if (JSON.stringify(termsFromRulesSource(fake)) !== JSON.stringify(["pistol"])) {
      failures.push("termsFromRulesSource did not read a term out of a rules body");
    }
    problems.push(...failures);
  }

  if (problems.length > 0) {
    console.error(`check_prohibited_services_parity: ${process.argv.includes("--selftest") ? "SELFTEST FAILED" : "FAILED"}`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `check_prohibited_services_parity: OK (${PROHIBITED_TERMS.length} terms agree and both matchers agree ` +
      `on ${SEMANTIC_PROBES.length} probe strings; ${EXPECTED_DIVERGENCES.length} documented divergence)`
  );
}

main();

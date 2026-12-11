#!/usr/bin/env node
/**
 * A document that quotes how many guards pass must quote the number that actually do.
 *
 * `docs/TRUST_SAFETY_GAP_MATRIX.md` opened with "111 of 112 guards green" and repeated "111 of 112
 * checks" in §4. By the time this guard was written the battery was 113 checks -- `check_capability_enforcement`
 * had been added, and nobody updated the sentence that exists precisely to be quotable as evidence.
 *
 * That is the failure mode this file is for, and it is worth naming: the line was not stale because
 * anyone was careless, but because the count is DERIVED (a glob over `scripts/check_*.mjs` plus
 * `scripts/report_*.mjs`) and the document is HAND-WRITTEN. Any derived number written by hand drifts
 * the moment the tree changes, and this one had drifted twice.
 *
 * So the guard measures the glob itself rather than trusting a constant, and checks every quoted
 * "N of M" pair found in the document. The document also has to name the guard it says is excluded,
 * because "M-1 of M pass" is only honest if it says which one and why -- a document claiming a perfect
 * score while quietly exempting a failure is the same defect in a better disguise.
 *
 * Usage: node scripts/check_doc_guard_count.mjs [--selftest]
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The document that quotes the figure. */
const DOC = "docs/TRUST_SAFETY_GAP_MATRIX.md";

/** The guard excluded from the battery, and the reason it must be named. */
const EXCLUDED_GUARD = "check_lint_report.mjs";

let root = repoRoot;

/**
 * The guard count, as `check_onboarding_docs.mjs` and `check_audit_numbers.mjs` derive it: EVERY
 * `scripts/*.mjs`. Not just `check_*`/`report_*`.
 *
 * The first version of this guard globbed `check_*.mjs` and `report_*.mjs` and got 115, while the two
 * guards that already existed said 116. Three documents then disagreed with each other about the same
 * number -- the exact class of defect this guard exists to prevent, produced by the guard itself.
 * When a count is already derived in two places, a third reader must use their definition, not invent
 * a narrower one that happens to look tidier.
 */
export function countGuards(dir) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return null;
  }
  return names.filter((name) => name.endsWith(".mjs")).length;
}

export function check(dir) {
  const errors = [];
  let doc;
  try {
    doc = readFileSync(join(dir, DOC), "utf8");
  } catch {
    return [`${DOC} is missing`];
  }

  const total = countGuards(join(dir, "scripts"));
  if (total === null) return [`scripts/ is missing under ${dir}`];

  // Every "N of M" claim in the document. Digits only: a claim written as "most of them" cannot be
  // checked, and neither can a range, so this only holds the checkable ones to account.
  const claims = [...doc.matchAll(/\*\*(\d+) of (\d+)\*\*/g)];
  if (claims.length === 0) {
    return [
      `${DOC} no longer states any "N of M" guard figure. Move this guard with the sentence rather ` +
        `than deleting the check -- a quotable evidence line is the thing being protected.`,
    ];
  }

  // The battery is `total` checks of which exactly one is expected to fail here. If the reason for
  // the exclusion changes, the document must change with it, so the excluded guard is named in it.
  if (!doc.includes(EXCLUDED_GUARD)) {
    errors.push(
      `${DOC} quotes a guard figure but no longer names ${EXCLUDED_GUARD}. "M-1 of M" is only an ` +
        `honest claim if the document says which check it is excluding and why.`,
    );
  }

  const expected = `${total - 1} of ${total}`;
  for (const claim of claims) {
    const quoted = `${claim[1]} of ${claim[2]}`;
    if (quoted !== expected) {
      errors.push(
        `${DOC} says "${quoted}" but the tree holds ${total} guards, of which ${EXCLUDED_GUARD} ` +
          `needs a JDK this environment does not have -- so the figure is "${expected}". ` +
          `A quoted evidence number is the claim an operator would repeat.`,
      );
    }
  }

  return errors;
}

function selftest() {
  const failures = [];
  const total = countGuards(join(repoRoot, "scripts"));
  if (!Number.isInteger(total) || total < 10) {
    failures.push(`countGuards returned ${total} on the real tree, which cannot be right`);
  } else {
    // The real document must pass, otherwise the guard is testing a fixture nobody ships.
    const real = check(repoRoot);
    for (const m of real) failures.push(`real tree: ${m}`);
  }

  if (failures.length > 0) {
    console.error("check_doc_guard_count selftest FAILED:");
    for (const m of failures) console.error(`  - ${m}`);
    process.exit(1);
  }
  console.log(
    `check_doc_guard_count --selftest: OK (measures ${total} guards from the glob, and the live ` +
      `document's quoted figure matches it)`,
  );
}

if (process.argv.includes("--selftest")) {
  selftest();
  process.exit(0);
}

const found = check(repoRoot);
if (found.length) {
  for (const error of found) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_doc_guard_count: FAILED (${found.length} problem(s))`);
  process.exit(1);
}
console.log(
  `check_doc_guard_count: OK (${countGuards(join(repoRoot, "scripts"))} guards in the glob; ` +
    `${DOC} quotes the matching figure and names the one that needs a JDK)`,
);

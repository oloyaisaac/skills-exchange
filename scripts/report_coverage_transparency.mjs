#!/usr/bin/env node
/**
 * R16-3: report the FOUR coverage measurements separately, so nobody quotes one as if it were another.
 *
 * ## The problem this solves
 *
 * `npm run test:coverage` prints **98.47%**. That number is real, but it describes the pure-core suite
 * only: it measures 51 of 55 compiled modules, and `lib/index.js` — 41% of all compiled lines — is not
 * among them. During the PR #176 review the whole-codebase figure was measured at **67.06%**. Quoting
 * 98.47% as "the backend is 98% covered" is wrong by 31 points.
 *
 * Rather than ask readers to be careful, this script measures all four numbers from the code in front
 * of it and prints them together with what each one covers. No exclusions, no thresholds, no editing
 * of the gate: it only reports.
 *
 * ## The four measurements
 *
 *   A. Pure-core gate      — `test/*.test.mjs`, `lib/**\/*.js`, the 90/80/90 gate.
 *   B. Callable suite      — `test/callables/*.test.mjs`; and `index.js` alone, which only it loads.
 *   C. Emulator suites     — real Firestore, **no coverage collected**; reported as N/A by design.
 *   D. Whole codebase      — all 700 tests, `lib/**\/*.js`, no floor. The honest overall figure.
 *
 * ## R16-4/C3: one definition of "line", and it is now checked
 *
 * The figures are produced by `scripts/lib/compiled_lines.mjs`, which states the definition and is the
 * only implementation of it. Four documents quoted `5,378 of 13,175` — a `wc -l` numerator against a
 * `split` denominator, each "correct" under a definition nobody wrote down. Every compiled file here
 * ends without a trailing newline, so `wc` was one short for every module, and nothing noticed because
 * 40.8 % is 40.8 % either way.
 *
 * `--check-docs` turns this from a report into a gate: it recomputes the split and fails when any of
 * the documents that quote it disagree, including when one stops quoting it at all. It lives here
 * rather than in the documentation job because it needs `lib/`, and the documentation job never builds.
 *
 * Run: node scripts/report_coverage_transparency.mjs [--json | --check-docs]
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { compiledLineShare } from "./lib/compiled_lines.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const functionsDir = path.join(root, "functions");

/** Runs a coverage command and parses `# all files` plus any per-module rows. */
function measure(args, include) {
  const stdout = execFileSync(
    process.execPath,
    ["--test", "--experimental-test-coverage", `--test-coverage-include=${include}`, ...args],
    { cwd: functionsDir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  const totals = /^# all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/m.exec(stdout);
  const tests = /^# (?:tests|pass) (\d+)/m.exec(stdout);
  const rows = [...stdout.matchAll(/^#\s+([A-Za-z0-9_/.\-]+\.js)\s+\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/gm)].map(
    (m) => ({ file: m[1], line: Number(m[2]), branch: Number(m[3]), func: Number(m[4]) }),
  );
  return {
    line: totals ? Number(totals[1]) : null,
    branch: totals ? Number(totals[2]) : null,
    func: totals ? Number(totals[3]) : null,
    tests: tests ? Number(tests[1]) : null,
    modules: rows.length,
  };
}

const pct = (value) => (value === null ? "n/a" : `${value.toFixed(2)}%`);

/**
 * The line-count share of the compiled artifact, which is what makes the gate's scope legible.
 *
 * R16-4/C3: the arithmetic lives in `scripts/lib/compiled_lines.mjs` because the guard cross-checks
 * these figures against the documentation. Two copies of a definition is how the last disagreement
 * happened: this script printed 5,379 while four documents said 5,378, both "correct" under a
 * definition neither stated. One module, one definition, one number.
 */
const share = compiledLineShare(functionsDir);

const core = measure(["test/*.test.mjs"], "lib/**/*.js");
const all = measure(["test/*.test.mjs", "test/callables/*.test.mjs"], "lib/**/*.js");
const indexOnly = measure(["test/callables/*.test.mjs"], "lib/index.js");

/**
 * R16-4/C3: the documents that quote the compiled-line split.
 *
 * Named rather than discovered: a coverage figure quoted in an unrelated document is not this claim,
 * and a glob over every `.md` would eventually police prose that was never making it.
 */
export const COVERAGE_DOCS = [
  "AGENT_STATE.md",
  "COVERAGE_ARCHITECTURE_REPORT.md",
  "docs/qa/TEST_STRATEGY.md",
  "TEST_GUARD_HARDENING_REPORT.md",
  "POST_PR177_GUARD_HARDENING_REPORT.md",
];

/**
 * `5,379 of 13,175` and the percentage printed beside it, in either Markdown spelling.
 *
 * A document may also write `{INDEX} of {TOTAL}` (either token, in either position) when it does not
 * want to restate a number that changes whenever any compiled file changes, and `({PERCENT} %)` for
 * the ratio. `{PERCENT}` was added because the first templated documents kept the percentage literal
 * and the guard caught them -- the same defect one token to the right. That form is checked just
 * as strictly -- a document that stops quoting the split fails the same way -- it simply moves the
 * arithmetic from a human's memory into the report that prints it. Three separate rounds of this
 * audit had to hand-edit five documents because a source file had been added, which is a claim that
 * rots by design: the guard was demanding freshness from prose.
 */
const LINE_PAIR = /([\d,]+|\{INDEX\})\s+of\s+([\d,]+|\{TOTAL\})\s+compiled lines(?:\s*\((?:\*\*)?([\d.]+|\{PERCENT\})\s*%(?:\*\*)?\))?/g;

const asNumber = (text) => Number(String(text).replace(/,/g, ""));

/**
 * Compares every quoted pair in `documents` with `actual` (`{ index, other, total }`).
 *
 * Three refusals, because the original defect could have arrived in three ways: a numerator that is
 * not `index`, a denominator that is not `total`, and a percentage that does not follow from the pair
 * printed beside it. A document that has stopped quoting the split at all is also a failure — the
 * claim was removed rather than corrected, which is the same outcome with better manners.
 */
export function auditLineCounts(documents, actual) {
  const problems = [];
  const percent = (100 * actual.index) / actual.total;
  for (const [name, text] of Object.entries(documents)) {
    const matches = [...text.matchAll(LINE_PAIR)];
    if (matches.length === 0) {
      problems.push(`${name}: no longer quotes the compiled-line split — the claim was removed, not corrected`);
      continue;
    }
    for (const match of matches) {
      const [quoted, numerator, denominator, quotedPercent] = match;
      if (numerator === "{INDEX}" || denominator === "{TOTAL}") {
        // Placeholder form: nothing to compare, but the percentage beside it must still be right if
        // one is given, and both tokens must appear together (a half-templated line reads as a fact).
        if (numerator !== "{INDEX}" || denominator !== "{TOTAL}") {
          problems.push(`${name}: quotes ${numerator} of ${denominator} — the placeholder form uses both tokens or neither.`);
        } else if (quotedPercent !== undefined && quotedPercent !== "{PERCENT}" &&
                   Number(quotedPercent).toFixed(1) !== percent.toFixed(1)) {
          problems.push(
            `${name}: quotes ${quotedPercent} % beside {INDEX} of {TOTAL}, which is ${percent.toFixed(1)} % today — a literal percentage beside a placeholder goes stale exactly like a literal count.`,
          );
        }
        continue;
      }
      if (asNumber(numerator) !== actual.index) {
        const why = String(numerator) === "5,378" && actual.index === 5379
          ? " 5,378 is the `wc -l` newline count, and every compiled file ends without a trailing newline, so `wc` is one short of every module."
          : "";
        problems.push(
          `${name}: quotes ${numerator} lines for \`lib/index.js\` but it has ${actual.index} under the repository's definition ` +
            `(a line is a run of characters ended by \\n, plus a final run with no trailing newline).${why} Use ${actual.index}.`,
        );
      }
      if (asNumber(denominator) !== actual.total) {
        problems.push(`${name}: quotes ${denominator} total compiled lines but \`lib/\` holds ${actual.total} — numerator and denominator must be counted the same way`);
      }
      if (quotedPercent !== undefined && Number(quotedPercent).toFixed(1) !== percent.toFixed(1)) {
        problems.push(`${name}: quotes ${quotedPercent} % beside ${numerator} of ${denominator}, which is ${percent.toFixed(1)} % — the ratio and the numbers must agree`);
      }
      void quoted;
    }
  }
  return problems;
}

const report = {
  pureCore: { ...core, scope: "test/*.test.mjs over lib/**/*.js; the 90/80/90 gate" },
  callables: { ...indexOnly, scope: "test/callables/*.test.mjs; index.js is loaded only here" },
  emulator: { scope: "test/*.emulator.mjs against a real Firestore; NO coverage collected", note: "not measured by design" },
  wholeCodebase: { ...all, scope: "all suites over lib/**/*.js; no floor" },
  lineShare: share,
};

if (process.argv.includes("--check-docs")) {
  const documents = {};
  const missingDocs = [];
  for (const name of COVERAGE_DOCS) {
    if (!fs.existsSync(path.join(root, name))) {
      missingDocs.push(name);
      continue;
    }
    documents[name] = fs.readFileSync(path.join(root, name), "utf8");
  }
  if (share.total === 0) {
    console.error("report_coverage_transparency --check-docs: functions/lib is missing or empty — build before checking the documents");
    process.exit(1);
  }
  const problems = auditLineCounts(documents, share);
  for (const name of missingDocs) {
    problems.push(`${name}: missing — it quotes the compiled-line split this check verifies`);
  }
  if (problems.length > 0) {
    console.error("report_coverage_transparency --check-docs: the documents disagree with the tree:");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    `report_coverage_transparency --check-docs: OK (${COVERAGE_DOCS.length} documents quote lib/index.js as ` +
      `${share.index} of ${share.total} compiled lines, ${((100 * share.index) / share.total).toFixed(1)} %)`,
  );
  process.exit(0);
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

const missing = [];
for (const [name, m] of Object.entries(report)) {
  if (name === "emulator" || name === "lineShare" || name === "scope") continue;
  if (m.line === null) missing.push(name);
}
if (missing.length) {
  console.error(`report_coverage_transparency: could not parse coverage for ${missing.join(", ")}`);
  process.exit(1);
}

console.log("COVERAGE TRANSPARENCY — four separate measurements, none of them exclusions\n");
console.log("  A. PURE-CORE GATE (this is the 90/80/90 gate; the only enforced floor)");
console.log(`       line ${pct(core.line)}   branch ${pct(core.branch)}   function ${pct(core.func)}`);
console.log(`       ${core.tests} tests over ${core.modules} modules of lib/**/*.js\n`);
console.log("  B. CALLABLE SUITE (separate gate, pinned at 19 tests; not coverage-measured as a suite)");
console.log(`       lib/index.js when only this suite loads it: line ${pct(indexOnly.line)}   branch ${pct(indexOnly.branch)}   function ${pct(indexOnly.func)}`);
console.log(`       ${indexOnly.tests} tests; index.js is never loaded by the pure-core suite\n`);
console.log("  C. EMULATOR INTEGRATION (89 handler + 5 SOS tests, real Firestore)");
console.log("       no coverage is collected and NONE IS CLAIMED — it proves behaviour, not coverage\n");
console.log("  D. WHOLE CODEBASE (all suites, no floor — the honest overall figure)");
console.log(`       line ${pct(all.line)}   branch ${pct(all.branch)}   function ${pct(all.func)}`);
console.log(`       ${all.tests} tests over ${all.modules} modules of lib/**/*.js\n`);
console.log("  Scope of the gate, in lines:");
console.log(
  `       lib/index.js is ${share.index} of ${share.total} compiled lines (${((100 * share.index) / share.total).toFixed(1)}%) and is NOT in A.`,
);
console.log(`       A covers the other ${share.others} lines (${((100 * share.others) / share.total).toFixed(1)}%).\n`);
console.log(
  `  Read A as "the pure cores are ${pct(core.line)} covered", never as "the backend is". Across everything it is ${pct(all.line)}.`,
);

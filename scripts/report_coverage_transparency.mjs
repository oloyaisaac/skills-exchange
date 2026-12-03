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
 * Run: node scripts/report_coverage_transparency.mjs [--json]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

/** Line-count share of the compiled artifact, which is what makes the gate's scope legible. */
function compiledLineShare() {
  const libDir = path.join(functionsDir, "lib");
  const walk = (dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const next = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(next));
      else if (entry.name.endsWith(".js")) out.push(next);
    }
    return out;
  };
  const files = walk(libDir);
  let index = 0;
  let others = 0;
  for (const file of files) {
    const lines = fs.readFileSync(file, "utf8").split("\n").length;
    if (file.endsWith(`${path.sep}index.js`)) index += lines;
    else others += lines;
  }
  return { index, others, total: index + others };
}

const core = measure(["test/*.test.mjs"], "lib/**/*.js");
const all = measure(["test/*.test.mjs", "test/callables/*.test.mjs"], "lib/**/*.js");
const indexOnly = measure(["test/callables/*.test.mjs"], "lib/index.js");
const share = compiledLineShare();

const report = {
  pureCore: { ...core, scope: "test/*.test.mjs over lib/**/*.js; the 90/80/90 gate" },
  callables: { ...indexOnly, scope: "test/callables/*.test.mjs; index.js is loaded only here" },
  emulator: { scope: "test/*.emulator.mjs against a real Firestore; NO coverage collected", note: "not measured by design" },
  wholeCodebase: { ...all, scope: "all suites over lib/**/*.js; no floor" },
  lineShare: share,
};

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

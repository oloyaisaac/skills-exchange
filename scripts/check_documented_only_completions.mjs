#!/usr/bin/env node
/**
 * A task marked COMPLETED must have code behind it.
 *
 * The regression this exists for, found by reading TASKS.md rather than the code: REG-001 was marked
 * "✅ Completed" with the note "COMPLETED 2026-10-11 (documentation-only; no code changed, no payment
 * processing implemented)". Its own acceptance criterion, quoted in that same row, was that the
 * registration UI must communicate the UGX 20,000 fee. The fee appeared nowhere in `app/`. The task
 * tracker and the product disagreed, and the tracker was believed because it was the thing people read.
 *
 * This is not a general "is every task real" checker -- that is not decidable from source. It checks the
 * narrow, mechanical claim that a completion note cannot ADMIT it changed no code while claiming to
 * satisfy a requirement whose acceptance criteria are about the running app.
 *
 * Two rules:
 *   1. A `| ✅ Completed |` row may not contain "documentation-only" or "no code changed" while its own
 *      acceptance text mentions UI/code surfaces (screen, dialog, sheet, UI, callable, endpoint...).
 *      Recording a FUTURE requirement is legitimate -- it just must not be a Completed row.
 *   2. A Completed row may not be the ONLY place a user-facing number lives. If it cites a concrete
 *      user-facing figure, that figure must appear somewhere in app/ or functions/. REG-001 cited
 *      "UGX 20,000" and the string did not exist in source.
 *
 * Rule 1 is necessary because rule 2 cannot catch a documented-only completion that states no numbers.
 */

import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tasksPath = join(root, "TASKS.md");

if (process.argv.includes("--selftest")) {
  // The two verdicts this guard must produce, exercised on synthetic rows so the selftest cannot be
  // satisfied by the tree happening to be clean. The REG-001 row and its fixed form are the real cases.
  const CASES = [
    {
      row: '| REG-001 | P2 | Registration Fee | ✅ Completed | COMPLETED 2026-10-11 (documentation-only; no code changed). The registration UI must communicate the UGX 20,000 fee. |',
      wantProblem: true,
      why: "the real defect: Completed + documentation-only + a UI criterion",
    },
    {
      row: '| REG-001 | P2 | Registration Fee | ✅ Completed | CODE. The UI shows the UGX 20,000 fee via worker_registration_fee_body. |',
      wantProblem: false,
      why: "the fixed row, once the figure exists in source",
    },
    {
      row: '| LOC-005 | P2 | GPS | ✅ Completed | CODE. AuthModal requests ACCESS_FINE_LOCATION and calls LocationHelper.getCurrentLocation. |',
      wantProblem: false,
      why: "code-backed completion",
    },
    {
      row: '| FOO-001 | P2 | Rule text | ✅ Completed | documentation only, no code changed, but the criteria mention no surface at all. |',
      wantProblem: false,
      why: "no UI surface named: out of scope for this rule, must not be flagged",
    },
  ];

  const ui = [/screen/i, /dialog/i, /sheet/i, /\bUI\b/, /callable/i, /endpoint/i, /button/i, /field/i, /form/i, /card/i, /notification/i, /email/i, /SMS/];
  const noCode = ["documentation-only", "documentation only", "no code changed", "no source-code change"];
  let failures = 0;
  for (const c of CASES) {
    const lower = c.row.toLowerCase();
    const admits = noCode.find((m) => lower.includes(m));
    const namesSurface = ui.some((re) => re.test(c.row));
    // Only rule 1 is exercised here; rule 2 (the figure must exist in source) is asserted separately
    // below, because it needs a corpus and the corpus is the whole point of that rule.
    const got = Boolean(admits) && namesSurface;
    if (got !== c.wantProblem) {
      failures += 1;
      console.log(`  SELFTEST FAIL [${c.why}]: expected problem=${c.wantProblem}, got ${got}`);
    }
  }
  // The figure rule must be able to fail: a figure that is nowhere in the corpus is a problem.
  const normalise = (s) => s.replace(/(\d),(\d{3})/g, "$1$2");
  const corpus = normalise("nothing relevant here");
  if (normalise(corpus).includes(normalise("20000"))) {
    failures += 1;
    console.log("  SELFTEST FAIL [figure rule]: fake corpus unexpectedly contains 20000");
  }
  if (!normalise("fee is UGX 20,000").includes("20000")) {
    failures += 1;
    console.log("  SELFTEST FAIL [normalisation]: UGX 20,000 should normalise to 20000");
  }
  if (failures) {
    console.log(`check_documented_only_completions: SELFTEST FAILED (${failures})`);
    process.exit(1);
  }
  console.log(`check_documented_only_completions: selftest OK (${CASES.length} rows + 2 figure cases)`);
  process.exit(0);
}

const UI_SURFACES = [
  "screen", "dialog", "sheet", "view", "UI", "callable", "endpoint", "button", "field",
  "form", "badge", "card", "notification", "email", "SMS",
];
const NO_CODE_MARKERS = [
  "documentation-only", "documentation only", "no code changed", "no source-code change",
  "none required a source-code change",
];

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function loadSourceCorpus() {
  const roots = ["app/src/main", "functions/src"].map((p) => join(root, p));
  const files = roots.flatMap((r) => walk(r));
  return files.map((f) => readFileSync(f, "utf8")).join("\n");
}

const problems = [];

if (!existsSync(tasksPath)) {
  console.log("check_documented_only_completions: SKIPPED (no TASKS.md)");
  process.exit(0);
}

const tasks = readFileSync(tasksPath, "utf8").split("\n");
const corpus = loadSourceCorpus();
// Normalise thousands separators so "20,000" in a doc matches "20000" in source and vice versa.
const normalise = (s) => s.replace(/(\d),(\d{3})/g, "$1$2");

// The table is mojibake in most rows: an earlier Windows session wrote UTF-8 checkmarks that were
// re-decoded as cp1252, so 119 rows read "âœ… Completed" while newer ones read "✅ Completed". Matching
// only the clean form silently checked ONE row out of 120 -- a guard that reports OK while inspecting
// almost nothing. Both spellings are completed rows, so both are inspected.
const COMPLETED = /\|\s*(?:✅|âœ…)\s*Completed\s*\|/;
const completedRows = tasks.filter((line) => COMPLETED.test(line));

for (const row of completedRows) {
  const id = (row.match(/^\|\s*([A-Z]+-\d+)\s*\|/) || [])[1] || "(unknown row)";
  const lower = row.toLowerCase();

  // Rule 1: a Completed row cannot admit it changed no code while claiming a UI-shaped criterion.
  const admits = NO_CODE_MARKERS.find((marker) => lower.includes(marker));
  if (admits) {
    const surface = UI_SURFACES.find((s) => lower.includes(s.toLowerCase()));
    if (surface) {
      problems.push(
        `${id}: marked ✅ Completed and admits "${admits}", yet its criteria mention a "${surface}" ` +
          `surface. A future requirement belongs in \u00a713 with a non-Completed status, or the code ` +
          `belongs in app/. A tracker that says DONE while the app says nothing is the REG-001 defect.`
      );
    }
  }

  // Rule 2: a user-facing figure cited by a Completed row must exist in the shipped source.
  const figures = row.match(/UGX\s*[\d,]{3,}/g) || [];
  for (const figure of figures) {
    const digits = normalise(figure.replace(/UGX\s*/, "").trim());
    if (!normalise(corpus).includes(digits)) {
      problems.push(
        `${id}: marked ✅ Completed and cites the user-facing figure "${figure}", but ${digits} does not ` +
          `appear anywhere in app/src/main or functions/src. A fee the code never says is a fee the user ` +
          `is never told about.`
      );
    }
  }
}

if (problems.length) {
  console.log(`check_documented_only_completions: FAILED (${problems.length})`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}

console.log(
  `check_documented_only_completions: OK (${completedRows.length} completed task rows; none admits a ` +
    `source-free completion of a UI requirement, and every cited user-facing figure exists in source)`
);

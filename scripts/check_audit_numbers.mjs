#!/usr/bin/env node
/**
 * AUDIT-R30: a number quoted in the audit must be the number the tree produces.
 *
 * Five figures in this series were wrong in the same way — a count whose definition was never written
 * down: the `5.sp` regex, the "10 of 13" headline, the 50-vs-51 guard count, a deploy runbook for a
 * path nobody used, and the copy totals in `audit/REVIEWER_30.md` §6 row 12. Each was found by reading
 * carefully, which means each will happen again unless something recomputes them.
 *
 * This recomputes the four figures `audit/REVIEWER_30.md` states about the UI, from the tree, and
 * fails when the document disagrees. It is deliberately narrow: only figures whose definition can be
 * pinned exactly are checked. "59 null content descriptions" is not checked because it was withdrawn
 * as a metric, not corrected — checking a withdrawn number would make it look authoritative again.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const DOC = "audit/REVIEWER_30.md";
const UX_DOC = "docs/ux/ACCESSIBILITY_AND_LOCALISATION.md";
/**
 * Must be the same root `check_ui_copy.mjs` walks — `com/example/ui`, not all of `app/src/main/java`.
 *
 * They differed by 39 strings on the first attempt at this widening (591 vs 552), because the two
 * guards scanned different directories while quoting the same sentence. Two instruments measuring
 * different things and agreeing by accident is the failure this file exists to catch; it should not
 * be one of them.
 */
/** Copy is counted where the copy guard counts it: `com/example/ui` only. */
const UI = "app/src/main/java/com/example/ui";
/** `stringResource` is app-wide; the loading label lives in `MainActivity`. */
const ALL_JAVA = "app/src/main/java";
const RES = "app/src/main/res";

function kotlinFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) kotlinFiles(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/**
 * The exact counters documented in §6 row 12. Keep the regexes here, not in the prose.
 *
 * These must be the *same* spellings `check_ui_copy.mjs` counts. They diverged once — this guard
 * verified two spellings while the document quoted the total the copy guard printed, which by then was
 * seven — and the disagreement was invisible because both agreed on the number they each measured.
 */
const COPY_SPELLINGS = [
  /Text\(\s*"/g,
  /text = "/g,
  /title = "[^"]{2,}"/g,
  /label = "[^"]{2,}"/g,
  /subtitle = "[^"]{2,}"/g,
  /body = "[^"]{2,}"/g,
  /message = "[^"]{2,}"/g,
];

/**
 * Copy written as an expression, e.g. `text = if (busy) "Submitting…" else "Submit"`.
 *
 * Must stay identical to `countConditionalCopy` in `check_ui_copy.mjs`. The two guards quoting the
 * same sentence while measuring different things is the exact failure this file was written to catch,
 * and it has now happened twice — first on directory roots (591 vs 552), now on spellings. Duplicating
 * the definition is the lesser evil only because a shared import would couple the guards' failure
 * modes; the arithmetic check below is what keeps them honest.
 */
const CONDITIONAL_PARAMS = ["title", "label", "subtitle", "body", "message", "badgeText", "text"];
const CONDITIONAL_ASSIGN = new RegExp(`\\b(?:${CONDITIONAL_PARAMS.join("|")}) = `);
const LITERAL = /(?<![\w$])"((?:[^"\\\n]|\\.)*)"/g;
const CONSTANT_TOKEN = /^[A-Z][A-Z0-9_]{2,}$/;

function countConditionalCopy(source) {
  let total = 0;
  for (const line of source.split("\n")) {
    if (!CONDITIONAL_ASSIGN.test(line)) continue;
    const afterEquals = line.slice(line.indexOf("= ") + 2);
    if (afterEquals.startsWith('"')) continue;
    if (COPY_SPELLINGS.some((pattern) => new RegExp(pattern.source).test(line))) continue;
    for (const match of afterEquals.matchAll(LITERAL)) {
      if (match[1].length < 2) continue;
      if (CONSTANT_TOKEN.test(match[1])) continue;
      total += 1;
    }
  }
  return total;
}

/** `@Composable` functions in the UI tree, for the figure the localisation doc quotes. */
function countComposables(uiRoot) {
  let total = 0;
  for (const file of kotlinFiles(uiRoot)) {
    const lines = fs.readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].trim() !== "@Composable") continue;
      for (let j = i + 1; j < Math.min(i + 4, lines.length); j += 1) {
        if (/^\s*(private |internal |public )?fun /.test(lines[j])) {
          total += 1;
          break;
        }
      }
    }
  }
  return total;
}

function measure(root = ROOT) {
  const files = kotlinFiles(path.join(root, UI));
  let textLiteral = 0;
  let textNamed = 0;
  let allCopy = 0;
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    textLiteral += (source.match(/Text\(\s*"/g) ?? []).length;
    textNamed += (source.match(/text = "/g) ?? []).length;
    for (const pattern of COPY_SPELLINGS) allCopy += (source.match(pattern) ?? []).length;
    allCopy += countConditionalCopy(source);
  }
  let stringResource = 0;
  for (const file of kotlinFiles(path.join(root, ALL_JAVA))) {
    stringResource += (fs.readFileSync(file, "utf8").match(/stringResource\(/g) ?? []).length;
  }
  const valuesXml = path.join(root, RES, "values", "strings.xml");
  const strings = fs.existsSync(valuesXml)
    ? (fs.readFileSync(valuesXml, "utf8").match(/<string\s+name=/g) ?? []).length
    : 0;
  const locales = fs
    .readdirSync(path.join(root, RES), { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^values(-|$)/.test(e.name))
    .filter((e) => fs.existsSync(path.join(root, RES, e.name, "strings.xml"))).length;
  return {
    textLiteral,
    textNamed,
    textNamedPlusLiteral: textLiteral + textNamed,
    allCopy,
    stringResource,
    strings,
    locales,
  };
}

/**
 * The number of guard scripts, which several documents quote.
 *
 * This deliberately mirrors `check_guard_wiring.mjs` rather than counting `check_*.mjs`: a guard is
 * admitted by *capability* (`process.exit(1)` — it can fail a build), not by filename. Two scripts in
 * `scripts/` gate the build without the prefix (`secret_scan.mjs`, `report_dependencies.mjs`), and a
 * plain `check_*.mjs` glob under-counts by exactly those two. I got that wrong on the first attempt
 * here, which is the same naming-convention mistake this repository already recorded once.
 */
function countGuards(root = ROOT) {
  const dir = path.join(root, "scripts");
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith(".mjs")) continue;
    if (/^check_.*\.mjs$/.test(name) || name === "secret_scan.mjs") {
      count += 1;
      continue;
    }
    if (fs.readFileSync(path.join(dir, name), "utf8").includes("process.exit(1)")) count += 1;
  }
  return count;
}

/**
 * The PRD's tagged requirement IDs, which `PRODUCTION_READINESS.md` now states as four.
 *
 * The earlier version said "only 6", which is a different number and was never derived. The useful
 * claim is not the count on its own but that every ID the PRD does tag reaches the matrix, so both
 * halves are checked: the stated count, and reachability of each ID into `docs/traceability.md`.
 */
function auditRequirementIds(root = ROOT) {
  const prd = path.join(root, "requirement_file.md");
  const matrix = path.join(root, "docs/traceability.md");
  const note = path.join(root, "PRODUCTION_READINESS.md");
  if (!fs.existsSync(prd) || !fs.existsSync(matrix) || !fs.existsSync(note)) return [];
  const ids = [...new Set((fs.readFileSync(prd, "utf8").match(/\bREQ-[A-Z]+-\d+/g) ?? []))].sort();
  const matrixText = fs.readFileSync(matrix, "utf8");
  const noteText = fs.readFileSync(note, "utf8");
  const problems = [];
  const stated = /\*\*It carries (\d+)\*\*/.exec(noteText);
  if (stated === null) {
    problems.push("PRODUCTION_READINESS.md no longer states how many requirement IDs the PRD carries");
  } else if (Number(stated[1]) !== ids.length) {
    problems.push(`PRODUCTION_READINESS.md says the PRD carries ${stated[1]} requirement IDs; it carries ${ids.length}`);
  }
  for (const id of ids) {
    if (!matrixText.includes(id)) problems.push(`${id} is tagged in the PRD but absent from docs/traceability.md`);
  }
  return problems;
}

/**
 * The number of executable rules tests, which `REMAINING_TASKS.md` states twice.
 *
 * `node:test` declares them with `test(` at any nesting depth; there is no describe wrapper in this
 * suite. Counting declarations rather than reading a CI log is deliberate: the log is not reachable
 * from every environment, but the file always is, and a declared-but-unrun test is still a claim the
 * document should be able to state truthfully.
 */
function countRulesTests(root = ROOT) {
  // REM-014: the suite is no longer one file. `npm --prefix rules-test test` runs `node --test`, which
  // discovers every `*.test.mjs` in the directory, so the quoted total is the directory's -- counting
  // only the Firestore file would understate it and report the document as wrong for being right.
  const dir = path.join(root, "rules-test");
  if (!fs.existsSync(dir)) return null;
  let total = 0;
  for (const entry of fs.readdirSync(dir)) {
    if (!entry.endsWith(".test.mjs")) continue;
    const source = fs.readFileSync(path.join(dir, entry), "utf8");
    // A file whose every test carries an options object is GATED -- REM-014's Storage suite skips
    // itself unless SKIP_STORAGE_RULES_TESTS=0, because the emulator in CI rejects uploads. Counting
    // those would state a number of tests that no run produces, which is the kind of claim this
    // whole guard exists to prevent.
    const declarations = (source.match(/^\s*(?:it|test)\s*\(/gm) ?? []).length;
    const skipped = (source.match(/^\s*(?:it|test)\s*\(\s*"[^"]*"\s*,\s*\{\s*skip/gm) ?? []).length;
    total += declarations - skipped;
  }
  return total;
}

/**
 * `REMAINING_TASKS.md` quotes the rules-suite size in two places, and they had drifted apart from
 * each other (62 and 45) as well as from the file (76). Both are checked.
 */
function auditRulesTestCount(root = ROOT) {
  const file = path.join(root, "REMAINING_TASKS.md");
  const actual = countRulesTests(root);
  if (!fs.existsSync(file) || actual === null) return [];
  const doc = fs.readFileSync(file, "utf8");
  const problems = [];
  for (const match of doc.matchAll(/(\d+) tests\)/g)) {
    if (Number(match[1]) !== actual) {
      problems.push(`REMAINING_TASKS.md says the rules suite has ${match[1]} tests; it declares ${actual}`);
    }
  }
  for (const match of doc.matchAll(/executes (\d+) tests/g)) {
    if (Number(match[1]) !== actual) {
      problems.push(`REMAINING_TASKS.md says the suite executes ${match[1]} tests; it declares ${actual}`);
    }
  }
  return problems;
}

/**
 * `audit/REVIEW_INDEX.md` quotes the guard count twice: once as the number to consult instead of the
 * snapshot, and once inside the snapshot row as "now N". Both were written by hand in an earlier
 * round and both went stale within two PRs when a guard was added — which is the whole reason this
 * file exists. Neither sentence is allowed to carry a number the tree does not produce.
 */
function auditGuardCount(root = ROOT) {
  const file = path.join(root, "audit/REVIEW_INDEX.md");
  if (!fs.existsSync(file)) return [];
  const doc = fs.readFileSync(file, "utf8");
  const actual = countGuards(root);
  const problems = [];
  const stated = [...doc.matchAll(/there are \*\*(\d+) guards\*\*/g)].map((m) => Number(m[1]));
  if (stated.length !== 1) {
    problems.push(`REVIEW_INDEX.md should state the guard count once; found ${stated.length}`);
  }
  for (const value of stated) {
    if (value !== actual) {
      problems.push(`REVIEW_INDEX.md says ${value} guards; scripts/ holds ${actual}`);
    }
  }
  for (const match of doc.matchAll(/now (\d+) guards/g)) {
    if (Number(match[1]) !== actual) {
      problems.push(`REVIEW_INDEX.md snapshot row says "now ${match[1]} guards"; scripts/ holds ${actual}`);
    }
  }
  return problems;
}

/**
 * TASKS.md quotes guard counts inside REM rows, and two of them were stale when measured on
 * 2026-11-24 ("75 guards" against 91, and a class-size figure that disagreed with the register it
 * cited). A tracker row is a claim like any other, so the same recomputation applies.
 *
 * Matches `<n> guards` anywhere in the document. Deliberately not anchored to a REM row: the claim
 * is whatever a reader sees, and restricting the pattern to a shape only this file produces would
 * let the next author phrase it differently and escape. One unversioned sentence is a known archive
 * snapshot: the GAP-006 section describes the pre-`check_orphaned_exports` state and later marks that
 * helper CLOSED. Its number is historical even though the tracker file itself is protected from edits;
 * only that exact sentence in that closed section is exempted, not live tracker claims.
 */
function auditTrackerGuardCounts(root = ROOT) {
  const file = path.join(root, "TASKS.md");
  if (!fs.existsSync(file)) return [];
  const doc = fs.readFileSync(file, "utf8");
  const actual = countGuards(root);
  const problems = [];

  // TASKS.md is part tracker and part HISTORY. A retrospective block ("R14 — COMPLETE ... Evidence: CI
  // 8/8 on 424ce6b ... 16 guards") states what was true at a named commit, and rewriting those numbers
  // to today's would falsify a record of what a past run proved -- the opposite of this guard's purpose.
  //
  // The distinction used here is "does the sentence bind the count to a commit": a line is treated as
  // historical when the surrounding paragraph names one. Measured, not assumed: the first version of
  // this check reported three problems and only ONE was a defect ("91 guards" == 95 today, a live row);
  // the other two were history, and a guard that cannot tell them apart is worse than no guard because
  // it demands the record be corrupted.
  const COMMIT = /\b[0-9a-f]{7,40}\b/;
  const lines = doc.split("\n");
  for (const match of doc.matchAll(/(\d+)\s+guards\b/g)) {
    const lineIndex = doc.slice(0, match.index).split("\n").length - 1;
    // A paragraph is the run of non-blank lines around this one.
    let start = lineIndex;
    while (start > 0 && lines[start - 1].trim() !== "") start -= 1;
    let end = lineIndex;
    while (end < lines.length - 1 && lines[end + 1].trim() !== "") end += 1;
    const paragraph = lines.slice(start, end + 1).join("\n");
    let headingIndex = start;
    while (headingIndex > 0 && !/^#{1,6}\s/.test(lines[headingIndex])) headingIndex -= 1;
    let sectionEnd = headingIndex + 1;
    while (sectionEnd < lines.length && !/^#{1,6}\s/.test(lines[sectionEnd])) sectionEnd += 1;
    const section = lines.slice(headingIndex, sectionEnd).join("\n");
    const closedOrphanedExportSnapshot =
      /^### GAP-006\b/.test(lines[headingIndex] ?? "") &&
      /The repository has \d+ guards covering collection, counts, rules parity and doc freshness\./.test(paragraph) &&
      /None of them\s+asks "is this tested helper reachable from production\?"/.test(paragraph) &&
      /CLOSED — `scripts\/check_orphaned_exports\.mjs`/.test(section);
    if (COMMIT.test(paragraph) || /\bCOMPLETE\b/.test(paragraph) || closedOrphanedExportSnapshot) continue;
    if (Number(match[1]) !== actual) {
      problems.push(`TASKS.md:${lineIndex + 1} says ${match[1]} guards; scripts/ holds ${actual}`);
    }
  }
  return problems;
}

function audit(root = ROOT) {
  const doc = fs.readFileSync(path.join(root, DOC), "utf8");
  const rows = doc.split("\n").filter((line) => line.startsWith("| 12 |"));
  if (rows.length === 0) return [`${DOC} has no row 12 — the guard has gone stale`];
  const row = rows[0];
  const m = measure(root);
  const problems = [];

  // The inline total quoted by the verdict is the seven-spelling count, not the two-spelling sum.
  // Both were quoted at different points in the document's history; only one can be the headline, and
  // the headline must be the one the guard enforces.
  const expectations = [
    [`${m.allCopy} inline sentences`, `${m.allCopy} inline sentences across eight spellings`],
    [`${m.stringResource} \`stringResource\``, `${m.stringResource} stringResource`],
    [`${m.strings} string resources`, `${m.strings} string resources`],
    [`${m.locales} locales`, `${m.locales} locales`],
  ];
  for (const [needle, label] of expectations) {
    if (!row.includes(needle)) problems.push(`row 12 does not say ${label} (the tree says ${needle})`);
  }

  // `docs/ux/ACCESSIBILITY_AND_LOCALISATION.md` quotes the same two figures and had drifted two
  // revisions behind — it still said "472 inline sentences across 34 composables" when the real
  // numbers were 612 and 101. Nothing checked it, which is why it drifted. It is checked now.
  const uxDoc = path.join(root, UX_DOC);
  if (fs.existsSync(uxDoc)) {
    const ux = fs.readFileSync(uxDoc, "utf8");
    const composables = countComposables(path.join(root, UI));
    if (!ux.includes(`${m.allCopy} inline sentences`)) {
      problems.push(`${UX_DOC} does not say ${m.allCopy} inline sentences`);
    }
    if (!ux.includes(`${composables} composables`)) {
      problems.push(`${UX_DOC} does not say ${composables} composables`);
    }
  }
  problems.push(...auditGuardCount(root));
  problems.push(...auditTrackerGuardCounts(root));
  problems.push(...auditRulesTestCount(root));
  problems.push(...auditRequirementIds(root));
  return problems;
}

function main() {
  if (process.argv.includes("--selftest")) return selftest();
  const problems = audit();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(`\ncheck_audit_numbers: ${problems.length} quoted figure(s) disagree with the tree`);
    process.exit(1);
  }
  const m = measure();
  console.log(
    `check_audit_numbers: OK (${m.allCopy} inline sentences across 8 spellings — ` +
      `${m.textLiteral} Text( + ${m.textNamed} text = + the rest — ` +
      `${m.stringResource} stringResource sites, ${m.strings} string resources, ${m.locales} locales, ` +
      `${countGuards()} guards, ${countRulesTests()} rules tests)`
  );
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "can-"));
  const write = (rel, body) => {
    const full = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  };
  const cases = [];
  const run = (name, docRow, kt, expectFail) => {
    fs.rmSync(tmp, { recursive: true, force: true });
    // Copy is measured under com/example/ui and stringResource app-wide, so the fixture lives where
    // both roots see it — a fixture outside the scanned directory would pass by counting nothing.
    write(`app/src/main/java/com/example/ui/A.kt`, kt);
    write(`app/src/main/res/values/strings.xml`, `<string name="a">A</string>\n<string name="b">B</string>\n`);
    write(`app/src/main/res/values-sw/strings.xml`, `<string name="a">A</string>\n`);
    write(`audit/REVIEWER_30.md`, `| 12 | UI | FAIL | ${docRow} |\n`);
    const found = audit(tmp);
    cases.push({ name, ok: expectFail ? found.length > 0 : found.length === 0, detail: found.join("; ") });
  };

  const matching = `1 \`Text("\u2026")\` + 1 \`text = "\u2026"\` = 2 inline sentences, ` +
    `1 \`stringResource\` site, 2 string resources, 2 locales`;
  const kt = `Text("one")\nval x = Text(text = "two")\nval y = stringResource(R.string.a)\n`;

  run("a row that matches the tree passes", matching, kt, false);

  // The rules-suite count is checked from a different file; give the fixture tree a tiny suite.
  write(`rules-test/firestore.rules.test.mjs`, `test("a", () => {});\ntest("b", () => {});\n`);
  write(`REMAINING_TASKS.md`, `| 17 | done | \`rules-test/firestore.rules.test.mjs\` (2 tests) |\n`);
  {
    const found = audit(tmp);
    const relevant = found.filter((f) => f.includes("REMAINING_TASKS"));
    cases.push({
      name: "a rules-suite count that matches its file passes",
      ok: relevant.length === 0,
      detail: relevant.join("; "),
    });
  }
  write(`requirement_file.md`, `REQ-AAA-01 one\nREQ-BBB-02 two\n`);
  write(`docs/traceability.md`, `| REQ-AAA-01 | x |\n| REQ-BBB-02 | y |\n`);
  write(`PRODUCTION_READINESS.md`, `**It carries 2**\n`);
  {
    const found = audit(tmp).filter((f) => f.includes("requirement") || f.includes("REQ-"));
    cases.push({ name: "a matching requirement-ID count passes", ok: found.length === 0, detail: found.join("; ") });
  }
  write(`PRODUCTION_READINESS.md`, `**It carries 6**\n`);
  {
    const found = audit(tmp).filter((f) => f.includes("requirement IDs"));
    cases.push({ name: "a wrong requirement-ID count fails", ok: found.length > 0, detail: found.join("; ") });
  }
  write(`PRODUCTION_READINESS.md`, `**It carries 2**\n`);
  write(`requirement_file.md`, `REQ-AAA-01 one\nREQ-CUT-09 orphan\n`);
  {
    const found = audit(tmp).filter((f) => f.includes("orphan") || f.includes("REQ-CUT-09"));
    cases.push({ name: "a PRD ID missing from the matrix fails", ok: found.length > 0, detail: found.join("; ") });
  }

  write(`REMAINING_TASKS.md`, `| 17 | done | \`rules-test/firestore.rules.test.mjs\` (45 tests) |\n`);
  {
    const found = audit(tmp);
    const relevant = found.filter((f) => f.includes("REMAINING_TASKS"));
    cases.push({
      name: "a stale rules-suite count fails",
      ok: relevant.length > 0,
      detail: relevant.join("; "),
    });
  }

  run(
    "a stale inline total fails",
    matching.replace("= 2 inline", "= 178 inline"),
    kt,
    true
  );

  // The widening that §5d is about: `title = "..."` was invisible to the old two-spelling counter.
  run(
    "copy passed as a named parameter is counted, not ignored",
    matching.replace("= 2 inline", "= 3 inline"),
    kt + `val z = LegalSection(title = "Terms", body = "Accept these")\n`,
    true
  );

  run(
    "a stale stringResource count fails",
    matching.replace("1 \`stringResource\`", "19 \`stringResource\`"),
    kt,
    true
  );

  run(
    "a stale locale count fails",
    matching.replace("2 locales", "1 locale"),
    kt,
    true
  );

  // TASKS.md is protected in the current work, so its closed GAP-006 snapshot must remain untouched.
  // Its exact pre-guard count is exempt only when the containing section has the matching CLOSED marker.
  fs.rmSync(tmp, { recursive: true, force: true });
  write(`scripts/check_fixture.mjs`, `process.exit(1);\n`);
  write(
    `TASKS.md`,
    `### GAP-006 — no guard proves a tested helper is actually called\n\n` +
      `The repository has 151 guards covering collection, counts, rules parity and doc freshness. **None of them\n` +
      `asks "is this tested helper reachable from production?"**\n\n` +
      `**CLOSED — \`scripts/check_orphaned_exports.mjs\`**.\n`
  );
  {
    const found = auditTrackerGuardCounts(tmp);
    cases.push({
      name: "the closed GAP-006 historical guard count remains intact",
      ok: found.length === 0,
      detail: found.join("; "),
    });
  }
  write(`TASKS.md`, `The repository has 151 guards.\n`);
  {
    const found = auditTrackerGuardCounts(tmp);
    cases.push({
      name: "an unversioned live tracker guard count is still checked",
      ok: found.length > 0,
      detail: found.join("; "),
    });
  }

  fs.rmSync(tmp, { recursive: true, force: true });

  const failed = cases.filter((c) => !c.ok);
  for (const c of cases) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name}${c.ok ? "" : ` — ${c.detail}`}`);
  if (failed.length > 0) {
    console.error(`check_audit_numbers --selftest: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(`check_audit_numbers --selftest: OK (${cases.length} cases)`);
}

main();

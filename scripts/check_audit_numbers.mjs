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
const UI = "app/src/main/java";
const RES = "app/src/main/res";

function kotlinFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) kotlinFiles(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/** The exact counters documented in §6 row 12. Keep the regexes here, not in the prose. */
function measure(root = ROOT) {
  const files = kotlinFiles(path.join(root, UI));
  let textLiteral = 0;
  let textNamed = 0;
  let stringResource = 0;
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    textLiteral += (source.match(/Text\(\s*"/g) ?? []).length;
    textNamed += (source.match(/text = "/g) ?? []).length;
    stringResource += (source.match(/stringResource\(/g) ?? []).length;
  }
  const valuesXml = path.join(root, RES, "values", "strings.xml");
  const strings = fs.existsSync(valuesXml)
    ? (fs.readFileSync(valuesXml, "utf8").match(/<string\s+name=/g) ?? []).length
    : 0;
  const locales = fs
    .readdirSync(path.join(root, RES), { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^values(-|$)/.test(e.name))
    .filter((e) => fs.existsSync(path.join(root, RES, e.name, "strings.xml"))).length;
  return { textLiteral, textNamed, textNamedPlusLiteral: textLiteral + textNamed, stringResource, strings, locales };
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
 * The number of executable rules tests, which `REMAINING_TASKS.md` states twice.
 *
 * `node:test` declares them with `test(` at any nesting depth; there is no describe wrapper in this
 * suite. Counting declarations rather than reading a CI log is deliberate: the log is not reachable
 * from every environment, but the file always is, and a declared-but-unrun test is still a claim the
 * document should be able to state truthfully.
 */
function countRulesTests(root = ROOT) {
  const file = path.join(root, "rules-test/firestore.rules.test.mjs");
  if (!fs.existsSync(file)) return null;
  return (fs.readFileSync(file, "utf8").match(/^\s*(?:it|test)\s*\(/gm) ?? []).length;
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

function audit(root = ROOT) {
  const doc = fs.readFileSync(path.join(root, DOC), "utf8");
  const rows = doc.split("\n").filter((line) => line.startsWith("| 12 |"));
  if (rows.length === 0) return [`${DOC} has no row 12 — the guard has gone stale`];
  const row = rows[0];
  const m = measure(root);
  const problems = [];

  const expectations = [
    [`${m.textLiteral} \`Text("\u2026")\``, `${m.textLiteral} Text("…")`],
    [`${m.textNamed} \`text = "\u2026"\``, `${m.textNamed} text = "…"`],
    [`${m.textNamedPlusLiteral} inline sentences`, `${m.textNamedPlusLiteral} inline sentences`],
    [`${m.stringResource} \`stringResource\``, `${m.stringResource} stringResource`],
    [`${m.strings} string resources`, `${m.strings} string resources`],
    [`${m.locales} locales`, `${m.locales} locales`],
  ];
  for (const [needle, label] of expectations) {
    if (!row.includes(needle)) problems.push(`row 12 does not say ${label} (the tree says ${needle})`);
  }
  problems.push(...auditGuardCount(root));
  problems.push(...auditRulesTestCount(root));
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
    `check_audit_numbers: OK (${m.textLiteral} + ${m.textNamed} = ${m.textNamedPlusLiteral} inline, ` +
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
    write(`app/src/main/java/A.kt`, kt);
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

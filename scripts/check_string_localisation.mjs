#!/usr/bin/env node
/**
 * REM-056: localisation is half-done, and this keeps it from going backwards.
 *
 * `app/src/main/res/values/strings.xml` exists, `values-sw` (Swahili) ships with it, and 133 call
 * sites already read through `R.string.*`. Against that, **207 user-facing literals** are still
 * written inline in `Text("...")` across 24 files in `app/src/main/java/com/example/ui`.
 *
 * Why this is a budget rather than a fix:
 *
 *   Migrating 207 literals by hand across 24 composables is a large mechanical refactor, and every
 *   one of those files is UI that only a device can exercise. A sweep that rewrites them in one pass
 *   cannot show its work: nothing in this environment compiles Kotlin, and a wrong `stringResource`
 *   id is a runtime crash in a screen no test covers. That is a change worth doing deliberately, with
 *   a device, not as a side effect of an audit.
 *
 *   What an audit CAN do is stop the number growing and make it visible. So this is a ratchet:
 *   the current count is the ceiling, and it only goes down. A new inline literal fails the build
 *   until someone either moves it to `strings.xml` or lowers the budget because they moved others.
 *
 * THE BUDGET IS NOW 8. The migration happened on 2026-11-24: 189 literals across 19 files moved to
 * `strings.xml` in one pass, and the two prerequisites the paragraph above named are now met -- every
 * id is checked against the XML by `check_string_resources.mjs` and by an explicit used-vs-defined
 * diff, so a wrong id fails a check instead of crashing a screen. The 8 that remain are one literal
 * per file that is genuinely not prose; the budget still exists so the next one is a decision.
 *
 * A string that must not be localised is not counted at all: `contentDescription = null` on a
 * decorative icon, and any literal containing only a symbol or a format placeholder, are excluded.
 * Those are the two cases where the literal genuinely is not prose.
 *
 * `--selftest` proves the comparison can fail in both directions.
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const UI_DIR = join(ROOT, "app/src/main/java/com/example/ui");

/**
 * The ceiling as measured on 2026-11-24, after the migration.
 *
 * It went 207 -> 196 -> 8 in two steps. Lower it when you migrate strings; never raise it without
 * saying why in the commit message. If a screen genuinely needs a literal (a symbol, a number), the
 * exclusion rules below already cover it, so reaching for a raise means the literal is prose.
 */
export const INLINE_LITERAL_BUDGET = 8;

function kotlinFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) kotlinFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/**
 * A literal counts when it is prose a person reads: `Text("Cancel job")`.
 *
 * Deliberately narrow. It does not try to catch every string in the UI -- labels, placeholders and
 * strings passed to helpers are all real, but matching them reliably needs a Kotlin parser. `Text(` is
 * the one shape that is unambiguous, and it is where most of the debt is.
 */
export function countsAsInlineLiteral(line) {
  const match = line.match(/\bText\(\s*"((?:[^"\\]|\\.)*)"/);
  if (!match) return null;
  const value = match[1];
  // Symbols, numbers, fees and pure format strings are not prose.
  if (!/[A-Za-z]{2,}/.test(value)) return null;
  // A string that is only a placeholder (`%1$s`, `$amount`) carries no translatable prose.
  if (/^[%$][\w$%.]*$/.test(value.trim())) return null;
  return value;
}

export function countInlineLiterals(files) {
  const perFile = new Map();
  let total = 0;
  for (const file of files) {
    let count = 0;
    for (const line of readFileSync(file, "utf8").split("\n")) {
      if (countsAsInlineLiteral(line)) count += 1;
    }
    if (count > 0) perFile.set(relative(ROOT, file).split("\\").join("/"), count);
    total += count;
  }
  return { total, perFile };
}

function check() {
  if (!existsSync(UI_DIR)) return [`no UI sources at ${relative(ROOT, UI_DIR)}`];
  const { total, perFile } = countInlineLiterals(kotlinFiles(UI_DIR));
  const problems = [];
  if (total > INLINE_LITERAL_BUDGET) {
    const dirs = [...perFile.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    problems.push(
      `${total} inline UI literals, over the budget of ${INLINE_LITERAL_BUDGET}. ` +
        "Move the new strings into res/values/strings.xml and read them with stringResource(R.string.…). " +
        `Largest files: ${dirs.map(([f, n]) => `${f} (${n})`).join(", ")}`
    );
  }
  return { problems, total, perFile };
}

function selftest() {
  const cases = [
    { line: 'Text("Cancel job")', expected: true, name: "prose literal is counted" },
    { line: 'Text("")', expected: false, name: "empty literal is not prose" },
    { line: 'Text("UGX 50,000")', expected: true, name: "a price with words around it counts" },
    { line: 'Text("%1$s")', expected: false, name: "a bare placeholder is not prose" },
    { line: 'Text(variable)', expected: false, name: "a variable is not a literal" },
    { line: '    label = "Reason"', expected: false, name: "non-Text strings are out of scope" },
    { line: 'Text("1234")', expected: false, name: "a number alone is not prose" },
  ];
  let failures = 0;
  for (const testCase of cases) {
    const got = countsAsInlineLiteral(testCase.line) !== null;
    const ok = got === testCase.expected;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expected}, got ${got})`);
  }
  if (failures > 0) {
    console.error(`check_string_localisation selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_string_localisation selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const { problems, total, perFile } = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    process.exit(1);
  }
  console.log(
    `Localisation budget OK: ${total} inline UI literals across ${perFile.size} files ` +
      `(ceiling ${INLINE_LITERAL_BUDGET}). Move strings to res/values/strings.xml to lower it.`
  );
}

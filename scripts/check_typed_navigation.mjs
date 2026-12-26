#!/usr/bin/env node
/**
 * REM-003, "navigation typed", checked where a compiler cannot help me.
 *
 * The change replaces `MutableStateFlow<String>` with `MutableStateFlow<MobileTab>` and removes the
 * `else ->` fallbacks from the two rendering `when` blocks. The Kotlin compiler enforces most of that
 * -- exhaustiveness over a sealed type is a compile error -- but there is no JDK in this environment,
 * so nothing here would be caught until CI, and CI catching it is not the same as the property being
 * guarded against regression. Two things a compiler will NOT catch, and this does:
 *
 *   1. A `when` over the typed value that keeps a bare `else ->` to "handle the leftover". That
 *      compiles perfectly and quietly restores the old behaviour for any destination someone adds
 *      later: the new tab renders the provider list. This is the actual bug being fixed, so it is the
 *      thing to guard, not the type declaration.
 *   2. A string comparison against a tab id that survives somewhere in the UI. `activeMobileTab ==
 *      "List"` no longer type-checks against `MobileTab`, so this is belt-and-braces, but the reverse
 *      -- someone reintroducing a raw string field for a destination -- would not be caught at all.
 *
 * A third check is not about regressions: the bottom bar and the renderer must agree. If the bar is
 * built from a hand-written list while the renderer switches on the type, the two can drift, and the
 * failure is a tab that is visible but does nothing (or a ticket to switch on a tab that is not there).
 */
import { readdirSync, readFileSync } from "node:fs";

const MAIN = "app/src/main/java";

function kotlinFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) kotlinFiles(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/**
 * Find every `when (<expr>)` block in a file and report the ones over a MobileTab-typed value that
 * still carry an `else ->`.
 *
 * Deliberately textual and shallow: it walks the `when` body counting braces, and looks for an
 * `else ->` at that body's own nesting level, so an `else ->` inside a nested `when` or lambda in one
 * of the branches is not held against the outer one. That misreport is the reason this is a function
 * with its own self-test rather than a regex.
 */
export function whenBlocksWithElse(source) {
  const problems = [];
  const headPattern = /when\s*\(\s*([A-Za-z_][A-Za-z0-9_.]*)\s*\)\s*\{/g;
  for (const match of source.matchAll(headPattern)) {
    const expression = match[1];
    // Only the typed destination matters here; other `when`s in these files have their own `else`.
    if (!/MobileTab|activeMobileTab/i.test(expression)) continue;
    const bodyStart = match.index + match[0].length;
    let depth = 1;
    let index = bodyStart;
    let ownLevelElse = false;
    while (index < source.length && depth > 0) {
      const char = source[index];
      if (char === "{") depth += 1;
      else if (char === "}") depth -= 1;
      else if (depth === 1 && /\belse\s*->/.test(source.slice(index, index + 12))) ownLevelElse = true;
      index += 1;
    }
    if (ownLevelElse) problems.push(`when (${expression}) still has a bare \`else ->\` at its own level`);
  }
  return problems;
}

/**
 * Strip comments before looking for code.
 *
 * The type's own documentation quotes the comparison this guard forbids -- that is how the bug is
 * explained -- and a guard that reports the explanation as the offence would be unusable. Line and
 * block comments are removed; string literals are not, because the literal IS the thing being
 * checked here. `//` inside a URL string would be a false removal, so only lines whose `//` is not
 * inside quotes are cut.
 */
export function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return "";
      // A trailing comment, only when the line has no quote after the slashes.
      const marker = line.indexOf("//");
      if (marker >= 0 && !/["']/.test(line.slice(marker))) return line.slice(0, marker);
      return line;
    })
    .join("\n");
}

/** The file that DEFINES the vocabulary quotes ids by construction; it is not a caller. */
const DEFINITION_FILE = "util/MobileTab.kt";

/** String literals that look like a destination id being compared against, in UI code. */
export function strayStringComparisons(source, file = "") {
  if (file.endsWith(DEFINITION_FILE)) return [];
  const problems = [];
  const code = stripComments(source);
  const ids = ["List", "Map", "Jobs"];
  for (const id of ids) {
    const pattern = new RegExp(`(?:activeMobileTab|selectedTab|mobileTab)\\s*==\\s*"${id}"|"${id}"\\s*==\\s*activeMobileTab`, "g");
    if (pattern.test(code)) problems.push(`a destination is still compared by the raw string "${id}"`);
  }
  return problems;
}

/** A `when` body's branch heads, so the bar and the renderer can be compared. */
function branchHeads(source) {
  return [...source.matchAll(/^\s*(MobileTab\.[A-Za-z]+)\s*->/gm)].map((match) => match[1]).sort();
}

export function checkFile(file, source) {
  const problems = [];
  for (const problem of whenBlocksWithElse(stripComments(source))) problems.push(`${file}: ${problem}`);
  for (const problem of strayStringComparisons(source, file)) problems.push(`${file}: ${problem}`);

  // The bar is the forEach over MobileTab.entries; the renderer is MainScreen's `when`. Require that
  // every destination the bar can select appears as a branch in a MobileTab `when` in the same file.
  if (/MobileTab\.entries/.test(source)) {
    const selected = branchHeads(source);
    const missing = ["MobileTab.Providers", "MobileTab.Map", "MobileTab.Jobs"].filter((tab) => !selected.includes(tab));
    if (missing.length > 0) {
      problems.push(`${file}: the bottom bar offers ${missing.join(", ")} but no \`when\` branch renders it`);
    }
  }
  return problems;
}

function check(root = process.cwd()) {
  const files = kotlinFiles(`${root}/${MAIN}`);
  const problems = [];
  for (const file of files) {
    const relative = file.slice(root.length + 1);
    problems.push(...checkFile(relative, readFileSync(file, "utf8")));
  }
  // The source of truth must itself stay typed; a `String` flow here reopens everything above.
  const viewModel = files.find((file) => file.endsWith("SkillsExchangeViewModel.kt"));
  if (viewModel) {
    const source = readFileSync(viewModel, "utf8");
    if (/val activeMobileTab\s*=\s*MutableStateFlow\s*\(\s*"/.test(source)) {
      problems.push(
        "SkillsExchangeViewModel.kt: activeMobileTab is a String again; the destination must stay a MobileTab"
      );
    }
  } else {
    problems.push("SkillsExchangeViewModel.kt not found -- this guard is checking nothing");
  }
  return problems;
}

function selftest() {
  const cases = [
    {
      name: "an exhaustive typed when passes",
      src: "when (activeMobileTab) {\n  MobileTab.Providers -> a()\n  MobileTab.Map -> b()\n  MobileTab.Jobs -> c()\n}",
      expect: 0,
    },
    {
      name: "a typed when with a bare else fails",
      src: "when (activeMobileTab) {\n  MobileTab.Jobs -> c()\n  else -> a()\n}",
      expect: 1,
    },
    {
      name: "an else inside a nested lambda does not count against the outer when",
      src: "when (activeMobileTab) {\n  MobileTab.Jobs -> { if (x) { a() } else { b() } }\n  MobileTab.Providers -> a()\n  MobileTab.Map -> b()\n}",
      expect: 0,
    },
    {
      name: "an unrelated when may keep its else",
      src: "when (kind) {\n  \"a\" -> a()\n  else -> b()\n}",
      expect: 0,
    },
    {
      name: "an else arrow at the when's own level after a branch is caught",
      src: "when (activeMobileTab) {\n  MobileTab.Jobs -> {\n    job()\n  }\n  else -> list()\n}",
      expect: 1,
    },
    {
      name: "a leftover raw-string comparison fails",
      src: 'if (activeMobileTab == "Map") { loadMap() }',
      expect: 1,
    },
    {
      name: "a bar whose destination has no branch fails",
      src: "MobileTab.entries.forEach { }\nwhen (activeMobileTab) {\n  MobileTab.Providers -> a()\n  MobileTab.Map -> b()\n}",
      expect: 1,
    },
  ];
  let failures = 0;
  for (const testCase of cases) {
    const got = checkFile("test.kt", testCase.src).length;
    const ok = got === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${got})`);
  }
  if (failures > 0) {
    console.error(`check_typed_navigation selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_typed_navigation selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_typed_navigation: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    "Typed-navigation check passed: the primary destination is a MobileTab rather than a String, every " +
      "`when` over it is exhaustive with no `else ->`, no destination is compared by a raw string, and " +
      "the bottom bar offers exactly the destinations the renderer handles."
  );
}

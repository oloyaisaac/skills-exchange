#!/usr/bin/env node
/**
 * REM-004: a composable that nothing calls is dead code that compiles.
 *
 * This guard exists because I wrote one. `MatchingStateCard` was added for MATCH-010 with 14 tests, a
 * passing build and a green CI run, and was rendered by no screen: the JobMatchingSnapshot was read, the
 * state was derived, and the card that shows it was never placed in a composition. Everything I checked
 * was true and the feature did not exist.
 *
 * The same was true of the ViewModel side: `loadOpportunity`, `acceptOpportunity` and `declineOpportunity`
 * had call sites in no UI file at all, so pressing a button that did not exist was the only way to
 * exercise them.
 *
 * A Kotlin compiler will not warn about this. A public composable is public API, and an unused public
 * function is not an error in any language this project uses. So it is a guard.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const UI_ROOT = "app/src/main/java";

function kotlinFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) kotlinFiles(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/**
 * Composables that must be placed in a composition, not merely declared.
 *
 * Named explicitly. Inferring "is this composable reachable" from source would need a Kotlin compiler,
 * and a heuristic that guesses wrong in the permissive direction is worse than a short list that has to
 * be edited deliberately when a screen is added.
 */
const MUST_BE_RENDERED = [
  { name: "MatchingStateCard", why: "MATCH-010's customer-facing matching state" },
  { name: "OpportunityCard", why: "MATCH-011's offer with its accept and decline answers" },
];

/**
 * ViewModel entry points that must be reachable from a screen.
 *
 * These are the ones whose absence means a feature is unreachable rather than merely unused: an offer
 * nobody can accept, a state nobody can read.
 */
const MUST_BE_CALLED_FROM_UI = [
  { name: "refreshMatchingState", why: "the customer's matching state is never read" },
  { name: "loadOpportunity", why: "an offer can never be shown" },
  { name: "refreshOpportunity", why: "the countdown never advances" },
  { name: "acceptOpportunity", why: "the offer cannot be accepted" },
  { name: "declineOpportunity", why: "the offer cannot be declined" },
  // REM-061: a settlement push that no screen adopts is a notification the app drew and then
  // ignored while its own payment sheet kept asking a question the answer to which had arrived.
  { name: "adoptPushedSettlement", why: "a settlement push never reaches the payment sheet" },
];

const isScreenFile = (file) =>
  file.includes("/ui/screens/") || file.includes("/ui/components/") || file.endsWith("MainActivity.kt");

function check(root = process.cwd()) {
  const problems = [];
  const files = kotlinFiles(`${root}/${UI_ROOT}`).map((file) => ({ file, source: readFileSync(file, "utf8") }));

  for (const required of MUST_BE_RENDERED) {
    const declaration = new RegExp(`fun\\s+${required.name}\\s*\\(`);
    const call = new RegExp(`\\b${required.name}\\s*\\(`);
    const declaredIn = files.filter(({ source }) => declaration.test(source));
    if (declaredIn.length === 0) {
      problems.push(`${required.name} is no longer declared — ${required.why} has been removed or renamed`);
      continue;
    }
    // A call site is a mention outside the file that declares it, or a second mention inside it.
    const callSites = files.filter(({ file, source }) => {
      if (declaration.test(source) && declaredIn.some((d) => d.file === file)) {
        const withoutDeclaration = source.replace(declaration, "");
        return call.test(withoutDeclaration);
      }
      return call.test(source);
    });
    if (callSites.length === 0) {
      problems.push(
        `${required.name} is declared and never rendered — ${required.why} is written, tested and ` +
          `invisible. A composable with no call site is dead code that compiles`
      );
    }
  }

  for (const required of MUST_BE_CALLED_FROM_UI) {
    const call = new RegExp(`\\b${required.name}\\s*\\(`);
    const fromUi = files.filter(
      ({ file, source }) => isScreenFile(file) && !file.includes("SkillsExchangeViewModel.kt") && call.test(source)
    );
    if (fromUi.length === 0) {
      problems.push(`${required.name} is called from no screen — ${required.why}`);
    }
  }

  return problems;
}

function selftest() {
  const cases = [
    {
      name: "a rendered composable and a wired ViewModel pass",
      files: {
        "app/src/main/java/x/Card.kt": "fun MatchingStateCard(state: Int) { }",
        "app/src/main/java/x/Opp.kt": "fun OpportunityCard(state: Int) { }",
        "app/src/main/java/x/ui/screens/Screen.kt":
          "fun Screen() { MatchingStateCard(1); OpportunityCard(1); vm.refreshMatchingState(\"a\"); " +
          "vm.loadOpportunity(\"a\", 1, \"l\"); vm.refreshOpportunity(); vm.acceptOpportunity(); vm.declineOpportunity(); vm.adoptPushedSettlement() }",
      },
      expect: 0,
    },
    {
      name: "a declared-but-unrendered composable fails",
      files: {
        "app/src/main/java/x/Card.kt": "fun MatchingStateCard(state: Int) { }",
        "app/src/main/java/x/Opp.kt": "fun OpportunityCard(state: Int) { }",
        "app/src/main/java/x/ui/screens/Screen.kt":
          "fun Screen() { OpportunityCard(1); vm.refreshMatchingState(\"a\"); vm.loadOpportunity(\"a\", 1, \"l\"); vm.refreshOpportunity(); vm.acceptOpportunity(); vm.declineOpportunity(); vm.adoptPushedSettlement() }",
      },
      expect: 1,
    },
    {
      name: "a ViewModel entry point reachable from no screen fails",
      files: {
        "app/src/main/java/x/Card.kt": "fun MatchingStateCard(state: Int) { }",
        "app/src/main/java/x/Opp.kt": "fun OpportunityCard(state: Int) { }",
        "app/src/main/java/x/ui/screens/Screen.kt":
          "fun Screen() { MatchingStateCard(1); OpportunityCard(1); vm.refreshMatchingState(\"a\"); vm.loadOpportunity(\"a\", 1, \"l\"); vm.refreshOpportunity(); vm.acceptOpportunity(); vm.adoptPushedSettlement() }",
        "app/src/main/java/x/SkillsExchangeViewModel.kt": "fun declineOpportunity() { }",
      },
      expect: 1,
    },
    {
      name: "a removed composable is reported rather than silently skipped",
      files: { "app/src/main/java/x/ui/screens/Screen.kt": "fun Screen() { }" },
      // both composables missing (2) plus all six ViewModel entry points unreachable (6)
      expect: 8,
    },
  ];

  let failures = 0;
  for (const testCase of cases) {
    const dir = mkdtempSync(path.join(tmpdir(), "rendered-"));
    for (const [file, content] of Object.entries(testCase.files)) {
      mkdirSync(path.join(dir, file).replace(/\/[^/]+$/, ""), { recursive: true });
      writeFileSync(path.join(dir, file), content);
    }
    const found = check(dir).length;
    const ok = found === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${found})`);
  }
  if (failures > 0) {
    console.error(`check_rendered_not_just_declared selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_rendered_not_just_declared selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_rendered_not_just_declared: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    "Rendered-not-just-declared check passed: every composable this programme promised a screen for is " +
      "placed in a composition, and every offer action has a screen that can reach it."
  );
}

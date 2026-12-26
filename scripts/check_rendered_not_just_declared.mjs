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
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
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

  // GAP-008 AC5: every legal section defined in strings.xml must be RENDERED in the acceptance
  // dialog, and in the order the numbering claims.
  //
  // The dialog builds its sections from a hand-written list, so a `legal_title_*` added to
  // strings.xml alone is a policy the app never shows. That is not hypothetical: the age policy was
  // added to `strings.xml` in this round and would have been invisible until someone noticed the list
  // is separate from the resources. Worse, a section that IS listed but out of order makes the
  // numbering lie -- "6." appearing above "4." -- which reads as an editing error in a document the
  // user is legally accepting.
  const legalProblems = checkLegalSections(root);
  problems.push(...legalProblems);

  return problems;
}

/**
 * Every `legal_title_<name>` in `values/strings.xml` is rendered by `AccountComplianceDialog`, and the
 * rendered order matches the numbers in the copy.
 */
export function checkLegalSections(root = process.cwd()) {
  const problems = [];
  const dialogPath = `${root}/app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt`;
  const stringsPath = `${root}/app/src/main/res/values/strings.xml`;

  // A SYNTHETIC FIXTURE HAS NEITHER FILE, and that is not a finding. The selftest builds throwaway
  // trees containing only the sources a case is about; treating their absence as a problem made the
  // legal check crash the whole selftest the moment this function was wired into `check()`.
  //
  // The distinction is worth keeping sharp: a tree WITH the dialog but without the strings is a real
  // defect (the dialog renders R.string ids that would not exist), so that is still reported.
  const hasDialog = existsSync(dialogPath);
  const hasStrings = existsSync(stringsPath);
  if (!hasDialog && !hasStrings) return [];
  if (!hasDialog) {
    return ["AccountComplianceDialog.kt is missing — the acceptance dialog cannot be checked"];
  }

  let dialog;
  let strings;
  try {
    dialog = readFileSync(dialogPath, "utf8");
    strings = readFileSync(stringsPath, "utf8");
  } catch {
    return ["values/strings.xml is missing — the legal sections cannot be checked"];
  }

  // The sections, in the order the dialog renders them.
  const rendered = [...dialog.matchAll(/title = R\.string\.(legal_title_\w+)/g)].map((m) => m[1]);
  if (rendered.length === 0) {
    problems.push(
      "AccountComplianceDialog renders no legal_title_* section — the dialog's section list was " +
        "restructured and this check can no longer see it"
    );
    return problems;
  }

  const declared = [...strings.matchAll(/<string name="(legal_title_\w+)"/g)].map((m) => m[1]);
  for (const name of declared) {
    if (!rendered.includes(name)) {
      problems.push(
        `${name} is defined in strings.xml but never rendered by AccountComplianceDialog — a policy ` +
          `section the user is bound by and cannot read`
      );
    }
  }
  for (const name of rendered) {
    if (!declared.includes(name)) {
      problems.push(`${name} is rendered by AccountComplianceDialog but not defined in strings.xml`);
    }
  }

  // The numbering must ascend in render order. Extracted from the ENGLISH copy, which is the
  // instrument of the agreement; a locale may differ in wording but not in which section is which.
  const numbers = [];
  for (const name of rendered) {
    const body = strings.match(new RegExp(`<string name="${name}">([^<]*)<`))?.[1] ?? "";
    const n = body.match(/^(\d+)\./)?.[1];
    if (n === undefined) {
      problems.push(`${name} is rendered but its copy does not start with a section number`);
      continue;
    }
    numbers.push({ name, n: Number(n) });
  }
  for (let i = 1; i < numbers.length; i += 1) {
    if (numbers[i].n !== numbers[i - 1].n + 1) {
      problems.push(
        `the legal sections are numbered out of order where they are RENDERED: ` +
          `${numbers[i - 1].name} is "${numbers[i - 1].n}." and ${numbers[i].name} is "${numbers[i].n}.". ` +
          `The user reads these in order and accepts them as a numbered agreement.`
      );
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

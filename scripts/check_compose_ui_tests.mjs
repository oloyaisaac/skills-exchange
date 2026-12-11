#!/usr/bin/env node
/**
 * `TASKS.md` REM-058 described the UI-test position, and the description was badly wrong: it said
 * "essentially absent ... exactly one instrumented test and one screenshot test", while 33 composable
 * tests across 8 files were rendering real screens under Robolectric and asserting on nodes. A tracker
 * that understates the suite sends the next person to rewrite coverage that already exists; one that
 * overstates it hides a hole.
 *
 * Neither failure is detectable by reading. So this guard measures the two numbers REM-058 quotes and
 * fails when the prose and the tree disagree:
 *
 *   1. The count of test FILES that render a composable (`createComposeRule`), which the row states.
 *   2. Whether `app/src/main` uses `testTag` at all -- the row says it does not, and that absence is the
 *      real remaining gap: every assertion matches visible text, so a Swahili build's tests would fail on
 *      copy rather than on behaviour.
 *
 * When the second flips from 0 the row must be updated in the same change, because the moment a testTag
 * exists the note's "zero testTag" becomes the stale claim.
 *
 * Deliberately not a total-test counter: the suite is pinned by `check_suite_counts` and a second pin here
 * would be two places to update for one fact.
 */

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const TEST_ROOT = join(root, "app/src/test/java");
const MAIN_ROOT = join(root, "app/src/main/java");
const TASKS = join(root, "TASKS.md");

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith(".kt")) out.push(full);
  }
  return out;
}

const problems = [];

const composeTestFiles = walk(TEST_ROOT).filter((f) => readFileSync(f, "utf8").includes("createComposeRule"));
const mainFiles = walk(MAIN_ROOT);
const mainTestTags = mainFiles.reduce((sum, f) => {
  const matches = readFileSync(f, "utf8").match(/\.testTag\s*\(/g);
  return sum + (matches ? matches.length : 0);
}, 0);

const tasks = readFileSync(TASKS, "utf8");
const row = tasks.split("\n").find((line) => line.startsWith("| REM-058 |"));
if (!row) {
  problems.push("TASKS.md has no REM-058 row; this guard has nothing to compare against");
} else {
  // The row quotes "**N composable tests across M files**". Both halves must match reality.
  const match = row.match(/\*\*(\d+) composable tests across (\d+) files\*\*/);
  if (!match) {
    problems.push(
      "REM-058 no longer states the count as \"**N composable tests across M files**\", so this guard " +
        "cannot compare it. Either restore that phrasing or update this guard with the new one."
    );
  } else {
    const [, claimedTests, claimedFiles] = match;
    if (Number(claimedFiles) !== composeTestFiles.length) {
      problems.push(
        `REM-058 says ${claimedFiles} composable-test files; the tree has ${composeTestFiles.length}.`
      );
    }
    // The row names the files and their per-file counts; the total is what a reader plans against.
    const perFile = composeTestFiles.reduce(
      (sum, f) => sum + (readFileSync(f, "utf8").match(/@Test/g) || []).length,
      0
    );
    if (Number(claimedTests) !== perFile) {
      problems.push(
        `REM-058 says ${claimedTests} composable tests; the ${composeTestFiles.length} files declare ${perFile} @Test.`
      );
    }
  }

  const claimsNoTestTag = /zero `testTag` in `app\/src\/main`/.test(row);
  if (claimsNoTestTag && mainTestTags > 0) {
    problems.push(
      `REM-058 still says "zero \`testTag\` in \`app/src/main\`" but the source now uses ${mainTestTags}. ` +
        `That absence is the row's stated remaining gap; once it is false the note overstates the gap.`
    );
  }
  if (!claimsNoTestTag && mainTestTags === 0) {
    problems.push(
      `REM-058 no longer claims zero testTags, but app/src/main still has none. Either the note lost the ` +
        `fact that describes its own remaining gap, or a testTag was added and then removed.`
    );
  }
}

if (problems.length) {
  console.log(`check_compose_ui_tests: FAILED (${problems.length})`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}

console.log(
  `check_compose_ui_tests: OK (${composeTestFiles.length} composable-test files, ${mainTestTags} testTag ` +
    `uses in app/src/main; REM-058 states both correctly)`
);

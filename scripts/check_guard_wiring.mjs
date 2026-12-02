#!/usr/bin/env node
/**
 * AUDIT-R37: a guard that nothing runs is decoration.
 *
 * Both directions of this have already gone wrong in this repository, and both were found by hand:
 *
 *   1. `functions/src/runtime.ts` cited `scripts/check_function_runtime.mjs` as the thing that "fails
 *      the build" — and the file did not exist. The policy it described was enforced by nothing, and
 *      the comment read as though it were.
 *   2. A guard can be *written* and never invoked. `scripts/` is a flat directory, so a new check that
 *      nobody adds to `ci.yml` looks exactly like one that is wired up: it passes locally when you
 *      remember to run it, and the pipeline never does.
 *
 * This guard closes both:
 *
 *   - every `scripts/check_*.mjs` and `scripts/secret_scan.mjs` must be invoked by a workflow;
 *   - every workflow script reference must resolve to a file that exists.
 *
 * It deliberately reads the *workflows*, not a list: a guard added to `ci.yml` is wired, and a guard
 * referenced from a doc-only mention is not.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const WORKFLOWS = [".github/workflows/ci.yml", ".github/workflows/android.yml", ".github/workflows/deploy.yml"];

const errors = [];

/**
 * Every script in `scripts/` that GATES a build, relative to the repo root.
 *
 * The original test was `/^check_.*\.mjs$/ || secret_scan.mjs`, which is a naming convention, not a
 * property. `report_dependencies.mjs` breaks it: it is the supply-chain gate that fails the build on
 * a production GPL/AGPL/SSPL dependency or a missing licence, and its name simply does not start
 * with `check_`. Deleting its `ci.yml` line left this guard green — the gate could have been
 * removed from CI silently, which is the exact failure mode this file exists to prevent.
 *
 * Admitted by demonstrated behaviour rather than by name: a script qualifies if it can exit non-zero
 * (it calls `process.exit(1)`). That keeps the naming convention for the ordinary
 * guards and stops a real gate falling through the gap.
 */
function guardScripts() {
  const found = [];
  for (const file of readdirSync(join(root, "scripts"))) {
    if (!file.endsWith(".mjs")) continue;
    if (/^check_.*\.mjs$/.test(file) || file === "secret_scan.mjs") {
      found.push(`scripts/${file}`);
      continue;
    }
    // Not a `check_` script by name — include it only if it actually gates something.
    let source;
    try {
      source = readFileSync(join(root, "scripts", file), "utf8");
    } catch {
      continue;
    }
    // `process.exit(1)` is the property that matters — the script can fail a build. Testing for the
    // selftest flag here would be wrong twice over: it is not the property, and writing that literal
    // into this file makes `check_onboarding_docs` count this file as having a selftest it lacks.
    if (source.includes("process.exit(1)")) {
      found.push(`scripts/${file}`);
    }
  }
  return found.sort();
}

let workflowText = "";
for (const workflow of WORKFLOWS) {
  if (!existsSync(join(root, workflow))) {
    errors.push(`${workflow} is missing`);
    continue;
  }
  workflowText += readFileSync(join(root, workflow), "utf8") + "\n";
}

if (workflowText !== "") {
  // Direction 1: every guard is run by some workflow.
  const guards = guardScripts();
  if (guards.length === 0) {
    errors.push("scripts/ holds no guard scripts -- the guard would pass vacuously");
  }
  for (const guard of guards) {
    const name = guard.split("/").pop();
    // Match the basename as a whole token so `check_suite_counts.mjs` cannot satisfy
    // `check_suite_counts_extra.mjs`.
    const invoked = new RegExp(`(^|[\\s/"'])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.-])`, "m");
    if (!invoked.test(workflowText)) {
      errors.push(
        `${guard} exists but no workflow invokes it. A check the pipeline never runs is a suggestion, ` +
          `and it looks identical to one that is wired up.`
      );
    }
  }

  // Direction 2: every workflow script reference resolves.
  const referenced = new Set();
  for (const match of workflowText.matchAll(/node\s+((?:scripts|rules-test)\/[\w.-]+\.mjs)/g)) {
    referenced.add(match[1]);
  }
  if (referenced.size === 0) {
    errors.push("no script references found in the workflows -- the guard would pass vacuously");
  }
  for (const reference of [...referenced].sort()) {
    if (!existsSync(join(root, reference))) {
      errors.push(
        `${reference} is invoked by a workflow but does not exist. A missing check either fails the ` +
          `job for the wrong reason or is silently skipped -- either way the policy is not enforced.`
      );
    }
  }
}

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_guard_wiring: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log(
  `check_guard_wiring: OK (${guardScripts().length} guard scripts, all invoked by a workflow; every workflow script reference exists)`
);

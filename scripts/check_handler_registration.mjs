#!/usr/bin/env node
// check_handler_registration.mjs — REM-084
//
// ## What this catches
//
// A handler test that calls `callable.something(...)` where `something` is never added to the
// `callable` object. The test file imports the real callable and reads correctly; the call throws
// `callable.something is not a function` at runtime, on the emulator, in CI.
//
// This is not hypothetical. It happened on this branch: a test for `getSosQueue` was written, the
// import was added, a test-count check confirmed the count had gone up by one -- and the test could
// never run. The registry is a SEPARATE list from the imports (`sosDispatch: ft.wrap(getSosDispatchStatus)`
// rather than the name the test used), so an insertion anchored on the wrong line matched nothing and
// looked exactly like one that worked.
//
// The general failure mode is "an edit that applies to nothing is indistinguishable from an edit that
// worked". It hit three times on one branch -- twice on audit call sites, then here -- and each time the
// thing that caught it was a check on the RESULT (the guard, the emulator), never a re-read of the diff.
//
// ## Why the count check did not catch it
//
// `check_suite_counts` asserts that N tests exist. It cannot assert that a test can execute. A test that
// throws on its first line still counts. This guard is the missing half: every callable a test invokes
// must be registered, so a test that cannot run fails on a laptop instead of in CI.
//
// ## Scope
//
// Deliberately narrow: it reads the one test file, extracts `callable.<name>(` uses and the keys of the
// `callable` object, and reports any use with no key. It does not try to prove the registered value is
// the right handler -- the emulator does that. This only closes the gap where the test does not compile
// against its subject at all.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const TEST_FILE = "functions/test/handlers.emulator.mjs";

const source = readFileSync(join(root, TEST_FILE), "utf8");

/** The `callable` object literal, found by balancing braces so its `ft.wrap(...)` calls are skipped. */
function callableObject() {
  const start = source.indexOf("const callable = {");
  if (start === -1) return null;
  const open = source.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  return null;
}

const errors = [];

const object = callableObject();
if (!object) {
  errors.push(`could not find the \`callable\` registry in ${TEST_FILE} -- the guard would pass vacuously`);
} else {
  // Keys only at the registry's own depth. Matching every `\w+:` would also pick up object literals
  // inside a handler argument, which is how a guard starts certifying things it never looked at.
  const registered = new Set([...object.matchAll(/^\s{2}(\w+):\s/gm)].map((match) => match[1]));

  const used = new Map();
  for (const match of source.matchAll(/callable\.(\w+)\s*\(/g)) {
    const line = source.slice(0, match.index).split("\n").length;
    if (!used.has(match[1])) used.set(match[1], line);
  }

  for (const [name, line] of used) {
    if (registered.has(name)) continue;
    errors.push(
      `${TEST_FILE}:${line} calls \`callable.${name}(...)\`, but the \`callable\` object has no ` +
        `\`${name}\` key. The test cannot run -- it throws "callable.${name} is not a function" the ` +
        `first time it executes, which counts as a test that exists and fails as a test that works. ` +
        `Register it (e.g. \`${name}: ft.wrap(${name})\`) or fix the name.`
    );
  }

  // The reverse direction: a registration no test ever uses is not an error, but it is worth knowing
  // when a registry grows a name nothing exercises. Reported only in verbose mode so the guard does not
  // become something to argue with.
  if (process.argv.includes("--verbose")) {
    for (const name of registered) {
      if (!used.has(name)) console.log(`  note: \`${name}\` is registered but never called by a test`);
    }
  }

  if (errors.length === 0) {
    console.log(
      `Handler registration check passed: all ${used.size} callables invoked by ${TEST_FILE} are ` +
        `registered (${registered.size} entries in the registry). A test that cannot reach its subject ` +
        `fails here rather than on the emulator.`
    );
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_handler_registration: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

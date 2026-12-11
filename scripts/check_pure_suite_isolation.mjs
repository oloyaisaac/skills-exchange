#!/usr/bin/env node
/**
 * No file in the PURE-CORE suite may load the backend entry point.
 *
 * `npm run test:coverage` measures `test/*.test.mjs` against a 90% line floor with
 * `--test-coverage-include` scoped to `lib/**`. That denominator is the whole compiled tree *as loaded*.
 * A pure-core test that touches `lib/index.js` — directly, or through the
 * `loadBackendWithFakeFirestore()` helper, which imports it to give a test the assembled callable —
 * pulls the entry point's entire import graph into the measurement at whatever coverage the other
 * tests happen to give it. The result is not a failing test: every test passes, and the coverage
 * step alone goes red on a number nobody changed on purpose.
 *
 * That is not hypothetical, and it is why this guard exists rather than a comment:
 *
 *   - PR #175: 97.47% -> 60.43% with no test failing. `ci.yml` records the incident at R15c-5 and
 *     the callables suite exists because of it.
 *   - REM-086, months later, reproduced it exactly: four sweep tests were added to
 *     `test/retention.test.mjs` because they "belonged with the retention tests", 1468/1468 passed,
 *     and `Backend build and tests` failed on 66.67% line coverage. The split held for three
 *     commits and then a reasonable-looking edit undid it.
 *
 * A rule written in a workflow comment did not survive contact with a plausible edit twice, so it is
 * checked here. The fix when this fires is almost always to move the test to
 * `test/callables/*.test.mjs`, which is a gate of its own with its own pinned count.
 *
 * Honest about its scope: this is a static scan for the two ways the entry point gets loaded. A test
 * could reach it through a helper in a file this does not follow, and it does not measure coverage.
 * It catches the mistake that actually happened, twice.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PURE_DIR = "functions/test";
const CALLABLES_DIR = "functions/test/callables";

/**
 * Remove comments, so a comment MENTIONING the helper is not reported as a call to it.
 *
 * Necessary here for a specific reason: the moved file's header explains why it lives in
 * `test/callables/`, naming `loadBackendWithFakeFirestore` and `lib/index.js` in prose. A naive scan
 * would flag the explanation as the offence, and `check_test_imports.mjs` hit exactly this and had
 * to solve it the same way.
 */
export function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/** The ways a test reaches the compiled entry point. Each is a name, then why it matters. */
const FORBIDDEN = [
  { pattern: /loadBackendWithFakeFirestore\s*\(/, what: "loadBackendWithFakeFirestore()" },
  { pattern: /lib\/index\.js/, what: "lib/index.js" },
  { pattern: /from\s+["']\.\.?\/(\.\.\/)?lib\/index["']/, what: "an import of lib/index" },
];

/**
 * Problems in one file's source, given whether it is in the pure-core suite.
 *
 * Split out so the self-test can drive it directly rather than only through the filesystem — a
 * guard whose logic is only reachable through `readdirSync` can only be tested by breaking the tree.
 */
export function checkSource(source, { pure }) {
  if (!pure) return [];
  const code = stripComments(source);
  const problems = [];
  for (const { pattern, what } of FORBIDDEN) {
    if (pattern.test(code)) {
      problems.push(`loads the backend entry point via ${what}`);
    }
  }
  return problems;
}

/** Every offending file, with what it does. */
export function check() {
  const problems = [];
  const files = readdirSync(PURE_DIR).filter((name) => name.endsWith(".test.mjs"));
  if (files.length === 0) {
    // A silent pass on an empty directory is the failure mode this whole repository keeps finding:
    // "at most one X" is satisfied by zero X. If the pure suite vanished, say so.
    problems.push(`${PURE_DIR} contains no *.test.mjs files -- the scan would pass vacuously`);
  }
  for (const name of files) {
    const source = readFileSync(join(PURE_DIR, name), "utf8");
    for (const problem of checkSource(source, { pure: true })) {
      problems.push(
        `${PURE_DIR}/${name} ${problem}. This file is measured by \`npm run test:coverage\` against a ` +
          `90% line floor, and importing the entry point drags its whole import graph into the ` +
          `denominator (ci.yml R15c-5; PR #175 and REM-086 both went red this way with every test ` +
          `passing). Move it to ${CALLABLES_DIR}/, which is a gate of its own.`
      );
    }
  }
  return problems;
}

function selftest() {
  const cases = [
    { name: "calls the fake-firestore harness", src: 'const { lib } = await loadBackendWithFakeFirestore(fake);', expect: 1 },
    { name: "imports the compiled entry point", src: 'import "../lib/index.js";', expect: 1 },
    { name: "dynamic-imports support (fine)", src: 'await import("./support/fakeFirestore.mjs");', expect: 0 },
    { name: "imports a pure module (fine)", src: 'import { planSweep } from "../lib/retention.js";', expect: 0 },
    { name: "names the helper in a comment (fine)", src: "// test calls loadBackendWithFakeFirestore(fake)\n", expect: 0 },
    { name: "names lib/index.js in a block comment (fine)", src: "/* this drives lib/index.js */\n", expect: 0 },
    {
      name: "a moved test would still be caught if it came back",
      src: 'import test from "node:test";\nconst { lib } = await loadBackendWithFakeFirestore(fake);\n',
      expect: 1,
    },
  ];
  let failures = 0;
  for (const testCase of cases) {
    const got = checkSource(testCase.src, { pure: true }).length;
    const ok = got === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${got})`);
  }
  // The scope rule itself: the same source in the callables suite is allowed, because that suite is
  // what the entry point is FOR.
  const allowed = checkSource('await loadBackendWithFakeFirestore(fake);', { pure: false }).length;
  const allowedOk = allowed === 0;
  if (!allowedOk) failures += 1;
  console.log(`  ${allowedOk ? "ok  " : "FAIL"} the same call in test/callables/ is allowed (expected 0, got ${allowed})`);

  if (failures > 0) {
    console.error(`check_pure_suite_isolation selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_pure_suite_isolation selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_pure_suite_isolation: ${problems.length} pure-core file(s) load the entry point`);
    process.exit(1);
  }
  const count = readdirSync(PURE_DIR).filter((name) => name.endsWith(".test.mjs")).length;
  console.log(
    `Pure-suite isolation check passed: ${count} pure-core test files, none loading the backend entry ` +
      `point. The coverage floor measures what the pure suite loads, so one entry-point import there ` +
      `trades a green suite for a red coverage step (ci.yml R15c-5).`
  );
}

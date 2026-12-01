#!/usr/bin/env node
/**
 * AUDIT-R25: a pinned test count must match the tests that exist.
 *
 * Two emulator jobs pin an exact pass count (`grep -qx "# pass 42"`). That is a deliberate tripwire:
 * `# fail 0` alone is also what a suite that ran NOTHING prints, so without a count a discovery break
 * (renamed file, moved directory, broken import) reports green while asserting nothing.
 *
 * The tripwire has a cost: adding a test means editing the workflow. Left unmanaged, that turns into
 * either a mysterious red job or -- worse -- someone deleting the count line to unblock themselves,
 * which removes the protection entirely. This guard makes the coupling explicit and visible in the
 * documentation job, with a message that says exactly what to change.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const errors = [];

function read(rel) {
  try {
    return readFileSync(join(root, rel), "utf8");
  } catch {
    errors.push(`${rel} is missing`);
    return "";
  }
}

/**
 * Suites whose pass count CI pins. `testPattern` counts declarations in the source; `ciPattern`
 * finds the pinned number in the workflow. Keeping both explicit means a mismatch names the file.
 */
const SUITES = [
  {
    name: "Firestore rules (emulator)",
    source: "rules-test/firestore.rules.test.mjs",
    testPattern: /^\s*test\(/gm,
    ciPattern: /grep -qx "# pass (\d+)" "\$RUNNER_TEMP\/rules\.log"/,
  },
  {
    name: "Backend handlers (emulator)",
    source: "functions/test/handlers.emulator.mjs",
    testPattern: /^\s*test\(/gm,
    ciPattern: /grep -qx "# pass (\d+)" "\$RUNNER_TEMP\/handlers\.log"/,
  },
  {
    // The unit suite is spread over many files, so it is counted as a directory. CI currently only
    // asserts `fail 0` and that the three runs AGREE with each other -- which three runs of an empty
    // suite also satisfy. 403 declarations == 403 executed, so a static count is exact here.
    name: "Backend unit (node:test)",
    dir: "functions/test",
    filePattern: /\.test\.mjs$/,
    testPattern: /^\s*test\(/gm,
    // The workflow pins the count inside a `for run in 1 2 3` loop, so the filename carries `$run`.
    ciPattern: /grep -qx "# pass (\d+)" "\/tmp\/unit-run-\$run\.log"/,
  },
];

/** Count test declarations for a suite, whether it is one file or a directory of them. */
function countTests(suite) {
  if (suite.source) {
    const source = readFileSync(join(root, suite.source), "utf8");
    return (source.match(suite.testPattern) ?? []).length;
  }
  let total = 0;
  for (const file of readdirSync(join(root, suite.dir))) {
    if (!suite.filePattern.test(file)) continue;
    const source = readFileSync(join(root, suite.dir, file), "utf8");
    total += (source.match(suite.testPattern) ?? []).length;
  }
  return total;
}

const workflow = read(".github/workflows/ci.yml");

if (workflow !== "") {
  for (const suite of SUITES) {
    const where = suite.source ?? suite.dir;
    // A single-file suite must exist; a directory suite is counted from its contents.
    if (suite.source) {
      const source = read(suite.source);
      if (source === "") continue;
    }

    const actual = countTests(suite);
    if (actual === 0) {
      errors.push(`${where}: no test declarations matched -- the guard would pass vacuously`);
      continue;
    }

    const pinned = suite.ciPattern.exec(workflow);
    if (!pinned) {
      errors.push(
        `ci.yml no longer pins a pass count for "${suite.name}". \`# fail 0\` alone is also what a ` +
          `suite that ran nothing prints; restore the \`grep -qx "# pass ${actual}"\` tripwire.`
      );
      continue;
    }

    const pinnedCount = Number(pinned[1]);
    if (pinnedCount !== actual) {
      errors.push(
        `"${suite.name}": ci.yml pins # pass ${pinnedCount} but ${where} declares ${actual} ` +
          `test(s). Update the pinned number in .github/workflows/ci.yml to ${actual}.`
      );
    }
  }
}

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_suite_counts: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

const summary = SUITES.map((s) => `${countTests(s)} ${s.name}`).join(", ");
console.log(`check_suite_counts: OK (pinned counts match: ${summary})`);

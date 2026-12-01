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
import { readFileSync } from "node:fs";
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
];

const workflow = read(".github/workflows/ci.yml");

if (workflow !== "") {
  for (const suite of SUITES) {
    const source = read(suite.source);
    if (source === "") continue;

    const actual = (source.match(suite.testPattern) ?? []).length;
    if (actual === 0) {
      errors.push(`${suite.source}: no test declarations matched -- the guard would pass vacuously`);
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
        `"${suite.name}": ci.yml pins # pass ${pinnedCount} but ${suite.source} declares ${actual} ` +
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

const summary = SUITES.map((s) => {
  const source = readFileSync(join(root, s.source), "utf8");
  return `${(source.match(s.testPattern) ?? []).length} ${s.name}`;
}).join(", ");
console.log(`check_suite_counts: OK (pinned counts match: ${summary})`);

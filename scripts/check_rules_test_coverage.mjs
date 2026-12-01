#!/usr/bin/env node
/**
 * AUDIT-R35: a rule that no test exercises is a rule nobody has verified.
 *
 * `firestore.rules` declares 37 collections. Four of them carried real access rules and appeared
 * NOWHERE in `rules-test/firestore.rules.test.mjs`:
 *
 *   - `disputes`      -- read scoped to the two parties and admins; create bound to `reportedBy`
 *   - `momo_payouts`  -- read scoped to the paid worker and admins; delete refused outright
 *   - `refunds`       -- admin-read, never client-written
 *   - `admin_audit`   -- admin-read, never client-written
 *
 * The rules suite reported green throughout, because it never asked about them. The emulator can
 * only prove what it is told to prove, so an untested rule and a missing rule look identical from
 * the outside.
 *
 * This guard requires every collection that has a `match` block in the rules to be named somewhere
 * in the rules test. Naming is the floor, not the ceiling -- a mention is what makes a human write
 * an assertion next to it. Mentions are found in the whole file, including the seeded fixtures and
 * loop arrays, so a collection covered by a table-driven test counts.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = "firestore.rules";
const TESTS = "rules-test/firestore.rules.test.mjs";

/**
 * Path segments that are structure, not collections: the root wildcard and the per-job messages
 * subcollection parent. Listed explicitly so the exemption is reviewed rather than discovered.
 */
const STRUCTURAL = new Set(["databases", "documents", "jobs"]);

const errors = [];

function read(relative) {
  try {
    return readFileSync(join(root, relative), "utf8");
  } catch {
    errors.push(`${relative} is missing`);
    return "";
  }
}

const rules = read(RULES);
const tests = read(TESTS);

if (rules !== "" && tests !== "") {
  const declared = new Set();
  for (const match of rules.matchAll(/match\s+\/([A-Za-z_][A-Za-z0-9_]*)\s*\//g)) {
    declared.add(match[1]);
  }

  if (declared.size === 0) {
    errors.push(`${RULES}: no collections found -- the guard would pass vacuously`);
  }

  for (const collection of [...declared].sort()) {
    if (STRUCTURAL.has(collection)) continue;
    // A collection counts as covered when its name appears as a quoted literal in the test file.
    if (!tests.includes(`"${collection}"`) && !tests.includes(`'${collection}'`)) {
      errors.push(
        `${RULES} declares \`${collection}\` but ${TESTS} never names it. The rules suite can only ` +
          `prove what it exercises; an unexercised rule and a missing rule look the same from here.`
      );
    }
  }
}

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_rules_test_coverage: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log(
  "check_rules_test_coverage: OK (every collection in firestore.rules, except structural paths, is named by the rules test)"
);

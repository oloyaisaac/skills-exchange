#!/usr/bin/env node
/**
 * R12: a choice called "Scheduled" must be backed by a moment, and confirmed as one.
 *
 * The request sheet offers three urgencies — "Today", "This Week", "Scheduled" — and step 2 owns the
 * date and time pickers. Step 2's continue condition was `2 -> true`, so a request could announce
 * itself as scheduled while carrying no moment at all. The confirmation step then rendered
 *
 *     ReviewRow("Scheduled", if (scheduledAt > 0) "yes" else "as soon as possible")
 *
 * so a user who had picked a specific day and time confirmed the sentence "yes" and could not check
 * it. Nothing downstream renders `scheduledAt` either: it is written to Room, mirrored to Firestore,
 * and read by no client surface and no backend function. There is no later point at which a wrong
 * day could be noticed.
 *
 * Two properties, both mechanical:
 *
 *   1. The confirm row must describe the moment rather than reduce it to a boolean.
 *   2. The step that owns the pickers must require a moment when the urgency is "Scheduled".
 *
 * Usage: node scripts/check_schedule_promise.mjs [--selftest]
 */
import fs from "node:fs";

const DRAWER = "app/src/main/java/com/example/ui/components/QuickRequestDrawer.kt";

/**
 * @param {string} source QuickRequestDrawer.kt
 * @returns {string[]} problems
 */
export function audit(source) {
  const problems = [];

  // 1. The boolean confirm row is the defect.
  if (/ReviewRow\(\s*"Scheduled"\s*,\s*if\s*\(\s*scheduledAt\s*>\s*0\s*\)/.test(source)) {
    problems.push(
      'the confirmation reduces the chosen time to a boolean ("yes"), so the user cannot check the ' +
        "day they picked before posting"
    );
  }

  // 2. It must instead render something derived from the moment.
  if (!/ReviewRow\(\s*"Scheduled"\s*,\s*scheduledDisplay\s*\)/.test(source)) {
    problems.push("the confirmation no longer renders a formatted scheduled moment");
  }

  // 3. The step that owns the pickers must not accept everything.
  const step2 = /2\s*->\s*([^\n]+)/.exec(source);
  if (step2 !== null) {
    const condition = step2[1].trim();
    if (/^true\b/.test(condition)) {
      problems.push(
        'step 2 (the date and time step) accepts any input, so "Scheduled" can be chosen with no ' +
          "moment behind it"
      );
    } else if (!/urgency/.test(condition) || !/scheduledAt/.test(condition)) {
      problems.push("step 2 no longer ties the Scheduled urgency to a chosen moment");
    }
  }

  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  const fixed = `
    val canContinue = when (step) {
        1 -> title.isNotBlank()
        2 -> urgency != "Scheduled" || scheduledAt > 0
        else -> true
    }
    ReviewRow("Scheduled", scheduledDisplay)
  `;
  eq("the fixed sheet passes", audit(fixed).length, 0);

  const booleanRow = `
    val canContinue = when (step) {
        2 -> urgency != "Scheduled" || scheduledAt > 0
    }
    ReviewRow("Scheduled", if (scheduledAt > 0) "yes" else "as soon as possible")
  `;
  eq("a boolean confirm row is caught", audit(booleanRow).some((p) => p.includes("boolean")), true);

  const permissive = `
    val canContinue = when (step) {
        1 -> title.isNotBlank()
        2 -> true
        else -> true
    }
    ReviewRow("Scheduled", scheduledDisplay)
  `;
  eq(
    "a permissive step 2 is caught",
    audit(permissive).some((p) => p.includes("accepts any input")),
    true
  );

  const unrelated = `
    val canContinue = when (step) {
        2 -> streetAddress.isNotBlank()
    }
    ReviewRow("Scheduled", scheduledDisplay)
  `;
  eq(
    "a step 2 that dropped the urgency condition is caught",
    audit(unrelated).some((p) => p.includes("Scheduled urgency")),
    true
  );

  const noRow = `
    val canContinue = when (step) {
        2 -> urgency != "Scheduled" || scheduledAt > 0
    }
  `;
  eq("a missing confirm row is caught", audit(noRow).some((p) => p.includes("no longer renders")), true);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_schedule_promise --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log("check_schedule_promise --selftest: OK (fixed, boolean row, permissive step, dropped urgency, no row)");
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else if (!fs.existsSync(DRAWER)) {
  console.error(`check_schedule_promise: ${DRAWER} is missing`);
  process.exit(1);
} else {
  const problems = audit(fs.readFileSync(DRAWER, "utf8"));
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`\ncheck_schedule_promise: ${problems.length} problem(s) with the scheduled-time promise`);
    process.exit(1);
  }
  console.log(
    'check_schedule_promise: OK ("Scheduled" requires a moment, and the confirmation shows it)'
  );
}

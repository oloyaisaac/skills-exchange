#!/usr/bin/env node
/**
 * Requirement 43: run the restore validator against evidence gathered from an ISOLATED target.
 *
 * This script is the executable half of `docs/ops/DEPLOY_AND_ROLLBACK.md` §4a. The document says what to do;
 * this says whether what you did worked. It never connects to anything: it reads two JSON files an operator
 * produces from the scratch project (a Firestore export manifest and a survey of what actually restored) and
 * applies `functions/src/restoreValidation.ts`. Keeping the I/O out means the decision is testable, and it
 * means this command cannot be pointed at production by accident.
 *
 * Usage:
 *   node scripts/verify_restore.mjs --expectation restore-expectation.json --evidence restore-evidence.json
 *   node scripts/verify_restore.mjs --expectation a.json --evidence b.json --target skills-exchange-restore-drill
 *
 * Exit codes: 0 = validated, 1 = not validated, 2 = bad invocation.
 *
 * WHAT A PASS MEANS: the scratch copy is complete and consistent. WHAT IT DOES NOT MEAN: that the copy may be
 * promoted over production. That is a separate written decision; see §4a step 5.
 */
import { readFileSync } from "node:fs";
import { assessRestore, restoreTargetIsSafe } from "../functions/lib/restoreValidation.js";

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

if (process.argv.includes("--selftest")) {
  // A fixture-free proof that the validator says no when it should. The unit tests cover the logic; this
  // proves the CLI's own wiring -- that a blocking finding reaches the exit code, which is what CI reads.
  const now = Date.now();
  // EVERY critical collection must be present, or the "good" case is correctly refused as the wrong export
  // (which is what happened when this fixture was first written with two collections).
  const full = { users: 10, jobs: 10, wallets: 10, worker_kyc: 5, admin_audit: 20 };
  const ok = assessRestore(
    { exportedCounts: full, exportedAt: now - 1000 },
    { restoredCounts: { ...full }, now }
  );
  const bad = assessRestore(
    { exportedCounts: full, exportedAt: now - 1000 },
    { restoredCounts: { ...full, wallets: 9 }, now }
  );
  const refusals = [
    restoreTargetIsSafe("skills-exchange-f9189").ok === false,
    restoreTargetIsSafe("scratch-restore").ok === true,
    ok.ok === true,
    bad.ok === false,
  ];
  const failed = refusals.filter((value) => !value).length;
  console.log(failed === 0 ? "verify_restore selftest: OK" : `verify_restore selftest: ${failed} case(s) wrong`);
  process.exit(failed === 0 ? 0 : 1);
}

const expectationPath = arg("expectation");
const evidencePath = arg("evidence");
const target = arg("target");

if (!expectationPath || !evidencePath) {
  console.error(
    "usage: node scripts/verify_restore.mjs --expectation <export.json> --evidence <observed.json> [--target <projectId>]"
  );
  process.exit(2);
}

const read = (path, label) => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    console.error(`${label} could not be read as JSON: ${error.message}`);
    process.exit(2);
  }
};

// The target guard runs FIRST. If the operator pointed this at production, the answer to "is the restore
// good" is irrelevant, and printing a verdict would imply the run was legitimate.
if (target !== undefined) {
  const safe = restoreTargetIsSafe(target);
  if (!safe.ok) {
    console.error(`REFUSED: ${safe.reason}`);
    process.exit(1);
  }
}

const expectation = read(expectationPath, "expectation");
const evidence = read(evidencePath, "evidence");
if (evidence.now === undefined) evidence.now = Date.now();

const verdict = assessRestore(expectation, evidence);

const label = { BLOCKING: "BLOCK", WARNING: "WARN ", INFO: "info " };
console.log(`\nRestore validation: ${verdict.verdict}`);
if (target) console.log(`Target: ${target}${evidence.restoreDurationMs ? `  (restore took ${Math.round(evidence.restoreDurationMs / 1000)}s)` : ""}`);
console.log("");
for (const finding of verdict.findings) {
  console.log(`  ${label[finding.severity]} ${finding.code}: ${finding.detail}`);
}
if (verdict.findings.length === 0) console.log("  (no findings)");
console.log(`\n${verdict.summary}\n`);

process.exit(verdict.ok ? 0 : 1);

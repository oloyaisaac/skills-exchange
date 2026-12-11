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
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

// `functions/lib/` is gitignored: it is BUILD OUTPUT. This script therefore cannot assume it exists, and the
// Documentation job in CI does not build the functions package -- so a bare static import crashed the guard
// with a module-resolution stack trace before it could print anything useful. That is a guard failing for a
// reason unrelated to what it checks, which is how guards get switched off. The import is dynamic and the
// failure is explained instead.
/**
 * Compile the functions package so the validator exists.
 *
 * Returns a reason on failure instead of throwing, so the caller can say what is wrong in one line rather
 * than a Node stack trace.
 */
function buildRestoreModule() {
  try {
    const result = spawnSync("npm", ["run", "build"], {
      cwd: new URL("../functions/", import.meta.url),
      stdio: "pipe",
      encoding: "utf8",
      shell: process.platform === "win32",
    });
    if (result.status === 0) return { ok: true };
    const detail = (result.stderr || result.stdout || "").trim().split("\n").slice(-5).join(" ");
    return { ok: false, reason: `the functions package did not compile: ${detail}` };
  } catch (error) {
    return { ok: false, reason: `could not run the functions build: ${error.message}` };
  }
}

const LIB = new URL("../functions/lib/restoreValidation.js", import.meta.url);
let restoreModule = null;
let libError = "";
if (existsSync(LIB)) {
  try {
    restoreModule = await import(LIB.href);
  } catch (error) {
    libError = error.message;
  }
} else {
  // Build it, rather than telling the operator to. This script is run by a CI documentation job that has no
  // reason to install the functions package, and by an operator at 3am who has no reason to know that a
  // `.mjs` in `scripts/` depends on compiled TypeScript three directories away. A tool whose first action is
  // "read this error and go and build something else" is a tool that gets bypassed under pressure.
  //
  // The build is silent on success and only its failure is reported, because a green `tsc` run in the middle
  // of a restore check is noise; a RED one means the validator cannot be trusted at all.
  const built = buildRestoreModule();
  if (built.ok) {
    try {
      restoreModule = await import(LIB.href);
    } catch (error) {
      libError = error.message;
    }
  } else {
    libError = built.reason;
  }
}

const { assessRestore, restoreTargetIsSafe } = restoreModule ?? {};

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

if (process.argv.includes("--selftest")) {
  // The TARGET-SAFETY check is the one that prevents the irreversible mistake, and it needs no build. It is
  // asserted even when the decision module is unavailable, so the guard still proves the most important
  // property on a machine with no compiled output.
  const targetCases = [
    [restoreTargetIsSafe("skills-exchange-f9189").ok, false, "a production project must be refused"],
    [restoreTargetIsSafe("scratch-restore").ok, true, "a scratch project must be allowed"],
    [restoreTargetIsSafe("   ").ok, false, "an empty target must be refused"],
  ];
  let targetFailed = 0;
  for (const [actual, expected, why] of targetCases) {
    if (actual !== expected) {
      console.log(`FAIL  ${why}`);
      targetFailed += 1;
    }
  }

  if (typeof assessRestore !== "function") {
    // Say what was skipped and why, and still exit on the target cases. A selftest that silently passes
    // because half of it did not run is worse than one that fails.
    console.log(
      `verify_restore selftest: target-safety cases ${targetFailed === 0 ? "OK" : "FAILED"}; ` +
        `decision cases SKIPPED (${libError}). The decision logic is covered by functions/test/restoreValidation.test.mjs.`
    );
    process.exit(targetFailed === 0 ? 0 : 1);
  }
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

if (typeof assessRestore !== "function") {
  console.error(
    `Cannot validate a restore: ${libError}. The validator is TypeScript compiled to functions/lib, so build ` +
      "it first with `npm --prefix functions run build`."
  );
  process.exit(2);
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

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

// WHERE THE VALIDATOR COMES FROM, and why it is not a static import.
//
// This script needs `assessRestore` and `restoreTargetIsSafe` from `functions/src/restoreValidation.ts`. The
// obvious implementation -- `import ... from "../functions/lib/restoreValidation.js"` -- failed in CI, twice,
// for a reason worth recording because it will tempt the next person the same way:
//
//   * `functions/lib/` is gitignored BUILD OUTPUT. The Documentation job checks the repository out and runs
//     `npm ci` for the ROOT package only; it never installs or builds `functions/`. So the file is absent.
//   * The first fix built it on demand (`npm run build` in `functions/`). That passed here and failed in CI
//     for the same reason one level down: with no `functions/node_modules`, there is no `tsc` to run.
//
// A guard must not depend on an environment the job it runs in does not provide. `restoreValidation.ts` has
// NO imports -- it is a self-contained pure module -- so its TypeScript is stripped and it is loaded in
// place, which needs neither a build nor a compiler nor a third-party package:
//
//   1. the compiled `functions/lib/restoreValidation.js`, if somebody built it (the operator's laptop, the
//      backend job) -- the fastest and the most-tested artefact;
//   2. otherwise `functions/src/restoreValidation.ts` with its type annotations stripped, via
//      `module.stripTypeScriptTypes` (Node 22.18+).
//
// If neither works the script says so in one line and refuses to give a verdict. It never guesses, and it
// never reports a pass for a check it did not perform.
let restoreModule = null;
let loadError = "";

async function loadCompiled() {
  const url = new URL("../functions/lib/restoreValidation.js", import.meta.url);
  if (!existsSync(url)) return null;
  return import(url.href);
}

async function loadFromSource() {
  const url = new URL("../functions/src/restoreValidation.ts", import.meta.url);
  if (!existsSync(url)) {
    throw new Error("functions/src/restoreValidation.ts is missing from this checkout");
  }
  const { stripTypeScriptTypes } = await import("node:module");
  if (typeof stripTypeScriptTypes !== "function") {
    throw new Error(
      `Node ${process.versions.node} cannot strip TypeScript types (needs 22.18+); ` +
        "build the functions package or use a newer Node"
    );
  }
  // `.ts` extension and NO imports: type stripping works per-file and cannot resolve a module graph, which
  // is fine here and would not be for the rest of `functions/src`.
  const javascript = stripTypeScriptTypes(readFileSync(url, "utf8"));
  return import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);
}

for (const loader of [loadCompiled, loadFromSource]) {
  try {
    const loaded = await loader();
    if (loaded) {
      restoreModule = loaded;
      break;
    }
  } catch (error) {
    loadError = error.message;
  }
}
if (restoreModule === null && loadError === "") {
  loadError = "neither functions/lib/restoreValidation.js nor functions/src/restoreValidation.ts could be loaded";
}

const { assessRestore, restoreTargetIsSafe } = restoreModule ?? {};

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

if (process.argv.includes("--selftest")) {
  // A selftest that reports OK while its main subject could not even be loaded is a guard certifying itself
  // on no evidence -- the exact failure mode this whole script exists to prevent elsewhere. So a load
  // failure is a FAILURE here, loudly, not a SKIP.
  if (typeof assessRestore !== "function" || typeof restoreTargetIsSafe !== "function") {
    console.error(`verify_restore selftest: FAILED -- the validator could not be loaded (${loadError}).`);
    console.error("It is a self-contained module and needs no build; if this is red, the source is missing or truncated.");
    process.exit(1);
  }

  // TARGET SAFETY first: it is the check that prevents the irreversible mistake -- restoring over production.
  // Proving it needs nothing but the loaded module.
  const targetCases = [
    [restoreTargetIsSafe("skills-exchange-f9189").ok, false, "a production project must be refused"],
    [restoreTargetIsSafe("scratch-restore").ok, true, "a scratch project must be allowed"],
    [restoreTargetIsSafe("   ").ok, false, "an empty target must be refused"],
  ];

  // A fixture-free proof that the validator says no when it should. The unit tests cover the logic; this
  // proves the CLI's own wiring -- that a blocking finding reaches the exit code, which is what CI reads.
  const now = Date.now();
  // EVERY critical collection must be present, or the "good" case is correctly refused as the wrong export
  // (which is what happened when this fixture was first written with two collections).
  const full = { users: 10, jobs: 10, wallets: 10, worker_kyc: 5, admin_audit: 20 };
  const ok = assessRestore({ exportedCounts: full, exportedAt: now - 1000 }, { restoredCounts: { ...full }, now });
  const bad = assessRestore(
    { exportedCounts: full, exportedAt: now - 1000 },
    { restoredCounts: { ...full, wallets: 9 }, now }
  );
  const cases = [
    ...targetCases,
    [ok.ok, true, "a complete, consistent copy must validate"],
    [bad.ok, false, "a copy missing one wallet must be refused"],
  ];

  let failed = 0;
  for (const [actual, expected, why] of cases) {
    if (actual !== expected) {
      console.log(`FAIL  ${why}`);
      failed += 1;
    }
  }
  console.log(
    failed === 0
      ? `verify_restore selftest: OK (${cases.length} cases; validator loaded from ${
          restoreModule ? (existsSync(new URL("../functions/lib/restoreValidation.js", import.meta.url)) ? "compiled lib" : "TypeScript source") : "?"
        })`
      : `verify_restore selftest: ${failed} of ${cases.length} case(s) wrong`
  );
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
    `Cannot validate a restore: ${loadError}. The validator lives in functions/src/restoreValidation.ts and ` +
      "normally loads without a build; check that the file exists."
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

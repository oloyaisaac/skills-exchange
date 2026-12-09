#!/usr/bin/env node
/**
 * REM-009: staging must be a *different project*, and a deploy must say which one it is going to.
 *
 * ## The gap this closes
 *
 * `docs/ops/DEPLOY_AND_ROLLBACK.md` §3 is honest that staging is not implemented. The rollback
 * half of REM-009 is done (§4: per-artefact, and the note that rolling back a financial change is
 * not a deploy operation because a payout that left the provider cannot be recalled). What was
 * missing is the one property that makes staging worth having at all: **a staging deploy cannot
 * touch production data.**
 *
 * A "staging" that deploys to the production project is worse than no staging. It reads as a
 * rehearsal, so people trust it, and every rehearsal runs against real residents' jobs, real escrow
 * and real phone numbers. That failure has a specific shape and this guard is written to catch it:
 *
 *   1. the staging config must name a project id, and it must NOT be the production id;
 *   2. it must not be empty, a placeholder, or the production id with a suffix bolted on;
 *   3. every deploy entry point must be able to target it — a config nobody can select is decoration;
 *   4. a production deploy must still be explicit, so `--project` cannot default into production.
 *
 * ## What this proves, and what it does not
 *
 * PROVES: the repository contains a staging configuration that is structurally distinct from
 * production, that a deploy can select, and that cannot be confused with the production project by
 * a typo, an empty value or a silent default.
 *
 * DOES NOT PROVE: that the staging project exists, has Firestore enabled, has the secrets mounted,
 * or that a deploy to it has ever succeeded. Those need a provisioned GCP project and credentials —
 * an owner action, recorded as such in the runbook. This guard makes the *code side* complete and
 * keeps it complete; it deliberately does not let anyone claim staging has been exercised.
 *
 * Usage:  node scripts/check_staging_configuration.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

/** The production project. Named in exactly one place here so a rename is a one-line change. */
export const PRODUCTION_PROJECT = "skills-exchange-f9189";

/** A staging id that is just production plus a suffix is the mistake this guard exists for. */
const SUFFIX_RE = new RegExp(`^${PRODUCTION_PROJECT}[-_](stage|staging|test|dev|sandbox)`, "i");

const PLACEHOLDERS = [
  "",
  "your-project-id",
  "YOUR_PROJECT_ID",
  "CHANGEME",
  "TODO",
  "replace-me",
  "staging",
  "example",
];

/**
 * Validate a declared staging project id. Pure, so the rules are testable without a filesystem.
 * Returns `null` when acceptable, or a sentence explaining the refusal.
 */
export function auditStagingProjectId(id, productionProject = PRODUCTION_PROJECT) {
  if (typeof id !== "string") return "staging project id must be a string";
  const trimmed = id.trim();
  if (PLACEHOLDERS.includes(trimmed.toLowerCase()) || PLACEHOLDERS.includes(trimmed)) {
    return `staging project id "${trimmed}" is a placeholder, not a project`;
  }
  if (trimmed === productionProject) {
    return (
      `staging project id is the PRODUCTION project (${productionProject}). A "staging" deploy ` +
      "that writes to production is worse than none: it reads as a rehearsal and runs against real " +
      "escrow and real phone numbers"
    );
  }
  if (SUFFIX_RE.test(trimmed)) {
    return (
      `staging project id "${trimmed}" looks like production with a suffix. Firebase project ids ` +
      "cannot be renamed and a suffix suggests a second project was never created; if a separate " +
      "project exists, spell its real id"
    );
  }
  if (!/^[a-z][a-z0-9-]{5,29}$/.test(trimmed)) {
    return (
      `staging project id "${trimmed}" is not a valid Firebase project id ` +
      "(lowercase letters, digits and hyphens, 6-30 characters, starting with a letter)"
    );
  }
  return null;
}

/** Read `.firebaserc`, tolerating its optional comments and trailing commas. */
function readFirebaseRc(file) {
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  try {
    return JSON.parse(text);
  } catch (error) {
    // A trailing comma is legal in the wild but not in JSON; strip the two shapes that occur.
    const repaired = text
      .replace(/\/\/[^\n]*/g, "")
      .replace(/,(\s*[}\]])/g, "$1");
    try {
      return JSON.parse(repaired);
    } catch {
      throw new Error(`.firebaserc is not parseable: ${error.message}`);
    }
  }
}

export function audit(root = ROOT) {
  const problems = [];
  const rcPath = path.join(root, ".firebaserc");
  const rc = readFirebaseRc(rcPath);

  if (!rc) {
    problems.push(
      ".firebaserc is missing: without it a `firebase deploy` has no declared target, and the only " +
        "way to pick one is a flag somebody will forget"
    );
    return problems;
  }

  const projects = rc.projects || {};
  const stagingId = projects.staging;
  const productionId = projects.production;

  if (productionId === undefined) {
    problems.push(
      '.firebaserc declares no "production" alias. Every deploy should name its target explicitly ' +
        "rather than relying on the default project, which is whatever was last deployed"
    );
  } else if (productionId !== PRODUCTION_PROJECT) {
    problems.push(
      `.firebaserc "production" alias is "${productionId}" but this repository's production project ` +
        `is "${PRODUCTION_PROJECT}". One of the two is wrong, and a deploy that follows the alias ` +
        "would go somewhere nobody expected"
    );
  }

  if (stagingId === undefined) {
    problems.push(
      '.firebaserc declares no "staging" alias, so staging is not selectable. REM-009 asks for a ' +
        "deploy target distinct from production; an alias is the smallest thing that makes one " +
        "addressable without a flag"
    );
  } else {
    const refusal = auditStagingProjectId(stagingId, PRODUCTION_PROJECT);
    if (refusal) problems.push(refusal);
  }

  // The deploy workflow must let a human choose the target, and must not default to production.
  const deploy = path.join(root, ".github/workflows/deploy.yml");
  if (fs.existsSync(deploy)) {
    const text = fs.readFileSync(deploy, "utf8");
    if (!/workflow_dispatch/.test(text)) {
      problems.push(
        "deploy.yml has no `workflow_dispatch` trigger, so the target environment cannot be chosen " +
          "at deploy time"
      );
    }
    if (!/inputs\.(environment|target|project)/.test(text)) {
      problems.push(
        "deploy.yml never reads an `environment`/`target`/`project` input, so every deploy goes to " +
          "one hard-coded project -- which is production"
      );
    }
    // A `--project` flag that falls back to production when the input is empty is the failure mode.
    if (/--project\s+\$\{\{\s*inputs\.[a-z]+\s*\}\}/.test(text)) {
      problems.push(
        "deploy.yml passes a raw workflow input to `--project`. An empty input would become " +
          "`--project \"\"` and firebase falls back to the default project; map the input to the " +
          "declared alias instead"
      );
    }
  }

  return problems;
}

function selftest() {
  const cases = [];
  const check = (name, actual, expectNull) => {
    const ok = expectNull ? actual === null : actual !== null;
    cases.push({ name, ok, detail: actual ?? "" });
  };

  check("a distinct lowercase id passes", auditStagingProjectId("skills-exchange-stage-2f41"), true);
  check("production itself is refused", auditStagingProjectId(PRODUCTION_PROJECT), false);
  check("production with -staging is refused", auditStagingProjectId(`${PRODUCTION_PROJECT}-staging`), false);
  check("production with _dev is refused", auditStagingProjectId(`${PRODUCTION_PROJECT}_dev`), false);
  check("an empty id is refused", auditStagingProjectId(""), false);
  check("a placeholder is refused", auditStagingProjectId("your-project-id"), false);
  check("the word staging alone is refused", auditStagingProjectId("staging"), false);
  check("a non-string is refused", auditStagingProjectId(null), false);
  check("an id too short for Firebase is refused", auditStagingProjectId("abc"), false);
  check("uppercase is refused", auditStagingProjectId("Skills-Exchange-Stage"), false);

  const failed = cases.filter((c) => !c.ok);
  for (const c of cases) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name}${c.ok ? "" : ` — ${c.detail}`}`);
  if (failed.length > 0) {
    console.error(`check_staging_configuration --selftest: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(`check_staging_configuration --selftest: OK (${cases.length} cases)`);
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  let problems;
  try {
    problems = audit();
  } catch (error) {
    console.error(`check_staging_configuration: ${error.message}`);
    process.exit(1);
  }
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(`\ncheck_staging_configuration: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    "check_staging_configuration: OK (a staging alias exists, it is not production, and a deploy " +
      "can select its target). It does NOT prove the staging project exists or has ever been deployed to."
  );
}

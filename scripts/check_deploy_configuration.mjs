#!/usr/bin/env node
/**
 * MSG-033: the deploy workflow must not be able to ship a provider that cannot be constructed.
 *
 * ## What this guards against
 *
 * Finding S-1 was not a logic bug. `defineString("UGATEXT_SENDER_ID")` with no default and a validation
 * regex is correct, but a parameter's value reaches a deployed function from `functions/.env` -- a file
 * that is gitignored and therefore **absent from every CI checkout**. Fixing the declaration without
 * fixing the workflow would have moved the defect, not closed it: the parameter would still resolve to
 * `""`, `loadUgaTextConfig` would still refuse to build a provider, and every UgaText send would still
 * be skipped, now with an extra layer of apparent correctness on top.
 *
 * So the contract is a pair, and this guard asserts both halves are present:
 *
 *   1. `index.ts` declares `UGATEXT_SENDER_ID` as a `defineString` -- not a bare `process.env` read. A
 *      bare read is how the variable came to be unset in the first place: nothing deploys it.
 *   2. `deploy.yml` WRITES that value into `functions/.env` before `firebase deploy`, and FAILS the step
 *      when it is empty rather than deploying a provider with no sender.
 *
 * It also asserts the two properties that made the original misleading-success possible:
 *
 *   3. the deploy job's `name` is computed from the credential check, so a run that skipped the deploy
 *      cannot be quoted as a deployment;
 *   4. a `preflight` job exists and the deploy job `needs` it.
 *
 * ## Why a guard and not a comment
 *
 * Every one of these is a property of a YAML file that nobody reads in review. Deleting the `.env` write
 * would leave all 1349 backend tests passing, because they set `process.env` directly and never run a
 * deploy. That is the exact shape of MSG-002..031: a thing that works in a test and not in production.
 *
 * Usage: node scripts/check_deploy_configuration.mjs [--selftest]
 */
import fs from "node:fs";
import YAML from "yaml";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const WORKFLOW = ".github/workflows/deploy.yml";
const INDEX = "functions/src/index.ts";

const read = (path) => fs.readFileSync(path, "utf8");

/** Checks return a list of human-readable problems; empty means the contract holds. */
function inspect(indexSource, workflowSource) {
  const problems = [];

  // 1. Declared as a parameter, not read from a bare environment lookup.
  if (!/defineString\(\s*"UGATEXT_SENDER_ID"/.test(indexSource)) {
    problems.push(
      `${INDEX} does not declare UGATEXT_SENDER_ID with defineString(...) -- a bare process.env read is never deployed by anything`
    );
  }
  if (/UGATEXT_SENDER_ID:\s*process\.env\.UGATEXT_SENDER_ID\s*\?\?/.test(indexSource)) {
    // The fallback is legitimate inside senderIdValue(); what is not legitimate is the provider reading
    // the environment *directly*, bypassing the declared parameter. Distinguish by context.
    const direct = indexSource
      .split("\n")
      .filter((line) => /UGATEXT_SENDER_ID:\s*process\.env\.UGATEXT_SENDER_ID/.test(line));
    for (const line of direct) {
      if (!/process\.env\.UGATEXT_SENDER_ID \?\? ""$/.test(line.trim())) {
        problems.push(`${INDEX}: unexpected direct environment read of the sender ID: ${line.trim()}`);
      }
    }
  }

  // 2. The workflow writes the parameter file and refuses to deploy without a value.
  if (!/functions\/\.env/.test(workflowSource)) {
    problems.push(
      `${WORKFLOW} never writes functions/.env, so the UGATEXT_SENDER_ID parameter would resolve to "" on every CI deploy`
    );
  }
  if (!/printf 'UGATEXT_SENDER_ID=%s/.test(workflowSource)) {
    problems.push(`${WORKFLOW} does not write UGATEXT_SENDER_ID into the parameter file`);
  }
  if (!/UGATEXT_SENDER_ID is not set/.test(workflowSource)) {
    problems.push(
      `${WORKFLOW} does not fail when UGATEXT_SENDER_ID is empty; deploying without it ships a provider that cannot be constructed`
    );
  }
  // The file must not survive into an artefact.
  if (!/rm -f functions\/\.env/.test(workflowSource)) {
    problems.push(`${WORKFLOW} does not remove functions/.env after the deploy`);
  }

  // Existence alone is insufficient: an early cleanup passed the old guard while deleting the
  // parameters before Firebase could read them. Inspect actual steps, not their textual mentions.
  try {
    const workflowDefinition = YAML.parse(workflowSource);
    const steps = workflowDefinition?.jobs?.deploy?.steps ?? [];
    const preflightSteps = workflowDefinition?.jobs?.preflight?.steps ?? [];
    const preflightCheck = preflightSteps.find(step => step.id === "check");
    if (!preflightCheck?.run?.includes("SENDER_VALID=true") ||
        !/if \[ "\$SA" = "true" \] && \[ "\$SENDER_VALID" = "true" \]/.test(preflightCheck?.run ?? "")) {
      problems.push(`${WORKFLOW}: preflight.ready must require a shape-valid sender ID, not mere presence`);
    }
    const summaryIndex = preflightSteps.findIndex(step => step.name === "Summarise configuration state");
    const partialPairIndex = preflightSteps.findIndex(step => step.name === "Fail preflight for a partial UgaText credential pair");
    if (partialPairIndex <= summaryIndex ||
        preflightSteps[partialPairIndex]?.if !== "steps.check.outputs.credentials == 'partial'" ||
        !/exit 1/.test(preflightSteps[partialPairIndex]?.run ?? "")) {
      problems.push(`${WORKFLOW}: a half-configured UgaText credential pair must fail preflight before Firebase commands`);
    }
    const writer = steps.findIndex(step => /printf 'UGATEXT_SENDER_ID=%s/.test(step.run ?? ""));
    const deploy = steps.findIndex(step => /firebase deploy --only functions/.test(step.run ?? ""));
    if (steps[deploy]?.id !== "deploy") problems.push(`${WORKFLOW}: deployment outcome outputs reference a step without id: deploy`);
    const targetStep = steps.find(step => step.id === "target");
    if (!targetStep?.run?.includes("JSON.parse") || !targetStep.run.includes("readFileSync('.firebaserc'")) {
      problems.push(`${WORKFLOW}: parse .firebaserc as JSON; require() treats its unknown extension as JavaScript`);
    }
    const removals = steps.map((step, i) => /rm -f functions\/\.env/.test(step.run ?? "") ? i : -1).filter(i => i >= 0);
    if (writer < 0 || deploy <= writer || !removals.length || removals.some(i => i <= deploy)) {
      problems.push(`${WORKFLOW}: write parameters BEFORE functions deployment and remove them only AFTER it`);
    }
    if (removals.some(i => steps[i].if !== "always()")) {
      problems.push(`${WORKFLOW}: parameter cleanup must run even after a failed deployment`);
    }
    const writeStep = steps[writer];
    for (const key of ["UGATEXT_OTP_ENABLED", "UGATEXT_OTP_SERVICE_ID"]) {
      if (!writeStep?.run?.includes(`printf '${key}=%s`) ||
          !Object.values(writeStep?.env ?? {}).some(value => String(value).includes(`vars.${key}`))) {
        problems.push(`${WORKFLOW}: ${key} must be explicitly carried from repository configuration into functions/.env`);
      }
    }
    if (!writeStep?.run?.includes("printf 'UGATEXT_OTP_TEST_MODE=false")) {
      problems.push(`${WORKFLOW}: deployment must explicitly disable OTP test mode`);
    }
  } catch {
    problems.push(`${WORKFLOW}: cannot parse deployment step ordering`);
  }

  // 3. The job name must not claim a deployment unconditionally.
  if (!/needs\.preflight\.outputs\.service_account_present/.test(workflowSource)) {
    problems.push(
      `${WORKFLOW}: the deploy job name is not computed from the credential check, so a skipped deploy still reads as a successful one`
    );
  }

  // 3b. The deploy is gated on the service-account credential, not on `preflight.ready`.
  //
  // `ready` is an informational completeness signal: service account, shape-valid sender ID, and both
  // optional UgaText API secrets. A missing sender ID still fails the parameter-writing step before
  // any Firebase command; a partial API-secret pair fails preflight. If both API secrets are absent,
  // the workflow still attempts Firebase commands rules-first; Firebase may reject the functions
  // deploy if its required secret values are not provisioned. Gating on `ready` would also block the
  // security-rule deploy in that all-API-secrets-absent case.
  if (/if:\s*needs\.preflight\.outputs\.ready/.test(workflowSource)) {
    problems.push(
      `${WORKFLOW} gates the deploy on preflight.ready, which would block security rules when both optional UgaText API secrets are absent`
    );
  }

  // 4. A preflight job must exist, and the deploy must depend on it.
  if (!/^\s{2}preflight:/m.test(workflowSource)) {
    problems.push(`${WORKFLOW} has no preflight job`);
  }
  if (!/needs:\s*\[?[^\n]*preflight/.test(workflowSource)) {
    problems.push(`${WORKFLOW}: the deploy job does not depend on preflight`);
  }

  return problems;
}

// ---------------------------------------------------------------------------------------------
// Selftest: each assertion is deleted in turn and must be reported.
// ---------------------------------------------------------------------------------------------

function selftest() {
  const index = read(INDEX);
  const workflow = read(WORKFLOW);
  const base = inspect(index, workflow);
  if (base.length > 0) {
    console.error("check_deploy_configuration --selftest: the tree does not satisfy its own contract");
    for (const problem of base) console.error(`  - ${problem}`);
    process.exit(1);
  }

  const mutations = [
    ["param declaration removed", index, workflow, index.replace(/defineString\(\s*"UGATEXT_SENDER_ID"/, 'x("NOPE"')],
    ["env write removed", index, workflow, null, workflow.replace(/printf 'UGATEXT_SENDER_ID=%s\\n' "\$SENDER_ID"\n/, "")],
    ["empty-value failure removed", index, workflow, null, workflow.replace(/UGATEXT_SENDER_ID is not set/g, "x")],
    ["cleanup removed", index, workflow, null, workflow.replace(/rm -f functions\/\.env/g, "true")],
    ["missing deployment outcome step id", index, workflow, null, workflow.replace("        id: deploy\n", "")],
    ["target JSON parsing removed", index, workflow, null, workflow.replace("JSON.parse(require('node:fs').readFileSync('.firebaserc', 'utf8'))", "require('./.firebaserc')")],
    ["cleanup runs too early", index, workflow, null, workflow.replace(
      "          npx firebase deploy --only functions", "          rm -f functions/.env\n          npx firebase deploy --only functions")],
    ["OTP enabled flag omitted", index, workflow, null, workflow.replace("printf 'UGATEXT_OTP_ENABLED=%s", "printf 'IGNORED=%s")],
    ["OTP service omitted", index, workflow, null, workflow.replace("vars.UGATEXT_OTP_SERVICE_ID", "vars.IGNORED")],
    ["OTP test-mode refusal removed", index, workflow, null, workflow.replace("printf 'UGATEXT_OTP_TEST_MODE=false", "printf 'UGATEXT_OTP_TEST_MODE=true")],
    ["name no longer computed", index, workflow, null, workflow.replace(/needs\.preflight\.outputs\.service_account_present/g, "true")],
    ["preflight removed", index, workflow, null, workflow.replace(/^\s{2}preflight:/m, "  notpreflight:")],
    [
      "deploy wrongly gated on preflight.ready",
      index,
      workflow,
      null,
      workflow.replace(
        /if: needs\.preflight\.outputs\.service_account_present == 'true' && steps\.credential\.outputs\.present == 'true'\n        run: \|\n          set -euo pipefail\n          npm ci --prefix functions/,
        "if: needs.preflight.outputs.ready == 'true'\n        run: |\n          set -euo pipefail\n          npm ci --prefix functions"
      ),
    ],
    [
      "preflight ready accepts a malformed sender ID",
      index,
      workflow,
      null,
      workflow.replace(
        '[ "$SA" = "true" ] && [ "$SENDER_VALID" = "true" ]',
        '[ "$SA" = "true" ] && [ "$SENDER" = "true" ]'
      ),
    ],
    [
      "partial UgaText credentials no longer fail preflight",
      index,
      workflow,
      null,
      workflow.replace(
        "      - name: Fail preflight for a partial UgaText credential pair",
        "      - name: Partial credential guard removed"
      ),
    ],
  ];

  const failures = [];
  for (const [label, indexSource, workflowSource, newIndex, newWorkflow] of mutations) {
    const problems = inspect(newIndex ?? indexSource, newWorkflow ?? workflowSource);
    if (problems.length === 0) failures.push(label);
    else console.log(`  ok   ${label} is reported (${problems.length} problem(s))`);
  }

  if (failures.length > 0) {
    console.error(`check_deploy_configuration --selftest: ${failures.length} mutation(s) went unnoticed:`);
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  // Exercise the actual workflow shell with fake values and isolated, disposable directories.
  // Never inherit repository/service credentials, call Firebase, or touch the real functions/.env.
  const writeStep = YAML.parse(workflow).jobs.deploy.steps.find(step => step.name === "Write the deployment parameter file");
  for (const scenario of [
    { name: "OTP defaults disabled", env: {}, ok: true },
    { name: "explicit approved OTP configuration", env: { OTP_ENABLED: "true", OTP_SERVICE_ID: "vsvc_test_123" }, ok: true },
    { name: "sender newline injection", env: { SENDER_ID: "SKILLS\nINJECTED=true" }, ok: false },
    { name: "unsupported provider", env: { SMS_PROVIDER_EXPECTED: "invalid" }, ok: false },
    { name: "mistyped OTP switch", env: { OTP_ENABLED: "yes" }, ok: false },
    { name: "OTP service newline injection", env: { OTP_SERVICE_ID: "vsvc_test\nUGATEXT_OTP_TEST_MODE=true" }, ok: false },
  ]) {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "ugatext-deploy-selftest-"));
    try {
      fs.mkdirSync(path.join(cwd, "functions"));
      const result = spawnSync("bash", ["-c", writeStep.run], {
        cwd, encoding: "utf8", env: { PATH: process.env.PATH, SENDER_ID: "SKILLS", ...scenario.env },
      });
      assert.equal(result.status === 0, scenario.ok, scenario.name);
      const envFile = path.join(cwd, "functions/.env");
      if (scenario.ok) {
        const contents = fs.readFileSync(envFile, "utf8");
        assert.ok(contents.includes("UGATEXT_OTP_TEST_MODE=false\n"));
        assert.ok(contents.includes(`UGATEXT_OTP_ENABLED=${scenario.env.OTP_ENABLED ?? "false"}\n`));
        assert.equal(contents.trim().split("\n").length, 5);
      } else {
        assert.equal(fs.existsSync(envFile), false, "invalid input must not produce a dotenv file");
      }
      console.log(`  ok   workflow shell: ${scenario.name}`);
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  }
  const targetStep = YAML.parse(workflow).jobs.deploy.steps.find(step => step.id === "target");
  for (const scenario of [
    { name: "production alias", selected: "production", projects: { production: "skills-exchange-f9189", staging: "demo-separated-staging" }, expected: "skills-exchange-f9189" },
    { name: "separate staging alias", selected: "staging", projects: { production: "skills-exchange-f9189", staging: "demo-separated-staging" }, expected: "demo-separated-staging" },
    { name: "staging must not resolve production", selected: "staging", projects: { staging: "skills-exchange-f9189" } },
    { name: "missing selected alias", selected: "staging", projects: { production: "skills-exchange-f9189" } },
    { name: "malformed alias JSON", selected: "production", malformed: true },
  ]) {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "ugatext-target-selftest-"));
    try {
      fs.writeFileSync(path.join(cwd, ".firebaserc"), scenario.malformed ? "not json" : JSON.stringify({ projects: scenario.projects }));
      const output = path.join(cwd, "outputs");
      const result = spawnSync("bash", ["-c", targetStep.run], {
        cwd, encoding: "utf8", env: { PATH: process.env.PATH, DEPLOY_ENV: scenario.selected, GITHUB_OUTPUT: output },
      });
      assert.equal(result.status === 0, Boolean(scenario.expected), scenario.name);
      if (scenario.expected) assert.equal(fs.readFileSync(output, "utf8").trim(), `project=${scenario.expected}`);
      else assert.equal(fs.existsSync(output), false, "invalid targets must not be exported to Firebase deploy");
      console.log(`  ok   target shell: ${scenario.name}`);
    } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
  }
  console.log("check_deploy_configuration selftest: OK");
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const problems = inspect(read(INDEX), read(WORKFLOW));
  if (problems.length > 0) {
    console.error("Deploy configuration check failed:");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    "Deploy configuration check passed: the sender ID is a declared parameter, the workflow writes it into functions/.env and refuses to deploy without it, and a skipped deploy cannot be named as one."
  );
}

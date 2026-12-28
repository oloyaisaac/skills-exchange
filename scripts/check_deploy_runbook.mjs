#!/usr/bin/env node
/**
 * R30: the deploy runbook must describe the deploy that exists.
 *
 * `docs/ops/DEPLOY_AND_ROLLBACK.md` was written before `.github/workflows/deploy.yml` and described
 * only a local `firebase deploy` run by an operator at a terminal. The workflow went on to become
 * the way this repository deploys — and it had never deployed anything, because no credential
 * existed. So the runbook documented a path nobody used, and omitted the one thing blocking release:
 * a secret that only a human with console access can create.
 *
 * That is the failure mode worth guarding, because it is invisible: every file was individually
 * correct. The workflow is correct, the runbook is correct, and a reader of either would not learn
 * that no rule in this repository has ever been applied to a project.
 *
 * What this checks:
 *
 *   1. The workflow is manual-only, defaults to staging, and requires an explicit production input.
 *   2. The runbook names the workflow and says pushes/merges to main do not deploy.
 *   3. It names `FIREBASE_SERVICE_ACCOUNT` — the exact secret name — so setup is actionable.
 *   4. It states that live deployment status is unknown unless verified, so the doc cannot imply rules
 *      are live from a green or skipped workflow run.
 *   5. It names the four IAM roles the workflow header requires, and no broader role
 *      (`roles/owner` / `roles/editor` must NOT be suggested as a shortcut).
 *
 * Usage: node scripts/check_deploy_runbook.mjs [--selftest]
 */
import fs from "node:fs";
import YAML from "yaml";

const RUNBOOK = "docs/ops/DEPLOY_AND_ROLLBACK.md";
const WORKFLOW = ".github/workflows/deploy.yml";

/** The four roles the workflow header names, verbatim. */
const REQUIRED_ROLES = [
  "Firebase Rules Admin",
  "Cloud Functions Admin",
  "Service Account User",
  "Cloud Datastore Index Admin",
];

/**
 * @param {string} runbook docs/ops/DEPLOY_AND_ROLLBACK.md
 * @param {string} workflow .github/workflows/deploy.yml
 * @returns {string[]} problems
 */
export function audit(runbook, workflow) {
  const problems = [];

  let definition;
  try {
    definition = YAML.parse(workflow);
  } catch (error) {
    problems.push(`deploy.yml is not valid YAML: ${error.message}`);
    return problems;
  }

  // A merge to main must not silently ship production code. Deploys are owner-initiated only; the
  // production target has a second, explicit confirmation in addition to the manual dispatch.
  const triggers = definition?.on;
  const triggerNames = triggers && typeof triggers === "object" ? Object.keys(triggers) : [];
  if (!triggerNames.includes("workflow_dispatch")) {
    problems.push("deploy.yml must retain its manual workflow_dispatch entry point");
  }
  const automaticTriggers = triggerNames.filter(event => event !== "workflow_dispatch");
  if (automaticTriggers.length > 0) {
    problems.push(
      `deploy.yml must be manual-only; automatic trigger(s) ${automaticTriggers.join(", ")} cannot authorize deployment`,
    );
  }
  for (const jobName of ["verify", "preflight", "deploy"]) {
    const jobRef = String(definition?.jobs?.[jobName]?.if ?? "");
    if (!/^\s*github\.ref\s*==\s*(['"])refs\/heads\/main\1\s*$/.test(jobRef)) {
      problems.push(`deploy.yml ${jobName} job must execute only from the trusted main workflow ref`);
    }
  }

  const dispatchInputs = triggers?.workflow_dispatch?.inputs ?? {};
  if (dispatchInputs.environment?.default !== "staging") {
    problems.push("the manual deploy target must default to staging, never production");
  }
  if (dispatchInputs.confirm_production?.type !== "boolean" || dispatchInputs.confirm_production?.default !== false) {
    problems.push("production dispatch must have a false-by-default boolean confirm_production input");
  }

  const deployJob = definition?.jobs?.deploy;
  const environmentName = deployJob?.environment?.name ?? deployJob?.environment;
  if (typeof environmentName !== "string" ||
      !environmentName.includes("github.event.inputs.environment") ||
      !environmentName.includes("staging")) {
    problems.push("the deploy job environment must follow the explicit target and default to staging");
  }
  const steps = deployJob?.steps ?? [];
  const confirmationIndex = steps.findIndex(step => step.name === "Require explicit confirmation for production");
  const deployIndex = steps.findIndex(step => step.id === "deploy");
  if (confirmationIndex < 0 || deployIndex < 0 || confirmationIndex >= deployIndex) {
    problems.push("the production confirmation gate must execute before the actual deploy step");
  } else {
    const confirmation = steps[confirmationIndex];
    if (Object.hasOwn(confirmation, "if")) {
      problems.push("the production confirmation step must be unconditional, not bypassable by a step condition");
    }
    if (!String(confirmation.env?.DEPLOY_ENV ?? "").includes("github.event.inputs.environment") ||
        !String(confirmation.env?.CONFIRM_PRODUCTION ?? "").includes("github.event.inputs.confirm_production") ||
        !/if \[ "\$DEPLOY_ENV" = "production" \] && \[ "\$CONFIRM_PRODUCTION" != "true" \]; then/.test(confirmation.run ?? "") ||
        !/exit 1/.test(confirmation.run ?? "")) {
      problems.push("the production confirmation step does not enforce the workflow_dispatch confirmation input");
    }
    const deploymentCondition = String(steps[deployIndex]?.if ?? "");
    if (!deploymentCondition.includes("needs.preflight.outputs.service_account_present == 'true'") ||
        !deploymentCondition.includes("steps.credential.outputs.present == 'true'")) {
      problems.push("the Firebase deploy step must require both a preflight-visible service account and the job credential");
    }
  }

  if (!/manual[ -]dispatch/i.test(runbook) ||
      !/push(?:es)? and merges to\s+`main`\s+(?:do not|never) deploy/i.test(runbook)) {
    problems.push("the runbook must state that deployment is manual and pushing or merging main does not deploy");
  }

  // The secret name is the actionable thing; take it from the workflow so the doc cannot drift
  // from the thing that actually reads it.
  if (!workflow.includes("FIREBASE_SERVICE_ACCOUNT")) {
    problems.push(
      "deploy.yml no longer references FIREBASE_SERVICE_ACCOUNT — update this guard with the new name"
    );
    return problems;
  }

  if (!runbook.includes("deploy.yml")) {
    problems.push(
      "the runbook never mentions .github/workflows/deploy.yml, so it documents a deploy path that " +
        "is not the one this repository uses"
    );
  }

  if (!runbook.includes("FIREBASE_SERVICE_ACCOUNT")) {
    problems.push(
      "the runbook does not name FIREBASE_SERVICE_ACCOUNT, so the one blocking step has no " +
        "instructions"
    );
  }

  // It must not read as though something is live.
  if (!/never deployed anything|has ever been applied|nothing has been deployed|NOT live|live state is unknown/i.test(runbook)) {
    problems.push(
      "the runbook does not say that nothing has actually been deployed, so a reader may assume the " +
        "rules are live"
    );
  }

  for (const role of REQUIRED_ROLES) {
    if (!runbook.includes(role)) {
      problems.push(`the runbook does not name the "${role}" role the workflow requires`);
    }
  }

  // Broader roles are the shortcut that turns a leaked key into a whole-project compromise. The
  // warning must be ADJACENT to the mention: testing the whole document for the word "necessary"
  // means any doc that happens to say "no project-level role is needed" immunises itself.
  for (const match of runbook.matchAll(/roles\/(owner|editor)\b/gi)) {
    // Same line only. A ±N-character window bleeds into neighbouring lines, which lets a warning
    // about something else silence a genuine one — the same class of bug as testing the whole file.
    const lineStart = runbook.lastIndexOf("\n", match.index) + 1;
    const lineEnd = runbook.indexOf("\n", match.index);
    const context = runbook.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
    if (!/do not|don't|must not|never|unnecessary|avoid|instead of|no more than/i.test(context)) {
      problems.push(
        `the runbook mentions ${match[0]} without warning against it, and it grants far more than a ` +
          "deploy needs"
      );
      break;
    }
  }

  // A customer refund does not undo a worker payout. A rollback runbook must not turn a
  // money-moving endpoint or an inert status sweep into an unapproved recovery procedure.
  if (/payout[^.\n]*\s+is reversed by the refund path/i.test(runbook) ||
      /reconcile those through `refreshRefundStatus`/i.test(runbook)) {
    problems.push("financial rollback contains an unsafe reversal or status-refresh recovery instruction");
  }
  if (!/refund does not reverse\s+or claw back a worker payout/i.test(runbook)) {
    problems.push("financial rollback must state that a customer refund does not reverse or claw back a worker payout");
  }
  if (!/scheduled `reconcilePayments`\s+endpoint is inert/i.test(runbook)) {
    problems.push("financial recovery must state that reconcilePayments is inert");
  }
  if (!/do not use `refreshRefundStatus` as a recovery procedure/i.test(runbook)) {
    problems.push("financial recovery must not recommend refund status refresh as a recovery procedure");
  }

  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  const workflow = fs.readFileSync(WORKFLOW, "utf8");
  const good = `
    .github/workflows/deploy.yml supports manual dispatch only; pushes and merges to \`main\` do not deploy.
    Add the FIREBASE_SERVICE_ACCOUNT secret. No rule has ever been applied to the project.
    Roles: Firebase Rules Admin, Cloud Functions Admin, Service Account User, Cloud Datastore Index Admin.
    No broader role is needed; anything else is unnecessary.
    A customer refund does not reverse or claw back a worker payout.
    The scheduled \`reconcilePayments\` endpoint is inert.
    Do not use \`refreshRefundStatus\` as a recovery procedure.
  `;
  eq("the fix passes", audit(good, workflow).length, 0);

  eq(
    "a push-to-main trigger is caught",
    audit(good, workflow.replace(
      "on:\n  workflow_dispatch:",
      "on:\n  push:\n    branches: [main]\n  workflow_dispatch:"
    )).some((p) => p.includes("must be manual-only")),
    true
  );
  eq(
    "jobs do not expose secrets when dispatch is launched from a non-main ref",
    audit(good, workflow.replace("    if: github.ref == 'refs/heads/main'\n", ""))
      .some((p) => p.includes("verify job must execute only from the trusted main workflow ref")),
    true
  );
  eq(
    "the main-ref gate cannot be broadened with an unconditional bypass",
    audit(good, workflow.replace(
      "    if: github.ref == 'refs/heads/main'",
      "    if: github.ref == 'refs/heads/main' || true"
    )).some((p) => p.includes("verify job must execute only from the trusted main workflow ref")),
    true
  );
  eq(
    "production is not the default target",
    audit(good, workflow.replace('        default: "staging"', '        default: "production"'))
      .some((p) => p.includes("must default to staging")),
    true
  );
  eq(
    "production confirmation defaults false",
    audit(good, workflow.replace(
      "        default: false\n        type: boolean",
      "        default: true\n        type: boolean"
    )).some((p) => p.includes("false-by-default boolean confirm_production")),
    true
  );
  eq(
    "a removed production confirmation gate is caught",
    audit(good, workflow.replace(
      "      - name: Require explicit confirmation for production",
      "      - name: Confirmation gate removed"
    )).some((p) => p.includes("confirmation gate must execute")),
    true
  );
  eq(
    "the production confirmation gate cannot be skipped with a step condition",
    audit(good, workflow.replace(
      "      - name: Require explicit confirmation for production\n        env:",
      "      - name: Require explicit confirmation for production\n        if: false\n        env:"
    )).some((p) => p.includes("confirmation step must be unconditional")),
    true
  );
  eq(
    "the service-account preflight cannot be bypassed by an environment-only secret",
    audit(good, workflow.replaceAll(
      "needs.preflight.outputs.service_account_present == 'true' && steps.credential.outputs.present == 'true'",
      "steps.credential.outputs.present == 'true'"
    )).some((p) => p.includes("preflight-visible service account")),
    true
  );

  eq(
    "a runbook that predates the workflow is caught",
    audit(good.replace(".github/workflows/deploy.yml", ""), workflow).some((p) =>
      p.includes("never mentions")
    ),
    true
  );

  eq(
    "a missing secret name is caught",
    audit(good.replace("FIREBASE_SERVICE_ACCOUNT", "a secret"), workflow).some((p) =>
      p.includes("does not name FIREBASE_SERVICE_ACCOUNT")
    ),
    true
  );

  eq(
    "a doc implying the rules are live is caught",
    audit(
      good.replace("No rule has ever been applied to the project.", "The rules are deployed."),
      workflow
    ).some((p) => p.includes("does not say that nothing has actually been deployed")),
    true
  );

  eq(
    "a missing IAM role is caught",
    audit(good.replace("Cloud Datastore Index Admin", ""), workflow).some((p) =>
      p.includes("Cloud Datastore Index Admin")
    ),
    true
  );

  eq(
    "recommending Owner is caught",
    audit(`${good}\nSimplest is roles/owner.`, workflow).some((p) => p.includes("grants far more")),
    true
  );

  eq(
    "mentioning Owner while warning against it is fine",
    audit(`${good}\nDo not use roles/owner; it is unnecessary.`, workflow).length,
    0
  );

  eq(
    "an unsafe payout reversal claim is caught",
    audit(good.replace("refund does not reverse or claw back a worker payout", "refund reverses a worker payout"), workflow)
      .some((p) => p.includes("does not reverse or claw back")),
    true
  );
  eq(
    "an unsafe reversal cannot be hidden beside the warning",
    audit(`${good}\nA payout that left the provider is reversed by the refund path.`, workflow)
      .some((p) => p.includes("unsafe reversal")),
    true
  );
  eq(
    "an unsafe refresh instruction cannot be hidden beside the warning",
    audit(`${good}\nReconcile those through \`refreshRefundStatus\`.`, workflow)
      .some((p) => p.includes("unsafe reversal")),
    true
  );
  eq(
    "a missing inert reconciliation warning is caught",
    audit(good.replace("endpoint is inert", "endpoint repairs balances"), workflow)
      .some((p) => p.includes("is inert")),
    true
  );
  eq(
    "a missing refund refresh warning is caught",
    audit(good.replace("Do not use `refreshRefundStatus` as a recovery procedure", "Refresh refunds to repair balances"), workflow)
      .some((p) => p.includes("must not recommend")),
    true
  );

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_deploy_runbook --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_deploy_runbook --selftest: OK (manual-only trigger, staging default, production confirmation, current runbook, credential, live-state, least-privilege and rollback claims)"
  );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  for (const path of [RUNBOOK, WORKFLOW]) {
    if (!fs.existsSync(path)) {
      console.error(`check_deploy_runbook: ${path} is missing`);
      process.exit(1);
    }
  }
  const problems = audit(fs.readFileSync(RUNBOOK, "utf8"), fs.readFileSync(WORKFLOW, "utf8"));
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`\ncheck_deploy_runbook: ${problems.length} problem(s) with the deploy runbook`);
    process.exit(1);
  }
  console.log("check_deploy_runbook: OK (the runbook describes the deploy that exists)");
}

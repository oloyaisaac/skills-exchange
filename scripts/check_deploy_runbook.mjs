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
 *   1. The runbook names the workflow, so a reader knows the CI path exists.
 *   2. It names `FIREBASE_SERVICE_ACCOUNT` — the exact secret name — so setup is actionable.
 *   3. It states that nothing has been deployed, so the doc cannot imply a live environment.
 *   4. It names the four IAM roles the workflow header requires, and no broader role
 *      (`roles/owner` / `roles/editor` must NOT be suggested as a shortcut).
 *
 * Usage: node scripts/check_deploy_runbook.mjs [--selftest]
 */
import fs from "node:fs";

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
  if (!/never deployed anything|has ever been applied|nothing has been deployed|NOT live/i.test(runbook)) {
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

  const workflow = "secret FIREBASE_SERVICE_ACCOUNT";
  const good = `
    .github/workflows/deploy.yml deploys on main.
    Add the FIREBASE_SERVICE_ACCOUNT secret. No rule has ever been applied to the project.
    Roles: Firebase Rules Admin, Cloud Functions Admin, Service Account User, Cloud Datastore Index Admin.
    No broader role is needed; anything else is unnecessary.
    A customer refund does not reverse or claw back a worker payout.
    The scheduled \`reconcilePayments\` endpoint is inert.
    Do not use \`refreshRefundStatus\` as a recovery procedure.
  `;
  eq("the fix passes", audit(good, workflow).length, 0);

  eq(
    "a runbook that predates the workflow is caught",
    audit(good.replace(".github/workflows/deploy.yml deploys on main.", ""), workflow).some((p) =>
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
    "check_deploy_runbook --selftest: OK (fix, no workflow, no secret, implies live, missing role, owner shortcut, owner warning)"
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

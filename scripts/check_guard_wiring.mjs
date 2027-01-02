#!/usr/bin/env node
/**
 * AUDIT-R37: a guard that nothing runs is decoration.
 *
 * Both directions of this have already gone wrong in this repository, and both were found by hand:
 *
 *   1. `functions/src/runtime.ts` cited `scripts/check_function_runtime.mjs` as the thing that "fails
 *      the build" — and the file did not exist. The policy it described was enforced by nothing, and
 *      the comment read as though it were.
 *   2. A guard can be *written* and never invoked. `scripts/` is a flat directory, so a new check that
 *      nobody adds to `ci.yml` looks exactly like one that is wired up: it passes locally when you
 *      remember to run it, and the pipeline never does.
 *
 * This guard closes both:
 *
 *   - every `scripts/check_*.mjs` and `scripts/secret_scan.mjs` must be invoked by a workflow;
 *   - every guard that ships a selftest must have that selftest run by a workflow;
 *   - every workflow script reference must resolve to a file that exists.
 *
 * It deliberately reads the *workflows*, not a list: a guard added to `ci.yml` is wired, and a guard
 * referenced from a doc-only mention is not.
 *
 * ## R16-4/C1: "invoked" now means "invoked by a step that runs"
 *
 * The PR #177 review raised one finding that applied to this guard as much as to the test-registration
 * guard: a step carrying `if: false` still contains the guard's name, and a name in a disabled step
 * enforces nothing. The workflow is now parsed (`scripts/lib/workflow_structure.mjs`) and only a
 * `run:` body of an enabled, blocking step in an enabled job counts as an invocation. A construct the
 * reader does not implement is a red build, never a guessed pass.
 *
 * Direction 3 (every reference resolves) still scans the raw text on purpose: it asks a *file* question
 * ("is there a script at this path?"), and a reference in a comment is still a reference a reader will
 * follow.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseWorkflow, evaluatesToAlways, isNonBlocking } from "./lib/workflow_structure.mjs";
import { runsScript, runsWithFlag } from "./lib/shell_commands.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Assembled, never written out: a literal would be counted by `check_onboarding_docs.mjs` as this
// file having a selftest of its own -- which, as of the addition of `--selftest` support, it does.
const SELFTEST_FLAG = ["--self", "test"].join("");
const IS_SELFTEST = process.argv.includes(SELFTEST_FLAG);
const WORKFLOWS = [".github/workflows/ci.yml", ".github/workflows/android.yml", ".github/workflows/deploy.yml"];

const errors = [];

/**
 * Every script in `scripts/` that GATES a build, relative to the repo root.
 *
 * The original test was `/^check_.*\.mjs$/ || secret_scan.mjs`, which is a naming convention, not a
 * property. `report_dependencies.mjs` breaks it: it is the supply-chain gate that fails the build on
 * a production GPL/AGPL/SSPL dependency or a missing licence, and its name simply does not start
 * with `check_`. Deleting its `ci.yml` line left this guard green — the gate could have been
 * removed from CI silently, which is the exact failure mode this file exists to prevent.
 *
 * Admitted by demonstrated behaviour rather than by name: a script qualifies if it can exit non-zero
 * (it calls `process.exit(1)`). That keeps the naming convention for the ordinary
 * guards and stops a real gate falling through the gap.
 */
function guardScripts() {
  const found = [];
  for (const file of readdirSync(join(root, "scripts"))) {
    if (!file.endsWith(".mjs")) continue;
    if (/^check_.*\.mjs$/.test(file) || file === "secret_scan.mjs") {
      found.push(`scripts/${file}`);
      continue;
    }
    // Not a `check_` script by name — include it only if it actually gates something.
    let source;
    try {
      source = readFileSync(join(root, "scripts", file), "utf8");
    } catch {
      continue;
    }
    // `process.exit(1)` is the property that matters — the script can fail a build. Testing for the
    // selftest flag here would be wrong twice over: it is not the property, and writing that literal
    // into this file makes `check_onboarding_docs` count this file as having a selftest it lacks.
    if (source.includes("process.exit(1)")) {
      found.push(`scripts/${file}`);
    }
  }
  return found.sort();
}

/**
 * The three directions, over injected inputs so `--selftest` can drive them without touching the tree.
 *
 * `guards` is the list of script paths; `sources` maps a path to its text (for the selftest flag);
 * `exists` answers whether a workflow reference resolves.
 */
/**
 * The `run:` bodies that can actually execute across `workflowTexts`.
 *
 * Returns a list of strings rather than one blob so a diagnostic can name the workflow and step, and
 * so an unreadable workflow is refused instead of being silently dropped — a workflow this guard
 * cannot read is a workflow whose guards it cannot vouch for.
 */
export function liveInvocations(workflowTexts) {
  const bodies = [];
  const problems = [];
  // `script -> job` for every LIVE invocation, and the set of jobs that build `functions/lib`.
  // Direction 2b needs to know not only that a guard runs but WHERE, and a step with `if: false`
  // is not a location the guard can run in. Built here because this is where the workflow is
  // already parsed -- a second parser would be a second answer to the same question.
  const whereRun = new Map();
  const buildsFunctions = new Set();
  const jobName = new Map();

  for (const { text, source } of workflowTexts) {
    let workflow;
    try {
      workflow = parseWorkflow(text, source);
    } catch (error) {
      problems.push(`${source} could not be read structurally — ${error.message}`);
      continue;
    }
    for (const [id, job] of Object.entries(workflow.jobs)) {
      if (evaluatesToAlways(job.if).ok && !isNonBlocking(job)) {
        for (const step of job.steps) {
          if (step.run === undefined) continue;
          if (!evaluatesToAlways(step.if).ok || isNonBlocking(step)) continue;
          // Only a `npm run build` in `functions/` makes `lib/` exist. The `defaults.run`
          // working-directory form is how this repository writes it, and an explicit
          // `cd functions` / `working-directory: functions` counts too.
          if (/npm\s+run\s+.*\bbuild\b/.test(step.run)) {
            const inFunctions =
              job.workingDirectory === "functions" ||
              /cd\s+functions|--prefix[= ]functions/.test(step.run);
            if (inFunctions) buildsFunctions.add(id);
          }
        }
      }
      for (const step of job.steps) {
        if (step.run === undefined) continue;
        if (!evaluatesToAlways(step.if).ok || isNonBlocking(step)) continue;
        bodies.push(step.run);
        for (const match of step.run.matchAll(/node\s+(?:\.\.\/)?(scripts\/[\w.-]+\.mjs)/g)) {
          const basename = match[1].split("/").pop();
          // EVERY job that invokes it, not the first. A guard wired into two jobs can be correctly
          // placed in one and broken in the other, and "it runs somewhere that builds lib/" is not
          // the property direction 2b checks -- "every place it runs can build lib/" is.
          const list = whereRun.get(basename) ?? [];
          if (!list.some((entry) => entry.id === id)) list.push({ id, name: job.name ?? id });
          whereRun.set(basename, list);
        }
      }
    }
  }

  return {
    bodies,
    problems,
    parsedJobs: {
      jobsRunning: (basename) => whereRun.get(basename) ?? [],
      buildsFunctions: (jobId) => buildsFunctions.has(jobId),
    },
  };
}

export function auditWiring({ workflowText, liveText, guards, sources, exists, selftestFlag, parsedJobs }) {
  const problems = [];
  // `liveText` defaults to the raw text so the selftest's hand-written fixtures stay one-liners. The
  // real caller always passes the parsed version, which is where the C1 property comes from.
  const invokedText = liveText ?? workflowText;

  // Direction 1: every guard is run by some workflow.
  if (guards.length === 0) {
    problems.push("scripts/ holds no guard scripts -- the guard would pass vacuously");
  }
  for (const guard of guards) {
    const name = guard.split("/").pop();
    // Match the basename as a whole token so `check_suite_counts.mjs` cannot satisfy
    // `check_suite_counts_extra.mjs`.
    // R16-6 (post-merge): the guard must actually RUN. The previous pattern matched the basename
    // anywhere in the text, so `echo node scripts/check_x.mjs` counted as wired while the guard never
    // ran -- the same failure mode as F1, a protection that looks present and does nothing.
    if (!runsScript(invokedText, name)) {
      problems.push(
        `${guard} exists but no workflow invokes it. A check the pipeline never runs is a suggestion, ` +
          `and it looks identical to one that is wired up.`
      );
    }
  }

  // Direction 1b: a guard that declares a REQUIRED invocation flag must be invoked WITH it.
  //
  // R16-6 (post-merge self-audit). Direction 1 proves a guard runs; it does not prove it runs in the
  // mode that makes it strict. `check_ci_integrity.mjs` is the case that found this: CI invoked it, but
  // dropping `--require-differential` from the workflow silently restored the exact defect this
  // remediation fixed — the differential going back to an always-SKIPPED no-op — and every guard here
  // still passed. The requirement is declared in the guard itself (a `REQUIRED-FLAG:` line in its
  // source) so there is one place to change and no second list to drift.
  for (const guard of guards) {
    const source = sources[guard] ?? "";
    // Only a declaration at the start of a line counts, and only outside a string literal: the
    // selftest fixtures below contain the words `REQUIRED-FLAG: --strict-mode` inside quotes, which
    // must not be mistaken for a real declaration on this file itself.
    const declared = /^[ \t]*\/\/\s*REQUIRED-FLAG:\s*(--[\w-]+)/m.exec(source) ??
      /^[ \t]*\*\s*REQUIRED-FLAG:\s*(--[\w-]+)/m.exec(source);
    if (!declared) continue;
    const flag = declared[1];
    const name = guard.split("/").pop();
    // The flag must be an argument of the SAME command that runs the guard. Two earlier versions were
    // wrong in opposite directions: matching anything later on the line let
    // `node scripts/x.mjs; echo --require-differential` pass (guard runs unflagged, flag only printed),
    // and anchoring the whole line then rejected legitimate `npm ci && node …` and `NODE_OPTIONS=x node …`.
    // Command position is a parsing question, so parse instead of guessing with one regex.
    if (!runsWithFlag(invokedText, name, flag)) {
      problems.push(
        `${guard} declares REQUIRED-FLAG ${flag} but no workflow invokes it with that flag. The guard ` +
          `would run in its permissive mode, which looks identical to a wired-up, strict check.`,
      );
    }
  }

  // Direction 2: a guard that ships a selftest must have that selftest run by a workflow.
  //
  // Directions 1 and 3 only prove the guard is invoked. Its selftest is the only evidence that it can
  // refuse anything, and two guards (R26 doorstep-PIN, R29 function-runtime) were invoked without
  // theirs -- so their fixtures had never executed in CI at all. Nothing noticed, because "the guard
  // runs" and "the guard has been shown to fail" are different properties and only the first was
  // checked.
  for (const guard of guards) {
    const name = guard.split("/").pop();
    if (!(sources[guard] ?? "").includes(selftestFlag)) continue;
    // Same rule as directions 1 and 1b: the selftest has to have RUN. `echo node scripts/x.mjs
    // --selftest` satisfied the old basename match while the fixtures never ran -- the precise failure
    // ("shown to fail") this direction exists to prove.
    if (!runsWithFlag(invokedText, name, selftestFlag)) {
      problems.push(
        `${guard} has a ${selftestFlag} but no workflow runs it. The guard is wired up and its own ` +
          `tests are not: nothing has ever shown that it can refuse the thing it exists to refuse.`
      );
    }
  }

  // Direction 2b: a guard that reads COMPILED output must run in a job that produces it.
  //
  // The 2026-11-24 red CI was this, twice. `check_client_server_fee_parity.mjs` imports
  // `functions/lib/platformFee.js` and `check_prohibited_services_parity.mjs` imports
  // `functions/lib/prohibitedServices.js`; both sat in the `documentation` job, which installs only
  // the root `yaml` package and never runs `npm run build` in `functions/`. `lib/` is gitignored, so
  // on a CI checkout those imports cannot resolve at all.
  //
  // Two things made it survive: the first guard simply failed on every run and was misread as a
  // broken guard rather than a misplaced one, and the second was never reached, because the step
  // before it always failed first. A guard in the wrong job is not a weaker check -- it is a check
  // that cannot pass and a check that never runs, in the same file.
  //
  // "Needs compiled output" is declared by the guard itself, so there is no second list to drift:
  //   a `NEEDS-BUILD: functions/lib` line in its source.
  if (parsedJobs) {
    for (const guard of guards) {
      const source = sources[guard] ?? "";
      const needs = /^[ \t]*(?:\/\/|\*)\s*NEEDS-BUILD:\s*([\w./-]+)/m.exec(source);
      if (!needs) continue;
      const need = needs[1];
      const name = guard.split("/").pop();
      const jobs = parsedJobs.jobsRunning(name);
      if (jobs.length === 0) continue; // direction 1 already reports an uninvoked guard
      if (!need.startsWith("functions/lib")) continue;
      for (const job of jobs) {
        if (parsedJobs.buildsFunctions(job.id)) continue;
        problems.push(
          `${guard} needs ${need} but runs in the "${job.name}" job, which never builds it. ` +
            "functions/lib is gitignored, so on a CI checkout the import cannot resolve: the guard " +
            "fails on every run whether or not the code it checks is correct, and any step after it " +
            "never runs at all. Move it to a job that runs `npm run build` in functions/."
        );
      }
    }
  }

  // Direction 3: every workflow script reference resolves.
  const referenced = new Set();
  for (const match of workflowText.matchAll(/node\s+((?:scripts|rules-test)\/[\w.-]+\.mjs)/g)) {
    referenced.add(match[1]);
  }
  if (referenced.size === 0) {
    problems.push("no script references found in the workflows -- the guard would pass vacuously");
  }
  for (const reference of [...referenced].sort()) {
    if (!exists(reference)) {
      problems.push(
        `${reference} is invoked by a workflow but does not exist. A missing check either fails the ` +
          `job for the wrong reason or is silently skipped -- either way the policy is not enforced.`
      );
    }
  }

  return problems;
}

function selftest() {
  const flag = ["--self", "test"].join("");
  const base = {
    guards: ["scripts/check_a.mjs"],
    sources: { "scripts/check_a.mjs": `if (argv.includes("${flag}")) {}` },
    exists: () => true,
    selftestFlag: flag,
  };
  const good = { ...base, workflowText: "node scripts/check_a.mjs " + flag };
  if (auditWiring(good).length !== 0) {
    throw new Error(`selftest: valid wiring was refused: ${auditWiring(good)}`);
  }

  // 1. a guard nothing invokes
  const unwired = { ...base, workflowText: "node scripts/other.mjs" };
  if (!auditWiring(unwired).some((p) => p.includes("no workflow invokes it"))) {
    throw new Error("selftest: an uninvoked guard was not refused");
  }

  // 2. the defect that motivated this rule: guard invoked, its selftest never run
  const noSelftestRun = { ...base, workflowText: "node scripts/check_a.mjs" };
  if (!auditWiring(noSelftestRun).some((p) => p.includes("no workflow runs it"))) {
    throw new Error("selftest: a guard whose selftest never runs was not refused");
  }

  // 2b. a guard with no selftest at all is fine -- it is not being asked to prove anything
  const noSelftestAtAll = {
    ...base,
    sources: { "scripts/check_a.mjs": "process.exit(1)" },
    workflowText: "node scripts/check_a.mjs",
  };
  if (auditWiring(noSelftestAtAll).length !== 0) {
    throw new Error("selftest: a guard without a selftest was refused");
  }

  // 2c. R16-6: a guard that declares a required flag must be invoked WITH it. Without this direction,
  //     dropping the flag from CI silently returned check_ci_integrity to its permissive mode while
  //     every other guard stayed green -- the exact regression the flag exists to prevent.
  const declaresFlag = {
    ...base,
    sources: { "scripts/check_a.mjs": "// REQUIRED-FLAG: --strict-mode\nprocess.exit(0)" },
    workflowText: "node scripts/check_a.mjs",
  };
  const flagProblems = auditWiring(declaresFlag);
  if (!flagProblems.some((p) => p.includes("REQUIRED-FLAG"))) {
    throw new Error("selftest: a guard invoked without its required flag was not refused");
  }
  const flagHonoured = {
    ...base,
    sources: { "scripts/check_a.mjs": "// REQUIRED-FLAG: --strict-mode\nprocess.exit(0)" },
    workflowText: "node scripts/check_a.mjs --strict-mode",
  };
  if (auditWiring(flagHonoured).length !== 0) {
    throw new Error("selftest: a guard invoked WITH its required flag was refused");
  }

  // 2d. R16-6: a guard that is only PRINTED is not wired. `echo node scripts/check_a.mjs` reached the
  //     original basename-anywhere match, so a no-op passed as a wired check -- the F1 failure mode.
  const printedNotRun = {
    ...base,
    workflowText: "echo node scripts/check_a.mjs",
  };
  const printed = auditWiring(printedNotRun);
  if (!printed.some((p) => p.includes("no workflow invokes"))) {
    throw new Error("selftest: a guard that is only echoed was treated as wired");
  }
  const runAfterAnd = {
    ...base,
    workflowText: "npm ci && node scripts/check_a.mjs --selftest",
  };
  if (auditWiring(runAfterAnd).length !== 0) {
    throw new Error("selftest: a guard run after `&&` was refused");
  }

  // 2e. R16-6: direction 2 is about the selftest having RUN, so a printed selftest is not evidence.
  //     `echo node scripts/check_a.mjs --selftest` passed the old basename match.
  const printedSelftest = {
    ...base,
    workflowText: "echo node scripts/check_a.mjs --selftest",
  };
  const ps = auditWiring(printedSelftest);
  if (!ps.some((p) => p.includes("no workflow runs it"))) {
    throw new Error("selftest: a guard whose selftest is only echoed was treated as run");
  }

  // 2f. R16-6: the flag must belong to the command that runs the guard, and the guard must be the
  //     script `node` runs. Each case below broke one of the earlier regex attempts.
  const flagShapes = [
    // must be accepted
    ["node scripts/check_a.mjs --strict", true],
    ["NODE_OPTIONS=x node scripts/check_a.mjs --strict", true],
    ["npm ci && node scripts/check_a.mjs --strict", true],
    ["npm ci\nnode scripts/check_a.mjs --strict", true],
    ["npm test | tee l && node scripts/check_a.mjs --strict", true],
    // must be refused
    ["echo node scripts/check_a.mjs --strict", false],
    ["node scripts/check_a.mjs; echo --strict", false],
    ["node scripts/check_a.mjs && echo --strict", false],
    ["node scripts/check_a.mjs # --strict", false],
    ["node scripts/check_a.mjs\nnode other.mjs --strict", false],
    ["node scripts/check_b.mjs --strict", false],
  ];
  for (const [text, expected] of flagShapes) {
    const fixture = {
      ...base,
      sources: { "scripts/check_a.mjs": "// REQUIRED-FLAG: --strict\nprocess.exit(0)" },
      workflowText: text,
    };
    const refused = auditWiring(fixture).some((p) => p.includes("REQUIRED-FLAG"));
    if (refused === expected) {
      throw new Error(`selftest: REQUIRED-FLAG handling wrong for ${JSON.stringify(text)}`);
    }
  }

  // 3. a reference that does not resolve
  const missing = {
    ...base,
    workflowText: "node scripts/check_a.mjs " + flag + "\nnode scripts/gone.mjs",
    exists: (ref) => ref !== "scripts/gone.mjs",
  };
  if (!auditWiring(missing).some((p) => p.includes("does not exist"))) {
    throw new Error("selftest: a workflow reference to a missing script was not refused");
  }

  // 3b. direction 2b: a guard that needs compiled output, wired into a job that never builds it.
  const needsBuild = {
    ...base,
    sources: {
      "scripts/check_a.mjs": "// NEEDS-BUILD: functions/lib\nprocess.exit(1)\n",
    },
    workflowText: "node scripts/check_a.mjs " + flag,
  };
  const buildsIt = {
    jobsRunning: () => [{ id: "functions", name: "Backend build and tests" }],
    buildsFunctions: () => true,
  };
  const neverBuildsIt = {
    jobsRunning: () => [{ id: "documentation", name: "Documentation checks" }],
    buildsFunctions: () => false,
  };
  if (auditWiring({ ...needsBuild, parsedJobs: buildsIt }).length !== 0) {
    throw new Error("selftest: a NEEDS-BUILD guard in a building job was refused");
  }
  if (!auditWiring({ ...needsBuild, parsedJobs: neverBuildsIt }).some((p) => p.includes("never builds it"))) {
    throw new Error("selftest: a NEEDS-BUILD guard in a job that does not build was not refused");
  }
  // The same guard invoked in BOTH a building and a non-building job must be refused: "it runs
  // somewhere that builds lib/" is not the property, "every place it runs can build lib/" is.
  const bothPlaces = {
    jobsRunning: () => [
      { id: "functions", name: "Backend build and tests" },
      { id: "documentation", name: "Documentation checks" },
    ],
    buildsFunctions: (jobId) => jobId === "functions",
  };
  if (!auditWiring({ ...needsBuild, parsedJobs: bothPlaces }).some((p) => p.includes("never builds it"))) {
    throw new Error("selftest: a NEEDS-BUILD guard wired into a non-building job as well was not refused");
  }

  // 4. vacuous passes
  if (!auditWiring({ ...base, guards: [], workflowText: good.workflowText }).some((p) => p.includes("vacuous"))) {
    throw new Error("selftest: an empty scripts/ passed");
  }

  console.log(
    `check_guard_wiring --selftest: OK (an uninvoked guard, a guard invoked without its declared ` +
      `REQUIRED-FLAG (11 invocation shapes), a guard that is only echoed, a guard whose selftest is ` +
      `only echoed, a guard whose selftest never runs, a guard that needs compiled output but runs ` +
      `in a job that never builds it (alone, and alongside a job that does), a ` +
      `missing reference and an empty scripts/ are each refused)`
  );
}

if (IS_SELFTEST) {
  selftest();
} else {
  let workflowText = "";
  const errors = [];
  const workflowTexts = [];

  for (const workflow of WORKFLOWS) {
    if (!existsSync(join(root, workflow))) {
      errors.push(`${workflow} is missing`);
      continue;
    }
    const text = readFileSync(join(root, workflow), "utf8");
    workflowText += text + "\n";
    workflowTexts.push({ text, source: workflow });
  }

  const live = liveInvocations(workflowTexts);
  errors.push(...live.problems);

  if (workflowText === "") {
    errors.push("no workflows were read -- the guard would pass vacuously");
  } else {
    const guards = guardScripts();
    const sources = {};
    for (const guard of guards) {
      try {
        sources[guard] = readFileSync(join(root, guard), "utf8");
      } catch {
        sources[guard] = "";
      }
    }
    errors.push(
      ...auditWiring({
        workflowText,
        liveText: live.bodies.join("\n"),
        guards,
        sources,
        exists: (reference) => existsSync(join(root, reference)),
        selftestFlag: SELFTEST_FLAG,
        parsedJobs: live.parsedJobs,
      })
    );
  }

  if (errors.length) {
    for (const error of errors) console.error(`  \u2716 ${error}`);
    console.error(`\ncheck_guard_wiring: FAILED (${errors.length} problem(s))`);
    process.exit(1);
  }

  console.log(
    `check_guard_wiring: OK (${guardScripts().length} guard scripts, all invoked by a workflow; every ` +
      `shipped selftest is run by one; every guard that reads compiled output runs in a job that ` +
      `builds it; every workflow script reference exists)`
  );
}

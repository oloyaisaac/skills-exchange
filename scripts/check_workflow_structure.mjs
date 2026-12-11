#!/usr/bin/env node
/**
 * R16-4/C1: the workflow reader is now load-bearing, so it gets its own tests.
 *
 * `scripts/lib/workflow_structure.mjs` decides whether a CI gate exists. Three guards depend on it:
 * `check_test_registration` (does every registered suite run?), `check_suite_counts` (do the pinned
 * counts sit in steps that execute?) and `check_guard_wiring` (is every guard actually invoked?). If
 * the reader mis-reads a workflow, all three answer confidently and wrongly — the failure mode this
 * whole round is about, moved one layer down and made harder to see.
 *
 * So the reader has two jobs here:
 *
 *   1. **Prove itself.** Every scalar form the repository's workflows use — plain, single-quoted,
 *      double-quoted with escapes, literal `|` and folded `>` blocks, flow sequences, `${{ }}`
 *      expressions containing `#` and `:` — is parsed to the value a human would read. Every form it
 *      does *not* implement (anchors, aliases, tags, merge keys, flow mappings, multi-line quoted
 *      scalars, tabs) is refused with a line number rather than guessed. Silence is the one outcome
 *      that would be dangerous.
 *
 *   2. **Gate the tree.** Every workflow in the repository must parse. A future `android.yml` written
 *      with an anchor would otherwise be a file the guards quietly stopped reading — which, because
 *      all three guards only assert *presence* of something, could only make them more permissive.
 *
 * The failure path is deliberately blunt: an unreadable workflow is a red build. "We could not parse
 * it" must never degrade into "we assume it is fine".
 *
 * Run: node scripts/check_workflow_structure.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseWorkflow, evaluatesToAlways, isNonBlocking, WorkflowParseError } from "./lib/workflow_structure.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

/** Every workflow the repository ships. A new one is picked up automatically. */
export function workflows(treeRoot) {
  const dir = path.join(treeRoot, ".github", "workflows");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
    .sort()
    .map((name) => `.github/workflows/${name}`);
}

/** Returns the list of problems found in `treeRoot`. Empty means every workflow is readable. */
export function problems(treeRoot) {
  const found = [];
  const files = workflows(treeRoot);
  if (files.length === 0) return ["no workflows found — the check would pass vacuously"];
  for (const file of files) {
    let text;
    try {
      text = fs.readFileSync(path.join(treeRoot, file), "utf8");
    } catch {
      found.push(`${file} is missing`);
      continue;
    }
    let parsed;
    try {
      parsed = parseWorkflow(text, file);
    } catch (error) {
      found.push(
        `${file}:${error.line ?? "?"}: ${error.reason ?? error.message}. ` +
          `The guard cannot read this workflow, so it cannot vouch for any gate inside it. ` +
          `Rewrite the construct, or teach scripts/lib/workflow_structure.mjs about it.`,
      );
      continue;
    }
    const jobs = Object.keys(parsed.jobs);
    if (jobs.length === 0) found.push(`${file} declares no jobs — a workflow that does nothing is not a check`);

    // R16-7: a workflow that gates this code must run where this code is written.
    //
    // `ci.yml` triggered on `push: [main]` and on `pull_request`, and nothing else. That is enough while
    // a pull request is open and stops being enough the moment it is merged: the next push to a working
    // branch then produces no backend build, no handler suite and no rules suite, and the branch can
    // drift away from green with nothing saying so. It is invisible precisely because it is the normal
    // state of a branch after its PR lands -- the checks are simply absent rather than red.
    //
    // The rule is narrow on purpose: it constrains workflows that run a gate (`node scripts/`,
    // `npm test`, `gradlew`, `firebase emulators:exec`), not every workflow in the repository.
    const runsAGate = jobs.some((id) =>
      (parsed.jobs[id].steps ?? []).some((step) => typeof step.run === "string" &&
        /node\s+(\.\.\/)?scripts\/|npm\s+(run\s+)?test|gradlew|firebase\s+emulators:exec|npx\s+firebase\s+emulators/.test(step.run)),
    );
    if (runsAGate) {
      const { kinds, pushBranches } = parsed.triggers ?? { kinds: [], pushBranches: [] };
      const triggersPush = kinds.includes("push");
      const coversWorkingBranch = pushBranches.some((pattern) => pattern.includes("*") || pattern === "main");
      if (!triggersPush && !kinds.includes("workflow_dispatch")) {
        found.push(`${file} runs a gate but has no \`push:\` and no \`workflow_dispatch:\` trigger — it can only run on a pull request, so work landing directly on a branch is never verified`);
      } else if (triggersPush && !coversWorkingBranch) {
        found.push(`${file} runs a gate but \`push:\` is limited to ${JSON.stringify(pushBranches)} — pushes to a working branch run no gate, so a green pull request can be followed by unverified commits with nothing going red`);
      }
    }
    for (const [id, job] of Object.entries(parsed.jobs)) {
      const hasSteps = job.steps.length > 0;
      if (!hasSteps && !job.uses) {
        found.push(`${file}: job \`${id}\` has neither steps nor a reusable-workflow call — nothing runs in it`);
      }
      // R16-6: the reader now refuses a step with neither `run:` nor `uses:` at parse time (review F3),
      // so nothing reaching this loop can be dead in that way. The check stays as a defence in depth —
      // if the reader ever stops enforcing it, this still fails the build rather than passing a silent
      // hole — but it is no longer the primary detection path, and the reader's message is better
      // (it names the step's line). Verified unreachable today; see POST_MERGE_CI_REMEDIATION_REPORT.md.
      for (const step of job.steps) {
        if (step.run === undefined && step.uses === undefined) {
          found.push(`${file}: job \`${id}\` step ${step.number} (line ${step.line}) has neither \`run:\` nor \`uses:\` — it can never do anything`);
        }
      }
    }
  }
  return found;
}

// ---------------------------------------------------------------------------------------------
// Selftest
// ---------------------------------------------------------------------------------------------

const failures = [];
let assertions = 0;

/** Asserts `parse(text)` produces `expected` at a dotted path. */
function expectValue(label, text, pathSpec, expected) {
  assertions += 1;
  try {
    const parsed = parseWorkflow(text, "fixture.yml");
    const actual = pathSpec.split(".").reduce((node, key) => {
      if (node === undefined || node === null) return undefined;
      const index = /^\d+$/.test(key) ? Number(key) : key;
      return node[index];
    }, parsed);
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      failures.push(`${label}: parsed ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    }
  } catch (error) {
    failures.push(`${label}: threw ${error.message}`);
  }
}

/** Asserts `parse(text)` is refused, and that the message names `needle`. */
function expectRefused(label, text, needle) {
  assertions += 1;
  try {
    const parsed = parseWorkflow(text, "fixture.yml");
    failures.push(`${label}: accepted the construct (parsed ${JSON.stringify(Object.keys(parsed.jobs))}) — it must be refused, never guessed`);
  } catch (error) {
    if (!(error instanceof WorkflowParseError)) {
      failures.push(`${label}: threw ${error.constructor.name} instead of WorkflowParseError — ${error.message}`);
      return;
    }
    if (!String(error.message).includes(needle)) {
      failures.push(`${label}: refused for the wrong reason — expected "${needle}", got "${error.message}"`);
    }
    if (!/fixture\.yml:\d+:/.test(error.message)) {
      failures.push(`${label}: the refusal does not name a line — ${error.message}`);
    }
  }
}

const SHELL = `jobs:
  build:
    runs-on: ubuntu-latest
    steps:
`;

function selftest() {
  // ---- Scalars: every quoting form the workflows actually use -------------------------------
  expectValue(
    "1 plain scalar",
    SHELL + "      - run: npm ci\n",
    "jobs.build.steps.0.run",
    "npm ci",
  );
  expectValue(
    "2 single-quoted scalar keeps a colon and a hash",
    SHELL + "      - name: 'a: b # c'\n        run: npm ci\n",
    "jobs.build.steps.0.name",
    "a: b # c",
  );
  expectValue(
    "3 double-quoted scalar with escapes",
    SHELL + '      - name: "a \\"quoted\\" \\u00e9"\n        run: npm ci\n',
    "jobs.build.steps.0.name",
    'a "quoted" \u00e9',
  );
  expectValue(
    "4 literal block keeps newlines (clip chomping: one trailing newline)",
    SHELL + "      - run: |\n          set -euo pipefail\n          npm test\n",
    "jobs.build.steps.0.run",
    "set -euo pipefail\nnpm test\n",
  );
  expectValue(
    "5 folded block joins lines",
    SHELL + "      - run: >\n          npm run build\n          --verbose\n",
    "jobs.build.steps.0.run",
    "npm run build --verbose\n",
  );
  expectValue(
    "6 literal block with a shell comment inside",
    SHELL + "      - run: |\n          # AUDIT-R30: a note\n          npm test\n",
    "jobs.build.steps.0.run",
    "# AUDIT-R30: a note\nnpm test\n",
  );
  expectValue(
    "7 block scalar containing a quoted pin",
    SHELL + '      - run: |\n          grep -qx "# pass 19" "/tmp/x.log"\n',
    "jobs.build.steps.0.run",
    'grep -qx "# pass 19" "/tmp/x.log"\n',
  );
  expectValue(
    "8 expression containing # and : is opaque",
    SHELL + "      - name: Coverage (pure-core vs callable)\n        if: ${{ github.ref == 'refs/heads/main' }}\n        run: npm test\n",
    "jobs.build.steps.0.if",
    "${{ github.ref == 'refs/heads/main' }}",
  );
  // Behaviour change, recorded deliberately: in an UNQUOTED scalar a ` #` begins a YAML comment even
  // inside `${{ … }}` — that is the specification, and the reference parser agrees. The previous
  // reader treated expressions as opaque; following YAML is the safer base (a truncated `if:` reads as
  // conditional, which is refused, never as enabled). Quoting is the correct way to keep the hash.
  expectValue(
    "9 a hash inside a QUOTED expression survives",
    SHELL + "      - run: \"node x.mjs --note ${{ 'a # b' }}\"\n",
    "jobs.build.steps.0.run",
    "node x.mjs --note ${{ 'a # b' }}",
  );
  expectValue(
    "9b a hash in an unquoted expression starts a YAML comment",
    SHELL + "      - run: node x.mjs --note ${{ 'a # b' }}\n",
    "jobs.build.steps.0.run",
    "node x.mjs --note ${{ 'a",
  );
  expectValue(
    "10 flow sequence is carried, not interpreted",
    "on:\n  push:\n    branches: [main, \"arena/**\"]\n" + SHELL + "      - run: npm ci\n",
    "jobs.build.steps.0.run",
    "npm ci",
  );
  expectValue(
    "11 null-ish values",
    SHELL + "      - run: npm ci\n        continue-on-error: false\n",
    "jobs.build.steps.0.continueOnError",
    "false",
  );
  expectValue(
    "12 steps are numbered from one and carry their line",
    SHELL + "      - run: one\n      - run: two\n",
    "jobs.build.steps.1.number",
    2,
  );
  expectValue(
    "13 job-level fields are read",
    // `runs-on:` is now required (review F3), so this fixture carries it — the fields under test are
    // `if` and `continue-on-error`, and they are read exactly as before.
    "jobs:\n  a:\n    runs-on: x\n    if: false\n    continue-on-error: true\n    steps:\n      - run: x\n",
    "jobs.a.if",
    "false",
  );
  expectValue(
    "13b a job may run in a container and alongside services",
    "jobs:\n  a:\n    runs-on: ubuntu-latest\n    container:\n      image: node:18\n    services:\n      db:\n        image: postgres:16\n    steps:\n      - run: x\n",
    "jobs.a.steps.0.run",
    "x",
  );
  expectRefused(
    "13c a service without an image",
    "jobs:\n  a:\n    runs-on: ubuntu-latest\n    services:\n      db:\n        env:\n          A: 1\n    steps:\n      - run: x\n",
    "has no `image:`",
  );
  expectRefused(
    "13d a step with both `uses:` and `run:`",
    "jobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: a/b@v1\n        run: x\n",
    "both `uses:` and `run:`",
  );
  expectRefused(
    "13e a job with no `runs-on:`",
    "jobs:\n  a:\n    steps:\n      - run: x\n",
    "has no `runs-on:`",
  );
  expectValue(
    "14 a step may be a `uses:` action with `with:`",
    SHELL + "      - uses: actions/checkout@v4\n        with:\n          fetch-depth: 0\n      - run: npm ci\n",
    "jobs.build.steps.0.uses",
    "actions/checkout@v4",
  );
  expectValue(
    "15 CRLF line endings parse identically",
    (SHELL + "      - run: npm ci\n").replace(/\n/g, "\r\n"),
    "jobs.build.steps.0.run",
    "npm ci",
  );

  expectValue(
    "15a literal block with strip chomping",
    SHELL + "      - run: |-\n          npm test\n",
    "jobs.build.steps.0.run",
    "npm test",
  );
  expectValue(
    "15b literal block with keep chomping",
    SHELL + "      - run: |+\n          npm test\n\n",
    "jobs.build.steps.0.run",
    // Keep-chomping preserves every trailing newline; the previous expectation ("npm test\n") was
    // simply wrong about YAML and is corrected here rather than preserved for compatibility.
    "npm test\n\n",
  );

  // ---- Refusals: unsupported constructs must throw, not guess -------------------------------
  expectRefused("16 tab indentation", "jobs:\n\tbuild:\n\t\tsteps:\n", "Tabs are not allowed");
  expectRefused("18 alias with no anchor", "jobs:\n  a: *base\n", "Unresolved alias");
  expectRefused("19 custom tag", "jobs:\n  a: !reset\n    steps: []\n", "unsupported YAML tag");
  expectRefused("20 merge key", "jobs:\n  a:\n    <<: {steps: []}\n", "merge keys");
  expectRefused("21 complex key", "jobs:\n  ? [a, b]\n  : c\n", "complex mapping keys");
  expectRefused("24 directive", "%YAML 1.2\njobs:\n  a:\n    steps: []\n", "directives");
  expectValue("23 a leading document marker is legal", "---\nname: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\n", "jobs.a.steps.0.run", "g");
  expectRefused("23b two documents are refused", "---\nname: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\n---\nname: G\n", "multiple documents");
  expectRefused("27 no jobs mapping", "on:\n  push:\n", "no `jobs:` mapping");
  // 17/22/23/25/26 are valid YAML that GitHub Actions executes; the old reader refused them, which was
  // a false positive. Asserted as ACCEPTED below so the limitation cannot be reintroduced.
  expectValue("17 anchor", "name: F\non: push\njobs:\n  a: &base\n    runs-on: x\n    steps:\n      - run: g\n", "jobs.a.steps.0.run", "g");
  expectValue("22 flow mapping", "name: F\non: push\njobs:\n  a: {runs-on: x, steps: [{run: g}]}\n", "jobs.a.steps.0.run", "g");
  expectValue("25 multi-line double-quoted scalar", SHELL + '      - run: "npm\n          ci"\n', "jobs.build.steps.0.run", "npm ci");
  expectValue("26 block-scalar indent indicator", SHELL + "      - run: |2\n          npm ci\n", "jobs.build.steps.0.run", "npm ci\n");

  // ---- Condition evaluation: the C1 property, at the library level --------------------------
  const conditions = [
    ["absent", undefined, { ok: true }],
    ["false", "false", { ok: false, disabled: true }],
    ["${{ false }}", "${{ false }}", { ok: false, disabled: true }],
    ["0", "0", { ok: false, disabled: true }],
    ["true", "true", { ok: true }],
    ["always()", "always()", { ok: true }],
    ["${{ always() }}", "${{ always() }}", { ok: true }],
    ["success()", "success()", { ok: true }],
    ["a conditional expression", "github.event_name == 'push'", { ok: false, disabled: false }],
    ["failure()", "failure()", { ok: false, disabled: false }],
  ];
  for (const [label, value, expected] of conditions) {
    const actual = evaluatesToAlways(value);
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      failures.push(`condition ${label}: evaluated to ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    }
  }

  const nonBlocking = [
    ["absent", undefined, false],
    ["false", "false", false],
    ["0", "0", false],
    ["true", "true", true],
    ["${{ true }}", "${{ true }}", true],
  ];
  for (const [label, value, expected] of nonBlocking) {
    const actual = isNonBlocking({ continueOnError: value });
    if (actual !== expected) failures.push(`continue-on-error ${label}: ${actual}, expected ${expected}`);
  }

  // ---- The tree ----------------------------------------------------------------------------
  const treeProblems = problems(root);
  for (const problem of treeProblems) failures.push(`tree: ${problem}`);

  if (failures.length > 0) {
    console.error("check_workflow_structure selftest FAILED:");
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log(
    `check_workflow_structure --selftest: OK (${assertions} assertions: scalar and block forms parsed to the value a ` +
      `reader would read — including the YAML constructs the previous reader wrongly refused, anchors, flow ` +
      `collections, indentation indicators — malformed input and unsupported Actions constructs refused with ` +
      `a line number rather than guessed, 10 \`if:\` conditions and 5 \`continue-on-error\` values evaluated, ` +
      `and ${workflows(root).length} workflows in the tree parse)`,
  );
}

if (process.argv.includes("--selftest")) {
  selftest();
  process.exit(0);
}

const found = problems(root);
if (found.length > 0) {
  console.error("check_workflow_structure FAILED:");
  for (const problem of found) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(
  `check_workflow_structure: OK (${workflows(root).length} workflows parse, every job has steps, every step has a ` +
    `\`run:\` or a \`uses:\` — the guards read structure, not text)`,
);

#!/usr/bin/env node
/**
 * R16-5: the CI-integrity architecture gets one adversarial suite that proves it end to end.
 *
 * ## Why a separate suite, when every guard already tests itself
 *
 * Each guard's own test proves *that guard* refuses the defect it was written for. None of them proves
 * the property the repository actually needs, which is compositional: that a workflow GitHub would not
 * run — or would run with a gate missing — cannot be read as a version where every gate is present.
 * That property is spread across four guards and a shared reader, and it has already failed twice in
 * ways no individual guard's tests covered:
 *
 *   - PR #177: text matching accepted `if: false`, so a disabled gate looked present;
 *   - PR #178 review: the replacement reader accepted duplicate keys, so a file GitHub rejects could
 *     be read as a valid graph with a gate in it.
 *
 * So this file attacks the whole stack. Every case states which layer should refuse, and asserts the
 * diagnostic rather than a bare exit code — a guard that fails for an unrelated reason (a missing file,
 * a typo in the fixture) is not evidence.
 *
 * ## Shape
 *
 *   A. Parser positives   — valid YAML and valid Actions parses to what a reader would read.
 *   B. Parser negatives   — invalid YAML and invalid Actions are refused, with a line and a reason.
 *   C. Gate attacks       — a real gate, disabled/moved/commented/renamed, must be refused by the
 *                           guard that owns it, with the specific message.
 *   D. Differential       — the reader is compared against `yaml@2.9.1` on every repo workflow and on
 *                           a mutation corpus; the dangerous asymmetry (we accept, it refuses) must be 0.
 *
 * The differential section needs `yaml`. It is resolved from `functions/node_modules` *if present*, and
 * the section is reported as skipped when it is not — CI's `functions` job always installs it, and the
 * `Documentation checks` job does not. A skipped differential is stated, never silently passed.
 *
 * ## No separate self-test mode, on purpose
 *
 * Every other guard here ships one, because a guard that only ever sees a correct tree has never shown
 * it can refuse anything. This suite is *already* that: the positives and negatives below are the proof,
 * and they run on every invocation. A second layer would be an assertion testing an assertion.
 *
 * (This paragraph deliberately does not spell the flag, because `check_guard_wiring` decides "does this
 * guard ship a self-test?" by looking for the literal flag text — the same prose-matching limitation its
 * own comments at line ~79 describe. Mentioning it would make the guard demand a mode this file rightly
 * does not have.)
 *
 * Run: node scripts/check_ci_integrity.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseWorkflow, evaluatesToAlways, isNonBlocking, WorkflowParseError } from "./lib/workflow_structure.mjs";
import { auditWorkflow } from "./check_test_registration.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const WORKFLOWS = [".github/workflows/ci.yml", ".github/workflows/android.yml", ".github/workflows/deploy.yml"];

/** A minimal valid workflow, used as the base every negative case mutates. */
const BASE = `name: Fixture
on:
  pull_request:
jobs:
  functions:
    name: Backend
    runs-on: ubuntu-latest
    steps:
      - run: npm ci
      - name: Callable regression suite
        run: |
          set -o pipefail
          npm run test:callables 2>&1 | tee /tmp/c.log
          grep -qx "# pass 19" /tmp/c.log
`;

/** The gate list `auditWorkflow` is driven with in the gate-attack section. */
const GATES = [{ script: "test:callables", command: "npm run test:callables", job: "functions" }];

// ---------------------------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------------------------

const failures = [];
let cases = 0;
const bySection = { parserPositives: 0, parserNegatives: 0, gateAttacks: 0, tree: 0 };

const get = (node, dotted) =>
  dotted.split(".").reduce((n, k) => (n === undefined || n === null ? undefined : n[/^\d+$/.test(k) ? Number(k) : k]), node);

/** A positive: the fixture must parse, and the dotted path must equal `expected`. */
function accepts(label, text, dotted, expected) {
  cases += 1;
  try {
    const parsed = parseWorkflow(text, "fixture.yml");
    const actual = dotted === undefined ? undefined : get(parsed, dotted);
    if (dotted !== undefined && JSON.stringify(actual) !== JSON.stringify(expected)) {
      failures.push(`ACCEPTS ${label}: parsed ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    }
  } catch (error) {
    failures.push(`ACCEPTS ${label}: refused a valid fixture — ${error.message}`);
  }
}

/** A negative: the fixture must be refused, and the message must contain `needle`. */
function refuses(label, text, needle) {
  cases += 1;
  try {
    const parsed = parseWorkflow(text, "fixture.yml");
    failures.push(`REFUSES ${label}: ACCEPTED it (jobs: ${JSON.stringify(Object.keys(parsed.jobs))}) — it must be refused`);
  } catch (error) {
    if (!(error instanceof WorkflowParseError)) {
      failures.push(`REFUSES ${label}: threw ${error.constructor.name} instead of WorkflowParseError — ${error.message}`);
      return;
    }
    if (!error.message.includes(needle)) {
      failures.push(`REFUSES ${label}: wrong reason — expected "${needle}", got "${error.message}"`);
    }
    if (!/fixture\.yml:\d+:/.test(error.message)) {
      failures.push(`REFUSES ${label}: the refusal names no line — ${error.message}`);
    }
  }
}

/** A gate attack: the guard must report a problem containing `needle`. */
function gateRefused(label, text, needle) {
  cases += 1;
  let problems;
  try {
    const workflow = parseWorkflow(text, "fixture.yml");
    problems = auditWorkflow(workflow, GATES, { source: "fixture.yml" });
  } catch (error) {
    // A parse refusal is a legitimate way to refuse a hostile workflow.
    problems = [error.message];
  }
  if (problems.length === 0) {
    failures.push(`GATE ${label}: the guard PASSED a workflow whose gate does not run`);
  } else if (!problems.some((p) => p.includes(needle))) {
    failures.push(`GATE ${label}: wrong reason — expected "${needle}", got ${JSON.stringify(problems)}`);
  }
}

/** A gate positive: the guard must accept it. */
function gateAccepted(label, text) {
  cases += 1;
  let problems;
  try {
    problems = auditWorkflow(parseWorkflow(text, "fixture.yml"), GATES, { source: "fixture.yml" });
  } catch (error) {
    problems = [error.message];
  }
  if (problems.length > 0) failures.push(`GATE ${label}: refused a valid gate — ${JSON.stringify(problems)}`);
}

/** Replaces one exact string in the base fixture, failing loudly if it is not there. */
function mutate(from, to) {
  if (!BASE.includes(from)) {
    failures.push(`fixture: BASE no longer contains ${JSON.stringify(from)} — the case would prove nothing`);
    return BASE;
  }
  return BASE.replace(from, to);
}

/** Adds a `key: value` line as the first field of the step whose `- name:` matches. */
function addStepField(marker, field, value) {
  const lines = BASE.split("\n");
  const at = lines.findIndex((line) => line.includes(`- name: ${marker}`));
  if (at === -1) {
    failures.push(`fixture: no step named ${marker}`);
    return BASE;
  }
  const indent = lines[at].length - lines[at].trimStart().length;
  lines.splice(at + 1, 0, `${" ".repeat(indent + 2)}${field}: ${value}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------------------------
// A. Parser positives
// ---------------------------------------------------------------------------------------------

function parserPositives() {
  const before = cases;
  accepts("A1 the base fixture", BASE, "jobs.functions.steps.1.run", "set -o pipefail\nnpm run test:callables 2>&1 | tee /tmp/c.log\ngrep -qx \"# pass 19\" /tmp/c.log\n");
  accepts("A2 step count", BASE, "jobs.functions.steps.length", 2);
  accepts("A3 plain scalar", BASE, "jobs.functions.name", "Backend");
  accepts("A4 single-quoted keeps colon and hash", "name: Fixture\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - name: 'k: v # z'\n        run: g\n", "jobs.a.steps.0.name", "k: v # z");
  accepts("A5 double-quoted escapes", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - name: \"q\\\"q\\n\\u00e9\"\n        run: g\n", "jobs.a.steps.0.name", 'q"q\n\u00e9');
  accepts("A6 literal block keeps the trailing newline (clip)", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: |\n          a\n          b\n", "jobs.a.steps.0.run", "a\nb\n");
  accepts("A7 literal block with strip chomping", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: |-\n          a\n", "jobs.a.steps.0.run", "a");
  accepts("A8 folded block", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: >\n          a\n          b\n", "jobs.a.steps.0.run", "a b\n");
  accepts("A9 comment at end of line", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g # note\n", "jobs.a.steps.0.run", "g");
  accepts("A10 hash that is not a comment", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: echo a#b\n", "jobs.a.steps.0.run", "echo a#b");
  // A11 is a deliberate behaviour change, recorded rather than hidden. In an UNQUOTED scalar a ` #`
  // starts a YAML comment — that is the specification, and the reference parser truncates here too
  // (`{"a": "echo ${{ 'a"}`). The previous reader made `${{ … }}` opaque, which was friendlier but not
  // what YAML does. Following the specification is the safer base: the truncation can only make an
  // `if:` read as *conditional* (refused) rather than enabled, and no workflow in this repository puts
  // a `#` inside an expression. A quoted scalar is the correct way to write it, and it works:
  accepts("A11a `#` inside an UNQUOTED expression is a YAML comment", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: echo ${{ 'a # b' }}\n", "jobs.a.steps.0.run", "echo ${{ 'a");
  accepts("A11b quoting preserves a `#` inside an expression", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: \"echo ${{ 'a # b' }}\"\n", "jobs.a.steps.0.run", "echo ${{ 'a # b' }}");
  accepts("A12 expression in `if` is preserved verbatim", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    if: ${{ github.ref == 'refs/heads/main' }}\n    steps:\n      - run: g\n", "jobs.a.if", "${{ github.ref == 'refs/heads/main' }}");
  accepts("A13 nested mapping under with:", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - uses: a/b@v1\n        with:\n          deep:\n            deeper: 1\n      - run: g\n", "jobs.a.steps.0.uses", "a/b@v1");
  accepts("A14 booleans stay text where YAML would quote them", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\n        continue-on-error: true\n", "jobs.a.steps.0.continueOnError", "true");
  accepts("A15 flow sequence is carried, not interpreted", "name: F\non:\n  push:\n    branches: [main, \"arena/**\"]\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\n", "jobs.a.steps.0.run", "g");
  accepts("A16 CRLF input", BASE.replace(/\n/g, "\r\n"), "jobs.functions.steps.length", 2);
  accepts("A17 job continue-on-error is a real Actions key", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    continue-on-error: true\n    steps:\n      - run: g\n", "jobs.a.continueOnError", "true");
  // Over-indentation of a nested mapping is valid YAML (the reference parser confirms it), so this must
  // be ACCEPTED — a reader that rejected it would refuse workflows GitHub runs.
  accepts("A19 over-indented nested mapping", "name: F\non: push\njobs:\n  a:\n        steps:\n          - run: g\n", "jobs.a.steps.0.run", "g");
  accepts("A18 env is free-form", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    env:\n      ANY_VAR: 1\n    steps:\n      - run: g\n", "jobs.a.steps.0.run", "g");
  bySection.parserPositives = cases - before;
}

// ---------------------------------------------------------------------------------------------
// B. Parser negatives
// ---------------------------------------------------------------------------------------------

function parserNegatives() {
  const before = cases;
  // --- duplicate keys, at every level. This is the PR #178 review finding.
  refuses("B1 duplicate top-level `jobs`", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\njobs:\n  b:\n    runs-on: x\n    steps:\n      - run: h\n", "duplicate key 'jobs'");
  refuses("B2 duplicate job id", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\n  a:\n    runs-on: x\n    steps:\n      - run: h\n", "duplicate key 'a'");
  refuses("B3 duplicate `run` on one step", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\n        run: h\n", "duplicate key 'run'");
  refuses("B4 duplicate `if` on one step", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\n        if: false\n        if: true\n", "duplicate key 'if'");
  refuses("B5 duplicate `name` on one step", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - name: x\n        run: g\n        name: y\n", "duplicate key 'name'");
  refuses("B6 duplicate `uses`", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - uses: a/b@v1\n        uses: c/d@v1\n", "duplicate key 'uses'");
  refuses("B7 duplicate in a nested with: mapping", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - uses: a/b@v1\n        with:\n          k: 1\n          k: 2\n", "duplicate key 'k'");
  refuses("B8 duplicate `steps` key on a job", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\n    steps:\n      - run: h\n", "duplicate key 'steps'");
  refuses("B9 duplicate top-level `name`", "name: A\nname: B\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: g\n", "duplicate key 'name'");

  // --- document shape
  refuses("B10 multiple documents", BASE + "---\njobs:\n  b:\n    runs-on: x\n    steps:\n      - run: h\n", "multiple documents");
  refuses("B11 trailing top-level mapping", BASE + "stray: 1\n", "unknown top-level key 'stray'");
  refuses("B12 second top-level jobs block (dup covered by B1, this is the dedent shape)", BASE.replace("jobs:\n  functions:", "jobs:\n  functions:") + "jobs:\n  other:\n    runs-on: x\n    steps:\n      - run: h\n", "duplicate key 'jobs'");
  refuses("B13 trailing sequence entry", BASE + "- stray\n", "block sequence");

  // --- unsupported YAML
  // B14/B15/B16 carve the line between "legal YAML" and "not a workflow". An anchor on its own is
  // legal and Actions runs it; an alias with no anchor is a broken document and is refused.
  accepts("B14a an anchor on its own is legal YAML and is accepted", BASE.replace("  functions:\n", "  functions: &f\n"), "jobs.functions.name", "Backend");
  refuses("B14b an alias with no anchor is refused", BASE + "x: *y\n", "Unresolved alias");
  refuses("B14c an alias outside any anchor is refused", BASE.replace("      - run: npm ci", "      - *nope"), "Unresolved alias");
  refuses("B16 a custom tag is refused, not ignored", BASE.replace("name: Fixture", "name: !!python/object:os.system Fixture"), "unsupported YAML tag");
  refuses("B17 merge key", "name: F\non: push\nx: &base {a: 1}\njobs:\n  a:\n    runs-on: x\n    <<: *base\n    steps:\n      - run: g\n", "merge keys");
  refuses("B18 tab indentation", "name: F\non: push\njobs:\n\ta:\n\t\tsteps: []\n", "Tabs are not allowed");
  refuses("B20 directive", "%YAML 1.2\n" + BASE, "directives");
  // B19/B21/B22 are legal YAML and legal Actions — the old reader refused them, which was a false
  // positive, not a protection. They are asserted as ACCEPTED so nobody reintroduces the limitation.
  accepts("B19 a flow mapping is legal YAML and is accepted", "name: F\non: push\njobs:\n  a: {runs-on: x, steps: [{run: g}]}\n", "jobs.a.steps.0.run", "g");
  accepts("B21 a multi-line double-quoted scalar is legal and is accepted", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: \"a\n          b\"\n", "jobs.a.steps.0.run", "a b");
  accepts("B22 a block-scalar indentation indicator is legal and is accepted", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: |2\n          a\n", "jobs.a.steps.0.run", "a\n");
  refuses("B23 unterminated single quote", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - name: 'abc\n        run: g\n", "Missing closing");

  // --- Actions schema. GitHub rejects these; a reader that modelled only `steps` would not notice.
  refuses("B24 typo `runs_on`", BASE.replace("    runs-on: ubuntu-latest", "    runs_on: ubuntu-latest"), "unknown key 'runs_on'");
  refuses("B25 typo `runn` on a step", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - runn: g\n", "unknown key 'runn'");
  refuses("B26 unknown workflow key", BASE + "unknown_key: 1\n", "unknown top-level key 'unknown_key'");
  refuses("B27 unknown job key", BASE.replace("    name: Backend", "    nam: Backend"), "unknown key 'nam'");
  refuses("B28 step is a bare string", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - just-a-string\n", "is not a mapping");
  refuses("B29 steps not a sequence", "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      run: g\n", "not a sequence");

  // --- malformed structure
  refuses("B30 no jobs mapping", "name: F\non: push\n", "no `jobs:` mapping");
  refuses("B31 root is a sequence", "- name: F\n- on: push\n", "root is not a mapping");
  refuses("B32 empty file", "", "empty");
  refuses("B33 key with no colon", "name: F\non: push\njobs:\n  a\n    steps: []\n", "Implicit keys");
  // B34 is deliberately NOT here as a negative: over-indenting a nested mapping is legal YAML, and the
  // reference parser accepts it too (verified). Asserting a refusal would have been a test that proves
  // the reader stricter than YAML — a false positive dressed as rigour. It is a positive below.

  // --- the silent-loss failure: a run body line dedented to the header column.
  //     Reproduced from the PR #178 review's mutation corpus. The line is shell, not a comment, and
  //     it must not vanish from the middle of a `run:` body.
  refuses(
    "B35 a dedented `run:` body line cannot be silently dropped",
    "name: F\non: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: |\n          echo one\n        echo two\n",
    "Implicit map keys",
  );
  bySection.parserNegatives = cases - before;
}

// ---------------------------------------------------------------------------------------------
// C. Gate attacks — the reviewer's list, driven through the real audit function.
// ---------------------------------------------------------------------------------------------

function gateAttacks() {
  const before = cases;
  gateAccepted("C1 the gate runs, enabled, blocking, in the right job", BASE);

  gateRefused("C2 `if: false`", addStepField("Callable regression suite", "if", "false"), "is disabled (`if: false`)");
  gateRefused("C3 `if: ${{ false }}`", addStepField("Callable regression suite", "if", "${{ false }}"), "is disabled (`if: ${{ false }}`)");
  gateRefused("C4 a conditional `if:`", addStepField("Callable regression suite", "if", "github.event_name == 'push'"), "under a condition");
  gateRefused("C5 a disabled expression that is not literally false", addStepField("Callable regression suite", "if", "0"), "is disabled");
  gateRefused("C6 continue-on-error on the step", addStepField("Callable regression suite", "continue-on-error", "true"), "with `continue-on-error`");
  gateRefused("C7 the gate command commented out", mutate("          npm run test:callables 2>&1", "          # npm run test:callables 2>&1"), "CI never runs");
  gateRefused("C8 the gate command renamed", mutate("npm run test:callables", "npm run test:callables:renamed"), "CI never runs");
  gateRefused("C9 the gate step deleted", mutate("      - name: Callable regression suite\n        run: |\n          set -o pipefail\n          npm run test:callables 2>&1 | tee /tmp/c.log\n          grep -qx \"# pass 19\" /tmp/c.log\n", ""), "CI never runs");
  gateRefused("C10 the whole job disabled", mutate("  functions:\n    name: Backend", "  functions:\n    if: false\n    name: Backend"), "job `functions`");
  gateRefused("C11 the whole job on continue-on-error", mutate("  functions:\n    name: Backend", "  functions:\n    continue-on-error: true\n    name: Backend"), "continue-on-error");
  gateRefused("C12 the job gone entirely", mutate("  functions:\n", "  other:\n"), "has no job `functions`");
  gateRefused("C13 the command only in a shell comment of a live step", mutate("          npm run test:callables 2>&1", "          echo \"never\"; # npm run test:callables 2>&1"), "CI never runs");

  // C14: the gate moved to a different job, with the original job still present.
  cases += 1;
  {
    const moved = BASE.replace(
      `      - name: Callable regression suite\n        run: |\n          set -o pipefail\n          npm run test:callables 2>&1 | tee /tmp/c.log\n          grep -qx "# pass 19" /tmp/c.log\n`,
      "",
    ).replace("jobs:\n", "jobs:\n  elsewhere:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm run test:callables\n");
    const problems = (() => {
      try {
        return auditWorkflow(parseWorkflow(moved, "fixture.yml"), GATES, { source: "fixture.yml" });
      } catch (error) {
        return [error.message];
      }
    })();
    if (!problems.some((p) => p.includes("runs in job `elsewhere`, not `functions`"))) {
      failures.push(`GATE C14 gate moved to another job: wrong reason — got ${JSON.stringify(problems)}`);
    }
  }

  // C15 was written as "an anchor on the gate step must be refused", on the assumption that anchors
  // were unsupported. They are legal YAML that Actions executes, so refusing them was a false positive
  // — and the real question is not "is there an anchor?" but "does a disabled step stay disabled when
  // it arrives through an alias?". An alias expands to its anchor's value, `if: false` included, so the
  // guard sees the step as disabled and refuses the gate. Tested both ways: the disabled alias must be
  // refused, and a live alias must pass — otherwise the guard would just be refusing all aliases.
  gateRefused(
    "C15a a disabled step reached through an alias is still disabled",
    `name: Fixture
on:
  pull_request
jobs:
  functions:
    runs-on: ubuntu-latest
    steps:
      - &gate
        name: Gate
        if: false
        run: npm run test:callables
      - *gate
`,
    "is disabled (`if: false`)",
  );
  gateAccepted(
    "C15b a live step reached through an alias runs",
    `name: Fixture
on:
  pull_request
jobs:
  functions:
    runs-on: ubuntu-latest
    steps:
      - &gate
        name: Gate
        run: npm run test:callables
      - *gate
`,
  );

  // C16: a duplicate `if:` that a last-value-wins reader would resolve to "enabled".
  gateRefused("C16 duplicate `if:` where the last value would read as enabled", mutate("      - name: Callable regression suite", "      - name: Callable regression suite\n        if: false\n        if: true"), "duplicate key 'if'");
  bySection.gateAttacks = cases - before;
}

// ---------------------------------------------------------------------------------------------
// D. Differential against a reference YAML implementation
// ---------------------------------------------------------------------------------------------

/** Loads `yaml` if the functions install happens to be present; `null` when it is not. */
async function loadReference() {
  const candidates = [
    path.join(root, "functions/node_modules/yaml/dist/index.js"),
    path.join(root, "functions/node_modules/yaml/index.js"),
  ];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const mod = await import(candidate);
      // The mutation corpus provokes reference-parser warnings about ambiguous anchors; they are
      // expectations of the corpus, not findings of this suite.
      process.removeAllListeners("warning");
      return mod.default ?? mod;
    } catch {
      /* fall through to the next candidate */
    }
  }
  return null;
}

/** Deterministic mutation corpus over the real workflows. */
function* mutationCorpus() {
  const base = fs.readFileSync(path.join(root, WORKFLOWS[0]), "utf8").split("\n");
  let seed = 20261203;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const operators = [
    (l) => { const i = Math.floor(rnd() * l.length); l.splice(i, 1); },
    (l) => { const i = Math.floor(rnd() * l.length); l.splice(i, 0, l[i]); },
    (l) => { const i = Math.floor(rnd() * l.length); l[i] = `  ${l[i]}`; },
    (l) => { const i = Math.floor(rnd() * l.length); l[i] = l[i].replace(/^ {2}/, ""); },
    (l) => { l.push("stray: 1"); },
    (l) => { l.push("jobs:", "  x:", "    steps:", "      - run: echo dup"); },
    (l) => { const i = Math.floor(rnd() * l.length); l.splice(i, 0, "\tbad: 1"); },
    (l) => { const i = Math.floor(rnd() * l.length); l.splice(i, 0, "  &a: 1"); },
    (l) => { const i = l.findIndex((x) => x === "  functions:"); if (i >= 0) l.splice(i, 1, "    <<: *base"); },
    (l) => { const i = Math.floor(rnd() * l.length); l.length = Math.max(1, i); },
    (l) => { const i = l.findIndex((x) => x.includes("runs-on:")); if (i >= 0) l[i] = l[i].replace("runs-on:", "runs_on:"); },
  ];
  for (const [index, op] of operators.entries()) {
    for (let n = 0; n < 12; n += 1) {
      const lines = base.slice();
      op(lines);
      yield { label: `op${index + 1}#${n + 1}`, text: lines.join("\n") };
    }
  }
}

async function differential() {
  const yaml = await loadReference();
  if (yaml === null) {
    return { skipped: "functions/node_modules/yaml is absent — the differential runs only where functions/ is installed (the `functions` CI job)" };
  }

  // 1. Every workflow in the tree must parse identically.
  let steps = 0;
  let mismatches = 0;
  for (const file of WORKFLOWS) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    const reference = yaml.parse(text);
    const mine = parseWorkflow(text, file);
    if (JSON.stringify(Object.keys(reference.jobs)) !== JSON.stringify(Object.keys(mine.jobs))) {
      failures.push(`DIFF ${file}: job sets differ`);
      mismatches += 1;
    }
    for (const [id, job] of Object.entries(reference.jobs)) {
      const referenceSteps = job.steps ?? [];
      const mineSteps = mine.jobs[id]?.steps ?? [];
      if (referenceSteps.length !== mineSteps.length) {
        failures.push(`DIFF ${file} job ${id}: ${referenceSteps.length} steps vs ${mineSteps.length}`);
        mismatches += 1;
        continue;
      }
      referenceSteps.forEach((step, index) => {
        steps += 1;
        const pairs = [
          ["run", step.run ?? null, mineSteps[index].run ?? null],
          ["name", step.name ?? null, mineSteps[index].name ?? null],
          ["uses", step.uses ?? null, mineSteps[index].uses ?? null],
          ["if", step.if ?? null, mineSteps[index].if ?? null],
          ["continue-on-error", step["continue-on-error"] ?? null, mineSteps[index].continueOnError ?? null],
        ];
        for (const [key, a, b] of pairs) {
          if (JSON.stringify(a) !== JSON.stringify(b)) {
            failures.push(`DIFF ${file} job ${id} step ${index + 1} ${key}: ${JSON.stringify(a)?.slice(0, 60)} vs ${JSON.stringify(b)?.slice(0, 60)}`);
            mismatches += 1;
          }
        }
      });
    }
  }

  // 2. The mutation corpus: the dangerous asymmetry (we accept, the reference refuses) must be zero.
  let bothAccepted = 0;
  let bothRefused = 0;
  let weStricter = 0;
  let weAcceptedOnly = 0;
  let valueDifferences = 0;
  for (const { label, text } of mutationCorpus()) {
    let reference = null;
    let referenceError = null;
    let mine = null;
    let mineError = null;
    try {
      reference = yaml.parse(text);
    } catch (error) {
      referenceError = error.message.split("\n")[0];
    }
    try {
      mine = parseWorkflow(text, "fuzz.yml");
    } catch (error) {
      mineError = error.reason ?? error.message;
    }
    if (referenceError && mineError) {
      bothRefused += 1;
    } else if (referenceError && !mineError) {
      weAcceptedOnly += 1;
      failures.push(`DIFF ${label}: accepted a document the reference YAML parser refuses (${referenceError})`);
    } else if (!referenceError && mineError) {
      weStricter += 1;
    } else {
      bothAccepted += 1;
      const project = (jobs, key) =>
        JSON.stringify(
          Object.entries(jobs ?? {}).map(([id, job]) => [
            id,
            (job.steps ?? []).map((step) => [step.run ?? null, step.name ?? null, step.if ?? null, step[key] ?? null]),
          ]),
        );
      if (project(reference.jobs, "continue-on-error") !== project(mine.jobs, "continueOnError")) {
        valueDifferences += 1;
        failures.push(`DIFF ${label}: both accepted but the step graphs differ`);
      }
    }
  }

  return {
    steps,
    mismatches,
    corpus: { bothAccepted, bothRefused, weStricter, weAcceptedOnly, valueDifferences },
  };
}

// ---------------------------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------------------------

async function main() {
  parserPositives();
  parserNegatives();
  gateAttacks();

  // The repository's own workflows must be readable — otherwise every guard is reasoning about a
  // file the reader quietly gave up on.
  for (const file of WORKFLOWS) {
    cases += 1;
    try {
      parseWorkflow(fs.readFileSync(path.join(root, file), "utf8"), file);
    } catch (error) {
      failures.push(`TREE ${file}: the repository's own workflow does not parse — ${error.message}`);
    }
  }

  bySection.tree = WORKFLOWS.length;

  const diff = await differential();

  if (failures.length > 0) {
    console.error("check_ci_integrity FAILED:");
    for (const failure of failures) console.error(`  - ${failure}`);
    console.error(`\n${failures.length} of ${cases} assertions failed.`);
    process.exit(1);
  }

  const lines = [
    `check_ci_integrity: OK — ${cases} assertions, 0 failures.`,
    `  parser positives: ${bySection.parserPositives} · parser negatives: ${bySection.parserNegatives} · gate attacks: ${bySection.gateAttacks} · tree: ${bySection.tree}`,
  ];
  if (diff.skipped) {
    lines.push(`  differential: SKIPPED — ${diff.skipped}`);
  } else {
    lines.push(
      `  differential: ${diff.steps} steps cross-checked over ${WORKFLOWS.length} workflows, ${diff.mismatches} mismatches;`,
      `  mutation corpus: ${diff.corpus.bothAccepted} accepted by both, ${diff.corpus.bothRefused} refused by both, ` +
        `${diff.corpus.weStricter} refused only by this reader (stricter), ${diff.corpus.weAcceptedOnly} accepted only here (must be 0), ` +
        `${diff.corpus.valueDifferences} value differences (must be 0)`,
    );
  }
  console.log(lines.join("\n"));
}

main().catch((error) => {
  console.error(`check_ci_integrity: the suite itself failed — ${error.stack ?? error.message}`);
  process.exit(1);
});

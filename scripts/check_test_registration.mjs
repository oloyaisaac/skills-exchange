#!/usr/bin/env node
/**
 * R11-P2-04 / R16-1 / R16-4: a test file that nothing runs is not a test.
 *
 * `functions/package.json` used to enumerate every suite by hand. Adding a `*.test.mjs` and forgetting
 * to edit that list produced a green build and a suite that never ran — false confidence with a
 * passing check in front of it. The list is a glob, and this guard proves the glob is the only thing
 * deciding what runs.
 *
 * ## What this guard checks
 *
 *   1. **Ownership, recursively.** Every `.mjs` under `functions/test/` — at any depth — is matched by
 *      at least one *runner* script, and by at most one. The original implementation enumerated only
 *      `functions/test/` non-recursively, so the three files in `test/callables/` were invisible to
 *      the very check that exists to police them: deleting `test:callables` from `npm test` left the
 *      guard green.
 *   2. **No duplicates.** Two files with the same basename in different suite directories are a copy
 *      that will run twice (this is how a `git mv` plus a merge silently reintroduced 19 tests).
 *   3. **No stale globs.** A runner whose glob matches no file is a rename that broke discovery.
 *   4. **No phantom files.** A runner that names a file which does not exist.
 *   5. **No unknown suites.** A `test:*` script that runs files but is absent from `RUNNERS` means the
 *      guard is not policing it; adding a suite must be a deliberate, reviewed act.
 *   6. **The coverage gate measures the suite it runs.** `test:coverage` measures exactly the
 *      pure-core set the `test` runner executes (R15c-5: split by responsibility, not by exclusion).
 *   7. **CI runs every gate, structurally.** The workflow is parsed (see
 *      `scripts/lib/workflow_structure.mjs`) and each registered script must be invoked by a step that
 *      is enabled, in the job that can run it, and whose failure actually fails the run.
 *   8. **Nothing test-shaped hides in a helper directory.** R16-4.
 *
 * ## Runners vs measurers
 *
 * A *runner* executes a distinct set of files. A *measurer* runs the same files as a runner while
 * collecting coverage — `test:coverage` is a measurer, and a file owned by `test` and measured by
 * `test:coverage` is correct, not a duplicate.
 *
 * ## R16-4: the helper-directory exemption was a hole
 *
 * The previous rule skipped every `.mjs` under `test/support/` before deciding ownership. That was
 * written for `test/support/fakeFirestore.mjs`, an imported helper — but it exempted a *directory*,
 * so `test/support/sneaky.test.mjs` was neither executed by `npm test` nor reported by this guard
 * (PR #177 review, C2: 700 pass, 0 fail, exit 0). An exemption is now a fact about a *file*, declared
 * by name, and a helper is only accepted if something in the suite actually imports it. A file whose
 * name matches the test-file convention is never exempt, wherever it lives. See `helpers()`.
 *
 * Run: node scripts/check_test_registration.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { parseWorkflow, evaluatesToAlways, isNonBlocking } from "./lib/workflow_structure.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

/**
 * The registered suites.
 *
 * `runner: true` means the script executes its file set as a distinct suite. `measurer` names the
 * runner whose file set this script must measure exactly.
 *
 * `ciJob` names the workflow job that is capable of running the script (it has the toolchain), and
 * `ciJobContaining` names a job that must NOT run it — the emulator suites and the pure-unit suite are
 * separated because they need different machinery, and "moved to a job that never runs it" should be a
 * red build, not a technicality.
 *
 * Adding a suite here is the deliberate act that the unknown-suite rule forces.
 */
const RUNNERS = [
  {
    script: "test",
    // The umbrella. It owns the flat pure-core files and additionally runs the callable suite so a
    // single `npm test` executes everything (the 701 callable pin depends on that).
    owns: ["test/*.test.mjs"],
    includes: ["test:callables"],
    ciJob: "functions",
  },
  { script: "test:callables", owns: ["test/callables/*.test.mjs"], ciJob: "functions" },
  { script: "test:handlers", owns: ["test/handlers.emulator.mjs", "test/handlers/*.emulator.mjs"], ciJob: "functions-handlers" },
  { script: "test:sos", owns: ["test/sosDispatchTrigger.emulator.mjs"], ciJob: "sos-dispatch" },
];
const MEASURERS = [{ script: "test:coverage", measures: "test", ciJob: "functions" }];

/** The workflow that must run every gate. */
const WORKFLOW = ".github/workflows/ci.yml";

/** The naming convention. A file that matches it is a test, wherever it lives — no exceptions. */
const TEST_FILE = /\.test\.mjs$/;

/**
 * Directories whose non-test `.mjs` files are imported helpers rather than runnable suites.
 *
 * This is now only a *candidate* list: a file here is exempt solely if it does not match TEST_FILE
 * AND something in the test tree imports it. Renaming `fakeFirestore.mjs` to `fakeFirestore.test.mjs`
 * or leaving it unimported both turn it into a defect.
 */
const HELPER_DIRS = ["test/support/"];

/** Every `.mjs` under `dir`, relative to the repository root, POSIX-separated, sorted. */
function walk(treeRoot, dir) {
  const absolute = path.join(treeRoot, dir);
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isDirectory()) return null;
  const found = [];
  const visit = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const next = path.join(current, entry.name);
      if (entry.isDirectory()) visit(next);
      else if (entry.isFile() && entry.name.endsWith(".mjs")) {
        found.push(path.relative(treeRoot, next).split(path.sep).join("/"));
      }
    }
  };
  visit(absolute);
  return found.sort();
}

/** Expands one `test/…` token against the files that actually exist under `treeRoot`. */
function expand(treeRoot, token) {
  const dir = path.join(treeRoot, "functions", path.posix.dirname(token));
  if (!fs.existsSync(dir)) return [];
  const pattern = path.posix
    .basename(token)
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  const regex = new RegExp(`^${pattern}$`);
  const base = path.posix.dirname(token);
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && regex.test(entry.name))
    .map((entry) => path.posix.join(base, entry.name))
    .sort();
}

/**
 * The `test/…` files a `node --test …` script names, expanded. `null` when the script is absent or is
 * not a `node --test` invocation.
 */
function filesFor(treeRoot, script) {
  if (typeof script !== "string") return null;
  const marker = "node --test ";
  const at = script.indexOf(marker);
  if (at === -1) return null;
  return script
    .slice(at + marker.length)
    .split(/\s+/)
    .filter((token) => token.startsWith("test/"))
    .flatMap((token) => (token.includes("*") ? expand(treeRoot, token) : [token]))
    .sort();
}

/**
 * The helper files the suite legitimately imports.
 *
 * A helper is admitted only when (a) it sits in a declared helper directory, (b) its name does not
 * match the test convention, and (c) at least one test file imports it by path. Condition (c) is what
 * turns "we exempted a folder" into "we exempted a module that is actually used": a helper nothing
 * imports is dead code that could hide a test, and the message says which of the three failed.
 */
function helperAudit(treeRoot, onDisk) {
  const found = [];
  const entries = [];
  const testTree = onDisk; // already repository-relative without the `functions/` prefix
  for (const file of onDisk) {
    if (!HELPER_DIRS.some((dir) => file.startsWith(dir))) continue;
    const absolute = path.join(treeRoot, "functions", file);
    if (!fs.existsSync(absolute)) continue; // a glob named it; phantom files are reported elsewhere
    const imported = testTree.some((other) => {
      if (other === file) return false;
      const source = fs.readFileSync(path.join(treeRoot, "functions", other), "utf8");
      const stem = path.posix.basename(file).replace(/\.mjs$/, "");
      return new RegExp(`(?:^|[\\s/'"])${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.mjs(?![\\w.])`, "m").test(source);
    });
    const isTestName = TEST_FILE.test(file);
    if (isTestName) {
      found.push(
        `${file} matches the test-file convention (*.test.mjs) but sits in a helper directory — nothing runs it and ` +
          `this guard will not exempt it. Move it to a registered suite's glob, or rename it if it is a helper, not a test`,
      );
      continue;
    }
    if (!imported) {
      found.push(
        `${file} is in a helper directory but no test file imports it — an unused helper is where an unrun test hides. ` +
          `Import it, move it to a registered suite, or delete it`,
      );
      continue;
    }
    entries.push(file);
  }
  return { found, entries };
}

/**
 * Every gate the workflow must run, resolved to the commands that invoke it.
 *
 * Derived from the registry: adding a runner or a measurer above adds a line here without editing the
 * workflow, which is what makes the CI check follow the registry rather than a second hardcoded list.
 */
export function ciGates(scripts) {
  const gates = [];
  for (const entry of [...RUNNERS, ...MEASURERS]) {
    if (typeof scripts[entry.script] !== "string") continue;
    gates.push({
      script: entry.script,
      // `npm test` is the only script whose invocation is not `npm run <name>`.
      command: entry.script === "test" ? "npm test" : `npm run ${entry.script}`,
      job: entry.ciJob,
    });
  }
  return gates;
}

/**
 * The executable part of one shell line: a leading comment removed, and a trailing comment removed.
 *
 * R16-5: `echo "never"; # npm run test:callables` is not an invocation. The previous version only
 * skipped lines that STARTED with `#`, so a gate named after a command separator in a comment counted
 * as running — the same class of defect as C1 (text matching a gate that does not execute), just one
 * layer in. The adversarial suite's C13 case found it.
 *
 * The scan is quote-aware because `#` inside `'...'`, `"..."` or `${{ '...' }}` is data, not a comment,
 * and a `#` that does not start a word (`echo a#b`, `--config x#y`) is not a comment either.
 */
function shellCode(line) {
  let quote = null;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quote !== null) {
      if (char === "\\") index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      continue;
    }
    if (char === "#" && (index === 0 || /\s/.test(line[index - 1]))) {
      return line.slice(0, index).trim();
    }
  }
  return line.trim();
}

/**
 * True when a `run:` body actually invokes `command`.
 *
 * Line-based, on purpose. A gate invocation lives on one line in every real workflow (a line
 * continuation before `npm` would be exotic and is caught as "not found"), while shell *comments*
 * must not satisfy the check — including a comment that follows a command separator on the same line,
 * which is why the line is reduced to its executable part first.
 */
function invokes(command) {
  return (body) =>
    String(body)
      .split("\n")
      .some((line) => {
        const code = shellCode(line);
        if (code === "") return false;
        // The command must appear as a whole token: `npm test` must not be satisfied by `npm tests`.
        const at = code.indexOf(command);
        if (at === -1) return false;
        // A gate is invoked as a whole token. Allowed after it: nothing, whitespace, a shell operator,
        // or a quote that closes the string it sits in (`"npm run test:handlers"` inside emulators:exec).
        const after = code.charAt(at + command.length);
        return after === "" || /[\s;&|)#<>'"`]/.test(after);
      });
}

/**
 * Check a parsed workflow against the registered gates.
 *
 * Exported so the selftest can drive it over fixtures — and so `check_suite_counts.mjs` can reuse the
 * same structural facts rather than growing a second, differently-wrong reader.
 */
export function auditWorkflow(workflow, gates, { source = WORKFLOW } = {}) {
  const problems = [];
  const jobs = workflow.jobs ?? {};

  for (const gate of gates) {
    const job = jobs[gate.job];
    if (!job) {
      problems.push(`${source} has no job \`${gate.job}\`, so \`${gate.command}\` (${gate.script}) cannot run — a gate needs the job that owns its toolchain`);
      continue;
    }
    const jobIf = evaluatesToAlways(job.if);
    if (!jobIf.ok) {
      problems.push(
        jobIf.disabled
          ? `job \`${gate.job}\` in ${source} is disabled (\`if: ${job.if}\`) — every gate in it, including \`${gate.command}\`, never runs`
          : `job \`${gate.job}\` in ${source} is conditional (\`if: ${job.if}\`) — a gate that only sometimes runs is not a gate`,
      );
    }
    if (isNonBlocking(job)) {
      problems.push(`job \`${gate.job}\` in ${source} sets \`continue-on-error\` — \`${gate.command}\` failing would not fail the run`);
    }

    const matches = job.steps.filter((step) => step.run !== undefined && invokes(gate.command)(step.run));
    if (matches.length === 0) {
      const elsewhere = Object.entries(jobs).flatMap(([id, other]) =>
        id === gate.job
          ? []
          : other.steps.filter((step) => step.run !== undefined && invokes(gate.command)(step.run)).map(() => id),
      );
      problems.push(
        elsewhere.length > 0
          ? `\`${gate.command}\` (${gate.script}) runs in job \`${elsewhere.join(", ")}\`, not \`${gate.job}\` — the gate must run where its toolchain and its pins are`
          : `CI never runs \`${gate.command}\` (${gate.script}) — a gate the pipeline does not run is a suggestion, not a gate`,
      );
      continue;
    }

    // A duplicate invocation is not a defect: `npm test` deliberately runs twice in this job (once, then
    // three times for the flake check), and more runs is not fewer. What matters is that at least one
    // matching step is live; only when none is do the dead ones get reported, one diagnostic each.
    const live = matches.filter((step) => {
      const condition = evaluatesToAlways(step.if);
      const blocking = !isNonBlocking(step);
      if (condition.ok && blocking) return true;
      const where = `job \`${gate.job}\` step ${step.number} (line ${step.line})`;
      if (!condition.ok) {
        problems.push(
          condition.disabled
            ? `${where} of ${source} runs \`${gate.command}\` but is disabled (\`if: ${step.if}\`) — written down is not the same as executed`
            : `${where} of ${source} runs \`${gate.command}\` under a condition (\`if: ${step.if}\`) — a gate that only sometimes runs is not a gate`,
        );
      }
      if (!blocking) {
        problems.push(`${where} of ${source} runs \`${gate.command}\` with \`continue-on-error\` — its failure would not fail the run`);
      }
      return false;
    });

    // `live` is now non-empty: the gate runs, in an enabled, blocking step, in the right job.
    void live;
  }

  return problems;
}

/** Parses the workflow and audits it. A parse failure is reported, never thrown past the caller. */
export function auditWorkflowText(text, gates, { source = WORKFLOW } = {}) {
  let workflow;
  try {
    workflow = parseWorkflow(text, source);
  } catch (error) {
    return [`${source} could not be read structurally — ${error.message}. An unsupported construct is a red build, not a guess`];
  }
  return auditWorkflow(workflow, gates, { source });
}

/** Returns the list of problems found in `treeRoot`. Empty means the layout is honest. */
export function problems(treeRoot) {
  const found = [];
  const functionsDir = path.join(treeRoot, "functions");
  const pkgPath = path.join(functionsDir, "package.json");
  if (!fs.existsSync(pkgPath)) return [`no ${pkgPath}`];
  const scripts = JSON.parse(fs.readFileSync(pkgPath, "utf8")).scripts ?? {};

  // 0. The test directory must exist. A tree with no tests is not a tree that passes.
  //
  //    `walk` returns repository-relative paths ("functions/test/x.mjs"); the script file sets are
  //    relative to `functions/` ("test/x.mjs"), which is how a `node --test` script names them.
  const walked = walk(treeRoot, "functions/test");
  if (walked === null) return ["no functions/test directory — there is nothing to run and nothing to police"];
  const onDisk = walked.map((file) => file.replace(/^functions\//, ""));

  // 1. A `test:*` script the registry does not know is a suite nobody polices.
  const known = new Set([...RUNNERS.map((r) => r.script), ...MEASURERS.map((m) => m.script)]);
  for (const [name, command] of Object.entries(scripts)) {
    if (!name.startsWith("test")) continue;
    if (name !== "test" && !name.startsWith("test:")) continue;
    if (known.has(name)) continue;
    if (filesFor(treeRoot, command) === null) continue;
    found.push(
      `${name} runs test files but is not registered with this guard — add it to RUNNERS or MEASURERS so it is policed`,
    );
  }

  // 2. Resolve each registered suite to its file set, and check it against what it DECLARES.
  //
  //    Ownership is declared (`owns`), never inferred, because `npm test` is an umbrella: it runs the
  //    callable files as well (`includes: ["test:callables"]`). Inferring "two scripts name this file"
  //    would call the umbrella's intended overlap a duplicate. What matters is that every file has a
  //    declared owner and that no suite has drifted from its declaration.
  const sets = new Map();
  for (const entry of RUNNERS) {
    const files = filesFor(treeRoot, scripts[entry.script]);
    if (files === null) {
      if (!entry.optional) found.push(`functions/package.json has no \`node --test\` ${entry.script} script`);
      continue;
    }
    sets.set(entry.script, files);
    if (files.length === 0) {
      found.push(`npm run ${entry.script} matches no file — the glob is stale after a rename`);
    }
    for (const file of files) {
      if (!fs.existsSync(path.join(functionsDir, file))) {
        found.push(`npm run ${entry.script} names ${file}, which does not exist`);
      }
    }
    // Every file the suite actually runs must fall under one of its declared scopes, or the glob has
    // grown beyond what this guard reviewed. `includes` names a sub-suite whose files the umbrella
    // runs on purpose, so those scopes count too.
    const scopes = [
      ...entry.owns,
      ...(entry.includes ?? []).flatMap((name) => RUNNERS.find((r) => r.script === name)?.owns ?? []),
    ];
    for (const file of files) {
      const declared = scopes.some((glob) => expand(treeRoot, glob).includes(file));
      if (!declared) {
        found.push(
          `${entry.script} runs ${file}, which is outside its declared scope (${entry.owns.join(", ")}) — register the scope deliberately`,
        );
      }
    }
  }
  for (const entry of MEASURERS) {
    const files = filesFor(treeRoot, scripts[entry.script]);
    if (files === null) {
      found.push(`functions/package.json has no \`node --test\` ${entry.script} script`);
      continue;
    }
    sets.set(entry.script, files);
  }

  // 3. Ownership: every runnable file on disk has at least one declared owner, at ANY depth.
  //
  //    The original guard enumerated `functions/test/` non-recursively, so the three files in
  //    `test/callables/` were invisible to the very check that exists to police them.
  //
  //    R16-4: helper directories are audited separately (`helperAudit`) and a file is exempt only if
  //    it is a helper by name AND imported by a test. A helper that is not imported is reported here.
  const helpers = helperAudit(treeRoot, onDisk);
  found.push(...helpers.found);
  const owned = (file) =>
    RUNNERS.filter((entry) => (sets.get(entry.script) ?? []).includes(file)).map((entry) => entry.script);
  for (const file of onDisk) {
    if (helpers.entries.includes(file)) continue;
    const owners = owned(file);
    if (owners.length === 0) {
      found.push(
        `${file} exists but no npm script runs it — add it to a registered suite's glob, never leave it unreachable`,
      );
    }
  }

  // 4. Two files with the same basename in different suite directories are a copy that runs twice.
  const byName = new Map();
  for (const file of onDisk) {
    const name = path.posix.basename(file);
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(file);
  }
  for (const [name, files] of byName) {
    if (files.length > 1) {
      found.push(`${name} appears at ${files.join(" and ")} — a test copied between suites runs twice`);
    }
  }

  // 5. The coverage gate measures exactly the pure-core suite it runs.
  //
  //    This rule used to demand `coverage === test`. That equality is what turned `main` red after
  //    #175: a COVERAGE run that loads `lib/index.js` drags the entry point's entire import graph into
  //    the denominator, so one callable test held a 90% floor hostage to ~40 modules it never
  //    exercised. The honest rule is: coverage measures precisely the pure-core set, and every file
  //    that runs is either measured or explicitly declared a callable suite.
  const unit = sets.get("test") ?? [];
  const callables = sets.get("test:callables") ?? [];
  for (const entry of MEASURERS) {
    const measured = sets.get(entry.script) ?? [];
    const measuredExtra = measured.filter((file) => !unit.includes(file));
    if (measuredExtra.length > 0) {
      found.push(
        `${entry.script} measures ${measuredExtra.join(", ")}, which npm test does not run — coverage would measure a suite that never executes`,
      );
    }
    const unmeasured = unit.filter((file) => !measured.includes(file) && !callables.includes(file));
    if (unmeasured.length > 0) {
      found.push(
        `${unmeasured.join(", ")} runs under npm test but is neither measured by ${entry.script} nor declared a callable suite — measure it, or move it to test/callables`,
      );
    }
  }

  // 6. CI runs every gate, structurally. R16-4/C1.
  const ciPath = path.join(treeRoot, WORKFLOW);
  if (!fs.existsSync(ciPath)) {
    found.push(`no ${WORKFLOW}`);
  } else {
    found.push(
      ...auditWorkflowText(fs.readFileSync(ciPath, "utf8"), ciGates(scripts), { source: WORKFLOW }),
    );
  }

  return found;
}

// ---------------------------------------------------------------------------------------------
// Selftest: build a faithful fixture, then break it in each way the guard claims to detect.
// A guard that cannot fail is decoration, so every rule below is proved by a deliberate defect and
// each assertion names the intended reason rather than merely "it failed".
// ---------------------------------------------------------------------------------------------

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "test-registration-"));
  const failures = [];
  try {
    const copy = (relative) => {
      const target = path.join(tmp, relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(root, relative), target);
    };
    const write = (relative, content) => {
      const target = path.join(tmp, relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
    };
    const readPkg = () => JSON.parse(fs.readFileSync(path.join(tmp, "functions/package.json"), "utf8"));
    const writePkg = (pkg) => fs.writeFileSync(path.join(tmp, "functions/package.json"), JSON.stringify(pkg, null, 2));

    copy("functions/package.json");
    copy(WORKFLOW);
    // Copy every suite the manifest names, expanded against the REAL tree: `tmp` is still empty, so a
    // glob expanded against it matches nothing and the fixture silently loses the suite.
    for (const script of Object.values(JSON.parse(fs.readFileSync(path.join(root, "functions/package.json"), "utf8")).scripts ?? {})) {
      for (const relative of filesFor(root, script) ?? []) {
        if (fs.existsSync(path.join(root, "functions", relative))) copy(path.posix.join("functions", relative));
      }
    }
    // The helper directory is part of the fixture: the legal-helper cases below need it to be present
    // and imported, or they prove nothing.
    for (const helper of walk(root, "functions/test") ?? []) {
      const relative = helper.replace(/^functions\//, "");
      if (HELPER_DIRS.some((dir) => relative.startsWith(dir))) copy(helper);
    }

    let cases = 0;
    const expectFail = (label, mutate, needle) => {
      cases += 1;
      const backup = fs.readFileSync(path.join(tmp, "functions/package.json"), "utf8");
      const ciBackup = fs.readFileSync(path.join(tmp, WORKFLOW), "utf8");
      const cleanup = mutate();
      let found;
      try {
        found = problems(tmp);
      } finally {
        if (cleanup) cleanup();
        fs.writeFileSync(path.join(tmp, "functions/package.json"), backup);
        fs.writeFileSync(path.join(tmp, WORKFLOW), ciBackup);
      }
      if (found.length === 0) {
        failures.push(`${label}: the guard PASSED — it cannot detect this defect`);
      } else if (!found.some((message) => message.includes(needle))) {
        failures.push(`${label}: failed for the wrong reason (expected a message containing "${needle}", got: ${found.join(" | ")})`);
      }
    };

    /** Asserts a fixture shape is ACCEPTED, with no diagnostic at all. */
    const expectPass = (label, mutate) => {
      cases += 1;
      const cleanup = mutate();
      let found;
      try {
        found = problems(tmp);
      } finally {
        if (cleanup) cleanup();
      }
      if (found.length > 0) {
        failures.push(`${label}: the guard REFUSED a legitimate layout (${found.join(" | ")})`);
      }
    };

    /** Rewrites the fixture workflow's text in one place. */
    const editCi = (from, to) => {
      const p = path.join(tmp, WORKFLOW);
      const original = fs.readFileSync(p, "utf8");
      if (!original.includes(from)) {
        failures.push(`fixture: the workflow no longer contains ${JSON.stringify(from)} — the fixture is not faithful`);
        return () => {};
      }
      fs.writeFileSync(p, original.replace(from, to));
      return () => fs.writeFileSync(p, original);
    };

    /**
     * Rewrites the fixture workflow through a function over its lines.
     *
     * Step boundaries are found by indentation, not by string surgery: the earlier version spliced
     * text into the middle of a `- name:` line and produced a fixture that proved something else
     * (a mangled `if:` value, not a disabled step). A fixture that is not the defect named in the
     * label makes the assertion meaningless, so the boundary arithmetic is explicit here.
     */
    const rewriteCi = (mutate) => {
      const p = path.join(tmp, WORKFLOW);
      const original = fs.readFileSync(p, "utf8");
      const lines = original.split("\n");
      const result = mutate(lines.slice(), lines);
      if (result === null) return () => {};
      fs.writeFileSync(p, result.join("\n"));
      return () => fs.writeFileSync(p, original);
    };

    /** `[start, end)` of the step whose `- name:` line contains `marker`, plus the line indent. */
    const stepRange = (lines, marker) => {
      const start = lines.findIndex((line) => /^ {6}- /.test(line) && line.includes(marker));
      if (start === -1) return null;
      const indent = 6;
      let end = lines.length;
      for (let i = start + 1; i < lines.length; i += 1) {
        if (/^ {6}- /.test(lines[i])) { end = i; break; }
        // A job key (`  name:`) or a top-level key ends the job entirely.
        if (lines[i].trim() !== "" && !/^\s{7,}/.test(lines[i]) && !/^ {6}/.test(lines[i])) { end = i; break; }
      }
      return { start, end, indent };
    };

    /** Adds a `key: value` line as the first field of the step containing `marker`. */
    const addStepField = (marker, field, value) =>
      rewriteCi((lines) => {
        const range = stepRange(lines, marker);
        if (range === null) {
          failures.push(`fixture: no step matching ${JSON.stringify(marker)}`);
          return null;
        }
        lines.splice(range.start + 1, 0, `${" ".repeat(range.indent + 2)}${field}: ${value}`);
        return lines;
      });

    // 0. The faithful fixture must pass, or every case below is meaningless.
    const clean = problems(tmp);
    if (clean.length > 0) {
      console.error("selftest: the faithful fixture did not pass:");
      for (const message of clean) console.error(`  - ${message}`);
      process.exit(1);
    }

    // 1. A new unregistered test in a nested directory no glob reaches.
    expectFail(
      "1 unregistered nested test file",
      () => {
        write("functions/test/deep/orphan.test.mjs", "// fixture\n");
        return () => fs.rmSync(path.join(tmp, "functions/test/deep"), { recursive: true, force: true });
      },
      "test/deep/orphan.test.mjs exists but no npm script runs it",
    );

    // 2. A test file assigned to a suite it does not belong to.
    expectFail(
      "2 file assigned to a suite it does not belong to",
      () => {
        const pkg = readPkg();
        const first = (filesFor(root, pkg.scripts["test:callables"]) ?? [])[0];
        pkg.scripts["test:sos"] = `node --test ${first}`;
        writePkg(pkg);
      },
      "outside its declared scope",
    );

    // 3. The callable suite's script removed from package.json entirely.
    expectFail(
      "3 missing callable test script",
      () => {
        const pkg = readPkg();
        delete pkg.scripts["test:callables"];
        writePkg(pkg);
      },
      "no `node --test` test:callables script",
    );

    // 3b. The callable suite's script removed → its files become unreachable.
    expectFail(
      "3b callable files orphaned when the suite is unregistered",
      () => {
        const pkg = readPkg();
        delete pkg.scripts["test:callables"];
        pkg.scripts["test"] = "node --test test/*.test.mjs";
        writePkg(pkg);
      },
      "exists but no npm script runs it",
    );

    // 4. The callable step removed from the CI workflow (the command is renamed to something that
    //    exists nowhere, which is what "deleted the step, left a stub" looks like to a parser).
    expectFail(
      "4 missing callable CI step",
      () => editCi("npm run test:callables", "npm run test:nonexistent"),
      "CI never runs `npm run test:callables`",
    );

    // 5. A renamed registered script must not silently bypass verification.
    expectFail(
      "5 renamed registered script",
      () => {
        const pkg = readPkg();
        pkg.scripts["test:callable"] = pkg.scripts["test:callables"];
        delete pkg.scripts["test:callables"];
        writePkg(pkg);
      },
      "no `node --test` test:callables script",
    );

    // 6. A script that runs test files but the registry does not know.
    expectFail(
      "6 unknown suite declaration",
      () => {
        const pkg = readPkg();
        pkg.scripts["test:extra"] = "node --test test/pricing.test.mjs";
        writePkg(pkg);
      },
      "test:extra runs test files but is not registered",
    );

    // 7. A duplicated test file: same basename in two suite directories.
    expectFail(
      "7 duplicated test file",
      () => {
        const pkg = readPkg();
        const first = (filesFor(root, pkg.scripts.test) ?? [])[0];
        const name = path.posix.basename(first);
        write(`functions/test/callables/${name}`, "// fixture copy\n");
        const pkg2 = readPkg();
        pkg2.scripts["test:callables"] = `${pkg2.scripts["test:callables"]} test/callables/${name}`;
        writePkg(pkg2);
        return () => fs.rmSync(path.join(tmp, "functions/test/callables", name), { force: true });
      },
      "appears at test/",
    );

    // 8. The test directory itself missing.
    expectFail(
      "8 missing test directory",
      () => {
        const moved = path.join(tmp, "functions/test-moved");
        fs.renameSync(path.join(tmp, "functions/test"), moved);
        return () => fs.renameSync(moved, path.join(tmp, "functions/test"));
      },
      "no functions/test directory",
    );

    // 9. A stale glob: the suite matches nothing after a rename.
    expectFail(
      "9 stale callable glob",
      () => {
        const pkg = readPkg();
        pkg.scripts["test:callables"] = "node --test test/callables/nonexistent*.test.mjs";
        writePkg(pkg);
      },
      "npm run test:callables matches no file",
    );

    // 10. Coverage measuring a set the suite does not run.
    expectFail(
      "10 coverage stops measuring the suite",
      () => {
        const pkg = readPkg();
        pkg.scripts["test:coverage"] = pkg.scripts["test:coverage"].replace("test/*.test.mjs", "test/pricing.test.mjs");
        writePkg(pkg);
      },
      "neither measured by test:coverage",
    );

    // 11. Coverage measuring a file that NO suite runs (over-measurement). This is the direction that
    //     actually matters: a coverage run must never include a file the suite does not execute.
    expectFail(
      "11 coverage measures an unrun set",
      () => {
        // Nested in a directory no runner glob reaches, so `npm test` genuinely does not run it.
        write("functions/test/deep/neverRun.test.mjs", "// fixture: owned by nobody\n");
        const pkg = readPkg();
        pkg.scripts["test:coverage"] = `${pkg.scripts["test:coverage"]} test/deep/neverRun.test.mjs`;
        writePkg(pkg);
        return () => fs.rmSync(path.join(tmp, "functions/test/deep"), { recursive: true, force: true });
      },
      "which npm test does not run",
    );

    // ---------------------------------------------------------------------------------------
    // R16-4 / C1: the CI gate is structural. Each case below is a workflow shape that USED to pass
    // the substring check. Every assertion names the diagnostic; a bare nonzero exit would not prove
    // the guard understood *why* the step was dead.
    // ---------------------------------------------------------------------------------------

    // 12. The step is commented out — the WHOLE block, command included. `# npm run test:callables`
    //     is text, not a step; the old substring guard counted it. The step must be discovered as
    //     absent, not as disabled.
    expectFail(
      "12 callable step commented out",
      () =>
        rewriteCi((lines) => {
          const range = stepRange(lines, "Callable regression suite");
          if (range === null) {
            failures.push("fixture: no callable step to comment out");
            return null;
          }
          for (let i = range.start; i < range.end; i += 1) lines[i] = `# ${lines[i]}`;
          return lines;
        }),
      "CI never runs `npm run test:callables`",
    );

    // 12b. The command is commented out on its own line while the step still looks live. This is the
    //      shape the adversarial suite's C13 found: the old `invokes()` skipped only lines that STARTED
    //      with `#`, so `echo x; # npm run test:callables` counted as an invocation. The gate must be
    //      reported as never run, not as present.
    expectFail(
      "12b callable command commented out inside a live step",
      () =>
        rewriteCi((lines) => {
          const range = stepRange(lines, "Callable regression suite");
          if (range === null) {
            failures.push("fixture: no callable step to comment out");
            return null;
          }
          for (let i = range.start; i < range.end; i += 1) {
            if (lines[i].includes("npm run test:callables")) {
              lines[i] = lines[i].replace("npm run test:callables", 'echo skipped; # npm run test:callables');
            }
          }
          return lines;
        }),
      "CI never runs `npm run test:callables`",
    );

    // 13. The step is present but disabled: written down is not executed.
    expectFail(
      "13 callable step disabled with if: false",
      () => addStepField("Callable regression suite", "if", "false"),
      "is disabled (`if: false`)",
    );

    // 14. Disabled via an expression that evaluates to false. Same hole, different spelling.
    expectFail(
      "14 callable step disabled with an equivalent expression",
      () => addStepField("Callable regression suite", "if", "${{ false }}"),
      "is disabled (`if: ${{ false }}`)",
    );

    // 14b. A condition that is not literally false still means the gate sometimes does not run.
    expectFail(
      "14b callable step made conditional",
      () => addStepField("Callable regression suite", "if", "github.event_name == 'push'"),
      "under a condition (`if: github.event_name == 'push'`)",
    );

    // 15. The command is changed to something else.
    expectFail(
      "15 callable command changed",
      () => editCi("npm run test:callables 2>&1", "npm run test:callables:renamed 2>&1"),
      "CI never runs `npm run test:callables`",
    );

    // 16. The step is moved to a job that does not run it. The command exists, in a job with no
    //     `functions/` checkout — the substring check saw the text and passed.
    expectFail(
      "16 callable step moved to the wrong job",
      () =>
        rewriteCi((lines) => {
          const range = stepRange(lines, "Callable regression suite");
          if (range === null) {
            failures.push("fixture: the callable step is missing");
            return null;
          }
          const block = lines.splice(range.start, range.end - range.start);
          // `secret-scan` is a real job with steps at the same indentation as `functions`, so the
          // block moves verbatim: the command is present in the file, in a job with no checkout.
          const job = lines.findIndex((line) => line.trim() === "secret-scan:");
          const stepsAt = lines.findIndex((line, i) => i > job && line.trim() === "steps:");
          if (job === -1 || stepsAt === -1) {
            failures.push("fixture: the secret-scan job has no steps");
            return null;
          }
          lines.splice(stepsAt + 1, 0, ...block);
          return lines;
        }),
      "runs in job `secret-scan`, not `functions`",
    );

    // 17. The step stays in the right job but cannot fail the run.
    expectFail(
      "17 callable step made non-blocking",
      () => addStepField("Callable regression suite", "continue-on-error", "true"),
      "with `continue-on-error`",
    );

    // 18. The whole JOB is disabled. Every gate in it is dead, and the guard must say so once per gate
    //     rather than reporting 4 unrelated "never runs" lines.
    expectFail(
      "18 functions job disabled",
      () => editCi("  functions:\n    name: Backend build and tests", "  functions:\n    if: false\n    name: Backend build and tests"),
      "job `functions` in .github/workflows/ci.yml is disabled (`if: false`)",
    );

    // 19. A construct the reader does not implement must be a red build, never a guessed pass.
    expectFail(
      "19 unsupported workflow construct refused",
      () => editCi("  functions:\n    name: Backend build and tests", "  functions:\n    <<: &base\n      name: merged\n    name: Backend build and tests"),
      "could not be read structurally",
    );

    // ---------------------------------------------------------------------------------------
    // R16-4 / C2: the helper directory. A test-shaped file cannot be exempt, a helper must be used.
    // ---------------------------------------------------------------------------------------

    // 20. A new `.test.mjs` in `test/support/`. This is the C2 defect: it used to pass silently.
    expectFail(
      "20 test file in the helper directory",
      () => {
        write("functions/test/support/sneaky.test.mjs", "// fixture\n");
        return () => fs.rmSync(path.join(tmp, "functions/test/support/sneaky.test.mjs"), { force: true });
      },
      "matches the test-file convention (*.test.mjs) but sits in a helper directory",
    );

    // 21. The same, one directory deeper: the exemption was prefix-based, so a subdirectory of a helper
    //     directory inherited it.
    expectFail(
      "21 nested test file inside a helper subdirectory",
      () => {
        write("functions/test/support/nested/deeper.test.mjs", "// fixture\n");
        return () => fs.rmSync(path.join(tmp, "functions/test/support/nested"), { recursive: true, force: true });
      },
      "test/support/nested/deeper.test.mjs matches the test-file convention",
    );

    // 22. A legitimate helper stays exempt — and the guard says so by ACCEPTING it, which is proved by
    //     the faithful-fixture precondition above. This case proves the *positive* half explicitly:
    //     replacing the helper with an unimported one must fail, so the exemption is not blanket.
    expectFail(
      "22 helper that nothing imports",
      () => {
        write("functions/test/support/orphanHelper.mjs", "export const unused = 1;\n");
        return () => fs.rmSync(path.join(tmp, "functions/test/support/orphanHelper.mjs"), { force: true });
      },
      "is in a helper directory but no test file imports it",
    );

    // 23. A registered test moved into the helper directory: it stops running, so it must not pass.
    expectFail(
      "23 registered test moved into the helper directory",
      () => {
        const pkg = readPkg();
        const first = (filesFor(root, pkg.scripts.test) ?? [])[0];
        const name = path.posix.basename(first);
        fs.renameSync(path.join(tmp, "functions", first), path.join(tmp, "functions/test/support", name));
        return () => fs.renameSync(path.join(tmp, "functions/test/support", name), path.join(tmp, "functions", first));
      },
      "exists but no npm script runs it",
    );

    // 23b. A helper renamed to match the test convention. `fakeFirestore.test.mjs` is still a helper by
    //      content, but by name it is a test nothing runs — the exemption must be by name AND use.
    expectFail(
      "23b helper renamed to look like a test",
      () => {
        const source = path.join(tmp, "functions/test/support/fakeFirestore.mjs");
        const target = path.join(tmp, "functions/test/support/fakeFirestore.test.mjs");
        fs.renameSync(source, target);
        return () => fs.renameSync(target, source);
      },
      "fakeFirestore.test.mjs",
    );

    // 22b. A legitimate helper stays exempt — the positive half of case 22. A file in the helper
    //      directory that does not look like a test and that a test imports is exactly the case the
    //      exemption exists for, and it must produce no diagnostic. (The faithful fixture also
    //      exercises this with the real `fakeFirestore.mjs`; this case makes it explicit.)
    expectPass("22b genuine helper stays exempt", () => {
      write("functions/test/support/fixtureHelper.mjs", "export const helper = 1;\n");
      const target = path.join(tmp, "functions/test/pricing.test.mjs");
      const original = fs.readFileSync(target, "utf8");
      fs.writeFileSync(target, `import { helper } from "./support/fixtureHelper.mjs";\nvoid helper;\n${original}`);
      return () => {
        fs.writeFileSync(target, original);
        fs.rmSync(path.join(tmp, "functions/test/support/fixtureHelper.mjs"), { force: true });
      };
    });

    if (failures.length > 0) {
      console.error("Test-registration guard selftest FAILED:");
      for (const message of failures) console.error(`  - ${message}`);
      process.exit(1);
    }

    console.log(
      `Test-registration guard selftest passed: the faithful fixture passes, all ${cases} cases hold — every deliberate defect is refused for its intended reason, and the one legitimate helper is accepted. ` +
        "Discovery (unregistered nested test, out-of-scope assignment, missing script, orphaned suite files, renamed script, " +
        "unknown suite, duplicate file, missing test directory, stale glob, coverage under-measuring, coverage over-measuring) and " +
        "the CI gate and helper directory (step removed, commented out, `if: false`, `${{ false }}`, conditional, command changed, " +
        "wrong job, continue-on-error, disabled job, unsupported construct, test in the helper directory, nested test in a helper " +
        "subdirectory, unimported helper, registered test moved into a helper, helper renamed to look like a test).",
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// R16-5: the checks below run only when this file IS the program.
//
// `check_ci_integrity.mjs` imports `auditWorkflow` to attack the gate layer directly, and before this
// guard existed that import also executed the whole registration sweep and printed its verdict — a
// library that cannot be imported without side effects is a library no other guard can safely use.
const invokedDirectly = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly && process.argv.includes("--selftest")) {
  selftest();
  process.exit(0);
}

if (invokedDirectly) {
  const found = problems(root);
  if (found.length > 0) {
    console.error("Test-registration guard FAILED:");
    for (const message of found) console.error(`  - ${message}`);
    process.exit(1);
  }
  console.log(
    "Test-registration guard passed: every test file at any depth has a registered owner, no file is duplicated between suites, every suite runs within its declared scope, coverage measures the pure-core set it runs, helper directories hold only imported helpers, and CI runs every registered gate in an enabled, blocking step.",
  );
}

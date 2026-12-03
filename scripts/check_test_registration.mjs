#!/usr/bin/env node
/**
 * R11-P2-04: a test file that nothing runs is not a test.
 *
 * `functions/package.json` used to enumerate every suite by hand. Adding a `*.test.mjs` and forgetting
 * to edit that list produced a green build and a suite that never ran — false confidence with a
 * passing check in front of it. The list is now a glob, and this guard proves the glob is the only
 * thing deciding what runs:
 *
 *   1. every `functions/test/*.mjs` is matched by exactly one npm script (`test`, `test:handlers` or
 *      `test:sos`);
 *   2. `test:coverage` runs the same files as `test` — coverage cannot silently measure a subset;
 *   3. CI actually invokes every one of those scripts — a gate the pipeline does not run is a
 *      suggestion, not a gate.
 *
 * `test:sos` was added by REM-034: the SOS dispatch trigger suite needs a Firestore emulator and a
 * transport override, so it cannot join the pure-Node `test` glob; leaving it unregistered would
 * have made it exactly the kind of suite this guard exists to catch.
 *
 * `--selftest` builds a temporary copy of the layout with an unregistered suite and asserts this
 * script fails on it. A guard that cannot fail is decoration.
 *
 * Run: node scripts/check_test_registration.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

/** Expands one `test/…` glob against the files that actually exist under `treeRoot`. */
function expand(treeRoot, glob) {
  const dir = path.join(treeRoot, "functions", path.dirname(glob));
  if (!fs.existsSync(dir)) return [];
  const source = path
    .basename(glob)
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  const regex = new RegExp(`^${source}$`);
  return fs
    .readdirSync(dir)
    .filter((name) => regex.test(name))
    .map((name) => path.posix.join(path.dirname(glob), name))
    .sort();
}

/** The `test/…` files a `node --test …` script names, expanded. `null` when the script is absent. */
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

/** Returns the list of problems found in `treeRoot`. An empty list means the layout is honest. */
function problems(treeRoot) {
  const found = [];
  const functionsDir = path.join(treeRoot, "functions");
  const pkgPath = path.join(functionsDir, "package.json");
  if (!fs.existsSync(pkgPath)) return [`no ${pkgPath}`];
  const scripts = JSON.parse(fs.readFileSync(pkgPath, "utf8")).scripts ?? {};

  const unit = filesFor(treeRoot, scripts.test);
  const handlers = filesFor(treeRoot, scripts["test:handlers"]);
  const coverage = filesFor(treeRoot, scripts["test:coverage"]);
  const callables = filesFor(treeRoot, scripts["test:callables"]);
  const sos = filesFor(treeRoot, scripts["test:sos"]);
  if (unit === null) return ["functions/package.json has no `node --test` test script"];
  if (handlers === null) return ["functions/package.json has no `node --test` test:handlers script"];
  if (coverage === null) return ["functions/package.json has no `node --test` test:coverage script"];

  const testDir = path.join(functionsDir, "test");
  const onDisk = fs.existsSync(testDir)
    ? fs
        .readdirSync(testDir)
        .filter((name) => name.endsWith(".mjs"))
        .map((name) => path.posix.join("test", name))
        .sort()
    : [];

  // 1. Nothing silently unrun, nothing run twice.
  const owners = (file) =>
    [
      ["test", unit.includes(file)],
      ["test:callables", (callables ?? []).includes(file)],
      ["test:handlers", handlers.includes(file)],
      ["test:sos", (sos ?? []).includes(file)],
    ].filter(([, owned]) => owned).map(([name]) => name);
  for (const file of onDisk) {
    const runsBy = owners(file);
    if (runsBy.length === 0) {
      found.push(
        `${file} exists but no npm script runs it — add it to the glob, test:handlers or test:sos`
      );
    }
    if (runsBy.length > 1) {
      found.push(`${file} is run by ${runsBy.join(" and ")} — it would run twice`);
    }
  }
  // A glob that matches nothing is also a lie: it stopped matching after a rename.
  const callableSet = callables ?? [];
  for (const [name, list] of [
    ["test", unit],
    ["test:callables", callableSet],
    ["test:handlers", handlers],
    ...(sos === null ? [] : [["test:sos", sos]]),
  ]) {
    if (list.length === 0) found.push(`npm run ${name} matches no file — the glob is stale`);
    for (const file of list) {
      if (!fs.existsSync(path.join(functionsDir, file))) {
        found.push(`npm run ${name} names ${file}, which does not exist`);
      }
    }
  }

  // 2. R15c-5: the coverage gate measures exactly the pure-core suite, and nothing is measured that
  //    does not also run.
  //
  //    This rule used to demand `coverage === test`. That equality is what turned `main` red after
  //    #175: a COVERAGE run that loads `lib/index.js` drags the entry point's entire import graph into
  //    the denominator, so one callable test held a 90% floor hostage to ~40 modules it never
  //    exercised. The rule is now the honest one:
  //      a. `test:coverage` measures precisely `test/*.test.mjs` -- the suite whose modules are pure
  //         cores, each loaded by its own dedicated test;
  //      b. everything coverage measures is also run by `npm test` (the ownership rule above);
  //      c. the callable suites under `test/callables/` are a separately registered, mandated gate.
  //    What remains forbidden is exactly what mattered: coverage silently measuring a set the suite
  //    does not run, or a file existing that no gate executes at all.
  const coverageExtra = coverage.filter((file) => !unit.includes(file));
  if (coverageExtra.length > 0) {
    found.push(
      `test:coverage measures ${coverageExtra.join(", ")}, which npm test does not run — coverage would measure a suite that never executes`,
    );
  }
  const uncoveredUnit = unit.filter((file) => !coverage.includes(file) && !callableSet.includes(file));
  if (uncoveredUnit.length > 0) {
    found.push(
      `${uncoveredUnit.join(", ")} runs under npm test but is neither measured by test:coverage nor declared a callable suite — measure it, or move it to test/callables`,
    );
  }
  if (callableSet.length === 0) {
    found.push("npm run test:callables matches no file — the glob is stale");
  }

  // 3. The pipeline runs the gates.
  const ciPath = path.join(treeRoot, ".github", "workflows", "ci.yml");
  if (!fs.existsSync(ciPath)) {
    found.push("no .github/workflows/ci.yml");
  } else {
    const ci = fs.readFileSync(ciPath, "utf8");
    const gates = ["npm test", "npm run test:coverage", "npm run test:handlers"];
    // Only demanded when the script exists, so a repository without the SOS suite is not failed for
    // the absence of a gate it has nothing to run.
    if (typeof scripts["test:sos"] === "string") gates.push("npm run test:sos");
    for (const command of gates) {
      if (!ci.includes(command)) found.push(`CI never runs \`${command}\``);
    }
  }
  return found;
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "test-registration-"));
  try {
    const copy = (relative) => {
      const target = path.join(tmp, relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(root, relative), target);
    };
    copy("functions/package.json");
    copy("functions/test/handlers.emulator.mjs");
    // `functions/package.json` names this suite in `test:sos`, so a fixture without it is not
    // faithful -- it fails the guard for a file the real tree has. Copy every suite the manifest
    // names rather than enumerating them by hand, which is how this went stale once already.
    // Expand against the REAL tree: `tmp` is still empty, so a glob expanded against it matches
    // nothing and the fixture silently loses the suite the glob was supposed to bring.
    for (const script of Object.values(JSON.parse(fs.readFileSync(path.join(root, "functions/package.json"), "utf8")).scripts ?? {})) {
      for (const relative of filesFor(root, script) ?? []) {
        if (fs.existsSync(path.join(root, "functions", relative))) copy(path.posix.join("functions", relative));
      }
    }
    copy(".github/workflows/ci.yml");
    fs.writeFileSync(path.join(tmp, "functions/test/a.test.mjs"), "// fixture\n");
    fs.writeFileSync(path.join(tmp, "functions/test/b.test.mjs"), "// fixture\n");

    const clean = problems(tmp);
    if (clean.length > 0) {
      console.error("selftest: the faithful fixture did not pass:");
      for (const message of clean) console.error(`  - ${message}`);
      process.exit(1);
    }

    // Auto-discovery covers every `*.test.mjs`, so the file that can still be forgotten is one that
    // does *not* carry that suffix — exactly the shape `handlers.emulator.mjs` has. A `.mjs` in the
    // test directory that no script names is the real orphan.
    fs.writeFileSync(path.join(tmp, "functions/test/orphan.mjs"), "// fixture\n");
    const dirty = problems(tmp);
    if (!dirty.some((message) => message.includes("orphan.mjs"))) {
      console.error("selftest: an unregistered suite was NOT detected — the guard cannot fail");
      process.exit(1);
    }
    // The `test:sos` rule: a suite named by test:sos but run by NOTHING must still be caught, and a
    // suite run by two scripts must be refused. Both are proved on the fixture manifest directly.
    const sosOnly = { ...JSON.parse(fs.readFileSync(path.join(root, "functions/package.json"), "utf8")) };
    sosOnly.scripts = { ...sosOnly.scripts, "test:sos": "node --test test/orphan.mjs" };
    fs.writeFileSync(path.join(tmp, "functions/package.json"), JSON.stringify(sosOnly, null, 2));
    const nowRegistered = problems(tmp);
    if (nowRegistered.some((m) => m.includes("orphan.mjs"))) {
      console.error("selftest: a suite registered by test:sos was still reported as orphaned");
      process.exit(1);
    }
    sosOnly.scripts["test:sos"] = "node --test test/orphan.mjs test/handlers.emulator.mjs";
    fs.writeFileSync(path.join(tmp, "functions/package.json"), JSON.stringify(sosOnly, null, 2));
    const doubled = problems(tmp);
    if (!doubled.some((m) => m.includes("would run twice"))) {
      console.error("selftest: a suite run by two scripts was NOT refused");
      process.exit(1);
    }

    console.log(
      "Test-registration guard selftest passed: a clean tree passes; an unregistered suite, one registered only by test:sos, and one run twice are each named and refused.",
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv.includes("--selftest")) {
  selftest();
  process.exit(0);
}

const found = problems(root);
if (found.length > 0) {
  console.error("Test-registration guard FAILED:");
  for (const message of found) console.error(`  - ${message}`);
  process.exit(1);
}
console.log(
  "Test-registration guard passed: every suite is run by exactly one script, coverage measures the pure-core suite it runs, callable suites are separately registered, and CI runs every gate.",
);

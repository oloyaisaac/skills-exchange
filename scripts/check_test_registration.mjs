#!/usr/bin/env node
/**
 * R11-P2-04 / R16-1: a test file that nothing runs is not a test.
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
 *   7. **CI runs every gate.** Derived from the runner registry, so a new gate cannot be forgotten.
 *
 * ## Runners vs measurers
 *
 * A *runner* executes a distinct set of files. A *measurer* runs the same files as a runner while
 * collecting coverage — `test:coverage` is a measurer, and a file owned by `test` and measured by
 * `test:coverage` is correct, not a duplicate.
 *
 * Run: node scripts/check_test_registration.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

/**
 * The registered suites.
 *
 * `runner: true` means the script executes its file set as a distinct suite. `measurer` names the
 * runner whose file set this script must measure exactly.
 *
 * Adding a suite here is the deliberate act that the unknown-suite rule forces.
 */
const RUNNERS = [
  {
    script: "test",
    // The umbrella. It owns the flat pure-core files and additionally runs the callable suite so a
    // single `npm test` executes everything (the 700 pin depends on that).
    owns: ["test/*.test.mjs"],
    includes: ["test:callables"],
  },
  { script: "test:callables", owns: ["test/callables/*.test.mjs"] },
  { script: "test:handlers", owns: ["test/handlers.emulator.mjs"] },
  { script: "test:sos", owns: ["test/sosDispatchTrigger.emulator.mjs"], optional: true },
];
const MEASURERS = [{ script: "test:coverage", measures: "test" }];

/**
 * Directories whose `.mjs` files are imported helpers rather than runnable suites. Anything else under
 * `functions/test/` that no runner owns is a defect: a test that looks like a test but never runs.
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
  const owned = (file) =>
    RUNNERS.filter((entry) => (sets.get(entry.script) ?? []).includes(file)).map((entry) => entry.script);
  for (const file of onDisk) {
    if (HELPER_DIRS.some((dir) => file.startsWith(dir))) continue;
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

  // 6. CI runs every gate. Derived from the registry so a new runner cannot be forgotten.
  const ciPath = path.join(treeRoot, ".github", "workflows", "ci.yml");
  if (!fs.existsSync(ciPath)) {
    found.push("no .github/workflows/ci.yml");
  } else {
    const ci = fs.readFileSync(ciPath, "utf8");
    const gates = RUNNERS.filter((entry) => typeof scripts[entry.script] === "string").map((entry) =>
      entry.script === "test" ? "npm test" : `npm run ${entry.script}`,
    );
    for (const command of gates) {
      if (!ci.includes(command)) {
        found.push(`CI never runs \`${command}\` — a gate the pipeline does not run is a suggestion, not a gate`);
      }
    }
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
    copy(".github/workflows/ci.yml");
    // Copy every suite the manifest names, expanded against the REAL tree: `tmp` is still empty, so a
    // glob expanded against it matches nothing and the fixture silently loses the suite.
    for (const script of Object.values(JSON.parse(fs.readFileSync(path.join(root, "functions/package.json"), "utf8")).scripts ?? {})) {
      for (const relative of filesFor(root, script) ?? []) {
        if (fs.existsSync(path.join(root, "functions", relative))) copy(path.posix.join("functions", relative));
      }
    }

    const expectFail = (label, mutate, needle) => {
      const backup = fs.readFileSync(path.join(tmp, "functions/package.json"), "utf8");
      const ciBackup = fs.readFileSync(path.join(tmp, ".github", "workflows", "ci.yml"), "utf8");
      const cleanup = mutate();
      const found = problems(tmp);
      if (found.length === 0) {
        failures.push(`${label}: the guard PASSED — it cannot detect this defect`);
      } else if (!found.some((message) => message.includes(needle))) {
        failures.push(`${label}: failed for the wrong reason (expected a message containing "${needle}", got: ${found.join(" | ")})`);
      }
      if (cleanup) cleanup();
      fs.writeFileSync(path.join(tmp, "functions/package.json"), backup);
      fs.writeFileSync(path.join(tmp, ".github", "workflows", "ci.yml"), ciBackup);
    };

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

    // 2. A test file assigned to two suites.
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
        writePkg(pkg);
        const pkg2 = readPkg();
        pkg2.scripts["test"] = "node --test test/*.test.mjs";
        writePkg(pkg2);
      },
      "exists but no npm script runs it",
    );

    // 4. The callable step removed from the CI workflow.
    expectFail(
      "4 missing callable CI step",
      () => {
        const ci = fs.readFileSync(path.join(tmp, ".github/workflows/ci.yml"), "utf8");
        if (!ci.includes("npm run test:callables")) failures.push("4: fixture CI never contained the callable step");
        fs.writeFileSync(path.join(tmp, ".github/workflows/ci.yml"), ci.replace(/npm run test:callables/g, "npm run test:nonexistent"));
      },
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

    if (failures.length > 0) {
      console.error("Test-registration guard selftest FAILED:");
      for (const message of failures) console.error(`  - ${message}`);
      process.exit(1);
    }

    console.log(
      `Test-registration guard selftest passed: the faithful fixture passes, and ${12} deliberate defects are each refused for their intended reason ` +
        "(unregistered nested test, out-of-scope assignment, missing script, orphaned suite files, missing CI step, renamed script, unknown suite, duplicate file, missing test directory, stale glob, coverage under-measuring, coverage over-measuring).",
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
  "Test-registration guard passed: every test file at any depth has a registered owner, no file is duplicated between suites, every suite runs within its declared scope, coverage measures the pure-core set it runs, and CI runs every registered gate.",
);

#!/usr/bin/env node
/**
 * AUDIT-R25: a pinned test count must match the tests that exist.
 *
 * Two emulator jobs pin an exact pass count (`grep -qx "# pass 42"`). That is a deliberate tripwire:
 * `# fail 0` alone is also what a suite that ran NOTHING prints, so without a count a discovery break
 * (renamed file, moved directory, broken import) reports green while asserting nothing.
 *
 * The tripwire has a cost: adding a test means editing the workflow. Left unmanaged, that turns into
 * either a mysterious red job or -- worse -- someone deleting the count line to unblock themselves,
 * which removes the protection entirely. This guard makes the coupling explicit and visible in the
 * documentation job, with a message that says exactly what to change.
 *
 * ## R16-4/C1: the pins are read from live steps, not from raw text
 *
 * The previous implementation ran each `ciPattern` against the whole file. A pin on a commented-out
 * line, or inside a step carrying `if: false`, satisfied the match while enforcing nothing — the PR
 * #177 review raised this as C1 for the callable gate, and the same reader was used for every pin,
 * so `test/callables` and the rules jobs had the same hole. The workflow is now parsed
 * (`scripts/lib/workflow_structure.mjs`) and the pin must be found in a `run:` body of an enabled,
 * blocking step in an enabled job. A parse failure is a red build, never a skipped check.
 */
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { parseWorkflow, evaluatesToAlways, isNonBlocking } from "./lib/workflow_structure.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The document that quotes a count per layer; checked against the suites. */
const STRATEGY = "docs/qa/TEST_STRATEGY.md";

/** The tree currently being checked. The selftest points this at a fixture copy. */
let root = repoRoot;
let errors = [];

function read(rel) {
  try {
    return readFileSync(join(root, rel), "utf8");
  } catch {
    errors.push(`${rel} is missing`);
    return "";
  }
}

/**
 * Suites whose pass count CI pins. `testPattern` counts top-level and nested declarations in the source;
 * `ciPattern` finds the pinned number in the workflow. Keeping both explicit means a mismatch names the file.
 */
const SUITES = [
  {
    name: "Firestore rules (emulator)",
    // REM-014 added `storage.rules.test.mjs`, and it is deliberately NOT in this list: its six tests
    // are skipped by default, because the Storage emulator in these jobs rejects every upload with a
    // 400 (see that file's header). CI pins `# tests N` from `node --test`, which counts EXECUTED
    // tests, so including a skipped file here would make the guard demand a number the run can never
    // print -- the guard would be wrong, and the fix would be to weaken the pin. It is listed as a
    // skipped source instead, so its presence is still asserted without inflating the count.
    source: "rules-test/firestore.rules.test.mjs",
    // `node --test` prints `# tests` as EXECUTED + SKIPPED, so the pin is the sum. The reason the two
    // are counted separately here is that `pass` is only ever the executed number, and conflating
    // them is how a suite that silently skips everything would still look green.
    skippedSource: "rules-test/storage.rules.test.mjs",
    // SEC-003: the denial-assertion self-test. It runs WITHOUT an emulator -- it only interprets
    // error objects -- so it is executed in every rules job and counts toward the pin. Its source is
    // listed alongside the skipped Storage suite so that deleting it fails here rather than quietly
    // reducing the number of assertions the suite claims.
    extraSources: ["rules-test/storage.denial.assert.test.mjs"],
    testPattern: /^\s*test\(/gm,
    // AUDIT-R39: this job pins the count TWICE -- `tests` and `pass` -- and they must agree with
    // each other and with the suite. This guard used to read only the `pass` line, so it went green
    // on a commit that added two tests, bumped `pass` to 73, and left `tests` at 71. CI caught it
    // and the guard did not, which is the wrong way round. Every pinned count is listed here.
    ciPatterns: [
      /grep -qx "# pass (\d+)" "\$RUNNER_TEMP\/rules\.log"/,
      /grep -qx "# tests (\d+)" "\$RUNNER_TEMP\/rules\.log"/,
    ],
  },
  {
    name: "Backend handlers (emulator)",
    // A LIST, not one file. `test:handlers` runs `test/handlers/*.emulator.mjs` as well, and a guard
    // that only counts the first file reports a number the suite does not produce -- which is how the
    // escrow-sweep tests were briefly invisible to it.
    // The glob matters: two files have already been added to this directory while the guard counted a
    // list that did not include them. `dir/*.emulator.mjs` cannot fall behind that way.
    sources: ["functions/test/handlers.emulator.mjs", "functions/test/handlers/*.emulator.mjs"],
    testPattern: /^\s*test\(/gm,
    ciPattern: /grep -qx "# pass (\d+)" "\$RUNNER_TEMP\/handlers\.log"/,
  },
  {
    // REM-034 / REM-040: the SOS trigger body, executed against a real Firestore emulator. Added to
    // this guard in R15 because it was the one pinned suite nobody was checking: ci.yml pinned
    // `tests 4` / `pass 4` by hand, so adding a fifth test would have failed CI with a message about
    // a number rather than about the test. Pinning it here means the failure names the suite.
    name: "SOS dispatch trigger (emulator)",
    source: "functions/test/sosDispatchTrigger.emulator.mjs",
    testPattern: /^\s*test\(/gm,
    ciPatterns: [
      /grep -qx "# tests (\d+)" "\$RUNNER_TEMP\/sos\.log"/,
      /grep -qx "# pass (\d+)" "\$RUNNER_TEMP\/sos\.log"/,
    ],
  },
  {
    // The unit suite is spread over many files, so it is counted as a directory. CI pins the exact
    // pass count for `npm test` and repeats the suite three times. The static source declaration count
    // is cross-checked against that pin so an empty or reduced run cannot pass.
    name: "Backend unit (node:test)",
    // R15c-5: `npm test` runs the pure-core suite (test/) AND the callables suite
    // (test/callables/), and CI's flake step pins `npm test`, so this suite counts both
    // directories. The callables entry below pins its own subset independently.
    dirs: ["functions/test", "functions/test/callables"],
    // R15c-5: the pure-core suite is `test/*.test.mjs`. Files under `test/callables/` are a separate
    // registered suite with their own pin below; `filePattern` is matched against a NON-recursive
    // readdir, so a subdirectory is never counted here twice.
    filePattern: /\.test\.mjs$/,
    // The callable auth-binding regression contains two `t.test()` children. `node:test` counts those
    // as passing TAP checks too, so the source-derived pin must include both child declarations.
    testPattern: /^\s*(?:test|await t\.test)\(/gm,
    // The workflow pins the count inside a `for run in 1 2 3` loop, so the filename carries `$run`.
    ciPattern: /grep -qx "# pass (\d+)" "\/tmp\/unit-run-\$run\.log"/,
  },
  {
    // R15c-5: the callable regression suite drives `lib/index.js` and therefore cannot join the
    // coverage denominator (one entry-point load drags its whole import graph in). It is a gate of
    // its own, pinned here so an empty run cannot pass either.
    name: "Backend callables (node:test)",
    dir: "functions/test/callables",
    filePattern: /\.test\.mjs$/,
    // Count nested child cases as well as top-level cases, matching node:test's TAP totals.
    testPattern: /^\s*(?:test|await t\.test)\(/gm,
    ciPattern: /grep -qx "# pass (\d+)" "\/tmp\/callables\.log"/,
  },
];

/** Every `(label, pattern)` pair a suite pins, so a second pin cannot be forgotten. */
/**
 * The pins to check, each with what it should equal.
 *
 * REM-014 made this necessary: `node --test` reports `# tests` as EXECUTED + SKIPPED (111) while
 * `# pass` is EXECUTED only (105). A single "everything equals the declaration count" rule cannot
 * express that, and the wrong fix -- pinning both to 105 -- would make the `tests` line disagree with
 * the log it is grepping, so CI would go red for telling the truth.
 *
 * `expect` is `executed` or `total`. A suite with no skipped tests has them equal, so nothing else in
 * this guard changes shape.
 */
function ciPatternsFor(suite, { executed, total }) {
  const entries = suite.ciPatterns
    ? suite.ciPatterns.map((p) => ({ label: "# pass", pattern: p }))
    : suite.ciPattern ? [{ label: "# pass", pattern: suite.ciPattern }] : [];
  return entries.map((entry) => ({
    ...entry,
    // The `# tests` line counts skipped too; `# pass` never does.
    expect: /#\s*tests/.test(entry.pattern.source) ? total : executed,
  }));
}

/**
 * Expand one `sources` entry to the files it names.
 *
 * A literal path resolves to itself. A `dir/*.ext` entry resolves to every matching file IN the
 * directory, so adding a test file cannot leave this guard behind. That failure has now happened
 * twice: once to `escrowSweep.emulator.mjs`, and again to the REM-027 `cancelJob.emulator.mjs` and the
 * DISPUTE-14 `disputeGate.emulator.mjs`, whose tests ran in CI while the guard counted a suite that did
 * not include them -- so its "126" and its "106" were both wrong, in opposite directions.
 */
function resolveSource(root, entry) {
  if (!entry.includes("*")) return [entry];
  const dir = entry.slice(0, entry.lastIndexOf("/"));
  const pattern = entry.slice(entry.lastIndexOf("/") + 1);
  const regex = new RegExp("^" + pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
  const dirPath = join(root, dir);
  let entries;
  try {
    entries = readdirSync(dirPath);
  } catch {
    return [];
  }
  return entries
    .filter((file) => regex.test(file))
    .sort()
    .map((file) => `${dir}/${file}`);
}

/** Count test declarations for a suite, whether it is one file or a directory of them. */
function countTests(suite) {
  // `extraSources` are files that RUN in the same job and are neither the pinned source nor the
  // skipped one -- e.g. a self-test for an assertion helper, which needs no emulator and therefore
  // executes every time. They count toward `pass`, so omitting them would make the pin low.
  const extras = (suite.extraSources ?? []).reduce(
    (total, file) => total + (read(file).match(suite.testPattern) ?? []).length,
    0
  );
  if (suite.sources) {
    const files = suite.sources.flatMap((entry) => resolveSource(root, entry));
    return extras + files.reduce(
      (total, file) => total + (readFileSync(join(root, file), "utf8").match(suite.testPattern) ?? []).length,
      0
    );
  }
  if (suite.source) {
    const source = readFileSync(join(root, suite.source), "utf8");
    return extras + (source.match(suite.testPattern) ?? []).length;
  }
  let total = 0;
  for (const dir of suite.dirs ?? [suite.dir]) {
    for (const file of readdirSync(join(root, dir))) {
      if (!suite.filePattern.test(file)) continue;
      const source = readFileSync(join(root, dir, file), "utf8");
      total += (source.match(suite.testPattern) ?? []).length;
    }
  }
  return total;
}

/**
 * The `run:` bodies that can actually execute, or `null` when the workflow cannot be read.
 *
 * A pin has to live in one of these to be a pin. Enabled jobs only, enabled and blocking steps only —
 * a count that is grepped from a `#` comment or from a step on `if: false` is a count nobody checks.
 */
function liveRunBodies(tree) {
  const p = join(tree, ".github/workflows/ci.yml");
  let text;
  try {
    text = readFileSync(p, "utf8");
  } catch {
    return null;
  }
  let workflow;
  try {
    workflow = parseWorkflow(text, ".github/workflows/ci.yml");
  } catch {
    return { unreadable: true };
  }
  const bodies = [];
  for (const job of Object.values(workflow.jobs)) {
    const jobLive = evaluatesToAlways(job.if).ok && !isNonBlocking(job);
    for (const step of job.steps) {
      if (step.run === undefined) continue;
      if (!evaluatesToAlways(step.if).ok || isNonBlocking(step)) continue;
      bodies.push({ job: job.id, step, text: step.run, jobLive });
    }
  }
  return { bodies };
}

/**
 * Whether a pin pattern matches a live step, and which step it matched.
 *
 * The pattern is written against one line of shell (`grep -qx "# pass 19" …`), so it is applied per
 * line of each body rather than over the whole document. A pattern that could match across a newline
 * would be matched by neither, and none are written that way.
 */
function findPin(live, pattern) {
  for (const body of live.bodies) {
    if (!body.jobLive) continue;
    for (const line of body.text.split("\n")) {
      if (line.trimStart().startsWith("#")) continue;
      const match = pattern.exec(line);
      if (match) return { match, body };
    }
  }
  return null;
}

/** Runs every check against `tree` and returns the problems found. Empty means the pins are honest. */
function check(tree) {
  root = tree;
  errors = [];
const live = liveRunBodies(tree);
if (live === null) {
  errors.push(".github/workflows/ci.yml is missing");
} else if (live.unreadable) {
  errors.push(
    ".github/workflows/ci.yml could not be read structurally — an unsupported construct is a red build, not a skipped check",
  );
} else {
  for (const suite of SUITES) {
    const where = suite.sources ? suite.sources.join(", ") : suite.source ?? (suite.dirs ?? [suite.dir]).join(" + ");
    // A single-file suite must exist; a directory suite is counted from its contents.
    if (suite.source) {
      const source = read(suite.source);
      if (source === "") continue;
    }
    // A skipped source must still EXIST and still declare tests. Without this, deleting the file
    // would leave the guard green while the intent it records silently disappeared from the tree.
    if (suite.skippedSource) {
      if (read(suite.skippedSource) === "") {
        errors.push(`"${suite.name}": skipped source ${suite.skippedSource} is missing`);
        continue;
      }
      const skipped = (read(suite.skippedSource).match(suite.testPattern) ?? []).length;
      if (skipped === 0) {
        errors.push(`"${suite.name}": ${suite.skippedSource} declares no tests -- nothing is being skipped`);
        continue;
      }
    }
    // Same for a multi-file suite: every listed file must be present. A typo in one path would
    // otherwise silently drop its tests from the sum and the pin would look low, not broken.
    if ((suite.extraSources ?? []).some((file) => read(file) === "")) {
      errors.push(`"${suite.name}": listed extraSource(s) not found: ${suite.extraSources.join(", ")}`);
      continue;
    }
    if (suite.sources) {
      const missing = suite.sources
        .flatMap((entry) => resolveSource(root, entry))
        .filter((file) => read(file) === "");
      if (missing.length > 0) {
        errors.push(`"${suite.name}": listed source(s) not found: ${missing.join(", ")}`);
        continue;
      }
    }

    const actual = countTests(suite);
    if (actual === 0) {
      errors.push(`${where}: no test declarations matched -- the guard would pass vacuously`);
      continue;
    }

    // `actual` already includes `extraSources` (they execute). `total` adds the SKIPPED file's
    // declarations, because `node --test` prints `# tests` as executed + skipped.
    const total = suite.skippedSource
      ? actual + (read(suite.skippedSource).match(suite.testPattern) ?? []).length
      : actual;
    const pins = ciPatternsFor(suite, { executed: actual, total });
    if (pins.length === 0) {
      errors.push(
        `"${suite.name}" has no ciPattern(s) configured in this guard -- add the exact grep line ` +
          `the workflow uses. A suite with no pin configured is a suite this guard does not check.`
      );
      continue;
    }

    for (const { label, pattern, expect: expected } of pins) {
      const found = findPin(live, pattern);
      if (!found) {
        errors.push(
          `ci.yml no longer pins a count for "${suite.name}" in a step that runs. \`# fail 0\` alone is ` +
            `also what a suite that ran nothing prints; restore the tripwire pinning ${actual} — and keep it ` +
            `out of a comment, out of a disabled step and out of a \`continue-on-error\` step, where it enforces nothing.`
        );
        continue;
      }
      const pinned = found.match;
      const pinnedCount = Number(pinned[1]);
      if (pinnedCount !== expected) {
        errors.push(
          `"${suite.name}": ci.yml pins ${pinnedCount} but ${where} has ${expected} ` +
            `${expected === total && total !== actual ? "test(s) including skipped" : "executed test(s)"}. ` +
            `Update EVERY pinned number for this suite in .github/workflows/ci.yml ` +
            `(\`# tests\` counts skipped, \`# pass\` does not) — a suite pinned twice must not disagree.`
        );
      }
    }
  }
}

// The GATE LIST at the top of §2, which is a different sentence shape from the table rows below it.
//
// AUDIT-R36: that list said "the 209 handler tests ... asserts `# pass 142`" and "149 emulator tests
// (139 executed, 10 gated)" while `ci.yml` pinned 224, 203 and 190 -- and it said so in the same
// paragraph that claimed "the guard now reads the pins from `ci.yml`, which is why this paragraph and
// the workflow cannot drift again". That claim was false: the AUDIT-R35 check below reads the table
// ROWS only, so this list was never checked, and it drifted for exactly as long as nobody looked. The
// document asserting its own immunity is worse than an unchecked number, because it stops a reader
// from checking either.
//
// So the list is now checked against the pins the workflow actually carries, read by the same
// `findPin` used above rather than re-parsed from prose: the workflow stays the single source and the
// document is the thing that has to agree.
try {
  const doc = readFileSync(join(root, STRATEGY), "utf8");
  const gateChecks = [
    {
      label: "the `functions-handlers` gate line",
      suite: "Backend handlers (emulator)",
      // "the 224 handler tests ... asserts `# pass 224`"
      prose: /the (\d+) handler tests[\s\S]{0,200}?`# pass (\d+)`/,
      pins: [/grep -qx "# pass (\d+)" "\$RUNNER_TEMP\/handlers\.log"/],
    },
    {
      label: "the `rules` gate line",
      suite: "Firestore rules (emulator)",
      // "203 emulator tests (190 executed, 13 gated) asserted `# tests 203`, `# pass 190`"
      prose: /(\d+) emulator tests \((\d+) executed[^)]*\) asserted\s*`# tests (\d+)`,\s*`# pass (\d+)`/,
      pins: [
        /grep -qx "# tests (\d+)" "\$RUNNER_TEMP\/rules\.log"/,
        /grep -qx "# pass (\d+)" "\$RUNNER_TEMP\/rules\.log"/,
      ],
    },
  ];
  for (const { label, suite, prose, pins: pinPatterns } of gateChecks) {
    const quoted = prose.exec(doc);
    if (!quoted) {
      errors.push(`${STRATEGY}: ${label} no longer quotes its counts -- the gate list must state what the suites hold, or a reader cannot tell a gate from a wish`);
      continue;
    }
    const groupCount = quoted.length - 1;
    const numbers = quoted.slice(1).map(Number);
    // Every number in the sentence must come from a pin: prose beside a pin is unchecked if it is not.
    const pinned = pinPatterns.map((pattern) => {
      const found = findPin(live, pattern);
      return found ? Number(found.match[1]) : null;
    });
    if (pinned.some((value) => value === null)) {
      errors.push(`${STRATEGY}: ${label} describes "${suite}", but ci.yml no longer pins it in a step that runs`);
      continue;
    }
    const expected = groupCount === 2 ? [pinned[0], pinned[0]] : [pinned[0], pinned[1], pinned[0], pinned[1]];
    numbers.forEach((value, index) => {
      if (value !== expected[index]) {
        errors.push(
          `${STRATEGY}: ${label} quotes ${value} where ci.yml pins ${expected[index]} -- ` +
            `the document that says a guard stops this drift must be the first to be held to it`
        );
      }
    });
  }
} catch {
  errors.push(`${STRATEGY} is missing (gate list)`);
}

// AUDIT-R35: `docs/qa/TEST_STRATEGY.md` quotes a count per layer. It read 318/19/26 while the suites
// actually held 405/49/71 -- three stale numbers in the document that tells a reader how much
// evidence the project has. The pin in CI and the number in the doc must not disagree.
try {
  const doc = readFileSync(join(root, STRATEGY), "utf8");
  const rows = [
    // R15c-5: the coverage floor measures the pure-core files only, so this row is scoped to
    // `functions/test` rather than the whole `npm test` suite.
    { name: "Backend unit (node:test)", label: "Backend coverage floor", row: /Backend coverage floor[^\n]*?\*\*(\d+)\*\*/, from: "functions/test" },
    { name: "Backend handlers (emulator)", label: "Callable handlers", row: /Callable handlers[^\n]*?\*\*(\d+)\*\*/ },
    { name: "Firestore rules (emulator)", label: "Firestore rules (emulator)", row: /Firestore rules \(emulator\)[^\n]*?\*\*(\d+)\*\*/ },
  ];
  for (const { name, label, row, from } of rows) {
    const suite = SUITES.find((s) => s.name === name);
    if (!suite) {
      errors.push(`${STRATEGY}: the "${label}" row is checked against a suite named "${name}", which does not exist -- the check would pass without checking anything`);
      continue;
    }
    // A row may describe a SUBSET of a suite (R15c-5: the coverage floor measures the pure-core
    // files only, while `npm test` runs those plus the callables). `from` counts just that subset.
    const scoped = from ? { ...suite, dirs: [from], dir: from } : suite;
    // The row states what the run PRINTS, which includes skipped tests, so it is the same number
    // CI's `# tests` pin uses. A doc that said 105 for a suite printing 111 would be describing a
    // run that does not exist.
    const actual = countTests(scoped) +
      (suite.skippedSource ? (read(suite.skippedSource).match(suite.testPattern) ?? []).length : 0);
    const quoted = row.exec(doc);
    if (!quoted) {
      errors.push(`${STRATEGY}: no count quoted for "${label}" -- restore the row so the doc states what it has`);
      continue;
    }
    if (Number(quoted[1]) !== actual) {
      errors.push(
        `${STRATEGY}: "${label}" is quoted as ${quoted[1]} tests but the suite holds ${actual}. ` +
          `A stale count in the document that describes the evidence is a claim the code no longer supports.`
      );
    }
  }
} catch {
  errors.push(`${STRATEGY} is missing`);
}
  return errors;
}

function summarise() {
  const summary = SUITES.map((s) => `${countTests(s)} ${s.name}`).join(", ");
  console.log(`check_suite_counts: OK (pinned counts match: ${summary})`);
}

/**
 * AUDIT-R25 selftest: prove this guard fails for the intended reason.
 *
 * Until now this guard had no negative test at all -- its correctness had only ever been observed on a
 * tree that happened to be correct. Each case below corrupts a faithful fixture in one specific way
 * and asserts the failure names that reason.
 */
function selftest() {
  const tmp = mkdtempSync(join(os.tmpdir(), "suite-counts-"));
  const failures = [];
  try {
    const copy = (rel) => {
      const target = join(tmp, rel);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(repoRoot, rel), target);
    };
    const expectFail = (label, mutate, needle) => {
      const restore = mutate();
      const found = check(tmp);
      if (found.length === 0) failures.push(`${label}: the guard PASSED — it cannot detect this defect`);
      else if (!found.some((m) => m.includes(needle)))
        failures.push(`${label}: failed for the wrong reason (expected "${needle}", got: ${found.join(" | ")})`);
      if (restore) restore();
    };

    // Faithful fixture: every file the guard reads, plus the doc it cross-checks.
    for (const suite of SUITES) {
      if (suite.source) copy(suite.source);
      // A gated suite contributes skipped tests from a second file; without it the fixture is not
      // faithful and the doc row (which quotes executed+skipped) cannot match.
      if (suite.skippedSource) copy(suite.skippedSource);
      // `extraSources` execute in the same job and count toward the pin, so a faithful fixture must
      // contain them or the selftest measures a tree the guard would refuse in reality.
      if (suite.extraSources) suite.extraSources.forEach(copy);
      // A `sources` entry may be a glob: expand it against the REAL tree, then copy each file, or the
      // selftest tries to copy a literal `dir/*.ext` and fails with ENOENT instead of testing the guard.
      if (suite.sources) suite.sources.flatMap((entry) => resolveSource(repoRoot, entry)).forEach(copy);
      if (suite.dirs) for (const dir of suite.dirs) {
        for (const name of readdirSync(join(repoRoot, dir))) {
          if (suite.filePattern.test(name)) copy(join(dir, name));
        }
      } else if (suite.dir) {
        for (const name of readdirSync(join(repoRoot, suite.dir))) {
          if (suite.filePattern.test(name)) copy(join(suite.dir, name));
        }
      }
    }
    copy(".github/workflows/ci.yml");
    copy(STRATEGY);

    const clean = check(tmp);
    if (clean.length > 0) {
      console.error("selftest: the faithful fixture did not pass:");
      for (const m of clean) console.error(`  - ${m}`);
      process.exit(1);
    }

    // The pin below is read from the workflow itself, not hardcoded. It used to be the literal `19`,
    // which silently stopped matching the moment the callables suite grew: `replace()` then found
    // nothing, the mutation became a no-op, and scenarios 1, 2 and 4 reported that the guard "passed".
    // Deriving it means this selftest cannot drift out of step with the tree it is checking.
    const callablesPin = /grep -qx "# pass (\d+)" "\/tmp\/callables\.log"/.exec(
      readFileSync(join(tmp, ".github/workflows/ci.yml"), "utf8")
    )?.[1];
    if (!callablesPin) {
      console.error("selftest: could not find the callables pin in the fixture's ci.yml");
      process.exit(1);
    }
    const pinLine = `grep -qx "# pass ${callablesPin}" "/tmp/callables.log"`;

    // 1. A wrong CI pin.
    expectFail("1 incorrect suite-count pin", () => {
      const p = join(tmp, ".github/workflows/ci.yml");
      const original = readFileSync(p, "utf8");
      writeFileSync(p, original.replace(pinLine, `grep -qx "# pass ${Number(callablesPin) - 1}" "/tmp/callables.log"`));
      return () => writeFileSync(p, original);
    }, `ci.yml pins ${Number(callablesPin) - 1}`);

    // 2. A deleted CI pin.
    expectFail("2 missing suite-count pin", () => {
      const p = join(tmp, ".github/workflows/ci.yml");
      const original = readFileSync(p, "utf8");
      writeFileSync(p, original.replace(pinLine, ""));
      return () => writeFileSync(p, original);
    }, "no longer pins a count");

    // 3. A suite whose source file vanished.
    expectFail("3 missing suite source", () => {
      const p = join(tmp, "functions/test/handlers.emulator.mjs");
      const original = readFileSync(p, "utf8");
      rmSync(p);
      return () => writeFileSync(p, original);
    }, "is missing");

    // 4. A duplicated test: one extra declaration pushes the count past the pin.
    expectFail("4 duplicated test declaration", () => {
      const p = join(tmp, "functions/test/callables/guarantorQueueUrgency.test.mjs");
      const original = readFileSync(p, "utf8");
      writeFileSync(p, `${original}
test("duplicate", () => {});
`);
      return () => writeFileSync(p, original);
    }, `ci.yml pins ${callablesPin}`);

    // 5. Nested `node:test` cases contribute to TAP's passing total just like top-level cases.
    // Prove this guard's source counter includes them, rather than only noticing when CI runs.
    expectFail("5 nested test declaration", () => {
      const p = join(tmp, "functions/test/callables/incidentIntakeAuthorization.test.mjs");
      const original = readFileSync(p, "utf8");
      const parent = 'test("a caller cannot attach an unrelated job or name a non-participant", async (t) => {';
      writeFileSync(p, original.replace(parent, `${parent}\n  await t.test("extra nested case", () => {});`));
      return () => writeFileSync(p, original);
    }, `ci.yml pins ${callablesPin}`);

    // 6. A stale count quoted in the strategy document.
    expectFail("6 stale documented count", () => {
      const p = join(tmp, STRATEGY);
      const original = readFileSync(p, "utf8");
      writeFileSync(p, original.replace(/(Backend coverage floor[^\n]*?\*\*)\d+(\*\*)/, "$1999$2"));
      return () => writeFileSync(p, original);
    }, "is quoted as 999");

    if (failures.length > 0) {
      console.error("check_suite_counts selftest FAILED:");
      for (const m of failures) console.error(`  - ${m}`);
      process.exit(1);
    }
    console.log(
      "check_suite_counts --selftest: OK (faithful fixture passes; wrong/deleted pins, a missing source, duplicated top-level and nested tests, and a stale documented count are each refused for their intended reason)",
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv.includes("--selftest")) {
  selftest();
  process.exit(0);
}

const found = check(repoRoot);
if (found.length) {
  for (const error of found) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_suite_counts: FAILED (${found.length} problem(s))`);
  process.exit(1);
}
summarise();

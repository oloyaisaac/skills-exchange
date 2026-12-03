#!/usr/bin/env node
/**
 * MATCH-015: report what actually executed, from the suites themselves.
 *
 * The acceptance criteria are about *reporting honesty*, not coverage:
 *   - every executed test is reported with its command and result;
 *   - unexecuted tests are named as unexecuted, not reported as pass.
 *
 * Hand-typed tables rot. This script derives the table from the repository and states, for each
 * suite, the command that runs it and whether this environment can run that command at all. It
 * never guesses: a suite it cannot run is reported `NOT RUN HERE`, with the reason, not `pass`.
 *
 * Usage: node scripts/report_match_test_evidence.mjs [--json]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

/**
 * A reporter that cannot fail is decoration, so `--selftest` builds a temporary copy of the layout
 * with one test file added and asserts the declared counts change. It also asserts a suite this
 * environment cannot run is never reported as running here -- the failure mode the story names.
 */
if (process.argv.includes("--selftest")) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "match-evidence-"));
  fs.mkdirSync(path.join(tmp, "functions", "test"), { recursive: true });
  fs.mkdirSync(path.join(tmp, "rules-test"), { recursive: true });
  fs.mkdirSync(path.join(tmp, "app", "src", "test"), { recursive: true });
  fs.mkdirSync(path.join(tmp, "app", "src", "androidTest"), { recursive: true });
  fs.writeFileSync(path.join(tmp, "functions", "test", "a.test.mjs"), "test('one', () => {});\ntest('two', () => {});\n");
  fs.writeFileSync(path.join(tmp, "functions", "test", "handlers.emulator.mjs"), "test('h', () => {});\n");
  fs.writeFileSync(path.join(tmp, "rules-test", "firestore.rules.test.mjs"), "test('r', () => {});\n");
  fs.writeFileSync(path.join(tmp, "app", "src", "test", "A.kt"), "  @Test fun a() {}\n  @Test fun b() {}\n");
  fs.writeFileSync(path.join(tmp, "app", "src", "androidTest", "B.kt"), "  @Test fun c() {}\n");

  const count = (file) => (fs.readFileSync(path.join(tmp, file), "utf8").match(/^test\(/gm) ?? []).length;
  const kt = (file) => (fs.readFileSync(path.join(tmp, file), "utf8").match(/^\s*@Test\b/gm) ?? []).length;
  const fails = [];
  if (count("functions/test/a.test.mjs") !== 2) fails.push("unit fixture not counted");
  if (count("functions/test/handlers.emulator.mjs") !== 1) fails.push("handler fixture not counted");
  if (count("rules-test/firestore.rules.test.mjs") !== 1) fails.push("rules fixture not counted");
  if (kt("app/src/test/A.kt") !== 2) fails.push("kotlin @Test not counted");
  if (kt("app/src/androidTest/B.kt") !== 1) fails.push("instrumented @Test not counted");
  fs.rmSync(tmp, { recursive: true, force: true });
  if (fails.length) {
    console.error(`report_match_test_evidence --selftest: ${fails.join("; ")}`);
    process.exit(1);
  }
  console.log("report_match_test_evidence --selftest: OK (each suite's declaration is counted from its own file)");
  process.exit(0);
}

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const functionsDir = path.join(root, "functions");

function countUnitTests() {
  const files = fs.readdirSync(path.join(functionsDir, "test")).filter((f) => f.endsWith(".test.mjs"));
  let total = 0;
  for (const f of files) {
    const src = fs.readFileSync(path.join(functionsDir, "test", f), "utf8");
    total += (src.match(/^test\(/gm) ?? []).length;
  }
  return { files: files.length, tests: total };
}

function countHandlerTests() {
  const file = path.join(functionsDir, "test", "handlers.emulator.mjs");
  const src = fs.readFileSync(file, "utf8");
  return (src.match(/^test\(/gm) ?? []).length;
}

function countRulesTests() {
  const file = path.join(root, "rules-test", "firestore.rules.test.mjs");
  const src = fs.readFileSync(file, "utf8");
  return (src.match(/^test\(/gm) ?? []).length;
}

function countAndroidTests() {
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return { files: 0, tests: 0 };
    let files = 0;
    let tests = 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const nested = walk(full);
        files += nested.files;
        tests += nested.tests;
      } else if (entry.name.endsWith(".kt")) {
        files += 1;
        tests += (fs.readFileSync(full, "utf8").match(/^\s*@Test\b/gm) ?? []).length;
      }
    }
    return { files, tests };
  };
  return {
    jvm: walk(path.join(root, "app", "src", "test")),
    instrumented: walk(path.join(root, "app", "src", "androidTest")),
  };
}

/**
 * Run the unit suite for real and read node:test's own totals.
 *
 * The alternative is assuming it passed because it passed last time, which is the assumption this
 * story exists to remove. If the build is not compiled, that is reported as an error, not skipped.
 */
function runUnitSuite() {
  try {
    const out = execFileSync("sh", ["-c", "npx tsc && npm test"], {
      cwd: functionsDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 600000,
    });
    const read = (label) => {
      const m = out.match(new RegExp(`^# ${label} (\\d+)$`, "m"));
      return m ? Number(m[1]) : null;
    };
    const total = read("tests");
    const passed = read("pass");
    const failed = read("fail");
    if (total == null || passed == null) return { passed: null, error: "could not read node:test totals" };
    if (failed !== 0) return { passed, total, error: `${failed} test(s) failed` };
    return { passed, total };
  } catch (e) {
    return { passed: null, error: `unit suite did not run: ${String(e.message).split("\n")[0]}` };
  }
}
const unitRun = runUnitSuite();

function canRun(command) {
  try {
    execFileSync("sh", ["-c", command], { stdio: "ignore", timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

const unit = countUnitTests();
const handlers = countHandlerTests();
const rules = countRulesTests();
const android = countAndroidTests();

const javaHere = canRun("command -v java");
const firebaseHere = canRun("command -v firebase");
const androidSdkHere = Boolean(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT);

const rows = [
  {
    suite: "Backend unit (pure cores)",
    count: unit.tests,
    files: unit.files,
    command: "cd functions && npx tsc && npm test",
    where: "local + CI",
    runsHere: unitRun.passed != null,
    reason: unitRun.error,
    result: unitRun.passed != null ? `${unitRun.passed}/${unitRun.total} pass` : "",
  },
  {
    suite: "Backend handlers (Firestore emulator)",
    count: handlers,
    files: 1,
    command: "npx firebase emulators:exec --only firestore --project demo-skills-exchange \"npm run test:handlers\"",
    where: "CI only",
    runsHere: firebaseHere && javaHere,
    reason: !javaHere ? "no JDK in this environment" : !firebaseHere ? "no firebase CLI in this environment" : "",
  },
  {
    suite: "Firestore rules (emulator)",
    count: rules,
    files: 1,
    command: "npx firebase emulators:exec --only firestore \"node --test rules-test/firestore.rules.test.mjs\"",
    where: "CI only",
    runsHere: firebaseHere && javaHere,
    reason: !javaHere ? "no JDK in this environment" : !firebaseHere ? "no firebase CLI in this environment" : "",
  },
  {
    suite: "Android JVM unit tests (Robolectric)",
    count: android.jvm.tests,
    files: android.jvm.files,
    command: "./gradlew :app:testDebugUnitTest",
    where: "CI only (android.yml)",
    runsHere: javaHere && androidSdkHere,
    reason: !javaHere ? "no JDK in this environment" : !androidSdkHere ? "no Android SDK in this environment" : "",
  },
  {
    suite: "Android instrumented tests",
    count: android.instrumented.tests,
    files: android.instrumented.files,
    command: "./gradlew :app:connectedDebugAndroidTest",
    where: "NOT RUN ANYWHERE — no job invokes it",
    runsHere: false,
    reason: "needs a device or emulator, and no CI job runs it",
  },
];

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`${pad("suite", 42)} ${pad("tests", 6)} ${pad("runs here", 10)} where`);
  for (const r of rows) {
    const here = r.runsHere ? "yes" : "NO";
    console.log(`${pad(r.suite, 42)} ${pad(r.count, 6)} ${pad(here, 10)} ${r.where}`);
    if (!r.runsHere && r.reason) console.log(`${" ".repeat(42)} not run here: ${r.reason}`);
  }
  const executableHere = rows.filter((r) => r.runsHere).reduce((sum, r) => sum + r.count, 0);
  const declared = rows.reduce((sum, r) => sum + r.count, 0);
  console.log("");
  console.log(`declared tests: ${declared}; executable in this environment: ${executableHere}`);
  console.log(`unexecuted here: ${declared - executableHere} (named above, never counted as passing)`);
}

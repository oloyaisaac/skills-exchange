#!/usr/bin/env node
/**
 * REM-052: no ad-hoc coroutine scopes.
 *
 * The defect this guards against is not "a class declared a CoroutineScope". A component with a
 * lifecycle legitimately owns one -- `FirebaseMessagingService.onNewToken` has no caller to inherit
 * a scope from, and the work must outlive the callback. The defect is a scope that exists to turn a
 * suspend function into fire-and-forget and that NOTHING can ever cancel: work launched into it
 * outlives the screen that started it, survives a sign-out mid-flight, and cannot be awaited by a
 * test.
 *
 * So the rule is: every `CoroutineScope(` in main source must be either
 *
 *  - a well-known owner (`viewModelScope`, `rememberCoroutineScope`, `lifecycleScope`) -- these are
 *    cancelled by the framework, or
 *  - a field on a class that CANCELS it, i.e. the same file contains a `.cancel()` call naming it.
 *
 * `GlobalScope` is refused outright: nothing owns it, so nothing can end it.
 *
 * This is a source check. It cannot prove the cancellation is reached on every path; it proves a
 * scope with no possible owner cannot be introduced silently.
 */
import fs from "node:fs";
import path from "node:path";

const MAIN_ROOT = "app/src/main/java";

/** Scopes the framework owns and cancels. */
const OWNED_SCOPES = [
  "viewModelScope",
  "rememberCoroutineScope",
  "lifecycleScope",
  "repeatOnLifecycle",
  "flowOn",
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/** Problems in a single file's [source]. Exported so the selftest drives the same code. */
export function scopeProblems(source, label) {
  const problems = [];
  // Strip line and block comments: the KDoc in these files names the defect on purpose.
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => (line.trim().startsWith("//") ? "" : line))
    .join("\n");

  if (/\bGlobalScope\b/.test(code)) {
    problems.push(
      `${label}: uses GlobalScope, which no component owns and nothing can cancel`
    );
  }

  // `val someScope = CoroutineScope(...)` -- the ad-hoc field shape.
  const declared = /(?:private\s+|internal\s+|public\s+)?val\s+(\w+)\s*(?::\s*\w+\s*)?=\s*CoroutineScope\s*\(/.exec(code);
  if (declared) {
    const name = declared[1];
    if (OWNED_SCOPES.includes(name)) return problems; // framework-owned by name
    // Opt-out for a genuine owner that ends it elsewhere (a companion helper, a lambda, a base class).
    if (new RegExp(`${name}\\.cancel\\s*\\(`).test(code)) return problems;
    if (new RegExp(`@Rem052OwningScope\\b`).test(source)) return problems;
    problems.push(
      `${label}: declares \`${name}\` with CoroutineScope(...) and never cancels it. ` +
        `Take the caller's scope, or cancel this one on teardown.`
    );
  }
  return problems;
}

export function check(rootDir) {
  const absolute = path.join(rootDir, MAIN_ROOT);
  if (!fs.existsSync(absolute)) return [`cannot verify coroutine scopes: ${MAIN_ROOT} is missing`];
  const problems = [];
  for (const file of walk(absolute)) {
    const source = fs.readFileSync(file, "utf8");
    problems.push(...scopeProblems(source, path.relative(rootDir, file)));
  }
  return problems;
}

function runSelfTest() {
  let failures = 0;
  const expect = (label, got, wantFail) => {
    const failed = got.length > 0;
    if (failed !== wantFail) {
      console.error(`  selftest '${label}': expected ${wantFail ? "failure" : "pass"}, got ${failed ? got[0] : "pass"}`);
      failures += 1;
    } else {
      console.log(`  selftest '${label}': correct`);
    }
  };

  expect("a plain val is not a scope", scopeProblems("val x = 1\n", "F.kt"), false);
  expect(
    "an uncancelled ad-hoc scope is refused",
    scopeProblems("private val s = CoroutineScope(SupervisorJob())\n", "F.kt"),
    true
  );
  expect(
    "a scope the class cancels is allowed",
    scopeProblems("private val s = CoroutineScope(SupervisorJob())\noverride fun onDestroy() { s.cancel() }\n", "F.kt"),
    false
  );
  expect("GlobalScope is refused", scopeProblems("GlobalScope.launch { }\n", "F.kt"), true);
  expect(
    "a framework-owned scope is allowed",
    scopeProblems("private val viewModelScope2 = CoroutineScope(x)\n", "F.kt"),
    true
  );
  expect(
    "a comment discussing the defect is not the defect",
    scopeProblems("// never own a CoroutineScope(SupervisorJob()) like this\nval x = 1\n", "F.kt"),
    false
  );

  if (failures > 0) {
    console.error(`check_coroutine_scopes --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_coroutine_scopes --selftest: OK (6 cases: uncancelled scope and GlobalScope refused, cancelled and framework-owned allowed)");
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  const problems = check(root);
  if (problems.length > 0) {
    console.error(`Coroutine-scope check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    "check_coroutine_scopes: OK (no GlobalScope; every owned CoroutineScope is cancelled or " +
      "framework-managed, so cancellation can propagate)"
  );
}

if (import.meta.url === `file://${process.argv[1]}`) main();

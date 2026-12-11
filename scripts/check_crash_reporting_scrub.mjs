#!/usr/bin/env node
/**
 * R09/R11: an exception message must be scrubbed before it is logged.
 *
 * `check_no_pii_logs.mjs` fails a log line that interpolates a *named* sensitive field. It cannot see
 * a phone number that arrives inside `e.message`, because nothing names it — and that is the channel a
 * crash reporter uploads verbatim. `NIN CM31019880042E rejected` is the shape of message this app
 * throws; the existing `scrubIdentifiers` test uses exactly that string.
 *
 * So: a `Log` call that interpolates `e.message` / `error.message` must route through
 * `CrashSafeReporting.message(...)` or `scrubIdentifiers(...)`. `e.javaClass.simpleName` needs no
 * scrubbing — a class name carries no user data — and `CrashSafeReporting.type(e)` is the tidy form.
 *
 * This is a floor, not a redaction policy. It cannot see identifiers embedded in prose that does not
 * flow through a throwable, and it does not check chat or feedback text. Those are policy decisions
 * recorded in `audit/REVIEWER_30.md` §5c, not something a grep should pretend to settle.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const SCAN_DIRS = ["app/src/main/java"];

/**
 * The statement window must actually contain a closing paren after the opening one. Testing the
 * window's *end* for `)` was wrong: a one-line `Log.d(...)` is followed by more code, and requiring
 * the window to finish with `)` rejected exactly the calls that were easiest to analyse.
 */
const HAS_CLOSING_PAREN = /\)/;

/** An exception message interpolation, not a class name and not a type. */
const RAW_MESSAGE = /\$\{[^}]*\.message\b[^}]*\}/;

/**
 * Any call that scrubs first.
 *
 * `scrubIdentifiers` is accepted because the guard should not force a rewrite to be useful, but a
 * `Log` line that hand-rolls `scrubIdentifiers(e.message ?: "unknown")` is now flagged: two idioms for
 * one job is how the next reader picks the wrong one, and the crash-report path has exactly one
 * correct answer. `CrashSafeReporting.message(e)` also handles the grouped-digit case, so the
 * hand-rolled form was strictly weaker.
 */
const SCRUBBED = /\b(?:CrashSafeReporting\s*\.\s*message|scrubIdentifiers|scrubForLog|mask\w*)\s*\(/;

/** A hand-rolled scrub of a nullable exception message, superseded by `CrashSafeReporting.message`. */
const HAND_ROLLED = /scrubIdentifiers\s*\([^)]*\.message\s*\?:/;

/**
 * A direct call into the crash reporter, bypassing `CrashReporting`.
 *
 * Before REM-059 added the dependency there was nothing to bypass. Now there is, and the bypass has a
 * specific shape of harm: `FirebaseCrashlytics.getInstance().recordException(e)` uploads the raw
 * exception chain, so every scrub in `CrashSafeReporting` is skipped for that one call. `CrashReporting`
 * is the only file allowed to touch the SDK, and it wraps the throwable in a `SafeThrowable` whose cause
 * chain is deliberately severed.
 */
const REPORTER_BYPASS = /FirebaseCrashlytics\s*\.\s*getInstance|\bcrashlytics\s*\.\s*recordException/;

/** The one file permitted to talk to the SDK directly, because it is the thing doing the wrapping. */
const REPORTER_OWNER = "/util/CrashReporting.kt";

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/**
 * Statements can span lines, so this works on a small window around each `Log` opening rather than on
 * single lines. The window is bounded by the next `Log` opening so one call cannot borrow the scrub
 * from its neighbour — the bug that made the first version of the runbook check useless.
 */
export function audit(root = ROOT) {
  const problems = [];
  for (const dir of SCAN_DIRS) {
    const full = path.join(root, dir);
    if (!fs.existsSync(full)) continue;
    for (const file of walk(full)) {
      const rel = path.relative(root, file).split(path.sep).join("/");
      const text = fs.readFileSync(file, "utf8");
      if (!rel.endsWith(REPORTER_OWNER)) {
        text.split("\n").forEach((line, index) => {
          if (line.trim().startsWith("//") || line.trim().startsWith("*")) return;
          if (REPORTER_BYPASS.test(line)) {
            problems.push(
              `${rel}:${index + 1} calls the crash reporter directly — use CrashReporting.recordNonFatal(e), ` +
                "which scrubs the message and severs the cause chain"
            );
          }
        });
      }
      const openings = [...text.matchAll(/\b(?:Log\s*\.\s*(?:v|d|i|w|e|wtf)|println|console\s*\.\s*\w+)\s*\(/g)];
      for (let i = 0; i < openings.length; i += 1) {
        const start = openings[i].index;
        const end = i + 1 < openings.length ? openings[i + 1].index : text.length;
        const statement = text.slice(start, end);
        if (!HAS_CLOSING_PAREN.test(statement)) continue;
        if (!RAW_MESSAGE.test(statement)) continue;
        if (HAND_ROLLED.test(statement)) {
          const line = text.slice(0, start).split("\n").length;
          problems.push(
            `${rel}:${line} hand-rolls ` + '`scrubIdentifiers(e.message ?: ...)` — use CrashSafeReporting.message(e)'
          );
          continue;
        }
        if (SCRUBBED.test(statement)) continue;
        const line = text.slice(0, start).split("\n").length;
        problems.push(
          `${rel}:${line} logs an exception message without scrubbing it — ` +
            "use CrashSafeReporting.message(e)"
        );
      }
    }
  }
  return problems;
}

function main() {
  if (process.argv.includes("--selftest")) return selftest();
  const problems = audit();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(`\ncheck_crash_reporting_scrub: ${problems.length} unscrubbed exception message(s)`);
    process.exit(1);
  }
  console.log("check_crash_reporting_scrub: OK (every logged exception message is scrubbed first)");
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "crs-"));
  const write = (body) => {
    const full = path.join(tmp, "app/src/main/java/T.kt");
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  };
  const run = (name, body, expectFail) => {
    write(body);
    const found = audit(tmp);
    cases.push({ name, ok: expectFail ? found.length > 0 : found.length === 0, detail: found.join("; ") });
  };
  const cases = [];

  run("a scrubbed message passes", `fun f(e: Exception) { Log.d("T", "x: \${CrashSafeReporting.message(e)}") }`, false);
  run("a class name needs no scrubbing", `fun f(e: Exception) { Log.w("T", "x: \${e.javaClass.simpleName}") }`, false);
  run(
    "the hand-rolled scrub is flagged so one idiom remains",
    `fun f(e: Exception) { Log.d("T", "x: \${GuarantorValidators.scrubIdentifiers(e.message ?: "unknown")}") }`,
    true
  );
  run("a raw e.message fails", `fun f(e: Exception) { Log.d("T", "x: \${e.message}") }`, true);
  run("a raw error.message fails", `fun f(error: Exception) { Log.e("T", "x: \${error.message}") }`, true);
  run("a non-log string mention passes", `val s = "e.message is what failed"`, false);
  run(
    "scrubbing in the PREVIOUS log call does not license the next one",
    `fun f(e: Exception) {\n  Log.d("T", "a: \${CrashSafeReporting.message(e)}")\n  Log.d("T", "b: \${e.message}")\n}`,
    true
  );

  run(
    "a direct crash-reporter call is refused",
    `fun f(e: Exception) { FirebaseCrashlytics.getInstance().recordException(e) }`,
    true
  );
  run(
    "recording through CrashReporting passes",
    `fun f(e: Exception) { CrashReporting.recordNonFatal(e) }`,
    false
  );

  fs.rmSync(tmp, { recursive: true, force: true });

  const failed = cases.filter((c) => !c.ok);
  for (const c of cases) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name}${c.ok ? "" : ` — ${c.detail}`}`);
  if (failed.length > 0) {
    console.error(`check_crash_reporting_scrub --selftest: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(`check_crash_reporting_scrub --selftest: OK (${cases.length} cases)`);
}

main();

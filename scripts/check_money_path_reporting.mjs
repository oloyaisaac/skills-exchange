#!/usr/bin/env node
/**
 * REM-059: a money-moving callable that fails must leave a record.
 *
 * ## The gap this closes, which is the reason this file exists at all
 *
 * The crash reporter was added, wired, and then — on review — **called by nothing except its own
 * bootstrap.** `CrashReporting` sat in the tree with three public methods and one caller that set
 * collection on and logged `APP_START`. That is the same orphaned-module defect this programme keeps
 * finding in other people's code, committed by the pass that was documenting it.
 *
 * The reason it matters here is specific. Crashlytics records **fatal** exceptions automatically. Every
 * expensive failure in this app is *handled*: `releaseEscrowToWorker` catches the callable error and
 * returns `Pair(false, "…Nothing was paid.")`, the user sees a sentence, and a worker does not get paid.
 * Nothing crashed, so nothing was reported, and the only trace was one `Log.e` line on a device nobody
 * is reading. A crash reporter that only sees crashes misses every failure that costs money.
 *
 * ## The rule
 *
 * Every `suspend fun` in `FirebaseService` that invokes a money-moving callable must call
 * `CrashReporting.recordNonFatal(…)` in its `catch` block. "Money-moving" is the explicit list below,
 * not a guess from the function name: a callable is money-moving if the server transfers funds on it.
 *
 * ## Why a list rather than a pattern
 *
 * A pattern like `/payout|escrow|refund/i` over callable names would match `getPayoutStatus` — a read —
 * and miss `createMoMoMaterialAdvance` — a write that sends money before any job is paid. The list is
 * small, differs from a name heuristic in both directions, and adding a callable to it is a deliberate
 * act by whoever adds the callable.
 *
 * ## What this does not prove
 *
 * That a report arrives. That needs a provisioned project and a device. This proves the call site
 * exists, which is the half that was missing.
 *
 * Usage:  node scripts/check_money_path_reporting.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

/** Callables that move money. Each entry says what it moves, so the list documents itself. */
export const MONEY_CALLABLES = [
  { name: "releaseEscrowToWorker", moves: "escrow to the worker" },
  { name: "createMoMoMaterialAdvance", moves: "a materials advance to the worker before the job is paid" },
  { name: "resolveDispute", moves: "a refund to the resident, or a release to the worker" },
];

const SERVICE = "app/src/main/java/com/example/data/remote/FirebaseService.kt";

/**
 * The body of the function that invokes `callable`, up to its closing brace at the same depth.
 *
 * Braces are counted rather than regex-matched because these functions contain nested string
 * templates with `${…}`, and a lazy `[\s\S]*?}` stops at the first interpolation — the same bug that
 * has produced false positives in this repository's line-window checks before.
 */
export function functionBodyFor(text, callable) {
  const marker = new RegExp(`getHttpsCallable\\("${callable}"\\)`);
  const hit = marker.exec(text);
  if (!hit) return null;
  // Walk back to the enclosing `suspend fun …(` and forward to its matching `}`.
  const funAt = text.lastIndexOf("suspend fun ", hit.index);
  if (funAt < 0) return null;
  // The body's first brace is the one after the SIGNATURE, not the one after the callable. Half these
  // functions are expression-bodied (`: Pair<Boolean, String> = try {`), so starting at the callable
  // left the walker mid-function and it returned a 656-character fragment that ended at a `}` inside a
  // comment -- reporting three correctly-wired money paths as unwired.
  const signatureEnd = text.indexOf(")", funAt);
  const openBrace = text.indexOf("{", signatureEnd >= 0 ? signatureEnd : funAt);
  if (openBrace < 0) return null;
  // Braces inside comments and string literals do not count. The first version of this walker did
  // not skip them, and stopped at `//   { success: true, payoutRef, message }` -- a comment INSIDE the
  // function it was trying to measure -- reporting a correctly-wired callable as unwired. A guard that
  // reports the opposite of the truth is worse than no guard, so the comment said the same thing.
  let depth = 0;
  let inLine = false;
  let inBlock = false;
  let inString = false;
  for (let i = openBrace; i < text.length; i += 1) {
    const c = text[i];
    const next = text[i + 1];
    if (inLine) {
      if (c === "\n") inLine = false;
      continue;
    }
    if (inBlock) {
      if (c === "*" && next === "/") { inBlock = false; i += 1; }
      continue;
    }
    if (inString) {
      if (c === "\\") { i += 1; continue; }
      if (c === '"') inString = false;
      continue;
    }
    if (c === "/" && next === "/") { inLine = true; i += 1; continue; }
    if (c === "/" && next === "*") { inBlock = true; i += 1; continue; }
    if (c === '"') { inString = true; continue; }
    if (c === "{") depth += 1;
    else if (c === "}") {
      depth -= 1;
      if (depth === 0) {
        // An expression-bodied function is `= try { … } catch (…) { … }`. Matching braces from the
        // `try` block's opening brace reaches depth 0 at the END OF THE TRY BLOCK, not the end of the
        // function, so the catch clauses — where every `recordNonFatal` call lives — fell outside the
        // measured body. That is how this guard reported three correctly-wired money paths as unwired.
        //
        // Keep consuming while a `catch` clause follows.
        let cursor = i + 1;
        for (;;) {
          while (cursor < text.length && /\s/.test(text[cursor])) cursor += 1;
          if (!text.startsWith("catch", cursor)) break;
          const catchBrace = text.indexOf("{", cursor);
          if (catchBrace < 0) break;
          let inner = 0;
          let k = catchBrace;
          for (; k < text.length; k += 1) {
            if (text[k] === "{") inner += 1;
            else if (text[k] === "}") {
              inner -= 1;
              if (inner === 0) break;
            }
          }
          i = k;
          cursor = k + 1;
        }
        return {
          name: text.slice(funAt, text.indexOf("(", funAt)).replace("suspend fun ", "").trim(),
          body: text.slice(funAt, i + 1),
        };
      }
    }
  }
  return null;
}

export function audit(root = ROOT, callables = MONEY_CALLABLES) {
  const problems = [];
  const file = path.join(root, SERVICE);
  if (!fs.existsSync(file)) {
    return [`${SERVICE} not found; this guard cannot verify what it exists to verify`];
  }
  const text = fs.readFileSync(file, "utf8");

  for (const { name, moves } of callables) {
    const found = functionBodyFor(text, name);
    if (!found) {
      problems.push(
        `${name} (${moves}) is listed as money-moving but no \`getHttpsCallable("${name}")\` call exists. ` +
          "If the callable was removed, remove it from MONEY_CALLABLES; if it was renamed, this guard " +
          "has stopped protecting it"
      );
      continue;
    }
    if (!/CrashReporting\s*\.\s*recordNonFatal\s*\(/.test(found.body)) {
      problems.push(
        `${found.name} invokes ${name} (${moves}) and never calls CrashReporting.recordNonFatal. ` +
          "A handled failure here pays nobody and reports nothing: Crashlytics records only FATAL " +
          "exceptions by default, so the catch block must record the failure explicitly"
      );
    }
  }
  return problems;
}

function selftest() {
  const cases = [];
  const body = (name, extra = "") =>
    `suspend fun ${name}_fn(jobId: String): Boolean {\n  return try {\n    val r = functions.getHttpsCallable("${name}").call().await()\n    true\n  } catch (e: Exception) {\n    Log.e("T", "\${CrashSafeReporting.message(e)}")\n${extra}    false\n  }\n}`;
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "mpr-"));

  const write = (contents) => {
    const full = path.join(tmp, SERVICE);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, contents);
  };
  const run = (name, contents, expectFail) => {
    write(contents);
    const found = audit(tmp, [{ name: "releaseEscrowToWorker", moves: "escrow" }]);
    const ok = expectFail ? found.length > 0 : found.length === 0;
    cases.push({ name, ok, detail: found.join("; ") });
  };

  run("a money callable that records is accepted", body("releaseEscrowToWorker", "    CrashReporting.recordNonFatal(e)\n"), false);
  run("a money callable that does not record is refused", body("releaseEscrowToWorker"), true);
  run(
    "recording in a DIFFERENT function does not license this one",
    body("releaseEscrowToWorker") + "\nsuspend fun other(e: Exception) { CrashReporting.recordNonFatal(e) }",
    true
  );
  run(
    "an EXPRESSION-bodied function's catch clause is inside the measured body",
    'suspend fun f(jobId: String): Pair<Boolean, String> = try {\n' +
      '  val r = functions.getHttpsCallable("releaseEscrowToWorker").call().await()\n' +
      '  Pair(true, "ok")\n' +
      '} catch (e: Exception) {\n' +
      '  CrashReporting.recordNonFatal(e)\n' +
      '  Pair(false, "nothing was paid")\n' +
      '}',
    false
  );
  run(
    "and a comment containing braces does not truncate the body",
    'suspend fun f(jobId: String): Pair<Boolean, String> = try {\n' +
      '  // the server returns { success: true, payoutRef, message } and nothing else\n' +
      '  val r = functions.getHttpsCallable("releaseEscrowToWorker").call().await()\n' +
      '  Pair(true, "ok")\n' +
      '} catch (e: Exception) {\n' +
      '  CrashReporting.recordNonFatal(e)\n' +
      '  Pair(false, "nothing was paid")\n' +
      '}',
    false
  );

  write("suspend fun x() = 1");
  const missing = audit(tmp, [{ name: "gonePayout", moves: "money" }]);
  cases.push({ name: "a listed callable that no longer exists is reported", ok: missing.length > 0, detail: missing.join("; ") });

  fs.rmSync(tmp, { recursive: true, force: true });

  const failed = cases.filter((c) => !c.ok);
  for (const c of cases) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name}${c.ok ? "" : ` — ${c.detail}`}`);
  if (failed.length > 0) {
    console.error(`check_money_path_reporting --selftest: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(`check_money_path_reporting --selftest: OK (${cases.length} cases)`);
}

import os from "node:os";
function require(id) {
  // `node:os` is imported above; this shim keeps the selftest one-liner readable.
  return id === "node:os" ? os : undefined;
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const problems = audit();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(`\ncheck_money_path_reporting: ${problems.length} money path(s) fail silently`);
    process.exit(1);
  }
  console.log(
    `check_money_path_reporting: OK (${MONEY_CALLABLES.length} money-moving callables each record a ` +
      "non-fatal failure before returning). Static only: it proves the call site exists, not that a report arrives."
  );
}

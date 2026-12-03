#!/usr/bin/env node
/**
 * R25: a `catch (Exception)` inside a coroutine must not swallow cancellation.
 *
 * `kotlinx.coroutines.CancellationException` extends `java.util.concurrent.CancellationException`,
 * which extends `IllegalStateException` -> `RuntimeException` -> `Exception`. So a bare
 *
 *     try { someSuspendCall() } catch (e: Exception) { Log.d(TAG, "failed") }
 *
 * catches the exception the coroutine machinery throws *to unwind the coroutine*. The coroutine then
 * continues running after being told to stop. What follows is not a crash but something subtler and
 * worse:
 *
 *   - the work keeps going after its scope was cancelled, so a screen the user left is still writing;
 *   - `isActive` is false but the code does not check, so results are applied to state nobody reads;
 *   - the swallowed exception is replaced by a normal return, so `finally` blocks and callers see
 *     success where there was a cancellation;
 *   - if the body touched a resource after the catch, it now runs with no scope to own it.
 *
 * The idiomatic shape -- and the one already used in `SkillsExchangeViewModel` -- rethrows first:
 *
 *     catch (cancelled: CancellationException) { throw cancelled }
 *     catch (error: Exception) { ... }
 *
 * This guard finds `catch (e: Exception|Throwable)` blocks inside `suspend` functions that neither
 * rethrow a CancellationException themselves nor are preceded by a sibling catch that does.
 *
 * Usage: node scripts/check_cancellation_propagated.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(process.cwd(), "app/src/main");

/** Every .kt file under app/src/main. */
export function kotlinFiles(dir = ROOT) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...kotlinFiles(full));
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

/** Balanced-brace body starting at the `{` at `open`. */
function bodyAt(source, open) {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) return { body: source.slice(open, i + 1), end: i };
    }
  }
  return { body: source.slice(open), end: source.length };
}

/** Strip line comments so a commented-out catch is not counted. */
function stripLineComments(source) {
  return source
    .split("\n")
    .map((line) => {
      const at = line.indexOf("//");
      if (at === -1) return line;
      // Keep the comment's length so line numbers stay right.
      return line.slice(0, at) + " ".repeat(line.length - at);
    })
    .join("\n");
}

/**
 * Find the innermost enclosing function declaration for a position, and say whether it is `suspend`.
 */
function enclosingFunctionIsSuspend(source, position) {
  const before = source.slice(0, position);
  let last = null;
  for (const m of before.matchAll(/(?:(suspend)\s+)?fun\s+(?:<[^>]*>\s*)?(\w+)\s*\(/g)) {
    last = m;
  }
  if (!last) return { suspend: false, name: null };
  return { suspend: Boolean(last[1]), name: last[2] };
}

export function audit(source) {
  const clean = stripLineComments(source);
  const problems = [];

  // A duplicate sibling is a COMPILE ERROR, not a style nit: the second `catch` of a type is
  // unreachable, so everything after it in the try is a hard failure. It appears when one is added
  // mechanically next to a catch that already had one -- which is exactly how this was introduced.
  for (const m of clean.matchAll(
    /catch\s*\(\s*\w+\s*:\s*(?:kotlinx\.coroutines\.)?CancellationException\s*\)\s*\{\s*throw\s+\w+\s*\}\s*catch\s*\(\s*\w+\s*:\s*(?:kotlinx\.coroutines\.)?CancellationException\s*\)/g
  )) {
    const line = clean.slice(0, m.index).split("\n").length;
    problems.push({ line, fn: "(duplicate)", duplicate: true });
  }

  for (const m of clean.matchAll(/catch\s*\(\s*(\w+)\s*:\s*(Exception|Throwable)\s*\)\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    const { body } = bodyAt(clean, open);
    const enclosing = enclosingFunctionIsSuspend(clean, m.index);
    if (!enclosing.suspend) continue;

    // Does this catch rethrow cancellation itself?
    if (/CancellationException/.test(body)) continue;

    // Is there a sibling catch immediately before it that rethrows cancellation? The idiom puts the
    // narrow catch first, so a preceding `catch (x: CancellationException) { throw x }` protects it.
    //
    // The window has to be wide enough for a multi-line comment between the two blocks -- the real
    // `CallableRetry` site has six lines of explanation there, and a 300-character window cut the
    // sibling catch out entirely, reporting a file that had just been fixed.
    const preceding = clean.slice(Math.max(0, m.index - 1200), m.index);
    if (/catch\s*\(\s*\w+\s*:\s*(?:kotlinx\.coroutines\.)?CancellationException\s*\)\s*\{\s*throw\s+\w+\s*\}\s*$/.test(preceding)) {
      continue;
    }

    const line = clean.slice(0, m.index).split("\n").length;
    problems.push({ line, fn: enclosing.name });
  }
  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };

  const swallowing = `
    suspend fun load() {
      try { api.fetch() } catch (e: Exception) { Log.d("T", "failed") }
    }`;
  eq("a bare catch in a suspend fun is caught", audit(swallowing).length, 1);

  const correct = `
    suspend fun load() {
      try { api.fetch() }
      catch (cancelled: CancellationException) { throw cancelled }
      catch (e: Exception) { Log.d("T", "failed") }
    }`;
  eq("the narrow catch first is accepted", audit(correct).length, 0);

  const selfRethrow = `
    suspend fun load() {
      try { api.fetch() } catch (e: Exception) {
        if (e is CancellationException) throw e
        Log.d("T", "failed")
      }
    }`;
  eq("an in-body rethrow is accepted", audit(selfRethrow).length, 0);

  const notSuspend = `
    fun plain() {
      try { thing() } catch (e: Exception) { Log.d("T", "failed") }
    }`;
  eq("a non-suspend function is out of scope", audit(notSuspend).length, 0);

  const commented = `
    suspend fun load() {
      // catch (e: Exception) { Log.d("T", "failed") }
    }`;
  eq("a commented-out catch is ignored", audit(commented).length, 0);

  const duplicate = `
    suspend fun load() {
      try { api.fetch() }
      catch (cancelled: CancellationException) { throw cancelled }
      catch (cancelled: CancellationException) { throw cancelled }
      catch (e: Exception) { Log.d("T", "failed") }
    }`;
  eq("a duplicate sibling is reported", audit(duplicate).some((p) => p.duplicate), true);

  const throwable = `
    suspend fun load() {
      try { api.fetch() } catch (t: Throwable) { Log.d("T", "failed") }
    }`;
  eq("Throwable is caught too", audit(throwable).length, 1);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_cancellation_propagated --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_cancellation_propagated --selftest: OK (swallow caught, sibling catch, in-body rethrow, non-suspend, comments, Throwable, duplicate)"
  );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const files = kotlinFiles();
  const offenders = [];
  for (const file of files) {
    const problems = audit(fs.readFileSync(file, "utf8"));
    for (const p of problems) offenders.push({ file: path.relative(process.cwd(), file), ...p });
  }

  // Treat a growing population as a failure, not a warning -- but the pre-existing 57 are recorded
  // in `docs/qa/TEST_STRATEGY.md`; the budget can only go down.
  const BUDGET = Number(process.env.CANCELLATION_BUDGET ?? 57);

  const duplicates = offenders.filter((o) => o.duplicate);
  if (duplicates.length) {
    for (const d of duplicates) console.error(`  ${d.file}:${d.line} duplicate CancellationException catch -- unreachable, will not compile`);
    console.error(`\ncheck_cancellation_propagated: ${duplicates.length} duplicate catch block(s)`);
    process.exit(1);
  }

  if (offenders.length > BUDGET) {
    const shown = offenders.slice(0, 12);
    for (const o of shown) {
      console.error(`  ${o.file}:${o.line} ${o.fn}(): catches Exception in a suspend fun without rethrowing cancellation`);
    }
    if (offenders.length > shown.length) console.error(`  ... and ${offenders.length - shown.length} more`);
    console.error(
      `\ncheck_cancellation_propagated: ${offenders.length} catch block(s) swallow cancellation in a suspend fun; budget is ${BUDGET}`
    );
    process.exit(1);
  }
  console.log(
    `check_cancellation_propagated: OK (${offenders.length} swallow cancellation in a suspend fun; budget ${BUDGET}, ratchet only down)`
  );
}

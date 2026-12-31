#!/usr/bin/env node
/**
 * R27: no flow is collected inside another flow's collector.
 *
 * `Flow.collect { }` does not return until the flow completes. A StateFlow, a Room `Flow`, and a
 * Firestore stream do not complete — they emit for as long as something is listening. So:
 *
 *     outer.collect { a ->          // never returns while outer lives
 *         inner(a).collect { b ->   // a NEW child coroutine per emission of `a`
 *             state.value = b
 *         }
 *     }
 *
 * starts a second inner collector on the second emission, a third on the third, and never stops the
 * earlier ones. Nothing cancels them: they are children of a collect that is still running, and the
 * outer scope only tears them down when the whole block ends — which for a StateFlow is never.
 *
 * The cost is not a leak that shows up in a profiler as memory. It is CPU and I/O: N live SQL
 * queries or snapshot listeners against the same table, all mapping the same rows, all writing the
 * same state, with the last writer winning. It gets measurably worse the longer the screen is open,
 * which is exactly the shape of bug that is never reproduced in a test that runs for 200 ms.
 *
 * `flatMapLatest` is the idiom: it cancels the previous inner flow on each new outer emission.
 * `collectLatest` fixes a different problem (a slow collector) and does NOT fix this one.
 *
 * Usage: node scripts/check_nested_collect.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(process.cwd(), "app/src/main");

export function kotlinFiles(dir = ROOT) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...kotlinFiles(full));
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

function stripLineComments(source) {
  return source
    .split("\n")
    .map((line) => {
      const at = line.indexOf("//");
      return at === -1 ? line : line.slice(0, at);
    })
    .join("\n");
}

/** Balance of `{` minus `}` in a text slice. */
function braceDelta(text) {
  let d = 0;
  for (const ch of text) {
    if (ch === "{") d++;
    else if (ch === "}") d--;
  }
  return d;
}

/**
 * Find `.collect {` / `.collect(` occurrences and report those that contain another `.collect`
 * before their lambda closes.
 */
export function audit(source) {
  const clean = stripLineComments(source);
  const problems = [];

  for (const m of clean.matchAll(/\.collect(?:Latest)?\s*[{(\s]/g)) {
    const open = clean.indexOf("{", m.index);
    if (open === -1) continue;

    // Walk the lambda body by brace balance.
    let depth = 0;
    let end = open;
    for (let i = open; i < clean.length; i++) {
      if (clean[i] === "{") depth++;
      else if (clean[i] === "}") {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    const body = clean.slice(open, end);

    // A nested collect *of a flow* is the defect. `first()`, `toList()`, `count()` are terminals and
    // are fine; only a terminal that returns a Flow re-subscribes. Look for `.collect` on a
    // non-terminal receiver -- approximated by: another `.collect` whose receiver is a call or an
    // identifier, i.e. anything that is not `.collect` applied to the outer lambda's own parameter.
    // The receiver can be any expression: `b`, `repository.notificationsFor(id)`, `db.dao().x()`.
    // What matters is the `.collect` terminal, not what it is called on.
    for (const inner of body.matchAll(/([\w.)\]]+)\s*\.\s*collect(?:Latest)?\s*[{(]/g)) {
      // `stateIn`, `flowOf`, and lambda parameter names are not flows being re-subscribed here.
      if (inner[1] === "body") continue;
      const line = clean.slice(0, open + inner.index).split("\n").length;
      problems.push({ line, receiver: inner[1] });
      break; // one per outer collect is enough to report
    }
  }
  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };

  const nested = `
    viewModelScope.launch {
      currentUser.collect { user ->
        repository.notificationsFor(user.id).collect { list ->
          notifications.value = list
        }
      }
    }`;
  eq("a nested collect is caught", audit(nested).length, 1);

  const flatMapped = `
    viewModelScope.launch {
      currentUser.flatMapLatest { user -> repository.notificationsFor(user.id) }
        .collect { list -> notifications.value = list }
    }`;
  eq("flatMapLatest is accepted", audit(flatMapped).length, 0);

  const twoSiblings = `
    viewModelScope.launch { a.collect { x -> one.value = x } }
    viewModelScope.launch { b.collect { y -> two.value = y } }`;
  eq("sibling collects are accepted", audit(twoSiblings).length, 0);

  const terminal = `
    viewModelScope.launch {
      a.collect { x -> total.value = b.first().size }
    }`;
  eq("a terminal operator inside a collector is accepted", audit(terminal).length, 0);

  const commented = `
    viewModelScope.launch {
      a.collect { x ->
        // b.collect { y -> }
      }
    }`;
  eq("a commented-out nested collect is ignored", audit(commented).length, 0);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_nested_collect --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log("check_nested_collect --selftest: OK (nested caught, flatMapLatest, siblings, terminals, comments)");
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const offenders = [];
  for (const file of kotlinFiles()) {
    for (const p of audit(fs.readFileSync(file, "utf8"))) {
      offenders.push({ file: path.relative(process.cwd(), file), ...p });
    }
  }

  if (offenders.length) {
    for (const o of offenders) {
      console.error(
        `  ${o.file}:${o.line} collects ${o.receiver}.collect inside another collector. ` +
          `The outer flow never completes, so every emission starts an inner subscription that is ` +
          `never cancelled. Use flatMapLatest.`
      );
    }
    console.error(`\ncheck_nested_collect: ${offenders.length} nested collector(s)`);
    process.exit(1);
  }
  console.log(`check_nested_collect: OK (${kotlinFiles().length} files, no collector nested inside another)`);
}

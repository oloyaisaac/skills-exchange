#!/usr/bin/env node
/**
 * AUDIT-R20 (Offline/sync): a mirror write that reports nothing cannot be reconciled.
 *
 * `syncSosIncidentToFirestore` returns a Boolean, records `firestoreMirrored` on the row and queues a
 * retry on failure. `syncJobToFirestore` did neither: it returned `Unit` and swallowed every failure
 * at debug level, so a rules denial (a transition the server refuses, a stale offline row) left the
 * local job in a state the server had rejected, with nothing anywhere recording it.
 *
 * This guard enforces the shape for the entities that matter:
 *   1. every `suspend fun sync*ToFirestore` must return Boolean (so a caller can act on it), and
 *   2. it must not swallow a failure with a bare `Log.d` before returning.
 *
 * It is deliberately narrow: the point is that the OUTCOME of a mirror is observable, not that every
 * sync is retried -- retry policy belongs to the caller, as it does for SOS.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = "app/src/main/java/com/example/data/remote/FirebaseService.kt";

const errors = [];

let source;
try {
  source = readFileSync(join(root, FILE), "utf8");
} catch {
  console.error(`  \u2716 ${FILE} is missing`);
  process.exit(1);
}

/** Every `suspend fun sync<X>ToFirestore(...)` declaration and its return type. */
const declarations = [
  ...source.matchAll(/suspend fun (sync\w*ToFirestore)\s*\(([\s\S]*?)\)\s*(?::\s*([A-Za-z]+))?\s*\{/g),
];

if (declarations.length === 0) {
  errors.push(`${FILE}: no sync*ToFirestore declarations found -- the guard would silently pass`);
}

for (const [, name, , returnType] of declarations) {
  if (returnType !== "Boolean") {
    errors.push(
      `${name}() returns ${returnType ?? "Unit"}. A mirror whose outcome is unobservable cannot be ` +
        `reconciled: a rules denial looks exactly like success. Return Boolean (see ` +
        `syncSosIncidentToFirestore) and let the caller decide.`
    );
  }
}

/**
 * A failure branch that only logs is a swallowed failure. Look inside each function body for a
 * `catch` whose body logs at debug level and does not produce a `false`/`return false`.
 */
for (const match of source.matchAll(/suspend fun (sync\w*ToFirestore)\s*\([\s\S]*?\)\s*(?::\s*[A-Za-z]+)?\s*\{/g)) {
  const name = match[1];
  const start = match.index + match[0].length;
  // Walk braces to find the function body.
  let depth = 1;
  let i = start;
  while (i < source.length && depth > 0) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") depth--;
    i++;
  }
  const body = source.slice(start, i);
  for (const catchMatch of body.matchAll(/catch\s*\([^)]*\)\s*\{/g)) {
    // Slice to the balanced closing brace: `catch (e) { ... }` bodies contain nested braces
    // (`Log.w(...)`, string templates), and a lazy `[^}]*?` stops at the first one -- which made a
    // function that returns false look like one that does not.
    const open = catchMatch.index + catchMatch[0].length;
    let depth = 1;
    let k = open;
    while (k < body.length && depth > 0) {
      if (body[k] === "{") depth++;
      else if (body[k] === "}") depth--;
      k++;
    }
    const catchBody = body.slice(open, k - 1);
    const logs = /Log\.[dwie]\s*\(/.test(catchBody);
    const reports = /return\s+false/.test(catchBody) || /return\s+null/.test(catchBody);
    if (logs && !reports) {
      errors.push(
        `${name}(): a catch block logs but does not report failure. A debug log is not a signal -- ` +
          `callers cannot distinguish a rejected write from a successful one.`
      );
    }
  }
}

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_sync_outcome_reported: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log(
  `check_sync_outcome_reported: OK (${declarations.length} mirror(s) report their outcome: ` +
    `${declarations.map((d) => d[1]).join(", ")})`
);

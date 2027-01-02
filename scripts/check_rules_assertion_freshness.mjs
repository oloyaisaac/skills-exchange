#!/usr/bin/env node
/**
 * AUDIT-R21: the JVM suite contains ~120 "static assertion" tests that read a repository file at
 * runtime and assert on its TEXT (`block.contains("allow create: if isDocOwner(userId);")`).
 *
 * They are valuable — they pin invariants the emulator cannot reach — but they have two failure
 * modes that a green CI run does not rule out:
 *
 *   1. STALENESS. When the source changes, the assertion silently becomes false. That is exactly what
 *      happened when PR #68 guarded `users/{userId}` create: FirestoreUsersReadPrivacyTest kept
 *      asserting the old, unguarded line, and the unit-test job still reported success.
 *   2. SKIPPING. They live in `app/src/test`, so they only run when the Gradle test task actually
 *      executes. If the task is replayed from a build cache (the files they read are not declared
 *      inputs), the assertions are never evaluated.
 *
 * This guard addresses (1) directly and cheaply, with no JVM: it extracts the literal `contains("…")`
 * probes that the tests apply to `firestore.rules`, and checks each literal still appears in
 * `firestore.rules`. Anything that no longer matches is reported as a stale assertion, so the drift
 * is caught in the documentation job instead of depending on the Gradle cache being honest.
 *
 * It deliberately checks the RULES only. Rules are the security boundary, the literals there are
 * stable and quoted exactly, and a stale rules assertion is the highest-consequence case. Assertions
 * over Kotlin sources are far more numerous and frequently intentional `assertFalse` checks; scanning
 * those reliably needs the JVM, so they are left to the test task.
 */
import { readFileSync } from "node:fs";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const TEST_SRC = "app/src/test/java";

const errors = [];

function readFile(rel) {
  try {
    return readFileSync(join(root, rel), "utf8");
  } catch {
    errors.push(`${rel} is missing`);
    return "";
  }
}

function ktFiles(dir) {
  const out = [];
  const walk = (rel) => {
    let entries;
    try {
      entries = readdirSync(join(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.name.endsWith(".kt")) out.push(child);
    }
  };
  walk(dir);
  return out;
}

const rules = readFile("firestore.rules");

/** Emulates `block(source, header)` from SecurityRulesInvariantsTest: header line -> balanced body. */
function ruleBlock(source, header) {
  const start = source.indexOf(header);
  if (start < 0) return null;
  const nl = source.indexOf("\n", start);
  const lineEnd = nl < 0 ? source.length : nl;
  const open = source.lastIndexOf("{", lineEnd);
  if (open < start || open > lineEnd) return null;
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  return null;
}

/** Emulates `usersBlock()` from FirestoreUsersReadPrivacyTest. */
function usersBlock(source) {
  const start = source.indexOf("match /users/{userId}");
  if (start < 0) return null;
  const next = source.indexOf("match /providers/", start);
  const end = next > start ? next : source.length;
  return source.slice(start, end);
}

const files = ktFiles(TEST_SRC);
let checked = 0;
let skipped = 0;

/**
 * Resolve the STRING a `.contains("...")` is called on. Returns `null` when the receiver is something
 * this guard cannot faithfully reproduce (another local variable, `it`, a filtered list, ...), in
 * which case the probe is skipped rather than guessed. Guessing is what produced false positives.
 */
function receiverText(source, callIndex, rulesText) {
  const before = source.slice(0, callIndex);
  const tail = before.slice(-160);

  // usersBlock()             -> the users match block
  if (/usersBlock\(\)\s*$/.test(tail)) return usersBlock(rulesText);
  // rulesFile().readText()   -> the whole file
  if (/rulesFile\(\)\.readText\(\)\s*$/.test(tail)) return rulesText;
  // block(firestore, "<header>") / block(storage, ...)
  const blockCall = /block\(\s*([A-Za-z_]+)\s*,\s*"([^"]+)"\s*\)\s*$/.exec(tail);
  if (blockCall) {
    const [, varName, header] = blockCall;
    // Only the firestore-rules variable; `storage` and others are a different file.
    if (!new RegExp(`\\b${varName}\\s*=\\s*[\\s\\S]*?firestore\\.rules`).test(source)) return null;
    return ruleBlock(rulesText, header);
  }
  // A bare variable: follow its `val <name> = <expr>` assignment in this file.
  const varMatch = /([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(tail);
  if (varMatch) {
    const value = resolveVariable(source, varMatch[1], rulesText, new Set());
    if (value !== null) return value;
  }
  return null;
}

/**
 * Resolve a local `val` to the rules text it holds, following one level of indirection at a time.
 * `seen` breaks cycles. Anything not understood (a filtered list, `it`, a string built by hand)
 * returns null so the caller skips it instead of guessing.
 */
function resolveVariable(source, name, rulesText, seen) {
  if (seen.has(name)) return null;
  seen.add(name);
  const decl = new RegExp(`val\\s+${name}\\s*=`, "g");
  const found = decl.exec(source);
  if (!found) return null;
  const rhsStart = found.index + found[0].length;
  const rhs = source.slice(rhsStart, source.indexOf("\n", rhsStart));

  if (/read(File)?\(\s*"[^"]*firestore\.rules"\s*\)|rulesFile\(\)\.readText\(\)/.test(rhs)) {
    return rulesText;
  }
  if (/usersBlock\(\)/.test(rhs)) return usersBlock(rulesText);
  const blockCall = /block\(\s*([A-Za-z_]+)\s*,\s*"([^"]+)"\s*\)/.exec(rhs);
  if (blockCall) {
    const [, varName, header] = blockCall;
    const inner = resolveVariable(source, varName, rulesText, seen);
    // `block(firestore, ...)` where `firestore` is the rules file.
    if (inner === rulesText) return ruleBlock(rulesText, header);
    return null;
  }
  const nested = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(rhs);
  if (nested) return resolveVariable(source, nested[1], rulesText, seen);
  return null;
}

for (const file of files) {
  const source = readFile(file);
  if (!source.includes("firestore.rules")) continue;

  for (const match of source.matchAll(/\.contains\(\s*"((?:[^"\\]|\\.)*)"\s*\)/g)) {
    const literal = match[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    if (!/^\s*(allow |match \/|function )/.test(literal)) continue;

    const callIndex = match.index;
    const haystack = receiverText(source, callIndex, rules);
    if (haystack === null) {
      skipped += 1;
      continue;
    }

    const before = source.slice(Math.max(0, callIndex - 260), callIndex);
    const negated =
      /assertFalse\(\s*$/.test(before) || /assertFalse\(\s*"[^"]*"\s*,\s*[^;]*$/.test(before);

    checked += 1;
    const present = haystack.includes(literal);
    const line = source.slice(0, callIndex).split("\n").length;
    if (!negated && !present) {
      errors.push(
        `${file}:${line} asserts the rules still contain:\n      ${literal}\n` +
          `    but the block it reads does not. The assertion is stale.`
      );
    }
    if (negated && present) {
      errors.push(
        `${file}:${line} asserts the rules do NOT contain:\n      ${literal}\n` +
          `    but the block it reads now DOES. A forbidden construct has reappeared, or the test is stale.`
      );
    }
  }
}

if (checked === 0) {
  errors.push(
    `no resoluble rules assertions were found under ${TEST_SRC}, so this guard proved nothing. ` +
      `Either every receiver form changed or the extraction broke.`
  );
}

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_rules_assertion_freshness: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log(
  `check_rules_assertion_freshness: OK (${checked} rules assertion(s) resolve to a block that still ` +
    `satisfies them; ${skipped} probe(s) use a receiver this guard does not reproduce and are left to ` +
    `the JVM suite)`
);

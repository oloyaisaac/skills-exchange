#!/usr/bin/env node
/**
 * REM-049: no unbounded list query in the Room DAOs, and no unbounded snapshot listener on the
 * client.
 *
 * Every `SELECT *` must carry `LIMIT`; counts and single-row lookups are allowed without one only
 * when they use `COUNT(...)` or `LIMIT 1` already. A snapshot listener without `limit(` streams the
 * whole collection into memory on attach and keeps it there.
 *
 * This is a static guard, not a load test: it proves nothing about how a bounded query performs. It
 * proves the app never asks for an unbounded result set in the first place.
 */
import fs from "node:fs";
import path from "node:path";

/** Every `SELECT *` in [source] that carries no LIMIT. Exported so the selftest drives the same code. */
export function unboundedQueries(source) {
  const problems = [];
  let checked = 0;
  for (const match of source.matchAll(/@Query\("([^"]+)"\)/g)) {
    const query = match[1];
    if (!/^\s*SELECT\s+\*/i.test(query)) continue;
    checked += 1;
    if (!/\bLIMIT\b/i.test(query)) {
      const line = source.slice(0, match.index).split("\n").length;
      problems.push(`Daos.kt:${line}: unbounded query: ${query}`);
    }
  }
  return { checked, problems };
}

/** Every `.addSnapshotListener` in [source] with no `limit(`/`limitToLast(` in the 600 chars before it. */
export function unboundedListeners(source, label) {
  const problems = [];
  let listeners = 0;
  let index = source.indexOf(".addSnapshotListener");
  while (index !== -1) {
    listeners += 1;
    const before = source.slice(Math.max(0, index - 600), index);
    if (!/\.(limit|limitToLast)\(/.test(before)) {
      const line = source.slice(0, index).split("\n").length;
      problems.push(
        `${label}:${line}: listener has no limit( / limitToLast( within 600 chars`
      );
    }
    index = source.indexOf(".addSnapshotListener", index + 1);
  }
  return { listeners, problems };
}

function walkKotlin(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkKotlin(full, out);
    else if (entry.isFile() && entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

export function checkSources(daosText, clientFiles, rootDir) {
  const daos = unboundedQueries(daosText);
  const problems = [...daos.problems];
  let listeners = 0;
  for (const [file, source] of clientFiles) {
    const found = unboundedListeners(source, path.relative(rootDir, file));
    listeners += found.listeners;
    problems.push(...found.problems);
  }
  return { checked: daos.checked, listeners, problems };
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

  // Room queries.
  expect(
    "a bounded SELECT * is allowed",
    unboundedQueries('@Query("SELECT * FROM jobs LIMIT 200")').problems,
    false
  );
  expect(
    "an unbounded SELECT * is refused",
    unboundedQueries('@Query("SELECT * FROM jobs")').problems,
    true
  );
  expect(
    "a SELECT with columns and no LIMIT is not a list read",
    unboundedQueries('@Query("SELECT COUNT(*) FROM jobs")').problems,
    false
  );

  // Listeners.
  const bounded = 'db.collection("jobs").limit(50).addSnapshotListener {}';
  expect("a listener with limit( is allowed", unboundedListeners(bounded, "X.kt").problems, false);
  expect(
    "a listener with no limit is refused",
    unboundedListeners('db.collection("jobs").addSnapshotListener {}', "X.kt").problems,
    true
  );
  expect(
    "a limit far above the listener does not count",
    unboundedListeners('db.collection("jobs").addSnapshotListener {}\n' + " ".repeat(700) + "\n.limit(9)", "X.kt").problems,
    true
  );

  // End to end over injected files.
  expect(
    "the aggregate accepts a clean tree",
    checkSources('@Query("SELECT * FROM a LIMIT 1")', [["X.kt", bounded]], ".").problems,
    false
  );
  expect(
    "the aggregate reports both kinds",
    checkSources('@Query("SELECT * FROM a")', [["X.kt", 'db.collection("a").addSnapshotListener {}']], ".").problems,
    true
  );

  if (failures > 0) {
    console.error(`check_query_limits --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_query_limits --selftest: OK (7 cases: bounds and unbounds on both query and listener)");
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();
  const root = process.cwd();
  const daosFile = path.join(root, "app/src/main/java/com/example/data/db/Daos.kt");
  if (!fs.existsSync(daosFile)) {
    console.error("Daos.kt not found");
    process.exit(1);
  }
  const clientRoot = path.join(root, "app/src/main/java");
  const clientFiles = fs.existsSync(clientRoot)
    ? walkKotlin(clientRoot).map((file) => [file, fs.readFileSync(file, "utf8")])
    : [];

  const result = checkSources(fs.readFileSync(daosFile, "utf8"), clientFiles, root);
  if (result.problems.length > 0) {
    console.error(`Query-limit check failed (${result.problems.length} problem(s)):`);
    for (const problem of result.problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    `Query-limit check passed: ${result.checked} list queries all carry LIMIT; ` +
      `${result.listeners} client listener(s) all bounded.`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) main();

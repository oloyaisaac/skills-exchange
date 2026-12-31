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

/**
 * R15c: a server-side `.limit(n)` with n > 1 is a CORRECTNESS bound, not a performance one.
 *
 * Six bugs of one class were found in this file's sibling tree: a query that reads a set, then answers
 * a question about the WHOLE set ("what is still outstanding", "what has already been refunded", "has
 * this guarantor been used", "how many incidents") from a prefix of it. The arithmetic is right at
 * every step and the answer is silently wrong -- and in one case the error pointed the reassuring way.
 *
 * The rule: a server read that returns a SET must either carry a server-side filter that makes the
 * prefix equal to the answer (`where(...)`, so the query selects exactly the rows the question is
 * about), use `limit(1)` for an existence check, or be an explicitly cursor-paginated page ordered by
 * document ID (`orderBy(FieldPath.documentId())` plus `startAfter(...)`). A bare `.limit(n)` on a
 * collection is a scan with a disguised ceiling.
 *
 * `limit(FILE_CONSTANT)` and `limit(MAX_*)` are treated as backstops when the same call chain also
 * filters or uses a stable document-ID cursor; they are still reported if they do not.
 */
export function serverSideQueries(source, label) {
  const problems = [];
  let checked = 0;
  // Each `.collection(...)` starts a chain; inspect up to the terminating `.get()`/`.forEach`.
  for (const match of source.matchAll(/\.collection\(([^)]*)\)/g)) {
    const start = match.index;
    // Back up far enough to see a preceding `.doc(x)` -- a subcollection read is scoped to one parent
    // document, which is the distinction the rule depends on.
    // Walk back only to the start of THIS statement -- a previous statement's `.doc()` must not make
    // a global query look scoped.
    // A Firestore chain is often written across lines:
    //     db
    //       .collection("users").doc(uid)
    //       .collection("push_tokens")
    // so the statement-end check allows newlines and stops only at real boundaries.
    let chainStart = start;
    while (chainStart > 0 && !/[;{}]/.test(source[chainStart - 1])) chainStart -= 1;
    const chain = source.slice(chainStart, start + 900);
    const getAt = chain.indexOf(".get()");
    if (getAt === -1) continue;
    const body = chain.slice(0, getAt);
    const limit = body.match(/\.limit\(([^)]*)\)/);
    if (!limit) continue;
    const arg = limit[1].trim();
    if (arg === "1") continue; // existence check, not a set read
    checked += 1;
    const hasServerFilter = /\.where\(/.test(body);
    // A subcollection under `.doc(x)` is already scoped to one parent document: its size is a property
    // of that document (one user's push tokens, one user's consent receipts), not of the platform.
    // The bug class is about a query whose cap competes with GLOBAL row count.
    const scopedToParentDoc = /\.doc\(/.test(body.slice(0, body.indexOf(".limit(")));
    // A stable document-ID ordering plus a cursor is a page in a full traversal, not a disguised
    // global ceiling. The caller must return/advance that cursor; a limit without both pieces still
    // fails this guard. This is used by the bounded enforcement-state reconciliation CLI.
    const hasDocumentIdCursor = /\.orderBy\([^)]*documentId\(\)\)/.test(body) && /\.startAfter\(/.test(body);
    if (!hasServerFilter && !scopedToParentDoc && !hasDocumentIdCursor) {
      const line = source.slice(0, start).split("\n").length;
      problems.push(
        `${label}:${line}: collection(${match[1].trim()}) reads a set with limit(${arg}) and NO .where(...) — ` +
          `the cap is a correctness bound, so the answer is computed from an arbitrary prefix. ` +
          `Filter in the query, or use limit(1) if this is an existence check.`,
      );
    }
  }
  return { checked, problems };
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
  let cases = 0;
  const expect = (label, got, wantFail) => {
    cases += 1;
    const failed = got.length > 0;
    if (failed !== wantFail) {
      console.error(`  selftest '${label}': expected ${wantFail ? "failure" : "pass"}, got ${failed ? got[0] : "pass"}`);
      failures += 1;
    } else {
      console.log(`  selftest '${label}': correct`);
    }
  };

  // R15c: the server-side rule, driven against the exact shapes that were bugs in this repository.
  expect(
    "server: an unfiltered set read is caught",
    serverSideQueries('await db.collection("guarantors").limit(500).get();', "pre-fix.ts").problems,
    true,
  );
  expect(
    "server: a filtered set read passes",
    serverSideQueries('await db.collection("guarantors").where("workerKycId", "in", chunk).get();', "fixed.ts").problems,
    false,
  );
  expect(
    "server: stable document-ID cursor pages pass without a set filter",
    serverSideQueries(
      'let pageQuery = db.collection("users").orderBy(firestore.FieldPath.documentId()); ' +
        'if (afterUid !== null) pageQuery = pageQuery.startAfter(afterUid); ' +
        'const page = await pageQuery.limit(pageSize).get();',
      "reconcile.ts",
    ).problems,
    false,
  );
  expect(
    "server: limit(1) is an existence check, not a set read",
    serverSideQueries('await db.collection("jobs").doc(id).get(); await db.collection("refunds").limit(1).get();', "e.ts").problems,
    false,
  );
  expect(
    "server: a parent-document subcollection is scoped, not global",
    serverSideQueries('db\n  .collection("users").doc(uid)\n  .collection("push_tokens").limit(20).get();', "sub.ts").problems,
    false,
  );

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
  // R15c: the count is REPORTED, not hardcoded. The previous line said "7 cases" while there were
  // more -- a summary that drifts from the thing it summarises is a small version of the same bug
  // class this guard was extended to catch.
  console.log(
    `check_query_limits --selftest: OK (${cases} cases: bounds and unbounds, on client queries, ` +
      `client listeners and server set reads)`,
  );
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

  // R15c: the same rule on the server, where the six instances of this bug class lived.
  const functionsSrc = path.join(root, "functions/src");
  if (fs.existsSync(functionsSrc)) {
    for (const entry of fs.readdirSync(functionsSrc, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".ts")) continue;
      const file = path.join(functionsSrc, entry.name);
      const serverResult = serverSideQueries(fs.readFileSync(file, "utf8"), path.relative(root, file));
      result.checked += serverResult.checked;
      result.problems.push(...serverResult.problems);
    }
  }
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

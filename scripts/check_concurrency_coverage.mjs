#!/usr/bin/env node
/**
 * MATCH-015: "concurrency is covered by an executed test".
 *
 * A test that is *named* `concurrent ...` proves nothing -- it can await each call in turn and still
 * pass, which is the shape of a race test that cannot fail. Conversely a real race test does not have
 * to be named anything in particular.
 *
 * So this guard checks both halves, per claim:
 *   1. the test body issues more than one in-flight call -- `Promise.all` / `Promise.allSettled` over
 *      an array, not an awaited loop; and
 *   2. it asserts on the *aggregate* outcome (exactly one winner, at most once, exactly N), because a
 *      race that is not told apart from a duplicate is a race nobody tested.
 *
 * Every backend test whose name says concurrent/race/parallel/simultaneous must pass both. A named
 * concurrency test that awaits in a loop fails here, which is the point.
 *
 * Usage: node scripts/check_concurrency_coverage.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

const FILES = [
  "functions/test/handlers.emulator.mjs",
  "rules-test/firestore.rules.test.mjs",
];

/**
 * Words that claim a race. Prose matters here: the acceptance test for atomic dispatch is named
 * "two workers accepting at the same moment", which is a race claim in plain English and was missed
 * by a narrower list. A test is only checked when it makes the claim, so a wider list costs nothing
 * and catches the tests that matter most.
 */
const CONCURRENT_WORDS =
  /concurrent|race|simultaneous|parallel|at once|in flight|at the same (?:moment|time)|at the same millisecond|simultaneously|both (?:calls|workers) /i;
/**
 * What counts as an aggregate assertion: the test must look at the *set* of outcomes, not just that
 * no call threw. `filter(...).length`, `every(...)`, `some(...)` and an explicit expected-count (1, 0,
 * N) all qualify; so does asserting a limit field the race could have outrun (a lockout, a filled
 * attempt), because that is the observable consequence the race would corrupt.
 */
const AGGREGATE_ASSERTIONS =
  /\bfulfilled\b|\.status ===|exactly one|at most once|allSettled|\bwinner\b|\.filter\(|\.every\(|\.some\(|length,?\s*(?:0|1|\d+)|lockedUntil|attempts\b/i;

/** Return the source of every `test("...", async () => { ... })` block, with its name. */
export function extractTests(src) {
  const out = [];
  const re = /^test\(\s*"((?:[^"\\]|\\.)*)"/gm;
  let m;
  while ((m = re.exec(src)) !== null) {
    // Walk forward to the matching closing paren of this test( call.
    let depth = 0;
    let started = false;
    let end = m.index;
    for (let i = m.index; i < src.length; i++) {
      const c = src[i];
      if (c === "(") {
        depth++;
        started = true;
      } else if (c === ")") {
        depth--;
        if (started && depth === 0) {
          end = i;
          break;
        }
      }
    }
    out.push({ name: m[1], body: src.slice(m.index, end + 1) });
  }
  return out;
}

function classfileFindings(tests, file) {
  const findings = [];
  for (const t of tests) {
    if (!CONCURRENT_WORDS.test(t.name)) continue;
    const single = !/Promise\.all(Settled)?\(/.test(t.body);
    // An awaited loop is the classic "race test" that serialises.
    const awaitedLoop = /for\s*\([^)]*\)\s*\{[^}]*await\s/.test(t.body) && !/Promise\.all(Settled)?\(/.test(t.body);
    if (single || awaitedLoop) {
      findings.push(`${file}: "${t.name}" is named as a race but issues one call at a time`);
    }
    if (!AGGREGATE_ASSERTIONS.test(t.body)) {
      findings.push(`${file}: "${t.name}" does not assert on the aggregate outcome`);
    }
  }
  return findings;
}

const findings = [];
let claimed = 0;
for (const rel of FILES) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) continue;
  const tests = extractTests(fs.readFileSync(full, "utf8"));
  claimed += tests.filter((t) => CONCURRENT_WORDS.test(t.name)).length;
  findings.push(...classfileFindings(tests, rel));
}

if (process.argv.includes("--selftest")) {
  const serialised = `test("concurrent submissions serialise", async () => {
    for (const x of [1, 2, 3]) { await submit(x); }
    assert.equal(count, 3);
  });`;
  const fake = classfileFindings(extractTests(serialised), "selftest");
  const real = `test("concurrent submissions serialise", async () => {
    const results = await Promise.all([1, 2, 3].map(submit));
    assert.equal(results.filter(r => r.ok).length, 1);
  });`;
  const ok = classfileFindings(extractTests(real), "selftest");
  if (fake.length === 0) {
    console.error("check_concurrency_coverage --selftest: an awaited loop was not flagged");
    process.exit(1);
  }
  if (ok.length !== 0) {
    console.error(`check_concurrency_coverage --selftest: a real race was flagged: ${ok[0]}`);
    process.exit(1);
  }
  console.log("check_concurrency_coverage --selftest: OK (awaited loop flagged, real race accepted)");
  process.exit(0);
}

if (findings.length) {
  for (const f of findings) console.error(`  ✖ ${f}`);
  console.error(`\ncheck_concurrency_coverage: ${findings.length} problem(s)`);
  process.exit(1);
}
console.log(`Concurrency-coverage check passed: ${claimed} test(s) claimed as races, each issuing concurrent calls and asserting the aggregate outcome.`);

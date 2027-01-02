#!/usr/bin/env node
/**
 * The query that FINDS dispatchable jobs and the RUNNER's allowlist must be the same vocabulary.
 *
 * These two halves were written independently and drifted:
 *
 *   matching/dispatchRunner.ts   const DISPATCHABLE_STATUSES = new Set(["POSTED", "QUOTING"])
 *   index.ts                     .where("status", "==", "POSTED")
 *
 * The consequence was not an error. A job moves DRAFT -> POSTED -> QUOTING as quotes arrive, so the
 * moment a worker quoted, the job stopped being fetched by the dispatcher and was never matched to
 * anyone else. That is the exact moment competition between workers is the point, and it presents as
 * a quiet marketplace rather than as a bug -- nothing failed, nothing logged, fewer people were
 * contacted.
 *
 * ## Why this cannot be a unit test
 *
 * It was written as one first, and the probe showed the test was worthless: reverting the query to
 * `== "POSTED"` left every test green, because the query lives in `index.ts` and the pure suite never
 * imports it (importing the entry point would drag its whole graph into the coverage denominator --
 * see check_pure_suite_isolation.mjs). A test that only drives the runner proves the runner accepts
 * QUOTING, which was never in doubt.
 *
 * So this is a source guard, and it is narrow on purpose: it checks that the dispatch query's status
 * filter is DERIVED from the runner's allowlist rather than written out again. Deriving is what makes
 * the two cannot-drift; a second literal is what let them drift in the first place.
 *
 * Usage: node scripts/check_dispatch_status_agreement.mjs [--selftest]
 */
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import os from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

const RUNNER = "functions/src/matching/dispatchRunner.ts";
const INDEX = "functions/src/index.ts";

let root = repoRoot;

export function check(dir) {
  const errors = [];
  let runner;
  let index;
  try {
    runner = readFileSync(join(dir, RUNNER), "utf8");
    index = readFileSync(join(dir, INDEX), "utf8");
  } catch (e) {
    return [`cannot read ${RUNNER} or ${INDEX}: ${e.message}`];
  }

  // 1. The allowlist must exist and be exported, so the query has something to derive from.
  if (!/export const DISPATCHABLE_STATUSES/.test(runner)) {
    errors.push(
      `${RUNNER} no longer exports DISPATCHABLE_STATUSES. The query cannot derive its filter from a ` +
        `private set, which is how the two halves drifted apart.`,
    );
  }
  if (!/export const DISPATCHABLE_STATUS_LIST/.test(runner)) {
    errors.push(
      `${RUNNER} no longer exports DISPATCHABLE_STATUS_LIST, the ordered form a Firestore ` +
        `\`in\` query needs.`,
    );
  }

  // 2. The query must use that list, not a literal status.
  if (!/where\("status",\s*"in",\s*dispatchableStatuses\)/.test(index)) {
    errors.push(
      `${INDEX} does not filter the dispatch query with \`where("status", "in", dispatchableStatuses)\`. ` +
        `A literal here is what let it ask for POSTED alone while the runner accepted QUOTING, so ` +
        `a job stopped being dispatched the moment a worker quoted on it.`,
    );
  }

  // 3. And it must not ALSO contain a hardcoded dispatchable status in that query, which would
  //    mean the derived filter is decorative.
  const queryAt = index.indexOf('where("dispatchEnabled", "==", true)');
  if (queryAt !== -1) {
    const slice = index.slice(queryAt, queryAt + 700);
    const literal = /where\("status",\s*"==",\s*"(POSTED|QUOTING)"/.exec(slice);
    if (literal) {
      errors.push(
        `${INDEX} still has a literal status filter (${literal[0]}) in the dispatch query. Two ` +
          `filters in one query is either dead code or a contradiction; the derived one must be the ` +
          `only one.`,
      );
    }
  } else {
    errors.push(`${INDEX} no longer has the \`dispatchEnabled == true\` job query this guard checks.`);
  }

  // 4. INT-003: the sweep must REPORT how many jobs it skipped, by reason class. A job without
  //    pinned coordinates is refused as NO_LOCATION (D-2026-11-24-2) and the runner records that
  //    reason on the job, but if the sweep log only says "0 dispatched, 0 failed" then a sweep in
  //    which every job lacked coordinates is indistinguishable from a quiet minute.
  if (!/result\.action === "SKIPPED" \|\| result\.action === "STOPPED"/.test(index)) {
    errors.push(
      `${INDEX} sweepDispatchWindows no longer counts SKIPPED/STOPPED tick results. A refused job ` +
        `(for example NO_LOCATION) must be counted as skipped, not silently dropped from the log.`,
    );
  }
  if (!/skipped \(\$\{noLocation\} NO_LOCATION\)/.test(index)) {
    errors.push(
      `${INDEX} sweepDispatchWindows no longer reports the skipped count, including NO_LOCATION, ` +
        `in its log line. Operator visibility of "skipped, and why" is INT-003's acceptance test.`,
    );
  }

  return errors;
}

function selftest() {
  const failures = [];
  const tmp = mkdtempSync(join(os.tmpdir(), "dispatch-agree-"));
  try {
    const runner = readFileSync(join(repoRoot, RUNNER), "utf8");
    const index = readFileSync(join(repoRoot, INDEX), "utf8");
    mkdirSync(join(tmp, "functions/src/matching"), { recursive: true });
    const write = (runnerText, indexText) => {
      writeFileSync(join(tmp, RUNNER), runnerText);
      writeFileSync(join(tmp, INDEX), indexText);
    };

    // (a) the real tree must pass, or the guard is testing something nobody ships.
    write(runner, index);
    for (const m of check(tmp)) failures.push(`faithful fixture: ${m}`);

    // (b) the exact historical defect: query narrowed to POSTED.
    write(runner, index.replace(/where\("status", "in", dispatchableStatuses\)/, 'where("status", "==", "POSTED")'));
    if (!check(tmp).some((m) => m.includes("in\", \"dispatchableStatuses") || m.includes("dispatchableStatuses"))) {
      failures.push("a literal POSTED query was not refused");
    }

    // (c) a second literal alongside the derived filter.
    write(
      runner,
      index.replace(
        'where("dispatchEnabled", "==", true)',
        'where("dispatchEnabled", "==", true).where("status", "==", "POSTED")',
      ),
    );
    if (!check(tmp).some((m) => m.includes("literal status filter"))) {
      failures.push("a duplicate literal status filter was not refused");
    }

    // (d) an allowlist that is no longer exported.
    write(runner.replace("export const DISPATCHABLE_STATUSES", "const DISPATCHABLE_STATUSES"), index);
    if (!check(tmp).some((m) => m.includes("no longer exports DISPATCHABLE_STATUSES"))) {
      failures.push("a private allowlist was not refused");
    }

    // (e) a sweep that stops reporting its skipped count (INT-003).
    write(runner, index.replace(/skipped \(\$\{noLocation\} NO_LOCATION\)/, "skipped"));
    if (!check(tmp).some((m) => m.includes("skipped count"))) {
      failures.push("a sweep log without the skipped/NO_LOCATION count was not refused");
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    console.error("check_dispatch_status_agreement selftest FAILED:");
    for (const m of failures) console.error(`  - ${m}`);
    process.exit(1);
  }
  console.log(
    "check_dispatch_status_agreement --selftest: OK (the live tree passes; a literal POSTED query, a " +
      "duplicate literal filter and a private allowlist are each refused)",
  );
}

if (process.argv.includes("--selftest")) {
  selftest();
  process.exit(0);
}

const found = check(repoRoot);
if (found.length) {
  for (const error of found) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_dispatch_status_agreement: FAILED (${found.length} problem(s))`);
  process.exit(1);
}
console.log(
  "check_dispatch_status_agreement: OK (the dispatch query derives its status filter from the " +
    "runner's allowlist, so a job cannot stop being matched the moment it receives a quote)",
);

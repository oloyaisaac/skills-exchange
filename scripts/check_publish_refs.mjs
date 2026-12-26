#!/usr/bin/env node
/**
 * AUDIT-R39: five jobs force-pushed to one branch, so four of them lost their evidence.
 *
 * Every workflow publishes a failure log to git so a red job is diagnosable from the repository
 * (GitHub's log blobs are not readable from the environment that does this work). Each publisher did
 *
 *     git checkout --orphan <tmp> && git add -f ci-logs && git push -f origin HEAD:ci-logs
 *
 * with a `HEAD:ci-logs` that is IDENTICAL across all five. A force-push replaces the whole branch,
 * so the publisher that finished last deleted the log of every publisher before it — and every one
 * of those steps reported success, because a successful force-push is a successful force-push.
 *
 * The consequence was concrete: a failing rules run published `rules.log` to `ci-logs`, and the
 * Android job erased it minutes later. The rule that was broken could not be read from the place the
 * workflow said it would be, and the workflow said it worked.
 *
 * This guard requires that no two publishers push to the same ref. It reports the exact
 * `HEAD:<ref>` collisions and which files declare them.
 *
 * `--selftest` proves it fails on a real collision.
 *
 * Run: node scripts/check_publish_refs.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WORKFLOWS = ".github/workflows";

/** Every `git push ... HEAD:<ref>` in a file, with a line number. */
export function publishRefs(source) {
  const out = [];
  const lines = source.split("\n");
  lines.forEach((line, index) => {
    // `git push -f origin HEAD:ci-logs` and `git push origin HEAD:x` both count.
    const match = /git\s+push\b[^\n]*?\bHEAD:([A-Za-z0-9._\/-]+)/.exec(line);
    if (match) out.push({ ref: match[1], line: index + 1 });
  });
  return out;
}

function workflowFiles(treeRoot) {
  const dir = path.join(treeRoot, WORKFLOWS);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
    .map((name) => path.join(dir, name));
}

export function check(treeRoot) {
  const problems = [];
  const byRef = new Map();
  for (const file of workflowFiles(treeRoot)) {
    const relative = path.relative(treeRoot, file);
    for (const { ref, line } of publishRefs(fs.readFileSync(file, "utf8"))) {
      if (!byRef.has(ref)) byRef.set(ref, []);
      byRef.get(ref).push(`${relative}:${line}`);
    }
  }

  for (const [ref, sites] of byRef) {
    if (sites.length > 1) {
      problems.push(
        `${sites.length} publishers force-push to the same ref \`${ref}\`: ${sites.join(", ")}. ` +
          `A force-push replaces the whole branch, so only the last one to finish keeps its log ` +
          `-- and every one of them reports success. Give each publisher its own ref.`
      );
    }
  }
  return problems;
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();

  const problems = check(root);
  if (problems.length > 0) {
    console.error(`Publish-ref check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(`check_publish_refs: OK (every failure-log publisher has its own ref)`);
}

function runSelfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "publish-refs-"));
  const dir = path.join(tmp, WORKFLOWS);
  fs.mkdirSync(dir, { recursive: true });
  // The exact shape that broke: two jobs, both pushing HEAD:ci-logs.
  fs.writeFileSync(
    path.join(dir, "a.yml"),
    "jobs:\n  one:\n    steps:\n      - run: git push -f origin HEAD:ci-logs\n"
  );
  fs.writeFileSync(
    path.join(dir, "b.yml"),
    "jobs:\n  two:\n    steps:\n      - run: git push -f origin HEAD:ci-logs\n"
  );

  const collided = check(tmp);
  let failures = 0;
  if (collided.length === 0) {
    console.error("  selftest 'two publishers, one ref': guard did NOT fail — it is decoration");
    failures += 1;
  } else {
    console.log(`  selftest 'two publishers, one ref': caught (${collided[0].slice(0, 90)}…)`);
  }

  // Separate refs must pass, or the guard is unusable.
  fs.writeFileSync(
    path.join(dir, "b.yml"),
    "jobs:\n  two:\n    steps:\n      - run: git push -f origin HEAD:ci-logs-rules\n"
  );
  const separated = check(tmp);
  if (separated.length !== 0) {
    console.error(`  selftest 'separate refs': false positive — ${separated[0]}`);
    failures += 1;
  } else {
    console.log("  selftest 'separate refs': correctly clean");
  }

  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures > 0) {
    console.error(`check_publish_refs --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_publish_refs --selftest: OK (1 defect caught, 1 innocent layout left alone)");
}

main();

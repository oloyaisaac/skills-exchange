#!/usr/bin/env node
/**
 * PHASE 2 / §9: the job states in which a precise position may be shared must be job states that
 * exist.
 *
 * Found while wiring `getWorkerWhereabouts`: `locationPrivacy.COORDINATION_STATUSES` listed
 * `WORKER_SELECTED, ACCEPTED, IN_PROGRESS, WORK_COMPLETED`. The client's `JobStatus` enum has thirteen
 * values, including `WORKER_EN_ROUTE` and `ARRIVED` -- the two states that exist BECAUSE the provider
 * is travelling to a client. Neither was in the list, and `WORK_COMPLETED` is not a status the product
 * has at all (`COMPLETED` is). So the rule read as "the position is shared while the parties are
 * coordinating" and actually meant "the position stops being shared the moment the worker sets off",
 * which is the inverse.
 *
 * Nothing caught it because the list is strings on one side and an enum on the other, and no test
 * compared them. This compares them.
 */
import * as fs from "node:fs";
import path from "node:path";

/** The coordination list from the policy core. */
export function coordinationStatuses(source) {
  const m = source.match(/const COORDINATION_STATUSES = \[([\s\S]*?)\]/);
  if (!m) return null;
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

/** The client's `JobStatus` enum values. */
export function clientJobStatuses(source) {
  const m = source.match(/enum class JobStatus\(val value: String\)\s*\{([\s\S]*?);/);
  if (!m) return null;
  return [...m[1].matchAll(/\w+\(\s*"([^"]+)"\s*\)/g)].map((x) => x[1]);
}

export function selftest() {
  const problems = [];
  const list = coordinationStatuses('const COORDINATION_STATUSES = [\n  "A",\n  "B",\n];');
  if (JSON.stringify(list) !== JSON.stringify(["A", "B"])) problems.push("coordination parse");
  const en = clientJobStatuses('enum class JobStatus(val value: String) {\n    A("A"),\n    B("B");\n}');
  if (JSON.stringify(en) !== JSON.stringify(["A", "B"])) problems.push("enum parse");
  return problems;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const own = selftest();
  if (own.length) {
    console.error(`check_location_statuses selftest: FAILED (${own.join(", ")})`);
    process.exit(1);
  }
  if (process.argv.includes("--selftest")) {
    console.log("check_location_statuses selftest: OK");
    process.exit(0);
  }

  const root = process.cwd();
  const policyFile = path.join(root, "functions/src/locationPrivacy.ts");
  const clientFile = path.join(root, "app/src/main/java/com/example/data/db/Entities.kt");
  for (const f of [policyFile, clientFile]) {
    if (!fs.existsSync(f)) {
      console.error(`check_location_statuses: ${path.relative(root, f)} is missing — the guard is stale`);
      process.exit(1);
    }
  }
  const coordination = coordinationStatuses(fs.readFileSync(policyFile, "utf8"));
  const statuses = clientJobStatuses(fs.readFileSync(clientFile, "utf8"));

  const problems = [];
  if (!coordination?.length) problems.push("could not read COORDINATION_STATUSES from locationPrivacy.ts");
  if (!statuses?.length) problems.push("could not read the JobStatus enum from Entities.kt");

  const known = new Set(statuses ?? []);
  for (const status of coordination ?? []) {
    if (!known.has(status)) {
      problems.push(
        `"${status}" is in COORDINATION_STATUSES but is not a JobStatus the client can produce. ` +
          `A coordination state nothing can reach is a rule that never applies.`
      );
    }
  }
  // The two states that exist BECAUSE a provider is travelling. Their absence is the exact defect
  // this guard was written for, so they are required rather than merely implied.
  for (const required of ["WORKER_EN_ROUTE", "ARRIVED"]) {
    if (!(coordination ?? []).includes(required)) {
      problems.push(
        `COORDINATION_STATUSES omits ${required}. That is the state in which the parties are ` +
          `coordinating a visit; a position shared "while coordinating" must include it.`
      );
    }
  }

  if (problems.length) {
    console.error(`check_location_statuses: FAILED (${problems.length})`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(`check_location_statuses: OK (all ${coordination.length} coordination states are real JobStatus values)`);
}

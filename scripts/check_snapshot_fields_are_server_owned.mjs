#!/usr/bin/env node
/**
 * D-2026-11-24-48: every field the pricing-snapshot writer produces must be server-owned.
 *
 * `serverOwnedJobFieldsTouched()` in `firestore.rules` is an ENUMERATED list, and the rules file itself
 * carries the warning: "a field added tomorrow is client-writable until somebody remembers to list it
 * here". The snapshot writer is the highest-stakes instance of that warning, because
 * `escrowRelease` pays `workerNetEarningsUgx` VERBATIM -- a client that could write it would name its
 * own payout, and the release path would honour it rather than recompute.
 *
 * A comment cannot enforce that. This guard reads the field set the writer actually produces (by
 * executing it, not by grepping) and fails when any field is missing from the rules list, or when the
 * rules list names a snapshot field the writer no longer produces (a stale entry that suggests coverage
 * that is gone).
 *
 * It reads the writer's SOURCE rather than its compiled output, deliberately. The first version
 * imported `functions/lib/pricingSnapshot.js` and passed locally -- where `lib/` exists -- and failed on
 * every CI run, because `Documentation checks` checks out the repository and runs `npm ci` without ever
 * building the functions. A guard that only works on a developer's machine is worse than no guard: it
 * is green exactly where nobody is looking.
 *
 * Reading source means anchoring on a real structure rather than a grep. The body of
 * `pricingSnapshotJobFields` is a single returned object literal, so its top-level `key:` names ARE the
 * field set; a key that is renamed is a key this sees renamed.
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = join(repoRoot, "firestore.rules");

/** Fields that are legitimately part of the job ALREADY and are not unique to the snapshot. */
const PRE_EXISTING = new Set(["laborTotal", "materialsSubtotal"]);

function fail(problems) {
  for (const p of problems) console.error(`  ✖ ${p}`);
  console.error(`check_snapshot_fields_are_server_owned: ${problems.length} problem(s)`);
  process.exitCode = 1;
}

/** Check the create branch separately: updates diff resource.data, creates have no prior document. */
export function createProtectionProblems(source, written) {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const helper = /function jobSnapshotFieldsAbsentOnCreate\(\)\s*\{\s*return\s*!request\.resource\.data\.keys\(\)\.hasAny\(\[([\s\S]*?)\]\);\s*\}/.exec(clean);
  if (!helper) return ["cannot verify the fail-closed snapshot create helper"];
  const protectedFields = new Set([...helper[1].matchAll(/'([A-Za-z0-9_]+)'/g)].map(m => m[1]));
  const errors = written.filter(field => !protectedFields.has(field)).map(field => `snapshot field ${field} is not protected on create`);
  const create = /match\s+\/jobs\/\{jobId\}\s*\{[\s\S]*?allow\s+create\s*:\s*if\s+([\s\S]*?);/.exec(clean);
  if (!create || !/&&\s*jobSnapshotFieldsAbsentOnCreate\(\)\s*&&/.test(create[1])) {
    errors.push("jobs create rule does not require the snapshot create guard");
  }
  return errors;
}

async function main() {
  if (!existsSync(RULES)) {
    console.error("check_snapshot_fields_are_server_owned: firestore.rules not found");
    process.exitCode = 1;
    return;
  }
  const rules = readFileSync(RULES, "utf8");

  // The server-owned list, as the rules file actually spells it.
  const listMatch = /function serverOwnedJobFieldsTouched\(\)[\s\S]*?\.hasAny\(\[([\s\S]*?)\]\)/.exec(rules);
  if (!listMatch) {
    fail(["could not read serverOwnedJobFieldsTouched() from firestore.rules -- the guard cannot verify anything"]);
    return;
  }
  const serverOwned = new Set(
    [...listMatch[1].matchAll(/'([A-Za-z0-9_]+)'/g)].map((m) => m[1]),
  );

  // The writer's own field set, read from source.
  const writerPath = join(repoRoot, "functions", "src", "pricingSnapshot.ts");
  if (!existsSync(writerPath)) {
    fail([`${writerPath} not found -- the guard cannot verify the field set`]);
    return;
  }
  const writer = readFileSync(writerPath, "utf8");
  const fn = /export function pricingSnapshotJobFields\([\s\S]*?\n\}/.exec(writer);
  if (!fn) {
    fail(["could not find pricingSnapshotJobFields() in functions/src/pricingSnapshot.ts"]);
    return;
  }
  const body = /return \{([\s\S]*?)\n  \};/.exec(fn[0]);
  if (!body) {
    fail(["pricingSnapshotJobFields() no longer returns a plain object literal -- the guard cannot read its keys"]);
    return;
  }
  // Top-level `key:` at the literal's own indentation. Nested objects would be skipped, which is what
  // makes this a check on the DOCUMENT's fields rather than on every string in the function.
  const fields = [...body[1].matchAll(/^ {4}([A-Za-z0-9_]+):/gm)].map((m) => m[1]);
  if (fields.length === 0) {
    fail(["read zero fields from pricingSnapshotJobFields() -- the guard would pass vacuously"]);
    return;
  }

  const problems = [];
  const written = fields.filter((f) => !PRE_EXISTING.has(f));
  for (const field of written) {
    if (!serverOwned.has(field)) {
      problems.push(
        `the snapshot writer produces "${field}" but serverOwnedJobFieldsTouched() does not list it -- ` +
          `a client could write it directly, and escrowRelease pays workerNetEarningsUgx without recomputing`,
      );
    }
  }
  problems.push(...createProtectionProblems(rules, written));
  if (process.argv.includes("--selftest")) {
    const helperStart = rules.indexOf("function jobSnapshotFieldsAbsentOnCreate()");
    const helperEnd = rules.indexOf("\n    }", helperStart);
    const helper = rules.slice(helperStart, helperEnd);
    const withoutField = rules.slice(0, helperStart) + helper.replace("'workerNetEarningsUgx',", "") + rules.slice(helperEnd);
    const withoutCall = rules.replace("        jobSnapshotFieldsAbsentOnCreate() &&", "");
    const inverted = rules.replace("return !request.resource.data.keys().hasAny([\n        'workerNetEarningsUgx'", "return request.resource.data.keys().hasAny([\n        'workerNetEarningsUgx'");
    if (!createProtectionProblems(withoutField, written).length ||
        !createProtectionProblems(withoutCall, written).length ||
        !createProtectionProblems(inverted, written).length) {
      problems.push("snapshot create guard selftest failed to detect a removed field, call or negation");
    } else console.log("snapshot create guard selftest: OK (removed field, call and negation refused)");
  }

  // The reverse direction: a listed snapshot field the writer no longer produces is coverage that has
  // quietly become decoration.
  const SNAPSHOT_PREFIXES = ["pricing", "commissionUgx", "maintenanceUgx", "customerTotalUgx", "workerNetEarningsUgx", "platformFeeUgx", "additionalChargesUgx"];
  for (const field of serverOwned) {
    if (!SNAPSHOT_PREFIXES.some((p) => field === p || field.startsWith(p))) continue;
    if (!written.includes(field)) {
      problems.push(
        `serverOwnedJobFieldsTouched() lists "${field}" as a snapshot field, but the writer no longer produces it`,
      );
    }
  }

  if (problems.length) return fail(problems);
  console.log(
    `check_snapshot_fields_are_server_owned: OK (${written.length} snapshot fields, all server-owned; ` +
      `${serverOwned.size} fields in the server-owned list; create guarded)`,
  );
}

await main();

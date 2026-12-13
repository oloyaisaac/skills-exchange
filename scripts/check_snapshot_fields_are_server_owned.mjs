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
 * Executing the writer rather than parsing it matters: the field names live in an object literal that a
 * refactor can rename, and a grep-based check would keep passing against a name that no longer exists.
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = join(repoRoot, "firestore.rules");

/** Fields that are legitimately part of the job ALREADY and are not unique to the snapshot. */
const PRE_EXISTING = new Set(["laborTotal", "materialsSubtotal"]);

function fail(problems) {
  for (const p of problems) console.error(`  ✖ ${p}`);
  console.error(`check_snapshot_fields_are_server_owned: ${problems.length} problem(s)`);
  process.exitCode = 1;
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

  // Build a snapshot with the real writer, so the field set is the one production produces.
  const functionsDir = join(repoRoot, "functions");
  const require = createRequire(join(functionsDir, "package.json"));
  let fields;
  try {
    // `lib/` is the compiled output the callables run from; the tests use the same.
    const mod = await import(new URL("file://" + join(functionsDir, "lib", "pricingSnapshot.js")).href);
    fields = Object.keys(mod.pricingSnapshotJobFields(mod.buildPricingSnapshot({ servicePrice: 100_000, materialsCost: 0 })));
  } catch (error) {
    fail([`could not execute the snapshot writer (is functions/ built? run \`npm run build\`): ${error.message}`]);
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
      `${serverOwned.size} fields in the server-owned list)`,
  );
}

await main();

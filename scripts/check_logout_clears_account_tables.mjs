#!/usr/bin/env node
/**
 * AUDIT-R22: a per-account table that logout never clears survives the session.
 *
 * Sign-out and completed account deletion both route through `clearLocalStateAfterSignOut()` ->
 * `clearAllUserData()`. That method could only clear tables whose DAO had a bulk-delete method, so a
 * table with no `clearAll()` was silently skipped. `sos_incidents` was one: an incident carries the
 * raiser's uid plus GPS coordinates, and it stayed in Room after logout AND after a deleted account.
 *
 * This guard lists the per-account tables that must not outlive a session, and fails when one of them
 * is absent from `clearAllUserData()`.
 *
 * Deliberately retained tables are listed too, with the reason. Adding an entry to either list is a
 * decision someone has to write down -- which is the point: the previous behaviour was not a decision,
 * it was an omission that nothing could see.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = "app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt";
const DAOS = "app/src/main/java/com/example/data/db/Daos.kt";
const ENTITIES = [
  "app/src/main/java/com/example/data/db/Entities.kt",
  "app/src/main/java/com/example/data/db/Entities2.kt",
  "app/src/main/java/com/example/data/db/ExtraEntities.kt",
];

const errors = [];

function read(rel) {
  try {
    return readFileSync(join(root, rel), "utf8");
  } catch {
    return null;
  }
}

const repo = read(REPO);
const daos = read(DAOS);
if (repo === null) errors.push(`${REPO} is missing`);
if (daos === null) errors.push(`${DAOS} is missing`);

/**
 * Per-account tables (they hold data belonging to ONE account) -> the DAO method that clears them.
 * Each must be reachable from `clearAllUserData()`.
 */
const PER_ACCOUNT = {
  sos_incidents: "clearAllSosIncidents",
  user_profiles: "clearAll",
  worker_kyc: "clearAll",
  guarantors: "clearAll",
  worker_training: "clearAll",
  job_posts: "clearAll",
  job_photo_uploads: "clearAll",
  job_quotes: "clearAll",
  chat_messages: "clearAll",
  disputes: "clearAll",
  ratings: "clearAll",
  notifications: "clearAll",
  skill_endorsements: "clearAll",
  pending_actions: "clearAll",
  job_status_audit: "clearAll",
  reports: "clearAll",
};

/**
 * Tables that intentionally SURVIVE a sign-out, each with the reason. These are unreconciled
 * financial evidence: deleting them would destroy the record a dispute or refund depends on, and
 * `hasLocalWalletHistory()` reads them to decide whether a new account may be created on this device.
 */
const RETAINED_BY_DESIGN = {
  service_providers: "seeded catalogue, not account data",
  wallet_ledger: "unreconciled earnings evidence",
  wallet_withdrawals: "unreconciled withdrawal evidence",
  wallet_quarantine: "quarantined money awaiting a decision",
  wallet_amount_recovery: "recovery record for an unsent amount",
  money_amount_recovery: "typed recovery evidence for an unrepresentable legacy money value",
  dispute_amount_recovery: "recovery record for a dispute amount",
  quote_amount_recovery: "recovery record for a quote amount",
};

if (repo && daos) {
  const body = /suspend fun clearAllUserData\(\)\s*\{[\s\S]*?\n    \}/.exec(repo);
  let cleared = "";
  if (!body) {
    errors.push(`${REPO}: could not locate clearAllUserData() -- the guard would pass vacuously`);
  } else {
    cleared = body[0];
    for (const [table, method] of Object.entries(PER_ACCOUNT)) {
      // The DAO must actually offer the clearing method, or the repository cannot call it.
      if (!new RegExp(`${method}\\s*\\(`).test(daos)) {
        errors.push(
          `${DAOS}: no \`${method}()\` for the per-account table \`${table}\`. Without it ` +
            `clearAllUserData() cannot clear the table, which is exactly how sos_incidents leaked.`
        );
      }
      // ...and clearAllUserData must actually call it.
      if (!new RegExp(`\\.${method}\\s*\\(`).test(cleared)) {
        errors.push(
          `clearAllUserData() never calls \`${method}()\`, so \`${table}\` survives sign-out and ` +
            `account deletion. Add the clear, or record the table in RETAINED_BY_DESIGN with a reason.`
        );
      }
    }
  }

  // A retained table that is actually cleared is a contradiction worth surfacing.
  for (const table of Object.keys(RETAINED_BY_DESIGN)) {
    if (new RegExp(`${table}`).test(cleared)) {
      errors.push(
        `\`${table}\` is listed as retained by design but clearAllUserData() mentions it. ` +
          `Update the list to match reality.`
      );
    }
  }
}

// Every entity table must be classified, so a NEW table cannot be added and silently survive.
const allTables = new Set();
for (const file of ENTITIES) {
  const text = read(file);
  if (!text) continue;
  for (const match of text.matchAll(/tableName\s*=\s*"([a-z_]+)"/g)) allTables.add(match[1]);
}
for (const match of (read(DAOS) ?? "").matchAll(/FROM\s+([a-z_]+)/g)) allTables.add(match[1]);

const classified = new Set([...Object.keys(PER_ACCOUNT), ...Object.keys(RETAINED_BY_DESIGN)]);
const unclassified = [...allTables].filter((t) => !classified.has(t)).sort();
if (allTables.size > 0 && unclassified.length > 0) {
  errors.push(
    `unclassified table(s): ${unclassified.join(", ")}. Every account-bearing table must be listed ` +
      `either in PER_ACCOUNT (and cleared on sign-out) or in RETAINED_BY_DESIGN with a reason.`
  );
}

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_logout_clears_account_tables: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log(
  `check_logout_clears_account_tables: OK (${Object.keys(PER_ACCOUNT).length} per-account table(s) ` +
    `cleared at sign-out, ${Object.keys(RETAINED_BY_DESIGN).length} retained by design, ` +
    `${allTables.size} table(s) classified)`
);

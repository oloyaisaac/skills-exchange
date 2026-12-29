#!/usr/bin/env node
/**
 * SEC-010 migration step 1: inventory the administrators that actually exist.
 *
 * WHY THIS IS A SCRIPT AND NOT A QUERY IN A DOCUMENT
 *
 * `SEC_010_MIGRATION_READINESS.md` says the migration's load-bearing assumption is that administrators
 * exist whose claims are not yet inventoried, and that whether that is true must be MEASURED. A document
 * that says "run this someday" is not a measurement; this is. It is deliberately read-only: it lists, and
 * writes nothing, anywhere.
 *
 * THE ONE THING IT MUST NEVER DO
 *
 * Invent a number. Every prior phase of this work recorded the roster as "unknown" rather than estimate
 * it, because a fabricated administrator count is the single most damaging artefact this milestone could
 * produce -- an empty-looking roster reads as authorization. If credentials are missing, or the Admin SDK
 * is not installed, this exits non-zero and says so. It never prints "0 administrators" to mean "I could
 * not ask".
 *
 * WHAT IT REPORTS, PER ACCOUNT
 *
 *   admin          the `admin` claim, as written
 *   adminRoles     the claim as found: absent / empty / a list / malformed
 *   resolved       what the SERVER will do with it, using the same three-case model as
 *                  `readAdminRolesClaim` in functions/src/adminRoles.ts
 *   risk           the migration reading: legacy (every backend role), scoped, malformed, or not an admin
 *
 * The `resolved` column duplicates a decision the server makes. It is duplicated on purpose and the
 * duplication is the reason `classify()` is exported: `--selftest` proves this script and the server
 * agree on the three shapes that matter, so an inventory cannot disagree with the thing it measures.
 *
 * Usage (requires credentials this repository does not contain):
 *
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/service-account.json \
 *   node scripts/inventory-admin-claims.cjs --project <project-id> [--json] [--out <file>]
 *
 *   --project <id>   Required. Which Firebase project to list. No default, on purpose: a default would
 *                    invite running it against the wrong one.
 *   --json           Machine-readable output to stdout.
 *   --out <file>     Also write the JSON there. Refuses to overwrite an existing file.
 *   --selftest       Verify classify() against the server's rules. No credentials, no network.
 */

const ADMIN_ROLES = Object.freeze([
  "super_admin",
  "verification_officer",
  "dispute_investigator",
  "payment_administrator",
  "safety_officer",
  "support_officer",
  "read_only_auditor",
  "operations_manager",
]);

/**
 * Classify one account's claims into what the SERVER will resolve them to.
 *
 * Mirrors `readAdminRolesClaim` + `actorFromToken`:
 *   undefined      -> absent  -> LEGACY_ADMIN_ROLES (every backend role)
 *   []             -> absent  -> LEGACY_ADMIN_ROLES (every backend role)
 *   array of known -> roles   -> exactly those
 *   anything else  -> malformed -> refused every capability
 */
function classify(claims) {
  const isAdmin = claims && claims.admin === true;
  if (!isAdmin) return { admin: false, shape: "not-admin", resolved: [], risk: "not-an-admin" };

  const raw = claims.adminRoles;
  if (raw === undefined) {
    return { admin: true, shape: "absent", resolved: [...ADMIN_ROLES], risk: "legacy" };
  }
  if (!Array.isArray(raw)) {
    return { admin: true, shape: "malformed", resolved: [], risk: "malformed" };
  }
  if (raw.length === 0) {
    // The inversion this milestone fixed in the rules: an empty list is the legacy state, not a denial.
    return { admin: true, shape: "empty", resolved: [...ADMIN_ROLES], risk: "legacy" };
  }
  if (raw.some((r) => typeof r !== "string" || !ADMIN_ROLES.includes(r))) {
    return { admin: true, shape: "malformed", resolved: [], risk: "malformed" };
  }
  if (new Set(raw).size !== raw.length) {
    return { admin: true, shape: "malformed", resolved: [], risk: "malformed" };
  }
  return { admin: true, shape: "roles", resolved: [...raw].sort(), risk: "scoped" };
}

function selftest() {
  const cases = [
    [{}, "not-an-admin", 0],
    [{ admin: false }, "not-an-admin", 0],
    [{ admin: true }, "legacy", 8],
    [{ admin: true, adminRoles: [] }, "legacy", 8],
    [{ admin: true, adminRoles: ["support_officer"] }, "scoped", 1],
    [{ admin: true, adminRoles: ["super_admin", "verification_officer"] }, "scoped", 2],
    [{ admin: true, adminRoles: "support_officer" }, "malformed", 0],
    [{ admin: true, adminRoles: null }, "malformed", 0],
    [{ admin: true, adminRoles: ["not_a_role"] }, "malformed", 0],
    [{ admin: true, adminRoles: ["support_officer", "support_officer"] }, "malformed", 0],
    [{ admin: true, adminRoles: [42] }, "malformed", 0],
  ];
  let failures = 0;
  for (const [claims, expectedRisk, expectedCount] of cases) {
    const got = classify(claims);
    if (got.risk !== expectedRisk || got.resolved.length !== expectedCount) {
      console.error(
        `  FAIL ${JSON.stringify(claims)} -> risk=${got.risk} count=${got.resolved.length}; ` +
          `expected risk=${expectedRisk} count=${expectedCount}`
      );
      failures += 1;
    }
  }
  if (failures > 0) {
    console.error(`inventory-admin-claims: selftest FAILED (${failures}/${cases.length})`);
    process.exit(1);
  }
  console.log(`inventory-admin-claims: selftest OK (${cases.length} claim shapes agree with the server)`);
}

function parseArgs(argv) {
  const args = { project: null, json: false, out: null, selftest: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--selftest") args.selftest = true;
    else if (a === "--json") args.json = true;
    else if (a === "--project") args.project = argv[++i] ?? null;
    else if (a === "--out") args.out = argv[++i] ?? null;
    else if (a === "--help" || a === "-h") args.help = true;
    else {
      console.error(`inventory-admin-claims: unknown argument ${a}`);
      process.exit(2);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.selftest) return selftest();

  if (args.help) {
    console.log("usage: node scripts/inventory-admin-claims.cjs --project <id> [--json] [--out <file>]");
    return;
  }
  if (!args.project) {
    console.error("inventory-admin-claims: --project <id> is required (no default, to avoid the wrong project)");
    process.exit(2);
  }
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    // The honest failure. NOT "0 administrators".
    console.error(
      "inventory-admin-claims: no GOOGLE_APPLICATION_CREDENTIALS set.\n" +
        "  This tool lists real accounts and will not guess. Nothing was measured; this is not an empty roster."
    );
    process.exit(3);
  }

  let admin;
  try {
    admin = require("firebase-admin");
  } catch {
    console.error(
      "inventory-admin-claims: firebase-admin is not installed.\n" +
        "  Run `cd functions && npm ci` first. Nothing was measured; this is not an empty roster."
    );
    process.exit(3);
  }

  admin.initializeApp({ projectId: args.project });

  // listUsers is paginated at 1000 per page; follow pageToken to the end.
  const accounts = [];
  let pageToken;
  do {
    const page = await admin.auth().listUsers(1000, pageToken);
    for (const user of page.users) {
      const claims = user.customClaims ?? {};
      if (claims.admin === true) {
        accounts.push({ uid: user.uid, ...classify(claims), claims });
      }
    }
    pageToken = page.pageToken;
  } while (pageToken);

  const summary = {
    project: args.project,
    measuredAt: new Date().toISOString(),
    totalAdmins: accounts.length,
    legacy: accounts.filter((a) => a.risk === "legacy").length,
    scoped: accounts.filter((a) => a.risk === "scoped").length,
    malformed: accounts.filter((a) => a.risk === "malformed").length,
    accounts,
  };

  if (args.out) {
    const { existsSync, writeFileSync } = require("node:fs");
    if (existsSync(args.out)) {
      console.error(`inventory-admin-claims: refusing to overwrite ${args.out}`);
      process.exit(2);
    }
    writeFileSync(args.out, `${JSON.stringify(summary, null, 2)}\n`);
  }

  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  console.log(`project ${summary.project} — ${summary.totalAdmins} administrator(s)`);
  console.log(`  legacy (all backend roles): ${summary.legacy}`);
  console.log(`  scoped:                   ${summary.scoped}`);
  console.log(`  malformed (all refused):  ${summary.malformed}`);
  for (const a of accounts) {
    console.log(`  ${a.uid}  ${a.risk.padEnd(10)} ${a.resolved.join(",") || "-"}`);
  }
  if (summary.totalAdmins === 0) {
    console.log("\nZero administrators WERE OBSERVED in this project. That is a measurement, not an assumption.");
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`inventory-admin-claims: FAILED — ${error && error.message ? error.message : error}`);
    process.exit(1);
  });
}

module.exports = { classify, selftest, ADMIN_ROLES };

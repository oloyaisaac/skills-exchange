#!/usr/bin/env node
/**
 * GAP-006 T-01: enumerate administrators so the migration has a starting point.
 *
 * This exists because the migration cannot begin at an unknown baseline. The completion flag
 * (`docs/security/GAP_006_AUTHORIZATION_SPEC.md` §2.6) gates on "no account still resolves to
 * LEGACY_ADMIN_ROLES", and that sentence is meaningless without a way to count such accounts.
 *
 * WHAT IT DOES
 *   Lists every Firebase Auth user whose custom claims carry `admin: true`, with the claims that decide
 *   what they can do. Read-only: it never writes and never calls setCustomUserClaims.
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 *   It does not record email, phone number, display name, last sign-in or any other personal data. The
 *   migration needs to know WHICH UID holds WHAT, nothing else; an inventory that also collected contact
 *   details would be a new store of personal data created by a security task. `--email` is accepted only
 *   to resolve an address to a UID, and the address is never written to the output.
 *
 * THE FOUR CATEGORIES IT REPORTS
 *   The design review found that "which administrators exist" has four different answers depending on
 *   where you look, and collapsing them is how a roster gets invented:
 *
 *     legacy        admin: true, no adminRoles  -> resolves to ALL SEVEN ROLES. These are the ones the
 *                                                    migration must eliminate, and there is no way to
 *                                                    tell a deliberate legacy operator from an accident.
 *     roleBearing   admin: true WITH adminRoles -> genuinely least-privilege already.
 *     revoked       adminRevoked: true          -> dead code today (nothing writes it), reported so the
 *                                                    field's absence from the fleet is visible rather
 *                                                    than assumed.
 *     inconsistent  adminRoles but admin:false  -> a claim set that cannot arise from either supported
 *                                                    writer; a hand edit or a failed partial write.
 *
 * EXIT CODES
 *   0  inventory produced
 *   2  no credentials - the honest answer is "cannot inventory", NOT "no administrators"
 *   3  the fleet is empty - reported distinctly, because an empty production fleet and a failed read
 *      must never look the same
 *
 * Usage:
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/service-account.json node tools/admin_inventory.mjs
 *   node tools/admin_inventory.mjs --out tools/admin_inventory.json
 */
import { writeFileSync } from "node:fs";

function load(name, fallback) {
  try {
    return require(name);
  } catch {
    try {
      return require(fallback);
    } catch {
      return null;
    }
  }
}

const admin = load("firebase-admin", "../functions/node_modules/firebase-admin");

function argument(name) {
  const index = process.argv.indexOf(name);
  return index > 0 ? process.argv[index + 1] : undefined;
}

/**
 * Classify one user's claims.
 *
 * Exported so the classifier is testable without Firebase: the interesting logic is the classification,
 * and a test that needed a live project to exercise it would never run in CI.
 */
export function classify(claims) {
  const raw = claims ?? {};
  const hasAdmin = raw.admin === true;
  const roles = Array.isArray(raw.adminRoles)
    ? raw.adminRoles.filter((role) => typeof role === "string")
    : [];
  const revoked = raw.adminRevoked === true;

  if (revoked) return { category: "revoked", roles, effective: "none (revoked)" };
  if (hasAdmin && roles.length === 0) {
    // The whole point of the inventory. Not an error - it is the pre-migration shape, and the reason
    // the migration exists.
    return { category: "legacy", roles: [], effective: "ALL SEVEN ROLES (legacy fallback)" };
  }
  if (hasAdmin && roles.length > 0) {
    return { category: "roleBearing", roles, effective: roles.join(", ") };
  }
  if (!hasAdmin && roles.length > 0) {
    return {
      category: "inconsistent",
      roles,
      // Reachable from neither assignAdminRole (which sets admin = roles.length > 0) nor grant-admin.js
      // (which never writes adminRoles), so it means a hand edit or a partial write, and it is reported
      // rather than silently treated as "not an admin".
      effective: "claims cannot arise from a supported writer",
    };
  }
  return { category: "none", roles: [], effective: "none" };
}

/** Summarise a list of classified entries. Counts only; no identities in the summary. */
export function summarise(entries) {
  const counts = { legacy: 0, roleBearing: 0, revoked: 0, inconsistent: 0 };
  for (const entry of entries) {
    if (entry.category in counts) counts[entry.category] += 1;
  }
  return {
    ...counts,
    total: entries.length,
    // The number that must reach zero before the completion flag may be set.
    stillLegacy: counts.legacy,
    requiresMigration: counts.legacy + counts.inconsistent > 0,
  };
}

async function main() {
  const out = argument("--out");

  if (!admin) {
    console.error("admin_inventory: firebase-admin is not installed, so no inventory can be produced.");
    console.error("  Run `npm ci` in functions/ first. This is an environmental failure, not an empty fleet.");
    process.exit(2);
  }
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.FIREBASE_CONFIG) {
    console.error("admin_inventory: no service account in GOOGLE_APPLICATION_CREDENTIALS.");
    console.error("  The honest answer is CANNOT INVENTORY. It is not \"no administrators exist\".");
    console.error("  Production and staging are both unreachable from this workspace:");
    console.error("    production: skills-exchange-f9189");
    console.error("    staging:    skills-exchange-staging-6b2d");
    process.exit(2);
  }

  admin.initializeApp({ credential: admin.credential.applicationDefault() });

  const entries = [];
  let pageToken;
  do {
    const page = await admin.auth().listUsers(1000, pageToken);
    for (const user of page.users) {
      const c = classify(user.customClaims);
      if (c.category === "none") continue; // not an administrator in any sense
      // UID and claims only. No email, no phone, no display name, no sign-in time.
      entries.push({ uid: user.uid, category: c.category, roles: c.roles, effective: c.effective });
    }
    pageToken = page.pageToken;
  } while (pageToken);

  entries.sort((a, b) => a.uid.localeCompare(b.uid));
  const summary = summarise(entries);
  const report = { generatedAt: new Date().toISOString(), note: "UID and claims only; no personal data.", summary, entries };

  if (out) {
    writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    console.log(`admin_inventory: wrote ${out}`);
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
  console.log(
    `admin_inventory: ${summary.total} administrator(s) — ${summary.legacy} legacy (all seven roles), ` +
      `${summary.roleBearing} role-bearing, ${summary.inconsistent} inconsistent, ${summary.revoked} revoked.`
  );
  if (summary.stillLegacy > 0) {
    console.log(
      `admin_inventory: ${summary.stillLegacy} account(s) still resolve to LEGACY_ADMIN_ROLES. The GAP-006 ` +
        "completion flag must not be set while this is non-zero."
    );
  }
  if (summary.total === 0) {
    console.error("admin_inventory: the fleet is EMPTY. Re-run against the intended project before believing it.");
    process.exit(3);
  }
}

// Only run when invoked directly, so the exported classifier can be imported by a test.
if (process.argv[1] && process.argv[1].endsWith("admin_inventory.mjs")) {
  main().catch((error) => {
    console.error(`admin_inventory failed: ${error.message}`);
    process.exit(2);
  });
}

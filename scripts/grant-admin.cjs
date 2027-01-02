#!/usr/bin/env node
/**
 * REM-023 / SEC-011: the provisioner for the `admin` and `adminRoles` custom claims.
 *
 * This was the second of the two claims writers, and it wrote `admin` ONLY. `adminRoles` was never
 * touched, so every administrator provisioned this way carried no roles -- which the server resolves to
 * LEGACY_ADMIN_ROLES, every backend role. The most convenient provisioning path was therefore the one that
 * granted the most power, and nothing recorded the difference. This version writes both claims, refuses
 * to produce a legacy-only administrator unless explicitly asked, validates role names against the
 * server's own list, confirms before writing, reads back after writing, and audits.
 *
 * Usage (run `cd functions && npm run build` first so lib/admin.js exists):
 *
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/service-account.json \
 *   ADMIN_ACTOR=ops@example.com \
 *   node scripts/grant-admin.js --email operator@example.com --roles verification_officer
 *
 *   node scripts/grant-admin.js --uid <uid> --roles payment_administrator,support_officer
 *   node scripts/grant-admin.js --uid <uid> --role-only --roles safety_officer
 *   node scripts/grant-admin.js --uid <uid> --revoke
 *   node scripts/grant-admin.js --uid <uid> --dry-run --roles dispute_investigator
 *
 * Options:
 *   --email <address>   Resolve the uid from an email address.
 *   --uid <uid>         Address the account directly.
 *   --roles <a,b>       Roles to grant. REQUIRED unless --revoke or --allow-legacy-roles.
 *   --role-only         Change adminRoles without changing `admin`. For fixing a role set on an account
 *                       that is already an administrator; cannot be used to create one.
 *   --revoke            Remove administrative access: `admin: false`, `adminRoles` deleted.
 *   --allow-legacy-roles  Write `admin: true` with no `adminRoles`, reproducing the pre-migration
 *                       all-roles state. Refused if the ticket gives no reason; see --legacy-reason.
 *   --legacy-reason <why>  Recorded in the audit row when --allow-legacy-roles is used.
 *   --i-understand-super-admin  Required to grant super_admin.
 *   --dry-run           Print the change and the resulting claim, write nothing.
 *   --yes               Skip the interactive confirmation. Intended for a rehearsed runbook step;
 *                       still prints the diff and still executes every validation.
 *
 * Every write is accompanied by:
 *   - an `admin_audit` record naming the actor, the target, the before and after role sets, and the
 *     reason from ADMIN_REASON (required) or --legacy-reason;
 *   - `revokeRefreshTokens`, so the new claim takes effect on the next token refresh rather than at
 *     the end of the current token's lifetime;
 *   - a read-back of the written claims, because the write resolving is not proof it landed.
 *
 * THIS SCRIPT IS NOT RUN AGAINST PRODUCTION IN THIS MILESTONE. Its tests use fakes.
 */
const readline = require("readline");

const {
  ADMIN_ROLES,
  ProvisioningError,
  computeNextClaims,
  describeChange,
  parseRoles,
  requiresIndependentVerification,
  verifyReadBack,
} = require("./adminProvisioning.cjs");

function load(name, fallback) {
  try {
    return require(name);
  } catch {
    return require(fallback);
  }
}

/** Arguments that take a value. Everything else is a boolean flag. */
const VALUED = new Set([
  "--uid",
  "--email",
  "--roles",
  "--legacy-reason",
]);

function parseArgs(argv) {
  const out = { flags: new Set(), values: {} };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) throw new ProvisioningError(`Unexpected argument: ${token}`);
    if (VALUED.has(token)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new ProvisioningError(`${token} needs a value.`);
      }
      out.values[token] = value;
      i += 1;
    } else {
      out.flags.add(token);
    }
  }
  return out;
}

async function main() {
  const { flags, values } = parseArgs(process.argv.slice(2));

  // -- develop the decision before touching the network, so a typo cannot cost a production write ------
  const roles = parseRoles(values["--roles"]);
  const revoke = flags.has("--revoke");
  const roleOnly = flags.has("--role-only");
  if (revoke && (roleOnly || roles !== undefined)) {
    throw new ProvisioningError("--revoke cannot be combined with --roles or --role-only.");
  }
  const mode = revoke ? "revoke" : roleOnly ? "role-only" : "grant";
  if (mode === "grant" && roles === undefined && !flags.has("--allow-legacy-roles")) {
    // Fails here, before the credential is even loaded: an accidental all-roles grant must not depend
    // on someone noticing the prompt.
    computeNextClaims({ currentClaims: {}, mode, roles: undefined, allowLegacy: false });
  }
  if (roles && requiresIndependentVerification(roles) && !flags.has("--i-understand-super-admin")) {
    throw new ProvisioningError(
      "Granting super_admin requires --i-understand-super-admin, and the grant must be independently " +
        "verified by a second operator per docs/security/ADMIN_ROLE_PROVISIONING.md."
    );
  }

  const reason = (process.env.ADMIN_REASON || values["--legacy-reason"] || "").trim();
  const actor = (process.env.ADMIN_ACTOR || "").trim();
  if (actor.length < 3) {
    throw new ProvisioningError("ADMIN_ACTOR is required: an audit row with no actor is not an audit.");
  }

  const admin = load("firebase-admin", "../functions/node_modules/firebase-admin");
  let buildAdminAuditRecord;
  try {
    ({ buildAdminAuditRecord } = require("../functions/lib/admin.js"));
  } catch {
    console.error("Build the functions first: cd functions && npm run build");
    process.exit(1);
  }

  admin.initializeApp({ credential: admin.credential.applicationDefault() });

  let uid = values["--uid"];
  const email = values["--email"];
  if (!uid && !email) throw new ProvisioningError("Pass --uid or --email.");
  if (uid && email) throw new ProvisioningError("Pass --uid or --email, not both.");
  if (!uid && email) uid = (await admin.auth().getUserByEmail(email)).uid;

  const user = await admin.auth().getUser(uid);
  const currentClaims = user.customClaims || {};
  const { claims: nextClaims, changed } = computeNextClaims({
    currentClaims,
    mode,
    roles,
    allowLegacy: flags.has("--allow-legacy-roles"),
  });

  if (!changed) {
    console.log("Nothing to change: the account already holds exactly those claims.");
    return;
  }

  const action = mode === "revoke" ? "REVOKE" : "GRANT";
  // The builder validates the uid, the action and the actor, and is the same funnel the callables use.
  const record = buildAdminAuditRecord(
    {
      action,
      targetUid: user.uid,
      actor,
      reason: reason || undefined,
      before: {
        admin: currentClaims.admin === true,
        adminRoles: Array.isArray(currentClaims.adminRoles) ? currentClaims.adminRoles : null,
      },
      after: {
        admin: nextClaims.admin === true,
        adminRoles: Array.isArray(nextClaims.adminRoles) ? nextClaims.adminRoles : null,
      },
    },
    Date.now()
  );

  console.log(`\nAccount : ${user.uid}${user.email ? ` (${user.email})` : ""}`);
  console.log(`Action  : ${action}${mode === "role-only" ? " (roles only; admin unchanged)" : ""}`);
  console.log(`Actor   : ${actor}`);
  console.log(`Reason  : ${reason || "(none supplied)"}`);
  console.log("\nChange:");
  console.log(describeChange(currentClaims, nextClaims));
  console.log("\nResulting claim object:");
  console.log(`  ${JSON.stringify(nextClaims)}`);

  if (flags.has("--dry-run")) {
    console.log("\n--dry-run: nothing was written.");
    return;
  }

  if (!flags.has("--yes")) {
    const answer = await ask("Type the target uid to confirm this write: ");
    if (answer.trim() !== user.uid) {
      console.error("Confirmation did not match. Nothing was written.");
      process.exit(3);
    }
  }

  // AUDIT BEFORE THE WRITE.
  //
  // The order used to be write -> revoke -> read back -> audit, with the audit row the LAST thing that
  // happened. Every earlier step could succeed and the audit step could then fail, leaving an account
  // holding capabilities that no record explains -- and the script would have already printed the new
  // claims. `assignAdminRole` (the in-app equivalent) has audited before writing for exactly this reason
  // since REM-092; this script is the out-of-band path to the same claim, so it must not be weaker.
  //
  // The row is written with `verifiedByReadBack: false` and replaced on success, so the trail shows the
  // INTENT even when the write then fails. An audit row claiming a state the account never reached is
  // worse than no row; a row saying "attempted" is strictly better than silence.
  const auditRef = await admin
    .firestore()
    .collection("admin_audit")
    .add({ ...record, verifiedByReadBack: false, phase: "ATTEMPTED" });

  // A failed audit write ABORTS the change. An unattributed administrator is the failure mode this
  // whole control exists to prevent, and it is not recoverable after the fact.
  // (The `await` above throws; there is no catch, so nothing is written to the claim below.)

  await admin.auth().setCustomUserClaims(user.uid, nextClaims);

  // GAP-006 / F2 parity with `assignAdminRole`: revoke the target's sessions so the OLD token cannot keep
  // exercising the capabilities this change removed. Without it, a REVOCATION leaves the operator
  // holding every capability they had for up to an hour.
  await admin.auth().revokeRefreshTokens(user.uid);

  // READ BACK. `setCustomUserClaims` resolving means the request was accepted; only a fresh read says
  // what the account now holds. Claiming success on the strength of the promise is how a silent no-op
  // becomes a false completion report.
  const after = await admin.auth().getUser(user.uid);
  const check = verifyReadBack({ expected: nextClaims, actual: after.customClaims || {} });
  if (!check.ok) {
    // The audience is the operator, not the person on the account: they need the detail to recover.
    console.error("\nREAD-BACK MISMATCH -- the write did not land as intended:");
    for (const problem of check.problems) console.error(`  - ${problem}`);
    console.error("Do not report this provisioning as complete. Re-run and, if it persists, escalate.");
    console.error(`The attempt is recorded at admin_audit/${auditRef.id} with verifiedByReadBack: false.`);
    process.exit(4);
  }

  // Now, and only now, the row can claim the state the account is actually in.
  await auditRef.set({ ...record, verifiedByReadBack: true, phase: "APPLIED" }, { merge: true });

  console.log("\nWritten and verified by read-back:");
  console.log(`  admin      = ${String(after.customClaims?.admin ?? false)}`);
  console.log(
    `  adminRoles = ${JSON.stringify(after.customClaims?.adminRoles ?? null)}${
      after.customClaims?.adminRoles ? "" : "  (absent: legacy, ALL ROLES)"
    }`
  );
  console.log("\nRefresh tokens were revoked; the new claims take effect on the next token refresh.");
  console.log("Audit record written to admin_audit.");
  if (roles && requiresIndependentVerification(roles)) {
    console.log(
      "\nsuper_admin was granted. A SECOND operator must independently verify this per " +
        "docs/security/ADMIN_ROLE_PROVISIONING.md before the grant counts as complete."
    );
  }
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (answer) => { rl.close(); resolve(answer); }));
}

main().catch((error) => {
  const prefix = error instanceof ProvisioningError ? "Refused" : "Admin provisioning failed";
  console.error(`${prefix}: ${error.message}`);
  process.exit(error instanceof ProvisioningError ? 2 : 1);
});

module.exports = { ADMIN_ROLES, parseArgs };

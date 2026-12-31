/**
 * SEC-010: the Firestore rules' role model must not drift from the server's.
 *
 * Rules are a separate language and cannot import `functions/src/adminRoles.ts`, so the role names and
 * the capability-to-role mapping are necessarily written twice: once in TypeScript, once in the rules
 * DSL. That duplication is safe only if something checks it, and nothing did.
 *
 * The failure mode this exists for is quiet. If the rules grant a collection to
 * `['super_admin', 'verification_officer']` and the server later gives kyc.document.read to support too,
 * the console starts denying a read the API allows -- which reads to an operator as "the console is
 * broken", not as a policy decision. Worse in the other direction: a role renamed in TypeScript would
 * leave a rules list naming a role no token can carry, silently narrowing access to nothing.
 *
 * IMPORTANT: this is a STATIC check. It proves the two tables agree; it does NOT prove the emulator
 * accepts the rules. `npx firebase emulators:exec --only firestore` is how that is proven, and it could
 * not be run in this environment (the emulator jar is fetched from storage.googleapis.com, which this
 * sandbox cannot reach). See docs/security/SEC_010_RULES_VERIFICATION.md.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { ADMIN_ROLES, GRANTS } from "../lib/adminRoles.js";

const RULES = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
const STORAGE_RULES = readFileSync(new URL("../../storage.rules", import.meta.url), "utf8");
const RULES_CODE = RULES.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");

/** The body of a named collection rule block, or null. */
function collectionRuleBody(name) {
  const pattern = new RegExp(`match /${name}/\\{[^}]+\\} \\{([\\s\\S]*?)\\n    \\}`);
  return RULES_CODE.match(pattern)?.[1] ?? null;
}

/** The body of a named rules function, or null. */
function ruleFunction(name) {
  const pattern = new RegExp(`function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n    \\}`);
  const match = RULES.match(pattern);
  return match ? match[1] : null;
}

/** Every quoted role name appearing in the body of a rules function. */
function roleLiteralsIn(name) {
  const body = ruleFunction(name);
  assert.ok(body, `firestore.rules must define ${name}`);
  const found = [...body.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  return [...new Set(found)].filter((value) => ADMIN_ROLES.includes(value) || value.includes("_"));
}

function storageRuleFunction(name) {
  const pattern = new RegExp(`function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n    \\}`);
  return STORAGE_RULES.match(pattern)?.[1] ?? null;
}

test("Firestore and Storage reject the same malformed role lists as the server", () => {
  // This is a structural guard, not a substitute for the Firebase Rules emulator. It ensures the
  // exact-set check (known unique roles count == list length) is present in both rule languages,
  // and that every role-gated helper actually applies it before granting access.
  for (const [name, source, getFunction] of [
    ["firestore.rules", RULES, ruleFunction],
    ["storage.rules", STORAGE_RULES, storageRuleFunction],
  ]) {
    const count = getFunction("knownAdminRoleCount");
    const validator = getFunction("hasValidAdminRoles");
    assert.ok(count, `${name} must define knownAdminRoleCount`);
    assert.ok(validator, `${name} must define hasValidAdminRoles`);
    const literals = [...count.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]);
    assert.equal(literals.length, ADMIN_ROLES.length, `${name} validator must count each role literal exactly once`);
    assert.deepEqual([...literals].sort(), [...ADMIN_ROLES].sort(), `${name} validator role set must match the server`);
    assert.match(validator, /adminRoles is list/);
    assert.match(validator, /adminRoles\.size\(\)\s*==\s*knownAdminRoleCount/);
    assert.match(getFunction("hasAnyRole") ?? "", /hasValidAdminRoles\(\)/);
    if (name === "firestore.rules") {
      assert.match(getFunction("hasRole") ?? "", /hasValidAdminRoles\(\)/);
      assert.match(getFunction("hasMalformedRoles") ?? "", /!hasValidAdminRoles\(\)/);
    }
    assert.ok(source.includes("adminRoles"), `${name} must gate the same custom claim`);
  }
});

test("every role the rules name is a real role", () => {
  // A typo in a rules list would narrow access to nothing, silently: `hasAny(['superadmin'])` is false
  // for every token ever minted.
  const declared = [...RULES.matchAll(/'([a-z][a-z_]{4,})'/g)].map((m) => m[1]);
  const looksLikeRole = new Set(
    declared.filter((value) => value.includes("_admin") || ADMIN_ROLES.includes(value))
  );
  for (const candidate of looksLikeRole) {
    assert.ok(
      ADMIN_ROLES.includes(candidate),
      `firestore.rules names '${candidate}', which is not one of the server's declared roles. ` +
        `If it is a new role, add it to functions/src/adminRoles.ts first.`
    );
  }
});

test("canReadKyc matches the server's kyc.document.read grantees", () => {
  const server = ADMIN_ROLES.filter((role) => GRANTS[role].includes("kyc.document.read"));
  const rules = roleLiteralsIn("canReadKyc");
  assert.deepEqual(
    [...rules].sort(),
    [...server].sort(),
    "the rules' KYC readers must be exactly the roles that hold kyc.document.read"
  );
});

test("canReadTradeLicences matches the server's verification.licence grantees", () => {
  const server = ADMIN_ROLES.filter((role) => GRANTS[role].includes("verification.licence"));
  const rules = roleLiteralsIn("canReadTradeLicences");
  assert.deepEqual(
    [...rules].sort(),
    [...server].sort(),
    "direct Firestore licence readers must be exactly the roles that may review licences"
  );
});

test("canReadDisputes matches the server's dispute.read grantees", () => {
  const server = ADMIN_ROLES.filter((role) => GRANTS[role].includes("dispute.read"));
  const rules = roleLiteralsIn("canReadDisputes");
  assert.deepEqual([...rules].sort(), [...server].sort());
});

test("canReadSafety matches the server's incident.read grantees", () => {
  const server = ADMIN_ROLES.filter((role) => GRANTS[role].includes("incident.read"));
  const rules = roleLiteralsIn("canReadSafety");
  assert.deepEqual([...rules].sort(), [...server].sort());
});

test("canReadPayments matches the server's payment.read grantees", () => {
  const server = ADMIN_ROLES.filter((role) => GRANTS[role].includes("payment.read"));
  const rules = roleLiteralsIn("canReadPayments");
  assert.deepEqual([...rules].sort(), [...server].sort());
});

test("canReadRecovery is the set of roles that may decide a recovery", () => {
  // Deliberately narrower than `recovery.review`, which support_officer holds. Reading the DOCUMENT is a
  // narrower act than the support surface needs: support works through the callable, which records the
  // read in the sensitive-access ledger. A support session pulling every recovery file directly would
  // leave a trail only if the client chose to write one.
  const server = ADMIN_ROLES.filter((role) => GRANTS[role].includes("recovery.decide"));
  const rules = roleLiteralsIn("canReadRecovery");
  assert.deepEqual([...rules].sort(), [...server].sort());
});

test("the SEC-010 wiring helpers match the capabilities they claim to enforce", () => {
  // GAP-006: these capability helpers map rules gates to the role grants the SERVER gives each capability.
  // Each role list must match or the console and API drift: the console may deny an allowed read or expose
  // data the API would refuse. Trade-licence reads now follow verification.licence independently of KYC reads.
  //
  // Two of these lists were WRONG on my first attempt -- I had put `dispute_investigator` in
  // `canReadIncidents` and `payment_administrator` in `canReconcileAudit` from reading the role names
  // rather than the table. This test is what caught both, which is the argument for writing it before
  // trusting the mapping.
  const expectations = {
    canReadTradeLicences: "verification.licence",
    canReadIncidents: "incident.read",
    canInvestigateIncidents: "incident.investigate",
    canReadMessages: "message.read",
    canTriageBugs: "bug.triage",
    canManageRetention: "retention.manage",
    canReconcileAudit: "audit.reconcile",
    canMonitorJobs: "job.monitor",
    canSettlePayments: "payment.refund",
    canReadPrivacyRequests: "privacy.request.read",
  };
  for (const [helper, capability] of Object.entries(expectations)) {
    const server = ADMIN_ROLES.filter((role) => GRANTS[role].includes(capability));
    const rules = roleLiteralsIn(helper);
    assert.deepEqual(
      [...rules].sort(),
      [...server].sort(),
      `${helper} must name exactly the roles that hold ${capability}, or the rules and the server disagree ` +
        `about who may act. Server: ${server.join(", ") || "(none)"}; rules: ${rules.join(", ") || "(none)"}`
    );
  }
});

test("settlement helper stays scoped to payouts while the transaction ledger is Admin-SDK-only", () => {
  // `payment.refund` and `payment.read` are held by the same two roles today. The helper remains the
  // role-scoped gate for momo_payouts; momo_transactions itself has no client mutation path.
  const read = roleLiteralsIn("canReadPayments");
  const settle = roleLiteralsIn("canSettlePayments");
  assert.deepEqual([...read].sort(), [...settle].sort());

  const transactions = collectionRuleBody("momo_transactions");
  assert.ok(transactions, "firestore.rules must define momo_transactions");
  assert.match(transactions, /allow create: if false;/);
  assert.match(transactions, /allow update: if false;/);
  assert.match(transactions, /allow delete: if false;/);
  assert.doesNotMatch(transactions, /allow (?:create|update|delete): if canSettlePayments\(\)/);
  assert.match(transactions, /resource\.data\.clientUid == request\.auth\.uid/,
    "canonical collection records bind owner reads through the contract's clientUid field");

  const payouts = collectionRuleBody("momo_payouts");
  assert.ok(payouts, "firestore.rules must define momo_payouts");
  assert.match(payouts, /allow create: if canSettlePayments\(\);/);
  assert.match(payouts, /allow update: if canSettlePayments\(\);/);
});

test("every role helper is used by at least one rule, and every sensitive collection is role-gated", () => {
  // The dead-helper finding, made permanent at the test layer as well as in
  // scripts/check_rules_helpers_called.mjs. `canReadPayments()` was defined, documented and called by
  // nothing; this assertion is the reason that cannot recur quietly.
  const helpers = [...RULES.matchAll(/function (can(?:Read|Manage|Triage|Monitor|Settle|Reconcile|Investigate)[A-Za-z]*)\(/g)]
    .map((m) => m[1]);
  assert.ok(helpers.length >= 14, `expected the full capability helper set, found ${helpers.length}`);
  const code = RULES.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  for (const helper of helpers) {
    const calls = [...code.matchAll(new RegExp(`\\b${helper}\\(`, "g"))].length;
    assert.ok(calls >= 2, `${helper}() is defined but called by no rule beyond its declaration`);
  }
});

test("canReadAudit is every role, so no role is unauditable", () => {
  const rules = roleLiteralsIn("canReadAudit");
  assert.deepEqual([...rules].sort(), [], "canReadAudit delegates to isAnyAdminRole and names no roles itself");
  const anyRole = roleLiteralsIn("isAnyAdminRole");
  assert.deepEqual([...anyRole].sort(), [...ADMIN_ROLES].sort(), "every role must be able to read the trail");
});

test("the legacy administrator is preserved: an absent adminRoles claim is not refused", () => {
  // The migration is not complete. Refusing the legacy shape here would lock every existing administrator
  // out of the console on deploy -- a production outage dressed as a security fix.
  for (const name of ["hasRole", "hasAnyRole"]) {
    const body = ruleFunction(name);
    assert.match(
      body,
      /!request\.auth\.token\.keys\(\)\.hasAny\(\['adminRoles'\]\)/,
      `${name} must treat an ABSENT adminRoles claim as the legacy all-roles administrator`
    );
  }
});

test("malformed claims are refused while empty claims retain legacy semantics", () => {
  // `readAdminRolesClaim` refuses a present malformed or mixed list rather than widening it. The rules
  // delegate whole-claim validation to one helper so known-plus-unknown, duplicate, and non-string
  // entries cannot pass just because an authorized role is also present.
  const body = ruleFunction("hasRole");
  const validator = ruleFunction("hasValidAdminRoles");
  assert.match(body, /hasValidAdminRoles\(\)/, "hasRole must validate the whole present claim");
  assert.match(validator, /adminRoles is list/, "the validator must reject non-list claims");
  assert.match(validator, /adminRoles\.size\(\)\s*==\s*knownAdminRoleCount/);
  assert.match(body, /adminRoles\.size\(\) == 0/, "an empty array is the legacy state, not a role set");
});

test("no rule grants a sensitive collection on the flat isAdmin() alone", () => {
  // The regression guard. Each of these collections was `isAdmin()` before SEC-010, which gave a
  // read_only_auditor the same access as a super_admin.
  const sensitive = {
    worker_kyc: "canReadKyc",
    enforcement_records: "canReadSafety",
    enforcement_appeals: "canReadSafety",
    disputes: "canReadDisputes",
    account_recovery_requests: "canReadRecovery",
  };
  for (const [collection, helper] of Object.entries(sensitive)) {
    const pattern = new RegExp(`match /${collection}/\\{`);
    const start = RULES.search(pattern);
    assert.ok(start > -1, `${collection} must still be matched by the rules`);
    // The block ends at the next top-level `match /`.
    const rest = RULES.slice(start + 10);
    const nextMatch = rest.search(/\n    match \//);
    const block = nextMatch > -1 ? rest.slice(0, nextMatch) : rest;
    assert.match(block, new RegExp(`${helper}\\(\\)`), `${collection} must gate on ${helper}()`);
    assert.doesNotMatch(
      block,
      /allow read: if (isAuthenticated\(\) \|\| )?isAdmin\(\);/,
      `${collection}'s read must not be the flat isAdmin()`
    );
  }
  const fenceStart = RULES.search(/match \/enforcement_fences\/\{/);
  assert.ok(fenceStart > -1, "the activation/enforcement transaction fence must have an explicit rule");
  const fenceRest = RULES.slice(fenceStart + 10);
  const nextMatch = fenceRest.search(/\n    match \//);
  const fenceBlock = nextMatch > -1 ? fenceRest.slice(0, nextMatch) : fenceRest;
  assert.match(fenceBlock, /allow read, write: if false;/, "the internal fence must be client-inaccessible");
});

test("platform_config is writable by super_admin only", () => {
  // Every gate in the platform reads this document. A read_only_auditor flipping a kill switch is the
  // whole point of least privilege missed.
  const start = RULES.search(/match \/platform_config\/\{/);
  const rest = RULES.slice(start + 10);
  const nextMatch = rest.search(/\n    match \//);
  const block = nextMatch > -1 ? rest.slice(0, nextMatch) : rest;
  assert.match(block, /allow write: if hasRole\('super_admin'\)/);
});

test("every rules function returns, and the file is structurally balanced", () => {
  // Rules cannot declare local variables, so a function body is a single expression ending in `return`.
  // A body without one is a compile error, and the emulator compiles the WHOLE file before serving a
  // single request -- which is how a one-line mistake once made every rules test and every handler test
  // fail with "Error compiling rules".
  const functions = [...RULES.matchAll(/function (\w+)\([^)]*\) \{([\s\S]*?)\n    \}/g)];
  assert.ok(functions.length >= 30, `expected the full helper set, found ${functions.length}`);
  for (const [, name, body] of functions) {
    assert.match(body, /\breturn\b/, `${name} has no return; rules cannot declare locals`);
  }
  // Braces, ignoring comments and string literals.
  const stripped = RULES.split("\n")
    .map((line) => line.split("//")[0].replace(/'[^']*'/g, "''"))
    .join("\n");
  assert.equal(
    stripped.split("{").length,
    stripped.split("}").length,
    "unbalanced braces: the emulator rejects the whole file"
  );
});

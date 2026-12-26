/**
 * SEC-010 / GAP-006: no administrative rule may be gated on the flat `isAdmin()`.
 *
 * The finding this exists for is specific and was invisible to every other test. `firestore.rules`
 * defined nine role helpers, documented them in `docs/security/SEC_010_RULES_VERIFICATION.md`, and
 * called four of them from NOTHING. Every money collection was gated on `isAdmin()`, which answers
 * "is this person an administrator at all" -- so all seven roles could read the whole ledger,
 * including `support_officer` and `read_only_auditor`, where the brief says `super_admin` and
 * `payment_administrator` alone. The 174-assertion emulator suite cannot see it: it exercises exactly
 * one administrator shape, `{ admin: true }`, which is the legacy branch that resolves to all seven
 * roles by design.
 *
 * A one-shape suite cannot distinguish "this role may read" from "every role may read". This guard asks
 * the question directly instead:
 *
 *   1. RATCHET (this file): no `allow` statement in an administrative collection may be gated on flat
 *      `isAdmin()` alone. The exempt list is pinned, so it can only shrink.
 *   2. PARITY (`functions/test/firestoreRulesRoleParity.test.mjs`): the roles each helper names equal
 *      the roles `GRANTS` gives the capability. That is what stops a helper being wired to the wrong set.
 *   3. DEAD HELPERS (`scripts/check_rules_helpers_called.mjs`): every helper is called by some rule.
 *
 * What none of them proves: that the emulator accepts the rules. That needs the emulator jar, which this
 * sandbox cannot fetch. See docs/security/SEC_010_RULES_VERIFICATION.md.
 *
 * Usage: node scripts/check_firestore_rules_admin_gating.mjs [--selftest]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES_PATH = join(ROOT, "firestore.rules");

/**
 * Statements that are still allowed to use flat `isAdmin()`, with the reason each one is a decision
 * rather than an oversight. This list is a RATCHET: an entry may be removed when the statement is wired
 * to a capability, and removing one is the only supported direction. Adding an entry to silence a
 * failure is the one thing this guard exists to prevent -- if a new statement genuinely must be
 * admin-wide, the argument belongs in SEC_010_CAPABILITY_MAPPING.md first.
 */
const EXEMPT = new Map([
  // isAdmin() here is a NARROWING precondition inside hasRole/hasAnyRole/isAnyAdminRole/the malformed
  // check -- "is this person an administrator at all" before asking which role. Removing it would make
  // the helpers answer true for any authenticated user whose token carried an `adminRoles` claim, which
  // is not a thing a user can mint, but the belt-and-braces check costs one clause and states intent.
  ["hasRole", "role helper precondition"],
  ["hasAnyRole", "role helper precondition"],
  ["hasMalformedRoles", "malformed-token detector predicate"],
]);

/** Capability helpers this guard recognises as a role-scoped gate. */
const CAPABILITY_HELPER = /\b(can(?:Read|Manage|Triage|Monitor|Settle|Reconcile|Investigate)[A-Za-z]*|isAnyAdminRole)\(/;

/** Everything a rule may legitimately consult that is not a capability helper. */
const NON_CAPABILITY = new Set(["isAdmin", "isAuthenticated", "isDocOwner"]);

export function statementsIn(source) {
  // Strip comments so a commented-out `allow` or an example in prose is not read as a live statement.
  const code = source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  const lines = code.split("\n");
  const out = [];
  let collection = "(top-level)";
  let depth = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const match = line.match(/match\s+\/([A-Za-z_][\w]*)\//);
    if (match && depth > 0) collection = match[1];
    if (/\bmatch\s+\//.test(line)) depth += 1;
    const allow = line.match(/\ballow\s+([a-z_,\s]+):\s*if\s+(.*)$/);
    if (allow) {
      out.push({ collection, line: i + 1, ops: allow[1].trim(), condition: allow[2].trim() });
    }
  }
  return out;
}

export function violationsIn(source) {
  const problems = [];
  for (const statement of statementsIn(source)) {
    if (!/\bisAdmin\s*\(/.test(statement.condition)) continue;
    // A statement that also consults a capability helper is already role-scoped; `isAdmin() ||` in front
    // of an owner branch, or as a precondition inside one, is not the defect.
    if (CAPABILITY_HELPER.test(statement.condition)) continue;
    if (EXEMPT.has(statement.collection)) continue;
    problems.push(
      `${statement.collection} (firestore.rules:${statement.line}): \`allow ${statement.ops}: if ` +
        `${statement.condition}\` is gated on flat isAdmin(). Every role passes that check, so this ` +
        `rule cannot express "only the role that may do this". Wire it to the capability from ` +
        `docs/security/SEC_010_CAPABILITY_MAPPING.md.`
    );
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------------
// Self-test. A guard that has never failed is a guard nobody has seen work.
// ---------------------------------------------------------------------------------------------------
if (process.argv.includes("--selftest")) {
  const cases = [
    {
      name: "flat isAdmin() read is caught",
      source: "match /x/{id} {\n  allow read: if isAdmin();\n}",
      expect: 1,
    },
    {
      name: "a capability helper is accepted",
      source: "match /x/{id} {\n  allow read: if canReadKyc();\n}",
      expect: 0,
    },
    {
      name: "owner branch beside a capability helper is accepted",
      source: "match /x/{uid} {\n  allow read: if isDocOwner(uid) || canReadAccounts();\n}",
      expect: 0,
    },
    {
      name: "isAdmin() as a precondition inside a helper body is accepted",
      source: "function hasRole(r) {\n  if (!isAdmin()) {\n    return false;\n  }\n}",
      expect: 0,
    },
    {
      name: "a commented-out allow is not a violation",
      source: "match /x/{id} {\n  // allow read: if isAdmin();\n  allow read: if canReadPayments();\n}",
      expect: 0,
    },
    {
      name: "isAdmin() || owner-read is caught (the admin branch is still flat)",
      source: "match /x/{uid} {\n  allow read: if isDocOwner(uid) || isAdmin();\n}",
      expect: 1,
    },
  ];
  let failed = 0;
  for (const testCase of cases) {
    const found = violationsIn(testCase.source).length;
    if (found !== testCase.expect) {
      console.error(`selftest FAIL: "${testCase.name}" expected ${testCase.expect}, got ${found}`);
      failed += 1;
    }
  }
  if (failed > 0) process.exit(1);
  console.log(`check_firestore_rules_admin_gating selftest: OK (${cases.length} cases)`);
  process.exit(0);
}

// ---------------------------------------------------------------------------------------------------
const problems = violationsIn(readFileSync(RULES_PATH, "utf8"));

if (problems.length > 0) {
  console.error(`check_firestore_rules_admin_gating: FAILED (${problems.length} statement(s))`);
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error(
    "\nA flat isAdmin() gate is role-blind: every administrator passes it, so it cannot enforce the " +
      "least-privilege rule the brief asks for. See docs/security/SEC_010_CAPABILITY_MAPPING.md."
  );
  process.exit(1);
}

console.log(
  "check_firestore_rules_admin_gating: OK (no administrative allow statement is gated on flat " +
    `isAdmin(); ${EXEMPT.size} documented exemptions are role-helper internals)`
);

/**
 * SEC-011: the role-aware core of `scripts/grant-admin.js`.
 *
 * The script wrote `admin: true` and nothing else. `adminRoles` was never touched, so a script-driven
 * grant produced an administrator whose token carries no roles -- which `actorFromToken` resolves to
 * LEGACY_ADMIN_ROLES, i.e. EVERY BACKEND ROLE. The more privileged provisioning path was silently the
 * less least-privilege one, and nothing said so.
 *
 * This module is pure: it decides what the next claim object should be, given the current one and what
 * the operator asked for. The script does the I/O. Keeping the decision pure is what makes it
 * testable without a Firebase project, which is a hard requirement here -- the tests must never touch a
 * real account.
 *
 * Three rules it enforces, matching the server's own model in `functions/src/adminRoles.ts`:
 *
 *   1. A role name must be one of the server's backend roles. An unknown name is REFUSED, not dropped: dropping it
 *      would provision a different set than the operator asked for.
 *   2. The legacy-only state is refused unless the operator explicitly asks for it. `admin: true` with
 *      no `adminRoles` grants everything; reaching it by accident is the defect this closes.
 *   3. The resulting claim must be one `actorFromToken` will accept. A claim this module hands back
 *      cannot be malformed -- if it could be, the script would be writing tokens the server refuses,
 *      and the operator would see a refusal with no cause.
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

/** Roles that must not be combined with others, and why. Empty today: the matrix is additive. */
const FORBIDDEN_COMBINATIONS = Object.freeze([]);

class ProvisioningError extends Error {
  constructor(message) {
    super(message);
    this.name = "ProvisioningError";
  }
}

/**
 * Parse the `--roles` argument. Accepts a comma-separated list, trims, and rejects anything the server
 * would reject. An empty string is a legitimate request to clear the roles, so it is distinguished from
 * "no --roles given" by the caller, not here.
 */
function parseRoles(raw) {
  if (raw === undefined) return undefined;
  if (typeof raw !== "string") throw new ProvisioningError("--roles must be a comma-separated string.");
  if (raw.trim() === "") return [];
  const seen = new Set();
  const roles = [];
  for (const piece of raw.split(",")) {
    const role = piece.trim();
    if (role === "") throw new ProvisioningError("--roles contains an empty entry.");
    if (!ADMIN_ROLES.includes(role)) {
      throw new ProvisioningError(
        `Unknown admin role: ${role}. Valid roles: ${ADMIN_ROLES.join(", ")}.`
      );
    }
    if (seen.has(role)) throw new ProvisioningError(`Duplicate admin role: ${role}.`);
    seen.add(role);
    roles.push(role);
  }
  for (const combination of FORBIDDEN_COMBINATIONS) {
    const present = combination.roles.filter((r) => seen.has(r));
    if (present.length === combination.roles.length) throw new ProvisioningError(combination.reason);
  }
  return roles;
}

/**
 * Whether a role set needs a second person to approve it.
 *
 * `super_admin` can confer every capability and change every other administrator's roles, so a single
 * script invocation is the whole attack for someone who obtains one service-account key. The script
 * refuses to GRANT it without `--i-understand-super-admin`, which is weak on its own -- so the result
 * also records that the grant needs independent verification, which the runbook's six-gate completion
 * procedure checks for. This cannot be a hard two-person check inside a local CLI; it can refuse to be
 * silent about it.
 */
function requiresIndependentVerification(roles) {
  return roles.includes("super_admin");
}

/**
 * Compute the claim object to write.
 *
 * `mode` is one of:
 *   - "grant"          the account should hold `roles` afterwards
 *   - "revoke"         administrative access is removed entirely
 *   - "role-only"      `admin` is left exactly as it is; only `adminRoles` changes
 *
 * Every other custom claim on the account is preserved verbatim. This script owns the two admin claims
 * and nothing else -- clobbering a tenant id or a feature flag that another subsystem wrote would be a
 * production incident caused by a security tool.
 */
function computeNextClaims({ currentClaims, mode, roles, allowLegacy }) {
  if (!["grant", "revoke", "role-only"].includes(mode)) {
    throw new ProvisioningError(`Unknown mode: ${mode}.`);
  }
  if (currentClaims !== undefined && (typeof currentClaims !== "object" || currentClaims === null)) {
    throw new ProvisioningError("currentClaims must be an object.");
  }
  const current = { ...(currentClaims ?? {}) };
  const next = { ...current };

  if (mode === "revoke") {
    // `admin: false` is what `actorFromToken` checks (`source.admin !== true` -> null). `adminRoles` is
    // DELETED rather than set to `[]`, because `[]` is deliberately treated as the legacy state -- an
    // empty array would leave a revoked administrator resolving to every backend role.
    //
    // `changed` is about MEANING, not about key presence: an account with no `admin` claim resolves to
    // "not an administrator" exactly as one with `admin: false` does, so revoking it changes nothing and
    // must not produce an audit row claiming a revocation that did not happen.
    const wasAdmin = current.admin === true || "adminRoles" in current;
    next.admin = false;
    delete next.adminRoles;
    return { claims: next, changed: wasAdmin };
  }

  if (mode === "role-only") {
    if (!Array.isArray(roles) || roles.length === 0) {
      throw new ProvisioningError("role-only requires at least one role; use --revoke to remove access.");
    }
    next.adminRoles = [...roles];
    return { claims: next, changed: JSON.stringify(current.adminRoles) !== JSON.stringify(next.adminRoles) };
  }

  // mode === "grant"
  if (!Array.isArray(roles) || roles.length === 0) {
    if (!allowLegacy) {
      // The defect this milestone exists to close. Reaching the all-roles state has to be a decision
      // somebody typed, not the default a bare `--email` produces.
      throw new ProvisioningError(
        "Refusing to write a legacy (all-roles) admin. Pass --roles with one or more of: " +
          `${ADMIN_ROLES.join(", ")}. If you really mean to reproduce the pre-migration all-roles ` +
          "state, add --allow-legacy-roles and say why in the ticket."
      );
    }
    next.admin = true;
    delete next.adminRoles;
    // Leaving the all-roles state is also a change worth recording: an operator may fix a legacy
    // administrator to a least-privilege role set, and that transition must appear in the trail.
    return { claims: next, changed: current.admin !== true || "adminRoles" in current };
  }

  next.admin = true;
  next.adminRoles = [...roles];
  // A re-run of a completed provisioning step changes nothing. Reporting it as a change would write a
  // second audit row asserting a transition that did not occur, which is the opposite of evidence.
  const sameRoles = JSON.stringify(current.adminRoles ?? null) === JSON.stringify(next.adminRoles);
  return { claims: next, changed: current.admin !== true || !sameRoles };
}

/**
 * A human-readable diff, so the operator confirms against what will actually change rather than against
 * what they meant to type. The script prints this and demands a confirmation.
 */
function describeChange(currentClaims, nextClaims) {
  const current = currentClaims ?? {};
  const lines = [];
  const before = Array.isArray(current.adminRoles) ? current.adminRoles.join(", ") : "(absent: legacy all-roles)";
  const after = Array.isArray(nextClaims.adminRoles) ? nextClaims.adminRoles.join(", ") : "(absent)";
  lines.push(`  admin       : ${String(current.admin ?? false)}  ->  ${String(nextClaims.admin ?? false)}`);
  lines.push(`  adminRoles  : ${before}  ->  ${after}`);
  if (!("adminRoles" in nextClaims)) {
    lines.push("  NOTE: no adminRoles claim means EVERY BACKEND ROLE if admin is true.");
  }
  return lines.join("\n");
}

/**
 * Verify a written claim by reading it back. `setCustomUserClaims` resolves when the write is accepted,
 * not when it is visible on the user record; the script must not tell an operator "done" on the strength
 * of a promise. The caller passes a fresh read.
 */
function verifyReadBack({ expected, actual }) {
  const problems = [];
  const adminMatches = (expected.admin ?? false) === (actual.admin ?? false);
  if (!adminMatches) {
    problems.push(`admin is ${String(actual.admin ?? false)}, expected ${String(expected.admin ?? false)}`);
  }
  const expectedRoles = expected.adminRoles ?? null;
  const actualRoles = actual.adminRoles ?? null;
  const rolesMatch = JSON.stringify(expectedRoles) === JSON.stringify(actualRoles);
  if (!rolesMatch) {
    problems.push(
      `adminRoles is ${actualRoles === null ? "(absent)" : actualRoles.join(", ")}, ` +
        `expected ${expectedRoles === null ? "(absent)" : expectedRoles.join(", ")}`
    );
  }
  return { ok: problems.length === 0, problems };
}

module.exports = {
  ADMIN_ROLES,
  FORBIDDEN_COMBINATIONS,
  ProvisioningError,
  computeNextClaims,
  describeChange,
  parseRoles,
  requiresIndependentVerification,
  verifyReadBack,
};

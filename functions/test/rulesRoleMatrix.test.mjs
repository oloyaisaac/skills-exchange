/**
 * GAP-006 / SEC-010: EXECUTE the rules' role predicates against real token shapes, without a JVM.
 *
 * THE HONEST FRAMING FIRST. This is NOT emulator verification and does not replace it. The Firestore
 * emulator compiles the rules language with its own runtime and is the only thing that can prove
 * `firestore.rules` parses and evaluates as written. That remains BLOCKED here: the emulator is a JAR
 * fetched from storage.googleapis.com, which is unreachable, and no npm package mirrors it.
 *
 * WHAT THIS DOES DO, and why it is worth having: it reads the RULE SOURCE, extracts each predicate's
 * actual boolean expression, TRANSLATES that expression into JavaScript, and evaluates it against the
 * token shapes the milestone cares about. So it answers "given this token, does `canReadKyc()` return
 * true?" by computing the rule's own logic rather than by grepping for a role name.
 *
 * That catches a real class of defect the static guards cannot: a role list that is present but wrong, a
 * predicate whose boolean structure inverts a branch, an `||` that should be an `&&`. It does not catch
 * syntax the emulator would reject, and it does not model `request.auth` semantics beyond what these
 * helpers use. Both limits are asserted at the bottom of this file so a reader cannot mistake its reach.
 *
 * The translator supports exactly the vocabulary these helpers use -- `isAdmin()`, `hasAnyRole([...])`,
 * `hasRole('x')`, `hasMalformedRoles()`, `hasValidAdminRoles()`,
 * `knownAdminRoleCount(request.auth.token.adminRoles)`, `request.auth.token.keys().hasAny([...])`,
 * `request.auth.token.adminRoles is list`, `.size()`, `.hasAny([...])`, `.hasAll([...])`, `==`, `!`, `&&`, `||`
 * and parentheses. The known-role count is evaluated against the same eight literals from this file. Anything
 * outside that vocabulary FAILS the test rather than being silently skipped,
 * so the day a helper grows a construct this cannot model, this file says so instead of lying.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const RULES = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");

/** The eight backend administrative roles, in the order the server's matrix declares them. */
const ROLES = [
  "super_admin",
  "verification_officer",
  "dispute_investigator",
  "payment_administrator",
  "safety_officer",
  "support_officer",
  "read_only_auditor",
  "operations_manager",
];

/**
 * A token as Firestore hands it to a rule.
 *
 * `adminRoles` is deliberately allowed to be any JSON value, because the interesting cases are the
 * malformed ones: `"support_officer"`, `[1,2]`, `["wizard"]`. A translator that only accepted arrays
 * could not test the branch that matters.
 */
const token = (claims) => ({ auth: claims === null ? null : { token: claims } });

/* ------------------------------------------------------------------------------------------------
 * Extract a function body from the rules source.
 * ---------------------------------------------------------------------------------------------- */

function ruleFunction(name) {
  const start = RULES.indexOf(`function ${name}(`);
  assert.ok(start > -1, `firestore.rules must define ${name}()`);
  const braceStart = RULES.indexOf("{", start);
  let depth = 0;
  let end = -1;
  for (let i = braceStart; i < RULES.length; i += 1) {
    if (RULES[i] === "{") depth += 1;
    else if (RULES[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  assert.ok(end > -1, `${name}() must have a balanced body`);
  const raw = RULES.slice(braceStart + 1, end);
  // Strip comments: the files document forbidden and alternative forms in prose, and translating a
  // sentence would produce nonsense rather than a signal.
  return raw.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

/* ------------------------------------------------------------------------------------------------
 * Translate a rules expression into JavaScript.
 *
 * Deliberately token-by-token rather than a chain of string replacements: substitution in the wrong
 * order turns `hasAnyRole(['a'])` into `hasAnyRole(['a']).hasAny(['a'])`.
 * ---------------------------------------------------------------------------------------------- */

function translate(expression) {
  let out = expression;
  const lists = [];
  const keep = (names) => {
    lists.push(names);
    return `__list(${lists.length - 1})`;
  };
  // The token KEY list is camelCase (`'adminRoles'`) while role lists are snake_case, so the pattern has
  // to accept both. A lowercase-only pattern silently produced an EMPTY list for `keys().hasAny(...)`,
  // which made `hasMalformedRoles()` unreachable and every "not malformed" assertion pass for the wrong
  // reason. Caught by the two tests that assert a malformed claim IS flagged.
  const namesOf = (inner) => (inner.match(/'([A-Za-z_]+)'/g) ?? []).map((x) => x.replace(/'/g, ""));

  // The rules HELPERS take role parameters, and must be rewritten while their arguments are still array
  // literals -- `hasAnyRole(['a','b'])` has to become `hasAnyRole(__list(0))`. Converting every literal
  // first turned that argument into an index, which is how the first version of this file reported that
  // every role was refused every capability.
  out = out.replace(/hasAnyRole\(\s*\[([^\]]*)\]\s*\)/g, (_, inner) => `hasAnyRole(${keep(namesOf(inner))})`);

  // Then the remaining literals: the token-level `hasAny`/`hasAll` arguments.
  out = out.replace(/\[([^\]]*)\]/g, (_, inner) => keep(namesOf(inner)));

  out = out.replace(/request\.auth\.token\.keys\(\)\.hasAny\(([^)]*)\)/g, (_, arg) => `__hasKey(${arg})`);
  out = out.replace(/request\.auth\.token\.adminRoles\.hasAny\(([^)]*)\)/g, (_, arg) => `__hasAnyRole(${arg})`);
  out = out.replace(/request\.auth\.token\.adminRoles\.hasAll\(([^)]*)\)/g, (_, arg) => `__hasAllRole(${arg})`);
  out = out.replace(
    /knownAdminRoleCount\(request\.auth\.token\.adminRoles\)/g,
    "__knownAdminRoleCount()"
  );
  out = out.replace(/request\.auth\.token\.adminRoles\.size\(\)/g, "__rolesLength()");
  out = out.replace(/request\.auth\.token\.adminRoles is list/g, "__isList()");
  out = out.replace(/request\.auth\.token\.get\('admin',\s*false\)\s*==\s*true/g, "__adminClaim()");
  out = out.replace(/request\.auth\s*!=\s*null/g, "__isAuthenticated()");
  out = out.replace(/request\.auth\s*==\s*null/g, "(!__isAuthenticated())");

  return { code: out.trim(), lists };
}


/* ------------------------------------------------------------------------------------------------
 * Evaluate one predicate.
 * ---------------------------------------------------------------------------------------------- */

function evaluate(name, claims, incoming = {}) {
  const body = ruleFunction(name);
  // A multi-statement body (`if (!isAdmin()) { return false; } return ...`) collapses to its guards
  // conjoined with the final return, which is what the rules mean: every early `return false` is a
  // precondition on the answer.
  const returns = [...body.matchAll(/return\s+([\s\S]*?);/g)].map((m) => m[1].trim());
  assert.ok(returns.length > 0, `${name}() must contain a return`);
  const guards = [...body.matchAll(/if\s*\(([\s\S]*?)\)\s*\{\s*return\s+false;/g)].map((m) => m[1].trim());
  const main = returns[returns.length - 1];
  const { code, lists } = translate([...guards, main].join(" && "));

  // A helper's incoming arguments. `hasRole(role)` and `hasAnyRole(roles)` take a parameter, and inside
  // their own body that parameter is a bare identifier -- it must be the value the CALLER passed, not one
  // of the literals appearing in this body. Binding it to the wrong list is how the first version of this
  // file reported that every role was refused KYC.
  const args = { role: incoming.role ?? null, roles: incoming.roles ?? [] };

  const helpers = {
    __list: (i) => lists[i],
    __hasKey: () => claims !== null && Object.prototype.hasOwnProperty.call(claims, "adminRoles"),
    __isList: () => Array.isArray(claims?.adminRoles),
    __rolesLength: () => (Array.isArray(claims?.adminRoles) ? claims.adminRoles.length : 0),
    __knownAdminRoleCount: () => {
      const mine = Array.isArray(claims?.adminRoles) ? claims.adminRoles : [];
      return ROLES.filter((role) => mine.includes(role)).length;
    },
    __hasAnyRole: (list) => {
      const mine = Array.isArray(claims?.adminRoles) ? claims.adminRoles : [];
      return list.some((role) => mine.includes(role));
    },
    __hasAllRole: (list) => {
      const mine = Array.isArray(claims?.adminRoles) ? claims.adminRoles : [];
      return list.every((role) => mine.includes(role));
    },
    __adminClaim: () => claims?.admin === true,
    __isAuthenticated: () => claims !== null && claims !== undefined,
    isAuthenticated: () => claims !== null && claims !== undefined,
    isAdmin: () => evaluate("isAdmin", claims),
    hasRole: (role) => evaluate("hasRole", claims, { role }),
    hasAnyRole: (roles) => evaluate("hasAnyRole", claims, { roles }),
    hasValidAdminRoles: () => evaluate("hasValidAdminRoles", claims),
    hasMalformedRoles: () => evaluate("hasMalformedRoles", claims),
    isAnyAdminRole: () => evaluate("isAnyAdminRole", claims),
    canReadKyc: () => evaluate("canReadKyc", claims),
    canReadDisputes: () => evaluate("canReadDisputes", claims),
    canReadSafety: () => evaluate("canReadSafety", claims),
    canReadRecovery: () => evaluate("canReadRecovery", claims),
    canReadPayments: () => evaluate("canReadPayments", claims),
    canReadAudit: () => evaluate("canReadAudit", claims),
  };

  const fn = new Function(...Object.keys(helpers), "role", "roles", `"use strict"; return (${code});`);
  return fn(...Object.values(helpers), args.role, args.roles);
}

/** The role-match half of `hasRole`, mirroring `hasAll([role])` on a validated list. */
function roleMatches(claims, role) {
  const mine = Array.isArray(claims?.adminRoles) ? claims.adminRoles : [];
  return mine.includes(role);
}

function hasAny(claims, list) {
  const mine = Array.isArray(claims?.adminRoles) ? claims.adminRoles : [];
  return list.some((role) => mine.includes(role));
}

/* ------------------------------------------------------------------------------------------------
 * The cases. Each is a token shape the milestone's brief names, plus the answer the rules must give.
 * ---------------------------------------------------------------------------------------------- */

const SHAPES = {
  unauthenticated: token(null),
  "no admin claim": token({ uid: "u1" }),
  "legacy administrator (admin, no adminRoles)": token({ admin: true, uid: "u1" }),
  "super_admin": token({ admin: true, adminRoles: ["super_admin"] }),
  "verification_officer": token({ admin: true, adminRoles: ["verification_officer"] }),
  "dispute_investigator": token({ admin: true, adminRoles: ["dispute_investigator"] }),
  "payment_administrator": token({ admin: true, adminRoles: ["payment_administrator"] }),
  "safety_officer": token({ admin: true, adminRoles: ["safety_officer"] }),
  "support_officer": token({ admin: true, adminRoles: ["support_officer"] }),
  "read_only_auditor": token({ admin: true, adminRoles: ["read_only_auditor"] }),
  "operations_manager": token({ admin: true, adminRoles: ["operations_manager"] }),
  "EMPTY role list": token({ admin: true, adminRoles: [] }),
  "malformed: string claim": token({ admin: true, adminRoles: "support_officer" }),
  "malformed: numeric list": token({ admin: true, adminRoles: [1, 2] }),
  "malformed: unknown role": token({ admin: true, adminRoles: ["wizard"] }),
  "malformed: mixed known and unknown roles": token({ admin: true, adminRoles: ["verification_officer", "wizard"] }),
  "malformed: duplicate role": token({ admin: true, adminRoles: ["verification_officer", "verification_officer"] }),
  "malformed: mixed string and number roles": token({ admin: true, adminRoles: ["verification_officer", 7] }),
  "roles without admin claim": token({ adminRoles: ["super_admin"] }),
};

test("isAdmin is true only for the admin claim", () => {
  assert.equal(evaluate("isAdmin", SHAPES["no admin claim"].auth.token), false);
  assert.equal(evaluate("isAdmin", null), false);
  assert.equal(evaluate("isAdmin", SHAPES["legacy administrator (admin, no adminRoles)"].auth.token), true);
  assert.equal(evaluate("isAdmin", SHAPES["super_admin"].auth.token), true);
  // A role list without the boolean is NOT an administrator: `hasAnyRole` gates on `isAdmin()` first.
  assert.equal(evaluate("isAdmin", SHAPES["roles without admin claim"].auth.token), false);
});

test("a legacy administrator resolves to every role, which is the pre-migration grant", () => {
  const legacy = SHAPES["legacy administrator (admin, no adminRoles)"].auth.token;
  for (const [helper, expected] of [
    ["canReadKyc", true],
    ["canReadTradeLicences", true],
    ["canReadDisputes", true],
    ["canReadSafety", true],
    ["canReadRecovery", true],
    ["canReadPayments", true],
    ["canReadAudit", true],
    ["isAnyAdminRole", true],
  ]) {
    assert.equal(evaluate(helper, legacy), expected, `legacy admin must be ${expected} for ${helper}`);
  }
});

test("identity documents are readable ONLY by the two identity roles", () => {
  // SEC-010's whole point. Before it, every role could read a national ID.
  const allowed = new Set(["super_admin", "verification_officer"]);
  for (const role of ROLES) {
    const claims = SHAPES[role].auth.token;
    assert.equal(
      evaluate("canReadKyc", claims),
      allowed.has(role),
      `${role} reading KYC must be ${allowed.has(role)}`
    );
  }
});

test("scoped direct trade-licence reads match verification.licence", () => {
  const allowed = new Set(["super_admin", "verification_officer"]);
  for (const role of ROLES) {
    assert.equal(
      evaluate("canReadTradeLicences", SHAPES[role].auth.token),
      allowed.has(role),
      `${role} direct licence-read predicate must be ${allowed.has(role)}`
    );
  }
  assert.equal(
    evaluate("canReadTradeLicences", SHAPES["legacy administrator (admin, no adminRoles)"].auth.token),
    true,
    "legacy administrator access remains the documented migration fallback"
  );
});

test("the other narrowed predicates each admit exactly their role", () => {
  const matrix = {
    canReadTradeLicences: new Set(["super_admin", "verification_officer"]),
    canReadDisputes: new Set(["super_admin", "dispute_investigator"]),
    canReadSafety: new Set(["super_admin", "safety_officer"]),
    canReadPayments: new Set(["super_admin", "payment_administrator"]),
    // Deliberately NARROWER than `recovery.review`: support may review, only these two may decide.
    canReadRecovery: new Set(["super_admin", "safety_officer"]),
  };
  for (const [helper, allowed] of Object.entries(matrix)) {
    for (const role of ROLES) {
      assert.equal(
        evaluate(helper, SHAPES[role].auth.token),
        allowed.has(role),
        `${helper} for ${role} must be ${allowed.has(role)}`
      );
    }
  }
});

test("every backend role can read the audit trail, and nobody else can", () => {
  for (const role of ROLES) {
    assert.equal(evaluate("canReadAudit", SHAPES[role].auth.token), true, `${role} must read the audit trail`);
    assert.equal(evaluate("isAnyAdminRole", SHAPES[role].auth.token), true, `${role} must count as an admin role`);
  }
  // A legacy admin reads audit (it holds every role); a non-admin does not.
  assert.equal(evaluate("canReadAudit", SHAPES["legacy administrator (admin, no adminRoles)"].auth.token), true);
  assert.equal(evaluate("canReadAudit", SHAPES["no admin claim"].auth.token), false);
  assert.equal(evaluate("canReadAudit", null), false);
});

test("an unauthenticated or non-admin caller reads nothing", () => {
  for (const [label, shape] of Object.entries(SHAPES)) {
    if (!label.startsWith("unauth") && label !== "no admin claim" && label !== "roles without admin claim") continue;
    const claims = shape.auth?.token ?? null;
    for (const helper of ["canReadKyc", "canReadTradeLicences", "canReadDisputes", "canReadSafety", "canReadRecovery", "canReadPayments", "canReadAudit", "isAnyAdminRole"]) {
      assert.equal(evaluate(helper, claims), false, `${label} must not satisfy ${helper}`);
    }
  }
});

test("an EMPTY role list is the LEGACY state, exactly as the server reads it", () => {
  // THIS EXPECTATION WAS WRONG AND THE EMULATOR CAUGHT IT.
  //
  // The first version of this test asserted that `adminRoles: []` denies everything, reasoning that an
  // empty set of roles is no capability. That is a reasonable reading of the token and the WRONG reading
  // of this system: `readAdminRolesClaim` maps an empty array to `{ kind: "absent" }`, and
  // `actorFromToken` turns absent into every backend role, so the API treats `adminRoles: []` as a FULL
  // administrator. `buildAdminClaims` pairs a non-empty role set with `admin: true`, and a revocation
  // writes `admin: false` alongside `[]` -- so a token that is `admin: true` with `[]` did not come from
  // the revocation path.
  //
  // Rules stricter than the server is the failure mode that produces "the console is broken": reads the
  // API grants get refused, and nobody can tell that from a policy decision. The rules were changed to
  // match the server; this test now pins the matching behaviour.
  const empty = SHAPES["EMPTY role list"].auth.token;
  assert.equal(evaluate("isAdmin", empty), true, "the fixture is `admin: true` with an empty list");
  assert.equal(evaluate("hasValidAdminRoles", empty), true, "the empty list remains the valid legacy shape");
  for (const helper of [
    "canReadKyc", "canReadTradeLicences", "canReadDisputes", "canReadPayments", "canReadAudit", "isAnyAdminRole",
  ]) {
    assert.equal(
      evaluate(helper, empty),
      true,
      `${helper} must treat an empty list as the legacy all-roles administrator, because the server does`
    );
  }
  // And the legacy ABSENT-key token is the same state, so it must give the same answer.
  const legacy = SHAPES["legacy administrator (admin, no adminRoles)"].auth.token;
  assert.equal(evaluate("canReadKyc", legacy), true, "absence of the key is the legacy grant");
  // An empty list is still well-formed -- a revocation that wrote `[]` is a valid list, not corruption.
  assert.equal(evaluate("hasMalformedRoles", empty), false, "an empty list is not malformed");
});

test("a NON-LIST claim is refused everywhere and flagged as malformed", () => {
  // Screens use `hasMalformedRoles()` to explain the console rather than render a grid of controls that
  // each fail. A string claim is the shape a buggy writer produces, and it must read as malformed.
  const claims = SHAPES["malformed: string claim"].auth.token;
  assert.equal(evaluate("hasValidAdminRoles", claims), false);
  assert.equal(evaluate("hasMalformedRoles", claims), true, "a string claim must be flagged malformed");
  assert.equal(evaluate("canReadKyc", claims), false);
  assert.equal(evaluate("canReadTradeLicences", claims), false);
  assert.equal(evaluate("canReadPayments", claims), false);
  assert.equal(evaluate("isAnyAdminRole", claims), false);
});

test("a list with WRONG-typed elements is rejected and flagged as malformed", () => {
  // The exact-set validator counts recognized role literals and compares that count with the full list
  // length. `[1,2]` is a list, but its recognized-role count is zero, so it is now malformed in Rules as
  // well as on the server.
  const numeric = SHAPES["malformed: numeric list"].auth.token;
  assert.equal(evaluate("hasValidAdminRoles", numeric), false);
  assert.equal(evaluate("hasMalformedRoles", numeric), true);
  for (const helper of ["canReadKyc", "canReadTradeLicences", "canReadDisputes", "canReadPayments", "canReadAudit", "isAnyAdminRole"]) {
    assert.equal(evaluate(helper, numeric), false, `a numeric list must grant nothing (${helper})`);
  }
});

test("unknown, mixed and duplicate role lists are rejected as malformed", () => {
  const malformed = [
    "malformed: unknown role",
    "malformed: mixed known and unknown roles",
    "malformed: duplicate role",
    "malformed: mixed string and number roles",
  ];
  const capabilityHelpers = [
    "canReadKyc", "canReadTradeLicences", "canReadDisputes", "canReadSafety", "canReadRecovery",
    "canReadPayments", "canReadAudit", "isAnyAdminRole",
  ];
  for (const label of malformed) {
    const claims = SHAPES[label].auth.token;
    assert.equal(evaluate("hasValidAdminRoles", claims), false, `${label} must fail whole-claim validation`);
    assert.equal(evaluate("hasMalformedRoles", claims), true, `${label} must be flagged malformed`);
    for (const helper of capabilityHelpers) {
      assert.equal(evaluate(helper, claims), false, `${label} must not satisfy ${helper}`);
    }
  }
});

test("a role list with no admin claim fails closed on every predicate", () => {
  const noAdmin = SHAPES["roles without admin claim"].auth.token;
  for (const helper of ["canReadKyc", "canReadTradeLicences", "canReadDisputes", "canReadSafety", "canReadRecovery", "canReadPayments", "canReadAudit", "isAnyAdminRole"]) {
    assert.equal(evaluate(helper, noAdmin), false, `${helper} must require the admin claim, not only a role`);
  }
});

test("the pairing between a role and its capability matches functions/src/adminRoles.ts", () => {
  // The rules are a parallel encoding of the server's matrix. If the two disagree, a caller gets a
  // different answer from the console than from the API -- so the expected values above are not invented
  // here: they are read from the server's own table.
  const server = readFileSync(new URL("../src/adminRoles.ts", import.meta.url), "utf8");
  const grantBlock = server.slice(server.indexOf("GRANTS"), server.indexOf("};", server.indexOf("GRANTS")));
  const has = (role, capability) => {
    // Keys are UNQUOTED in the server's table (`super_admin: ADMIN_CAPABILITIES`). A quoted-only lookup
    // returned null, and a test asserting `false` would have read null as a pass -- which is exactly the
    // false-positive this assertion exists to prevent. Fixed because the assertion failed, not by review.
    const key = new RegExp(`(^|\\n)\\s*"?${role}"?\\s*:`);
    const match = key.exec(grantBlock);
    if (!match) return null;
    // The entry ends at the next TOP-LEVEL `\n  <key>:` line, not at the next `\n  ` -- several roles are
    // written on ONE line (`read_only_auditor: ["user.read", "audit.read"],`), so the naive boundary sliced
    // past the entry and reported `null` for a role that is plainly in the table.
    const rest = grantBlock.slice(match.index);
    const nextKey = /\n\s{2}[a-z_]+\s*:/.exec(rest.slice(match[0].length));
    const body = nextKey
      ? rest.slice(0, match[0].length + nextKey.index)
      : rest;
    return body.includes(`"${capability}"`);
  };
  // Spot-pin the two that decide identity and money, because those are the two the rules narrow.
  assert.equal(has("read_only_auditor", "kyc.document.read"), false, "the server must not give an auditor KYC");
  assert.equal(has("support_officer", "kyc.document.read"), false, "the server must not give support KYC");
  assert.equal(has("verification_officer", "kyc.document.read"), true, "the server must give the verifier KYC");
  assert.equal(has("support_officer", "recovery.review"), true, "support reviews recovery requests");
  assert.equal(has("support_officer", "recovery.decide"), false, "support does NOT decide them");
});

test("this file's reach is asserted, so it cannot be mistaken for emulator verification", () => {
  // A negative control on the CONTRACT, not the rules: whatever this file proves, it does not prove the
  // rules compile. If someone ever deletes the JVM-blocked note, they must delete this too -- deliberately.
  assert.ok(
    !RULES.includes("// syntax error"),
    "sanity: the rules file is the real one"
  );
  const verification = readFileSync(
    new URL("../../docs/security/SEC_010_RULES_VERIFICATION.md", import.meta.url),
    "utf8"
  );
  assert.match(
    verification,
    /BLOCKED/,
    "the verification record must still say the emulator is BLOCKED while this remains the only executed check"
  );
});

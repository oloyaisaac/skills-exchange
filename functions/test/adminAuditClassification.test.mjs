import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ADMIN_GATE_MATCHERS,
  callableBody,
  detectAdminGatedCallables,
} from "../../scripts/adminGateDetection.mjs";

const checker = readFileSync(
  new URL("../../scripts/check_admin_audit_written.mjs", import.meta.url),
  "utf8",
);

function namesInClassification(name) {
  const start = checker.indexOf(`const ${name} = [`);
  assert.notEqual(start, -1, `${name} classification must exist`);
  const end = checker.indexOf("\n];", start);
  assert.notEqual(end, -1, `${name} classification must be a closed array`);
  const declaration = checker.slice(start, end);
  return [...declaration.matchAll(/^\s*"([^"\n]+)"\s*,?\s*$/gm)].map((match) => match[1]);
}

test("SOS queue is classified only as a sensitive read, never as an unaudited read-only call", () => {
  const sensitiveReads = namesInClassification("MUST_AUDIT_READ");
  const readOnly = namesInClassification("READ_ONLY");
  assert.ok(sensitiveReads.includes("getSosQueue"), "the live SOS queue discloses sensitive incident data");
  assert.equal(readOnly.includes("getSosQueue"), false, "the SOS queue must not receive the non-sensitive read exemption");
});

test("legacy verification queue is a fail-closed sensitive read, not READ_ONLY", () => {
  const sensitiveReads = namesInClassification("MUST_AUDIT_READ");
  const readOnly = namesInClassification("READ_ONLY");
  assert.ok(sensitiveReads.includes("getPendingVerificationQueue"));
  assert.equal(readOnly.includes("getPendingVerificationQueue"), false);
});

test("mutating and sensitive-read audit classifications do not overlap READ_ONLY", () => {
  const readOnly = namesInClassification("READ_ONLY");
  for (const category of ["MUST_AUDIT_READ", "MUST_AUDIT"]) {
    const conflicts = namesInClassification(category).filter((name) => readOnly.includes(name));
    assert.deepEqual(conflicts, [], `${category} must be disjoint from READ_ONLY`);
  }
});

const adminGateCases = [
  { matcher: "isAdmin", statement: "if (!isAdmin(context)) throw new Error('denied')" },
  { matcher: "isAdmin", statement: "const actor = authorizeAdmin(context)" },
  { matcher: "requireCapability", statement: `await requireCapability(context, "payment.refund")` },
  { matcher: "checkAdminCaller", statement: "const caller = checkAdminCaller(context)" },
  { matcher: "hasAdminClaim", statement: "const admin = hasAdminClaim(context.auth?.token)" },
  { matcher: "adminCan", statement: `const allowed = adminCan(context, "payment.read")` },
  { matcher: "actorCan", statement: `const allowed = actorCan(token, "payment.read")` },
];

function fixtureCallable(name, statement, rateLimited = false) {
  const wrap = rateLimited ? `rateLimited("${name}", ` : "";
  const close = rateLimited ? ")" : "";
  return `export const ${name} = functions.https.onCall(${wrap}async (data, context) => {\n` +
    `  ${statement};\n  return {};\n}${close});`;
}

test("admin-gate detector recognizes each supported spelling", () => {
  const source = adminGateCases.map(({ statement }, index) =>
    fixtureCallable(`gate_${index}`, statement, index === 0)
  ).join("\n");
  const expected = adminGateCases.map((_, index) => `gate_${index}`);
  assert.deepEqual([...detectAdminGatedCallables(source)].sort(), expected.sort());
  assert.equal(callableBody(source, "gate_0").includes("isAdmin(context)"), true);
  assert.equal(callableBody(source, "gate_1").includes("authorizeAdmin(context)"), true);
});

test("each admin-gate detector matcher is mutation-sensitive", () => {
  for (const [index, gateCase] of adminGateCases.entries()) {
    const name = `mutant_${index}`;
    const source = fixtureCallable(name, gateCase.statement);
    assert.equal(detectAdminGatedCallables(source).has(name), true, `${gateCase.matcher} must detect its fixture`);

    // Mutation probe: remove the one production recognizer for this spelling. The same fixture must
    // disappear from the detected set, proving that the test would notice a deleted gate matcher.
    const withoutMatcher = ADMIN_GATE_MATCHERS.filter((entry) => entry.id !== gateCase.matcher);
    assert.equal(
      detectAdminGatedCallables(source, withoutMatcher).has(name),
      false,
      `${gateCase.matcher} fixture must fail when that recognizer is removed`,
    );
  }
});

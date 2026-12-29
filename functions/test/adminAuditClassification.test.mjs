import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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

test("mutating and sensitive-read audit classifications do not overlap READ_ONLY", () => {
  const readOnly = namesInClassification("READ_ONLY");
  for (const category of ["MUST_AUDIT_READ", "MUST_AUDIT"]) {
    const conflicts = namesInClassification(category).filter((name) => readOnly.includes(name));
    assert.deepEqual(conflicts, [], `${category} must be disjoint from READ_ONLY`);
  }
});

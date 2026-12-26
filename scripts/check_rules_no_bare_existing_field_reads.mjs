#!/usr/bin/env node
/**
 * SELF-EXECUTING BACKSTOP for the rule shape that caused an invisible denial.
 *
 * WHAT WENT WRONG (CI run 48863643737, log in `ci-logs-rules`)
 *
 *     evaluation error at L1276:24 for 'update' @ L1276, Property escrowStatus is undefined on object.
 *
 * In the rules language a bare `resource.data.<field>` on a document that lacks the field RAISES; it does
 * not compare as null. A rule that raises DENIES, so every `assertFails` assertion around it kept passing
 * and the suite stayed green while the rule threw on an ordinary document shape.
 *
 * WHY A GUARD AND NOT A BLANKET REWRITE
 *
 * The rules already contain ~56 bare reads of the existing document, most of them fine: a READ rule is
 * reached only by a document that exists, and for many collections the create rule makes the field
 * mandatory. Rewriting all of them to `.get()` would be a 400-line change to authorization logic for no
 * proven defect -- the kind of "cleanup" that breaks working rules.
 *
 * What would have caught the real one is narrower: the reads that sit on an `allow update` path where the
 * document is NOT guaranteed to carry the field. So this guard pins the two helpers that were actually
 * broken, and fails if a bare read comes back into them. It is a REGRESSION BACKSTOP, not an audit of the
 * whole file -- and it says so here so nobody mistakes a green run for "the file has no bare reads".
 *
 * The broader audit is a separate, recorded task; inventing it here would be scope creep disguised as
 * thoroughness.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = join(root, "firestore.rules");

/** Helpers that must never read an existing-document field without `.get()`. */
const GUARDED = ["escrowTransitionAllowed", "jobMoneyPinned"];

/** Strip `//` comments so prose about a bare read is not mistaken for one. */
const stripComment = (line) => {
  const i = line.indexOf("//");
  return i >= 0 ? line.slice(0, i) : line;
};

/** Extract a helper's body by brace matching from its `function NAME(` line. */
function helperBody(source, name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) return null;
  const open = source.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  return null;
}

function scan(source) {
  const problems = [];
  for (const name of GUARDED) {
    const body = helperBody(source, name);
    if (body === null) {
      problems.push(`${name}() is missing from firestore.rules; the guard is checking nothing`);
      continue;
    }
    const lines = body.split("\n").map(stripComment);
    lines.forEach((code, index) => {
      // A bare read is `resource.data.<field>` NOT preceded by `request.` and NOT a method call.
      const pattern = /(?<!request\.)\bresource\.data\.([A-Za-z_]+)/g;
      let match;
      while ((match = pattern.exec(code)) !== null) {
        if (["get", "diff", "keys", "size"].includes(match[1])) continue;
        problems.push(
          `${name}() reads resource.data.${match[1]} without .get() -- on a document that lacks the ` +
            `field this THROWS, and a throw denies silently (CI run 48863643737)`
        );
      }
    });
  }
  return problems;
}

function selftest() {
  const cases = [
    // A bare read must be caught.
    ["function jobMoneyPinned() { return resource.data.escrowStatus == 'X'; }", 1],
    // The fixed form must pass.
    ["function jobMoneyPinned() { return resource.data.get('escrowStatus', '') == 'X'; }", 0],
    // request.resource.data is the INCOMING document; a bare read there is not this defect.
    ["function jobMoneyPinned() { return request.resource.data.status == 'X'; }", 0],
    // Methods are not field reads.
    ["function jobMoneyPinned() { return resource.data.keys().hasAny(['a']); }", 0],
    // A comment must not count.
    ["function jobMoneyPinned() {\n // resource.data.escrowStatus\n return true;\n}", 0],
  ];
  let failures = 0;
  for (const [body, expected] of cases) {
    const source = `rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    ${body}\n  }\n}`;
    const found = scan(source).filter((p) => p.includes("jobMoneyPinned")).length;
    if (found !== expected) {
      console.error(`  FAIL expected ${expected} problem(s), found ${found}: ${body.replace(/\n/g, " ")}`);
      failures += 1;
    }
  }
  if (failures > 0) {
    console.error(`check_rules_no_bare_existing_field_reads: selftest FAILED (${failures}/${cases.length})`);
    process.exit(1);
  }
  console.log(`check_rules_no_bare_existing_field_reads: selftest OK (${cases.length} cases)`);
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const problems = scan(readFileSync(RULES, "utf8"));
  if (problems.length > 0) {
    console.error("check_rules_no_bare_existing_field_reads: FAILED");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `check_rules_no_bare_existing_field_reads: OK (${GUARDED.join(", ")} read the existing document only with .get())`
  );
}

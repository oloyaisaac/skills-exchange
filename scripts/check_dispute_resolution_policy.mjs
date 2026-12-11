#!/usr/bin/env node
// REM-120: the resolution vocabulary must not be restated.
//
// `disputeResolution.ts` declares `RESOLUTION_STATUSES` and `RESOLUTION_TYPES` because it cannot import them
// from `index.ts` -- importing the entry point from a pure test drags the whole callable graph into the
// coverage denominator (`check_pure_suite_isolation.mjs` exists for that reason). So the lists are, by
// necessity, a second copy of something the callable also knows.
//
// A second copy is exactly the shape of defect this repository keeps finding: two modules holding the same two
// strings, drifting apart silently (REM-109's three copies of the job-status vocabulary is the template). The
// difference here is that the copy is CHECKED. This guard reads both sides and fails when they disagree, so
// the duplication is a compile-time join rather than a second opinion.
//
// It also pins the two properties a resolution policy exists for:
//   1. `resolveDispute` must CALL the policy rather than restating its rules inline, and
//   2. the values it writes must come from the policy's decision, not from the request.
//
// Run: node scripts/check_dispute_resolution_policy.mjs

import { readFileSync } from "node:fs";

const POLICY = "functions/src/disputeResolution.ts";
const CALLABLE = "functions/src/index.ts";

/** Pull a `const NAME = [ "A", "B" ] as const;` array out of a TS source as a list of strings. */
export function parseConstArray(source, name) {
  const start = source.indexOf(`export const ${name} = [`);
  if (start === -1) return null;
  const end = source.indexOf("] as const;", start);
  if (end === -1) return null;
  return [...source.slice(start, end).matchAll(/"([A-Z_]+)"/g)].map((match) => match[1]);
}

/** The `const validResolutions = [...]` list, if the callable still has one. */
export function parseInlineStatusList(source) {
  const match = /const validResolutions\s*=\s*\[([^\]]*)\]/.exec(source);
  if (!match) return null;
  return [...match[1].matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]);
}

/** The `resolveDispute` callable body, bounded at the next `export const`. */
export function resolveDisputeBody(source) {
  const start = source.indexOf("export const resolveDispute =");
  if (start === -1) return null;
  const next = source.indexOf("\nexport const ", start + 10);
  return source.slice(start, next === -1 ? source.length : next);
}

export function checkSources(policySource, callableSource) {
  const problems = [];

  for (const [name, expected] of [
    ["RESOLUTION_STATUSES", ["RESOLVED", "REJECTED", "ESCALATED"]],
    ["RESOLUTION_TYPES", ["REFUND_FULL", "REFUND_PARTIAL", "RELEASE_TO_PROVIDER", "NO_ACTION", "WORKER_SUSPENDED"]],
  ]) {
    const parsed = parseConstArray(policySource, name);
    if (parsed === null) {
      problems.push(`${POLICY} no longer declares \`${name}\`, so the callable's vocabulary is unchecked`);
      continue;
    }
    if (parsed.join(",") !== expected.join(",")) {
      problems.push(
        `${name} is [${parsed.join(", ")}] but the callable writes [${expected.join(", ")}]. ` +
          `A value the policy refuses but the callable accepts (or the reverse) means a real request is ` +
          `rejected, or an unvalidated value reaches the dispute document.`
      );
    }
  }

  const body = resolveDisputeBody(callableSource);
  if (body === null) {
    problems.push(`no \`export const resolveDispute\` in ${CALLABLE}`);
    return problems;
  }

  // 1. The policy must actually be consulted. An inline allowlist is what the defect was.
  if (!/\bdecideResolution\(/.test(body)) {
    problems.push(
      "`resolveDispute` does not call `decideResolution(...)`. Its rules would be inline again, which is " +
        "where they were when a closed dispute could be re-resolved with no evidence and no recorded reason."
    );
  }
  const inline = parseInlineStatusList(body);
  if (inline !== null) {
    problems.push(
      `\`resolveDispute\` still holds an inline status list [${inline.join(", ")}]. The vocabulary must come ` +
        `from the policy one way, not both.`
    );
  }

  // 2. The write must use the POLICY's decision. Writing the raw request undoes the normalisation and the
  //    validation the policy just performed.
  for (const [field, pattern] of [
    ["status", /\bstatus:\s*resolutionDecision\.status\b/],
    ["resolutionType", /\bresolutionType:\s*resolutionDecision\.resolutionType\b/],
    ["resolutionAmount", /\bresolutionAmount:\s*resolutionDecision\.amountUgx\b/],
  ]) {
    if (!pattern.test(body)) {
      problems.push(
        `\`resolveDispute\` does not write \`${field}\` from \`resolutionDecision\`. Writing the request ` +
          `means the stored record can disagree with the decision the policy permitted (WRITE_FROM_POLICY).`
      );
    }
  }

  // 3. The refund must move the amount the policy agreed, not the amount that arrived.
  if (!/const refundAmount = resolutionDecision\.amountUgx;/.test(body)) {
    problems.push(
      "the refund branch does not read `resolutionDecision.amountUgx`. A refund of the requested amount " +
        "rather than the permitted one is money moving on a value nothing validated."
    );
  }

  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = [];
  const check = (ok, message) => {
    if (!ok) failures.push(message);
  };

  const policy = readFileSync(POLICY, "utf8");
  const callable = readFileSync(CALLABLE, "utf8");
  for (const problem of checkSources(policy, callable)) failures.push(`the live tree fails this check: ${problem}`);

  // Selftest 1: a vocabulary value dropped from the policy.
  check(
    checkSources(policy.replace('"WORKER_SUSPENDED",', ""), callable).some((p) => p.includes("WORKER_SUSPENDED")),
    "the guard did not notice a resolution type disappearing from the policy"
  );

  // Selftest 2: the callable no longer consulting the policy.
  check(
    checkSources(policy, callable.replace(/\bdecideResolution\(/g, "someOtherCheck(")).some((p) =>
      p.includes("decideResolution")
    ),
    "the guard did not notice the callable bypassing the policy"
  );

  // Selftest 3: an inline allowlist reappearing.
  const withInlineList = callable.replace(
    /(export const resolveDispute =[\s\S]*?onCall\([\s\S]*?\n)/,
    '$1  const validResolutions = ["RESOLVED", "REJECTED"];\n'
  );
  check(withInlineList !== callable, "selftest 3 could not construct an inline status list");
  check(
    checkSources(policy, withInlineList).some((p) => p.includes("inline status list")),
    "the guard did not notice an inline status list returning"
  );

  // Selftest 4: the write taking the raw request instead of the decision.
  // Every occurrence is inside the callable body, and `String.prototype.replace` with a string pattern only
  // changes the FIRST one -- so the selftest replaces all of them, which is also what would make the defect
  // real rather than a single stray line.
  const withRawWrite = callable.split("status: resolutionDecision.status,").join("status: resolution,");
  check(withRawWrite !== callable, "selftest 4 could not construct a raw-request write");
  check(
    checkSources(policy, withRawWrite).some((p) => p.includes("WRITE_FROM_POLICY")),
    "the guard did not notice the write reading the raw request"
  );

  // Selftest 5: a faithful pair passes.
  check(checkSources(policy, callable).length === 0, "a faithful pair was refused");

  if (failures.length > 0) {
    for (const failure of failures) console.error(`check_dispute_resolution_policy: ${failure}`);
    process.exit(1);
  }
  const statuses = parseConstArray(policy, "RESOLUTION_STATUSES") ?? [];
  const types = parseConstArray(policy, "RESOLUTION_TYPES") ?? [];
  console.log(
    `check_dispute_resolution_policy: OK (${statuses.length} resolution statuses and ${types.length} resolution ` +
      "types agree with the callable; the callable consults the policy, holds no inline allowlist, and writes " +
      "every decision field from it)"
  );
}

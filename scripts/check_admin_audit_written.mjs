#!/usr/bin/env node
/**
 * AUDIT-R24: an admin decision with no audit record is unattributable.
 *
 * `admin_audit` existed, `firestore.rules` made it admin-readable and never client-writable, and
 * `scripts/grant-admin.js` wrote to it -- but NO console callable did. So:
 *
 *   - a worker could be suspended (losing the job alerts that are their income) with nothing naming
 *     the operator or the reason,
 *   - KYC review wrote `reviewedAt` and not `reviewedBy`, so an approval that unlocks bidding was
 *     dated but anonymous,
 *   - a dispute resolution that can move money recorded `resolvedBy` on the dispute and nothing on
 *     the audit trail.
 *
 * This guard requires every admin-gated MUTATING callable to write an audit record. Read-only admin
 * callables (queues, lookups) are exempt -- they change nothing, so there is nothing to attribute.
 *
 * The classification below is explicit per callable. A new admin callable that is not listed fails
 * the build, which forces the author to decide whether it mutates.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = "functions/src/index.ts";

/** Admin-gated callables that CHANGE something, and so must leave an audit record. */
const MUST_AUDIT = [
  "reviewWorkerApplication",
  "setWorkerActivationStatus",
  "resolveDispute",
];

/** Admin-gated callables that only READ. Listed so the set is closed and reviewed. */
const READ_ONLY = [
  "getPendingVerificationQueue",
  "getDisputesQueue",
  "getSosQueue",
  // Reads one incident's dispatch status for the SOS console; writes nothing.
  "getSosDispatchStatus",
];

const errors = [];

let index;
try {
  index = readFileSync(join(root, INDEX), "utf8");
} catch {
  console.error(`  \u2716 ${INDEX} is missing`);
  process.exit(1);
}

/** The balanced body of a callable, from its `https.onCall(async (...) => {` to the matching brace. */
function callableBody(source, name) {
  const decl = new RegExp(`export const ${name}\\s*=[\\s\\S]*?https\\.onCall\\(async[^)]*\\)\\s*=>\\s*\\{`);
  const found = decl.exec(source);
  if (!found) return null;
  const start = found.index + found[0].length;
  let depth = 1;
  let i = start;
  while (i < source.length && depth > 0) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") depth -= 1;
    i += 1;
  }
  return source.slice(start, i);
}

// Every admin-gated callable in the file must be classified.
const gated = new Set();
for (const match of index.matchAll(/export const (\w+)\s*=[\s\S]*?https\.onCall\(/g)) {
  const start = match.index;
  const body = callableBody(index, match[1]);
  if (body && /\bisAdmin\s*\(\s*context\s*\)/.test(body)) gated.add(match[1]);
  void start;
}

for (const name of gated) {
  if (!MUST_AUDIT.includes(name) && !READ_ONLY.includes(name)) {
    errors.push(
      `${name} is admin-gated but unclassified. Add it to MUST_AUDIT (if it changes anything) or ` +
        `READ_ONLY, so its attribution is a decision rather than an omission.`
    );
  }
}

// Each mutating callable must actually write the record.
for (const name of MUST_AUDIT) {
  const body = callableBody(index, name);
  if (!body) {
    errors.push(`could not locate the admin callable \`${name}\` -- the guard would pass vacuously`);
    continue;
  }
  if (!/\brecordAdminDecision\(/.test(body)) {
    errors.push(
      `\`${name}\` does not call \`recordAdminDecision(...)\`. An operator's decision would leave no ` +
        `trace of who made it or why.`
    );
  }
}

// A read-only callable that started mutating is a classification error, not a false positive.
for (const name of READ_ONLY) {
  const body = callableBody(index, name);
  if (!body) continue;
  if (/\.(set|update|add|delete)\(/.test(body)) {
    errors.push(
      `\`${name}\` is classified READ_ONLY but writes to Firestore. Move it to MUST_AUDIT.`
    );
  }
}

// R31: an audit record must describe what HAPPENED, not what was about to be attempted.
//
// `resolveDispute` recorded DISPUTE_RESOLVE before it touched anything. If a later write failed, the
// trail would claim a resolution that never took place. The helper's own contract says it records
// "post-mutation"; this makes that a checked property rather than a comment.
for (const name of MUST_AUDIT) {
  const body = callableBody(index, name);
  if (!body) continue;
  const auditAt = body.search(/\brecordAdminDecision\(/);
  if (auditAt === -1) continue;
  const writes = ["update(", "delete(", "performEscrowRefund(", "applyRefundToEscrow("];
  const before = body.slice(0, auditAt);
  const isReadOnlyPrefix = !writes.some((needle) => before.includes(needle));
  if (isReadOnlyPrefix) {
    // With one audit call and no mutation before it, the audit is describing intent.
    const auditCalls = body.match(/\brecordAdminDecision\(/g) ?? [];
    if (auditCalls.length === 1) {
      errors.push(
        `\`${name}\` records its audit entry before it mutates anything. If a later write fails, the ` +
          `trail claims a decision that never took effect. Record it after the mutation.`
      );
    }
  }
}

// R31: a privileged state change reached OUTSIDE the callable that owns it must still be attributed.
//
// `resolveDispute` with resolutionType WORKER_SUSPENDED sets `providers.isActivated = false` -- it
// revokes a worker's job alerts, i.e. their income -- in a direct write that never goes through
// `setWorkerActivationStatus`. The audit described the dispute and named `reportedBy` (the person who
// filed), so the suspended worker appeared nowhere. Any caller that writes the activation flag must
// leave a WORKER_SUSPEND/WORKER_ACTIVATE record of its own.
for (const match of index.matchAll(/export const (\w+)\s*=[\s\S]*?https\.onCall\(/g)) {
  const name = match[1];
  if (name === "setWorkerActivationStatus") continue; // the owner of the flag; checked above
  const body = callableBody(index, name);
  if (!body) continue;
  const writesActivation = /isActivated\s*:\s*(true|false)/.test(body);
  if (!writesActivation) continue;
  if (!/action:\s*["']WORKER_(SUSPEND|ACTIVATE)["']/.test(body)) {
    errors.push(
      `\`${name}\` writes \`isActivated\` directly but records no WORKER_SUSPEND/WORKER_ACTIVATE ` +
        `entry. Suspending a worker revokes their income; it must be attributable to a named actor ` +
        `and a reason, and it must name the worker it was applied to.`
    );
  }
}

// The audit helper must itself write to the collection, or every call above is decorative.
if (!/collection\(\s*["']admin_audit["']\s*\)\s*\.add\(/.test(index)) {
  errors.push(`${INDEX}: recordAdminDecision does not write to admin_audit`);
}

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_admin_audit_written: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log(
  `check_admin_audit_written: OK (${MUST_AUDIT.length} mutating admin callable(s) write an audit ` +
    `record; ${READ_ONLY.length} read-only callable(s) classified; ${gated.size} admin-gated total)`
);

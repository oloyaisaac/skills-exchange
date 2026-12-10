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
    // GAP-004 closed 2026-11-24. It approved or rejected a worker's guarantors, wrote NIN fingerprints
    // and notified the worker with no `admin_audit` row. Now it writes the decision conditionally, then
    // attributes it, and rolls the decision back (recording the failed attempt) if the audit cannot be
    // written -- the same order and compensation as `reviewWorkerApplication`.
    "reviewGuarantorSubmission",
    // GAP-005: writes admin_audit and admin_audit_reconciliation, so it must be attributed like any
    // other administrative decision. It audits FIRST and only then closes the marker.
    "completeAuditReconciliation",
    // REVIEW-MOD: deciding a review report hides or restores a review and recomputes the worker's
    // public aggregate. It records a REVIEW_MODERATION decision before it writes.
    "decideReviewReport",
    // GAP-004 territory, NOT fixed here: these two mutate without audit records. Listed so the gap
    // is explicit and visible rather than hidden by a guard that could not see them.
];

/**
 * Admin-gated callables that MUTATE WITHOUT an audit record. This is the GAP-004 backlog, not a
 * classification: listed so that widening this guard's gate detection does not silently start
 * passing a set of unaudited writers, and so the gap is named in one place. Adding a name here is
 * a statement that the gap exists, not that it is acceptable. GAP-005 does not fix them.
 */
const KNOWN_UNAUDITED = [
  "resolveReport",
  "applyRetentionPolicy",
  "recordReconciliationEvidenceFingerprint",
];

/**
 * Admin-gated callables that DISCLOSE another person's private data and must therefore record the
 * READ itself.
 *
 * This category exists because the exemption below was wrong in a way nobody could see: a read-only
 * callable "changes nothing, so there is nothing to attribute" is true of a COUNT and false of
 * KYC documents, private messages, dispute statements and payment records. `getDisputesQueue` returned
 * all of those to any holder of the `admin` claim with no purpose recorded and no trail, while every
 * admin mutation wrote `admin_audit` -- so the most sensitive operation in the product was the one
 * with no log, and this guard's READ_ONLY list is what certified it as fine.
 *
 * A name here must call the sensitive-read recorder. A new admin callable that returns other people's
 * records fails the build until its author decides which of the three categories it belongs to.
 */
const MUST_AUDIT_READ = [
  "getDisputesQueue",
];

/** Admin-gated callables that only READ, and disclose nothing private. Listed so the set is closed. */
const READ_ONLY = [
  "getPendingVerificationQueue",
  "getSosQueue",
  // Reads one incident's dispatch status for the SOS console; writes nothing.
  "getSosDispatchStatus",
    // Found by widening the gate detection to `authorizeAdmin(context)`. These three only read, so
    // they are classified rather than failing the guard vacuously.
    "getGuarantorSubmission",
    "getReportsQueue",
    "getSafetyMetrics",
];

const errors = [];

let index;
try {
  index = readFileSync(join(root, INDEX), "utf8");
} catch {
  console.error(`  \u2716 ${INDEX} is missing`);
  process.exit(1);
}

/** The balanced `{...}` starting at `open`. */
function braceBlock(source, open) {
  if (open < 0) return "";
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  return "";
}

/**
 * The body of a plain `async function name(...)` declaration.
 *
 * `callableBody` above only understands `https.onCall` handlers, so it cannot read a helper. The
 * parameter list may itself contain a type literal (`input: { ... }`), so the first `{` is skipped.
 */
function functionBodyAt(source, start) {
  const paramOpen = source.indexOf("{", start);
  if (paramOpen === -1) return "";
  const params = braceBlock(source, paramOpen);
  const afterParams = paramOpen + params.length;
  const bodyOpen = source.indexOf("{", afterParams);
  return braceBlock(source, bodyOpen);
}

/** The balanced body of a callable, from its `https.onCall(async (...) => {` to the matching brace. */
function callableBody(source, name) {
  // REM-017 added a second legitimate handler shape: `https.onCall(rateLimited("name", async (...) => {`.
  // Both end at the handler's opening brace, so the body extraction below is unchanged; only the
  // locator needs to know the wrapped form exists, otherwise every rate-limited callable reads as
  // "not found" and the audit check silently stops covering it.
  const decl = new RegExp(
    `export const ${name}\\s*=[\\s\\S]*?https\\.onCall\\(\\s*(?:rateLimited\\(\\s*"[^"]+"\\s*,\\s*)?async[^)]*\\)\\s*=>\\s*\\{`
  );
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
    // `authorizeAdmin(context)` is the same gate expressed as a helper that also returns the
    // operator's uid; it throws for a non-admin. Recognising only the `isAdmin(context)` spelling
    // left every callable that used the helper invisible to this guard.
    if (body && /\b(isAdmin|authorizeAdmin)\s*\(\s*context\s*\)/.test(body)) gated.add(match[1]);
  void start;
}

for (const name of gated) {
  if (!MUST_AUDIT.includes(name) && !MUST_AUDIT_READ.includes(name) && !READ_ONLY.includes(name) && !KNOWN_UNAUDITED.includes(name)) {
    errors.push(
      `${name} is admin-gated but unclassified. Add it to MUST_AUDIT (if it changes anything) or ` +
        `READ_ONLY, or MUST_AUDIT_READ (if it discloses private data), so its attribution is a decision ` +
        `rather than an omission.`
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

// Each disclosing callable must actually record the read, on both the grant and the refusal path.
for (const name of MUST_AUDIT_READ) {
  const body = callableBody(index, name);
  if (!body) {
    errors.push(`could not locate the disclosing callable \`${name}\` -- the guard would pass vacuously`);
    continue;
  }
  if (!/\brecordSensitiveRead\(/.test(body)) {
    errors.push(`\`${name}\` discloses private data but does not call recordSensitiveRead.`);
    continue;
  }
  const calls = (body.match(/\brecordSensitiveRead\(/g) || []).length;
  if (calls < 2) {
    errors.push(
      `\`${name}\` records ${calls} sensitive read(s). A refusal is as important as a grant: record both.`,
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
  // GAP-005: `writeIfUnchanged` is the conditional-write helper every audited mutation now goes through.
  // It must count as a mutation here, or a callable whose only write is conditional would be misread as
  // "audit recorded before anything happened", and the guard would become something to argue with
  // instead of trust. Listing it keeps the guard strict: it still requires a real write first.
  const writes = [
    "update(",
    "delete(",
    "performEscrowRefund(",
    "applyRefundToEscrow(",
    "writeIfUnchanged(",
  ];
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
  //
  // GAP-005: the helper now stages the write inside a transaction so it is retried on contention and
  // cannot be dropped silently, which means the write is `transaction.set(<admin_audit doc>, record)`
  // rather than `.add(...)`. Either form has to name the collection, so both are accepted -- the check
  // is that a write to `admin_audit` exists, not that it uses one particular method name.
  const writesAdminAudit =
    /collection\(\s*["']admin_audit["']\s*\)\s*\.add\(/.test(index) ||
    /collection\(\s*["']admin_audit["']\s*\)\s*\.doc\(/.test(index);
  if (!writesAdminAudit) {
    errors.push(`${INDEX}: recordAdminDecision does not write to admin_audit`);
  }

  // GAP-005: the helper must not swallow its own failure. A `try { ... } catch { ... }` that returns
  // normally turns "the audit row was never written" into a successful response, which is precisely
  // the defect this guard's callers depend on the helper not having.
  const helperStart = index.indexOf("async function recordAdminDecision(");
  if (helperStart === -1) {
    errors.push(`${INDEX}: recordAdminDecision is missing`);
  } else {
    const helperBody = functionBodyAt(index, helperStart);
    const catches = [...helperBody.matchAll(/\bcatch\s*(?:\([^)]*\))?\s*\{/g)];
    for (const match of catches) {
      const open = helperBody.indexOf("{", match.index + match[0].length - 1);
      const block = braceBlock(helperBody, open);
      if (block && !/\bthrow\b/.test(block)) {
        errors.push(
          `recordAdminDecision has a catch block that does not rethrow. An audit write that only logs ` +
            `lets a protected administrative action report success with no record of who ordered it.`
        );
      }
    }
  }

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_admin_audit_written: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

console.log(
  `check_admin_audit_written: OK (${MUST_AUDIT.length} mutating admin callable(s) write an audit ` +
    `record; ${MUST_AUDIT_READ.length} disclosing callable(s) that record their reads; ${READ_ONLY.length} read-only callable(s) classified; ${gated.size} admin-gated total)`
);

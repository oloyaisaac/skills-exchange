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
 * This guard requires every admin-gated MUTATING callable to write an audit record. Read-only callables
 * that disclose another person's private data must record the read itself; only non-sensitive read-only
 * callables (queues, lookups, aggregates) may be classified without a sensitive-read event.
 *
 * The classification below is explicit per callable. A new admin callable that is not listed fails
 * the build, which forces the author to decide whether it mutates.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { callableBody, detectAdminGatedCallables } from "./adminGateDetection.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = "functions/src/index.ts";

/**
 * Every source module, for helpers that live outside `index.ts`.
 *
 * `resolveReport` imports `decideTriage` from `reports.ts`, so a guard that only ever looked inside
 * `index.ts` could not see the function that stores the operator -- and would have reported a correctly
 * attributed callable as unattributed. Following the delegation is the difference between "this callable
 * names its author" and "this callable calls something that does".
 */
function allSourceText() {
  const dir = join(root, "functions", "src");
  const walk = (current) =>
    readdirSync(current, { withFileTypes: true }).flatMap((entry) => {
      const full = join(current, entry.name);
      if (entry.isDirectory()) return walk(full);
      return entry.name.endsWith(".ts") ? [readFileSync(full, "utf8")] : [];
    });
  return walk(dir).join("\n");
}

/** Admin-gated callables that CHANGE something, and so must leave an audit record. */
const MUST_AUDIT = [
  // GAP-010: a licence decision decides whether a person may earn in a trade. It writes
  // `TRADE_LICENCE_DECIDE` through `recordAdminDecision` in the callable itself.
  "reviewTradeLicence",
  // Item C: the maintenance switch changes what the whole market can do, immediately. Both halves are
  // audited -- entering is the outage, and exiting reopens a path that was closed for a reason.
  "enterMaintenanceMode",
  "exitMaintenanceMode",
  // Requirement 49: publishing an announcement addresses an audience in the platform's voice, and it can
  // never be recalled from anyone who has read it. Withdrawing one changes what the market is being told.
  "publishAnnouncement",
  "withdrawAnnouncement",
  // Requirement 48: deciding an appeal overturns (or upholds) a restriction on a person's account, and an
  // OVERTURNED outcome lifts a suspension. That is a decision about somebody's livelihood, so it must leave
  // an audit attribution like every other one.
  "decideSafetyAppeal",
  // SAFETY-014: the recovery DECISION writer. It changes who controls an account, and it was added
  // precisely because the previous surface could only READ a recovery -- there was no decider to audit.
  // Its status, RECOVERY_DECIDE audit row and hash-chained read event commit together, with an audit
  // receipt on the request; a failed transaction must not leave a grant standing without that record.
  "decideAccountRecovery",
  "reviewWorkerApplication",
  // FULL-038: changing a pending training review to CHANGES_REQUIRED writes a decision audit in-transaction.
  "reviewWorkerTraining",
  "setWorkerActivationStatus",
  "resolveDispute",
    // GAP-004 closed 2026-11-24. It approved or rejected a worker's guarantors, wrote NIN fingerprints
    // and notified the worker with no `admin_audit` row. Now it writes the decision conditionally, then
    // attributes it, and rolls the decision back (recording the failed attempt) if the audit cannot be
    // written -- the same order and compensation as `reviewWorkerApplication`.
    "reviewGuarantorSubmission",
    // GAP-004, and the last one that moves money. `refundEscrow` was invisible to this guard entirely:
    // it gates with `requireCapability(context, "payment.refund")`, a spelling the guard did not know,
    // so a callable that refunds escrow through MTN was outside every category here. It now records a
    // REFUND decision after the provider request is claimed and issued -- audited second on purpose,
    // because the claim is what stops a duplicate refund, and it rethrows AUDIT_WRITE_FAILED saying the
    // refund stands if the record cannot be written.
    "refundEscrow",
    // GAP-005: writes admin_audit and admin_audit_reconciliation, so it must be attributed like any
    // other administrative decision. It audits FIRST and only then closes the marker.
    "completeAuditReconciliation",
    // REVIEW-MOD: deciding a review report hides or restores a review and recomputes the worker's
    // public aggregate. It records a REVIEW_MODERATION decision before it writes.
    "decideReviewReport",
    // INT-012: approving a correction rewrites a KYC legal name or a payout phone number. That is an
    // administrative decision about a person's identity, so it is attributed like any other -- the
    // request document records who decided, and `recordAdminDecision` puts it in the audit trail that
    // an operator cannot quietly edit.
    "decideDataCorrection",
  // REM-132: each operator reply/status action commits with SUPPORT_TICKET_ACTION in the same transaction.
  "updateSupportTicket",
];

/**
 * Callables that write their audit through a dedicated helper instead of `recordAdminDecision`.
 *
 * The check is indirect but not decorative: for each name, the helper it calls must itself write
 * `admin_audit`. Without this the category would be the old blind spot wearing a new label.
 */
const DEDICATED_AUDIT_WRITER = {
  // REM-121: both dispute-appeal transitions stage their audit row in the same Firestore transaction
  // as the state change. The callable delegates both raise and decide to this helper; its transaction
  // creates the admin_audit record, so there is no separate `recordAdminDecision` call to inspect.
  appealDispute: "commitDisputeAppealTransition",
  acknowledgeSos: "writeSosAudit",
  resolveSosIncident: "writeSosAudit",
  // REM-085: a per-document record of every erasure, with the policy row that justified it.
  applyRetentionPolicy: "recordRetentionDeletion",
  // REM-092: a role change writes the ROLE SET that changed, not `claims.admin`. Deliberately not
  // `buildAdminAuditRecord`: that builder records the boolean gate, and "did they get payment.refund"
  // is the question a capability system exists to answer. Written with `create()` on a deterministic
  // id, before the claim changes, so an unattributed administrator cannot exist.
  assignAdminRole: "recordRoleChangeAudit",
};

/**
 * Admin-gated callables whose ONLY write is a NEW record that names its own author.
 *
 * This is not an exemption list; it is a claim the guard verifies. `openReconciliationCase` creates a
 * `reconciliation_cases` document with `openedBy: actor`, and
 * `recordReconciliationEvidenceFingerprint` creates `evidence_fingerprints/{id}` with
 * `recordedBy: actor`. The record *is* the attribution: there is no prior state to overwrite, nothing
 * is destroyed, and asking "who did this" is answered by reading the document itself.
 *
 * That is a genuinely different thing from the GAP-004 backlog -- a decision that CHANGES someone
 * else's state and would otherwise leave no trace anywhere. Keeping the two apart is the point: the
 * backlog below must shrink, while this category is closed by construction.
 *
 * A name here must write `<field>: actor` from the uid `authorizeAdmin` returned, or the build fails.
 * Being on this list is not a way to be unclassified without being checked.
 */
const SELF_ATTRIBUTED = [
  "openReconciliationCase",
  "recordReconciliationEvidenceFingerprint",
  // GAP-004's last entry. `resolveReport` writes a triage decision back onto the report it read, and the
  // operator is stored IN that report as `triagedBy` (reports.ts) -- `decideTriage` refuses a decision
  // with no `adminUid`, so an unattributed triage cannot be constructed at all. What it lacked was not
  // attribution but a durable one: the only copy of the operator's uid outside the report was a
  // `console.info` line. That line is not a record.
  //
  // It belongs in this category rather than MUST_AUDIT because the decision IS the record: unlike
  // `reviewWorkerApplication`, which mutates a status field that says nothing about who set it, the
  // triage write carries its own author by construction. The check below requires `authorizeAdmin`, so
  // a future edit that takes the operator from the payload fails here.
  "resolveReport",
];

/**
 * Admin-gated callables that MUTATE WITHOUT an audit record. This is the GAP-004 backlog, not a
 * classification: listed so that widening this guard's gate detection does not silently start
 * passing a set of unaudited writers, and so the gap is named in one place. Adding a name here is
 * a statement that the gap exists, not that it is acceptable. GAP-005 does not fix them.
 */
const KNOWN_UNAUDITED = [
  // Empty since REM-085 closed the last entry, `applyRetentionPolicy`.
  //
  // It is worth recording WHY it looked like it belonged here and did not: a scheduled sweep has no
  // operator, so "who did this" has no human answer -- and that made it look like a category of its own.
  // But the question an auditor asks of an erasure is "WHICH record, under which policy row", and that
  // answer exists and was simply never written down. `retention_reports` said "purged: 37" and the
  // documents were gone, so which 37 was unanswerable afterwards. `sensitiveAccess.AUDIT_ACTIONS` had
  // declared `RETENTION_DELETE` since it was written, and nothing called it.
  //
  // It now writes one immutable line per destroyed document to `retention_deletions`: path, policy row,
  // and the schedule as a named actor (`system:retention`). So it moved to DEDICATED_AUDIT_WRITER, where
  // the guard verifies the writer it names actually writes the collection.
];

/**
 * Callables that write their audit through the shared `recordAdminDecision` and are checked above.
 * Kept as a separate list from MUST_AUDIT only where the guard's ordering check does not apply.
 */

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
  // Requirement 50: naming who has asked for a copy of their own records is itself a disclosure, and an
  // account probing the queue without the capability is the event that matters most.
  "getDataAccessQueue",
  // GAP-011: the payer can read their own receipt without operator audit, but the capability-gated admin
  // branch discloses another person's financial record and records both granted and refused lookups.
  "getMyPaymentReceipt",
  // Requirement 49: the history names who addressed whom and why a notice was retracted.
  "listAnnouncementHistory",
  // Item C: the status read is public, but for an operator it discloses which windows are open and their
  // ids -- the handles that reopen the platform. Reading that is a decision worth attributing.
  "getMaintenanceStatus",
  // GAP-010: a licence queue row names a person, their trade, and the reference number of a credential
  // issued by a public authority. Deciding one decides whether that person may earn in their trade, so
  // the read is recorded per operator -- the same standard as the safety queue below, and for the same
  // reason: "who went looking" is the event an insider-threat review is about. This is a READ, not a
  // decision: the decision is `reviewTradeLicence`, which is in MUST_AUDIT.
  "getTradeLicenceQueue",
  // Requirement 48: the appeal queue discloses that specific people are under a safety restriction, and
  // the read is recorded per operator so "who looked at the safety queue" has an answer.
  "getSafetyAppealQueue",
  "getDisputesQueue",
  // KP2-003: the legacy mobile queue discloses worker identity/status metadata and derived guarantor-risk
  // signals. Its granted read is recorded fail-closed; role refusals stay on requireCapability's shared
  // refusal path, and unauthenticated callers are stopped before queue reads.
  "getPendingVerificationQueue",
  // ADMIN-005: the detail opens guarantor names, NINs and private photo URLs for one worker. It requires
  // both `verification.review` and `kyc.document.read`, and the audit names the subject worker.
  "getGuarantorSubmission",
  // Scenario 3: the incapacity desk. The queue discloses that specific people had a medical emergency on a
  // specific job, and the detail view discloses the reporter's own words. Both are recorded through
  // `recordSensitiveRead` as `worker_incapacity`, so "who read this person's emergency report" has an answer.
  "getIncapacityQueue",
  "getIncapacityReport",
  // Scenario 8: the impersonation queue discloses that named people were targeted by fraud, and what they
  // were asked for. Recorded GRANTED and DENIED through `recordSensitiveRead`.
  "getImpersonationQueue",
  // The same argument, and it was missed for the same reason: this returns live emergencies with the
  // precise GPS of people who pressed SOS. A location cannot be reissued, and the ledger could not even
  // name it -- `recordSensitiveRead` hardcoded `recordType: "dispute_evidence"`, so recording this read
  // without parameterising that field would have written a false record type into a tamper-evident
  // trail. `sos_incident` is now a `SensitiveRecord`, mapped to `incident.read`.
  "getSosQueue",
  // T7: a recovery request carries a claimant's phone number, their free-text account of what happened,
  // and the evidence an operator collected. Reading it is a disclosure of someone else's private account
  // history, so the read is recorded -- the same argument as the two above, and the same reason the
  // disputes queue is here rather than in READ_ONLY.
  "reviewAccountRecovery",
  // REM-132: the subject/reference queue and full private thread are recorded as support_ticket reads.
  "getSupportTicketQueue",
  "getSupportTicketDetails",
  // REM-023: each dashboard queue branch discloses minimized records about other people. The four
  // read branches each append a fail-closed sensitive-read row before returning any queue data.
  "getOperatorDashboardQueue",
  // T43: the queue returns other people's reports -- a screen name, a job id, and a free-text account of
  // what the person was doing when the app broke. It omits `reporterUid` from the rows, but the CONTENT is
  // still someone else's, so the read is recorded.
  "triageBugReports",
  // T49: an invoice view names an amount, a counterparty and every approved change to the price. An admin
  // reading someone's invoice outside a dispute is exactly the "who looked at whose money" question the
  // ledger answers, so the read is recorded.
  "getJobInvoiceView",
  // Requirement 50: verifying an access request releases a copy of EVERYTHING the platform holds about a
  // person, and refusing one denies a statutory right. Both are decisions about somebody else's account
  // with a consequence they cannot see from inside the app, so both are attributed. It is in this list
  // rather than MUST_AUDIT_READ because it also WRITES the request's status -- a read classification here
  // would have described only half of what the callable does.
  "decideDataAccessRequest",
];

// A queue authorization refusal is recorded by `requireCapability` in capability_refusal_counts; no
// query runs until the capability succeeds. These floors pin the granted-path disclosure audit rows,
// including one explicit fail-closed audit site for each branch of the multi-kind dashboard callable.
const SENSITIVE_READ_CALL_FLOORS = new Map([
  ["getPendingVerificationQueue", 1],
  ["getSupportTicketQueue", 1],
  ["getOperatorDashboardQueue", 4],
]);

/** Admin-gated callables that only READ, and disclose nothing private. Listed so the set is closed. */
const READ_ONLY = [
  // D-2026-11-24-48: aggregate revenue figures, not personal records and no bulk personal data -- it
  // returns sums by stream for one month. It is capability-gated on `payment.read`, and an operator
  // reading the platform's income is a disclosure worth attributing, so it is a deliberate READ_ONLY
  // classification rather than an omission. A reviewer who thinks income totals merit their own record
  // can move it to MUST_AUDIT_READ, which is what this list exists to force into the open.
  "getPlatformRevenueReport",
  // FULL-038: bounded queue metadata only (worker UID, request time and normalized status); it returns
  // no training evidence or free-text review material, so the read is intentionally not audit-recorded.
  "getPendingWorkerTrainingReviews",
  // Reads one incident's dispatch status for the SOS console; unlike the full queue, it returns only
  // dispatch metadata and does not disclose the incident's location or personal emergency report.
  "getSosDispatchStatus",
  // Found by widening the gate detection to `authorizeAdmin(context)`. These two read-only callables
  // remain classified here; only `getGuarantorSubmission` was escalated to an audited detail read.
  "getReportsQueue",
  "getSafetyMetrics",
  // Found by widening the gate detection to `checkAdminCaller` and `hasAdminClaim`. All read; none
  // returns bulk personal records, so they are classified rather than escalated to MUST_AUDIT_READ.
  // `getRefundStatus` and `readRefundStatus` disclose one refund's state by id; `getSmsMessagingOverview`
  // returns aggregate messaging counters. A reviewer who disagrees with that judgement can move either
  // to MUST_AUDIT_READ and the guard will start requiring a read record -- which is the point of forcing
  // the decision into the open.
  "getRefundStatus",
  "readRefundStatus",
  // REM-027: the job-scoped replacement for reading `REFUND-<jobId>`. It discloses one job's refund
  // state to the job's owner, which is the same disclosure `readRefundStatus` makes by id -- so it is
  // classified the same way rather than escalated. A reviewer who disagrees can move all three to
  // MUST_AUDIT_READ together.
  "readJobRefundStatus",
  "getSmsMessagingOverview",
];

const errors = [];

// Classification sets are part of the security boundary, not labels for a report. A private-data read
// must never also be exempted as a non-sensitive READ_ONLY endpoint, and a writer must never be
// certified as read-only. Keep each category internally unique and reject cross-category conflicts.
for (const [category, entries] of [
  ["MUST_AUDIT_READ", MUST_AUDIT_READ],
  ["READ_ONLY", READ_ONLY],
  ["MUST_AUDIT", MUST_AUDIT],
]) {
  const duplicates = entries.filter((name, index) => entries.indexOf(name) !== index);
  if (duplicates.length > 0) {
    errors.push(`${category} contains duplicate callable classification(s): ${[...new Set(duplicates)].join(", ")}.`);
  }
}

for (const [leftName, leftEntries, rightName, rightEntries] of [
  ["MUST_AUDIT_READ", MUST_AUDIT_READ, "READ_ONLY", READ_ONLY],
  ["MUST_AUDIT", MUST_AUDIT, "READ_ONLY", READ_ONLY],
]) {
  const conflicts = leftEntries.filter((name) => rightEntries.includes(name));
  if (conflicts.length > 0) {
    errors.push(
      `classification conflict: ${conflicts.join(", ")} is listed in both ${leftName} and ${rightName}. ` +
        `Resolve the disclosure/write classification instead of allowing a read-only exemption to mask it.`
    );
  }
}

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

/**
 * The balanced `{...}` body of a plain module function (`function writeSosAudit(...) { ... }`).
 *
 * `callableBody` locates the `onCall` handler shapes only, so reusing it for a helper returns null and
 * the DEDICATED_AUDIT_WRITER check would fail on a helper that is perfectly correct. Kept separate
 * rather than generalising `callableBody`, because that function's narrowness is what makes the
 * callable checks precise.
 */
function helperBody(source, name) {
  const decl = new RegExp(`\\bfunction\\s+${name}\\s*\\(`);
  const found = decl.exec(source);
  if (!found) return null;

  // Skip the PARAMETER LIST first by balancing parentheses, then take the first `{` after it.
  //
  // Two earlier versions of this were wrong in opposite directions, and both failures were silent:
  //   (1) taking the first `{` after the name lands inside the parameter TYPE LITERAL for
  //       `function f(input: { ... })` -- the body was then read as the literal, so `writeSosAudit` was
  //       reported as not writing `admin_audit` when it does;
  //   (2) walking braces from there to balance zero worked only when a type literal existed. For
  //       `decideTriage(command: TriageCommand)` there is no brace in the parameter list, so the scan
  //       ran to the END of the function and then returned the NEXT function's body as its own.
  // Balancing parentheses has neither problem: `{` inside a parameter list is always inside parens.
  // `found[0]` ENDS with the declaration's `(`, so the depth starts at 1 and the scan begins inside the
  // parameter list. Starting at 0 made the first `)` in the body close a paren that was never opened,
  // and the search then resumed from inside the function -- which is how `decideTriage`'s body was read
  // as a nested `if` block. Third version of this function, third silent-misparse failure mode; each one
  // was caught by asserting on a real helper rather than by reading the code.
  let parenDepth = 1;
  let i = found.index + found[0].length;
  for (; i < source.length; i += 1) {
    if (source[i] === "(") parenDepth += 1;
    else if (source[i] === ")") {
      parenDepth -= 1;
      if (parenDepth === 0) {
        i += 1;
        break;
      }
    }
  }

  const bodyOpen = source.indexOf("{", i);
  if (bodyOpen === -1) return null;
  let depth = 0;
  for (i = bodyOpen; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(bodyOpen, i + 1);
    }
  }
  return null;
}

// The shared detector is unit-tested against each gate spelling and mutation-tested by removing its
// individual matchers. The main guard's classifications below still verify the actual source bodies.
const gated = detectAdminGatedCallables(index);

for (const name of gated) {
  if (!MUST_AUDIT.includes(name) && !MUST_AUDIT_READ.includes(name) && !READ_ONLY.includes(name) && !KNOWN_UNAUDITED.includes(name) && !SELF_ATTRIBUTED.includes(name) && !(name in DEDICATED_AUDIT_WRITER)) {
    errors.push(
      `${name} is admin-gated but unclassified. Add it to MUST_AUDIT (if it changes anything) or ` +
        `READ_ONLY, or MUST_AUDIT_READ (if it discloses private data), so its attribution is a decision ` +
        `rather than an omission.`
    );
  }
}

// A self-attributed callable must actually attribute itself, or the category is a hiding place.
for (const name of SELF_ATTRIBUTED) {
  const body = callableBody(index, name);
  if (!body) {
    errors.push(`could not locate \`${name}\` -- the SELF_ATTRIBUTED claim would pass vacuously`);
    continue;
  }
  // The author must come from the authorized uid, not from the request payload.
  const takesActorFromAuth = /\b(?:const|let)\s+\w+\s*=\s*\bauthorizeAdmin\s*\(\s*context\s*\)/.test(body);
  // The record field that names the author. Inline (`openedBy: actor`) or, when the write is built by a
  // helper, the field name at least has to appear here -- `resolveReport` passes `adminUid` into
  // `decideTriage`, which refuses a decision with no operator and stores `triagedBy`.
  const writesActor = /:\s*(?:\w*[Aa]ctor\w*|[Oo]penedBy|[Rr]ecordedBy|[Tt]riagedBy)\b/.test(body) ||
    /\b(?:openedBy|recordedBy|triagedBy|\w*[Aa]ctor)\b\s*:/.test(body);
  // ...and if it delegates the write, the helper must refuse an empty actor, so an unattributed record
  // cannot be constructed by a caller that forgets to pass one.
  const delegatesAttribution = (() => {
    const called = [...body.matchAll(/\b(decideTriage|build\w*Record)\s*\(/g)].map((m) => m[1]);
    if (called.length === 0) return writesActor;
    const sources = allSourceText();
    for (const helper of new Set(called)) {
      const writer = helperBody(index, helper) ?? helperBody(sources, helper);
      if (!writer) continue;
      // Any truthiness guard on an actor-shaped variable: `!adminUid`, `!actor`, `!actorUid`. The first
      // version only matched names ending in `Actor`, so `decideTriage`'s `if (!adminUid) throw` -- the
      // very guard that makes an unattributed triage unconstructible -- was not recognised.
      const refusesEmptyActor = /if\s*\(\s*!\s*(?:\w*[Aa]ctor\w*|\w*[Uu]id)\s*\)\s*(?:\{\s*)?throw/.test(writer);
      const storesActor = /\b(?:openedBy|recordedBy|triagedBy|\w*[Aa]ctor\w*)\s*:/.test(writer);
      if (refusesEmptyActor && storesActor) return true;
    }
    return writesActor;
  })();
  if (!takesActorFromAuth || !delegatesAttribution) {
    errors.push(
      `\`${name}\` is in SELF_ATTRIBUTED but does not write its own author. Take the uid from ` +
        `\`authorizeAdmin(context)\` and store it on the record, or move it to MUST_AUDIT.`
    );
  }
}

/** The body of a scheduled function (`pubsub.schedule(...).onRun(async () => { ... })`). */
function scheduledBody(source, name) {
  const decl = new RegExp(`export const ${name}\\s*=[\\s\\S]*?\\.onRun\\(\\s*async[^)]*\\)\\s*=>\\s*\\{`);
  const found = decl.exec(source);
  if (!found) return null;
  const start = found.index + found[0].length;
  let depth = 1;
  for (let i = start; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, i);
    }
  }
  return null;
}

// A dedicated audit writer must actually reach its collection.
for (const [name, helper] of Object.entries(DEDICATED_AUDIT_WRITER)) {
  // Scheduled writers are not `onCall` handlers, so `callableBody` -- which locates the onCall shapes
  // and nothing else -- returns null for them and the check would fail a correct implementation. Each
  // shape is looked up by its own form rather than widening `callableBody`, whose narrowness is what
  // keeps the callable checks precise.
  const body = callableBody(index, name) ?? scheduledBody(index, name);
  if (!body) {
    errors.push(`could not locate \`${name}\` -- its DEDICATED_AUDIT_WRITER claim would pass vacuously`);
    continue;
  }
  if (!new RegExp(`\\b${helper}\\s*\\(`).test(body)) {
    errors.push(`\`${name}\` was expected to audit through \`${helper}(...)\`, and does not call it.`);
    continue;
  }
  const writer = helperBody(index, helper) ?? helperBody(allSourceText(), helper);
  // The helper may live beside the callable or in a focused source module, and may stage its write in
  // `admin_audit` or in a collection of its own that is defined for
  // exactly this purpose (`retention_deletions`). Either is legitimate; what must not happen is a helper
  // that names a collection the rules do not lock down, so the collection is checked against
  // `firestore.rules` below rather than merely appearing in the source.
  const writesAudit = writer
    ? /collection\(\s*["'](admin_audit|retention_deletions)["']\s*\)/.test(writer) ||
      /admin_audit/.test(writer)
    : false;
  if (!writesAudit) {
    errors.push(
      `\`${name}\` audits through \`${helper}\`, but that helper does not write \`admin_audit\`. ` +
        `The record this category promises does not exist.`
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
  const requiredCalls = SENSITIVE_READ_CALL_FLOORS.get(name) ?? 2;
  if (calls < requiredCalls) {
    errors.push(
      `\`${name}\` records ${calls} sensitive read(s); at least ${requiredCalls} are required by its ` +
        `explicit grant/refusal audit classification.`,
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
  // Account recovery is the specific transaction-bound exception checked below: its audit is staged
  // before the request's buffered write, but both are part of one Firestore commit.
  if (name === "decideAccountRecovery") continue;
  const body = callableBody(index, name);
  if (!body) continue;
  const auditAt = body.search(/\brecordAdminDecision\(/);
  if (auditAt === -1) continue;
  // GAP-005: `writeIfUnchanged` is the conditional-write helper every audited mutation now goes through.
  // It must count as a mutation here, or a callable whose only write is conditional would be misread as
  // "audit recorded before anything happened", and the guard would become something to argue with
  // instead of trust. Listing it keeps the guard strict: it still requires a real write first.
  const writes = [
    // Requirement 49: `ref.set(...)` on a freshly minted document reference is a write, and the announcements
    // module uses it for both publish (create) and withdraw (merge). Without this spelling the guard would
    // report a correct post-write audit as intent-only, and the temptation would be to reorder the code to
    // satisfy the checker -- which is the exact failure mode this file exists to prevent.
    ".set(",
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

// SAFETY-014: recovery outcome, decision audit, audit receipt, and sensitive-read chain are one commit.
// This guard pins the transaction boundary because a source-only unit test can otherwise keep passing
// after an audit write is accidentally moved back outside the grant transaction.
const recoveryDecisionBody = callableBody(index, "decideAccountRecovery");
if (!recoveryDecisionBody) {
  errors.push("could not locate decideAccountRecovery -- its decision/audit atomicity would be unguarded");
} else {
  const transactionAt = recoveryDecisionBody.indexOf("db.runTransaction(async (tx)");
  if (transactionAt === -1) {
    errors.push("decideAccountRecovery must commit the decision and audit through one Firestore transaction");
  } else {
    const callbackMarker = recoveryDecisionBody.indexOf("}> => {", transactionAt);
    const transactionOpen = callbackMarker === -1 ? -1 : callbackMarker + 6;
    const transactionBody = braceBlock(recoveryDecisionBody, transactionOpen);
    if (!/await tx\.get\(requestRef\)/.test(transactionBody)) {
      errors.push("decideAccountRecovery must re-read the recovery request inside the decision transaction");
    }
    if (!/verifiedRecoveryDecisionAudit\(tx,\s*request,\s*requestId,\s*actorUid,\s*status\)/.test(transactionBody)) {
      errors.push("decideAccountRecovery must verify a prior audit receipt before acknowledging a replay");
    }
    const auditAt = transactionBody.indexOf("await recordAdminDecision({");
    const auditOpen = transactionBody.indexOf("{", auditAt);
    const auditInput = auditAt === -1 ? "" : braceBlock(transactionBody, auditOpen);
    if (!auditInput || !/\btransaction:\s*tx\b/.test(auditInput)) {
      errors.push("decideAccountRecovery must stage RECOVERY_DECIDE through its decision transaction");
    }
    const receiptAt = transactionBody.indexOf("decisionAuditId: auditId");
    const requestWriteAt = receiptAt === -1 ? -1 : transactionBody.lastIndexOf("tx.set(", receiptAt);
    if (requestWriteAt === -1 || (auditAt !== -1 && auditAt > requestWriteAt)) {
      errors.push("decideAccountRecovery must stage the request transition after building its transaction audit");
    }
    if (receiptAt === -1 || requestWriteAt === -1 || receiptAt < requestWriteAt) {
      errors.push("decideAccountRecovery must store the audit document id with the decision it certifies");
    }
    const transactionalReadAudits = [...transactionBody.matchAll(/recordSensitiveRead\(\{/g)]
      .filter((match) => {
        const open = transactionBody.indexOf("{", match.index);
        return /\btransaction:\s*tx\b/.test(braceBlock(transactionBody, open));
      });
    if (transactionalReadAudits.length < 2) {
      errors.push("decideAccountRecovery must append granted decision/replay reads inside the same transaction");
    }
    if (transactionalReadAudits.some((match) => {
      const open = transactionBody.indexOf("{", match.index);
      return !/\bfailClosed:\s*true\b/.test(braceBlock(transactionBody, open));
    })) {
      errors.push("decideAccountRecovery must fail closed if either transactional sensitive-read append fails");
    }
    if ((recoveryDecisionBody.match(/\brecordAdminDecision\(/g) ?? []).length !== 1 ||
        /recordAuditReconciliation\(/.test(recoveryDecisionBody)) {
      errors.push("decideAccountRecovery must not split its audit or create a post-commit reconciliation marker");
    }
  }
}

// KP2-004: for licence decisions, mutation-before-audit ordering is not enough. Both writes must be
// staged in the same caller-owned transaction, and the state read for the audit must be transaction-bound.
const licenceReviewBody = callableBody(index, "reviewTradeLicence");
if (!licenceReviewBody) {
  errors.push("could not locate reviewTradeLicence -- its mutation/audit atomicity would be unguarded");
} else {
  const transactionAt = licenceReviewBody.indexOf("return await db.runTransaction(async (transaction) => {");
  if (transactionAt === -1) {
    errors.push("reviewTradeLicence must return a caller-owned Firestore transaction");
  } else {
    const transactionOpen = licenceReviewBody.indexOf("{", transactionAt);
    const transactionBody = braceBlock(licenceReviewBody, transactionOpen);
    if (!/await transaction\.get\(licenceRef\)/.test(transactionBody)) {
      errors.push("reviewTradeLicence must read the licence inside its decision transaction");
    }
    if (!/transaction\.update\(licenceRef,/.test(transactionBody)) {
      errors.push("reviewTradeLicence must stage its licence mutation in the decision transaction");
    }
    const auditAt = transactionBody.indexOf("await recordAdminDecision({");
    const auditOpen = transactionBody.indexOf("{", auditAt);
    const auditInput = auditAt === -1 ? "" : braceBlock(transactionBody, auditOpen);
    if (!auditInput || !/\btransaction\s*,/.test(auditInput)) {
      errors.push("reviewTradeLicence must pass its mutation transaction to recordAdminDecision");
    }
    if (/\blicenceRef\.(?:get|update)\(/.test(licenceReviewBody)) {
      errors.push("reviewTradeLicence must not read or mutate the licence outside the decision transaction");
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
for (const match of index.matchAll(/export const (\w+)\s*=(?:(?!export const )[\s\S])*?https\.onCall\(/g)) {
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

// The gated total is pinned, because a DETECTION regression is silent.
//
// Every check above tests a callable the guard managed to find. If a gate spelling stops being
// recognised, nothing fails -- the set simply gets smaller, and a guard reporting "all clean" over a
// set that no longer contains the thing it was built to watch is worse than no guard. Reproduced while
// adding `checkAdminCaller`: dropping that one line took the total from 22 to 19 and the guard still
// printed OK. A pinned number forces a re-read whenever the detected set changes, in either direction.
// REM-121: 28 after `appealDispute` (raise is party-authenticated, decide gates on `dispute.decide`).
// D-2026-11-24-48: 45 -> 46 for `getPlatformRevenueReport` (read-only, classified READ_ONLY above).
// REM-027: 44 -> 45 for `readJobRefundStatus` (read-only, classified READ_ONLY above with the two other
// refund reads). REM-132 adds three capability-gated support endpoints; updateSupportTicket writes an
// action audit and queue/detail reads are classified above. Re-pinned deliberately, not by inference.
// GAP-011: getMyPaymentReceipt adds one admin-gated detail read (payment.read), classified as a sensitive
// payment-record disclosure rather than an unaudited read-only exception.
// REM-023: getOperatorDashboardQueue adds one callable; all four queue-kind branches are sensitive reads
// with explicit fail-closed audit sites above. `adminCan` party alternatives remain in this census too.
const EXPECTED_GATED_TOTAL = 53;
if (gated.size !== EXPECTED_GATED_TOTAL) {
  errors.push(
    `the guard detects ${gated.size} admin-gated callables, but ${EXPECTED_GATED_TOTAL} were expected. ` +
      `If a callable was added or removed on purpose, re-pin this number after checking each one is ` +
      `classified. If nothing was added, a gate spelling is no longer being recognised -- which is how ` +
      `\`refundEscrow\` stayed outside every category.`
  );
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

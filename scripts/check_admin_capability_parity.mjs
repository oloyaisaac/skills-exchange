/**
 * GAP-006: the capability the Android console gates an action on must be the capability the SERVER
 * enforces for the callable that action invokes.
 *
 * Two live defects came from this exact mismatch, both found by reading the code rather than by any test:
 *
 *   1. `AdminDisputeArbitrationSheet` gated on nothing at all, so a `support_officer` was offered a
 *      decision form for `dispute.decide`.
 *   2. `MainScreen` passed `canReadSafetyIncidents` (`incident.read`) for the SOS **acknowledge** flag,
 *      while `acknowledgeSos` enforces `incident.investigate`. A `safety_officer` holds the former and
 *      not the latter, so the desk offered a working Acknowledge button the server refuses -- on an
 *      emergency screen, where the operator then believes the raiser has been told and nobody is coming.
 *
 * The two names differ by one word, which is why reading the sheet was not enough. This check reads BOTH
 * sides: the callable's `requireCapability` argument out of `functions/src/index.ts`, and the capability
 * the screen passes for that action out of `MainScreen.kt`.
 *
 * It is a source-shape check. It cannot prove the UI branch is correct at runtime; it CAN prove the two
 * halves name the same capability, which is the thing that was wrong twice.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const backend = readFileSync(join(ROOT, "functions/src/index.ts"), "utf8");
const screen = readFileSync(join(ROOT, "app/src/main/java/com/example/ui/screens/MainScreen.kt"), "utf8");

/** Every capability `fn` enforces, read from its body with brace matching. */
function capabilitiesOf(fn) {
  const head = new RegExp(`export const ${fn} = functions`);
  const match = head.exec(backend);
  if (!match) return null;
  const open = backend.indexOf("{", match.index + match[0].length);
  // `onCall(async (data, context) => {` -- find the arrow body, then brace-match it.
  let depth = 0;
  let end = -1;
  for (let i = open; i < backend.length; i += 1) {
    if (backend[i] === "{") depth += 1;
    else if (backend[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const body = backend.slice(match.index, end);
  return [...body.matchAll(/requireCapability\(context,\s*"([\w.]+)"\)/g)].map((m) => m[1]);
}

/**
 * The wire name of the capability the screen passes for `flagName`.
 *
 * `canAcknowledgeIncidents = canInvestigateIncidents` and
 * `canReviewVerification = adminAccess.let { ... INCIDENT_READ) }` are both forms, so this resolves a
 * flag through a chain of aliases down to an `AdminCapability.<NAME>` reference.
 */
const KOTLIN_TO_WIRE = {
  USER_READ: "user.read",
  USER_SUSPEND: "user.suspend",
  VERIFICATION_REVIEW: "verification.review",
  VERIFICATION_LICENCE: "verification.licence",
  KYC_DOCUMENT_READ: "kyc.document.read",
  JOB_MONITOR: "job.monitor",
  DISPUTE_READ: "dispute.read",
  DISPUTE_DECIDE: "dispute.decide",
  PAYMENT_READ: "payment.read",
  PAYMENT_REFUND: "payment.refund",
  COMMISSION_MANAGE: "commission.manage",
  INCIDENT_READ: "incident.read",
  INCIDENT_INVESTIGATE: "incident.investigate",
  EVIDENCE_READ: "evidence.read",
  MESSAGE_READ: "message.read",
  REVIEW_MODERATE: "review.moderate",
  APPEAL_DECIDE: "appeal.decide",
  PRIVACY_REQUEST_READ: "privacy.request.read",
  RETENTION_MANAGE: "retention.manage",
  AUDIT_READ: "audit.read",
  AUDIT_RECONCILE: "audit.reconcile",
  ROLE_ASSIGN: "role.assign",
  RECOVERY_REVIEW: "recovery.review",
  RECOVERY_DECIDE: "recovery.decide",
  BUG_TRIAGE: "bug.triage",
  ANNOUNCEMENT_PUBLISH: "announcement.publish",
  PLATFORM_MAINTENANCE: "platform.maintenance",
};

function wireForFlag(flag, seen = new Set()) {
  if (seen.has(flag)) return null;
  seen.add(flag);
  const literal = new RegExp(`val ${flag} = ([A-Za-z_]+)\\s*$`, "m").exec(screen);
  if (literal) return wireForFlag(literal[1], seen);
  const expr = new RegExp(`val ${flag} =[\\s\\S]{0,240}?AdminCapability\\.([A-Z_]+)`, "m").exec(screen);
  if (expr) return KOTLIN_TO_WIRE[expr[1]] ?? null;
  const branch = new RegExp(`${flag} = ([A-Za-z_]+),`, "m").exec(screen);
  if (branch) return wireForFlag(branch[1], seen);
  return null;
}

/**
 * The pairs that matter: the sheet flag, and the callable it activates.
 *
 * Kept as an explicit list rather than inferred, because "which callable does this button call" is a
 * product decision that moves when a screen changes -- and a list that has to be edited deliberately is
 * how the reviewer notices a screen grew an action nobody mapped.
 */
const PAIRS = [
  ["canReviewVerification", "getPendingVerificationQueue"],
  ["canReviewVerification", "reviewWorkerApplication"],
  ["canInvestigateIncidents", "resolveSosIncident"],
  ["canAcknowledgeIncidents", "acknowledgeSos"],
  ["canReadDisputes", "getDisputesQueue"],
  ["canDecideDisputes", "resolveDispute"],
  // GAP-010: the licence desk. `verification.licence` is a distinct grant from `verification.review`,
  // and a mismatch here would offer the desk to an officer the server refuses -- the exact defect
  // this check was written for, twice.
  ["canReviewLicences", "getTradeLicenceQueue"],
  ["canReviewLicences", "reviewTradeLicence"],
];

const problems = [];
for (const [flag, fn] of PAIRS) {
  const serverCaps = capabilitiesOf(fn);
  if (!serverCaps || serverCaps.length === 0) {
    problems.push(`${fn}: no requireCapability found, so the pairing cannot be checked -- add it or remove the pair`);
    continue;
  }
  const clientCap = wireForFlag(flag);
  if (!clientCap) {
    problems.push(`${flag}: could not resolve to a capability; the screen must gate on an AdminCapability`);
    continue;
  }
  if (!serverCaps.includes(clientCap)) {
    problems.push(
      `${flag} gates on '${clientCap}' but ${fn} enforces ${serverCaps.map((c) => `'${c}'`).join(" + ")} -- ` +
        `the console would offer a control the server refuses`
    );
  }
}

if (problems.length > 0) {
  console.error("check_admin_capability_parity: FAILED");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error(
    "\nTwo live defects came from this: a dispute sheet with no gate, and an SOS Acknowledge button " +
      "gated on incident.read while the server wants incident.investigate. On an emergency desk that " +
      "means the operator believes the raiser has been told. The names differ by one word; read both sides."
  );
  process.exit(1);
}

console.log(
  `check_admin_capability_parity: OK (${PAIRS.length} action(s): the console's flag and the server's requirement name the same capability)`
);

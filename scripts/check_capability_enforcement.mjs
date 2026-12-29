#!/usr/bin/env node
/**
 * REM-093: the capability matrix must be enforced at least as widely as this repo claims.
 *
 * `docs/TRUST_SAFETY_GAP_MATRIX.md` row 2 says, in as many words, that `requireCapability` is enforced
 * at N callable gates for M of the currently declared capabilities, and that the rest of the admin surface still
 * authorises on the flat `admin: true` claim. That sentence was true when it was written and nothing
 * kept it true: every one of these numbers is a property of `functions/src/index.ts`, and the next
 * callable added the old way would quietly re-widen the gap while the document kept claiming the
 * narrower one.
 *
 * The guard does not try to decide which capability a callable SHOULD take -- that is the deliberate
 * per-callable judgement the matrix describes. It enforces the properties that are objective:
 *
 *   1. the capability set of every gated callable is exactly the pinned set (a removed gate is a
 *      regression; a new gate must be recorded here and in the matrix);
 *   2. every capability any callable requires is a real member of `ADMIN_CAPABILITIES` -- a typo there
 *      refuses every caller at runtime, which looks exactly like a correctly-narrowed role;
 *   3. the count of admin callables still on the flat claim is exactly the pinned number, so the
 *      document's "the remaining N" cannot drift;
 *   4. callables where an administrator is only ONE of several admitted parties are recorded, so they
 *      are not counted as an un-gated admin surface (see PINNED_PARTY_SCOPED);
 *   5. the measured numbers in the document match what is counted here.
 *
 * Run: `node scripts/check_capability_enforcement.mjs [--selftest]`
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = join(root, "functions", "src", "index.ts");
const ROLES = join(root, "functions", "src", "adminRoles.ts");
const MATRIX = join(root, "docs", "TRUST_SAFETY_GAP_MATRIX.md");

/**
 * Callables gated on capabilities, pinned as the SET of capabilities each one requires.
 *
 * The pairing is the point: `acknowledgeSos` taking `incident.read` instead of `incident.investigate`
 * would still satisfy "it is gated", and would let a capability that means "may look" clear an
 * emergency.
 *
 * A list, not a single value, because one callable can need different capabilities for different
 * operations. `setWorkerActivationStatus` activates (an approval: `verification.review`) or suspends
 * (a safety hold: `user.suspend`); collapsing that to one capability would either hand the
 * verification officer the power to suspend anyone or stop them admitting a worker at all. An earlier
 * version of this guard read only the FIRST gate in a body, so adding that split changed nothing here
 * and the guard passed while the matrix was wrong -- which is why the whole set is compared both ways.
 */
const PINNED_GATES = {
  // REM-092 / REM-093 / REM-094
  assignAdminRole: ["role.assign"],
  resolveDispute: ["dispute.decide"],
  // REM-121: the `decide` action. The `raise` action is party-authenticated and deliberately ungated — a
  // resident appealing a resolution must not need an operator capability.
  appealDispute: ["dispute.decide"],
  refundEscrow: ["payment.refund"],
  // Requirement 48: deciding an appeal against a safety restriction. `incident.investigate` rather than
  // `user.suspend`, because reviewing a decision is investigating it -- and because the capability that
  // FREEZES an account should not also be the one that clears the freeze.
  // SAFETY-013: was "incident.investigate". The grant matrix gives `appeal.decide` to
  // `dispute_investigator` and withholds it from `safety_officer`; authorizing a decision on the
  // investigation capability let a safety officer decide an appeal reserved to an investigator.
  decideSafetyAppeal: ["appeal.decide"],
  getSafetyAppealQueue: ["incident.investigate"],
  getDataAccessQueue: ["privacy.request.read"],
  // REM-132: both queue/detail reads disclose private customer messages and the update mutates a case.
  getSupportTicketQueue: ["support.ticket.manage"],
  getSupportTicketDetails: ["support.ticket.manage"],
  updateSupportTicket: ["support.ticket.manage"],
  publishAnnouncement: ["announcement.publish"],
  withdrawAnnouncement: ["announcement.publish"],
  listAnnouncementHistory: ["announcement.publish"],
  enterMaintenanceMode: ["platform.maintenance"],
  exitMaintenanceMode: ["platform.maintenance"],
  getMaintenanceStatus: ["platform.maintenance"],
  getSosQueue: ["incident.read"],
  // Scenario 3: the incapacity desk. Both sit behind `incident.read`, the capability that already governs
  // a live SOS -- an officer trusted with one emergency is trusted with the other, and giving this queue a
  // separate capability would mean the person who answers the SOS cannot see the collapse reported after it.
  getIncapacityQueue: ["incident.read"],
  // Scenario 8: the fraud queue. Same capability as the other emergency desks; a report where money has
  // already moved is the most urgent row in any of them.
  getImpersonationQueue: ["incident.read"],
  getIncapacityReport: ["incident.read"],
  // T7: account recovery review. Gated on `recovery.review` -- held by support, who collect the
  // evidence -- while `recovery.decide` goes to safety, so the second approver is a different person.
  reviewAccountRecovery: ["recovery.review"],
  // SAFETY-014: the writer, distinct from the reader above. `recovery.decide` was declared in the grant
  // matrix and enforced at ZERO call sites until this callable existed -- the matrix described a
  // two-person recovery that no code performed.
  decideAccountRecovery: ["recovery.decide"],
  // T43: the defect queue. A separate capability from  because a bug report is about the
  // platform, not an account.
  triageBugReports: ["bug.triage"],
  // Requirement 50: `privacy.request.read` was granted to `support_officer` and gated NO callable, so it
  // looked like a control while doing nothing. Deciding an access request is what it now covers.
  decideDataAccessRequest: ["privacy.request.read"],
  // T49: the invoice view. Party-scoped for the two parties; an admin falls back to `user.read`.
  getJobInvoiceView: ["user.read"],
  getSafetyMetrics: ["incident.read"],
  acknowledgeSos: ["incident.investigate"],
  resolveSosIncident: ["incident.investigate"],
  setWorkerActivationStatus: ["user.suspend", "verification.review"],
  // REM-096: the verification, safety-desk, dispute and moderation surfaces.
  reviewWorkerApplication: ["verification.review"],
  // GAP-010: the role matrix already had `verification.licence` before the feature that uses it
  // existed. Deciding a licence is a verification decision, and someone who may triage bugs has no
  // business making it.
  reviewTradeLicence: ["verification.licence"],
  // The queue that makes reviewTradeLicence reachable. Same capability as the decision it feeds: an
  // operator who may see the worklist may decide from it, and one who may not cannot enumerate who
  // holds which licence.
  getTradeLicenceQueue: ["verification.licence"],
  getPendingVerificationQueue: ["verification.review"],
  // FULL-038: training review is a verification decision; queue inspection and the limited correction
  // decision use the same least-privilege capability.
  getPendingWorkerTrainingReviews: ["verification.review"],
  reviewWorkerTraining: ["verification.review"],
  reviewGuarantorSubmission: ["verification.review"],
  getGuarantorSubmission: ["verification.review", "kyc.document.read"],
  getDisputesQueue: ["dispute.read"],
  getReportsQueue: ["incident.read"],
  resolveReport: ["incident.investigate"],
  decideReviewReport: ["review.moderate"],
  // INT-012: rectification of identity and payout fields. Gated on the suspension capability because
  // it is the same trust level -- deciding whether an account's own claims about itself are true.
  decideDataCorrection: ["user.suspend"],
  getSmsMessagingOverview: ["audit.read"],
  // D-2026-11-24-48: platform revenue by stream. Gated on `payment.read` -- the same capability that
  // admits the refund lookup -- because income totals are payment data and an operator who cannot read
  // payments should not read what the platform earned from them.
  getPlatformRevenueReport: ["payment.read"],
  // REM-097: writing audit evidence, which `audit.read` must not imply.
  openReconciliationCase: ["audit.reconcile"],
  recordReconciliationEvidenceFingerprint: ["audit.reconcile"],
  completeAuditReconciliation: ["audit.reconcile"],
};

/** Admin callables still authorising on the flat claim. Pinned so the remaining gap is a number. */
const PINNED_FLAT_GATED_COUNT = 0;

/**
 * Callables where an admin claim is one of SEVERAL ways through the gate — recorded, not guessed.
 *
 * These are NOT admin surfaces, and gating them on a capability would be a regression.
 * `getRefundStatus` and `readRefundStatus` admit the administrator, the resident who requested the
 * refund, OR the job's owner; `getMyPaymentReceipt` admits its payer or a payment.read administrator;
 * `getSosDispatchStatus` admits the reporter, the assigned provider, OR an administrator. Each exists so
 * a party can check their own record.
 *
 * The first version of this guard tried to recognise the shape with a regex and got it wrong twice:
 * `readRefundStatus` matched because its admin test is inline, but `getRefundStatus` assigns
 * `const isAdmin = hasAdminClaim(...)` first and compares that local, and `getSosDispatchStatus` puts
 * `isAdmin(context)` last among the operands. A shape classifier that misses is not conservative: it
 * reports an un-gated admin surface, and the obvious fix for that report locks a resident out of their
 * own refund. So the set is pinned by name, and each entry is checked to still look party-scoped (an
 * admin test AND a caller-uid comparison) so an entry cannot rot into a claim about code that is gone.
 */
const PINNED_PARTY_SCOPED = {
  getRefundStatus: "administrator, the requester, or the job owner",
  readRefundStatus: "administrator, the requester, or the job owner",
  // REM-027: the job-scoped replacement for guessing `REFUND-<jobId>`. Same party scope, and it is
  // read-only by construction -- it never calls the provider and never writes.
  readJobRefundStatus: "administrator or the job owner",
  getMyPaymentReceipt: "the receipt payer or an administrator with payment.read",
  getSosDispatchStatus: "the reporter, the assigned provider, or an administrator",
};

const FLAT_GATE = /(isAdmin|authorizeAdmin)\s*\(\s*context\s*\)|checkAdminCaller\s*\(|hasAdminClaim\s*\(\s*context|adminCan\s*\(\s*context\s*,\s*"[a-z.]+"|actorCan\s*\([^)]*"[a-z.]+"/;

/**
 * What makes a pinned callable still party-scoped: the admin test is a DISJUNCT, not the whole gate.
 *
 * The first version of this check only asked "is there a caller-uid comparison anywhere in the body".
 * Probe: `getRefundStatus` was rewritten to `allowed = hasAdminClaim(...)` with the requesting resident
 * removed from the disjunction — a resident locked out of their own refund — and the check passed,
 * because the job-owner fallback further down still compared the caller's uid. A check that a broken
 * gate satisfies is worse than no check: it certifies the thing it was written to prevent.
 *
 * So the admin test itself must sit in a disjunction, which is the literal shape of "an administrator,
 * OR the party". That is stricter, and it is still only a shape test -- `test/callables` carries the
 * behavioural proof that a requester can read their own refund and a stranger cannot.
 */
const PARTY_ADMIN_TEST = String.raw`(?:\bisAdmin\b|hasAdminClaim\s*\(|adminCan\s*\(\s*context\s*,\s*"[a-z.]+"|actorCan\s*\([^)]*"[a-z.]+")`;
const PARTY_DISJUNCTION = new RegExp(
  `${PARTY_ADMIN_TEST}[^;]{0,120}\\|\\||\\|\\|[^;]{0,120}${PARTY_ADMIN_TEST}`
);

/**
 * A capability-scoped admin test may be direct (`actorCan(token, "payment.read", fallbackUid)`) or use
 * `adminCan(context, "payment.read")`. The wrapper requires the full caller/MFA check before applying
 * the role capability; a party path remains an independent disjunct.
 *
 * Both forms are recognized as admin alternatives in a party-scoped disjunction. The ordinary party
 * path must remain intact, preserving the shape these pins protect: "an administrator, OR the party".
 *
 * This pattern was added when refund and SOS party-scoped reads were narrowed from flat claim checks.
 * It recognizes direct and wrapped capability tests so the pins cannot disappear during refactoring.
 */
const CAPABILITY_SCOPED_ADMIN_TEST = /(?:adminCan\s*\(\s*context\s*,\s*"[a-z.]+"|actorCan\s*\([^)]*"[a-z.]+")/;

/** The body of one `export const name = ... https.onCall(...)` declaration. */
function callableBody(source, name) {
  const at = source.indexOf(`export const ${name} `);
  if (at === -1) return null;
  const open = source.indexOf("{", source.indexOf("https.onCall(", at));
  if (open === -1) return null;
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

/** Every callable name in index.ts. Bounded at the next `export const`, as the sibling guards are. */
function callableNames(source) {
  return [...source.matchAll(/export const (\w+)\s*=(?:(?!export const )[\s\S])*?https\.onCall\(/g)].map((m) => m[1]);
}

/**
 * Measure the file. Shaped so `--selftest` can run it over synthetic sources instead of the real one.
 */
export function measure(index) {
  const gates = new Map(); // callable -> [capability]
  const flat = [];
  for (const name of callableNames(index)) {
    const body = callableBody(index, name);
    if (!body) continue;
    // Every capability the callable requires, in source order. Literal strings only: a computed
    // capability is one this guard cannot read, and reporting it as un-gated is the safe direction.
    const found = [...body.matchAll(/\brequireCapability\s*\(\s*context\s*,\s*"([a-z.]+)"\s*\)/g)].map((m) => m[1]);
    if (found.length > 0) {
      gates.set(name, found);
    } else if (FLAT_GATE.test(body) && !(name in PINNED_PARTY_SCOPED)) {
      flat.push(name);
    }
  }
  return { gates, flat };
}

/** Capabilities declared in `ADMIN_CAPABILITIES`, read from the module that owns them. */
function declaredCapabilities(source) {
  const at = source.indexOf("export const ADMIN_CAPABILITIES");
  if (at === -1) return [];
  const open = source.indexOf("[", at);
  const close = source.indexOf("]", open);
  if (open === -1 || close === -1) return [];
  return [...source.slice(open, close).matchAll(/"([a-z.]+)"/g)].map((m) => m[1]);
}

function compare(pinned, measured, errors) {
  for (const [name, capabilities] of Object.entries(pinned)) {
    const expected = [...capabilities].sort().join(", ");
    if (!measured.has(name)) {
      errors.push(
        `\`${name}\` is pinned as capability-gated on "${expected}" but no ` +
          `requireCapability(context, "...") call was found in its body. A capability gate that is ` +
          `removed during a refactor is invisible at runtime -- the callable keeps working, for ` +
          `everyone.`
      );
      continue;
    }
    const actual = [...measured.get(name)].sort().join(", ");
    if (actual !== expected) {
      errors.push(
        `\`${name}\` is gated on "${actual}" but the matrix and this guard record "${expected}". ` +
          `The pairing is a decision, not a rename: check the grant matrix before changing it. A ` +
          `missing capability here is a branch that kept a weaker gate -- removing the gate from the ` +
          `suspend path of \`setWorkerActivationStatus\`, for instance, leaves it working for an actor ` +
          `who may only approve paperwork.`
      );
    }
  }
  for (const name of measured.keys()) {
    if (!(name in pinned)) {
      const actual = [...measured.get(name)].sort().join(", ");
      errors.push(
        `\`${name}\` is capability-gated on "${actual}" and is not recorded here. ` +
          `Add it, then update row 2 of docs/TRUST_SAFETY_GAP_MATRIX.md so the measured coverage ` +
          `(callables and distinct capabilities) matches.`
      );
    }
  }
}

function selftest() {
  const errors = [];
  const fail = (label, condition) => {
    if (!condition) errors.push(`selftest: ${label}`);
  };
  const wrap = (name, body) =>
    `export const ${name} = functions.runWith(callable()).https.onCall(async (d, context) => {\n${body}\n});\n`;

  // A gate at the top of the body is seen, with its capability.
  {
    const { gates } = measure(wrap("ok_gated", '  requireCapability(context, "incident.read");\n  authorizeAdmin(context);'));
    fail("a top-level gate must be found", [...(gates.get("ok_gated") ?? [])].join(",") === "incident.read");
  }

  // Two gates in one body are BOTH found. This is the case that let REM-094 through: an earlier
  // version read only the first and reported the split as no change at all.
  {
    const source = wrap(
      "split_gated",
      '  if (flag) {\n    requireCapability(context, "verification.review");\n  } else {\n    requireCapability(context, "user.suspend");\n  }'
    );
    const { gates } = measure(source);
    const split = [...(gates.get("split_gated") ?? [])].sort().join(",");
    fail(
      "both branches of a split gate must be found",
      split === "user.suspend,verification.review"
    );
  }

  // A gate anywhere in the body is found. This scan does NOT claim to order the gate against the
  // writes -- ordering is proven per-callable by the fail-before probes in the callable tests, which
  // assert a refused caller leaves no write. Pinning the limitation keeps a reader from trusting this
  // guard for more than it does.
  {
    const source = wrap("late_gated", '  await db.collection("x").doc("1").update({ a: 1 });\n  requireCapability(context, "incident.read");');
    const { gates } = measure(source);
    fail("the scan finds a gate anywhere in the body (ordering is proven by tests, not here)", [...(gates.get("late_gated") ?? [])].join(",") === "incident.read");
  }

  // A flat-gated admin callable is counted as flat, not as gated.
  {
    const source = wrap("still_flat", "  const caller = checkAdminCaller(context);");
    const { gates, flat } = measure(source);
    fail("a flat-gated callable must not be counted as capability-gated", !gates.has("still_flat"));
    fail("a flat-gated callable must be counted as flat", flat.includes("still_flat"));
  }

  // A party-scoped callable (auth, but no admin gate) is neither: this is `getSosDispatchStatus`.
  {
    const source = wrap("party_scoped", "  const uid = context.auth?.uid;\n  if (!uid) throw new Error();");
    const { gates, flat } = measure(source);
    fail("a party-scoped callable must not be counted as gated", !gates.has("party_scoped"));
    fail("a party-scoped callable must not be counted as flat-admin", !flat.includes("party_scoped"));
  }

  // A capability-scoped PARTY callable: the admin branch is narrower than the flat claim, and the party
  // branches still admit the requester. This is `readRefundStatus` after item I of the milestone.
  {
    const source = wrap(
      "cap_party",
      "  let allowed =\n" +
        '    actorCan(context.auth.token, "payment.read", adminUidOrUndefined(context)) ||\n' +
        '    String(refund.requestedBy || "") === callerUid;'
    );
    const { flat } = measure(source);
    fail(
      "a capability-scoped admin test must be recognised as an admin test (so the pin can check its shape)",
      FLAT_GATE.test(source)
    );
    fail(
      "its admin test must read as part of a disjunction, not as the whole gate",
      PARTY_DISJUNCTION.test(source)
    );
    // It is an admin surface by this guard's measure only if it is NOT pinned party-scoped; the pin is
    // what suppresses the flat count, so an UNPINNED callable of this shape must still be reported.
    fail("an unpinned capability-scoped party callable must be reported as flat", flat.includes("cap_party"));
  }

  // The shared `adminCan` wrapper is a full-check, capability-scoped alternative, not a party-path gate.
  {
    const source = wrap(
      "admin_can_party",
      '  const allowed = adminCan(context, "payment.read") ||\n' +
        '    String(refund.requestedBy || "") === callerUid;'
    );
    const { flat } = measure(source);
    fail("adminCan must be recognized as an admin test", FLAT_GATE.test(source));
    fail("adminCan must be treated as capability-scoped", CAPABILITY_SCOPED_ADMIN_TEST.test(source));
    fail("adminCan must remain part of the party disjunction", PARTY_DISJUNCTION.test(source));
    fail("an unpinned adminCan party callable must be reported", flat.includes("admin_can_party"));
  }

  // The regression the widening must not introduce: a capability-scoped test with NO party disjunct is
  // an admin surface, and must not be mistaken for a party-scoped one.
  {
    const source = wrap(
      "cap_admin_only",
      '  const allowed = actorCan(context.auth.token, "payment.read", adminUidOrUndefined(context));'
    );
    fail(
      "a capability-scoped test alone is not a party disjunction",
      !PARTY_DISJUNCTION.test(source)
    );
  }

  // An unbounded regex must not attribute one callable's gate to the next one.
  {
    const source = wrap("first_gated", '  requireCapability(context, "audit.read");') + wrap("second_open", "  return 1;");
    const { gates } = measure(source);
    fail("a gate must not leak into the following callable", !gates.has("second_open"));
    fail("the gated callable itself must still be seen", [...(gates.get("first_gated") ?? [])].join(",") === "audit.read");
  }

  if (errors.length > 0) {
    console.error("check_capability_enforcement --selftest FAILED");
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  console.log("check_capability_enforcement --selftest OK (7 cases)");
}

/**
 * Run only when executed, not when imported.
 *
 * Without this, importing `measure` from a probe or another guard runs the full check and can exit the
 * process -- the function under test would be unreachable from outside this file.
 */
const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (invokedDirectly && process.argv.includes("--selftest")) {
  selftest();
} else if (invokedDirectly) {
  const index = readFileSync(INDEX, "utf8");
  const errors = [];
  const { gates, flat } = measure(index);

  compare(PINNED_GATES, gates, errors);

  if (flat.length !== PINNED_FLAT_GATED_COUNT) {
    errors.push(
      `expected ${PINNED_FLAT_GATED_COUNT} admin callables still on the flat \`admin\` claim, found ` +
        `${flat.length}: ${flat.sort().join(", ")}. If you gated one, update PINNED_GATES here and the ` +
        `measured figures in row 2 of docs/TRUST_SAFETY_GAP_MATRIX.md. If you added one, it is a new ` +
        `flat-gated admin surface -- gate it or justify it.`
    );
  }

  // A pinned party-scoped entry must still be party-scoped. If it stopped admitting anyone but an
  // administrator it IS an admin surface and belongs in the count; if it disappeared, the pin is a
  // claim about code that no longer exists.
  for (const [name, description] of Object.entries(PINNED_PARTY_SCOPED)) {
    const body = callableBody(index, name);
    if (!body) {
      errors.push(`\`${name}\` is pinned as party-scoped (${description}) but no longer exists.`);
      continue;
    }
    if (!PARTY_DISJUNCTION.test(body)) {
      errors.push(
        `\`${name}\` is pinned as party-scoped (${description}) but its admin test is no longer part ` +
          `of a disjunction, so it may now admit administrators only. If so it is an admin surface and ` +
          `must be gated and counted; if not, the pattern is failing to see the shape and needs a ` +
          `better one -- do not delete the pin.`
      );
    }
    if (!FLAT_GATE.test(body)) {
      errors.push(`\`${name}\` is pinned as party-scoped but no admin test remains in its body.`);
    }
  }

  // A gate must stand on its own line. Three of mine were injected as
  // `requireCapability(...);  if (!isFreshAuth(...)) {` -- valid TypeScript, correct behaviour, and
  // invisible to every test. It matters for a reason beyond tidiness: a reviewer scanning for the gate
  // sees it glued to an unrelated condition and cannot tell whether the capability applies to the whole
  // callable or only to that branch. This is the formatting half of the same class of bug as a gate
  // inside a conditional that leaves another path unauthorised.
  // `[ \t]*\S` rather than `\s*\S`: `\s` matches the newline, so the first version reported every
  // correctly-formatted gate followed by a non-space character on the NEXT line.
  const glued = [...index.matchAll(/requireCapability\s*\(\s*context\s*,\s*"[a-z.]+"\s*\);[ \t]*\S/g)];
  for (const match of glued) {
    const line = index.slice(0, match.index).split("\n").length;
    errors.push(
      `index.ts:${line}: a requireCapability gate shares a line with other code. Put it on its own ` +
        `line so a reader can see whether it guards the whole callable or one branch.`
    );
  }

  const declared = declaredCapabilities(readFileSync(ROLES, "utf8"));
  // Every capability any callable requires, not just the first per callable: a split gate introduces a
  // capability no single-gate callable needs, and undercounting it would make the document's declared
  // coverage wrong in the reassuring direction.
  const enforced = new Set([...gates.values()].flat());
  for (const capability of enforced) {
    if (!declared.includes(capability)) {
      errors.push(
        `"${capability}" is passed to requireCapability but is not a member of ADMIN_CAPABILITIES. ` +
          `A typo here refuses every caller at runtime and reads exactly like a correctly-narrowed role.`
      );
    }
  }

  // Row 2 of the matrix must state what is measured. Prose that drifts away from the code is how the
  // row read "WIRED" while 15 callables were on the flat claim.
  const matrix = readFileSync(MATRIX, "utf8");
  // Compared with line breaks collapsed: the paragraph is hand-wrapped, and a guard that only matches
  // an unwrapped sentence fails on a reflow that changed no claim. The first version did exactly that.
  const matrixFlat = matrix.replace(/\s+/g, " ");
  // The denominator is MEASURED, not written into the sentence by hand. It said "of the 21" for four
  // rounds while `ADMIN_CAPABILITIES` grew to 22 -- a hardcoded total is exactly the kind of number that
  // stays true for a while and then quietly misleads, which is why this guard exists.
  const expectedSentence = `enforced at **${gates.size}** callable gates, for **${enforced.size}** of the ${declared.length}`;
  if (!matrixFlat.includes(expectedSentence)) {
    errors.push(
      `docs/TRUST_SAFETY_GAP_MATRIX.md row 2 must state "${expectedSentence}" -- the measured coverage ` +
        `is now ${gates.size} callables across ${enforced.size} of ${declared.length} capabilities ` +
        `(${[...enforced].sort().join(", ")}).`
    );
  }
  const pinnedRemaining = `**${flat.length}** admin callables`;
  if (!matrixFlat.includes(pinnedRemaining)) {
    errors.push(
      `docs/TRUST_SAFETY_GAP_MATRIX.md row 2 must state "${pinnedRemaining}" -- that is what is still ` +
        `on the flat claim.`
    );
  }

  if (errors.length > 0) {
    console.error("check_capability_enforcement FAILED");
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  console.log(
    `check_capability_enforcement OK -- ${gates.size} callables gated on ${enforced.size} capabilities ` +
      `(${[...enforced].sort().join(", ")}); ${flat.length} admin callables still on the flat claim; ` +
      `${Object.keys(PINNED_PARTY_SCOPED).length} party-scoped callables confirmed.`
  );
}

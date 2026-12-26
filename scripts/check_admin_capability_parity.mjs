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
const drawerAccess = readFileSync(join(ROOT, "app/src/main/java/com/example/data/remote/AdminOperatorDrawerAccess.kt"), "utf8");
const drawer = readFileSync(join(ROOT, "app/src/main/java/com/example/ui/components/NavigationDrawer.kt"), "utf8");
const viewModel = readFileSync(join(ROOT, "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt"), "utf8");
const firebaseService = readFileSync(join(ROOT, "app/src/main/java/com/example/data/remote/FirebaseService.kt"), "utf8");
const customerTicketSheet = readFileSync(join(ROOT, "app/src/main/java/com/example/ui/components/SupportTicketCenterSheet.kt"), "utf8");
const operatorTicketSheet = readFileSync(join(ROOT, "app/src/main/java/com/example/ui/components/AdminSupportTicketSheet.kt"), "utf8");
const ticketContracts = readFileSync(join(ROOT, "app/src/main/java/com/example/data/remote/CallableContracts.kt"), "utf8");

/** Every capability `fn` enforces, read from its body with brace matching. */
function capabilitiesOf(fn) {
  const head = new RegExp(`export const ${fn} = functions`);
  const match = head.exec(backend);
  if (!match) return null;
  // Find the `onCall(async (...) => {` body rather than the first brace: some functions pass an
  // options object to runWith/providerCallable before the handler body begins.
  const arrowBody = backend.indexOf("=> {", match.index + match[0].length);
  if (arrowBody < 0) return [];
  const open = arrowBody + 3;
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
  SUPPORT_TICKET_MANAGE: "support.ticket.manage",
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
];

/** Operator drawer destinations and the read-capability their opening callable requires. */
const DRAWER_PAIRS = [
  ["SMS_OPERATIONS", "getSmsMessagingOverview"],
  ["SOS_DESK", "getSosQueue"],
  ["INCAPACITY_DESK", "getIncapacityQueue"],
  ["IMPERSONATION_DESK", "getImpersonationQueue"],
  ["VERIFICATION_QUEUE", "getPendingVerificationQueue"],
  ["LICENCE_QUEUE", "getTradeLicenceQueue"],
  ["DISPUTE_ARBITRATION", "getDisputesQueue"],
  ["SAFETY_REPORTS", "getReportsQueue"],
  ["ANNOUNCEMENT_COMPOSER", "listAnnouncementHistory"],
  ["DATA_ACCESS_QUEUE", "getDataAccessQueue"],
  ["SAFETY_APPEAL_QUEUE", "getSafetyAppealQueue"],
  ["SUPPORT_TICKETS", "getSupportTicketQueue"],
];
// Actions launched inside a drawer destination are checked separately from its opening/read callable.
// Preserve the licence-review action check that previously resolved through MainScreen's flag.
const DRAWER_ACTION_PAIRS = [["LICENCE_QUEUE", "reviewTradeLicence"]];

const problems = [];
function section(source, startText, endText, label) {
  const start = source.indexOf(startText);
  const end = start < 0 ? -1 : source.indexOf(endText, start + startText.length);
  if (start < 0 || end < 0) {
    problems.push(`${label}: could not isolate the source section`);
    return "";
  }
  return source.slice(start, end);
}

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

for (const [entry, fn] of DRAWER_PAIRS) {
  const declaration = new RegExp(`${entry}\\(AdminCapability\\.([A-Z_]+)\\)`).exec(drawerAccess);
  if (!declaration) {
    problems.push(`${entry}: no AdminCapability mapping exists for the drawer destination`);
    continue;
  }
  const clientCap = KOTLIN_TO_WIRE[declaration[1]];
  if (!clientCap) {
    problems.push(`${entry}: unknown Kotlin capability ${declaration[1]}`);
    continue;
  }
  if (!drawer.includes(`if (AdminOperatorDrawerEntry.${entry} in operatorEntries)`)) {
    problems.push(`${entry}: the drawer does not guard its row with the mapped capability`);
  }
  const serverCaps = capabilitiesOf(fn);
  if (!serverCaps || serverCaps.length === 0) {
    problems.push(`${fn}: no requireCapability found for ${entry}`);
  } else if (!serverCaps.includes(clientCap)) {
    problems.push(
      `${entry} gates on '${clientCap}' but ${fn} enforces ${serverCaps.map((c) => `'${c}'`).join(" + ")}`
    );
  }
}
for (const [entry, fn] of DRAWER_ACTION_PAIRS) {
  const declaration = new RegExp(`${entry}\\(AdminCapability\\.([A-Z_]+)\\)`).exec(drawerAccess);
  if (!declaration) {
    problems.push(`${entry}: no AdminCapability mapping exists for drawer action ${fn}`);
    continue;
  }
  const clientCap = KOTLIN_TO_WIRE[declaration[1]];
  const serverCaps = capabilitiesOf(fn);
  if (!clientCap) {
    problems.push(`${entry}: unknown Kotlin capability ${declaration[1]} for ${fn}`);
  } else if (!serverCaps || serverCaps.length === 0) {
    problems.push(`${fn}: no requireCapability found for ${entry}`);
  } else if (!serverCaps.includes(clientCap)) {
    problems.push(
      `${entry} action gates on '${clientCap}' but ${fn} enforces ${serverCaps.map((c) => `'${c}'`).join(" + ")}`
    );
  }
}
if (drawer.includes("isAdminUnlocked")) {
  problems.push("NavigationDrawer still contains the host-supplied isAdminUnlocked override");
}

// A capability snapshot is only a presentation answer. Invalidate it before opening, refresh the ID token
// (custom claims may have changed), and ignore any late result from an older request.
const openDrawer = section(
  viewModel,
  "fun setNavigationDrawerOpen(open: Boolean)",
  "\n    fun setThemeMode",
  "setNavigationDrawerOpen",
);
const invalidation = openDrawer.indexOf("adminAccess.value = com.example.data.remote.AdminAccess.Loading");
const publishOpen = openDrawer.indexOf("isNavigationDrawerOpen.value = open");
if (invalidation < 0 || publishOpen < 0 || invalidation >= publishOpen || !openDrawer.includes("adminAccessRequestGeneration++")) {
  problems.push("setNavigationDrawerOpen must invalidate stale capabilities and in-flight results before opening");
}
const refreshOnOpen = section(
  viewModel,
  "fun refreshAdminAccessOnDrawerOpen()",
  "\n    /** Whether a signed-in account exists",
  "refreshAdminAccessOnDrawerOpen",
);
if (!refreshOnOpen.includes("verifyAdminAccess(forceRefreshToken = true)")) {
  problems.push("drawer open must re-check capabilities after forcing a fresh ID token");
}
const accessCheck = section(
  viewModel,
  "fun verifyAdminAccess(forceRefreshToken: Boolean = false)",
  "\n    /**\n     * Re-check operator access",
  "verifyAdminAccess",
);
if (!accessCheck.includes("if (requestGeneration != adminAccessRequestGeneration) return@launch")) {
  problems.push("a late capabilities response may overwrite a newer fail-closed answer");
}
const serviceCheck = section(
  firebaseService,
  "suspend fun checkAdminAccess(forceRefreshToken: Boolean = false)",
  "\n    /** The callable error code",
  "FirebaseService.checkAdminAccess",
);
const tokenRefresh = serviceCheck.indexOf("currentUser.getIdToken(true).await()");
const accessCallable = serviceCheck.indexOf("getHttpsCallable(\"getAdminAccess\")");
if (tokenRefresh < 0 || accessCallable < 0 || tokenRefresh >= accessCallable) {
  problems.push("getAdminAccess must not read potentially stale custom claims before the forced token refresh");
}

// REM-132 customer/operator client parity: the customer door is authenticated but capability-free; the
// operator door and all detail/update calls are capability-gated, reachable, and connected to the typed
// callable/UI path. This complements the server-vs-drawer read-capability checks above.
const SUPPORT_TICKET_WIRING = [
  [drawer, "onOpenSupportTicketCenter: () -> Unit", "NavigationDrawer must expose the customer support callback"],
  [drawer, "if (!isAuthenticated) onTriggerAuth() else onOpenSupportTicketCenter()", "customer support must route through sign-in"],
  [drawer, "if (AdminOperatorDrawerEntry.SUPPORT_TICKETS in operatorEntries)", "operator support row must be capability-filtered"],
  [drawer, "onOpenSupportTicketQueue()", "operator support row must invoke its queue callback"],
  [screen, "onOpenSupportTicketCenter = { isSupportTicketCenterOpen = true }", "MainScreen must connect the customer drawer callback"],
  [screen, "onOpenSupportTicketQueue = { isSupportTicketQueueOpen = true }", "MainScreen must connect the operator drawer callback"],
  [screen, "SupportTicketCenterSheet(", "MainScreen must render the customer support sheet"],
  [screen, "AdminSupportTicketSheet(", "MainScreen must render the operator ticket sheet"],
  [screen, "adminAccess.has(com.example.data.remote.AdminCapability.SUPPORT_TICKET_MANAGE)", "operator sheet visibility must use the exact support capability"],
  [screen, "loadTickets = { viewModel.getMySupportTickets() }", "customer sheet must call the owner-only ticket list"],
  [screen, "viewModel.getSupportTicketQueue()", "operator sheet must call the capability-gated queue"],
  [screen, "viewModel.updateSupportTicket(reference, requestId, action, status, message)", "operator actions must reach the typed ViewModel update"],
  [viewModel, "AdminCapability.SUPPORT_TICKET_MANAGE in access.capabilities", "operator ViewModel calls must recheck support capability"],
  [customerTicketSheet, "SupportTicketCenterMode.CREATE", "customer UI must expose ticket creation"],
  [customerTicketSheet, "replyToTicket(thread.ticket.reference, requestId, reply)", "customer UI must expose thread replies"],
  [operatorTicketSheet, "updateTicket(thread.ticket.reference, UUID.randomUUID().toString(), \"SET_STATUS\"", "operator UI must change status explicitly"],
];
for (const [source, expected, message] of SUPPORT_TICKET_WIRING) {
  if (!source.includes(expected)) problems.push(`REM-132 wiring: ${message}`);
}
for (const callable of [
  "createSupportTicket", "getMySupportTickets", "getMySupportTicket", "replyToSupportTicket",
  "getSupportTicketQueue", "getSupportTicketDetails", "updateSupportTicket",
]) {
  if (!ticketContracts.includes(`name = \"${callable}\"`)) {
    problems.push(`REM-132: ${callable} is missing from Android CallableContracts`);
  }
  if (!firebaseService.includes(`fun ${callable}(`) && !firebaseService.includes(`fun ${callable}():`)) {
    problems.push(`REM-132: ${callable} has no typed FirebaseService wrapper`);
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
  `check_admin_capability_parity: OK (${PAIRS.length + DRAWER_ACTION_PAIRS.length} action gates and ${DRAWER_PAIRS.length} operator drawer entries match their server capabilities; REM-132 customer/operator routes are wired; no host boolean override)`
);

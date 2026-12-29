/**
 * REM-145: keep operator desks out of the Android customer app without weakening server authorization.
 *
 * Administrative callable clients and Compose sheets remain in the repository for existing callers/tests,
 * but MainScreen and NavigationDrawer must not expose an operator destination. If a native operator UI is
 * reintroduced later, it needs a separately approved product surface and must be reviewed against the
 * dashboard role contract; this guard deliberately fails until then.
 *
 * The second half pins the server boundary: each sensitive operator callable still requires its exact
 * capability in Cloud Functions. Hiding a button is not authorization, and removing Android navigation
 * must not remove or broaden the callable's capability check.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const backend = readFileSync(join(ROOT, "functions/src/index.ts"), "utf8");
const screen = readFileSync(join(ROOT, "app/src/main/java/com/example/ui/screens/MainScreen.kt"), "utf8");
const drawer = readFileSync(join(ROOT, "app/src/main/java/com/example/ui/components/NavigationDrawer.kt"), "utf8");
const customerTicketSheet = readFileSync(join(ROOT, "app/src/main/java/com/example/ui/components/SupportTicketCenterSheet.kt"), "utf8");
const maintenanceStatusSheet = readFileSync(join(ROOT, "app/src/main/java/com/example/ui/components/MaintenanceStatusSheet.kt"), "utf8");
const ticketContracts = readFileSync(join(ROOT, "app/src/main/java/com/example/data/remote/CallableContracts.kt"), "utf8");

/** Capabilities `fn` enforces, read from the exported callable's handler body. */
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

const OPERATOR_UI_REFERENCES = [
  "AdminOperatorDrawerEntry",
  "operatorEntries",
  "drawer_section_operator",
  "AdminVerificationQueueSheet(",
  "TradeLicenceQueueSheet(",
  "SafetyReportQueueSheet(",
  "SafetyAppealQueueSheet(",
  "DataAccessQueueSheet(",
  "AdminSmsMessagingSheet(",
  "AdminSupportTicketSheet(",
  "AdminSosDeskSheet(",
  "AdminDisputeArbitrationSheet(",
  "ImpersonationDeskSheet(",
  "IncapacityDeskSheet(",
  "AnnouncementComposerSheet(",
  "MaintenanceModeSheet(",
  "onOpenAdminQueue",
  "onOpenSmsOperations",
  "onOpenSupportTicketQueue",
  "onOpenAdminSosDesk",
  "onOpenIncapacityDesk",
  "onOpenImpersonationDesk",
  "onOpenLicenceQueue",
  "onOpenAdminArbitration",
  "onOpenSafetyDesk",
  "onOpenAppealQueue",
  "onOpenDataAccessQueue",
  "onOpenAnnouncementComposer",
  "onOpenMaintenanceMode",
  "refreshAdminAccessOnDrawerOpen()",
  "isAdminUnlocked",
  "adminAccess",
];

const CUSTOMER_ROUTE_WIRING = [
  [drawer, "onOpenSafetyIncident: () -> Unit", "the drawer keeps the customer safety-report route"],
  [drawer, "onOpenSafetyAppeal: () -> Unit", "the drawer keeps the user's appeal route"],
  [drawer, "onOpenImpersonationCheck: () -> Unit", "the drawer keeps the customer impersonation check"],
  [drawer, "onOpenAnnouncements: () -> Unit", "the drawer keeps the customer announcement reader"],
  [drawer, "onOpenMaintenanceStatus: () -> Unit", "the drawer keeps read-only service status"],
  [drawer, "if (!isAuthenticated) onTriggerAuth() else onOpenMaintenanceStatus()", "service status remains available after sign-in"],
  [screen, "MaintenanceStatusSheet(", "MainScreen still composes the read-only service-status sheet"],
  [screen, "onOpenMaintenanceStatus = {", "the service-status drawer route remains connected"],
  [screen, "viewModel.loadMaintenanceStatus()", "service status is fetched from the server"],
  [drawer, "onOpenSupportTicketCenter: () -> Unit", "the drawer keeps the customer support centre"],
  [drawer, "onOpenIdentity: () -> Unit", "the drawer keeps worker identity verification"],
  [drawer, "onOpenProfileSettings: () -> Unit", "the drawer keeps worker profile settings"],
  [drawer, "onOpenReportHistory: () -> Unit", "the drawer keeps the user's report history"],
  [drawer, "onOpenSavedWorkers: () -> Unit", "the drawer keeps the user's saved workers"],
  [screen, "SafetyIncidentSheet(", "MainScreen still composes the customer safety-report sheet"],
  [screen, "SafetyAppealSheet(", "MainScreen still composes the user's appeal sheet"],
  [screen, "SupportImpersonationSheet(", "MainScreen still composes the customer's number check"],
  [screen, "onOpenImpersonationCheck = { isImpersonationOpen = true }", "the drawer is wired to the customer's number check"],
  [screen, "AnnouncementsSheet(", "MainScreen still composes the announcement reader"],
  [screen, "SupportTicketCenterSheet(", "MainScreen still composes the customer support centre"],
  [screen, "IdentityVerificationSheet(", "MainScreen still composes worker identity verification"],
  [screen, "ProfileSettingsSheet(", "MainScreen still composes worker profile settings"],
  [screen, "ReportHistorySheet(", "MainScreen still composes the user's report history"],
  [screen, "WorkerIncapacitySheet(", "MainScreen still composes the worker's own incapacity-report flow"],
  [screen, "WorkerTrainingScreen(", "MainScreen still composes worker self-service training"],
  [screen, "onRequestTrainingReview = { viewModel.requestTrainingReview() }", "the worker can request training review"],
  [drawer, "if (!isAuthenticated) onTriggerAuth() else onOpenSupportTicketCenter()", "customer support remains behind sign-in"],
  [screen, "loadTickets = { viewModel.getMySupportTickets() }", "customer support reads only the signed-in owner's tickets"],
  [screen, "viewModel.createSupportTicket(requestId, subject, description)", "customer support can create a ticket"],
  [screen, "viewModel.replyToSupportTicket(reference, requestId, message)", "customer support can reply to a ticket"],
  [customerTicketSheet, "SupportTicketCenterMode.CREATE", "the customer sheet retains ticket creation"],
  [customerTicketSheet, "replyToTicket(thread.ticket.reference, requestId, reply)", "the customer sheet retains ticket replies"],
];

// These are intentionally server-only checks. There is no Android flag to compare against while the
// native operator surfaces are decommissioned; the expected policy lives in the capability contract.
const SERVER_CAPABILITIES = [
  ["getPendingVerificationQueue", "verification.review"],
  ["getGuarantorSubmission", "verification.review"],
  ["getGuarantorSubmission", "kyc.document.read"],
  ["reviewWorkerApplication", "verification.review"],
  ["getTradeLicenceQueue", "verification.licence"],
  ["reviewTradeLicence", "verification.licence"],
  ["getDisputesQueue", "dispute.read"],
  ["resolveDispute", "dispute.decide"],
  ["getSosQueue", "incident.read"],
  ["acknowledgeSos", "incident.investigate"],
  ["resolveSosIncident", "incident.investigate"],
  ["getIncapacityQueue", "incident.read"],
  ["getImpersonationQueue", "incident.read"],
  ["getSafetyAppealQueue", "incident.investigate"],
  ["decideSafetyAppeal", "appeal.decide"],
  ["getDataAccessQueue", "privacy.request.read"],
  ["getMaintenanceStatus", "platform.maintenance"],
  ["getSupportTicketQueue", "support.ticket.manage"],
  ["getSupportTicketDetails", "support.ticket.manage"],
  ["updateSupportTicket", "support.ticket.manage"],
  ["enterMaintenanceMode", "platform.maintenance"],
  ["exitMaintenanceMode", "platform.maintenance"],
  ["publishAnnouncement", "announcement.publish"],
  ["withdrawAnnouncement", "announcement.publish"],
  ["listAnnouncementHistory", "announcement.publish"],
  ["getSmsMessagingOverview", "audit.read"],
];

const problems = [];
for (const [label, source] of [["NavigationDrawer", drawer], ["MainScreen", screen]]) {
  for (const reference of OPERATOR_UI_REFERENCES) {
    if (source.includes(reference)) {
      problems.push(`${label} still references removed native operator surface \`${reference}\``);
    }
  }
}
for (const [source, expected, message] of CUSTOMER_ROUTE_WIRING) {
  if (!source.includes(expected)) problems.push(`customer-route regression: ${message}`);
}
for (const control of ["onEnter", "onExit", "state.canManage", "enterMaintenanceMode", "exitMaintenanceMode"]) {
  if (maintenanceStatusSheet.includes(control)) {
    problems.push(`MaintenanceStatusSheet must be read-only; found operator control \`${control}\``);
  }
}

for (const [fn, expectedCapability] of SERVER_CAPABILITIES) {
  const serverCapabilities = capabilitiesOf(fn);
  if (!serverCapabilities || serverCapabilities.length === 0) {
    problems.push(`${fn}: no requireCapability found; operator authorization must remain server-enforced`);
  } else if (!serverCapabilities.includes(expectedCapability)) {
    problems.push(`${fn}: expected '${expectedCapability}', found ${serverCapabilities.map((cap) => `'${cap}'`).join(" + ")}`);
  }
}

for (const callable of ["createSupportTicket", "getMySupportTickets", "getMySupportTicket", "replyToSupportTicket"]) {
  if (!ticketContracts.includes(`name = \"${callable}\"`)) {
    problems.push(`customer support: ${callable} is missing from Android CallableContracts`);
  }
}

if (problems.length > 0) {
  console.error("check_admin_capability_parity: FAILED");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(
  `check_admin_capability_parity: OK (no native operator destinations; ${SERVER_CAPABILITIES.length} ` +
    `server capability gates retained; customer and worker self-service routes remain wired)`
);

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileCheck2,
  FileSearch,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  MessageSquareText,
  Search,
  ShieldCheck,
  ShieldEllipsis,
  Siren,
  UsersRound,
  X,
} from "lucide-react";
import { onAuthStateChanged, getIdTokenResult, signOut, type User } from "@firebase/auth";
import { AdminApi, safeCallableMessage } from "./firebase/adminApi";
import { getFirebaseClient, localDemoEnabled } from "./firebase/client";
import {
  canOpenModule,
  dashboardRoleLabel,
  DASHBOARD_MODULES,
  decideAccess,
  hasMfaSecondFactorClaim,
  type AccessBlockReason,
  type ModuleDefinition,
  type ServerAdminAccess,
} from "./domain/access";
import {
  projectDisputeRows,
  projectKycRows,
  projectSosRows,
  projectSupportRows,
  projectTrainingRows,
  type QueueRecord,
} from "./domain/records";
import { BackendUnavailable, ModuleHeading, ReadOnlyNotice, AuditPurposeInfo } from "./components/NoticePanel";
import { QueueTable } from "./components/QueueTable";
import { SignInCard } from "./components/SignInCard";

const ICONS = {
  overview: LayoutDashboard,
  workers: UsersRound,
  verification: FileCheck2,
  training: CheckCircle2,
  jobs: BriefcaseBusiness,
  disputes: FileSearch,
  support: MessageSquareText,
  audit: ShieldEllipsis,
  sos: Siren,
} as const;

type LoadState<T> =
  | { status: "idle" | "loading"; data: T | null; message?: string }
  | { status: "ready"; data: T; message?: string }
  | { status: "error"; data: T | null; message: string };

type PortalState =
  | { status: "checking" }
  | { status: "signed-out"; notice?: string }
  | { status: "signed-in"; user: User; access: ServerAdminAccess }
  | { status: "blocked"; reason: AccessBlockReason; userEmail?: string };

type ModuleId = "overview" | "workers" | "kyc" | "training" | "jobs" | "disputes" | "support" | "audit" | "sos";

const emptyState = <T,>(): LoadState<T> => ({ status: "idle", data: null });
const demoAccess: ServerAdminAccess = {
  admin: true,
  provisioned: true,
  malformed: false,
  roles: ["DEMO_ONLY"],
  capabilities: ["user.read", "verification.review", "job.monitor", "dispute.read", "support.ticket.manage", "audit.read", "incident.read"],
};

// Synthetic queue identifiers are confined to the Vite development build. Keeping the
// production branch as empty arrays lets Rollup remove the fixtures from deployable assets.
const demoKyc: QueueRecord[] = import.meta.env.DEV ? [
  { id: "worker••••1042", label: "Worker ••••1042", status: "SUBMITTED", createdAt: Date.now() - 36 * 60 * 60 * 1000, updatedAt: null, deadline: Date.now() + 12 * 60 * 60 * 1000, detail: "KYC submission" },
  { id: "worker••••2871", label: "Worker ••••2871", status: "UNDER_REVIEW", createdAt: Date.now() - 51 * 60 * 60 * 1000, updatedAt: null, deadline: Date.now() - 3 * 60 * 60 * 1000, detail: "Guarantor review pending" },
  { id: "worker••••6104", label: "Worker ••••6104", status: "SUBMITTED", createdAt: Date.now() - 5 * 60 * 60 * 1000, updatedAt: null, deadline: Date.now() + 43 * 60 * 60 * 1000, detail: "KYC submission" },
] : [];
const demoTraining: QueueRecord[] = import.meta.env.DEV ? [
  { id: "training••••2871", label: "Worker ••••2871", status: "IN_PROGRESS", createdAt: Date.now() - 18 * 60 * 60 * 1000, updatedAt: null, deadline: null, detail: "Review requested" },
  { id: "training••••9317", label: "Worker ••••9317", status: "UNCONFIRMED", createdAt: Date.now() - 8 * 60 * 60 * 1000, updatedAt: null, deadline: null, detail: "Review requested" },
] : [];
const demoDisputes: QueueRecord[] = import.meta.env.DEV ? [
  { id: "DSP-261124-22A", label: "DSP-261124-22A", status: "UNDER_INVESTIGATION", createdAt: Date.now() - 30 * 60 * 60 * 1000, updatedAt: null, deadline: Date.now() + 6 * 60 * 60 * 1000, detail: "Case status only" },
  { id: "DSP-261123-71K", label: "DSP-261123-71K", status: "ESCALATED", createdAt: Date.now() - 60 * 60 * 60 * 1000, updatedAt: null, deadline: null, detail: "Appeal filed" },
] : [];
const demoSos: QueueRecord[] = import.meta.env.DEV ? [
  { id: "sos-1", label: "SOS incident 1", status: "ACTIVE", createdAt: Date.now() - 4 * 60 * 1000, updatedAt: null, deadline: null, detail: "Live — not yet acknowledged" },
  { id: "sos-2", label: "SOS incident 2", status: "ACKNOWLEDGED", createdAt: Date.now() - 22 * 60 * 1000, updatedAt: Date.now() - 9 * 60 * 1000, deadline: null, detail: "Acknowledged — awaiting response" },
] : [];
const demoSupport: QueueRecord[] = import.meta.env.DEV ? [
  { id: "SUP-261124-2HF", label: "SUP-261124-2HF", status: "OPEN", createdAt: Date.now() - 5 * 60 * 60 * 1000, updatedAt: Date.now() - 2 * 60 * 60 * 1000, deadline: null, detail: "Queue summary only" },
  { id: "SUP-261124-7QK", label: "SUP-261124-7QK", status: "WAITING_FOR_USER", createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000, updatedAt: Date.now() - 6 * 60 * 60 * 1000, deadline: null, detail: "Queue summary only" },
] : [];

function blockMessage(reason: AccessBlockReason): string {
  switch (reason) {
    case "not-admin": return "This account does not have an operator claim. No queue data was requested.";
    case "unprovisioned": return "This account is not assigned an explicit operator role. Legacy access is not accepted by this dashboard.";
    case "malformed-roles": return "The server reports a malformed role claim. Access is denied until the owner repairs it.";
    case "unsupported-roles": return "This account has a backend role outside this dashboard's current role allowlist. No queue data was requested.";
    case "mfa-required": return "A verified Firebase multi-factor session is required. Sign in with an enrolled second factor.";
    default: return "The server access response was not valid. No queue data was requested.";
  }
}

function StatCard({ label, value, hint, icon: Icon, tone = "blue" }: {
  label: string;
  value: number | string;
  hint: string;
  icon: typeof Activity;
  tone?: "blue" | "amber" | "green" | "violet";
}) {
  return (
    <article className="stat-card">
      <div className="stat-topline"><span>{label}</span><span className={`stat-icon stat-${tone}`}><Icon size={18} /></span></div>
      <div className="stat-value">{value}</div>
      <div className="stat-hint">{hint}</div>
    </article>
  );
}

function DemoShell({ onExit }: { onExit: () => void }) {
  return (
    <div className="demo-shell">
      <div className="demo-art"><div className="demo-grid" /><div className="demo-orb demo-orb-a" /><div className="demo-orb demo-orb-b" /><div className="demo-mark"><ShieldCheck size={20} /></div><div className="demo-kicker">LOCAL DESIGN PREVIEW</div><h1>A calmer command center for marketplace operations.</h1><p>Built around server-authorized queues, protected reads, and clear boundaries. No account or live data is used in this preview.</p><div className="demo-chips"><span><CheckCircle2 size={14} />Firebase-authoritative</span><span><ShieldCheck size={14} />MFA-gated</span><span><FileSearch size={14} />Read-only foundation</span></div><div className="demo-bottom"><span>SKILLS EXCHANGE · OPERATIONS</span><span>PRIVATE WORKSPACE PREVIEW</span></div></div>
      <div className="demo-side"><div className="demo-preview-label"><span className="live-dot" />SYNTHETIC DATA ONLY</div><div className="demo-side-copy"><div className="eyebrow">EXPLORE THE INTERFACE</div><h2>Preview the operator dashboard</h2><p>Open the demo with synthetic queue rows and no Firebase connection. All review, activation, settlement, and ticket actions stay disabled.</p><button className="button button-primary button-full" onClick={onExit}>Open safe demo <ArrowRight size={16} /></button><div className="demo-security"><ShieldEllipsis size={18} /><span>Demo mode only runs in the local Vite dev server. Production builds ignore it.</span></div></div><div className="demo-side-foot">NO SIGN-UP · NO LIVE RECORDS · NO MONEY FLOWS</div></div>
    </div>
  );
}

function AuthGate({ client, notice, onAttempt }: { client: NonNullable<ReturnType<typeof getFirebaseClient>["client"]>; notice?: string; onAttempt: () => void }) {
  return (
    <main className="auth-page">
      <div className="auth-decor auth-decor-one" /><div className="auth-decor auth-decor-two" />
      <header className="auth-brand"><div className="brand-symbol"><ShieldCheck size={18} /></div><span>skills<span className="brand-dot">.</span>exchange</span><span className="brand-divider" /><span className="brand-label">OPERATIONS</span></header>
      <div className="auth-content">
        <div className="auth-copy"><div className="eyebrow">CONTROL ROOM · PRIVATE ACCESS</div><h2>Run every queue with clarity and care.</h2><p>A separate operator surface, connected only to server-authorized Firebase functions. Your assigned capabilities determine which queues are available.</p><div className="auth-points"><div><span><ShieldCheck size={16} /></span><div><strong>Least-privilege by default</strong><small>Navigation follows the server's effective capabilities.</small></div></div><div><span><LockKeyhole size={16} /></span><div><strong>MFA checked at both layers</strong><small>Authentication and every privileged callable must attest a second factor.</small></div></div><div><span><FileSearch size={16} /></span><div><strong>No direct record browsing</strong><small>Queue data is requested through callable endpoints only.</small></div></div></div></div>
        <SignInCard auth={client.auth} notice={notice} onAttempt={onAttempt} />
      </div>
      <footer className="auth-footer"><span>PRIVATE OPERATOR ACCESS</span><span>ANDROID REMAINS CUSTOMER / WORKER ONLY</span><span>PAYMENT CONTROLS NOT PRESENT</span></footer>
    </main>
  );
}

function DemoDashboard({ page, setPage }: { page: ModuleId; setPage: (page: ModuleId) => void }) {
  const [purpose, setPurpose] = useState("");
  const [demoPurposeShown, setDemoPurposeShown] = useState(false);
  const module = DASHBOARD_MODULES.find((entry) => entry.id === page) ?? DASHBOARD_MODULES[0];
  const demoDisputeState: LoadState<QueueRecord[]> = demoPurposeShown
    ? { status: "ready", data: demoDisputes }
    : { status: "idle", data: null };
  return <DashboardView
    module={module}
    page={page}
    setPage={setPage}
    access={demoAccess}
    email="demo.operator@example.invalid"
    demo
    kyc={{ status: "ready", data: demoKyc }}
    training={{ status: "ready", data: demoTraining }}
    disputes={demoDisputeState}
    support={{ status: "ready", data: demoSupport }}
    sos={{ status: "ready", data: demoSos }}
    overviewBusy={false}
    onRefreshOverview={() => setDemoPurposeShown(false)}
    onLoadKyc={() => undefined}
    onLoadTraining={() => undefined}
    onLoadSupport={() => undefined}
    onLoadSos={() => undefined}
    onLoadDisputes={() => { if (purpose.trim()) setDemoPurposeShown(true); }}
    purpose={purpose}
    setPurpose={setPurpose}
    onExitDemo={() => window.location.reload()}
  />;
}

function DashboardView({
  module,
  page,
  setPage,
  access,
  email,
  demo,
  kyc,
  training,
  disputes,
  support,
  sos,
  overviewBusy,
  onRefreshOverview,
  onLoadKyc,
  onLoadTraining,
  onLoadSupport,
  onLoadSos,
  onLoadDisputes,
  purpose,
  setPurpose,
  onSignOut,
  onExitDemo,
}: {
  module: ModuleDefinition;
  page: ModuleId;
  setPage: (page: ModuleId) => void;
  access: ServerAdminAccess;
  email: string;
  demo: boolean;
  kyc: LoadState<QueueRecord[]>;
  training: LoadState<QueueRecord[]>;
  disputes: LoadState<QueueRecord[]>;
  support: LoadState<QueueRecord[]>;
  sos: LoadState<QueueRecord[]>;
  overviewBusy: boolean;
  onRefreshOverview: () => void;
  onLoadKyc: () => void;
  onLoadTraining: () => void;
  onLoadSupport: () => void;
  onLoadSos: () => void;
  onLoadDisputes: () => void;
  purpose: string;
  setPurpose: (value: string) => void;
  onSignOut?: () => void;
  onExitDemo?: () => void;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const moduleById = new Map(DASHBOARD_MODULES.map((entry) => [entry.id, entry]));
  const canSee = (id: ModuleId) => {
    const item = moduleById.get(id);
    return item ? canOpenModule(access, item) : false;
  };
  const currentDataRows = [kyc, training, disputes, support, sos]
    .flatMap((queue) => queue.status === "ready" ? queue.data : [])
    .sort((left, right) => (right.createdAt ?? 0) - (left.createdAt ?? 0));
  const freshFeeds = [kyc, training, disputes, support, sos].filter((item) => item.status === "ready").length;
  const visibleNavigation = DASHBOARD_MODULES.filter((item) => item.id === "overview" || (item.capability && access.capabilities.includes(item.capability)));
  const kycCount = kyc.status === "ready" ? kyc.data.length : "—";
  const trainingCount = training.status === "ready" ? training.data.length : "—";
  const supportCount = support.status === "ready" ? support.data.length : "—";
  const sosCount = sos.status === "ready" ? sos.data.length : "—";
  const disputeCount = disputes.status === "ready" ? disputes.data.length : "Purpose needed";

  const refreshCurrent = () => {
    if (page === "kyc") onLoadKyc();
    if (page === "training") onLoadTraining();
    if (page === "disputes") onLoadDisputes();
    if (page === "support") onLoadSupport();
    if (page === "sos") onLoadSos();
    if (page === "overview") onRefreshOverview();
  };

  const heading = (id: ModuleId, fallback: ModuleDefinition) => moduleById.get(id) ?? fallback;
  const activeModule = heading(page, module);
  const title = activeModule.label;
  const greeting = demo ? "Local sample environment" : "Operator workspace";

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand"><div className="brand-symbol"><ShieldCheck size={17} /></div><div><span>skills<span className="brand-dot">.</span>exchange</span><small>OPERATIONS</small></div><button className="icon-button sidebar-close" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>
        <div className="workspace-switch"><div className="workspace-avatar">SX</div><div><strong>Skills Exchange</strong><small>Operator workspace</small></div><ChevronDown size={14} /></div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Operator modules">
          {visibleNavigation.map((item) => {
            const ItemIcon = ICONS[item.icon];
            const id = item.id as ModuleId;
            return <button key={item.id} className={`nav-item ${page === id ? "nav-active" : ""}`} onClick={() => { setPage(id); setMobileNavOpen(false); }}><ItemIcon size={17} /><span>{item.label}</span>{item.id === "disputes" && disputes.status === "ready" && <span className="nav-count">{disputes.data.length}</span>}</button>;
          })}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-secure"><div><LockKeyhole size={15} /><span>Protected access</span></div><small>Server capabilities · MFA required</small></div>
        <div className="sidebar-user"><div className="user-avatar">{demo ? "D" : (email[0] || "O").toUpperCase()}</div><div className="user-meta"><strong>{demo ? "Demo operator" : email}</strong><small>{demo ? "Synthetic role" : access.roles.map(dashboardRoleLabel).join(" · ")}</small></div><button className="icon-button logout-icon" aria-label={demo ? "Exit demo" : "Sign out"} onClick={demo ? onExitDemo : onSignOut}>{demo ? <ArrowRight size={16} /> : <LogOut size={16} />}</button></div>
      </aside>
      {mobileNavOpen && <button className="mobile-scrim" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation overlay" />}
      <main className="main-area">
        <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={19} /></button><div className="breadcrumb"><span>Operations</span><span>/</span><strong>{title}</strong></div></div><div className="topbar-right"><div className="topbar-search"><Search size={15} /><input aria-label="Search" placeholder="Search queues" disabled title="Search is not enabled in this read-only foundation" /></div><button className="icon-button notification-button" aria-label="Notifications unavailable" title="Notifications are not connected"><Bell size={17} /><i /></button><span className="env-pill"><span className="live-dot" />{demo ? "DEMO" : "PRIVATE PREVIEW"}</span></div></header>
        <div className="page-scroll">
          {demo && <div className="demo-ribbon"><span className="demo-ribbon-icon"><Activity size={16} /></span><div><strong>Local demo · synthetic data only</strong><span>Nothing here is connected to Firebase or a live operator account.</span></div><button onClick={onExitDemo}>Exit demo <ArrowRight size={14} /></button></div>}
          <div className="page-content">
            <div className="page-title-row"><div><div className="eyebrow">{greeting.toUpperCase()}</div><h1>{title}</h1><p>{activeModule.description}</p></div><div className="page-title-actions"><span className="readonly-chip"><ShieldCheck size={14} />Read only</span>{!demo && <button className="button button-secondary" onClick={refreshCurrent} disabled={overviewBusy || (page === "kyc" && kyc.status === "loading") || (page === "training" && training.status === "loading") || (page === "support" && support.status === "loading") || (page === "sos" && sos.status === "loading") || (page === "disputes" && disputes.status === "loading")}><Activity size={15} />Refresh</button>}</div></div>
            <ReadOnlyNotice />

            {page === "overview" && <>
              <div className="overview-welcome"><div className="welcome-copy"><div className="welcome-eyebrow"><span className="live-dot" />OPERATIONS SNAPSHOT</div><h2>Good work starts with a clear queue.</h2><p>Only data your server-granted capabilities allow is shown. This snapshot is not a full platform census.</p><button className="button button-light" onClick={onRefreshOverview} disabled={overviewBusy}><Activity size={15} />{overviewBusy ? "Refreshing queues…" : "Refresh authorized counts"}</button></div><div className="welcome-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="welcome-orb"><ShieldCheck size={38} strokeWidth={1.6} /></div><div className="orbit-dot dot-one" /><div className="orbit-dot dot-two" /><div className="orbit-dot dot-three" /></div></div>
              <div className="stats-grid">
                {canSee("kyc") && <StatCard label="Worker verification" value={kycCount} hint={kyc.status === "ready" ? "Items in authorized KYC queue" : "Refresh to load queue count"} icon={FileCheck2} tone="blue" />}
                {canSee("training") && <StatCard label="Training review" value={trainingCount} hint={training.status === "ready" ? "Review requests returned" : "Refresh to load queue count"} icon={CheckCircle2} tone="green" />}
                {canSee("support") && <StatCard label="Support tickets" value={supportCount} hint={support.status === "ready" ? "Open queue summaries" : "Refresh to load queue count"} icon={MessageSquareText} tone="violet" />}
                {canSee("disputes") && <StatCard label="Disputes & appeals" value={disputeCount} hint={disputes.status === "ready" ? "Purpose-scoped results" : "Purpose reference required"} icon={FileSearch} tone="amber" />}
                {canSee("sos") && <StatCard label="SOS incidents" value={sosCount} hint={sos.status === "ready" ? "Live incidents in authorized summary feed" : "Refresh to load live incidents"} icon={Siren} tone="violet" />}
              </div>
              <div className="overview-grid">
                <section className="panel recent-panel"><div className="panel-heading"><div><div className="eyebrow">WORK QUEUES</div><h3>Recent authorized records</h3></div><span className="panel-count">{freshFeeds}/5 feeds loaded</span></div>{currentDataRows.length ? <QueueTable rows={currentDataRows.slice(0, 4)} /> : <div className="overview-empty"><div className="empty-icon"><InboxIcon /></div><div><strong>No snapshot loaded yet</strong><p>Refresh queue counts to request only the lists allowed for this role.</p></div></div>}</section>
                <section className="panel security-panel"><div className="panel-heading"><div><div className="eyebrow">GUARDRAILS</div><h3>Access posture</h3></div><span className="secure-mark"><ShieldCheck size={16} /></span></div><div className="posture-list"><div><span className="posture-check"><CheckCircle2 size={15} /></span><div><strong>Server capability gate</strong><small>Client navigation follows getAdminAccess.</small></div></div><div><span className="posture-check"><CheckCircle2 size={15} /></span><div><strong>MFA on operator calls</strong><small>Second-factor claim is required by the backend.</small></div></div><div><span className="posture-check"><CheckCircle2 size={15} /></span><div><strong>No direct record access</strong><small>Firestore and Storage are not queried by this app.</small></div></div><div><span className="posture-pending"><Clock3 size={15} /></span><div><strong>Audit log viewer</strong><small>Waits for a scoped server read endpoint.</small></div></div></div><div className="security-foot">No payment, escrow, refund, or payout surface is included.</div></section>
              </div>
              <div className="overview-footnote"><ArrowDownRight size={14} />Queue totals are bounded results from read callables. Disputes require an explicit purpose reference; jobs, full-worker directory, and audit-log queries remain unavailable until backed by server contracts.</div>
            </>}

            {page === "workers" && <>
              <ModuleHeading eyebrow="WORKER MANAGEMENT" title="Worker status" description="Status-only worklists based on the existing server contracts." />
              <BackendUnavailable title="A worker directory is not connected" description="The current callable surface exposes review queues, but no general worker directory or activation-status list. Open KYC review or Training & activation for the bounded queues that are available." />
            </>}

            {page === "kyc" && <>
              <ModuleHeading eyebrow="VERIFICATION" title="KYC review queue" description="Status and the existing 48-hour review SLA from a purpose-limited dashboard summary. Worker identifiers, names, NINs, and document paths are not returned." action={<span className="api-chip"><CheckCircle2 size={14} />Summary callable</span>} />
              {kyc.status === "error" && <div className="inline-error" role="alert">{kyc.message}</div>}
              <section className="panel queue-panel"><div className="panel-heading"><div><div className="eyebrow">PENDING SUBMISSIONS</div><h3>Oldest outstanding first</h3></div><span className="panel-count">{kyc.status === "ready" ? `${kyc.data.length} records` : "— records"}</span></div><QueueTable rows={kyc.data ?? []} loading={kyc.status === "loading"} emptyTitle="No pending submissions" emptyText="The server returned no reviewable worker or guarantor submissions." deadlineLabel="48h SLA" /></section>
              <div className="compliance-note"><ShieldCheck size={17} /><div><strong>Evidence review remains server-controlled</strong><p>The client does not access Storage directly. Decision buttons and document viewing are intentionally absent from this preview.</p></div></div>
            </>}

            {page === "training" && <>
              <ModuleHeading eyebrow="WORKFORCE READINESS" title="Training & activation" description="The dedicated dashboard callable returns only pending-review status and request time. Training evidence and worker identifiers are omitted." action={<span className="api-chip"><CheckCircle2 size={14} />Summary callable</span>} />
              {training.status === "error" && <div className="inline-error" role="alert">{training.message}</div>}
              <section className="panel queue-panel"><div className="panel-heading"><div><div className="eyebrow">TRAINING REVIEW REQUESTS</div><h3>Requested reviews</h3></div><span className="panel-count">{training.status === "ready" ? `${training.data.length} records` : "— records"}</span></div><QueueTable rows={training.data ?? []} loading={training.status === "loading"} emptyTitle="No review requests" emptyText="No worker training review requests were returned." deadlineLabel="Deadline" /></section>
              <div className="two-notes"><div className="compliance-note"><Clock3 size={17} /><div><strong>Training completion is not certified here</strong><p>Approval stays unavailable until a trusted course and attendance evidence source is configured.</p></div></div><div className="compliance-note"><LockKeyhole size={17} /><div><strong>Activation status is not listed</strong><p>No general activation-status read endpoint is wired, and activate/suspend actions are not exposed.</p></div></div></div>
            </>}

            {page === "jobs" && <>
              <ModuleHeading eyebrow="OPERATIONS" title="Jobs & dispatch" description="A read-only view of job lifecycle, assignment, and dispatch status." />
              <BackendUnavailable title="No operator jobs/dispatch read callable is present" description="The capability name job.monitor exists in the current server matrix, but there is no scoped dashboard read contract in the current callable surface. This page will not query Firestore directly or reuse customer-only lookups." />
            </>}

            {page === "disputes" && <>
              <ModuleHeading eyebrow="CASEWORK" title="Disputes & appeals" description="Case status only. Personal statements, evidence contents, and financial decision fields are omitted from the display." action={<span className="api-chip"><ShieldCheck size={14} />Purpose logged</span>} />
              <section className="panel purpose-panel"><div className="purpose-title"><div className="purpose-icon"><FileSearch size={17} /></div><div><strong>Declare the purpose for this queue read</strong><span>Use a DSP case reference or DAILY_TRIAGE, ESCALATION_REVIEW, or RESPONSE_DEADLINE_REVIEW. Do not enter names, phone numbers, NINs, or notes; the server records only an approved code/reference.</span></div></div><div className="purpose-form"><input value={purpose} onChange={(event) => setPurpose(event.target.value.slice(0, 120))} maxLength={120} placeholder="DSP-YYMMDD-REF or DAILY_TRIAGE" aria-label="Purpose reference for disputes queue" /><button className="button button-primary" onClick={onLoadDisputes} disabled={!purpose.trim() || disputes.status === "loading"}>{disputes.status === "loading" ? "Loading…" : "Load cases"}<ArrowRight size={15} /></button></div><AuditPurposeInfo /></section>
              {disputes.status === "error" && <div className="inline-error" role="alert">{disputes.message}</div>}
              {disputes.status !== "idle" && <section className="panel queue-panel"><div className="panel-heading"><div><div className="eyebrow">CASE STATUS</div><h3>Disputes and appeal state</h3></div><span className="panel-count">{disputes.status === "ready" ? `${disputes.data.length} records` : "— records"}</span></div><QueueTable rows={disputes.data ?? []} loading={disputes.status === "loading"} emptyTitle="No matching disputes" emptyText="The authorized server queue returned no matching cases." deadlineLabel="Response due" /></section>}
              <div className="compliance-note"><ShieldCheck size={17} /><div><strong>No settlement or appeal action controls</strong><p>Resolution decisions can affect escrow. They are not available from this dashboard foundation.</p></div></div>
            </>}

            {page === "support" && <>
              <ModuleHeading eyebrow="CUSTOMER CARE" title="Support tickets" description="The dedicated dashboard callable returns only the opaque ticket reference, status, and timestamps." action={<span className="api-chip"><CheckCircle2 size={14} />Summary callable</span>} />
              {support.status === "error" && <div className="inline-error" role="alert">{support.message}</div>}
              <section className="panel queue-panel"><div className="panel-heading"><div><div className="eyebrow">OPEN WORK</div><h3>Ticket queue</h3></div><span className="panel-count">{support.status === "ready" ? `${support.data.length} records` : "— records"}</span></div><QueueTable rows={support.data ?? []} loading={support.status === "loading"} emptyTitle="No open tickets" emptyText="No active support ticket summaries were returned." deadlineLabel="Next update" /></section>
              <div className="compliance-note"><MessageSquareText size={17} /><div><strong>Message contents stay closed</strong><p>The queue view omits subjects and message text. Ticket detail, replies, and status changes are not wired.</p></div></div>
            </>}

            {page === "sos" && <>
              <ModuleHeading eyebrow="SAFETY" title="SOS incidents" description="Live emergency incidents as a summary feed: state and timing only. Precise location is never projected here; the audited incident desk remains the only surface that returns it." action={<span className="api-chip"><Siren size={14} />Summary callable</span>} />
              {sos.status === "error" && <div className="inline-error" role="alert">{sos.message}</div>}
              <section className="panel queue-panel"><div className="panel-heading"><div><div className="eyebrow">LIVE INCIDENTS</div><h3>Incidents awaiting response</h3></div><span className="panel-count">{sos.status === "ready" ? `${sos.data.length} records` : "— records"}</span></div><QueueTable rows={sos.data ?? []} loading={sos.status === "loading"} emptyTitle="No live incidents" emptyText="No ACTIVE or ACKNOWLEDGED SOS incidents were returned." deadlineLabel="Acknowledged" /></section>
              <div className="two-notes"><div className="compliance-note"><Siren size={17} /><div><strong>Location stays on the incident desk</strong><p>This feed carries no coordinates, address, or party identifier. Operators who must act on precise location use the audited getSosQueue desk callable, which records its own purpose.</p></div></div><div className="compliance-note"><LockKeyhole size={17} /><div><strong>Response actions are not wired here</strong><p>Acknowledge and dispatch decisions remain on the safety workflows; this dashboard surface is summary-only.</p></div></div></div>
            </>}

            {page === "audit" && <>
              <ModuleHeading eyebrow="OVERSIGHT" title="Audit & reporting" description="Protected read-only audit history and reports, if provided by the server." />
              <BackendUnavailable title="No general audit-log read callable is present" description="Audit records remain server-owned and client-unwritable. This release will not query admin_audit or sensitive-access records directly; a purpose-scoped, bounded, masked callable is required first." />
            </>}

            <footer className="page-footer"><span>Skills Exchange · Operator preview</span><span>Firebase authoritative · No Supabase connection</span><span>© 2026</span></footer>
          </div>
        </div>
      </main>
    </div>
  );
}

function InboxIcon() {
  return <span className="inbox-glyph"><MessageSquareText size={19} /></span>;
}

function App() {
  const firebaseResult = useMemo(() => localDemoEnabled ? { client: null, missing: [] } : getFirebaseClient(), []);
  const client = firebaseResult.client;
  const api = useMemo(() => client ? new AdminApi(client.functions) : null, [client]);
  const [session, setSession] = useState<PortalState>(() => firebaseResult.client
    ? { status: "checking" }
    : { status: "signed-out", notice: `Preview setup is incomplete: ${firebaseResult.missing.join(", ")}.` });
  const [demoOpen, setDemoOpen] = useState(false);
  const [page, setPage] = useState<ModuleId>("overview");
  const [purpose, setPurpose] = useState("");
  const [overviewBusy, setOverviewBusy] = useState(false);
  const [kyc, setKyc] = useState<LoadState<QueueRecord[]>>(emptyState());
  const [training, setTraining] = useState<LoadState<QueueRecord[]>>(emptyState());
  const [disputes, setDisputes] = useState<LoadState<QueueRecord[]>>(emptyState());
  const [support, setSupport] = useState<LoadState<QueueRecord[]>>(emptyState());
  const [sos, setSos] = useState<LoadState<QueueRecord[]>>(emptyState());
  const denialNotice = useRef<string | undefined>(undefined);
  const denyInProgress = useRef(false);
  const sessionEpoch = useRef(0);
  const clearQueues = useCallback(() => {
    setKyc(emptyState());
    setTraining(emptyState());
    setDisputes(emptyState());
    setSupport(emptyState());
    setSos(emptyState());
    setPurpose("");
    setPage("overview");
    setOverviewBusy(false);
  }, []);

  useEffect(() => {
    if (!client || !api || localDemoEnabled) return;
    return onAuthStateChanged(client.auth, (user) => {
      const epoch = ++sessionEpoch.current;
      clearQueues();
      if (!user) {
        if (!denyInProgress.current) setSession({ status: "signed-out", notice: denialNotice.current });
        return;
      }
      setSession({ status: "checking" });
      const isCurrentSession = () =>
        sessionEpoch.current === epoch && client.auth.currentUser?.uid === user.uid;
      void (async () => {
        try {
          const token = await getIdTokenResult(user, true);
          if (!isCurrentSession()) return;
          if (!hasMfaSecondFactorClaim(token.claims)) {
            denyInProgress.current = true;
            denialNotice.current = "A verified second-factor sign-in is required for operator access.";
            await signOut(client.auth);
            denyInProgress.current = false;
            if (!client.auth.currentUser) setSession({ status: "signed-out", notice: denialNotice.current });
            return;
          }
          const serverValue = await api.access();
          if (!isCurrentSession()) return;
          const decision = decideAccess(serverValue, token.claims);
          if (!decision.ok) {
            denyInProgress.current = true;
            denialNotice.current = blockMessage(decision.reason);
            await signOut(client.auth);
            denyInProgress.current = false;
            if (!client.auth.currentUser) setSession({ status: "signed-out", notice: denialNotice.current });
            return;
          }
          denialNotice.current = undefined;
          setSession({ status: "signed-in", user, access: decision.access });
        } catch (error) {
          if (!isCurrentSession()) return;
          denyInProgress.current = true;
          denialNotice.current = safeCallableMessage(error);
          await signOut(client.auth).catch(() => undefined);
          denyInProgress.current = false;
          if (!client.auth.currentUser) setSession({ status: "signed-out", notice: denialNotice.current });
        }
      })();
    });
  }, [api, clearQueues, client]);

  // Keep AuthGate mounted while Firebase is resolving a first-factor or MFA challenge. The auth-state
  // listener moves the app to `checking` only after Firebase establishes a completed sign-in session.
  const beginSignIn = () => {
    denialNotice.current = undefined;
  };
  const isCurrentDashboardSession = (epoch: number, uid: string) =>
    !!client && sessionEpoch.current === epoch && client.auth.currentUser?.uid === uid;

  const loadKyc = async () => {
    if (localDemoEnabled) return;
    if (!client || !api || session.status !== "signed-in" || !session.access.capabilities.includes("verification.review")) return;
    const epoch = sessionEpoch.current;
    const uid = session.user.uid;
    setKyc({ status: "loading", data: kyc.data });
    try {
      const payload = await api.kycQueue(50);
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setKyc({ status: "ready", data: projectKycRows(payload) });
    } catch (error) {
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setKyc({ status: "error", data: null, message: safeCallableMessage(error) });
    }
  };

  const loadTraining = async () => {
    if (localDemoEnabled) return;
    if (!client || !api || session.status !== "signed-in" || !session.access.capabilities.includes("verification.review")) return;
    const epoch = sessionEpoch.current;
    const uid = session.user.uid;
    setTraining({ status: "loading", data: training.data });
    try {
      const payload = await api.trainingQueue(50);
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setTraining({ status: "ready", data: projectTrainingRows(payload) });
    } catch (error) {
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setTraining({ status: "error", data: null, message: safeCallableMessage(error) });
    }
  };

  const loadSupport = async () => {
    if (localDemoEnabled) return;
    if (!client || !api || session.status !== "signed-in" || !session.access.capabilities.includes("support.ticket.manage")) return;
    const epoch = sessionEpoch.current;
    const uid = session.user.uid;
    setSupport({ status: "loading", data: support.data });
    try {
      const payload = await api.supportQueue();
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setSupport({ status: "ready", data: projectSupportRows(payload) });
    } catch (error) {
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setSupport({ status: "error", data: null, message: safeCallableMessage(error) });
    }
  };

  const loadSos = async () => {
    if (localDemoEnabled) return;
    if (!client || !api || session.status !== "signed-in" || !session.access.capabilities.includes("incident.read")) return;
    const epoch = sessionEpoch.current;
    const uid = session.user.uid;
    setSos({ status: "loading", data: sos.data });
    try {
      const payload = await api.sosQueue();
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setSos({ status: "ready", data: projectSosRows(payload) });
    } catch (error) {
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setSos({ status: "error", data: null, message: safeCallableMessage(error) });
    }
  };

  const loadDisputes = async () => {
    if (localDemoEnabled) return;
    if (!client || !api || session.status !== "signed-in" || !session.access.capabilities.includes("dispute.read") || !purpose.trim()) return;
    const epoch = sessionEpoch.current;
    const uid = session.user.uid;
    setDisputes({ status: "loading", data: disputes.data });
    try {
      const payload = await api.disputeQueue(purpose.trim());
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setDisputes({ status: "ready", data: projectDisputeRows(payload) });
    } catch (error) {
      if (!isCurrentDashboardSession(epoch, uid)) return;
      setDisputes({ status: "error", data: null, message: safeCallableMessage(error) });
    }
  };

  const refreshOverview = async () => {
    if (localDemoEnabled) return;
    if (session.status !== "signed-in") return;
    setOverviewBusy(true);
    const reads: Promise<void>[] = [];
    if (session.access.capabilities.includes("verification.review")) reads.push(loadKyc(), loadTraining());
    if (session.access.capabilities.includes("support.ticket.manage")) reads.push(loadSupport());
    if (session.access.capabilities.includes("incident.read")) reads.push(loadSos());
    try { await Promise.allSettled(reads); } finally { setOverviewBusy(false); }
  };

  const handleSignOut = async () => {
    sessionEpoch.current += 1;
    denialNotice.current = undefined;
    clearQueues();
    if (client) await signOut(client.auth).catch(() => undefined);
    setSession({ status: "signed-out" });
  };

  if (localDemoEnabled) return demoOpen
    ? <DemoDashboard page={page} setPage={setPage} />
    : <DemoShell onExit={() => setDemoOpen(true)} />;
  if (!client) {
    return <main className="setup-page"><header className="auth-brand"><div className="brand-symbol"><ShieldCheck size={18} /></div><span>skills<span className="brand-dot">.</span>exchange</span><span className="brand-divider" /><span className="brand-label">OPERATIONS</span></header><div className="setup-card"><div className="setup-icon"><LockKeyhole size={21} /></div><div className="eyebrow">PREVIEW NOT CONFIGURED</div><h1>Firebase web configuration is missing</h1><p>Set the public Firebase web-app values and App Check site key for this protected preview. No secrets belong in browser configuration.</p><div className="missing-list">{firebaseResult.missing.map((name) => <code key={name}>{name}</code>)}</div><div className="setup-foot"><ShieldCheck size={16} />No operator account was created. No backend request was made.</div></div><footer className="auth-footer"><span>PRIVATE OPERATOR ACCESS</span><span>NO LIVE DATA</span><span>PAYMENT CONTROLS NOT PRESENT</span></footer></main>;
  }
  if (session.status === "checking") return <div className="loading-screen"><span className="spinner" /><span>Verifying server-issued access…</span></div>;
  if (session.status === "blocked") return <main className="auth-page"><header className="auth-brand"><div className="brand-symbol"><ShieldCheck size={18} /></div><span>skills<span className="brand-dot">.</span>exchange</span><span className="brand-divider" /><span className="brand-label">OPERATIONS</span></header><div className="access-denied"><div className="denied-icon"><ShieldEllipsis size={24} /></div><div className="eyebrow">ACCESS BLOCKED</div><h1>Operator access is not ready</h1><p>{blockMessage(session.reason)}</p><button className="button button-secondary" onClick={() => setSession({ status: "signed-out" })}>Return to sign in</button></div></main>;
  if (session.status === "signed-out") return <AuthGate client={client} notice={session.notice} onAttempt={beginSignIn} />;

  const selectedModule = DASHBOARD_MODULES.find((item) => item.id === page) ?? DASHBOARD_MODULES[0];
  if (selectedModule.capability && !canOpenModule(session.access, selectedModule)) {
    return <main className="auth-page"><header className="auth-brand"><div className="brand-symbol"><ShieldCheck size={18} /></div><span>skills<span className="brand-dot">.</span>exchange</span></header><div className="access-denied"><div className="denied-icon"><ShieldEllipsis size={24} /></div><div className="eyebrow">CAPABILITY NOT GRANTED</div><h1>This module is outside your role</h1><p>The server did not grant {selectedModule.capability}. No data request was sent.</p><button className="button button-secondary" onClick={() => setPage("overview")}>Return to overview</button></div></main>;
  }

  return <DashboardView
    module={selectedModule}
    page={page}
    setPage={setPage}
    access={session.access}
    email={session.user.email || session.user.uid}
    demo={false}
    kyc={kyc}
    training={training}
    disputes={disputes}
    support={support}
    sos={sos}
    overviewBusy={overviewBusy}
    onRefreshOverview={refreshOverview}
    onLoadKyc={loadKyc}
    onLoadTraining={loadTraining}
    onLoadSupport={loadSupport}
    onLoadSos={loadSos}
    onLoadDisputes={loadDisputes}
    purpose={purpose}
    setPurpose={setPurpose}
    onSignOut={handleSignOut}
  />;
}

export default App;

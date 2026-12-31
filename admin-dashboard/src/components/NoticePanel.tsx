import { ArrowUpRight, CircleHelp, LockKeyhole, ShieldAlert } from "lucide-react";

export function BackendUnavailable({ title, description }: { title: string; description: string }) {
  return (
    <section className="unavailable-card">
      <div className="unavailable-icon"><LockKeyhole size={21} /></div>
      <div className="unavailable-copy">
        <div className="eyebrow">BACKEND CONTRACT NEEDED</div>
        <h3>{title}</h3>
        <p>{description}</p>
        <div className="unavailable-note"><ShieldAlert size={15} />No direct Firestore or Storage fallback is used.</div>
      </div>
    </section>
  );
}

export function ReadOnlyNotice() {
  return (
    <div className="readonly-banner">
      <div className="readonly-symbol"><CircleHelp size={17} /></div>
      <div><strong>Read-only foundation</strong><span>Review, activation, dispute decisions, appeals and ticket updates are not wired. Server authorization and approval gates remain in force.</span></div>
      <span className="readonly-tag">ACTIONS OFF</span>
    </div>
  );
}

export function ModuleHeading({ eyebrow, title, description, action }: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="module-heading">
      <div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2><p>{description}</p></div>
      {action && <div className="module-heading-action">{action}</div>}
    </div>
  );
}

export function AuditPurposeInfo() {
  return <div className="purpose-hint"><ArrowUpRight size={14} />The purpose reference is recorded by the server with the sensitive-read audit entry.</div>;
}

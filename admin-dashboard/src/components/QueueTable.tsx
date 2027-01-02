import { ArrowUpRight, Clock3, Inbox } from "lucide-react";
import type { QueueRecord } from "../domain/records";

export function formatDate(value: number | null): string {
  if (!value || !Number.isFinite(value)) return "—";
  return new Intl.DateTimeFormat("en-UG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Kampala",
  }).format(new Date(value));
}

function statusTone(status: string): string {
  const normalized = status.toUpperCase();
  if (["OPEN", "SUBMITTED", "PENDING", "PENDING_REVIEW", "UNDER_REVIEW", "ESCALATED", "WAITING_FOR_USER"].includes(normalized)) return "status status-warning";
  if (["CLOSED", "RESOLVED", "APPROVED", "COMPLETED", "UPHELD", "OVERTURNED"].includes(normalized)) return "status status-success";
  if (["REJECTED", "FAILED", "SUSPENDED"].includes(normalized)) return "status status-danger";
  return "status status-neutral";
}

export interface QueueTableProps {
  rows: QueueRecord[];
  loading?: boolean;
  emptyTitle?: string;
  emptyText?: string;
  deadlineLabel?: string;
}

export function QueueTable({
  rows,
  loading = false,
  emptyTitle = "Nothing in this queue",
  emptyText = "No matching records were returned by the server.",
  deadlineLabel = "Due",
}: QueueTableProps) {
  if (loading) {
    return <div className="table-loading" role="status"><span className="spinner" />Loading authorized queue…</div>;
  }
  if (rows.length === 0) {
    return <div className="empty-state"><div className="empty-icon"><Inbox size={22} /></div><strong>{emptyTitle}</strong><p>{emptyText}</p></div>;
  }
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead><tr><th>Reference</th><th>Status</th><th>Submitted</th><th>{deadlineLabel}</th><th>Context</th></tr></thead>
        <tbody>
          {rows.map((row, index) => {
            const overdue = row.deadline !== null && row.deadline > 0 && Date.now() > row.deadline;
            return (
              <tr key={`${row.id}-${index}`}>
                <td><span className="record-primary">{row.label}</span><span className="record-sub">{row.label.startsWith("DSP-") || row.label.startsWith("SUP-") ? "Opaque case reference" : "No personal identifier returned"}</span></td>
                <td><span className={statusTone(row.status)}><span className="status-dot" />{row.status.replaceAll("_", " ")}</span></td>
                <td className="muted-cell">{formatDate(row.createdAt)}</td>
                <td>{row.deadline ? <span className={`deadline ${overdue ? "deadline-overdue" : ""}`}><Clock3 size={13} />{overdue ? "Overdue" : formatDate(row.deadline)}</span> : <span className="muted-cell">—</span>}</td>
                <td><span className="context-cell">{row.detail || (row.updatedAt ? `Updated ${formatDate(row.updatedAt)}` : "Status only")}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="table-footnote"><ArrowUpRight size={14} />Queue values are server-projected. Personal details and evidence are not displayed here.</div>
    </div>
  );
}

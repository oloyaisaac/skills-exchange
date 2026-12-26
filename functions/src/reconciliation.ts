/**
 * Pure, non-authoritative triage for historical payout observations. This module is not wired to
 * the disabled sweep and never settles or authorizes transfers. The provider adapter and contract
 * have not been validated; a matching observation is only a reason for human investigation.
 */
export interface PayoutView {
  payoutId: string;
  jobId?: string | null;
  workerId?: string | null;
  amount?: number | null;
  currency?: string | null;
  status?: string | null;
  providerReferenceId?: string | null;
  createdAt?: number | null;
  lastCheckedAt?: number | null;
}

export interface ProviderView {
  kind: "ok" | "networkError" | "providerError" | "providerTimeout";
  status?: string | null;
  amount?: number | null;
  currency?: string | null;
  referenceId?: string | null;
}

export type PayoutAction =
  | { kind: "FLAG"; status: "NEEDS_RECONCILIATION"; note: string }
  | { kind: "NOOP"; note: string };

const flag = (note: string): PayoutAction => ({ kind: "FLAG", status: "NEEDS_RECONCILIATION", note });
const validAmount = (amount: unknown): amount is number =>
  typeof amount === "number" && Number.isSafeInteger(amount) && amount > 0;

/** Never returns a money-moving action, even for matching provider data. */
export function decideReconciliation(payout: PayoutView, provider: ProviderView): PayoutAction {
  if (provider.kind !== "ok") return { kind: "NOOP", note: "provider unavailable; outcome unknown" };
  const storedRef = payout.providerReferenceId;
  const observedRef = provider.referenceId;
  if (typeof storedRef !== "string" || !storedRef.trim() || storedRef !== storedRef.trim() ||
      typeof observedRef !== "string" || !observedRef.trim() || observedRef !== observedRef.trim()) {
    return flag("provider reference evidence missing or malformed");
  }
  if (storedRef !== observedRef) return flag("provider reference mismatch");
  if (!validAmount(payout.amount) || !validAmount(provider.amount)) return flag("amount evidence missing or invalid");
  if (payout.amount !== provider.amount) return flag("amount mismatch");
  if (payout.currency !== "UGX" || provider.currency !== "UGX") return flag("currency evidence missing or inconsistent");
  const status = provider.status;
  if (status === "PENDING") return { kind: "NOOP", note: "provider reports pending; outcome unknown" };
  if (status === "SUCCESSFUL" || status === "FAILED") {
    return flag("provider observation requires authorized review; no settlement performed");
  }
  return flag("provider status missing or unrecognized");
}

export interface ReconciliationReport {
  generatedAt: number;
  checked: number;
  settled: number;
  flagged: number;
  unchanged: number;
  unreadable: number;
  creditedUgx: number;
  items: Array<{ payoutId: string; action: string; note: string }>;
}

/** Offline triage only; the report does not prove settlement or authorize a mutation. */
export function buildReconciliationReport(input: {
  now: number;
  staleAfterMs: number;
  payouts: PayoutView[];
  providerFor: (payout: PayoutView) => ProviderView;
}): ReconciliationReport {
  const report: ReconciliationReport = {
    generatedAt: input.now, checked: 0, settled: 0, flagged: 0, unchanged: 0,
    unreadable: 0, creditedUgx: 0, items: [],
  };
  for (const payout of input.payouts) {
    const createdAt = payout.createdAt;
    if (typeof createdAt === "number" && Number.isFinite(createdAt) && createdAt > 0 &&
        input.now - createdAt < input.staleAfterMs) continue;
    report.checked++;
    let provider: ProviderView;
    try {
      provider = input.providerFor(payout);
    } catch {
      report.unreadable++;
      report.items.push({ payoutId: payout.payoutId, action: "UNREADABLE", note: "provider query failed" });
      continue;
    }
    const action = decideReconciliation(payout, provider);
    if (action.kind === "FLAG") report.flagged++;
    else report.unchanged++;
    report.items.push({ payoutId: payout.payoutId, action: action.kind, note: action.note });
  }
  return report;
}

export function reportLine(report: ReconciliationReport): string {
  return `reconciliation: checked=${report.checked} settled=${report.settled} flagged=${report.flagged} ` +
    `unchanged=${report.unchanged} unreadable=${report.unreadable} creditedUgx=${report.creditedUgx}`;
}

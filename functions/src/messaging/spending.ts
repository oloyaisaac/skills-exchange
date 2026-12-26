import { createHash } from "crypto";
import type { MessagingStore, CounterSnapshot } from "./service.js";
import { costRefusal, dayKey, type CostLimits, type SmsMessageRecord } from "./deliveryTracking.js";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const reservationPath = (id: string) => `sms_spend_reservations/${hash(id)}`;
const count = (value: unknown): number => {
  const n = Number(value ?? 0);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error("Invalid SMS budget counter; reconciliation required");
  return n;
};

/** GSM extension characters consume two units; all other Unicode uses UTF-16 SMS units. */
export function estimateSmsCost(body: string, segmentPriceUgx = 25): number {
  const basic = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
  const extension = "\f^{}\\[~]|€";
  let units = 0;
  let gsm = true;
  for (const character of body) {
    if (basic.includes(character)) units++;
    else if (extension.includes(character)) units += 2;
    else { gsm = false; break; }
  }
  if (!gsm) units = body.length;
  const single = gsm ? 160 : 70;
  const joined = gsm ? 153 : 67;
  const segments = units <= single ? 1 : Math.ceil(units / joined);
  if (!Number.isSafeInteger(segmentPriceUgx) || segmentPriceUgx < 25) throw new Error("Invalid SMS segment price ceiling");
  return segments * segmentPriceUgx;
}

export interface SpendRequest {
  id: string;
  now: number;
  recipient: string;
  workerUid?: string;
  clientId?: string;
  jobId?: string;
  estimateUgx: number;
  limits: CostLimits;
  counters: CounterSnapshot;
  initialRecord: SmsMessageRecord;
}
export type SpendDecision = { allowed: true } | { allowed: false; refusal: string; existing?: SmsMessageRecord; repair?: boolean };

/**
 * Reserve before HTTP, using one transaction across every scope. Uncertain attempts retain their
 * holds indefinitely: a timeout, crash, day boundary or provider idempotency expiry is NOT a refund.
 * No phone number, message text or authentication secret is stored in these counter documents.
 */
export async function reserveSmsSpend(store: MessagingStore, input: SpendRequest): Promise<SpendDecision> {
  if (!store.atomic) throw new Error("SMS spending requires a transactional store");
  if (!Number.isSafeInteger(input.estimateUgx) || input.estimateUgx < 25 || !Number.isFinite(input.now)) {
    throw new Error("Invalid SMS reservation estimate or timestamp");
  }
  return store.atomic(async tx => {
    const marker = await tx.get(reservationPath(input.id));
    const existing = await tx.get(`sms_messages/${input.id}`) as unknown as SmsMessageRecord | null;
    const retryableRejection = marker?.state === "released" && existing?.status === "failed" && existing.failureKind === "RATE_LIMIT";
    if ((marker || existing) && !retryableRejection) return { allowed: false, refusal: "existing_attempt", ...(existing ? { existing, repair: Boolean(marker) } : {}) };
    const circuit = await tx.get("sms_spend_windows/control");
    if (circuit && typeof circuit.open !== "boolean") throw new Error("Invalid SMS spending circuit");
    if (circuit?.open === true) return { allowed: false, refusal: "sms_spending_circuit_open" };
    const day = dayKey(input.now);
    const monthKey = day.slice(0, 7);
    const monthPath = `sms_spend_windows/month_${monthKey}`;
    const scopes = [
      { path: `sms_spend_windows/day_${day}`, max: input.limits.maxSmsPerDay, baseline: input.counters.todayCount, reason: "daily_cap" },
      { path: `sms_spend_windows/recipient_${day}_${hash(input.recipient)}`, max: input.limits.maxSmsPerWorkerPerDay, baseline: 0, reason: "recipient_cap" },
      ...(input.workerUid ? [{ path: `sms_spend_windows/worker_${day}_${hash(input.workerUid)}`, max: input.limits.maxSmsPerWorkerPerDay, baseline: input.counters.workerTodayCount, reason: "worker_cap" }] : []),
      ...(input.clientId ? [{ path: `sms_spend_windows/client_${day}_${hash(input.clientId)}`, max: input.limits.maxSmsPerClientPerDay, baseline: input.counters.clientTodayCount, reason: "client_cap" }] : []),
      ...(input.jobId ? [{ path: `sms_spend_windows/job_${hash(input.jobId)}`, max: input.limits.maxSmsPerJob, baseline: input.counters.jobCount, reason: "job_cap" }] : []),
    ];
    const month = await tx.get(monthPath);
    const actualMonth = await tx.get(`sms_cost_month/${monthKey}`);
    const actualDay = await tx.get(`sms_cost_daily/${day}`);
    const rows = await Promise.all(scopes.map(scope => tx.get(scope.path)));
    const heldUgx = count(month?.heldUgx);
    const monthSpendUgx = Math.max(count(actualMonth?.costUgx), count(input.counters.monthSpendUgx));
    let refusal = costRefusal({ ...input.counters, monthSpendUgx: monthSpendUgx + heldUgx,
      walletBalanceUgx: input.counters.walletBalanceUgx === undefined ? undefined : input.counters.walletBalanceUgx - heldUgx,
      estimatedCostUgx: input.estimateUgx, todayCount: 0, workerTodayCount: 0, clientTodayCount: 0, jobCount: 0 },
      { ...input.limits, maxSmsPerDay: 0, maxSmsPerWorkerPerDay: 0, maxSmsPerClientPerDay: 0, maxSmsPerJob: 0 });
    for (let i = 0; i < scopes.length && !refusal; i++) {
      const scope = scopes[i];
      const baseline = i === 0 ? Math.max(scope.baseline, count(actualDay?.messages)) : scope.baseline;
      if (scope.max > 0 && Math.max(count(rows[i]?.used), baseline) + count(rows[i]?.held) >= scope.max) refusal = scope.reason;
    }
    if (refusal) {
      await tx.set(`sms_admin_alerts/spend_${day}_${hash(refusal)}`, {
        kind: "configuration", severity: "critical", reason: refusal, createdAt: input.now,
        monthSpendUgx, heldUgx, updatedAt: input.now,
      }, true);
      return { allowed: false, refusal };
    }
    if (input.limits.monthlyBudgetUgx > 0 && monthSpendUgx + heldUgx + input.estimateUgx >= input.limits.monthlyBudgetUgx * 0.8) {
      await tx.set(`sms_admin_alerts/spend_warning_${monthKey}`, {
        kind: "configuration", severity: "warning", reason: "sms_budget_at_least_80_percent",
        createdAt: input.now, monthSpendUgx, heldUgx: heldUgx + input.estimateUgx,
      }, true);
    }
    await tx.set(monthPath, { heldUgx: heldUgx + input.estimateUgx, updatedAt: input.now }, true);
    for (let i = 0; i < scopes.length; i++) {
      await tx.set(scopes[i].path, { held: count(rows[i]?.held) + 1, used: count(rows[i]?.used), updatedAt: input.now }, true);
    }
    await tx.set(reservationPath(input.id), { messageId: input.id, monthPath, scopePaths: scopes.map(scope => scope.path),
      estimateUgx: input.estimateUgx, state: "held", createdAt: input.now, updatedAt: input.now });
    await tx.set(`sms_messages/${input.id}`, input.initialRecord);
    return { allowed: true };
  });
}

/** Distinguish new reserved sends from historical ledgers that predate posting markers. */
export async function hasSmsSpendReservation(store: MessagingStore, id: string): Promise<boolean> {
  return Boolean(await store.get(reservationPath(id)));
}

/** Called in the same transaction as cost posting for acceptance, or a proven rejection. */
export async function settleSmsSpend(store: MessagingStore, record: SmsMessageRecord, accepted: boolean): Promise<void> {
  const markerPath = reservationPath(record.id);
  const marker = await store.get(markerPath);
  if (!marker) return;
  const estimate = count(marker.estimateUgx);
  // Revisions can exceed the estimate AFTER an accepted reservation was settled. Escalate in
  // the same transaction as the real charge. Never undo the charge or hide it behind the cap.
  if (accepted && !record.sandbox && record.cost > estimate && record.cost > count(marker.overrunCostUgx)) {
    const control = await store.get("sms_spend_windows/control");
    await store.set("sms_spend_windows/control", {
      open: true, reason: "provider_cost_exceeded_reservation", openedAt: control?.open === true ? control.openedAt : record.updatedAt,
      updatedAt: record.updatedAt, messageId: record.id,
    });
    await store.set(`sms_admin_alerts/sms_cost_overrun_${hash(record.id)}`, {
      kind: "configuration", severity: "critical", createdAt: record.updatedAt,
      messageId: record.id, estimatedCostUgx: estimate, actualCostUgx: record.cost,
      reason: "provider_cost_exceeded_reservation", acknowledgedAt: null,
    });
    await store.set(markerPath, { overrunCostUgx: record.cost }, true);
  }
  if (marker.state === "accepted" || marker.state === "released") return;
  const scopePaths = marker.scopePaths as string[];
  const monthPath = String(marker.monthPath);
  const month = await store.get(monthPath);
  const rows = await Promise.all(scopePaths.map(path => store.get(path)));
  if (count(month?.heldUgx) < estimate || rows.some(row => count(row?.held) < 1)) throw new Error("SMS reservation counter mismatch");
  await store.set(monthPath, { heldUgx: count(month?.heldUgx) - estimate, updatedAt: record.updatedAt }, true);
  for (let i = 0; i < scopePaths.length; i++) {
    await store.set(scopePaths[i], { held: count(rows[i]?.held) - 1,
      used: count(rows[i]?.used) + (accepted && !record.sandbox ? 1 : 0), updatedAt: record.updatedAt }, true);
  }
  await store.set(markerPath, { state: accepted ? "accepted" : "released", updatedAt: record.updatedAt }, true);
}

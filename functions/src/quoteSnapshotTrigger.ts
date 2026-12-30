/**
 * D-2026-11-24-48: commit the price when a job is priced by an accepted quote.
 *
 * `acceptJobAgreement` writes a pricing snapshot when a FORMAL agreement binds, but the common path
 * does not go through it: a resident accepts a worker's quote, the job gets its price, and no agreement
 * document may ever exist. Those jobs fell back to `escrowRelease`'s recompute branch, which derives the
 * payout at today's rate -- precisely what a committed price exists to prevent.
 *
 * ============================ WHY A TRIGGER AND NOT THE CLIENT ============================
 *
 * The Android app knows the price (it just applied it), so it could write the snapshot itself. It must
 * not: the policy is that a client never decides a fee. A client-computed snapshot would be a fee the
 * device chose, and `firestore.rules` would have to trust it. This runs on the server, from the
 * document that was actually stored, and re-derives everything from `workerDeductedQuote`.
 *
 * ============================ WHY IT REFUSES RATHER THAN GUESSES ============================
 *
 * A trigger cannot reject the write that woke it. So this either
 *   - writes a snapshot derived entirely from the stored labour and materials, or
 *   - writes nothing and logs, leaving the job on the recompute path.
 *
 * It never writes a snapshot whose numbers disagree with the stored ones, because a snapshot is what
 * the payout pays verbatim: a wrong one pays the wrong amount and is then the authority.
 */
import { calculateWorkerDeductedQuote } from "./workerDeductedQuote";

/** Statuses at which a job's price is settled and must be committed. */
export const SNAPSHOT_COMMITTED_STATUSES: readonly string[] = ["ACCEPTED", "QUOTE_ACCEPTED"];

export interface SnapshotCandidate {
  /** Whole UGX, from the stored document. */
  laborTotal?: unknown;
  materialsSubtotal?: unknown;
  /** Agreed non-labour charges; absent means zero, but malformed/present null is refused. */
  additionalChargesUgx?: unknown;
  /** Existing amount fields are checked before a new snapshot can become payout authority. */
  grandTotal?: unknown;
  budget?: unknown;
  /** Legacy customer-side surcharge and escrow amount are incompatible with a new worker deduction. */
  platformFee?: unknown;
  escrowAmount?: unknown;
  /** Present means a snapshot was already committed; it is never overwritten. */
  pricingSnapshotVersion?: unknown;
  status?: unknown;
}

export type SnapshotDecision =
  | { kind: "SKIP"; reason: "not-committed-status" | "already-snapshotted" | "no-labour" }
  | { kind: "REFUSE"; reason: string }
  | { kind: "WRITE"; fields: Record<string, number | string> };

/**
 * Decide what snapshot (if any) a stored job document should carry.
 *
 * Pure: no Firestore, no clock, no environment. The caller supplies the document's own numbers, so the
 * snapshot can only ever describe figures that are already stored -- it never introduces a new one.
 */
export function decidePricingSnapshot(job: SnapshotCandidate): SnapshotDecision {
  const status = String(job.status ?? "").trim();
  if (!SNAPSHOT_COMMITTED_STATUSES.includes(status)) {
    return { kind: "SKIP", reason: "not-committed-status" };
  }
  // A snapshot is written once. Re-deriving it on a later update would reprice a job whose rate changed
  // between acceptance and now -- the exact failure the snapshot exists to prevent.
  if (job.pricingSnapshotVersion != null && job.pricingSnapshotVersion !== "") {
    return { kind: "SKIP", reason: "already-snapshotted" };
  }
  if (job.laborTotal == null) {
    // A job with no labour component was priced before quotes were itemised. It keeps the legacy path,
    // which pays `escrowAmount`/`budget` in full -- never a percentage of an unknown base.
    return { kind: "SKIP", reason: "no-labour" };
  }

  // Do not coerce booleans, strings, arrays or objects into authoritative money fields.
  // Missing materials still means zero for the legacy labour-only shape.
  if (typeof job.laborTotal !== "number" ||
      (job.materialsSubtotal != null && typeof job.materialsSubtotal !== "number")) {
    return { kind: "REFUSE", reason: "labour and materials must be stored as numbers." };
  }

  const labor = job.laborTotal;
  const materials = job.materialsSubtotal ?? 0;
  if (!Number.isSafeInteger(labor) || labor <= 0) {
    // Deliberately a REFUSAL to snapshot, not a guess: a fractional or zero labour base produces a fee
    // that cannot be reconciled, and `momoCollection` will refuse the same document.
    return { kind: "REFUSE", reason: `laborTotal is not a positive whole UGX amount (${String(job.laborTotal)}).` };
  }
  if (!Number.isSafeInteger(materials) || materials < 0) {
    return { kind: "REFUSE", reason: `materialsSubtotal is not a non-negative whole UGX amount (${String(job.materialsSubtotal)}).` };
  }

  const additional = job.additionalChargesUgx === undefined ? 0 : job.additionalChargesUgx;
  if (typeof additional !== "number" || !Number.isSafeInteger(additional) || additional < 0) {
    return { kind: "REFUSE", reason: "additionalChargesUgx must be a non-negative whole UGX amount." };
  }
  // Individually safe components can still overflow when combined. Refuse the bad row instead of
  // throwing from the calculator and causing a permanent trigger retry loop.
  if (!Number.isSafeInteger(labor + materials) || additional > Number.MAX_SAFE_INTEGER - (labor + materials)) {
    return { kind: "REFUSE", reason: "labour, materials and additional charges exceed the safe whole-UGX total." };
  }

  // The retired customer-surcharge and pre-existing escrow fields are not evidence that the current
  // worker-deducted price was agreed. In particular, do not turn an old 10% customer surcharge into a
  // 10% worker deduction just because a legacy client changes status to ACCEPTED. Such rows stay on
  // their historical path for reconciliation; the server quote callable is the authoritative new path.
  if (job.platformFee !== undefined && job.platformFee !== null &&
      (typeof job.platformFee !== "number" || !Number.isSafeInteger(job.platformFee) || job.platformFee !== 0)) {
    return { kind: "REFUSE", reason: "A legacy customer-side platform fee needs reconciliation before a worker-deducted snapshot." };
  }
  if (job.escrowAmount !== undefined && job.escrowAmount !== null && job.escrowAmount !== 0) {
    return { kind: "REFUSE", reason: "An existing escrow amount needs reconciliation before a new pricing snapshot." };
  }

  // ONE implementation of the policy, shared with `priceJobQuote`, `escrowRelease`, `pricingSnapshot` and
  // the ledger. Repeating 5% + 5% here is what `check_platform_fee_single_source` refuses.
  const quote = calculateWorkerDeductedQuote(labor, materials);
  const customerTotalUgx = quote.customerTotalUgx + additional;
  const workerNetEarningsUgx = quote.workerEntitlementUgx + additional;
  if (!Number.isSafeInteger(customerTotalUgx) || !Number.isSafeInteger(workerNetEarningsUgx)) {
    return { kind: "REFUSE", reason: "The committed price exceeds the safe whole-UGX range." };
  }
  // A recorded collectable total must already agree with the policy being stamped. Do not repair or
  // overwrite a legacy surcharge/discount from a trigger that cannot reject the original acceptance.
  const recordedCollectionTotal = job.grandTotal ?? job.budget;
  if (recordedCollectionTotal !== undefined && recordedCollectionTotal !== null &&
      (typeof recordedCollectionTotal !== "number" || !Number.isSafeInteger(recordedCollectionTotal) ||
        recordedCollectionTotal !== customerTotalUgx)) {
    return { kind: "REFUSE", reason: "The stored customer total does not match labour, materials and agreed additional charges." };
  }

  return {
    kind: "WRITE",
    fields: {
      // The snapshot's own view of the inputs, so a later reader does not have to re-derive them.
      laborTotal: quote.laborUgx,
      materialsSubtotal: quote.materialsPayableUgx,
      additionalChargesUgx: additional,
      customerTotalUgx,
      commissionUgx: quote.commissionUgx,
      maintenanceUgx: quote.maintenanceUgx,
      platformFeeUgx: quote.platformFeeUgx,
      workerNetEarningsUgx,
      pricingPolicyVersion: quote.policyVersion,
      pricingCommissionBps: quote.commissionBps,
      pricingMaintenanceBps: quote.maintenanceBps,
      pricingSnapshotVersion: "worker-deducted-v1",
      // Attribution: this snapshot was produced by the server from a stored quote acceptance, not typed
      // by a device. A reader that needs to know where a number came from has this.
      pricingSnapshotSource: "job-quote-accepted",
    },
  };
}

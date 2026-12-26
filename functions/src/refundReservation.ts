// The legacy claim helpers below are retained for historical tests only. They serialize only the
// same ID, NOT the refundable balance. Production uses reserveRefundAgainstCollection instead.
import type { Firestore } from "firebase-admin/firestore";
import { decideRefund, summariseRefundHistory } from "./refund";
import { hasReleaseEvidence, resolveRefundFunding } from "./refundStatus";

/**
 * AUDIT-R39c: the durable refund claim.
 *
 * `performEscrowRefund` used to read `refunds` for a pending/successful row, ask MTN to refund, and
 * write the record afterwards. That is check-then-act: two concurrent resolutions of one dispute
 * both read "no refund exists", both ask MTN, and both write -- the resident is refunded twice and
 * each row looks legitimate.
 *
 * `create()` on a deterministic id is the claim. Firestore serialises it, so exactly one caller gets
 * the document and every other one is refused before the provider is contacted.
 *
 * Two deliberate properties, both easy to get wrong:
 *
 *  * The id is `REFUND-<jobId>`, not a fresh uuid. A fresh id would create a second document and the
 *    whole point would be lost.
 *  * The claim status is `RESERVED`, not `PENDING`. `PENDING` would claim the refund is in progress
 *    when nothing has been asked yet, and a crash between claiming and asking would leave a record
 *    that reads like a refund exists.
 *
 * Extracted from `index.ts` so it can be executed. This path sits behind `REFUNDS_ENABLED`, which is
 * `false`, so as a private function it could never be run by any test -- a claim that had never
 * executed once, guarding a double-refund. A guard nobody has ever run is a hypothesis.
 */

/**
 * The claim id for one refund attempt on a job.
 *
 * REM-027: this was `REFUND-<jobId>`, with the comment "the job is the unit of refundability". That
 * made the CLAIM the thing that limited refunds to one per job, and the claim is released whenever
 * the provider fails a request. Two consequences, both real:
 *
 *  * A partial refund permanently ended a job's refundability: 20,000 returned out of 50,000 left the
 *    resident's other 30,000 in escrow with no way to release it.
 *  * A provider rejection released the claim, so the next attempt got a fresh id -- the "one per job"
 *    guarantee did not hold across a failure at all.
 *
 * The unit of refundability is really the settled AMOUNT, and that is enforced where it can be
 * counted: `decideRefund` caps a refund at what is left after every committed refund, and the
 * `create()` on this id still serialises two concurrent attempts for the SAME amount. `attempt` is
 * part of the id so a legitimate retry after a failure is a new document instead of colliding with
 * the failure record.
 */
export function refundClaimId(jobId: string, amount: number, attempt: number): string {
  return `REFUND-${jobId}-${Math.round(Number(amount) || 0)}-${Math.max(0, Math.round(Number(attempt) || 0))}`;
}

/**
 * The audit id for a failed attempt.
 *
 * Deliberately NOT the claim id. A failure must release the claim so an admin can retry, and the
 * attempt must still be recorded; writing the failure over the claim would either destroy the
 * claim's history or, worse, leave a document that blocks every future retry.
 */
export function refundFailureId(jobId: string, at: number): string {
  return `REFUND-FAILED-${jobId}-${at}`;
}

export type RefundClaimResult = "claimed" | "already_claimed";

/**
 * Claim the refund. Returns `already_claimed` when another caller (or an earlier attempt that has
 * not been released) holds it.
 */
export async function claimRefund(
  db: Firestore,
  jobId: string,
  fields: {
    amount: number;
    currency: string;
    providerReferenceId: string;
    reason: string;
    actor: string;
    /** Retry counter, so a retry after a provider failure is a new claim and not a collision. */
    attempt?: number;
  },
  serverTimestamp: () => unknown
): Promise<{ result: RefundClaimResult; refundRef: string }> {
  const attempt = Math.max(0, Math.round(Number(fields.attempt) || 0));
  const refundRef = refundClaimId(jobId, fields.amount, attempt);
  try {
    await db.collection("refunds").doc(refundRef).create({
      refundRef,
      jobId,
      amount: fields.amount,
      attempt,
      currency: fields.currency,
      providerReferenceId: fields.providerReferenceId,
      status: "RESERVED",
      reason: fields.reason,
      actor: fields.actor,
      createdAt: serverTimestamp(),
    });
    return { result: "claimed", refundRef };
  } catch (e: unknown) {
    // ALREADY_EXISTS (gRPC code 6) means a refund is already claimed or completed. Anything else --
    // a permission error, an unavailable backend -- must NOT be reported as "already claimed",
    // because that would tell the admin a refund exists when the claim simply failed.
    if (Number((e as { code?: number })?.code) === 6) {
      return { result: "already_claimed", refundRef };
    }
    throw e;
  }
}

/** Release a claim that provably moved no money, so an admin can retry. */
export async function releaseRefundClaim(
  db: Firestore,
  jobId: string,
  amount: number,
  attempt = 0
): Promise<void> {
  await db.collection("refunds").doc(refundClaimId(jobId, amount, attempt)).delete();
}

/** A failed history read happens before any writes; retry the whole transaction, never a commit. */
class RetryableHistoryRead extends Error {
  constructor(readonly original: unknown) { super("Refund history transaction closed before any write"); }
}

/**
 * Reserve against the settled collection and the entire job history in one transaction. All
 * contenders write the same per-job lock document, so unlike-amount requests cannot both validate
 * against the same stale balance. The lock is not a refund and does not expire automatically.
 */
export async function reserveRefundAgainstCollection(
  db: Firestore,
  jobId: string,
  paymentId: string,
  fields: { amount: number; reason: string; actor: string },
  serverTimestamp: () => unknown,
): Promise<{ ok: true; refundRef: string; amount: number; currency: string; providerReferenceId: string; payerUid: string; collectionTransactionId: string } |
  { ok: false; message: string }> {
  const lock = db.collection("refund_reservation_locks").doc(jobId);
  const jobRef = db.collection("jobs").doc(jobId);
  const paymentRef = db.collection("momo_transactions").doc(paymentId);
  const history = db.collection("refunds").where("jobId", "==", jobId).limit(500);
  for (let attemptNumber = 0; ; attemptNumber++) {
    try {
      return await db.runTransaction(async tx => {
        // Money reservations read the job and refund lock in the same order. The lock write below
        // conflicts with any release/advance transaction that has read it, and the opposing payout
        // documents let this transaction observe a payout which won first.
        const jobSnap = await tx.get(jobRef);
        const lockSnap = await tx.get(lock);
        const releaseSnap = await tx.get(db.collection("payouts").doc(`PAYOUT-${jobId}`));
        const advanceSlotSnap = await tx.get(db.collection("materialAdvances").doc(jobId));
        const advanceSnap = await tx.get(db.collection("payouts").doc(`ADVANCE-${jobId}`));
        const legacyReleaseSnap = await tx.get(db.collection("momo_payouts").doc(`PAYOUT-${jobId}`));
        const paymentSnap = await tx.get(paymentRef);
        let rows;
        try {
          rows = await tx.get(history);
        } catch (error) {
          // The emulator has returned code 3 "Transaction is invalid or closed" during this query
          // under contention. At this point no write or provider request has happened. Retry ONLY
          // this exact pre-write read failure, with a strict bound; all other errors propagate.
          if (Number((error as { code?: unknown })?.code) === 3 &&
              /transaction is invalid or closed/i.test(String((error as Error)?.message))) {
            throw new RetryableHistoryRead(error);
          }
          throw error;
        }
        if (!jobSnap.exists || jobSnap.get("moneyMovementFrozen") === true) {
          return { ok: false as const, message: "Job is missing or money movement is frozen." };
        }
        // A release reservation does not prove payment. A job already recording a release remains
        // eligible for the existing post-release refund path, without touching or recovering the worker's
        // payout. An advance, even a failed-looking one, requires independent reconciliation.
        if (advanceSlotSnap.exists || advanceSnap.exists ||
            ((releaseSnap.exists || legacyReleaseSnap.exists) &&
             !hasReleaseEvidence(jobSnap.get("escrowStatus"), jobSnap.get("releasePayoutRef")))) {
          return { ok: false as const, message: "A payout reservation needs reconciliation before refunding." };
        }
        const payment = paymentSnap.data();
        const funding = resolveRefundFunding(jobId, jobSnap.data(), paymentId, payment);
        if (funding.kind !== "VERIFIED") {
          return { ok: false as const, message: "Collection settlement or provider evidence needs reconciliation before refunding." };
        }
        const payerUid = payment?.clientUid;
        if (typeof payerUid !== "string" || !payerUid.trim() || payerUid.includes("/")) {
          return { ok: false as const, message: "Collection payer identity needs reconciliation before refunding." };
        }
        if (rows.size >= 500) return { ok: false as const, message: "Refund history requires manual reconciliation." };
        const historyRows = rows.docs.map(doc => ({ amount: doc.get("amount"), status: doc.get("status") }));
        // An unreadable historical row cannot safely be counted as zero.
        if (historyRows.some(row => typeof row.amount !== "number" || !Number.isSafeInteger(row.amount) || row.amount <= 0)) {
          return { ok: false as const, message: "Refund history contains an invalid amount; reconcile manually." };
        }
        // Historical FAILED is not proof that a provider request did not move money. Older
        // paths may have recorded transport or provider uncertainty as failure, and current
        // provider outcome semantics are unverified. Even known pre-request failures are held
        // here until an evidence-backed recovery mechanism exists; never silently reuse balance.
        if (historyRows.some(row => String(row.status || "").trim().toUpperCase() === "FAILED")) {
          return { ok: false as const, message: "A failed refund record needs reconciliation before another request." };
        }
        // Without a caller-supplied idempotency key, an in-flight request is indistinguishable
        // from a retry. Serialize ALL amounts until the earlier outcome is terminal.
        if (historyRows.some(row => !["SUCCESS", "FAILED"].includes(String(row.status || "").trim().toUpperCase()))) {
          return { ok: false as const, message: "An earlier refund is unresolved; reconcile it before another request." };
        }
        let summary: ReturnType<typeof summariseRefundHistory>;
        try {
          summary = summariseRefundHistory(historyRows);
        } catch {
          return { ok: false as const, message: "Refund history total is unsafe; reconcile manually." };
        }
        if (!Number.isSafeInteger(summary.settledOrInFlightUgx) || !Number.isSafeInteger(summary.failedUgx)) {
          return { ok: false as const, message: "Refund history total is unsafe; reconcile manually." };
        }
        const decision = decideRefund(payment, fields.amount, false, summary);
        if (decision.kind === "REJECT") return { ok: false as const, message: decision.message };
        const attempt = rows.size;
        const refundRef = refundClaimId(jobId, decision.amount, attempt);
        const ref = db.collection("refunds").doc(refundRef);
        // The lock write serializes even two different refund ids. The increment is informational;
        // transaction conflict detection, not a timestamp or the numeric value, is the safety boundary.
        const prior = lockSnap.exists ? lockSnap.get("version") : 0;
        if (typeof prior !== "number" || !Number.isSafeInteger(prior) || prior < 0 || prior >= Number.MAX_SAFE_INTEGER) {
          return { ok: false as const, message: "Refund reservation lock requires reconciliation." };
        }
        tx.set(lock, { version: prior + 1, updatedAt: serverTimestamp() });
        tx.create(ref, {
          refundRef, jobId, amount: decision.amount, attempt, currency: decision.currency,
          payerUid, collectionTransactionId: paymentId,
          providerReferenceId: decision.providerReferenceId, status: "RESERVED",
          reason: fields.reason, actor: fields.actor, requestedBy: fields.actor, createdAt: serverTimestamp(),
        });
        return { ok: true as const, refundRef, amount: decision.amount,
          currency: decision.currency, providerReferenceId: decision.providerReferenceId,
          payerUid, collectionTransactionId: paymentId };
      });
    } catch (error) {
      if (!(error instanceof RetryableHistoryRead)) throw error;
      if (attemptNumber >= 2) throw error.original;
    }
  }
}

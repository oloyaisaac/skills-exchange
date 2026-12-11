import type { Firestore } from "firebase-admin/firestore";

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

/** The claim id for a job's refund. Deterministic: the job is the unit of refundability. */
export function refundClaimId(jobId: string): string {
  return `REFUND-${jobId}`;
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
  },
  serverTimestamp: () => unknown
): Promise<{ result: RefundClaimResult; refundRef: string }> {
  const refundRef = refundClaimId(jobId);
  try {
    await db.collection("refunds").doc(refundRef).create({
      refundRef,
      jobId,
      amount: fields.amount,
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
export async function releaseRefundClaim(db: Firestore, jobId: string): Promise<void> {
  await db.collection("refunds").doc(refundClaimId(jobId)).delete();
}

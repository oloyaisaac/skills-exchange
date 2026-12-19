import type { Firestore } from "firebase-admin/firestore";

/**
 * FULL-044: deletion must not bypass the outbound-payment quarantine. Neither a historical FAILED
 * nor SUCCESSFUL status proves the provider outcome AND internal settlement. Until an authoritative
 * reconciliation/clearance workflow exists, any directly bound financial evidence requires review.
 * This is a read-only eligibility check, not permission to change or delete financial evidence.
 *
 * Equality-only existence probes include malformed/missing statuses without an unbounded scan or a
 * status exclusion (which would silently omit missing fields). Direct payer collections and immutable
 * wallet entries also block, even if their parent job or wallet aggregate is absent. UID comes only
 * from authenticated context. Legacy rows without direct UID bindings, other job-linked obligations,
 * historical identity aliases and deletion/write fencing remain separate unfinished work; this is not
 * a complete account inventory or an atomic deletion fence.
 */
export async function hasDeletionPaymentBlocker(db: Firestore, uid: string): Promise<boolean> {
  try {
    const [wallet, ...payments] = await Promise.all([
      db.collection("wallets").doc(uid).get(),
      db.collection("payouts").where("workerId", "==", uid).limit(1).get(),
      db.collection("payouts").where("clientUid", "==", uid).limit(1).get(),
      db.collection("momo_payouts").where("workerId", "==", uid).limit(1).get(),
      db.collection("momo_payouts").where("clientUid", "==", uid).limit(1).get(),
      db.collection("momo_payouts").where("releasedBy", "==", uid).limit(1).get(),
      db.collection("wallet_withdrawals").where("uid", "==", uid).limit(1).get(),
      // A collection can remain bound to its payer even after the parent job is missing.
      db.collection("momo_transactions").where("clientUid", "==", uid).limit(1).get(),
      // Detect ledger evidence that an absent/stale wallet aggregate alone cannot expose.
      db.collection("wallet_entries").where("uid", "==", uid).limit(1).get(),
    ]);
    // A missing wallet is valid for someone who has never had one. An existing but malformed,
    // negative, fractional or non-zero balance needs reconciliation; never coerce it into zero.
    const balance = wallet.data()?.balanceUgx;
    const clearWallet = !wallet.exists ||
      (typeof balance === "number" && Number.isSafeInteger(balance) && balance === 0);
    return !clearWallet || payments.some(snapshot => !snapshot.empty);
  } catch {
    // An unavailable probe is not evidence that the person has no financial obligations.
    return true;
  }
}

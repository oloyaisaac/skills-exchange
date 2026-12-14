import type { Firestore } from "firebase-admin/firestore";

/**
 * Hold an unsettled cashout for review. An error from the payout core is not proof that the provider
 * did not pay; this transaction only changes the withdrawal's review state, never the wallet balance
 * or its ledger entries. A concurrent terminal or differently owned record is never overwritten.
 */
export async function holdCashoutForReconciliation(
  db: Firestore,
  withdrawalId: string,
  uid: string,
  failureCode: string,
  serverTimestamp: () => unknown,
): Promise<boolean> {
  const ref = db.collection("wallet_withdrawals").doc(withdrawalId);
  return db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists || snapshot.get("uid") !== uid || snapshot.get("status") !== "PROCESSING") {
      return false;
    }
    tx.update(ref, {
      status: "NEEDS_RECONCILIATION",
      failureCode,
      updatedAt: serverTimestamp(),
    });
    return true;
  });
}

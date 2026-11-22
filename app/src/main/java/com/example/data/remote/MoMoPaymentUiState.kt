package com.example.data.remote

/**
 * PAY-002: trusted payment-state vocabulary for the Android UI.
 *
 * The app NEVER derives these phases from local request success or from an HTTP 202.
 * They are produced exclusively by [mapBackendStatusToPhase] from the status the
 * TRUSTED backend reports (the `getMoMoCollectionStatus` callable, whose server side
 * re-queries the MTN provider status API). `NEEDS_ATTENTION` covers every state the
 * backend could not verify (`UNKNOWN`), every provider/backend disagreement
 * (`NEEDS_RECONCILIATION`) and any unexpected/absent value — fail closed, never
 * "successful".
 */
enum class MoMoPaymentPhase {
    /** Request not yet confirmed; delivery is not necessarily established; NOT in escrow. */
    PENDING,
    /** The provider itself confirmed the collection; backend locked escrow. */
    SUCCESSFUL,
    /** Legacy failure phase; a recorded failure alone does not prove no collection. */
    FAILED,
    /** Status could not be verified / needs attention. Never treat as received. */
    NEEDS_ATTENTION,
}

data class MoMoPaymentUiState(
    val phase: MoMoPaymentPhase,
    val transactionRef: String?,
    val message: String
)

/**
 * Pure mapper from a backend-reported status string to the UI phase. Anything that is
 * not explicitly PENDING or SUCCESSFUL — including `FAILED`, `UNKNOWN`,
 * `NEEDS_RECONCILIATION`, null and unexpected garbage — degrades to
 * [MoMoPaymentPhase.NEEDS_ATTENTION], never to success. SUCCESSFUL also requires a
 * backend-recorded escrow lock; a provider success alone is not a lock.
 */
fun mapBackendStatusToPhase(status: String?, escrowLocked: Boolean = false): MoMoPaymentPhase = when (status?.trim()?.uppercase()) {
    "PENDING" -> MoMoPaymentPhase.PENDING
    "SUCCESSFUL" -> if (escrowLocked) MoMoPaymentPhase.SUCCESSFUL else MoMoPaymentPhase.NEEDS_ATTENTION
    "FAILED" -> MoMoPaymentPhase.NEEDS_ATTENTION
    else -> MoMoPaymentPhase.NEEDS_ATTENTION
}

/** Override unsafe older-server messages instead of presenting them as financial proof. */
fun safeMoMoStatusMessage(status: String, escrowLocked: Boolean, backendMessage: String?): String = when {
    status.trim().equals("FAILED", ignoreCase = true) ->
        "The recorded failure needs reconciliation. Do not assume nothing was collected or retry payment."
    status.trim().uppercase() in setOf("UNKNOWN", "NEEDS_RECONCILIATION") ->
        "Payment status needs reconciliation. Do not assume funds did or did not move, and do not retry payment."
    status.trim().equals("SUCCESSFUL", ignoreCase = true) && !escrowLocked ->
        "Payment confirmed by the provider, but escrow locking is not recorded. This payment needs attention. Do not retry."
    else -> backendMessage ?: "Payment status: $status."
}

/** A recorded attempt needs backend reconciliation before another local initiation. */
fun mayInitiateMoMoPayment(state: MoMoPaymentUiState?): Boolean = state == null

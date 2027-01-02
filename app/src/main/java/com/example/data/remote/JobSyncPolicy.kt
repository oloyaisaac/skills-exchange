package com.example.data.remote

import com.example.util.JobStatusVocabulary

/**
 * R07-P2-03: what a client may still send when it mirrors a job into Firestore.
 *
 * The rules now pin the fields that represent money that has moved. A client that kept sending them
 * would have its *whole document* write rejected — including the harmless fields next to them — so the
 * payload is trimmed here instead of failing at the server. The client never writes the doorstep PIN
 * at all: it lives in `job_secrets/{jobId}` as a salted hash.
 *
 * Two classes of field are withheld:
 *
 *  * terminal escrow outcomes (`RELEASED_TO_WORKER`, `REFUND_*`, `CANCELLED`), which only the Admin
 *    SDK functions may write (`releaseEscrowToWorker`, `refundEscrow`, the MoMo webhook);
 *  * priced amounts once the job is past the point where they may change, mirroring `jobMoneyPinned`.
 *
 * The payload is merged (`SetOptions.merge()`), so withholding a field leaves the server's value
 * intact instead of deleting it.
 */
object JobSyncPolicy {

    /** Escrow states a client may never author. */
    val SERVER_ONLY_ESCROW_STATUSES: Set<String> = setOf(
        "RELEASED_TO_WORKER",
        "REFUND_PENDING",
        "REFUNDED",
        "CANCELLED"
    )

    /** Job statuses during which the owner may still change what the job costs. */
    private val PRICE_EDITABLE_STATUSES = setOf("REQUESTED", "QUOTED")

    /** Dispatch authorization and its audit/outcome fields are server-owned on both create and update. */
    val SERVER_ONLY_DISPATCH_FIELDS = setOf(
        "dispatchEnabled", "dispatchOptInAt", "dispatchOptInByUid", "dispatchOptOutAt", "dispatchOptOutByUid",
        "dispatchOutcome", "dispatchOutcomeReason", "dispatchOutcomeAt"
    )

    private val MONEY_FIELDS = setOf("grandTotal", "budget", "platformFee", "laborTotal", "materialsSubtotal")

    /**
     * The optional Firestore job-location pair. Missing or incomplete fixes stay absent rather than
     * becoming explicit nulls or a fabricated/default coordinate. The range checks match the
     * dispatcher's `resolveCentre`; an unusable pair therefore remains NO_LOCATION.
     */
    fun jobLocationFields(latitude: Double?, longitude: Double?): Map<String, Any> {
        if (
            latitude == null ||
            longitude == null ||
            !latitude.isFinite() ||
            !longitude.isFinite() ||
            kotlin.math.abs(latitude) > 90.0 ||
            kotlin.math.abs(longitude) > 180.0
        ) {
            return emptyMap()
        }
        return mapOf("latitude" to latitude, "longitude" to longitude)
    }

    /**
     * Fields withheld from a client write, given the local job state.
     *
     * Returned as a set so a test can assert the policy without building an entire job document.
     */
    fun withheldFields(status: String, escrowStatus: String): Set<String> {
        val withheld = SERVER_ONLY_DISPATCH_FIELDS.toMutableSet()
        if (escrowStatus in SERVER_ONLY_ESCROW_STATUSES) withheld += "escrowStatus"
        // The mirror writes a translated Firestore status, but receives the raw Room label here.
        // Use the same translation before deciding whether the quote fields may be sent. Unknown
        // statuses still fail closed; the Firestore rules remain the authority on every update.
        val firestoreStatus = JobStatusVocabulary.firestoreValue(status)
        if (firestoreStatus !in PRICE_EDITABLE_STATUSES || escrowStatus != "QUOTE_PENDING") withheld += MONEY_FIELDS
        return withheld
    }

    /** The payload actually sent: the same map, minus whatever the server owns at this point. */
    fun clientPayload(
        fields: Map<String, Any?>,
        status: String,
        escrowStatus: String
    ): Map<String, Any?> {
        val withheld = withheldFields(status, escrowStatus)
        return fields.filterKeys { key -> key !in withheld }
    }
}

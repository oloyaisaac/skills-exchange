package com.example.data.remote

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

    private val MONEY_FIELDS = setOf("grandTotal", "budget", "platformFee", "laborTotal", "materialsSubtotal")

    /** Only this legacy spelling is mapped: other unknown states remain fail-closed. */
    fun remoteStatus(localStatus: String): String = when (localStatus) {
        "Requested" -> "REQUESTED"
        else -> localStatus
    }

    private const val MAX_SAFE_UGX = 9_007_199_254_740_991L

    private fun wholeUgx(value: Double): Long? {
        if (!value.isFinite() || value < 0 || value > MAX_SAFE_UGX.toDouble() || value != kotlin.math.floor(value)) return null
        return value.toLong()
    }

    /** Validate legacy REAL values before sending them as whole-UGX integers. Not server authority. */
    fun validatedPriceFields(budget: Double, labor: Double, materials: Double, fee: Double, total: Double): Map<String, Long>? {
        val budgetInt = wholeUgx(budget) ?: return null
        val laborInt = wholeUgx(labor) ?: return null
        val materialsInt = wholeUgx(materials) ?: return null
        val feeInt = wholeUgx(fee) ?: return null
        val totalInt = wholeUgx(total) ?: return null
        if (laborInt <= 0) return null
        val expectedFee = laborInt / 10 + if (laborInt % 10 >= 5) 1 else 0
        if (materialsInt > MAX_SAFE_UGX - laborInt || expectedFee > MAX_SAFE_UGX - laborInt - materialsInt) return null
        if (feeInt != expectedFee || totalInt != laborInt + materialsInt + expectedFee) return null
        return mapOf("budget" to budgetInt, "laborTotal" to laborInt, "materialsSubtotal" to materialsInt,
            "platformFee" to feeInt, "grandTotal" to totalInt)
    }

    /**
     * Fields withheld from a client write, given the local job state.
     *
     * Returned as a set so a test can assert the policy without building an entire job document.
     */
    fun withheldFields(status: String, escrowStatus: String): Set<String> {
        val withheld = mutableSetOf<String>()
        if (escrowStatus in SERVER_ONLY_ESCROW_STATUSES) withheld += "escrowStatus"
        if (remoteStatus(status) !in PRICE_EDITABLE_STATUSES || escrowStatus != "QUOTE_PENDING") withheld += MONEY_FIELDS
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

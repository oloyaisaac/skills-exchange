package com.example.util

/**
 * R05-P2-03: the job money split, computed once, in whole Uganda shillings.
 *
 * The app used to keep USD-shaped numbers in storage and multiply them by 3,700 for display, while
 * the payment functions treated the same numbers as UGX. That produced totals the provider refused
 * (fractional shillings) and screens that disagreed with the server.
 *
 * For new local jobs, components are rounded once to whole UGX and added using bounded integer
 * arithmetic. This does not validate legacy jobs or replace server-side payment checks.
 */
object JobMoney {

    /** Ten percent of labour, the fee the escrow screens display. */
    const val PLATFORM_FEE_RATE = 0.10

    /** Materials are excluded when the resident supplies (or nothing is needed). */
    private val LABOR_ONLY_MATERIALS = setOf("RESIDENT", "NONE_NEEDED")

    data class Split(
        val laborTotal: Double,
        val materialsSubtotal: Double,
        val platformFee: Double,
        val grandTotal: Double
    )

    fun isLaborOnly(materialsProvidedBy: String): Boolean = materialsProvidedBy in LABOR_ONLY_MATERIALS

    /**
     * N1: the price of a job whose quoted amount the resident has ACCEPTED.
     *
     * The defect this exists for: `respondToQuote` accepted the quote, told the worker "your quote
     * has been accepted", and never wrote the agreed amount to the job. `EscrowAndProofSheet`
     * charges `job.grandTotal`, so a worker who quoted 400,000 for a job created at 250,000 was paid
     * out of a 250,000 escrow -- the agreed price had no financial effect whatsoever.
     *
     * The quote is the negotiated price, so it becomes the grand total. Labour is derived from the
     * quoted rate x hours, and with the fee fixed at 10% of labour, the materials component is
     * whatever makes the parts sum back to the agreed total exactly:
     *
     *     materials = grandTotal - labour - fee
     *
     * The components are therefore *derived from* the accepted price rather than re-pricing it. If
     * a consistent split cannot be produced (a quote below its own fee, or values that cannot be
     * represented exactly) this returns null so the caller can refuse rather than guess.
     */
    fun fromAcceptedQuote(
        totalQuoteMinor: Long,
        proposedRate: Double,
        proposedHours: Double
    ): Split? {
        if (totalQuoteMinor <= 0L || totalQuoteMinor > MAX_SAFE_UGX) return null
        if (!proposedRate.isFinite() || proposedRate <= 0.0 || proposedRate > MAX_SAFE_UGX.toDouble()) return null
        if (!proposedHours.isFinite() || proposedHours <= 0.0 || proposedHours > MAX_SAFE_UGX.toDouble()) return null

        val grandTotal = totalQuoteMinor
        val laborTotal = roundNonNegative(proposedRate * proposedHours) ?: return null
        if (laborTotal == 0L) return null
        // Same quotient/remainder rounding as split() and the backend.
        val platformFee = laborTotal / 10 + if (laborTotal % 10 >= 5) 1 else 0
        if (laborTotal > grandTotal) return null
        if (laborTotal > MAX_SAFE_UGX - platformFee) return null
        val materialsSubtotal = grandTotal - laborTotal - platformFee
        if (materialsSubtotal < 0L) return null
        return Split(
            laborTotal = laborTotal.toDouble(),
            materialsSubtotal = materialsSubtotal.toDouble(),
            platformFee = platformFee.toDouble(),
            grandTotal = grandTotal.toDouble()
        )
    }

    // JavaScript/Firestore payment boundary: every stored whole-UGX value must remain exact.
    private const val MAX_SAFE_UGX = 9_007_199_254_740_991L

    private fun roundNonNegative(value: Double): Long? {
        if (!value.isFinite() || value < 0.0 || value > MAX_SAFE_UGX.toDouble()) return null
        val whole = kotlin.math.floor(value)
        // Avoid adding 0.5 to an already-integral Double near 2^53.
        val rounded = if (value - whole >= 0.5) whole + 1.0 else whole
        if (rounded > MAX_SAFE_UGX.toDouble()) return null
        return rounded.toLong()
    }

    /**
     * Whether [budget] alone can enter a split at all: finite, non-negative and inside the range the
     * server accepts. Deliberately narrow — it does not validate hours or rate, so a review screen
     * can say "this budget cannot be priced" without implying the rest of the form is valid.
     */
    fun splitProbe(budget: Double): Long? {
        if (!budget.isFinite() || budget < 0.0 || budget > MAX_SAFE_UGX.toDouble()) return null
        return roundNonNegative(budget)
    }

    /** Returns null without manufacturing a price if inputs or the result are not safely representable. */
    fun split(
        laborHours: Double,
        laborRate: Double,
        budget: Double,
        materialsProvidedBy: String
    ): Split? {
        if (!laborHours.isFinite() || laborHours <= 0 || laborHours > MAX_SAFE_UGX.toDouble() ||
            !laborRate.isFinite() || laborRate <= 0 || laborRate > MAX_SAFE_UGX.toDouble() ||
            !budget.isFinite() || budget < 0 || budget > MAX_SAFE_UGX.toDouble()) return null
        val laborTotal = roundNonNegative(laborHours * laborRate) ?: return null
        if (laborTotal == 0L) return null
        val materialsSubtotal = if (isLaborOnly(materialsProvidedBy)) {
            0L
        } else {
            roundNonNegative((budget - laborTotal.toDouble()).coerceAtLeast(0.0)) ?: return null
        }
        // Same integer quotient/remainder rounding as the backend, including large odd values.
        val platformFee = laborTotal / 10 + if (laborTotal % 10 >= 5) 1 else 0
        if (materialsSubtotal > MAX_SAFE_UGX - laborTotal ||
            platformFee > MAX_SAFE_UGX - laborTotal - materialsSubtotal) return null
        val grandTotal = laborTotal + materialsSubtotal + platformFee
        return Split(
            laborTotal = laborTotal.toDouble(),
            materialsSubtotal = materialsSubtotal.toDouble(),
            platformFee = platformFee.toDouble(),
            grandTotal = grandTotal.toDouble()
        )
    }
}

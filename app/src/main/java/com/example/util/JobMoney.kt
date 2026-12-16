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

    /**
     * D-2026-11-24-48: the platform fee is charged to the WORKER, not the customer.
     *
     * This constant used to be `0.10` and `split` added it to the customer's total. The owner's final
     * policy is 5% commission + 5% maintenance deducted from the worker's labour earnings, with the
     * customer paying labour + materials and NO platform fee. So the client's job total no longer has
     * a fee term at all.
     *
     * `PLATFORM_FEE_RATE` is kept, at 0.10, because it still describes the WORKER's total deduction --
     * and `check_client_server_fee_parity.mjs` executes this expression against the compiled server
     * function. The value did not change; the side of the transaction it applies to did.
     */
    const val PLATFORM_FEE_RATE = 0.10

    /** 5% of labour: the worker commission component. Display only; the server decides. */
    const val WORKER_COMMISSION_RATE = 0.05

    /** 5% of labour: the app maintenance component. Display only; the server decides. */
    const val WORKER_MAINTENANCE_RATE = 0.05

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
     * quoted rate x hours, and the materials component is whatever makes the parts sum back to the
     * agreed total exactly:
     *
     *     materials = grandTotal - labour
     *
     * NO FEE TERM. Before D-2026-11-24-48 this line was `grandTotal - labour - fee`, because the agreed
     * total had the platform's 10% added on top. Under the approved policy the customer pays labour +
     * materials and the worker bears the deduction, so subtracting a fee here would have taken money
     * out of the MATERIALS the resident agreed to pay and silently underpriced every accepted quote.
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
        // The fee is NOT part of what the customer pays, so it is not subtracted from the agreed total.
        val materialsSubtotal = grandTotal - laborTotal
        if (materialsSubtotal < 0L) return null
        return Split(
            laborTotal = laborTotal.toDouble(),
            materialsSubtotal = materialsSubtotal.toDouble(),
            platformFee = platformFee.toDouble(),
            grandTotal = grandTotal.toDouble()
        )
    }

    /**
     * D-2026-11-24-48: the WORKER's deduction breakdown, for the screens that must disclose it.
     *
     * The approved policy requires the worker to SEE the two charges, separately, before accepting a
     * job -- "make it clear that both charges are deducted from the worker's earnings". This computes
     * the display figures only.
     *
     * IT IS NOT THE AUTHORITY. The server's `priceJobQuote` decides what is actually deducted, and a
     * worker must never be paid according to this function: it exists so a screen can render a number
     * before the server has priced the job. When the two disagree, the server wins and this is a bug.
     * `WorkerFeeBreakdownTest` pins the arithmetic to the approved worked example.
     */
    data class WorkerFeeBreakdown(
        val laborEarnings: Long,
        val commission: Long,
        val maintenance: Long,
        val totalDeductions: Long,
        val expectedNetEarnings: Long
    )

    fun workerFeeBreakdown(laborMinor: Long): WorkerFeeBreakdown? {
        if (laborMinor <= 0L || laborMinor > MAX_SAFE_UGX) return null
        // Round the TOTAL once and split it, exactly as the server does; rounding each 5% separately
        // would let the two components disagree with the 10% the worker was told.
        val total = laborMinor / 10 + if (laborMinor % 10 >= 5) 1 else 0
        val commission = total / 2
        val maintenance = total - commission
        if (total > laborMinor) return null
        return WorkerFeeBreakdown(
            laborEarnings = laborMinor,
            commission = commission,
            maintenance = maintenance,
            totalDeductions = total,
            expectedNetEarnings = laborMinor - total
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
        //
        // The fee is still computed here because the WORKER's breakdown shows it and the parity guard
        // compares this expression with the server's. What changed on 2026-11-24 is where it goes: it
        // is deducted from the worker's labour earnings, not added to the customer's total. A 100,000
        // labour job therefore shows the customer 100,000 (not 110,000) and the worker 90,000.
        val platformFee = laborTotal / 10 + if (laborTotal % 10 >= 5) 1 else 0
        if (materialsSubtotal > MAX_SAFE_UGX - laborTotal) return null
        if (platformFee > laborTotal) return null
        // THE CUSTOMER'S TOTAL HAS NO FEE TERM. This single line is the difference between the old
        // surcharge model and the approved policy, and it is the one the resident's screen and the
        // MoMo request both derive from.
        val grandTotal = laborTotal + materialsSubtotal
        return Split(
            laborTotal = laborTotal.toDouble(),
            materialsSubtotal = materialsSubtotal.toDouble(),
            platformFee = platformFee.toDouble(),
            grandTotal = grandTotal.toDouble()
        )
    }
}

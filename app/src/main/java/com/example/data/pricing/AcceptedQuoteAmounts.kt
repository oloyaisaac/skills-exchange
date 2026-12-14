package com.example.data.pricing

/**
 * GAP-026 / D-2026-11-24-48: what a quote contributes to the price the server will compute.
 *
 * These two figures are the ONLY thing the client tells the server about money, and they are inputs
 * rather than a price: the server derives both 5% charges, the customer total and the worker net from
 * them and nothing else. Keeping the mapping in its own file, free of database and Android types, is
 * what makes it executable in a plain JVM test -- the arithmetic that decides the fee base must be as
 * testable as the fee itself.
 *
 * WHY THIS IS NOT "A SECOND PRICING IMPLEMENTATION". Nothing here computes a rate, a deduction or a
 * net; there is no `0.05`, no `/10`, no `bps`. It converts the quote the two parties agreed into the
 * two whole-shilling amounts the server's contract takes. `JobMoney` still owns the display arithmetic
 * for screens that have no server price yet, and it is explicitly not the authority.
 */
object AcceptedQuoteAmounts {

    /** The largest whole-shilling amount a `Long` of UGX can hold exactly; matches the server bound. */
    const val MAX_SAFE_SHILLINGS: Long = 9_007_199_254_740_991L

    /**
     * The LABOUR the worker offered: `proposedRate * proposedHours`, rounded half-up once, whole UGX.
     *
     * Returns null when the quote cannot produce a whole positive shilling figure. A caller must treat
     * null as "ask the server for nothing" rather than substituting a guess -- the server refuses
     * zero, negative and fractional labour for exactly the same reason.
     */
    fun laborUgx(proposedRate: Double, proposedHours: Double): Long? {
        if (!proposedRate.isFinite() || proposedRate <= 0.0) return null
        if (!proposedHours.isFinite() || proposedHours <= 0.0) return null
        val product = proposedRate * proposedHours
        if (!product.isFinite() || product <= 0.0 || product > MAX_SAFE_SHILLINGS.toDouble()) return null
        val whole = kotlin.math.floor(product)
        // Half-up, decided on the exact fractional part rather than by adding 0.5 to a value already
        // near the representable limit.
        val rounded = if (product - whole >= 0.5) whole + 1.0 else whole
        if (rounded <= 0.0 || rounded > MAX_SAFE_SHILLINGS.toDouble()) return null
        return rounded.toLong()
    }

    /** Minor units in one shilling: `totalQuoteMinor` is stored in cents, everything else is UGX. */
    private const val MINOR_UNITS_PER_SHILLING: Long = 100L

    /**
     * The materials the customer reimburses: the agreed total less labour, whole UGX.
     *
     * A UNIT TRAP LIVES HERE, and this function exists partly to close it. The quote stores its agreed
     * total as `totalQuoteMinor` -- CENTS -- while labour is derived from `proposedRate * proposedHours`
     * in whole shillings. Subtracting one from the other without converting would report 100x the true
     * materials, so the minor-unit total is converted here and nowhere else. A quote of 25,000 x 2h has
     * a total of 5,000,000 cents = 50,000 UGX and materials of 0, not 4,950,000.
     *
     * Materials are outside the fee base by policy, so this figure never enters a deduction; it is
     * passed to the server only so the customer's total can be stated. A total below its own labour is
     * a contradiction rather than a discount, so it returns null instead of clamping to zero -- clamping
     * would silently turn a mispriced quote into a free materials line.
     */
    fun materialsUgx(totalQuoteMinor: Long, laborUgx: Long?): Long? {
        if (laborUgx == null) return null
        if (totalQuoteMinor <= 0L || totalQuoteMinor > MAX_SAFE_SHILLINGS) return null
        val totalWhole = totalQuoteMinor / MINOR_UNITS_PER_SHILLING
        if (totalWhole < laborUgx) return null
        return totalWhole - laborUgx
    }
}

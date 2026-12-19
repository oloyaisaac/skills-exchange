package com.example.data.pricing

import com.example.util.Money
import com.example.util.QuoteMoney

/** The explicit conversion from persisted minor-unit quote terms to the provider's whole-UGX API. */
object AcceptedQuoteAmounts {
    private const val MINOR_PER_UGX = 100L
    private const val MAX_SAFE_MINOR = 9_007_199_254_740_991L
    private const val MAX_SAFE_SHILLINGS = MAX_SAFE_MINOR / MINOR_PER_UGX

    /** Proposed rate is persisted as minor units per hour; never round the server's whole-UGX total. */
    fun laborUgx(proposedRateMinor: Long?, proposedHours: Double): Long? {
        val rateMinor = proposedRateMinor?.takeIf { it in 1L..MAX_SAFE_MINOR } ?: return null
        val rateMajor = Money.toMajorUnitsExact(rateMinor) ?: return null
        val totalMinor = QuoteMoney.wholeUgxTotalMinor(rateMajor, proposedHours) ?: return null
        if (totalMinor % MINOR_PER_UGX != 0L) return null
        return (totalMinor / MINOR_PER_UGX).takeIf { it in 1L..MAX_SAFE_SHILLINGS }
    }

    /** The provider's pricing API cannot preserve a fractional shilling, so refuse rather than truncate. */
    fun materialsUgx(totalQuoteMinor: Long?, laborUgx: Long?): Long? {
        val availableTotalMinor = totalQuoteMinor ?: return null
        if (laborUgx == null || availableTotalMinor !in 1L..MAX_SAFE_MINOR) return null
        if (availableTotalMinor % MINOR_PER_UGX != 0L) return null
        val totalWhole = availableTotalMinor / MINOR_PER_UGX
        if (totalWhole < laborUgx) return null
        return totalWhole - laborUgx
    }
}

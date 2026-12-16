package com.example.util

/** Local quote presentation/acceptance guard, not proof of an agreed price or payment. */
object QuoteMoney {
    private const val MAX_SAFE_MINOR = 9_007_199_254_740_991L

    /**
     * A migrated integer can still be non-positive, out of range or not round-trip through the
     * existing Double display. Rates and hours can also contain invalid legacy values. Do not
     * recompute or check the historical total against them; consistency and provenance need review.
     */
    fun isUsable(totalMinor: Long, rate: Double, hours: Double): Boolean =
        totalMinor in 1L..MAX_SAFE_MINOR && rate.isFinite() && rate > 0.0 &&
            hours.isFinite() && hours > 0.0 &&
            Money.toMinorUnits(Money.toMajorUnits(totalMinor)) == totalMinor
}

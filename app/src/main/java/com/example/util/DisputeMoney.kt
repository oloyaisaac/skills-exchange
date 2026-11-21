package com.example.util

/** Conversion at the legacy Firestore boundary; null means the amount must not be mirrored. */
object DisputeMoney {
    private const val MAX_EXACT_MINOR = 9_007_199_254_740_991L

    fun toFirestoreUgx(amountMinor: Long?): Double? {
        if (amountMinor == null || amountMinor !in -MAX_EXACT_MINOR..MAX_EXACT_MINOR) return null
        val ugx = Money.toMajorUnits(amountMinor)
        // Even safe integer minor units can collapse to the same large Double after division.
        return ugx.takeIf { Money.toMinorUnits(it) == amountMinor }
    }
}

package com.example.util

/** Conversion at the legacy Firestore boundary; null means the amount must not be mirrored. */
object DisputeMoney {
    private const val MAX_EXACT_MINOR = 9_007_199_254_740_991L

    /** Reject negative inputs before rounding, so a small negative cannot become a valid zero. */
    fun fromUgx(amount: Double): Long? {
        if (!amount.isFinite() || amount < 0.0) return null
        return Money.toMinorUnits(amount)?.takeIf { toFirestoreUgx(it) != null }
    }

    fun toFirestoreUgx(amountMinor: Long?): Double? {
        // A negative resolution/refund amount is not a valid amount to mirror; preserve the
        // legacy value locally for review instead of interpreting its sign or fabricating zero.
        if (amountMinor == null || amountMinor !in 0L..MAX_EXACT_MINOR) return null
        val ugx = Money.toMajorUnits(amountMinor)
        // Even safe integer minor units can collapse to the same large Double after division.
        return ugx.takeIf { Money.toMinorUnits(it) == amountMinor }
    }
}

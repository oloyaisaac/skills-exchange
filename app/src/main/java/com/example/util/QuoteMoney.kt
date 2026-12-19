package com.example.util

import java.math.BigDecimal
import java.math.RoundingMode

/** Local quote presentation/acceptance guard, not proof of an agreed price or payment. */
object QuoteMoney {
    private const val MAX_SAFE_MINOR = 9_007_199_254_740_991L
    private const val MINOR_UNITS_PER_UGX = 100L

    /**
     * Mirrors the connected callable: the hourly rate must be exact to a minor unit, and rate x hours
     * must be a positive whole-UGX amount whose minor-unit total stays within the safe wire range.
     * No rounding is used to turn a fractional-shilling proposal into a different agreement.
     */
    fun wholeUgxTotalMinor(rateMajor: Double, hours: Double): Long? {
        val rateMinor = Money.toMinorUnitsExact(rateMajor)
            ?.takeIf { it in 1L..MAX_SAFE_MINOR && Money.toMajorUnitsExact(it) != null }
            ?: return null
        if (!hours.isFinite() || hours <= 0.0) return null

        val wholeUgx = try {
            BigDecimal.valueOf(rateMajor)
                .multiply(BigDecimal.valueOf(hours))
                .setScale(0, RoundingMode.UNNECESSARY)
                .longValueExact()
        } catch (_: ArithmeticException) {
            return null
        }
        if (wholeUgx <= 0L || wholeUgx > MAX_SAFE_MINOR / MINOR_UNITS_PER_UGX) return null

        val totalMinor = try {
            Math.multiplyExact(wholeUgx, MINOR_UNITS_PER_UGX)
        } catch (_: ArithmeticException) {
            return null
        }
        return totalMinor.takeIf { Money.toMajorUnitsExact(it) != null }
    }

    /** Require the stored total to match the exact whole-UGX product, not just look well-formed. */
    fun isUsable(totalMinor: Long?, rateMinor: Long?, hours: Double): Boolean {
        val availableTotal = totalMinor ?: return false
        if (availableTotal !in 1L..MAX_SAFE_MINOR || availableTotal % MINOR_UNITS_PER_UGX != 0L) return false
        val rate = rateMinor?.takeIf { it in 1L..MAX_SAFE_MINOR } ?: return false
        val rateMajor = Money.toMajorUnitsExact(rate) ?: return false
        if (Money.toMajorUnitsExact(availableTotal) == null) return false
        return wholeUgxTotalMinor(rateMajor, hours) == availableTotal
    }
}

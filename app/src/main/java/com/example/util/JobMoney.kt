package com.example.util

import java.math.BigDecimal
import java.math.RoundingMode

/**
 * The local job-price calculator. Persisted money values and returned split fields are integer
 * hundredths of a UGX; hours remain a non-monetary decimal input. Whole-shilling rounding is applied
 * only at the existing MoMo/provider boundary, not by storing a second major-unit amount.
 */
object JobMoney {
    /** D-2026-11-24-48: total worker deduction rate, retained for server-parity checks. */
    const val PLATFORM_FEE_RATE = 0.10
    const val WORKER_COMMISSION_RATE = 0.05
    const val WORKER_MAINTENANCE_RATE = 0.05

    private const val MINOR_PER_UGX = 100L
    private const val MAX_SAFE_MINOR = 9_007_199_254_740_991L
    private const val MAX_SAFE_WHOLE_UGX = MAX_SAFE_MINOR / MINOR_PER_UGX
    private val MINOR_PER_UGX_DECIMAL = BigDecimal.valueOf(MINOR_PER_UGX)

    private val LABOR_ONLY_MATERIALS = setOf("RESIDENT", "NONE_NEEDED")

    data class Split(
        val laborTotalMinor: Long,
        val materialsSubtotalMinor: Long,
        val platformFeeMinor: Long,
        val grandTotalMinor: Long
    )

    fun isLaborOnly(materialsProvidedBy: String): Boolean = materialsProvidedBy in LABOR_ONLY_MATERIALS

    /**
     * Derives the local display split from the already-agreed quote total. The legacy quote total is
     * in minor units, while the payout callable accepts whole UGX; a sub-shilling total cannot cross
     * that provider boundary and is refused rather than truncated or repriced.
     */
    fun fromAcceptedQuote(
        totalQuoteMinor: Long,
        proposedRateMinor: Long?,
        proposedHours: Double
    ): Split? {
        if (totalQuoteMinor !in 1L..MAX_SAFE_MINOR || totalQuoteMinor % MINOR_PER_UGX != 0L) return null
        if (proposedRateMinor == null || proposedRateMinor !in 1L..MAX_SAFE_MINOR) return null
        if (!proposedHours.isFinite() || proposedHours <= 0.0) return null

        val laborTotalMinor = rateTimesHoursWholeUgxMinor(proposedRateMinor, proposedHours) ?: return null
        if (laborTotalMinor > totalQuoteMinor) return null
        val materialsMinor = totalQuoteMinor - laborTotalMinor
        val feeMinor = workerFeeMinor(laborTotalMinor) ?: return null
        return Split(
            laborTotalMinor = laborTotalMinor,
            materialsSubtotalMinor = materialsMinor,
            platformFeeMinor = feeMinor,
            grandTotalMinor = totalQuoteMinor
        )
    }

    /** Worker deduction breakdown in the same stored minor units; display only, never authority. */
    data class WorkerFeeBreakdown(
        val laborEarningsMinor: Long,
        val commissionMinor: Long,
        val maintenanceMinor: Long,
        val totalDeductionsMinor: Long,
        val expectedNetEarningsMinor: Long
    )

    fun workerFeeBreakdown(laborMinor: Long): WorkerFeeBreakdown? {
        if (laborMinor !in 1L..MAX_SAFE_MINOR) return null
        val total = workerFeeMinor(laborMinor) ?: return null
        val commissionWholeUgx = (total / MINOR_PER_UGX) / 2L
        val commission = commissionWholeUgx * MINOR_PER_UGX
        val maintenance = total - commission
        if (total > laborMinor) return null
        return WorkerFeeBreakdown(
            laborEarningsMinor = laborMinor,
            commissionMinor = commission,
            maintenanceMinor = maintenance,
            totalDeductionsMinor = total,
            expectedNetEarningsMinor = laborMinor - total
        )
    }

    /** Probe used by form copy only. The return value is a whole-UGX amount in minor units. */
    fun splitProbe(budget: Double): Long? = wholeUgxInputToMinor(budget)

    /**
     * Computes a new job split from user-entered major-unit amounts, returning only integer minor
     * units. New input follows the existing half-up whole-shilling pricing policy; the v35 migration
     * uses `Money.toMinorUnitsExact` instead and never applies this rounding to historical rows.
     */
    fun split(
        laborHours: Double,
        laborRate: Double,
        budget: Double,
        materialsProvidedBy: String
    ): Split? {
        if (!laborHours.isFinite() || laborHours <= 0.0) return null
        val laborRateMinor = Money.toMinorUnits(laborRate)
            ?.takeIf { it in 1L..MAX_SAFE_MINOR }
            ?: return null
        val budgetMinor = wholeUgxInputToMinor(budget) ?: return null
        val laborTotalMinor = rateTimesHoursWholeUgxMinor(laborRateMinor, laborHours) ?: return null
        if (laborTotalMinor == 0L) return null

        val materialsMinor = if (isLaborOnly(materialsProvidedBy)) {
            0L
        } else {
            (budgetMinor - laborTotalMinor).coerceAtLeast(0L)
        }
        if (materialsMinor > MAX_SAFE_MINOR - laborTotalMinor) return null
        val feeMinor = workerFeeMinor(laborTotalMinor) ?: return null
        return Split(
            laborTotalMinor = laborTotalMinor,
            materialsSubtotalMinor = materialsMinor,
            platformFeeMinor = feeMinor,
            grandTotalMinor = laborTotalMinor + materialsMinor
        )
    }

    private fun wholeUgxInputToMinor(amountUgx: Double): Long? {
        if (!amountUgx.isFinite() || amountUgx < 0.0 || amountUgx > MAX_SAFE_WHOLE_UGX.toDouble()) return null
        val whole = kotlin.math.floor(amountUgx)
        val rounded = if (amountUgx - whole >= 0.5) whole + 1.0 else whole
        if (rounded > MAX_SAFE_WHOLE_UGX.toDouble()) return null
        return rounded.toLong() * MINOR_PER_UGX
    }

    /** Rate is minor units per hour; provider collection supports whole UGX only. */
    private fun rateTimesHoursWholeUgxMinor(rateMinor: Long, hours: Double): Long? {
        if (rateMinor <= 0L || rateMinor > MAX_SAFE_MINOR || !hours.isFinite() || hours <= 0.0) return null
        val wholeUgx = try {
            BigDecimal.valueOf(rateMinor)
                .multiply(BigDecimal.valueOf(hours))
                .divide(MINOR_PER_UGX_DECIMAL, 0, RoundingMode.HALF_UP)
                .longValueExact()
        } catch (_: ArithmeticException) {
            return null
        }
        if (wholeUgx <= 0L || wholeUgx > MAX_SAFE_WHOLE_UGX) return null
        return wholeUgx * MINOR_PER_UGX
    }

    /** Calculates the worker's 10% deduction in minor units, half-up at the minor-unit boundary. */
    private fun workerFeeMinor(laborMinor: Long): Long? {
        if (laborMinor < 0L || laborMinor > MAX_SAFE_MINOR || laborMinor % MINOR_PER_UGX != 0L) return null
        val laborWholeUgx = laborMinor / MINOR_PER_UGX
        val feeWholeUgx = laborWholeUgx / 10 + if (laborWholeUgx % 10 >= 5L) 1L else 0L
        return feeWholeUgx * MINOR_PER_UGX
    }
}

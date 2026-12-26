package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Accepted-quote arithmetic keeps the persisted total in minor units and refuses provider loss. */
class AcceptedQuotePricingTest {
    private val unit = Money.MINOR_UNITS_PER_UNIT

    @Test
    fun `accepted total becomes the grand total without repricing`() {
        val split = JobMoney.fromAcceptedQuote(
            totalQuoteMinor = 400_000L * unit,
            proposedRateMinor = 200_000L * unit,
            proposedHours = 1.5
        )
        assertNotNull(split)
        assertEquals(400_000L * unit, split!!.grandTotalMinor)
    }

    @Test
    fun `labor cannot exceed the agreed whole shilling total`() {
        assertNull(JobMoney.fromAcceptedQuote(400_000L * unit, 200_000L * unit, 2.5))
        assertNotNull(JobMoney.fromAcceptedQuote(400_000L * unit, 200_000L * unit, 2.0))
    }

    @Test
    fun `components sum to the accepted amount and worker fee remains separate`() {
        val split = JobMoney.fromAcceptedQuote(400_000L * unit, 150_000L * unit, 2.0)!!
        assertEquals(300_000L * unit, split.laborTotalMinor)
        assertEquals(100_000L * unit, split.materialsSubtotalMinor)
        assertEquals(30_000L * unit, split.platformFeeMinor)
        assertEquals(split.grandTotalMinor, split.laborTotalMinor + split.materialsSubtotalMinor)
        assertEquals(400_000L * unit, split.grandTotalMinor)
    }

    @Test
    fun `provider-compatible quote components stay whole Uganda shillings`() {
        var checked = 0
        for (totalUgx in listOf(1L, 999L, 50_000L, 400_000L, 10_000_000L)) {
            val split = JobMoney.fromAcceptedQuote(totalUgx * unit, 33_333L * unit, 3.0) ?: continue
            checked++
            for (component in listOf(
                split.grandTotalMinor, split.laborTotalMinor,
                split.materialsSubtotalMinor, split.platformFeeMinor
            )) {
                assertEquals("$totalUgx produced a fractional shilling component: $component", 0L, component % unit)
            }
        }
        assertTrue("no case was actually priced", checked > 0)
    }

    @Test
    fun `inconsistent or fractional-shilling quote totals fail closed`() {
        assertNull(JobMoney.fromAcceptedQuote(50_000L * unit, 200_000L * unit, 2.0))
        assertNull(JobMoney.fromAcceptedQuote(5L * unit, 100L * unit, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(150L, 100L * unit, 1.0)) // 1.50 UGX cannot cross whole-UGX provider API
    }

    @Test
    fun `invalid rate total and hours are refused`() {
        assertNull(JobMoney.fromAcceptedQuote(0L, 100_000L * unit, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(-1L, 100_000L * unit, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(100_000L * unit, null, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(100_000L * unit, 0L, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(100_000L * unit, -1L, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(100_000L * unit, 100_000L * unit, 0.0))
        assertNull(JobMoney.fromAcceptedQuote(100_000L * unit, 100_000L * unit, Double.NaN))
    }
}

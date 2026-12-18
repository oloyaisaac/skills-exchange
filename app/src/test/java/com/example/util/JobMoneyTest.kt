package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Job split behavior; persisted components are integer hundredths of a UGX. */
class JobMoneyTest {
    private val minorPerUgx = Money.MINOR_UNITS_PER_UNIT

    @Test
    fun `every persisted component is an integer minor-unit amount`() {
        val split = JobMoney.split(1.5, 277_500.0, 455_840.0, "WORKER")!!
        for (amount in listOf(split.laborTotalMinor, split.materialsSubtotalMinor, split.platformFeeMinor, split.grandTotalMinor)) {
            assertTrue("$amount must be expressed in whole minor units", amount >= 0L)
        }
        assertEquals(41_625_000L, split.laborTotalMinor)
        assertEquals(3_959_000L, split.materialsSubtotalMinor)
        assertEquals(4_162_500L, split.platformFeeMinor)
        assertEquals(45_584_000L, split.grandTotalMinor)
    }

    @Test
    fun `total is the sum of rounded components and excludes the worker fee`() {
        val split = JobMoney.split(3.0, 33_333.0, 150_000.0, "WORKER")!!
        assertEquals(split.grandTotalMinor, split.laborTotalMinor + split.materialsSubtotalMinor)
        assertEquals(0L, split.grandTotalMinor % minorPerUgx)
        assertTrue(split.platformFeeMinor > 0L)
    }

    @Test
    fun `resident supplied materials are never charged`() {
        for (supplier in listOf("RESIDENT", "NONE_NEEDED")) {
            val split = JobMoney.split(2.0, 25_000.0, 500_000.0, supplier)!!
            assertEquals(0L, split.materialsSubtotalMinor)
        }
    }

    @Test
    fun `budget below labor never creates negative materials`() {
        val split = JobMoney.split(4.0, 25_000.0, 30_000.0, "WORKER")!!
        assertEquals(0L, split.materialsSubtotalMinor)
        assertTrue(split.grandTotalMinor >= 0L)
    }

    @Test
    fun `worker fee is computed in minor units and is not in the customer total`() {
        val split = JobMoney.split(1.0, 25_005.0, 100_000.0, "RESIDENT")!!
        assertEquals(250_100L, split.platformFeeMinor) // UGX 2,500.5 rounds half-up to UGX 2,501.
        assertEquals(2_500_500L, split.laborTotalMinor)
        assertEquals(split.laborTotalMinor, split.grandTotalMinor)
    }

    @Test
    fun `new fractional rate is rounded to stored precision before whole shilling pricing`() {
        val split = JobMoney.split(1.0, 25_000.49, 100_000.0, "RESIDENT")!!
        assertEquals(2_500_000L, split.laborTotalMinor)
        assertEquals(split.laborTotalMinor, split.grandTotalMinor)
    }

    @Test
    fun `invalid and unrepresentable inputs fail closed`() {
        for (bad in listOf(Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY, -1.0, 9_007_199_254_740_992.0)) {
            assertNull(JobMoney.split(bad, 1.0, 1.0, "WORKER"))
            assertNull(JobMoney.split(1.0, bad, 1.0, "WORKER"))
            assertNull(JobMoney.split(1.0, 1.0, bad, "WORKER"))
        }
        assertNull(JobMoney.split(0.01, 0.01, 100.0, "RESIDENT"))
        val maxWholeUgx = (9_007_199_254_740_991L / minorPerUgx).toDouble()
        val maxMinor = (maxWholeUgx.toLong() * minorPerUgx)
        val atCeiling = JobMoney.split(1.0, maxWholeUgx, 0.0, "RESIDENT")!!
        assertEquals(maxMinor, atCeiling.grandTotalMinor)
        val materialsAtCeiling = JobMoney.split(1.0, 5.0, maxWholeUgx, "WORKER")!!
        assertEquals(maxMinor, materialsAtCeiling.grandTotalMinor)
        assertNull(JobMoney.split(1.0, maxWholeUgx + 1.0, 0.0, "RESIDENT"))
        assertNull(JobMoney.split(2.0, maxWholeUgx, 0.0, "RESIDENT"))
    }

    @Test
    fun `large odd shilling value and fee are computed with safe integer arithmetic`() {
        val laborWholeUgx = 8_000_000_000_005L
        val split = JobMoney.split(1.0, laborWholeUgx.toDouble(), 0.0, "RESIDENT")!!
        val laborMinor = laborWholeUgx * minorPerUgx
        val feeWholeUgx = laborWholeUgx / 10 + if (laborWholeUgx % 10 >= 5L) 1L else 0L
        assertEquals(laborMinor, split.laborTotalMinor)
        assertEquals(feeWholeUgx * minorPerUgx, split.platformFeeMinor)
        assertEquals(laborMinor, split.grandTotalMinor)
    }
}

package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * D-2026-11-24-48: the owner's approved worker-deduction policy, pinned in the client.
 *
 * The policy, which this file asserts rather than describes:
 *
 *   customer pays   labour + materials, NO platform fee
 *   worker pays     5% commission + 5% maintenance, both on LABOUR only
 *   worker receives gross less 10%
 *
 * These are DISPLAY figures. The server's `priceJobQuote` is the authority and a worker is never paid
 * according to this code; it exists so a screen can show the breakdown before the server has priced
 * the job. If these ever disagree with `functions/test/workerDeductedQuote.test.mjs`, the client is
 * wrong.
 */
class WorkerFeeBreakdownTest {

    @Test
    fun `the approved worked example, 100,000 labour yields 5,000 plus 5,000 and 90,000 net`() {
        val breakdown = JobMoney.workerFeeBreakdown(100_000L)!!
        assertEquals(100_000L, breakdown.laborEarnings)
        assertEquals(5_000L, breakdown.commission)
        assertEquals(5_000L, breakdown.maintenance)
        assertEquals(10_000L, breakdown.totalDeductions)
        assertEquals(90_000L, breakdown.expectedNetEarnings)
    }

    @Test
    fun `the two components always reconstruct the total deduction`() {
        // A one-shilling gap here is a worker whose payslip does not add up.
        for (labour in 1L..20_000L) {
            val b = JobMoney.workerFeeBreakdown(labour)!!
            assertEquals("components must sum at $labour", b.totalDeductions, b.commission + b.maintenance)
            assertEquals("net must derive at $labour", b.expectedNetEarnings, b.laborEarnings - b.totalDeductions)
        }
    }

    @Test
    fun `rounding is half-up on the total, with the odd shilling on maintenance`() {
        // Same rule as the server and as D-2026-11-19-3. Rounding each 5% separately would give
        // 0 + 0 = 0 at 5 UGX against a true 0.5 -> 1.
        val five = JobMoney.workerFeeBreakdown(5L)!!
        assertEquals(1L, five.totalDeductions)
        assertEquals(0L, five.commission)
        assertEquals(1L, five.maintenance)

        val fifteen = JobMoney.workerFeeBreakdown(15L)!!
        assertEquals(2L, fifteen.totalDeductions)
        assertEquals(1L, fifteen.commission)
        assertEquals(1L, fifteen.maintenance)

        val hundredFive = JobMoney.workerFeeBreakdown(105L)!!
        assertEquals(11L, hundredFive.totalDeductions)
        assertEquals(5L, hundredFive.commission)
        assertEquals(6L, hundredFive.maintenance)
    }

    @Test
    fun `the customer's split carries no fee in the total`() {
        // The half of the policy the resident sees. 100,000 labour and 40,000 materials must total
        // 140,000 -- not 154,000.
        val split = JobMoney.split(
            laborHours = 2.0,
            laborRate = 50_000.0,
            budget = 140_000.0,
            materialsProvidedBy = "WORKER"
        )
        assertNotNull(split)
        val s = split!!
        assertEquals(100_000.0, s.laborTotal, 0.0)
        assertEquals(40_000.0, s.materialsSubtotal, 0.0)
        assertEquals(140_000.0, s.grandTotal, 0.0)
        // The fee is still computed (the worker's breakdown shows it) but is NOT added to the total.
        assertEquals(10_000.0, s.platformFee, 0.0)
        assertEquals(s.grandTotal, s.laborTotal + s.materialsSubtotal, 0.0)
    }

    @Test
    fun `zero, negative and unsafe labour is refused rather than priced`() {
        assertNull(JobMoney.workerFeeBreakdown(0L))
        assertNull(JobMoney.workerFeeBreakdown(-1L))
    }
}

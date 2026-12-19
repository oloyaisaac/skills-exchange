package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** Client disclosure arithmetic in persisted minor units; the server remains payout authority. */
class WorkerFeeBreakdownTest {
    private val unit = Money.MINOR_UNITS_PER_UNIT

    @Test
    fun `the worked example keeps worker deductions separate from the customer total`() {
        val breakdown = JobMoney.workerFeeBreakdown(100_000L * unit)!!
        assertEquals(100_000L * unit, breakdown.laborEarningsMinor)
        assertEquals(5_000L * unit, breakdown.commissionMinor)
        assertEquals(5_000L * unit, breakdown.maintenanceMinor)
        assertEquals(10_000L * unit, breakdown.totalDeductionsMinor)
        assertEquals(90_000L * unit, breakdown.expectedNetEarningsMinor)
    }

    @Test
    fun `commission and maintenance reconstruct the whole shilling deduction`() {
        for (laborWholeUgx in 1L..20_000L) {
            val laborMinor = laborWholeUgx * unit
            val b = JobMoney.workerFeeBreakdown(laborMinor)!!
            assertEquals(b.totalDeductionsMinor, b.commissionMinor + b.maintenanceMinor)
            assertEquals(b.expectedNetEarningsMinor, b.laborEarningsMinor - b.totalDeductionsMinor)
        }
    }

    @Test
    fun `half up is applied to the whole shilling deduction`() {
        val five = JobMoney.workerFeeBreakdown(5L * unit)!!
        assertEquals(1L * unit, five.totalDeductionsMinor)
        assertEquals(0L, five.commissionMinor)
        assertEquals(1L * unit, five.maintenanceMinor)

        val fifteen = JobMoney.workerFeeBreakdown(15L * unit)!!
        assertEquals(2L * unit, fifteen.totalDeductionsMinor)
        assertEquals(1L * unit, fifteen.commissionMinor)
        assertEquals(1L * unit, fifteen.maintenanceMinor)

        val hundredFive = JobMoney.workerFeeBreakdown(105L * unit)!!
        assertEquals(11L * unit, hundredFive.totalDeductionsMinor)
        assertEquals(5L * unit, hundredFive.commissionMinor)
        assertEquals(6L * unit, hundredFive.maintenanceMinor)
    }

    @Test
    fun `customer split stores labor and materials in minor units and excludes the worker fee`() {
        val split = JobMoney.split(2.0, 50_000.0, 140_000.0, "WORKER")
        assertNotNull(split)
        val s = split!!
        assertEquals(100_000L * unit, s.laborTotalMinor)
        assertEquals(40_000L * unit, s.materialsSubtotalMinor)
        assertEquals(140_000L * unit, s.grandTotalMinor)
        assertEquals(10_000L * unit, s.platformFeeMinor)
        assertEquals(s.grandTotalMinor, s.laborTotalMinor + s.materialsSubtotalMinor)
    }

    @Test
    fun `zero negative fractional shilling and unsafe labor do not produce a worker fee`() {
        assertNull(JobMoney.workerFeeBreakdown(0L))
        assertNull(JobMoney.workerFeeBreakdown(-1L))
        assertNull(JobMoney.workerFeeBreakdown(1L))
    }
}

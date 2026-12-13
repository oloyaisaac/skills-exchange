package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * R05-P2-03: the job split is whole shillings and internally consistent.
 *
 * `momoCollection` refuses a grand total that is not a whole number of UGX, and the screens show
 * labour + materials + fee separately. Both are only true if rounding happens once per component
 * and the total is the sum of the rounded components — never a separate rounding of an unrounded
 * sum.
 */
class JobMoneyTest {

    @Test
    fun `every component and the total are whole shillings`() {
        val split = JobMoney.split(laborHours = 1.5, laborRate = 277_500.0, budget = 455_840.0, materialsProvidedBy = "WORKER")!!
        for (amount in listOf(split.laborTotal, split.materialsSubtotal, split.platformFee, split.grandTotal)) {
            assertEquals("$amount must be a whole shilling", amount, Math.rint(amount), 0.0)
        }
    }

    @Test
    fun `total is the sum of the rounded components, with no fee added`() {
        val split = JobMoney.split(laborHours = 3.0, laborRate = 33_333.0, budget = 150_000.0, materialsProvidedBy = "WORKER")!!
        // D-2026-11-24-48: the customer's total is labour + materials. The fee is the WORKER's
        // deduction and is deliberately NOT a term here -- adding it was the customer surcharge.
        assertEquals(split.grandTotal, split.laborTotal + split.materialsSubtotal, 0.0)
    }

    @Test
    fun `resident-supplied materials are never charged`() {
        for (supplier in listOf("RESIDENT", "NONE_NEEDED")) {
            val split = JobMoney.split(laborHours = 2.0, laborRate = 25_000.0, budget = 500_000.0, materialsProvidedBy = supplier)!!
            assertEquals(0.0, split.materialsSubtotal, 0.0)
        }
    }

    @Test
    fun `a budget below labour never creates negative materials`() {
        val split = JobMoney.split(laborHours = 4.0, laborRate = 25_000.0, budget = 30_000.0, materialsProvidedBy = "WORKER")!!
        assertEquals(0.0, split.materialsSubtotal, 0.0)
        assertTrue(split.materialsSubtotal >= 0.0)
    }

    @Test
    fun `the platform fee is ten percent of labour, rounded, and is not in the customer total`() {
        val split = JobMoney.split(laborHours = 1.0, laborRate = 25_005.0, budget = 100_000.0, materialsProvidedBy = "RESIDENT")!!
        assertEquals(2_501.0, split.platformFee, 0.0) // 2,500.5 rounds to 2,501
        assertEquals(25_005.0, split.laborTotal, 0.0)
        // The fee is still computed (the worker's breakdown shows it) but the resident pays 25,005.
        // This asserted 27,506 before D-2026-11-24-48, which is the surcharge the policy retired.
        assertEquals(25_005.0, split.grandTotal, 0.0)
    }

    @Test
    fun `a fractional rate is rounded before anything is collected`() {
        val split = JobMoney.split(laborHours = 1.0, laborRate = 25_000.49, budget = 100_000.0, materialsProvidedBy = "RESIDENT")!!
        assertEquals(25_000.0, split.laborTotal, 0.0)
        // No fee term in the customer's total (D-2026-11-24-48); this was 27,500.
        assertEquals(25_000.0, split.grandTotal, 0.0)
    }

    @Test
    fun `invalid and unrepresentable inputs fail without fabricated totals`() {
        for (bad in listOf(Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY, -1.0, 9_007_199_254_740_992.0)) {
            assertNull(JobMoney.split(bad, 1.0, 1.0, "WORKER"))
            assertNull(JobMoney.split(1.0, bad, 1.0, "WORKER"))
            assertNull(JobMoney.split(1.0, 1.0, bad, "WORKER"))
        }
        assertNull(JobMoney.split(0.01, 0.01, 100.0, "RESIDENT"))
        assertNull(JobMoney.split(9_007_199_254_740_991.0, 2.0, 0.0, "RESIDENT"))
        // D-2026-11-24-48 CHANGED TWO OF THESE FROM `assertNull` TO VALID, and the reason matters.
        //
        // Both used to overflow because the 10% fee was added to the customer's total: labour at
        // MAX_SAFE plus any fee exceeded the safe range, and so did MAX_SAFE of materials plus the fee.
        // With the fee no longer in that sum, `labour = MAX_SAFE, materials = 0` totals exactly
        // MAX_SAFE, and `labour = 5, materials = MAX_SAFE - 5` does too. They are representable, so
        // refusing them would be the inaccuracy now -- these assert the boundary holds instead.
        val atCeiling = JobMoney.split(1.0, 9_007_199_254_740_991.0, 0.0, "RESIDENT")!!
        assertEquals(9_007_199_254_740_991.0, atCeiling.grandTotal, 0.0)
        val materialsAtCeiling = JobMoney.split(1.0, 5.0, 9_007_199_254_740_991.0, "WORKER")!!
        assertEquals(9_007_199_254_740_991.0, materialsAtCeiling.grandTotal, 0.0)
        // Inputs that are genuinely unrepresentable are still refused, so the boundary is a real check
        // and not a hole opened by removing the fee term.
        //
        // NOTE ON A CASE THAT NO LONGER EXISTS, because my first attempt at this line was wrong. The
        // old test also asserted `split(1.0, 5.0, MAX_SAFE, "WORKER")` returns null. It did, because
        // labour + materials + fee came to MAX_SAFE + 1. Without the fee term that sum is exactly
        // MAX_SAFE. With "RESIDENT" the materials are zero, so nothing overflows at all -- which is
        // what CI caught on my first fix (JobMoneyTest.kt:90). The refused cases below are the ones
        // that actually leave the safe range.
        assertNull(JobMoney.split(1.0, 9_007_199_254_740_992.0, 0.0, "RESIDENT")) // labour > MAX_SAFE
        assertNull(JobMoney.split(2.0, 9_007_199_254_740_991.0, 0.0, "RESIDENT")) // labour * 2 > MAX_SAFE

        // THE MATERIALS-OVERFLOW BRANCH IS NOW UNREACHABLE, and saying so is better than asserting a
        // case that cannot occur. `materials = budget - labour` can only push the total past MAX_SAFE
        // if `budget > MAX_SAFE`, which the input check already rejects -- so once the fee left the
        // total, no reachable input hits `materialsSubtotal > MAX_SAFE - labourTotal`. It is kept in
        // `JobMoney.split` as a cheap invariant, not as a live guard.
        //
        // (Scanned: rates MAX-1, MAX-100, MAX/2, MAX/4 and 1e15 against budgets MAX, MAX-1 and 1e15
        // all price successfully rather than being refused, which is the expected behaviour.)
    }

    @Test
    fun `large odd labor value and fee are computed with safe integer arithmetic`() {
        val labor = 8_000_000_000_000_005L
        val split = JobMoney.split(1.0, labor.toDouble(), 0.0, "RESIDENT")!!
        val fee = labor / 10 + 1
        assertEquals(labor.toDouble(), split.laborTotal, 0.0)
        assertEquals(fee.toDouble(), split.platformFee, 0.0)
        // The customer's total is the labour alone; the worker's net is labour - fee.
        assertEquals(labor.toDouble(), split.grandTotal, 0.0)
    }
}

package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * N1: an accepted quote must become the price the resident is actually charged.
 *
 * The defect these describe: the quote was accepted with no financial effect. The job kept the
 * grand total it was created with, and `EscrowAndProofSheet` charges `job.grandTotal`, so a worker
 * quoting 400,000 on a 250,000 job was paid out of a 250,000 escrow while being told the quote had
 * been accepted.
 */
class AcceptedQuotePricingTest {

    @Test
    fun `the accepted total becomes the grand total, not the original budget`() {
        // Worker quotes 400,000 for a job the resident created at 250,000, at 1.5h x 200,000
        // (labour 300,000 + fee 30,000 + materials 70,000 = 400,000).
        val split = JobMoney.fromAcceptedQuote(
            totalQuoteMinor = 400_000L,
            proposedRate = 200_000.0,
            proposedHours = 1.5
        )
        assertNotNull(split)
        assertEquals(400_000.0, split!!.grandTotal, 0.0)
    }

    @Test
    fun `labour plus its fee cannot exceed the agreed total`() {
        // 2h x 200,000 is 400,000 of labour, and the 10% fee pushes the parts past the 400,000 the
        // resident agreed to. There is no non-negative materials term, so it is refused rather than
        // charged at a total nobody agreed to.
        assertNull(JobMoney.fromAcceptedQuote(400_000L, 200_000.0, 2.0))
    }

    @Test
    fun `the components sum back to the accepted total exactly`() {
        // 2h x 150,000 = 300,000 labour, fee 30,000, so materials = 400,000 - 330,000 = 70,000.
        val split = JobMoney.fromAcceptedQuote(400_000L, 150_000.0, 2.0)!!
        assertEquals(300_000.0, split.laborTotal, 0.0)
        assertEquals(30_000.0, split.platformFee, 0.0)
        assertEquals(70_000.0, split.materialsSubtotal, 0.0)
        assertEquals(
            split.grandTotal,
            split.laborTotal + split.materialsSubtotal + split.platformFee,
            0.0
        )
    }

    @Test
    fun `a whole-shilling quote stays a whole number of shillings`() {
        // The provider refuses fractional shillings, so no component may introduce one.
        var checked = 0
        for (total in listOf(1L, 999L, 50_000L, 400_000L, 10_000_000L)) {
            val split = JobMoney.fromAcceptedQuote(total, 33_333.0, 3.0) ?: continue
            checked++
            for (component in listOf(
                split.grandTotal, split.laborTotal, split.materialsSubtotal, split.platformFee
            )) {
                assertEquals("$total produced a fractional component: $component",
                    component, Math.floor(component), 0.0)
            }
        }
        // Guard against the loop silently skipping everything and passing vacuously.
        assertTrue("no case was actually priced", checked > 0)
    }

    @Test
    fun `a quote that cannot be split consistently is refused, never silently repriced`() {
        // Labour alone exceeds the agreed total: there is no non-negative materials component.
        assertNull(JobMoney.fromAcceptedQuote(50_000L, 200_000.0, 2.0))
        // A total below its own 10% fee.
        assertNull(JobMoney.fromAcceptedQuote(5L, 100.0, 1.0))
    }

    @Test
    fun `nonsense inputs are refused rather than producing a price`() {
        assertNull(JobMoney.fromAcceptedQuote(0L, 100_000.0, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(-1L, 100_000.0, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(100_000L, Double.NaN, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(100_000L, 100_000.0, 0.0))
        assertNull(JobMoney.fromAcceptedQuote(100_000L, 0.0, 1.0))
        assertNull(JobMoney.fromAcceptedQuote(100_000L, Double.POSITIVE_INFINITY, 1.0))
    }
}

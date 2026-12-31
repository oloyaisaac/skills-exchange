package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * AUDIT-W-QUOTE-UI: pure-JVM coverage for [QuoteProposalValidators].
 *
 * Mirrors the secured backend's exact-rate and whole-UGX-total contract for form UX only —
 * the repository boundary stays the real authorizer. Covers required/optional fields, invalid
 * numerics, exact totals, and backend-result messaging.
 */
@RunWith(JUnit4::class)
class QuoteProposalValidatorsTest {

    @Test
    fun `valid rate is accepted when exactly representable in minor units`() {
        assertNull(QuoteProposalValidators.validateRate("15000"))
        assertNull(QuoteProposalValidators.validateRate(" 15,000 "))
        assertNull(QuoteProposalValidators.validateRate("12.5"))
        assertNull(QuoteProposalValidators.validateRate("12.50"))
        assertNull(QuoteProposalValidators.validateRate("1.13"))
    }

    @Test
    fun `invalid rate is rejected`() {
        assertNotNull(QuoteProposalValidators.validateRate(""))
        assertNotNull(QuoteProposalValidators.validateRate("   "))
        assertNotNull(QuoteProposalValidators.validateRate("0"))
        assertNotNull(QuoteProposalValidators.validateRate("-5000"))
        assertNotNull(QuoteProposalValidators.validateRate("abc"))
        assertNotNull(QuoteProposalValidators.validateRate("NaN"))
        assertNotNull(QuoteProposalValidators.validateRate("Infinity"))
        assertNotNull(QuoteProposalValidators.validateRate("-Infinity"))
        assertNotNull(QuoteProposalValidators.validateRate("1.125"))
        assertNotNull(QuoteProposalValidators.validateRate("1e300"))
    }

    @Test
    fun `valid hours are accepted`() {
        assertNull(QuoteProposalValidators.validateHours("3"))
        assertNull(QuoteProposalValidators.validateHours("2.5"))
    }

    @Test
    fun `invalid hours are rejected`() {
        assertNotNull(QuoteProposalValidators.validateHours(""))
        assertNotNull(QuoteProposalValidators.validateHours("0"))
        assertNotNull(QuoteProposalValidators.validateHours("-2"))
        assertNotNull(QuoteProposalValidators.validateHours("two"))
        assertNotNull(QuoteProposalValidators.validateHours("NaN"))
        assertNotNull(QuoteProposalValidators.validateHours("Infinity"))
    }

    @Test
    fun `notes are optional but length-capped`() {
        assertNull(QuoteProposalValidators.validateNotes(""))
        assertNull(QuoteProposalValidators.validateNotes("I can complete the repair today."))
        assertNotNull(
            QuoteProposalValidators.validateNotes("x".repeat(QuoteProposalValidators.MAX_NOTES_LENGTH + 1)),
        )
    }

    @Test
    fun `form blocker requires rate and hours`() {
        assertNull(QuoteProposalValidators.quoteFormBlocker("15000", "3", ""))
        assertNotNull(QuoteProposalValidators.quoteFormBlocker("", "3", ""))
        assertNotNull(QuoteProposalValidators.quoteFormBlocker("15000", "", ""))
        assertNotNull(QuoteProposalValidators.quoteFormBlocker("0", "3", ""))
        assertNotNull(QuoteProposalValidators.quoteFormBlocker("1.125", "1", ""))
        assertNotNull(QuoteProposalValidators.quoteFormBlocker("1.13", "1", ""))
        assertNull(QuoteProposalValidators.quoteFormBlocker("1.13", "100", ""))
        assertNotNull(QuoteProposalValidators.quoteFormBlocker("0.1", "0.2", ""))
        assertNotNull(QuoteProposalValidators.quoteFormBlocker("15000", "-1", ""))
    }

    @Test
    fun `safe total multiplies rate by hours`() {
        assertEquals(45000.0, QuoteProposalValidators.safeTotal("15000", "3")!!, 0.001)
        assertNull(QuoteProposalValidators.safeTotal("", "3"))
        assertNull(QuoteProposalValidators.safeTotal("15000", "abc"))
        assertNull(QuoteProposalValidators.safeTotal("0", "3"))
        assertNull(QuoteProposalValidators.safeTotal("-5", "3"))
    }

    @Test
    fun `total formats from minor units with grouping`() {
        assertEquals("UGX 45,000.00", QuoteProposalValidators.formatUgxTotal(4_500_000L))
        assertEquals("UGX 80.25", QuoteProposalValidators.formatUgxTotal(8_025L))
        assertEquals("UGX —", QuoteProposalValidators.formatUgxTotal(null))
    }

    @Test
    fun `preview follows the callable exact-rate and whole-UGX total contract`() {
        assertNotNull(QuoteProposalValidators.validateRate("1.125"))
        assertNull(QuoteProposalValidators.previewMinor("1.125", "8"))
        assertNull(QuoteProposalValidators.previewMinor("1.13", "1"))
        assertEquals(11_300L, QuoteProposalValidators.previewMinor("1.13", "100"))
        assertEquals("UGX 113.00", QuoteProposalValidators.formatUgxTotal(QuoteProposalValidators.previewMinor("1.13", "100")))
        assertNull(QuoteProposalValidators.previewMinor("100.5", "1"))
        assertEquals(4_500_000L, QuoteProposalValidators.previewMinor("15,000", "3"))
        // Fractional-UGX totals, out-of-range totals, missing values, and non-positive hours all refuse.
        assertNull(QuoteProposalValidators.previewMinor("0.1", "0.2"))
        assertNull(QuoteProposalValidators.previewMinor("1e300", "2"))
        assertNull(QuoteProposalValidators.previewMinor("", "3"))
        assertNull(QuoteProposalValidators.previewMinor("15000", "0"))
        assertNull(QuoteProposalValidators.previewMinor("0.001", "0.1"))
    }

    @Test
    fun `preview accepts only exact whole-UGX products matching the callable contract`() {
        val valid = listOf(
            Triple("0.29", "100", 2_900L),
            Triple("1.00", "3", 300L),
            Triple("1.13", "100", 11_300L),
            Triple("2.67", "100", 26_700L),
            Triple("12345.6", "5", 6_172_800L),
            Triple("999.99", "100", 9_999_900L)
        )
        for ((rate, hours, expectedMinor) in valid) {
            assertEquals("rate $rate hours $hours", expectedMinor, QuoteProposalValidators.previewMinor(rate, hours))
        }
        val fractionalOrInvalid = listOf(
            "0.29" to "0.1", "1.13" to "1", "2.67" to "3", "3333.33" to "3", "12345.6" to "0.1"
        )
        for ((rate, hours) in fractionalOrInvalid) {
            assertNull("rate $rate hours $hours", QuoteProposalValidators.previewMinor(rate, hours))
        }
    }

    @Test
    fun `every backend result maps to a readable message`() {
        assertEquals(
            "Quote submitted successfully.",
            QuoteProposalValidators.submissionResultMessage("Success"),
        )
        assertEquals(
            "You already have a pending quote for this job.",
            QuoteProposalValidators.submissionResultMessage("DuplicatePendingQuote"),
        )
        assertEquals(
            "This job is no longer accepting quotes.",
            QuoteProposalValidators.submissionResultMessage("InvalidJobState"),
        )
        assertEquals(
            "You cannot quote your own job.",
            QuoteProposalValidators.submissionResultMessage("SelfQuoteForbidden"),
        )
        assertEquals(
            "Sign in to submit a quote, then try again.",
            QuoteProposalValidators.submissionResultMessage("NotAuthenticated"),
        )
        assertEquals(
            "Enter a rate that can be represented exactly to two decimal places.",
            QuoteProposalValidators.submissionResultMessage("InvalidRate"),
        )
        assertEquals(
            "Rate times hours must be a positive whole-UGX total within the supported range.",
            QuoteProposalValidators.submissionResultMessage("InvalidTotal"),
        )
        assertEquals(
            "Quote submission failed. Please try again.",
            QuoteProposalValidators.submissionResultMessage("SomethingUnknown"),
        )
    }
}

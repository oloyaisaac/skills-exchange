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
 * Mirrors the secured backend contract (finite rate/hours > 0) for form UX only —
 * the repository boundary stays the real authorizer. Covers required/optional
 * fields, invalid numerics, safe totals, and backend-result messaging.
 */
@RunWith(JUnit4::class)
class QuoteProposalValidatorsTest {

    @Test
    fun `valid rate is accepted`() {
        assertNull(QuoteProposalValidators.validateRate("15000"))
        assertNull(QuoteProposalValidators.validateRate(" 15,000 "))
        assertNull(QuoteProposalValidators.validateRate("12.5"))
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
    fun `preview uses the storage rounding rule, not truncation`() {
        // R04: the preview used to truncate. 1.125 x 1 h previewed as "UGX 1" while the repository
        // stored 113 minor units and announced UGX 1.13. The preview must be the stored amount.
        assertEquals(113L, QuoteProposalValidators.previewMinor("1.125", "1"))
        assertEquals("UGX 1.13", QuoteProposalValidators.formatUgxTotal(QuoteProposalValidators.previewMinor("1.125", "1")))
        // Binary-exact half away from zero, the same rule migration 27->28 and Money.toMinorUnits use.
        assertEquals(10_050L, QuoteProposalValidators.previewMinor("100.5", "1"))
        assertEquals(4_500_000L, QuoteProposalValidators.previewMinor("15,000", "3"))
        // A total that cannot be represented must be refused, not rounded into a plausible number.
        assertNull(QuoteProposalValidators.previewMinor("1e300", "2"))
        assertNull(QuoteProposalValidators.previewMinor("", "3"))
        assertNull(QuoteProposalValidators.previewMinor("15000", "0"))
        // The repository refuses a total below one minor unit; the preview must agree rather than
        // render "UGX 0.00" for a pair Submit would reject.
        assertNull(QuoteProposalValidators.previewMinor("0.001", "0.1"))
    }

    @Test
    fun `preview and stored conversion agree for every value the sheet can produce`() {
        val rates = listOf("0.29", "1.005", "1.125", "2.675", "3333.33", "12345.6", "999.99")
        val hours = listOf("0.1", "0.3", "1", "2.5", "3", "7")
        for (rate in rates) for (hour in hours) {
            val preview = QuoteProposalValidators.previewMinor(rate, hour)
            val stored = Money.toMinorUnits(rate.toDouble() * hour.toDouble())
            assertEquals("rate $rate hours $hour", stored, preview)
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
            "Quote submission failed. Please try again.",
            QuoteProposalValidators.submissionResultMessage("SomethingUnknown"),
        )
    }
}

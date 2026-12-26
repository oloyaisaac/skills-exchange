package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import com.example.data.pricing.AcceptedQuoteAmounts

class QuoteMoneyTest {
    @Test
    fun `whole UGX submission total matches the connected callable without rounding`() {
        assertEquals(11_300L, QuoteMoney.wholeUgxTotalMinor(1.13, 100.0))
        assertEquals(4_500_000L, QuoteMoney.wholeUgxTotalMinor(15_000.0, 3.0))
        assertNull(QuoteMoney.wholeUgxTotalMinor(1.13, 1.0))
        assertNull(QuoteMoney.wholeUgxTotalMinor(1.125, 8.0))
        assertNull(QuoteMoney.wholeUgxTotalMinor(1e-7, 1e7))
        assertNull(QuoteMoney.wholeUgxTotalMinor(0.1, 0.2))
    }

    @Test
    fun `acceptance guard requires representable terms and a matching exact total`() {
        assertTrue(QuoteMoney.isUsable(5_000_000L, 2_500_000L, 2.0))
        assertTrue(QuoteMoney.isUsable(11_300L, 113L, 100.0))
        assertFalse(QuoteMoney.isUsable(10_000L, 113L, 100.0))
        assertFalse(QuoteMoney.isUsable(113L, 113L, 1.0))
        assertFalse(QuoteMoney.isUsable(9007199254740992L, 1L, 1.0))
        for (total in listOf(0L, -1L, Long.MIN_VALUE, Long.MAX_VALUE)) {
            assertFalse("total $total", QuoteMoney.isUsable(total, 100L, 1.0))
        }
        for (value in listOf(0.0, -1.0, Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY)) {
            assertFalse("hours $value", QuoteMoney.isUsable(100L, 100L, value))
        }
    }

    @Test
    fun `unavailable migrated total cannot be accepted or priced for provider`() {
        assertFalse(QuoteMoney.isUsable(null, 113L, 100.0))
        assertNull(AcceptedQuoteAmounts.materialsUgx(null, 100L))
    }
}

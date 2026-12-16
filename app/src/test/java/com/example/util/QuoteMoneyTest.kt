package com.example.util

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class QuoteMoneyTest {
    @Test
    fun `acceptance guard rejects unusable legacy values without repricing`() {
        assertTrue(QuoteMoney.isUsable(5_000_000L, 25_000.0, 2.0))
        for (total in listOf(0L, -1L, Long.MIN_VALUE, 9_007_199_254_740_992L, Long.MAX_VALUE)) {
            assertFalse("total $total", QuoteMoney.isUsable(total, 1.0, 1.0))
        }
        for (value in listOf(0.0, -1.0, Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY)) {
            assertFalse("rate $value", QuoteMoney.isUsable(100L, value, 1.0))
            assertFalse("hours $value", QuoteMoney.isUsable(100L, 1.0, value))
        }
    }
}

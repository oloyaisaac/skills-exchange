package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * R04-P2-04: money is exact.
 *
 * The wallet used to sum `Double` amounts, so ten credits of 0.10 read as 0.9999999999999999 and a
 * balance could disagree with its own ledger. These tests pin the properties that make the integer
 * representation trustworthy: exact conversion, order-independent sums, no silent NaN/Infinity.
 */
class MoneyTest {

    @Test
    fun `conversion is exact for the values the app produces`() {
        assertEquals(0L, Money.toMinorUnits(0.0))
        assertEquals(1L, Money.toMinorUnits(0.01))
        assertEquals(10_000L, Money.toMinorUnits(100.0))
        assertEquals(10_050L, Money.toMinorUnits(100.5))
        assertEquals(25_025L, Money.toMinorUnits(250.25))
        assertEquals(123_456_789L, Money.toMinorUnits(1_234_567.89))
    }

    @Test
    fun `exact legacy conversion refuses amounts that require rounding`() {
        assertEquals(0L, Money.toMinorUnitsExact(0.0))
        assertEquals(29L, Money.toMinorUnitsExact(0.29))
        assertEquals(1_234L, Money.toMinorUnitsExact(12.34))
        assertEquals(12_300L, Money.toMinorUnitsExact(123L))
        assertNull(Money.toMinorUnitsExact(Long.MAX_VALUE))
        assertNull(Money.toMinorUnitsExact(1.125))
        assertNull(Money.toMinorUnitsExact(12.345))
        assertNull(Money.toMinorUnitsExact(Double.NaN))
        assertNull(Money.toMinorUnitsExact(Double.POSITIVE_INFINITY))
        assertNull(Money.toMinorUnitsExact(Double.MAX_VALUE))
        assertEquals(0.29, Money.toMajorUnitsExact(29L)!!, 0.0)
        assertNull(Money.toMajorUnitsExact(9_007_199_254_740_991L))
    }

    @Test
    fun `binary-exact half minor units round away from zero like migration 27 to 28`() {
        assertEquals(113L, Money.toMinorUnits(1.125))
        assertEquals(-113L, Money.toMinorUnits(-1.125))
        assertEquals(138L, Money.toMinorUnits(1.375))
        assertEquals(-138L, Money.toMinorUnits(-1.375))
        assertEquals(112L, Money.toMinorUnits(1.124))
        assertEquals(-112L, Money.toMinorUnits(-1.124))
        // Adding 0.5 to these already-integral scaled values changes the odd integer in Double.
        assertEquals(4_503_599_627_370_497L, Money.toMinorUnits(45_035_996_273_704.97))
        assertEquals(-4_503_599_627_370_497L, Money.toMinorUnits(-45_035_996_273_704.97))
    }

    @Test
    fun `repeated credits do not drift`() {
        var total = 0L
        repeat(10) { total += Money.toMinorUnits(0.10)!! }
        assertEquals("ten credits of 0.10 must be exactly 1.00", 100L, total)
        assertEquals(1.0, Money.toMajorUnits(total), 0.0)
    }

    @Test
    fun `the sum is order independent`() {
        val amounts = listOf(0.1, 0.2, 0.3, 0.7, 12.34, 0.06)
        val forward = amounts.sumOf { Money.toMinorUnits(it)!! }
        val backward = amounts.reversed().sumOf { Money.toMinorUnits(it)!! }
        assertEquals(forward, backward)
        assertEquals(1_370L, forward) // 0.10 + 0.20 + 0.30 + 0.70 + 12.34 + 0.06
    }

    @Test
    fun `non-finite amounts are rejected rather than converted`() {
        assertNull(Money.toMinorUnits(Double.NaN))
        assertNull(Money.toMinorUnits(Double.POSITIVE_INFINITY))
        assertNull(Money.toMinorUnits(Double.NEGATIVE_INFINITY))
        assertNull(Money.toMinorUnits(1e300))
    }

    @Test
    fun `formatting is deterministic and locale independent`() {
        assertEquals("0.00", Money.format(0))
        assertEquals("0.05", Money.format(5))
        assertEquals("1.00", Money.format(100))
        assertEquals("12,345.67", Money.format(1_234_567))
        assertEquals("-12,345.67", Money.format(-1_234_567))
        assertEquals("-92,233,720,368,547,758.08", Money.format(Long.MIN_VALUE))
        assertEquals("92,233,720,368,547,758.07", Money.format(Long.MAX_VALUE))
        assertEquals("UGX 12,345.67", Money.formatUgx(1_234_567))
    }

    @Test
    fun `legacy REAL amounts render exactly as text, never as a dollar sign`() {
        assertEquals("15000", Money.legacyMajorUnitsText(15_000.0))
        assertEquals("1.125", Money.legacyMajorUnitsText(1.125))
        assertEquals("0.29", Money.legacyMajorUnitsText(0.29))
        assertEquals("12345.678", Money.legacyMajorUnitsText(12_345.678))
        assertEquals("0.01", Money.legacyMajorUnitsText(1e-2))
        assertEquals("0", Money.legacyMajorUnitsText(0.0))
        assertEquals("0", Money.legacyMajorUnitsText(-0.0))
        assertEquals("-2.5", Money.legacyMajorUnitsText(-2.5))
        assertNull(Money.legacyMajorUnitsText(Double.NaN))
        assertNull(Money.legacyMajorUnitsText(Double.POSITIVE_INFINITY))
        assertNull(Money.legacyMajorUnitsText(Double.NEGATIVE_INFINITY))
        // The legacy rate surfaces read this, so a rate must not gain or lose digits on the way out.
        assertEquals("1299.5", Money.legacyMajorUnitsText(1_299.5))
    }

    @Test
    fun `major and minor units round trip`() {
        val amounts = listOf(0.01, 0.99, 1.0, 99.95, 12_345.67)
        for (amount in amounts) {
            val minor = Money.toMinorUnits(amount)!!
            assertTrue("$amount", Money.toMajorUnits(minor) == amount)
        }
    }
}

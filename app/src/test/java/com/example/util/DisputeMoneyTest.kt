package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DisputeMoneyTest {
    @Test
    fun `unknown and unsafe amounts cannot be mirrored`() {
        assertNull(DisputeMoney.toFirestoreUgx(null))
        assertNull(DisputeMoney.toFirestoreUgx(Long.MAX_VALUE))
        assertNull(DisputeMoney.toFirestoreUgx(Long.MIN_VALUE))
        assertNull(DisputeMoney.toFirestoreUgx(-125L))
        // This safe integer loses one minor unit if converted to a Double in UGX and back.
        assertNull(DisputeMoney.toFirestoreUgx(9_007_199_254_740_990L))
    }

    @Test
    fun `negative user inputs cannot round into a valid zero`() {
        assertNull(DisputeMoney.fromUgx(-0.001))
        assertNull(DisputeMoney.fromUgx(-1.0))
        assertNull(DisputeMoney.fromUgx(Double.NaN))
        assertNull(DisputeMoney.fromUgx(Double.POSITIVE_INFINITY))
        assertEquals(0L, DisputeMoney.fromUgx(0.0))
        assertEquals(125L, DisputeMoney.fromUgx(1.25))
    }

    @Test
    fun `known minor amounts are converted at the Firestore edge`() {
        assertEquals(0.29, DisputeMoney.toFirestoreUgx(29L)!!, 0.0)
        assertEquals(1.25, DisputeMoney.toFirestoreUgx(125L)!!, 0.0)
        assertEquals(0.0, DisputeMoney.toFirestoreUgx(0L)!!, 0.0)
    }
}

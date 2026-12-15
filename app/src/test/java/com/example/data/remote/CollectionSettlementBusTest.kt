package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/**
 * REM-061: the settlement push a payment screen is allowed to believe.
 *
 * The push payload is sender-controlled. Everything here is about refusing what the server would
 * never have sent, because a payment screen that renders "whatever the push said" is a screen that
 * can be made to say anything about somebody's money.
 */
class CollectionSettlementBusTest {

    @Before
    fun reset() {
        CollectionSettlementBus.clear()
    }

    @Test
    fun `a well-formed settlement is recorded and readable`() {
        assertTrue(CollectionSettlementBus.record("tx-1", "job_1", "SUCCESSFUL"))
        assertEquals(
            CollectionSettlementBus.Settlement("tx-1", "job_1", "SUCCESSFUL"),
            CollectionSettlementBus.settled.value
        )
    }

    @Test
    fun `only the four terminal states are accepted`() {
        for (terminal in CollectionSettlementBus.TERMINAL_STATUSES) {
            assertTrue(terminal, CollectionSettlementBus.record("tx-1", "job_1", terminal))
        }
        for (status in listOf("PENDING", "NEEDS_RECONCILIATION", "", "successful ", "SUCCESS", "DONE")) {
            CollectionSettlementBus.clear()
            assertFalse(status, CollectionSettlementBus.record("tx-1", "job_1", status))
            assertNull("a refused status must not be left on the bus", CollectionSettlementBus.settled.value)
        }
    }

    @Test
    fun `lowercase status is NOT silently accepted`() {
        // The sanitiser upper-cases before it reaches here. If this object accepted lowercase too, a
        // payload could reach the screen by a second route that skips the sanitiser.
        assertFalse(CollectionSettlementBus.record("tx-1", "job_1", "successful"))
    }

    @Test
    fun `a settlement missing either id is refused`() {
        assertFalse(CollectionSettlementBus.record(null, "job_1", "SUCCESSFUL"))
        assertFalse(CollectionSettlementBus.record("tx-1", null, "SUCCESSFUL"))
        assertFalse(CollectionSettlementBus.record("", "job_1", "SUCCESSFUL"))
        assertFalse(CollectionSettlementBus.record("tx-1", "   ", "SUCCESSFUL"))
        assertFalse(CollectionSettlementBus.record("tx-1", "job_1", null))
        assertNull(CollectionSettlementBus.settled.value)
    }

    @Test
    fun `a later settlement replaces an earlier one, and clear removes it`() {
        assertTrue(CollectionSettlementBus.record("tx-1", "job_1", "PENDING_ISH".let { "FAILED" }))
        assertTrue(CollectionSettlementBus.record("tx-2", "job_2", "SUCCESSFUL"))
        assertEquals("tx-2", CollectionSettlementBus.settled.value?.transactionRef)
        CollectionSettlementBus.clear()
        assertNull(CollectionSettlementBus.settled.value)
    }

    @Test
    fun `provider success without explicit escrow proof stays unapplied`() {
        for (flag in listOf(null, "false", "TRUE", " true ", "1", "yes")) {
            assertTrue(CollectionSettlementBus.record("tx-1", "job_1", "SUCCESSFUL", flag))
            assertFalse(CollectionSettlementBus.settled.value!!.escrowLocked)
        }
    }

    @Test
    fun `explicit server escrow effect is carried independently of provider status`() {
        assertTrue(CollectionSettlementBus.record("tx-1", "job_1", "SUCCESSFUL", "true"))
        assertTrue(CollectionSettlementBus.settled.value!!.escrowLocked)
        for (status in listOf("FAILED", "TIMEOUT", "CANCELLED")) {
            assertTrue(CollectionSettlementBus.record("tx-1", "job_1", status, "true"))
            assertFalse(CollectionSettlementBus.settled.value!!.escrowLocked)
        }
    }
}

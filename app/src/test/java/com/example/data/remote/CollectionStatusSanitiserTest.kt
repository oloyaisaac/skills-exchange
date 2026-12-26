package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Test

/** REM-061: the two payload fields a settlement push contributes. */
class CollectionStatusSanitiserTest {

    @Test
    fun `a collection status is allowlisted, never passed through`() {
        assertEquals("SUCCESSFUL", PushPayloadSanitiser.sanitiseCollectionStatus("successful"))
        assertEquals("TIMEOUT", PushPayloadSanitiser.sanitiseCollectionStatus("  timeout "))
        for (raw in listOf("PENDING", "NEEDS_RECONCILIATION", "", null, "SUCCESS", "PAID", "OK")) {
            assertEquals("refused: $raw", "", PushPayloadSanitiser.sanitiseCollectionStatus(raw))
        }
    }

    @Test
    fun `a transaction reference is refused unless it is reference-shaped`() {
        assertEquals("tx-1", PushPayloadSanitiser.sanitiseTransactionRef("tx-1"))
        assertEquals("MP260101.1234_A", PushPayloadSanitiser.sanitiseTransactionRef(" MP260101.1234_A "))
        for (raw in listOf(null, "", "   ", "tx 1", "tx/1", "../x", "x".repeat(129))) {
            assertEquals("refused: $raw", "", PushPayloadSanitiser.sanitiseTransactionRef(raw))
        }
    }

    @Test
    fun `the sanitised pair is what the bus accepts and nothing else is`() {
        val ref = PushPayloadSanitiser.sanitiseTransactionRef("tx-1")
        val status = PushPayloadSanitiser.sanitiseCollectionStatus("SUCCESSFUL")
        assertEquals("tx-1", ref)
        assertEquals("SUCCESSFUL", status)
        CollectionSettlementBus.clear()
        org.junit.Assert.assertTrue(CollectionSettlementBus.record(ref, "job_1", status))
        CollectionSettlementBus.clear()
    }
}

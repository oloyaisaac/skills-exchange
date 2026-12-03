package com.example.data.remote

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Client-side containment is not a substitute for server gates or provider reconciliation. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class PaymentServiceContainmentTest {
    @Test
    fun `collection payout and refund decisions are refused without a backend`() = runBlocking {
        val service = FirebaseService(null)
        val collection = service.initiateMoMoCollection("job-1", 50_000.0, "+256700000000")
        assertFalse(collection.success)
        assertEquals("FAILED_PRECONDITION", collection.errorCode)
        assertNull(collection.transactionRef)

        val (released, message) = service.releaseEscrowToWorker("job-1", "worker-1")
        assertFalse(released)
        assertEquals("Payouts are unavailable pending payment safety review.", message)

        for (kind in listOf("REFUND_FULL", "REFUND_PARTIAL", " refund_full ")) {
            assertFalse(service.resolveDispute("dispute-1", "resolved", kind, 5000.0, null))
        }
    }

    @Test
    fun `collection status stays unverified without consulting an old server`() = runBlocking {
        val status = FirebaseService(null).getMoMoCollectionStatus("transaction-1")
        assertEquals("NEEDS_RECONCILIATION", status.status)
        assertEquals("transaction-1", status.transactionRef)
        assertFalse(status.escrowLocked)
    }
}

package com.example.data.remote

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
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

        // REM-026: this used to assert a hard-coded "Payouts are unavailable…" string, because the
        // wrapper returned a constant and never called anything. It now genuinely attempts the
        // `releaseEscrowToWorker` callable, which cannot succeed with no Firebase instance -- so the
        // property under test is unchanged and stronger: an unreachable server must never report a
        // release, and must never show a message that reads like one.
        val (released, message) = service.releaseEscrowToWorker("job-1", "worker-1")
        assertFalse("an unreachable payout must never report success", released)
        // The message is whatever the failure was -- with no Firebase instance it is the SDK's own
        // "Default FirebaseApp is not initialized", which is honest but not a payout sentence. What
        // must hold is that it is never empty and never claims success, because the caller acts on
        // `released` and shows `message`; an empty message would render a blank failure.
        assertTrue("a failure must always carry a message, got: \"$message\"", message.isNotBlank())
        assertFalse(
            "the message must not read as a success, got: $message",
            message.contains("released to the worker", ignoreCase = true) ||
                message.contains("was paid", ignoreCase = true)
        )

        // REM-027: this used to assert a client-side `return false` for any refund resolution. That
        // guard blocked an admin from recording a refund decision and reported it as "server may be
        // unavailable" -- a false diagnosis. The gate belongs to the server (`requireRefundsEnabled`),
        // so with no backend every kind now fails for the same honest reason: it could not ask.
        for (kind in listOf("REFUND_FULL", "REFUND_PARTIAL", " refund_full ", null)) {
            assertFalse(
                "an unreachable server must never report a resolved dispute ($kind)",
                service.resolveDispute("dispute-1", "resolved", kind, 5000.0, null)
            )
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

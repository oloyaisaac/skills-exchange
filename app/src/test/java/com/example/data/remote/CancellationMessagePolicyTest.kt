package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class CancellationMessagePolicyTest {
    @Test
    fun `success never repeats an old server refund promise`() {
        val message = cancellationDisplayMessage(true, "The job was cancelled. UGX 400000 will be returned to you.")
        assertEquals("The job was cancelled. Payment and refund outcomes require review.", message)
        assertFalse(message.contains("will be returned"))
        assertEquals(message, cancellationDisplayMessage(true, null))
    }

    @Test
    fun `failure retains a reason or uses a neutral fallback`() {
        assertEquals("Not allowed", cancellationDisplayMessage(false, "Not allowed"))
        assertEquals("Cancellation could not be confirmed.", cancellationDisplayMessage(false, null))
        assertEquals("Cancellation could not be confirmed.", cancellationDisplayMessage(false, " "))
    }
}

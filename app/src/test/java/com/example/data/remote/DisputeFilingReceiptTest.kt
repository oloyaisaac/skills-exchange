package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** FULL-040: WRITTEN NOT RUN locally without the JVM/Android toolchain. */
class DisputeFilingReceiptTest {
    private fun receipt() = mapOf<String, Any>(
        "disputeId" to "server_case", "jobId" to "job", "reportedBy" to "owner",
        "reportedUserId" to "worker", "status" to "AWAITING_RESPONSE", "responseDeadline" to 2_000_000_000_000L,
        "reference" to "DSP-260101-234"
    )

    @Test fun `only a bound server receipt returns a filed result`() {
        val result = DisputeFilingReceipt.fromPayload(receipt(), "job", "owner")
        assertNotNull(result)
        assertEquals("server_case", result?.disputeId)
        assertEquals("worker", result?.reportedUserId)
        assertEquals("DSP-260101-234", result?.reference)
        assertEquals(2_000_000_000_000L, result?.responseDeadline)
        assertNull(DisputeFilingReceipt.fromPayload(receipt(), "other_job", "owner"))
        assertNull(DisputeFilingReceipt.fromPayload(receipt(), "job", "other_owner"))
    }

    @Test fun `missing forged or unbound receipts never imply filing`() {
        for ((key, bad) in listOf(
            "disputeId" to "../bad", "jobId" to "different", "reportedBy" to "worker",
            "reportedUserId" to "owner", "status" to "RESOLVED", "reportedUserId" to " ",
            "responseDeadline" to "2000000000000", "responseDeadline" to 1.5,
            "responseDeadline" to Double.NaN, "responseDeadline" to Double.POSITIVE_INFINITY,
            "responseDeadline" to 0L, "responseDeadline" to 9_007_199_254_740_992L,
            "reference" to "DSP-260101-IO0", "reference" to "../bad",
            "reference" to "DSP-260101-234 "
        )) assertNull(DisputeFilingReceipt.fromPayload(receipt() + (key to bad), "job", "owner"))
        for (key in receipt().keys) assertNull(DisputeFilingReceipt.fromPayload(receipt() - key, "job", "owner"))
        assertNull(DisputeFilingReceipt.fromPayload(null, "job", "owner"))
    }

    @Test fun `old backend id-only responses stay unconfirmed rather than inventing a case`() {
        assertNull(DisputeFilingReceipt.fromPayload(mapOf("disputeId" to "old_case", "responseDeadline" to 1L), "job", "owner"))
        assertEquals("Filing could not be confirmed. Check existing disputes before retrying.", DisputeFilingReceipt.UNCONFIRMED)
    }
}

package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** REM-144 / FULL-040: WRITTEN NOT RUN locally without the JVM/Android toolchain. */
class DisputeFilingReceiptTest {
    private fun receipt() = mapOf<String, Any>(
        "disputeId" to "server_case", "jobId" to "job", "reportedBy" to "owner",
        "reportedUserId" to "worker", "status" to "AWAITING_RESPONSE", "responseDeadline" to 2_000_000_000_000L,
        "reference" to "DSP-260101-234"
    )

    @Test fun `valid bound server receipt preserves the reference and server-derived case identity`() {
        val result = DisputeFilingReceipt.fromPayload(receipt(), "job", "owner")
        assertNotNull(result)
        assertEquals("server_case", result?.disputeId)
        assertEquals("job", result?.jobId)
        assertEquals("owner", result?.reportedBy)
        assertEquals("worker", result?.reportedUserId)
        assertEquals("DSP-260101-234", result?.reference)
        assertEquals(2_000_000_000_000L, result?.responseDeadline)
    }

    @Test fun `missing receipt map or any required field never implies a filed dispute`() {
        for (key in receipt().keys) {
            assertNull(
                "missing $key must be unconfirmed",
                DisputeFilingReceipt.fromPayload(receipt() - key, "job", "owner")
            )
        }
        assertNull(DisputeFilingReceipt.fromPayload(null, "job", "owner"))
        assertNull(DisputeFilingReceipt.fromPayload("not a receipt", "job", "owner"))
    }

    @Test fun `malformed receipt ids references and deadlines fail closed`() {
        for ((key, bad) in listOf(
            "disputeId" to "../bad", "disputeId" to "case id", "jobId" to "job/nested",
            "reportedBy" to "owner\n", "reportedUserId" to " ",
            "responseDeadline" to "2000000000000", "responseDeadline" to 1.5,
            "responseDeadline" to Double.NaN, "responseDeadline" to Double.POSITIVE_INFINITY,
            "responseDeadline" to 0L, "responseDeadline" to 9_007_199_254_740_992L,
            "reference" to "DSP-260101-I00", "reference" to "DSP-260101-100",
            "reference" to "DSP-260101-22", "reference" to "DSP-260101-234 ",
            "reference" to "../bad", "reference" to 42
        )) {
            assertNull(
                "$key=$bad must be rejected",
                DisputeFilingReceipt.fromPayload(receipt() + (key to bad), "job", "owner")
            )
        }
    }

    @Test fun `inconsistent receipt parties job or lifecycle cannot be accepted`() {
        for ((key, inconsistent) in listOf(
            "jobId" to "different_job", "reportedBy" to "worker",
            "reportedUserId" to "owner", "status" to "RESOLVED"
        )) {
            assertNull(
                "$key=$inconsistent is inconsistent with the request or filing lifecycle",
                DisputeFilingReceipt.fromPayload(receipt() + (key to inconsistent), "job", "owner")
            )
        }
        assertNull(DisputeFilingReceipt.fromPayload(receipt(), "another_job", "owner"))
        assertNull(DisputeFilingReceipt.fromPayload(receipt(), "job", "another_owner"))
    }

    @Test fun `old backend id-only responses stay unconfirmed rather than inventing a case`() {
        assertNull(DisputeFilingReceipt.fromPayload(mapOf("disputeId" to "old_case", "responseDeadline" to 1L), "job", "owner"))
        assertEquals("Filing could not be confirmed. Check existing disputes before retrying.", DisputeFilingReceipt.UNCONFIRMED)
    }
}

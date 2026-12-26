package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Client-side contract for the party-scoped appeal projection and submission confirmation. */
class DisputeAppealStatusTest {
    private fun response(overrides: Map<String, Any?> = emptyMap()): Map<String, Any?> = mapOf(
        "status" to "ESCALATED",
        "eligible" to false,
        "eligibilityReason" to "ALREADY_APPEALED",
        "deadlineAtMillis" to 1_800_000_000_000L,
        "appealStatus" to "PENDING",
        "requestId" to "appeal_request_01",
        "submittedByMe" to true,
        "grounds" to "Please review the dated completion photographs.",
        "submittedAtMillis" to 1_700_000_000_000L,
        "outcome" to null,
        "decidedAtMillis" to null,
    ) + overrides

    @Test
    fun `status parser preserves the server appeal id for exact read back`() {
        val parsed = parseDisputeAppealSnapshot(response())

        assertNotNull(parsed)
        assertEquals("appeal_request_01", parsed!!.requestId)
        assertEquals("PENDING", parsed.appealStatus)
        assertEquals("Please review the dated completion photographs.", parsed.grounds)
    }

    @Test
    fun `missing or malformed legacy request ids do not invalidate status but cannot confirm a submission`() {
        val missing = parseDisputeAppealSnapshot(response() - "requestId")
        val malformed = parseDisputeAppealSnapshot(response(mapOf("requestId" to "../not-safe")))

        assertNotNull(missing)
        assertNull(missing!!.requestId)
        assertNotNull(malformed)
        assertNull(malformed!!.requestId)
        assertFalse(missing!!.confirmsSubmission("appeal_request_01", "Please review the dated completion photographs."))
        assertFalse(malformed!!.confirmsSubmission("../not-safe", "Please review the dated completion photographs."))
    }

    @Test
    fun `read back confirms only the same party grounds pending state and request id`() {
        val expectedGrounds = "Please review the dated completion photographs."
        val parsed = parseDisputeAppealSnapshot(response())!!

        assertTrue(parsed.confirmsSubmission("appeal_request_01", expectedGrounds))
        assertFalse(parsed.confirmsSubmission("appeal_request_02", expectedGrounds))
        assertFalse(parsed.copy(submittedByMe = false).confirmsSubmission("appeal_request_01", expectedGrounds))
        assertFalse(parsed.copy(grounds = "Different appeal grounds.").confirmsSubmission("appeal_request_01", expectedGrounds))
        assertFalse(parsed.copy(appealStatus = "UPHELD").confirmsSubmission("appeal_request_01", expectedGrounds))
    }
}

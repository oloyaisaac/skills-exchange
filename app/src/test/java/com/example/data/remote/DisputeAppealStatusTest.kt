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

    @Test
    fun `a later authoritative final outcome resolves the same durable request without appearing pending`() {
        val expectedGrounds = "Please review the dated completion photographs."
        val final = parseDisputeAppealSnapshot(response(mapOf("appealStatus" to "OVERTURNED", "outcome" to "OVERTURNED")))!!

        assertTrue(final.matchesSubmissionIdentity("appeal_request_01", expectedGrounds))
        assertFalse(final.confirmsSubmission("appeal_request_01", expectedGrounds))
    }

    @Test
    fun `party page projection includes canonical parties and drops malformed references`() {
        val projection = response(mapOf(
            "disputeId" to "case_0001",
            "jobId" to "job_0001",
            "reportedBy" to "party_0001",
            "reportedUserId" to "worker_0001",
            "disputeReason" to "WORK_NOT_COMPLETED",
            "description" to "The work did not match the dated agreement.",
            "evidenceUrls" to listOf("evidence/reference-01"),
            "resolutionType" to "NO_ACTION",
            "resolutionAmount" to 0L,
            "createdAtMillis" to 1_700_000_000_000L,
            "updatedAtMillis" to 1_700_000_000_100L,
            "resolvedAtMillis" to 1_700_000_000_050L,
            "reference" to "DSP-260301-234"
        ))

        val parsed = parsePartyDisputeRecord(projection)

        assertNotNull(parsed)
        assertEquals("party_0001", parsed!!.dispute.reportedBy)
        assertEquals("worker_0001", parsed.dispute.reportedUserId)
        assertEquals("ESCALATED", parsed.dispute.status)
        assertEquals("appeal_request_01", parsed.appeal.requestId)
        assertEquals("DSP-260301-234", parsed.reference)

        val malformedReferences = listOf(
            "DSP-0001",
            "DSP-260301-I00",
            "DSP-260301-22",
            "DSP-260301-${"2".repeat(12)}",
            "DSP-260301-234 ",
            "dsp-260301-234",
            "CASE-260301-234"
        )
        malformedReferences.forEach { reference ->
            val malformedProjection = parsePartyDisputeRecord(projection + ("reference" to reference))
            assertNotNull("The dispute remains displayable when its optional reference is invalid", malformedProjection)
            assertNull("Malformed reference must not reach the customer UI", malformedProjection!!.reference)
        }
        assertNull(parsePartyDisputeRecord(projection - "reference")!!.reference)
    }
}

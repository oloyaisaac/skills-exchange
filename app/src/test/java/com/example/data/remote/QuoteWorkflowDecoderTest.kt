package com.example.data.remote

import org.junit.Assert.*
import org.junit.Test

class QuoteWorkflowDecoderTest {
    private fun quote(extra: Map<String, Any?> = emptyMap()) = mapOf<String, Any?>(
        "id" to "quote", "jobId" to "job", "workerId" to "worker", "workerName" to "Worker",
        "proposedRate" to 25000.0, "proposedHours" to 2.0, "totalQuoteMinor" to 5000000L,
        "notes" to "Labour only", "status" to "PENDING", "submittedAt" to 100L, "respondedAt" to 0L,
        "workflowVersion" to "server-quote-v1"
    ) + extra
    private fun job(extra: Map<String, Any?> = emptyMap()) = mapOf<String, Any?>(
        "id" to "job", "postedByUid" to "owner", "title" to "Repair", "category" to "Cleaning",
        "budget" to 50000.0, "grandTotal" to 50000.0, "createdTimestamp" to 100L,
        "status" to "QUOTED", "escrowStatus" to "QUOTE_PENDING"
    ) + extra
    private fun mustRefuse(block: () -> Unit) {
        try { block(); fail("Malformed quote state must fail closed") } catch (_: IllegalArgumentException) {
        } catch (_: IllegalStateException) { }
    }
    @Test fun `connected quote roundtrips exact shown terms and amount`() {
        val decoded = QuoteWorkflowDecoder.quote(quote())
        assertEquals(5000000L, decoded.totalQuoteMinor)
        assertEquals("worker", decoded.workerId)
        assertEquals("PENDING", decoded.status)
        assertEquals("Labour only", decoded.notes)
    }
    @Test fun `legacy proposal is never promoted into an acceptable pending quote`() {
        assertEquals("AMOUNT_REVIEW_REQUIRED", QuoteWorkflowDecoder.quote(quote(mapOf("workflowVersion" to null))).status)
    }
    @Test fun `unsafe response amounts and missing receipt do not become a success`() {
        for (amount in listOf<Any?>(null, "5000000", -1.0, 1.5, Double.NaN, Double.POSITIVE_INFINITY, 1e20)) {
            mustRefuse { QuoteWorkflowDecoder.quote(quote(mapOf("totalQuoteMinor" to amount))) }
        }
        mustRefuse { QuoteWorkflowDecoder.decision(mapOf("quote" to quote(), "job" to job())) }
        mustRefuse { QuoteWorkflowDecoder.decision(mapOf("success" to true, "quote" to quote(mapOf("workflowVersion" to null)), "job" to job())) }
        mustRefuse { QuoteWorkflowDecoder.decision(mapOf("success" to true, "quote" to quote(), "job" to job(mapOf("id" to "other")))) }
        mustRefuse { QuoteWorkflowDecoder.read(mapOf("success" to true, "quotes" to emptyList<Any>())) }
    }
    @Test fun `shared selected state is explicitly unfunded with no catalog identity or invented pin`() {
        val selected = job(mapOf("status" to "QUOTE_ACCEPTED", "assignedProviderUid" to "worker", "assignedProviderName" to "Worker",
            "laborTotal" to 50000.0, "materialsSubtotal" to 0.0, "pricingSnapshotVersion" to "worker-deducted-v1",
            "customerTotalUgx" to 50000.0, "workerNetEarningsUgx" to 45000.0))
        val decoded = QuoteWorkflowDecoder.job(selected, null)
        assertEquals("WORKER_SELECTED", decoded.status)
        assertEquals("QUOTE_PENDING", decoded.escrowStatus)
        assertEquals("worker", decoded.assignedProviderUid)
        assertNull(decoded.assignedProviderId)
        assertEquals("", decoded.doorstepPin)
        assertEquals(50000.0, decoded.grandTotal, 0.0)
        assertEquals(0.0, decoded.platformFee, 0.0)
        assertNull(decoded.latitude)
    }
    @Test fun `pre acceptance legacy job fields do not manufacture a committed labour price`() {
        val decoded = QuoteWorkflowDecoder.job(job(), null)
        assertEquals(0.0, decoded.laborTotal, 0.0)
        assertEquals(0.0, decoded.materialsSubtotal, 0.0)
        assertEquals(50000.0, decoded.budget, 0.0)
        mustRefuse { QuoteWorkflowDecoder.job(job(mapOf("pricingSnapshotVersion" to "worker-deducted-v1")), null) }
    }
    @Test fun `read validates whole response rather than silently dropping a malformed server job`() {
        val read = QuoteWorkflowDecoder.read(mapOf("success" to true, "jobs" to listOf(job()), "quotes" to listOf(quote())))
        assertTrue(read.confirmed)
        assertEquals(1, read.jobs.size)
        mustRefuse { QuoteWorkflowDecoder.read(mapOf("success" to true, "jobs" to listOf(job(), mapOf("id" to "bad")), "quotes" to emptyList<Any>())) }
        assertFalse(QuoteWorkflowState().confirmed)
        assertFalse(read.copy(confirmed = false, message = "Unconfirmed").confirmed)
    }
}

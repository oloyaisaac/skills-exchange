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
        assertEquals(2_500_000L, decoded.proposedRateMinor)
        assertEquals(5_000_000L, decoded.totalQuoteMinor)
        assertEquals("worker", decoded.workerId)
        assertEquals("PENDING", decoded.status)
        assertEquals("Labour only", decoded.notes)
    }
    @Test fun `legacy proposal is never promoted into an acceptable pending quote`() {
        assertEquals("AMOUNT_REVIEW_REQUIRED", QuoteWorkflowDecoder.quote(quote(mapOf("workflowVersion" to null))).status)
    }
    @Test fun `current quote with mismatched rate hours and total is held for review`() {
        val mismatched = QuoteWorkflowDecoder.quote(quote(mapOf(
            "proposedRate" to 1.13,
            "proposedHours" to 100.0,
            "totalQuoteMinor" to 10_000L
        )))
        assertEquals("AMOUNT_REVIEW_REQUIRED", mismatched.status)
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
        assertEquals(5_000_000L, decoded.grandTotalMinor)
        assertEquals(0L, decoded.platformFeeMinor)
        assertEquals(5_000_000L, decoded.laborTotalMinor)
        assertEquals(0L, decoded.materialsSubtotalMinor)
        assertNull(decoded.latitude)
    }
    @Test fun `pre acceptance legacy job fields do not manufacture a committed labour price`() {
        val decoded = QuoteWorkflowDecoder.job(job(), null)
        assertNull(decoded.laborTotalMinor)
        assertNull(decoded.materialsSubtotalMinor)
        assertEquals(5_000_000L, decoded.budgetMinor)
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
    @Test fun `legacy lifecycle refresh replaces stale metadata and arrival flag without mutating Room row`() {
        val cached = QuoteWorkflowDecoder.job(job(mapOf("assignedProviderUid" to "old-worker", "isDoorstepVerified" to true)), null)
        val remote = job(mapOf("title" to "Updated", "description" to "Remote description", "district" to "Kira",
            "urgency" to "Tomorrow", "estimatedHours" to 3.0, "materialsCost" to 100.0,
            "status" to "IN_PROGRESS", "escrowStatus" to "WORK_IN_PROGRESS", "assignedProviderUid" to "new-worker"))
        val refreshed = QuoteWorkflowDecoder.job(remote, cached)
        assertEquals("Updated", refreshed.title)
        assertEquals("Remote description", refreshed.description)
        assertEquals("Kira", refreshed.district)
        assertEquals("Tomorrow", refreshed.urgency)
        assertEquals(3.0, refreshed.estimatedHours, 0.0)
        assertEquals(10_000L, refreshed.materialsCostMinor)
        assertEquals("IN_PROGRESS", refreshed.status)
        assertEquals("WORK_IN_PROGRESS", refreshed.escrowStatus)
        assertEquals("new-worker", refreshed.assignedProviderUid)
        assertFalse(refreshed.isDoorstepVerified)
        assertTrue(cached.isDoorstepVerified)
        assertEquals("old-worker", cached.assignedProviderUid)
        assertEquals("Repair", cached.title)
    }
    @Test fun `arrival verification must be an actual server boolean and cannot poison partial read`() {
        for (value in listOf<Any?>(null, "true", 1, emptyMap<String, Any>())) {
            mustRefuse { QuoteWorkflowDecoder.read(mapOf("success" to true, "quotes" to emptyList<Any>(),
                "jobs" to listOf(job(), job(mapOf("isDoorstepVerified" to value))))) }
        }
        assertTrue(QuoteWorkflowDecoder.job(job(mapOf("isDoorstepVerified" to true)), null).isDoorstepVerified)
        assertFalse(QuoteWorkflowDecoder.job(job(mapOf("isDoorstepVerified" to false)), null).isDoorstepVerified)
    }
    @Test fun `confirmed global absence withdraws stale worker assignment but preserves owned drafts and open feed`() {
        val stale = QuoteWorkflowDecoder.job(job(mapOf("assignedProviderUid" to "worker", "status" to "IN_PROGRESS")), null)
        val own = stale.copy(id = "draft", postedByUid = "worker")
        val open = stale.copy(id = "open", assignedProviderUid = null, status = "REQUESTED")
        val local = listOf(stale, own, open)
        val confirmedEmpty = QuoteWorkflowState(confirmed = true)
        assertEquals(listOf("draft", "open"), QuoteWorkflowDecoder.mergeParticipantJobs(local, confirmedEmpty, "worker").map { it.id })
        assertEquals(local, QuoteWorkflowDecoder.mergeParticipantJobs(local, confirmedEmpty.copy(confirmed = false), "worker"))
        assertEquals(3, local.size)
        assertEquals("worker", stale.assignedProviderUid)
    }
    @Test fun `global merge keeps a confirmed assignment and hydrates a second device without a catalog row`() {
        val remote = job(mapOf("assignedProviderUid" to "worker", "status" to "IN_PROGRESS", "isDoorstepVerified" to true))
        val state = QuoteWorkflowDecoder.read(mapOf("success" to true, "jobs" to listOf(remote), "quotes" to emptyList<Any>()))
        val firstDevice = QuoteWorkflowDecoder.job(job(mapOf("assignedProviderUid" to "worker")), null)
        val refreshed = QuoteWorkflowDecoder.mergeParticipantJobs(listOf(firstDevice), state, "worker").single()
        val secondDevice = QuoteWorkflowDecoder.mergeParticipantJobs(emptyList(), state, "worker").single()
        assertEquals("IN_PROGRESS", refreshed.status)
        assertTrue(refreshed.isDoorstepVerified)
        assertEquals(refreshed, secondDevice)
        assertNull(secondDevice.assignedProviderId)
        assertEquals("", secondDevice.doorstepPin)
    }
}

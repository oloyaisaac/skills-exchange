package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * MATCH-011: the opportunity screen must never present an offer the backend would refuse.
 *
 * Every assertion here is about the gap between "what the client believes" and "what the server will
 * do". A countdown that runs past the server's deadline is not a cosmetic bug -- it turns the primary
 * action into a button that always fails.
 */
class OpportunityPresentationTest {

    private val deadline = 1_000_000L

    private fun present(
        nowMs: Long = deadline - 25_000,
        response: String? = null,
        attemptNumber: Int = 1
    ) = OpportunityPresentation.present(
        jobId = "job_1",
        attemptNumber = attemptNumber,
        serviceLabel = "Plumbing",
        deadlineMs = deadline,
        nowMs = nowMs,
        myResponse = response
    )

    @Test
    fun `an offer inside its window is open with a countdown`() {
        val state = present(nowMs = deadline - 25_000)
        assertTrue(state is OpportunityState.Open)
        state as OpportunityState.Open
        assertEquals(25, state.secondsRemaining)
        assertEquals("Plumbing", state.serviceLabel)
        assertTrue(OpportunityPresentation.canRespond(state))
    }

    @Test
    fun `the countdown rounds up so it never shows zero while the server would still accept`() {
        // 200 ms left: the server accepts until `now >= deadline`, so "0 s" would be wrong and a
        // worker would stop reaching for a live button.
        val state = present(nowMs = deadline - 200)
        assertEquals(1, (state as OpportunityState.Open).secondsRemaining)
    }

    @Test
    fun `at the deadline the offer is expired and cannot be answered`() {
        // Exactly at the deadline the server refuses (`now >= active.deadline`). The client must agree
        // to the millisecond, or it draws a live-looking button for a request that will fail.
        val state = present(nowMs = deadline)
        assertTrue(state is OpportunityState.Expired)
        assertFalse(OpportunityPresentation.canRespond(state))
    }

    @Test
    fun `one millisecond past the deadline is expired`() {
        assertTrue(present(nowMs = deadline + 1) is OpportunityState.Expired)
    }

    @Test
    fun `one millisecond before the deadline is still open`() {
        assertTrue(present(nowMs = deadline - 1) is OpportunityState.Open)
    }

    @Test
    fun `an already-accepted opportunity says so instead of counting down`() {
        val state = present(response = "ACCEPTED")
        assertTrue(state is OpportunityState.Answered)
        assertTrue((state as OpportunityState.Answered).accepted)
        assertFalse("Answered is not re-answerable", OpportunityPresentation.canRespond(state))
    }

    @Test
    fun `an already-declined opportunity says so instead of counting down`() {
        val state = present(response = "DECLINED")
        assertTrue(state is OpportunityState.Answered)
        assertFalse((state as OpportunityState.Answered).accepted)
        assertFalse(OpportunityPresentation.canRespond(state))
    }

    @Test
    fun `a response is recognised whatever its casing`() {
        // The value crosses the wire from Firestore; a lower-cased copy would otherwise render as a
        // live countdown for something the worker already answered.
        assertTrue(present(response = "accepted") is OpportunityState.Answered)
        assertTrue(present(response = "Declined") is OpportunityState.Answered)
    }

    @Test
    fun `an answered offer is still answered after its deadline`() {
        // Ordering matters: "you already said no" is more useful than "it expired", and it is the
        // fact the worker needs to stop looking at the screen.
        val state = present(nowMs = deadline + 60_000, response = "DECLINED")
        assertTrue(state is OpportunityState.Answered)
    }

    @Test
    fun `the attempt number is carried so the screen cannot accept the wrong one`() {
        val state = present(attemptNumber = 7)
        assertEquals(7, (state as OpportunityState.Open).attemptNumber)
    }

    @Test
    fun `only the Open state can be responded to`() {
        val open = present()
        val expired = present(nowMs = deadline)
        val answered = present(response = "ACCEPTED")
        assertTrue(OpportunityPresentation.canRespond(open))
        assertFalse(OpportunityPresentation.canRespond(expired))
        assertFalse(OpportunityPresentation.canRespond(answered))
    }

    @Test
    fun `a wildly wrong clock is reported rather than silently trusted`() {
        // A phone an hour off still renders a countdown, and it will be an hour wrong. The screen can
        // warn; it must not quietly lengthen the window, because the server would refuse the tap.
        assertTrue(OpportunityPresentation.clockLooksWrong(serverNowMs = 1_000_000, deviceNowMs = 4_600_000))
        assertFalse(OpportunityPresentation.clockLooksWrong(serverNowMs = 1_000_000, deviceNowMs = 1_005_000))
    }

    @Test
    fun `a phone slightly ahead is not warned about`() {
        val tolerance = OpportunityPresentation.CLOCK_SKEW_TOLERANCE_MS
        assertFalse(OpportunityPresentation.clockLooksWrong(1_000_000, 1_000_000 + tolerance))
        assertTrue(OpportunityPresentation.clockLooksWrong(1_000_000, 1_000_000 + tolerance + 1))
    }
}

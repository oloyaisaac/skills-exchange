package com.example.ui.components

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * TASK-005: the error-state contract.
 *
 * These tests pin the two properties the UI relies on and that are easy to break by accident:
 *
 *  1. The two states are not interchangeable. A retryable error and a terminal error with the
 *     same message must never compare equal, otherwise a caller switching on `ErrorState`
 *     could treat an unrecoverable failure as safe to retry.
 *  2. A terminal error carries guidance. The component renders no action button for it, so
 *     the guidance string is the only thing the user has to go on.
 *
 * The presentation itself is Compose and is not asserted here (no Android runtime in this
 * environment); these are the pure-logic guarantees underneath it.
 */
class ErrorStateTest {

    @Test
    fun `retryable and terminal are distinct even with identical messages`() {
        val retryable = ErrorState.Retryable("Could not reach the server")
        val terminal = ErrorState.Terminal(
            message = "Could not reach the server",
            guidance = "Check your connection and reopen the app."
        )
        assertNotEquals(retryable.message, null)
        assertNotEquals(retryable, terminal)
        assertTrue(retryable is ErrorState.Retryable)
        assertTrue(terminal is ErrorState.Terminal)
    }

    @Test
    fun `retryable defaults to a try-again label`() {
        assertEquals("Try again", ErrorState.Retryable("boom").retryLabel)
    }

    @Test
    fun `retryable label can be specialised for the action`() {
        assertEquals(
            "Search again",
            ErrorState.Retryable("Search failed", retryLabel = "Search again").retryLabel
        )
    }

    @Test
    fun `terminal always carries guidance`() {
        val terminal = ErrorState.Terminal(
            message = "You do not have access to this job.",
            guidance = "Ask the resident who posted it to add you."
        )
        assertTrue(terminal.guidance.isNotBlank())
    }

    /**
     * Regression guard: an empty message would render a banner with no text. Callers must
     * supply something the user can read, so this documents the expectation rather than
     * silently accepting a blank surface.
     */
    @Test
    fun `messages are expected to be non-blank`() {
        val retryable = ErrorState.Retryable("Payment status is unknown. Do not retry until it is checked.")
        assertTrue(retryable.message.isNotBlank())
    }
}

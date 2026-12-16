package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * PAY-002: the Android UI may only ever display payment phases the TRUSTED backend
 * reported. These tests pin the pure mapper that turns a backend status string into
 * the UI phase, with the fail-closed rule at its centre: anything that is not
 * explicitly PENDING or SUCCESSFUL with a recorded lock — including FAILED, UNKNOWN and
 * NEEDS_RECONCILIATION, null, and unexpected garbage — maps to NEEDS_ATTENTION and
 * NEVER to success.
 */
class MoMoPaymentUiStateTest {

    @Test
    fun `backend PENDING maps to PENDING`() {
        assertEquals(MoMoPaymentPhase.PENDING, mapBackendStatusToPhase("PENDING"))
    }

    @Test
    fun `backend SUCCESSFUL maps to SUCCESSFUL`() {
        assertEquals(MoMoPaymentPhase.SUCCESSFUL, mapBackendStatusToPhase("SUCCESSFUL", escrowLocked = true))
    }

    @Test
    fun `provider success without recorded escrow lock needs attention`() {
        assertEquals(MoMoPaymentPhase.NEEDS_ATTENTION, mapBackendStatusToPhase("SUCCESSFUL", escrowLocked = false))
        assertEquals(MoMoPaymentPhase.NEEDS_ATTENTION, mapBackendStatusToPhase("SUCCESSFUL"))
    }

    @Test
    fun `recorded FAILED needs reconciliation`() {
        assertEquals(MoMoPaymentPhase.NEEDS_ATTENTION, mapBackendStatusToPhase("FAILED"))
    }

    @Test
    fun `old misleading failure and unlocked success messages are overridden`() {
        val failed = safeMoMoStatusMessage(" FAILED ", false, "Nothing was collected.")
        assertEquals(true, failed.contains("needs reconciliation"))
        assertEquals(false, failed.contains("Nothing was collected."))
        val disputed = safeMoMoStatusMessage("NEEDS_RECONCILIATION", false, "No funds were locked.")
        assertEquals(false, disputed.contains("No funds were locked."))
        assertEquals(true, disputed.contains("needs reconciliation"))
        val success = safeMoMoStatusMessage("SUCCESSFUL", false, "Funds are locked in escrow.")
        assertEquals(true, success.contains("escrow locking is not recorded"))
        assertEquals("Confirmed", safeMoMoStatusMessage("SUCCESSFUL", true, "Confirmed"))
    }

    @Test
    fun `backend UNKNOWN maps to NEEDS_ATTENTION - never success`() {
        assertEquals(MoMoPaymentPhase.NEEDS_ATTENTION, mapBackendStatusToPhase("UNKNOWN"))
    }

    @Test
    fun `backend NEEDS_RECONCILIATION maps to NEEDS_ATTENTION - never success`() {
        assertEquals(MoMoPaymentPhase.NEEDS_ATTENTION, mapBackendStatusToPhase("NEEDS_RECONCILIATION"))
    }

    @Test
    fun `null status maps to NEEDS_ATTENTION - never success`() {
        assertEquals(MoMoPaymentPhase.NEEDS_ATTENTION, mapBackendStatusToPhase(null))
    }

    @Test
    fun `garbage status maps to NEEDS_ATTENTION - never success`() {
        assertEquals(MoMoPaymentPhase.NEEDS_ATTENTION, mapBackendStatusToPhase("totally unexpected"))
        assertEquals(MoMoPaymentPhase.NEEDS_ATTENTION, mapBackendStatusToPhase(""))
    }

    @Test
    fun `mapping is case and whitespace insensitive for the three real states`() {
        assertEquals(MoMoPaymentPhase.PENDING, mapBackendStatusToPhase(" pending "))
        assertEquals(MoMoPaymentPhase.SUCCESSFUL, mapBackendStatusToPhase("Successful", escrowLocked = true))
        assertEquals(MoMoPaymentPhase.NEEDS_ATTENTION, mapBackendStatusToPhase(" FAILED"))
    }

    @Test
    fun `unknown pending or successful payments cannot start another request`() {
        assertEquals(true, mayInitiateMoMoPayment(null))
        for (phase in listOf(MoMoPaymentPhase.NEEDS_ATTENTION, MoMoPaymentPhase.PENDING, MoMoPaymentPhase.SUCCESSFUL)) {
            assertEquals(false, mayInitiateMoMoPayment(MoMoPaymentUiState(phase, "ref", "message")))
        }
        assertEquals(false, mayInitiateMoMoPayment(MoMoPaymentUiState(MoMoPaymentPhase.FAILED, "ref", "message")))
    }
}

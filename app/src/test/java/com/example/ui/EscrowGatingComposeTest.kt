package com.example.ui

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.example.data.db.JobPostEntity
import com.example.ui.components.EscrowAndProofSheet
import com.example.ui.components.EscrowWalletSheet
import com.example.ui.components.FreelancerDashboardView
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * R02-P2-01/P2-02: the escrow surface must show the server's release outcome and never claim a
 * release on its own. A failed release is visible; the action is disabled while one is running.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class EscrowGatingComposeTest {

    @get:Rule
    val compose = createComposeRule()

    private fun job() = JobPostEntity(
        id = "job_1",
        title = "Repair kitchen sink",
        category = "Plumbing",
        description = "Tap is dripping",
        postedByUid = "uid_owner",
        postedByResident = "You (Nakawa)",
        district = "Nakawa",
        budget = 50.0,
        urgency = "Today",
        status = "In Progress",
        assignedProviderId = "prov_1",
        assignedProviderName = "Elena Rostova",
        createdTimestamp = 1_000L,
        estimatedHours = 1.0,
        materialsCost = 0.0,
        safetyFee = 0.0
    ).apply { escrowStatus = "PROOF_SUBMITTED" }

    @Test
    fun `mobile money dialog never requests a PIN or starts a payment`() {
        var initiated = false
        compose.setContent {
            EscrowAndProofSheet(
                job = job().apply { escrowStatus = "QUOTE_PENDING" },
                onUpdateEscrowStatus = {},
                onUpdatePhotos = { _, _ -> },
                onRequestEmergencyAddon = { _, _ -> },
                onRespondEmergencyAddon = {},
                onUpdatePaymentChannel = { _, _ -> },
                onInitiateMobileMoneyPayment = { initiated = true },
                onDismiss = {}
            )
        }

        compose.onNodeWithText("Mobile money payment information").performScrollTo().performClick()
        compose.onNodeWithText("Enter 4-Digit MoMo PIN to Confirm:").assertDoesNotExist()
        compose.onNodeWithText("Payments unavailable").assertIsNotEnabled()
        compose.onNodeWithText("Payments unavailable").performClick()
        assertTrue("opening or pressing the disabled dialog must not initiate a collection", !initiated)
    }

    @Test
    fun `wallet sheet does not present job totals as verified money`() {
        compose.setContent { EscrowWalletSheet(isOpen = true, onDismiss = {}) }
        compose.onNodeWithText("MOMO & ESCROW WALLET").assertExists()
        compose.onNodeWithText("Wallet and escrow amounts are unavailable pending reconciliation.", substring = true).assertExists()
        compose.onNodeWithText("HELD IN ESCROW").assertDoesNotExist()
        compose.onNodeWithText("FUNDS CURRENTLY LOCKED").assertDoesNotExist()
        compose.onNodeWithText("Paid out", substring = true).assertDoesNotExist()
    }

    @Test
    fun `worker dashboard does not infer payments from job totals`() {
        compose.setContent {
            FreelancerDashboardView(
                jobs = listOf(job().apply { status = "Completed"; grandTotal = 432100.0 }),
                isOnline = false, onToggleOnline = {}, onSelectJob = {}, onOpenQuickRequest = {},
                isAuthenticated = true, onTriggerAuth = {}, isAuthorized = true
            )
        }
        compose.onAllNodesWithText("Awaiting reconciliation").assertCountEquals(2)
        compose.onNodeWithText("Released Earnings").assertDoesNotExist()
        compose.onNodeWithText("Pending Escrow").assertDoesNotExist()
    }

    @Test
    fun `a failed server release is surfaced to the user`() {
        compose.setContent {
            EscrowAndProofSheet(
                job = job(),
                onUpdateEscrowStatus = {},
                onUpdatePhotos = { _, _ -> },
                onRequestEmergencyAddon = { _, _ -> },
                onRespondEmergencyAddon = {},
                onUpdatePaymentChannel = { _, _ -> },
                onInitiateMobileMoneyPayment = {},
                onReleaseFunds = {},
                releaseError = "provider rejected the payout",
                onDismiss = {}
            )
        }

        compose.onNodeWithText("Release failed: provider rejected the payout").assertExists()
    }

    @Test
    fun `the release action is disabled while a release is running`() {
        var clicked = false
        compose.setContent {
            EscrowAndProofSheet(
                job = job(),
                onUpdateEscrowStatus = {},
                onUpdatePhotos = { _, _ -> },
                onRequestEmergencyAddon = { _, _ -> },
                onRespondEmergencyAddon = {},
                onUpdatePaymentChannel = { _, _ -> },
                onInitiateMobileMoneyPayment = {},
                onReleaseFunds = { clicked = true },
                isReleasingFunds = true,
                onDismiss = {}
            )
        }

        compose.onNodeWithText("Releasing with the server...").assertExists()
        compose.onNodeWithText("Releasing with the server...").performClick()
        assertTrue("a release must not start twice", !clicked)
    }
}

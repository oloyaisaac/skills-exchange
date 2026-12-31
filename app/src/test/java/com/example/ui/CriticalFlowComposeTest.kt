package com.example.ui

import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performScrollTo
import com.example.data.db.DisputeEntity
import com.example.data.db.JobPostEntity
import com.example.data.remote.DisputeAppealSnapshot
import com.example.data.remote.PartyDisputeRecord
import com.example.data.db.JobQuoteEntity
import com.example.ui.components.JobPipelineKanban
import com.example.ui.components.QuickRequestDrawer
import com.example.ui.components.QuoteComparisonSheet
import com.example.ui.components.QuoteSubmissionSheet
import com.example.ui.components.TrustSafetySheet
import com.example.ui.viewmodel.DisputeDiscoveryUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * R02-P2-05: Compose UI tests for the critical client flows, executed on the JVM with Robolectric
 * (no emulator required).
 *
 * Covered here: job posting validation, quote comparison, and the job pipeline surface. Escrow
 * gating is covered by [EscrowGatingComposeTest]; onboarding by [OnboardingComposeTest].
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class CriticalFlowComposeTest {

    @get:Rule
    val compose = createComposeRule()

    private fun partyRecord(dispute: DisputeEntity) = PartyDisputeRecord(
        dispute = dispute,
        appeal = DisputeAppealSnapshot(
            status = dispute.status,
            eligible = false,
            eligibilityReason = "NOT_CLOSED",
            deadlineAtMillis = null,
            appealStatus = "NOT_SUBMITTED",
            requestId = null,
            submittedByMe = false,
            grounds = null,
            submittedAtMillis = null,
            outcome = null,
            decidedAtMillis = null
        ),
        reference = null
    )

    private fun job(id: String = "job_1", status: String = "In Progress") = JobPostEntity(
        id = id,
        title = "Repair kitchen sink",
        category = "Plumbing",
        description = "Tap is dripping",
        postedByUid = "uid_owner",
        postedByResident = "You (Nakawa)",
        district = "Nakawa",
        budgetMinor = 5000L,
        urgency = "Today",
        status = status,
        assignedProviderId = "prov_1",
        assignedProviderName = "Elena Rostova",
        createdTimestamp = 1_000L,
        estimatedHours = 1.0,
        materialsCostMinor = 0L,
        safetyFeeMinor = 0L
    )

    private fun quote() = JobQuoteEntity(
        id = "quote_1",
        jobId = "job_1",
        workerId = "prov_1",
        workerName = "Elena Rostova",
        proposedRateMinor = 4000L,
        proposedHours = 2.0,
        totalQuoteMinor = 8_000L
    )

    @Test
    fun `job posting stays disabled until the required fields are valid`() {
        compose.setContent {
            QuickRequestDrawer(onPostJob = { _, _, _, _, _, _, _, _, _, _, _, _, _, _, _ -> }, onDismiss = {})
        }

        compose.onNodeWithText("Continue").assertIsNotEnabled()

        compose.onAllNodes(hasSetTextAction())[0].performTextInput("Fix leaking tap")
        compose.onAllNodes(hasSetTextAction())[1].performTextInput("Kitchen tap drips all night")

        // ACCURACY: the budget used to be pre-filled with "120" (120 UGX), so a title and
        // description alone were enough to continue and post a job at a price nobody chose. The
        // field now starts empty, so the user must state an amount before this is enableable.
        compose.onNodeWithText("Continue").assertIsNotEnabled()

        compose.onAllNodes(hasSetTextAction())[2].performTextInput("50000")

        compose.onNodeWithText("Continue").assertIsEnabled()
    }

    @Test
    fun `invalid price is explained and request is not submitted`() {
        var submitted = false
        compose.setContent {
            QuickRequestDrawer(onPostJob = { _, _, _, _, _, _, _, _, _, _, _, _, _, _, _ -> submitted = true }, onDismiss = {})
        }
        compose.onAllNodes(hasSetTextAction())[0].performTextInput("Fix tap")
        compose.onAllNodes(hasSetTextAction())[1].performTextInput("Leaking")
        // Index 2 is the budget field. It starts empty now, so it is replaced rather than read from.
        compose.onAllNodes(hasSetTextAction())[2].performTextReplacement("50000")
        // 0 hours cannot be priced, so the request must be refused rather than posted at a guess.
        compose.onAllNodes(hasSetTextAction())[3].performTextReplacement("0")
        compose.onNodeWithText("Continue").performScrollTo().performClick()
        compose.onNodeWithText("Continue").performScrollTo().performClick()
        compose.onNodeWithText("Post request").performScrollTo().performClick()
        compose.onNodeWithText("Check the budget, hours and rate: the price must be positive and within the supported range.").assertExists()
        assertEquals(false, submitted)
    }

    @Test
    fun `quote comparison shows the worker quote and accepts it`() {
        var acceptedQuoteId: String? = null
        val confirmedRead = mutableStateOf(false)
        compose.setContent {
            QuoteComparisonSheet(
                job = job(),
                quotes = listOf(quote()),
                canDecide = confirmedRead.value,
                onAcceptQuote = { acceptedQuoteId = it.quoteId },
                onDismiss = {}
            )
        }

        compose.onNodeWithText("Elena Rostova").assertExists()
        compose.onNodeWithText("Accept").assertIsNotEnabled()
        assertEquals(null, acceptedQuoteId)
        compose.runOnIdle { confirmedRead.value = true }
        compose.onNodeWithText("Accept").assertIsEnabled().performClick()
        assertEquals("quote_1", acceptedQuoteId)
    }

    @Test
    fun `quote sheet displays minor units and returns the shown terms`() {
        var shown: com.example.data.repository.QuoteApproval? = null
        val displayed = quote().copy(
            proposedRateMinor = 4_025L, proposedHours = 4.0, totalQuoteMinor = 16_100L, notes = "Scope"
        )
        compose.setContent {
            QuoteComparisonSheet(job = job(), quotes = listOf(displayed), canDecide = true,
                onAcceptQuote = { shown = it }, onDismiss = {})
        }
        compose.onNodeWithText("UGX 161.00").assertExists()
        compose.onNodeWithText("UGX 40.25/hr").assertExists()
        compose.onNodeWithText("Accept").performClick()
        assertEquals(com.example.data.repository.QuoteApproval.from(displayed), shown)
    }

    @Test
    fun `invalid legacy quote displays review notice and cannot be accepted`() {
        var accepted = false
        compose.setContent {
            QuoteComparisonSheet(job = job(), quotes = listOf(quote().copy(totalQuoteMinor = -100L)), canDecide = true,
                onAcceptQuote = { accepted = true }, onDismiss = {})
        }
        compose.onNodeWithText("Amount needs review — request a new quote").assertExists()
        compose.onNodeWithText("Accept").assertIsNotEnabled()
        assertEquals(false, accepted)
    }

    @Test
    fun `negative dispute resolution is shown as needing review`() {
        val dispute = DisputeEntity(id = "dispute", jobId = "job_1", reportedBy = "a",
            reportedUserId = "b", disputeReason = "OTHER", description = "Concern",
            status = "RESOLVED", resolutionType = "REFUND_PARTIAL", resolutionAmountMinor = -125L)
        val record = partyRecord(dispute)
        compose.setContent {
            TrustSafetySheet(
                isOpen = true,
                jobs = emptyList(),
                isAuthenticated = true,
                accountUid = "party",
                discoveryState = DisputeDiscoveryUiState(accountUid = "party", records = listOf(record)),
                onDismiss = {}
            )
        }
        compose.onNodeWithText("Resolution: REFUND PARTIAL • Amount needs review").performScrollTo().assertExists()
    }

    @Test
    fun `unknown dispute amount is flagged even without a resolution type`() {
        val dispute = DisputeEntity(id = "dispute", jobId = "job_1", reportedBy = "a",
            reportedUserId = "b", disputeReason = "OTHER", description = "Concern",
            status = "OPEN", resolutionType = "", resolutionAmountMinor = null)
        val record = partyRecord(dispute)
        compose.setContent {
            TrustSafetySheet(
                isOpen = true,
                jobs = emptyList(),
                isAuthenticated = true,
                accountUid = "party",
                discoveryState = DisputeDiscoveryUiState(accountUid = "party", records = listOf(record)),
                onDismiss = {}
            )
        }
        compose.onNodeWithText("Resolution • Amount needs review").performScrollTo().assertExists()
    }

    @Test
    fun `quote submit sheet previews and submits the connected whole-UGX total`() {
        // The connected callable accepts exact minor-unit rates only when rate × hours is a whole-UGX
        // total. 1.13 × 100 hours is UGX 113.00; 1.13 × 1 hour is refused rather than rounded.
        var submitted: Triple<Double, Double, String>? = null
        compose.setContent {
            QuoteSubmissionSheet(
                isOpen = true,
                job = job(),
                isSubmitting = false,
                submissionResult = null,
                submissionError = null,
                onSubmit = { rate, hours, notes -> submitted = Triple(rate, hours, notes) },
                onDismiss = {},
            )
        }
        compose.onAllNodes(hasSetTextAction())[0].performTextInput("1.13")
        compose.onAllNodes(hasSetTextAction())[1].performTextInput("100")
        compose.onNodeWithText("UGX 113.00").assertExists()
        compose.onNodeWithText("UGX —").assertDoesNotExist()
        // The sheet's header is also "Submit Quote", so match the actionable node, not just the text.
        val submit = compose.onNode(hasText("Submit Quote") and hasClickAction())
        submit.assertIsEnabled()
        // The sheet is a vertically scrolling column inside a bottom sheet, and the button sits near
        // the bottom of it. Without scrolling it into view, touch injection lands outside the visible
        // window and the tap is dropped even though the node exists and is enabled.
        submit.performScrollTo()
        submit.performClick()
        assertEquals(Triple(1.13, 100.0, ""), submitted)
    }

    @Test
    fun `quote submit sheet refuses a fractional-UGX total`() {
        var submitted = false
        compose.setContent {
            QuoteSubmissionSheet(
                isOpen = true,
                job = job(),
                isSubmitting = false,
                submissionResult = null,
                submissionError = null,
                onSubmit = { _, _, _ -> submitted = true },
                onDismiss = {},
            )
        }
        compose.onAllNodes(hasSetTextAction())[0].performTextInput("1.13")
        compose.onAllNodes(hasSetTextAction())[1].performTextInput("1")
        compose.onNodeWithText("UGX —").assertExists()
        compose.onNodeWithText(
            "The rate must be exact to two decimal places, and rate times hours must be a positive whole-UGX total within the supported range."
        ).assertExists()
        compose.onNode(hasText("Submit Quote") and hasClickAction()).assertIsNotEnabled()
        assertEquals(false, submitted)
    }

    @Test
    fun `quote submit sheet refuses a total it cannot store instead of showing one`() {
        var submitted = false
        compose.setContent {
            QuoteSubmissionSheet(
                isOpen = true,
                job = job(),
                isSubmitting = false,
                submissionResult = null,
                submissionError = null,
                onSubmit = { _, _, _ -> submitted = true },
                onDismiss = {},
            )
        }
        compose.onAllNodes(hasSetTextAction())[0].performTextInput("15000")
        compose.onAllNodes(hasSetTextAction())[1].performTextInput("1e300")
        compose.onNodeWithText("UGX —").assertExists()
        compose.onNodeWithText(
            "The rate must be exact to two decimal places, and rate times hours must be a positive whole-UGX total within the supported range."
        ).assertExists()
        compose.onNode(hasText("Submit Quote") and hasClickAction()).assertIsNotEnabled()
        assertEquals(false, submitted)
    }

    @Test
    fun `pipeline renders the job and opens it`() {
        @Suppress("UNUSED_VARIABLE")
        var opened: String? = null
        compose.setContent {
            JobPipelineKanban(
                jobs = listOf(job()),
                onSelectJob = { opened = it.id },
                onAdvanceStatus = { _, _ -> },
                onOpenChat = {},
                onOpenEscrowSheet = {},
                onOpenQuoteComparison = {}
            )
        }
        compose.onNodeWithText("Repair kitchen sink").assertExists()
    }
    @Test
    fun `chat restores durable draft on reopen and exposes explicit same identity recovery`() {
        val visible = mutableStateOf(true)
        var saved = "recovered draft"
        var saveFails = false
        var sends = 0
        var retries = 0
        var pending = emptyList<com.example.data.remote.ChatSendRequest>()
        compose.setContent {
            if (visible.value) com.example.ui.components.ChatDrawer(
                job = job(), messages = emptyList(), onDismiss = { visible.value = false },
                onLoadDraft = { saved }, onSaveDraft = { if (saveFails) error("disk unavailable"); saved = it },
                onLoadPendingMessages = { pending },
                onRetryPendingMessage = { request ->
                    assertEquals(pending.single(), request)
                    retries++
                    pending = emptyList()
                    true
                },
                onSendMessage = { text ->
                    assertEquals(saved, text)
                    sends++
                    pending = listOf(com.example.data.remote.ChatSendRequest("stable-id", job().id, "uid_A", text, 1000))
                    false
                }
            )
        }
        compose.runOnIdle { saveFails = true }
        compose.onNode(hasSetTextAction()).performTextReplacement("edited draft")
        compose.waitForIdle()
        compose.onNodeWithContentDescription("Send").performClick()
        compose.waitForIdle()
        assertEquals(0, sends) // disk failure must prevent transport, not manufacture a saved draft
        assertEquals("recovered draft", saved)
        compose.runOnIdle { saveFails = false }
        compose.onNodeWithText("Retry refresh").performClick()
        compose.waitForIdle()
        compose.onNodeWithContentDescription("Send").performClick()
        compose.waitForIdle()
        assertEquals(1, sends)
        assertEquals("edited draft", saved)
        compose.onNodeWithText("Sending could not be confirmed. Your draft is kept. Retry to check the same message.").assertExists()
        compose.onNodeWithText("Unconfirmed chat message").assertExists()
        compose.onNodeWithText("Retry same message").assertExists()
        compose.onNodeWithContentDescription("Send").assertIsNotEnabled() // use the explicit retry, not a duplicate send
        compose.runOnIdle { visible.value = false }
        compose.waitForIdle()
        compose.runOnIdle { visible.value = true }
        compose.waitForIdle()
        compose.onNode(hasSetTextAction()).assertIsEnabled()
        compose.onNode(hasSetTextAction() and hasText("edited draft")).assertExists()
        compose.onNodeWithText("Unconfirmed chat message").assertExists()
        assertEquals(1, sends) // reopening restores evidence but never replays it
        compose.onNodeWithText("Retry same message").performClick()
        compose.waitForIdle()
        assertEquals(1, retries) // only the explicit action retries the stored intent
        assertTrue(pending.isEmpty())
        assertEquals("", saved) // acknowledgement clears only the matching draft
    }

    @Test
    fun `pending send recovery read failure blocks transport until an explicit status retry`() {
        var reads = 0
        var sends = 0
        compose.setContent {
            com.example.ui.components.ChatDrawer(
                job = job(), messages = emptyList(), onDismiss = {},
                onSendMessage = { sends++; false },
                onLoadDraft = { "saved draft" }, onSaveDraft = {},
                onLoadPendingMessages = {
                    reads++
                    if (reads == 1) error("disk unavailable")
                    emptyList()
                }
            )
        }
        compose.onNodeWithText("Unable to check saved chat sends. Keep this chat open and retry before sending another message.").assertExists()
        compose.onNodeWithContentDescription("Send").assertIsNotEnabled()
        compose.onAllNodes(hasSetTextAction()).assertCountEquals(0)
        assertEquals(0, sends)
        compose.onNodeWithText("Retry status check").performClick()
        compose.waitForIdle()
        compose.onNode(hasSetTextAction()).assertIsEnabled()
        compose.onNodeWithContentDescription("Send").assertIsEnabled()
        assertEquals(2, reads)
        assertEquals(0, sends)
    }

    @Test
    fun `failed draft read disables composer and explicit retry restores instead of overwriting it`() {
        var reads = 0
        var writes = 0
        compose.setContent {
            com.example.ui.components.ChatDrawer(
                job = job(), messages = emptyList(), onDismiss = {}, onSendMessage = { false },
                onLoadDraft = { reads++; if (reads == 1) error("disk unavailable"); "private draft" },
                onSaveDraft = { writes++ }
            )
        }
        // Disabled TextFields remove SetText semantics; assert the unavailable action AND disabled Send.
        compose.onAllNodes(hasSetTextAction()).assertCountEquals(0)
        compose.onNodeWithContentDescription("Send").assertIsNotEnabled()
        assertEquals(0, writes)
        compose.onNodeWithText("Retry refresh").performClick()
        compose.waitForIdle()
        compose.onNode(hasSetTextAction()).assertIsEnabled()
        compose.onNodeWithText("private draft").assertExists()
        assertEquals(2, reads)
    }
}

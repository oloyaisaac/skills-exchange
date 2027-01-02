package com.example.ui

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.example.data.db.WorkerTrainingEntity
import com.example.data.remote.TrainingReviewRequestOutcome
import com.example.data.remote.WorkerTrainingReviewStatus
import com.example.data.remote.WorkerTrainingStatus
import com.example.ui.components.WorkerTrainingScreen
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** WRITTEN NOT RUN locally: local study notes and review requests never render as verified completion. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class TrainingAuthorityComposeTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun `local COMPLETED with unknown server status is unconfirmed and refresh only`() {
        var refreshed = false
        compose.setContent {
            WorkerTrainingScreen(
                training = WorkerTrainingEntity(userId = "worker", status = "COMPLETED"),
                serverStatus = WorkerTrainingStatus.UNCONFIRMED,
                onStartTraining = {}, onCompleteModule = { _, _ -> },
                onRefreshTrainingStatus = { refreshed = true }, onRequestTrainingReview = {},
                onSwitchToClientMode = {}
            )
        }
        compose.onNodeWithText("Training Completed").assertDoesNotExist()
        compose.onNodeWithText("Check server training status").performScrollTo().performClick()
        assertTrue(refreshed)
    }

    @Test
    fun `only server completion shows completed with separate activation caveat`() {
        compose.setContent {
            WorkerTrainingScreen(
                training = WorkerTrainingEntity(userId = "worker", status = "NOT_STARTED"),
                serverStatus = WorkerTrainingStatus.COMPLETED,
                onStartTraining = {}, onCompleteModule = { _, _ -> },
                onRefreshTrainingStatus = {}, onRequestTrainingReview = {}, onSwitchToClientMode = {}
            )
        }
        compose.onNodeWithText("Training Completed").assertExists()
        compose.onNodeWithText("The server records training as completed. Separate operator activation and other verification checks are still required.").assertExists()
        compose.onNodeWithText("Request operator training review").assertDoesNotExist()
    }

    @Test
    fun `pending review stays in progress and local module notes remain available`() {
        compose.setContent {
            WorkerTrainingScreen(
                training = WorkerTrainingEntity(
                    userId = "worker",
                    status = "IN_PROGRESS",
                    startedAt = 1,
                    completedModulesCsv = "platform_rules,escrow_guidelines,customer_etiquette"
                ),
                serverStatus = WorkerTrainingStatus.IN_PROGRESS,
                serverReviewStatus = WorkerTrainingReviewStatus.PENDING_REVIEW,
                reviewRequestOutcome = TrainingReviewRequestOutcome.ALREADY_PENDING,
                onStartTraining = {}, onCompleteModule = { _, _ -> },
                onRefreshTrainingStatus = {}, onRequestTrainingReview = {}, onSwitchToClientMode = {}
            )
        }
        compose.onNodeWithText("Training Completed").assertDoesNotExist()
        compose.onNodeWithText("Your request is recorded. Training remains in progress; no completion is confirmed. Certification is waiting on a trusted course and attendance evidence source.").assertExists()
        compose.onNodeWithText("A review request is already recorded. Refresh status; retries are safe. Completion still needs a trusted course and attendance evidence source.").assertExists()
        compose.onNodeWithText("Request operator training review").assertDoesNotExist()
    }

    @Test
    fun `review request action reports success without claiming completion`() {
        var requested = false
        compose.setContent {
            WorkerTrainingScreen(
                training = WorkerTrainingEntity(
                    userId = "worker",
                    status = "IN_PROGRESS",
                    startedAt = 1,
                    completedModulesCsv = "platform_rules,escrow_guidelines,customer_etiquette"
                ),
                serverStatus = WorkerTrainingStatus.IN_PROGRESS,
                reviewRequestOutcome = TrainingReviewRequestOutcome.SUBMITTED,
                onStartTraining = {}, onCompleteModule = { _, _ -> },
                onRefreshTrainingStatus = {}, onRequestTrainingReview = { requested = true },
                onSwitchToClientMode = {}
            )
        }
        compose.onNodeWithText("Training Completed").assertDoesNotExist()
        compose.onNodeWithText("Request operator training review").performScrollTo().performClick()
        assertTrue(requested)
        compose.onNodeWithText("Review request recorded. Completion and activation are not confirmed.").assertExists()
    }
}

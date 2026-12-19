package com.example.ui

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.example.data.db.WorkerTrainingEntity
import com.example.data.remote.WorkerTrainingStatus
import com.example.ui.components.WorkerTrainingScreen
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** WRITTEN NOT RUN locally: legacy local completion must not render a verified-completion claim. */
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
                onCompleteTraining = { refreshed = true }, onSwitchToClientMode = {}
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
                onCompleteTraining = {}, onSwitchToClientMode = {}
            )
        }
        compose.onNodeWithText("Training Completed").assertExists()
        compose.onNodeWithText("The server records training as completed. Separate operator activation and other verification checks are still required.").assertExists()
        compose.onNodeWithText("Finish Training & Activate").assertDoesNotExist()
    }
}

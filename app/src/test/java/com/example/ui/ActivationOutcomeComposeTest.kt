package com.example.ui

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import com.example.ui.components.AdminVerificationQueueSheet
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** FULL-055: WRITTEN NOT RUN locally; Boolean false may represent a lost commit response. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ActivationOutcomeComposeTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun `an unconfirmed operator action must not claim definite refusal or success`() {
        var called = false
        compose.setContent {
            AdminVerificationQueueSheet(
                isOpen = true,
                queue = listOf(mapOf("userId" to "worker", "fullName" to "Worker", "status" to "SUBMITTED")),
                isLoading = false, isAdminUnlocked = true,
                canReviewVerification = true, canSuspendUser = true,
                onRefresh = {}, onSubmitDecision = { _, _, _, _ -> },
                onSetActivation = { _, _, _, result -> called = true; result(false) },
                onDismiss = {}
            )
        }
        compose.onNodeWithText("Reason (required)").performScrollTo().performTextInput("KYC and training verified")
        compose.onNodeWithText("Activate").performScrollTo().performClick()
        assertTrue(called)
        compose.onNodeWithText("The decision could not be confirmed. Check the worker state and audit before retrying.").assertExists()
        compose.onNodeWithText("Worker worker activated.").assertDoesNotExist()
        compose.onNodeWithText("The decision was refused. Check your capability and retry.").assertDoesNotExist()
    }
    @Test
    fun `verification officer can activate without receiving suspension power`() {
        var called = false
        compose.setContent {
            AdminVerificationQueueSheet(
                isOpen = true,
                queue = listOf(mapOf("userId" to "worker", "fullName" to "Worker", "status" to "SUBMITTED")),
                isLoading = false, isAdminUnlocked = true,
                canReviewVerification = true, canSuspendUser = false,
                onRefresh = {}, onSubmitDecision = { _, _, _, _ -> },
                onSetActivation = { _, activate, _, result -> called = activate; result(true) },
                onDismiss = {}
            )
        }
        compose.onNodeWithText("Reason (required)").performScrollTo().performTextInput("KYC and training verified")
        compose.onNodeWithText("Suspend").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithText("Activate").performScrollTo().performClick()
        assertTrue(called)
        compose.onNodeWithText("Worker worker activated.").assertExists()
    }

}

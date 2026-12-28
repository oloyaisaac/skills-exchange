package com.example.ui

import androidx.compose.ui.test.assertExists
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertDoesNotExist
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.runtime.mutableStateOf
import com.example.ui.components.MatchingStateCard
import com.example.util.CustomerMatchingState
import com.example.util.NotMatchedReason
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Consent controls are exposed only when the caller has supplied the owner-authorized callback. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class MatchingStateCardConsentTest {

    @get:Rule
    val compose = createComposeRule()

    @Test
    fun `not dispatched owner choice calls the server-facing opt in callback`() {
        var requestedChoice: Boolean? = null
        compose.setContent {
            MatchingStateCard(
                state = CustomerMatchingState.NotDispatched,
                onSetDispatchEnabled = { requestedChoice = it }
            )
        }

        compose.onNodeWithText("Allow worker matching").assertExists().performClick()
        assertEquals(true, requestedChoice)
    }

    @Test
    fun `searching and exhausted jobs let the owner stop matching`() {
        var requestedChoice: Boolean? = null
        val state = mutableStateOf<CustomerMatchingState>(CustomerMatchingState.Searching)
        compose.setContent {
            MatchingStateCard(state = state.value, onSetDispatchEnabled = { requestedChoice = it })
        }

        compose.onNodeWithText("Stop worker matching").assertExists().performClick()
        assertEquals(false, requestedChoice)
        compose.runOnIdle {
            requestedChoice = null
            state.value = CustomerMatchingState.NotMatched(NotMatchedReason.NO_ELIGIBLE_WORKERS)
        }
        compose.onNodeWithText("Stop worker matching").assertExists().performClick()
        assertEquals(false, requestedChoice)
    }

    @Test
    fun `without an owner callback there is no consent button or fabricated delivery claim`() {
        compose.setContent { MatchingStateCard(state = CustomerMatchingState.NotDispatched) }

        compose.onNodeWithText("Allow worker matching").assertDoesNotExist()
        compose.onNodeWithText(
            "Only the owner of an open, unassigned job can enable matching. " +
                "The server must record the choice; this does not confirm worker contact or receipt."
        ).assertExists()
    }

    @Test
    fun `pending consent is not tappable again`() {
        compose.setContent {
            MatchingStateCard(
                state = CustomerMatchingState.NotDispatched,
                onSetDispatchEnabled = {},
                dispatchConsentPending = true
            )
        }

        compose.onNodeWithText("Allow worker matching").assertIsNotEnabled()
    }
}

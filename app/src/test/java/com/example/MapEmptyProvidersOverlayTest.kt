package com.example

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import com.example.ui.components.MapEmptyProvidersOverlay
import com.example.ui.theme.SkillsExchangeTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode

/** The map explains why cached local provider coordinates are not shown as public pins. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MapEmptyProvidersOverlayTest {

    @get:Rule
    val composeTestRule = createComposeRule()

    @Test
    fun emptyProvidersOverlay_explainsUnavailablePublicLocations() {
        composeTestRule.setContent {
            SkillsExchangeTheme {
                MapEmptyProvidersOverlay()
            }
        }

        composeTestRule.onNodeWithText("Provider map locations unavailable").assertIsDisplayed()
        composeTestRule
            .onNodeWithText("Cached coordinates are not shown", substring = true)
            .assertIsDisplayed()
    }
}

package com.example.ui

import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import com.example.ui.components.AppIntro
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class AppIntroTest {
    @get:Rule val compose = createComposeRule()

    @Test fun skipContinuesToApp() {
        var showing by mutableStateOf(true)
        compose.setContent {
            if (showing) AppIntro(onFinished = { showing = false }, player = { Text("Video") })
            else Text("App content")
        }
        compose.onNodeWithText("Video").assertExists()
        compose.onNodeWithText("Skip intro").performClick()
        compose.onNodeWithText("App content").assertExists()
    }

    @Test fun playerCompletionContinuesToApp() {
        var showing by mutableStateOf(true)
        var finish: () -> Unit = {}
        compose.setContent {
            if (showing) AppIntro(onFinished = { showing = false }, player = { finish = it })
            else Text("App content")
        }
        compose.runOnIdle { finish() }
        compose.onNodeWithText("App content").assertExists()
    }

    @Test fun stalledPlaybackCannotBlockApp() {
        compose.mainClock.autoAdvance = false
        var showing by mutableStateOf(true)
        compose.setContent {
            if (showing) AppIntro(onFinished = { showing = false }, player = {})
            else Text("App content")
        }
        compose.mainClock.advanceTimeBy(16_000)
        compose.onNodeWithText("App content").assertExists()
    }
}

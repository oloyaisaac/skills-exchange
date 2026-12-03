package com.example.ui

import androidx.activity.OnBackPressedDispatcher
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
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

    @Test fun introCannotBeSkippedAndShowsLoadingOnlyWhenNeeded() {
        compose.mainClock.autoAdvance = false
        var showing by mutableStateOf(true)
        var loading by mutableStateOf(true)
        lateinit var back: OnBackPressedDispatcher
        compose.setContent {
            back = LocalOnBackPressedDispatcherOwner.current!!.onBackPressedDispatcher
            if (showing) AppIntro(isLoading = loading, onFinished = { showing = false }, player = { Text("Video") })
            else Text("App content")
        }
        compose.onNodeWithText("Loading…").assertExists()
        compose.onNodeWithText("Skip intro").assertDoesNotExist()
        compose.runOnIdle { back.onBackPressed(); loading = false }
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithText("Video").assertExists()
        compose.onNodeWithText("Loading…").assertDoesNotExist()
    }

    @Test fun completionDoesNotEndIntroBeforeEightSeconds() {
        compose.mainClock.autoAdvance = false
        var showing by mutableStateOf(true)
        var finish: () -> Unit = {}
        compose.setContent {
            if (showing) AppIntro(isLoading = false, onFinished = { showing = false }, player = { finish = it; Text("Video") })
            else Text("App content")
        }
        compose.runOnIdle { finish() }
        compose.mainClock.advanceTimeBy(7_000)
        compose.onNodeWithText("Video").assertExists()
        compose.mainClock.advanceTimeBy(2_000)
        compose.onNodeWithText("App content").assertExists()
    }

    @Test fun stalledPlaybackCannotBlockApp() {
        compose.mainClock.autoAdvance = false
        var showing by mutableStateOf(true)
        compose.setContent {
            if (showing) AppIntro(isLoading = true, onFinished = { showing = false }, player = {})
            else Text("App content")
        }
        compose.mainClock.advanceTimeBy(16_000)
        compose.onNodeWithText("App content").assertExists()
    }
}

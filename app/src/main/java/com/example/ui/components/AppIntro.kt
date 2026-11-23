package com.example.ui.components

import android.net.Uri
import android.widget.VideoView
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.R
import kotlinx.coroutines.delay

/** A skippable, offline introduction, never a prerequisite for accessing the app. */
@Composable
internal fun AppIntro(onFinished: () -> Unit, player: @Composable (onFinished: () -> Unit) -> Unit = { IntroVideo(it) }) {
    val currentOnFinished = rememberUpdatedState(onFinished)
    BackHandler { currentOnFinished.value() }
    // A broken or unsupported decoder must not trap the user on the opening screen.
    LaunchedEffect(Unit) {
        delay(15_000)
        currentOnFinished.value()
    }
    Box(Modifier.fillMaxSize().background(Color(0xFF061C3A))) {
        player { currentOnFinished.value() }
        Button(onClick = { currentOnFinished.value() }, modifier = Modifier.align(Alignment.BottomEnd).safeDrawingPadding().padding(24.dp)) {
            Text(stringResource(R.string.skip_intro))
        }
    }
}

@Composable
private fun IntroVideo(onFinished: () -> Unit) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val currentOnFinished = rememberUpdatedState(onFinished)
    val video = remember(context) { VideoView(context) }
    DisposableEffect(video, lifecycle) {
        var prepared = false
        video.setOnPreparedListener {
            prepared = true
            if (lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) video.start()
        }
        video.setOnCompletionListener { currentOnFinished.value() }
        video.setOnErrorListener { _, _, _ -> currentOnFinished.value(); true }
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> if (prepared) video.start()
                Lifecycle.Event.ON_PAUSE -> if (prepared && video.isPlaying) video.pause()
                else -> Unit
            }
        }
        lifecycle.addObserver(observer)
        try {
            video.setVideoURI(Uri.parse("android.resource://${context.packageName}/${R.raw.app_intro}"))
        } catch (_: Exception) {
            currentOnFinished.value()
        }
        onDispose {
            lifecycle.removeObserver(observer)
            video.setOnPreparedListener(null)
            video.setOnCompletionListener(null)
            video.setOnErrorListener(null)
            video.stopPlayback()
        }
    }
    AndroidView(factory = { video }, modifier = Modifier.fillMaxSize())
}

package com.example.ui.components

import android.net.Uri
import android.widget.VideoView
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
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
import androidx.lifecycle.repeatOnLifecycle
import com.example.R
import kotlinx.coroutines.delay

/** The intro cannot be dismissed; failed playback eventually falls through to avoid trapping users. */
@Composable
internal fun AppIntro(
    isLoading: Boolean,
    onFinished: () -> Unit,
    player: @Composable (onFinished: () -> Unit) -> Unit = { IntroVideo(it) }
) {
    val currentOnFinished = rememberUpdatedState(onFinished)
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var elapsedSeconds by remember { mutableIntStateOf(0) }
    var playerFinished by remember { mutableStateOf(false) }
    BackHandler { /* The requested opening sequence cannot be skipped with Back. */ }
    // Count only resumed time; leaving the app must not consume the opening in the background.
    // A decoder error or stall still has a bounded fallback so the app remains accessible.
    LaunchedEffect(lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (elapsedSeconds < 15) {
                delay(1_000)
                elapsedSeconds++
            }
        }
    }
    LaunchedEffect(elapsedSeconds, playerFinished) {
        if ((elapsedSeconds >= 8 && playerFinished) || elapsedSeconds >= 15) currentOnFinished.value()
    }
    Box(Modifier.fillMaxSize().background(Color(0xFF061C3A))) {
        player { playerFinished = true }
        if (isLoading) {
            Row(
                modifier = Modifier.align(Alignment.TopCenter).safeDrawingPadding().padding(16.dp)
                    .background(Color(0xCC061C3A), RoundedCornerShape(24.dp)).padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                Text(stringResource(R.string.app_loading), color = Color.White)
            }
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

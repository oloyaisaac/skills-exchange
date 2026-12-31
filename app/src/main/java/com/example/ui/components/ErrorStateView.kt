package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.RedDanger
import com.example.ui.theme.RedDangerLight
import com.example.ui.theme.Slate500
import com.example.ui.theme.Slate900

/**
 * TASK-005: one shared error presentation for the app.
 *
 * Before this file, every screen rendered its own error text inline, in its own size, colour
 * and placement — and several surfaces rendered nothing at all (the search modal had no
 * error branch). That produced two failures the rest of the codebase already guards against:
 *
 *  1. A failed operation could look identical to a successful one that returned no rows.
 *  2. The user was never told whether retrying was safe.
 *
 * This component deliberately separates two states that were previously conflated:
 *
 *  - [ErrorState.Retryable] — the operation did not complete, and nothing was committed.
 *    Retrying is safe. The caller supplies [onRetry].
 *  - [ErrorState.Terminal] — the operation failed for a condition a retry cannot fix
 *    (permission, validation, unsupported device). Retrying would only repeat the failure.
 *
 * A caller that cannot say which it is should use [ErrorState.Retryable]; presenting a
 * terminal error as retryable wastes the user's time, presenting a retryable error as
 * terminal loses the data they entered.
 */
sealed class ErrorState {
    /** Nothing was committed; the same action may be attempted again. */
    data class Retryable(
        val message: String,
        val retryLabel: String = "Try again"
    ) : ErrorState()

    /**
     * A retry cannot succeed. [guidance] must tell the user what to do instead —
     * never leave them with only a failure.
     */
    data class Terminal(
        val message: String,
        val guidance: String
    ) : ErrorState()
}

/**
 * Inline, non-blocking error banner.
 *
 * Use inside an existing surface (a sheet, a drawer, a form) where the surrounding content
 * stays useful. For a whole-screen failure use [FullScreenErrorState].
 */
@Composable
fun InlineErrorBanner(
    state: ErrorState,
    modifier: Modifier = Modifier,
    onRetry: (() -> Unit)? = null
) {
    val (message, guidance, actionLabel, action) = when (state) {
        is ErrorState.Retryable -> RetryFields(state, onRetry)
        is ErrorState.Terminal -> TerminalFields(state)
    }

    Row(
        modifier = modifier
            .fillMaxWidth()
            // R12-P2-06 pair: 5.24:1 text and 5.74:1 for the danger mark on this surface.
            // MaterialTheme.colorScheme.errorContainer is NOT used: this app's custom colour
            // scheme never sets it, so it would fall back to the Material default purple.
            .background(RedDangerLight, RoundedCornerShape(8.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.Top
    ) {
        Icon(
            imageVector = Icons.Default.Warning,
            contentDescription = null,
            tint = RedDanger,
            modifier = Modifier.size(16.dp)
        )
        Spacer(modifier = Modifier.width(8.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = message,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = Slate900
            )
            if (guidance.isNotBlank()) {
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = guidance,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Normal,
                    color = Slate500
                )
            }
        }
        if (actionLabel != null && action != null) {
            Spacer(modifier = Modifier.width(8.dp))
            TextButton(onClick = action, contentPadding = PaddingValues(horizontal = 8.dp)) {
                Text(text = actionLabel, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

/**
 * Whole-surface error state: nothing usable could be loaded.
 *
 * [retry] is required for [ErrorState.Retryable] and ignored for [ErrorState.Terminal],
 * so a terminal error can never present a button that would loop the user.
 */
@Composable
fun FullScreenErrorState(
    state: ErrorState,
    modifier: Modifier = Modifier,
    retry: (() -> Unit)? = null
) {
    val (message, guidance, actionLabel, action) = when (state) {
        is ErrorState.Retryable -> RetryFields(state, retry)
        is ErrorState.Terminal -> TerminalFields(state)
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(
            imageVector = Icons.Default.Warning,
            contentDescription = null,
            tint = RedDanger,
            modifier = Modifier.size(28.dp)
        )
        Spacer(modifier = Modifier.height(10.dp))
        Text(
            text = message,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            color = Slate900
        )
        if (guidance.isNotBlank()) {
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = guidance,
                fontSize = 11.sp,
                fontWeight = FontWeight.Normal,
                color = Slate500
            )
        }
        if (actionLabel != null && action != null) {
            Spacer(modifier = Modifier.height(12.dp))
            Button(onClick = action) {
                Text(text = actionLabel, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

/** Destructured presentation fields, so both composables share one shape. */
private data class ErrorPresentation(
    val message: String,
    val guidance: String,
    val actionLabel: String?,
    val action: (() -> Unit)?
)

private fun RetryFields(
    state: ErrorState.Retryable,
    onRetry: (() -> Unit)?
): ErrorPresentation = ErrorPresentation(
    message = state.message,
    // Stated explicitly: a retry is only ever offered when nothing was committed.
    guidance = "Nothing was sent. Retrying is safe.",
    // `takeIf` runs on the String, so its lambda receives a CharSequence, not the callback.
    // Guard on `onRetry` explicitly: a lambda that ignores its receiver is the honest form.
    actionLabel = if (onRetry != null) state.retryLabel else null,
    action = onRetry
)

private fun TerminalFields(state: ErrorState.Terminal): ErrorPresentation = ErrorPresentation(
    message = state.message,
    guidance = state.guidance,
    // Deliberately no action: a terminal state must never offer a button that cannot work.
    actionLabel = null,
    action = null
)

package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.theme.IndustrialEmerald
import com.example.ui.theme.RedDanger
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate800
import com.example.util.CustomerMatchingState
import com.example.util.NotMatchedReason

/**
 * MATCH-010: the customer's matching card.
 *
 * Every sentence here corresponds to a value the backend wrote. There is no timer, no progress bar
 * and no worker count, because the backend sends none of those -- the spinner in [CustomerMatchingState.Searching]
 * is a spinner for an *indeterminate* wait, which is the only kind the server can actually justify.
 *
 * The unsuccessful outcomes are rendered separately rather than under one "no workers found": the
 * customer's next action differs between "nobody was available" (try later or widen), "everyone said
 * no" (the job itself is the problem) and "we could not use your location" (a fix on their side).
 */
@Composable
fun MatchingStateCard(
    state: CustomerMatchingState,
    modifier: Modifier = Modifier,
    /** Non-null only for the authenticated owner while the server reports the job open/unassigned. */
    onSetDispatchEnabled: ((Boolean) -> Unit)? = null,
    dispatchConsentPending: Boolean = false,
    dispatchConsentRecorded: Boolean? = null,
    dispatchConsentUnconfirmed: Boolean = false,
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = Slate800
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            val requestedChoice = when (state) {
                is CustomerMatchingState.NotDispatched -> true
                is CustomerMatchingState.Searching, is CustomerMatchingState.NotMatched -> false
                else -> null
            }

            when (state) {
                is CustomerMatchingState.Searching -> {
                    // Indeterminate on purpose: a determinate bar would need a total, and the server
                    // does not have one to give.
                    CircularProgressIndicator(
                        modifier = Modifier.padding(vertical = 4.dp),
                        color = IndustrialEmerald,
                        strokeWidth = 2.dp
                    )
                    Text(
                        text = stringResource(R.string.matching_searching),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = stringResource(R.string.matching_searching_hint),
                        fontSize = 12.5.sp,
                        color = Slate700
                    )
                }

                is CustomerMatchingState.Assigned -> {
                    Text(
                        text = stringResource(R.string.matching_assigned),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = IndustrialEmerald
                    )
                    // The name is optional: a catalogue row may not carry one yet. Showing a blank
                    // line would look like a rendering bug, so it is omitted instead.
                    state.workerName?.let { name ->
                        Text(text = name, fontSize = 13.sp)
                    }
                }

                is CustomerMatchingState.Cancelled -> Text(
                    text = stringResource(R.string.matching_cancelled),
                    fontSize = 14.sp
                )

                is CustomerMatchingState.Expired -> Text(
                    text = stringResource(R.string.matching_expired),
                    fontSize = 14.sp
                )

                is CustomerMatchingState.NotDispatched -> {
                    Text(
                        text = stringResource(R.string.matching_not_dispatched),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = stringResource(R.string.matching_not_dispatched_hint),
                        fontSize = 12.5.sp,
                        color = Slate700
                    )
                }

                is CustomerMatchingState.NotMatched -> {
                    val failure = state.reason == NotMatchedReason.ERROR || state.reason == NotMatchedReason.UNKNOWN
                    val (title, hint) = notMatchedCopy(state.reason)
                    Text(
                        text = title,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        // A failure is coloured as one; "everyone said no" is a normal marketplace
                        // outcome and colouring it red would train the customer to ignore red.
                        color = if (failure) RedDanger else Slate700
                    )
                    Text(text = hint, fontSize = 12.5.sp, color = Slate700)
                }
            }

            if (requestedChoice != null && onSetDispatchEnabled != null) {
                OutlinedButton(
                    onClick = { onSetDispatchEnabled(requestedChoice) },
                    enabled = !dispatchConsentPending,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    if (dispatchConsentPending) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            color = IndustrialEmerald,
                            strokeWidth = 2.dp
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                    }
                    Text(
                        text = stringResource(
                            if (requestedChoice) R.string.matching_opt_in else R.string.matching_opt_out
                        ),
                        fontWeight = FontWeight.Bold
                    )
                }

                when {
                    dispatchConsentUnconfirmed -> Text(
                        text = stringResource(R.string.matching_consent_unconfirmed),
                        fontSize = 12.5.sp,
                        color = RedDanger
                    )
                    dispatchConsentRecorded != null -> Text(
                        text = stringResource(R.string.matching_consent_recorded),
                        fontSize = 12.5.sp,
                        color = Slate700
                    )
                }
            }
        }
    }
}

/**
 * The sentence pair per reason. Exhaustive `when` over the enum, so adding a reason without deciding
 * what to tell the customer is a compile error rather than a silent fallback.
 */
@Composable
private fun notMatchedCopy(reason: NotMatchedReason): Pair<String, String> = when (reason) {
    NotMatchedReason.NO_ELIGIBLE_WORKERS ->
        stringResource(R.string.matching_no_workers) to stringResource(R.string.matching_no_workers_hint)
    NotMatchedReason.ALL_DECLINED ->
        stringResource(R.string.matching_all_declined) to stringResource(R.string.matching_all_declined_hint)
    NotMatchedReason.ALL_TIMED_OUT ->
        stringResource(R.string.matching_all_timed_out) to stringResource(R.string.matching_all_timed_out_hint)
    NotMatchedReason.RADII_EXHAUSTED ->
        stringResource(R.string.matching_radii_exhausted) to stringResource(R.string.matching_no_workers_hint)
    NotMatchedReason.ATTEMPTS_EXHAUSTED ->
        stringResource(R.string.matching_attempts_exhausted) to stringResource(R.string.matching_radii_exhausted)
    NotMatchedReason.NO_LOCATION ->
        stringResource(R.string.matching_no_location) to stringResource(R.string.matching_no_location_hint)
    NotMatchedReason.ERROR, NotMatchedReason.UNKNOWN ->
        stringResource(R.string.matching_error) to stringResource(R.string.matching_error_hint)
}

package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import kotlinx.coroutines.tasks.await
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.theme.IndustrialEmerald
import com.example.ui.theme.Slate500
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate800
import com.example.util.OpportunityPresentation
import com.example.util.OpportunityState

/**
 * MATCH-011: the offer a contacted worker is looking at, with its two answers.
 *
 * This is where the story's criterion is actually met or broken. `canRespond` decides whether the
 * buttons exist at all — an expired offer renders with no buttons rather than with buttons that the
 * server will refuse. A worker who taps "Decline" on a live offer and is told it already expired learns
 * that the app lies about time, and that lesson generalises to every other countdown in it.
 *
 * The countdown text is derived from `secondsRemaining`, which the ViewModel recomputes against the
 * server-stamped deadline; nothing here reads a clock, so the two places that could disagree about
 * time are one place.
 */
@Composable
fun OpportunityCard(
    state: OpportunityState,
    onAccept: () -> Unit,
    onDecline: () -> Unit,
    isResponsePending: Boolean,
    modifier: Modifier = Modifier,
) {
    val responding = OpportunityPresentation.canRespond(state)
    val openOffer = state as? OpportunityState.Open
    androidx.compose.runtime.LaunchedEffect(openOffer?.jobId, openOffer?.attemptNumber) {
        if (openOffer != null) {
            try {
                com.google.firebase.functions.FirebaseFunctions.getInstance()
                    .getHttpsCallable("recordOpportunityViewed")
                    .call(com.example.data.remote.CallableContracts.payload("recordOpportunityViewed",
                        "jobId" to openOffer.jobId, "attemptNumber" to openOffer.attemptNumber)).await()
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                // No acknowledgement is assumed: fallback remains eligible when the receipt is lost.
            }
        }
    }


    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = Slate800
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            when (state) {
                is OpportunityState.Open -> {
                    Text(
                        text = state.serviceLabel,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = stringResource(R.string.opportunity_seconds_remaining, state.secondsRemaining),
                        fontSize = 12.5.sp,
                        color = Slate700
                    )
                }

                is OpportunityState.Expired -> {
                    Text(
                        text = stringResource(R.string.opportunity_expired),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate500
                    )
                }

                is OpportunityState.Answered -> {
                    Text(
                        text = if (state.accepted) {
                            stringResource(R.string.opportunity_accepted)
                        } else {
                            stringResource(R.string.opportunity_declined)
                        },
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = IndustrialEmerald
                    )
                }
            }

            // The buttons exist only where a response would be accepted by the server.
            if (responding) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = onAccept,
                        enabled = !isResponsePending,
                        shape = RoundedCornerShape(8.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = IndustrialEmerald)
                    ) {
                        Text(stringResource(R.string.opportunity_accept), fontSize = 12.sp)
                    }
                    OutlinedButton(
                        onClick = onDecline,
                        enabled = !isResponsePending,
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(stringResource(R.string.opportunity_decline), fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

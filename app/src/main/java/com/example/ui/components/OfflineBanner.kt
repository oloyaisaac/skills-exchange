package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.a11y.announcementLiveRegion
import com.example.ui.theme.AmberUrgent
import com.example.ui.theme.Slate900

@Composable
fun OfflineStatusBar(
    isOnline: Boolean,
    // R13-P2-01: how much work is queued. Shown while offline *and* while online-but-draining, so a
    // user never has to guess whether their action was kept.
    queuedActions: Int = 0,
    // Failed work remains in Room for explicit recovery; it is separate from queued work because it
    // will not be retried automatically after its bounded budget is exhausted.
    failedActions: Int = 0,
    onReviewProblems: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    AnimatedVisibility(
        // Visible while offline, while something is still queued after reconnect, and while failed
        // work is retained for the user to review or retry.
        visible = !isOnline || queuedActions > 0 || failedActions > 0,
        enter = expandVertically(),
        exit = shrinkVertically(),
        modifier = modifier
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(AmberUrgent)
                .padding(horizontal = 16.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Start
            ) {
                Icon(
                    imageVector = Icons.Default.CloudOff,
                    contentDescription = "Offline Mode",
                    tint = Slate900,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    // R12-P2-01: externalised so the offline state is translatable.
                    // R12-P2-02: losing the network is a change of state — it is announced.
                    // A failed sync outranks a pending count: tell the user what needs review.
                    text = when {
                        failedActions > 0 -> stringResource(R.string.offline_banner_failed, failedActions)
                        queuedActions > 0 -> stringResource(R.string.offline_banner_queued, queuedActions)
                        else -> stringResource(R.string.offline_banner)
                    },
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate900,
                    modifier = Modifier.announcementLiveRegion()
                )
            }
            if (failedActions > 0 && onReviewProblems != null) {
                androidx.compose.material3.TextButton(
                    onClick = onReviewProblems,
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = stringResource(R.string.offline_banner_review),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900
                    )
                }
            }
        }
    }
}

package com.example.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.R
import com.example.data.remote.FirebaseService
import com.example.ui.theme.*

/**
 * Requirement 50: the operator's queue of personal-data access requests.
 *
 * THE GAP THIS CLOSES. `decideDataAccessRequest` was correct, capability-gated and audited from the day
 * it was written, and it could not be reached: it takes a `requestId` and nothing in the product ever
 * produced one. A statutory thirty-day deadline (`ACCESS_SLA_DAYS`) was therefore enforceable on paper
 * only -- in practice it was being met from somebody's memory, which is not a control and leaves no
 * evidence that it was met at all.
 *
 * WHAT THE OPERATOR SEES, AND IN WHAT ORDER. Actionable rows first, then the ones closest to breaching,
 * with the requester's own words for where their request has got to. The deadline is shown as DAYS
 * REMAINING and, when it has passed, as the plain fact that it is late -- a request that has breached is
 * still listed, because silence is not a decision and auto-closing it would hide the breach.
 *
 * THE ONE RULE THIS SCREEN MUST NOT BREAK. It never offers a verification the server will refuse. An
 * officer's own request arrives with `actionable = false` and a sentence saying why; both come from the
 * server, which applies the same `canVerifyAccessRequest` predicate the decision path uses. Rendering
 * them as given is what keeps the phone from holding a second copy of that rule.
 *
 * VERIFIED IS NOT FINISHED. A row that has been checked still has to have its copy sent, so it stays in
 * the queue with that stated. It is the row most likely to breach: the identity check was done and the
 * thing the person actually asked for has not happened.
 */
@Composable
fun DataAccessQueueSheet(
    isOpen: Boolean,
    state: com.example.ui.viewmodel.SkillsExchangeViewModel.DataAccessQueueState,
    onRefresh: () -> Unit,
    onSelect: (FirebaseService.AccessQueueRow?) -> Unit,
    onVerify: (String) -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth(0.96f)
                .fillMaxHeight(0.92f),
            shape = RoundedCornerShape(18.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier.fillMaxSize().padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = stringResource(R.string.access_queue_title),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900
                    )
                    TextButton(onClick = onRefresh, enabled = !state.isLoading) {
                        Text(
                            text = stringResource(
                                if (state.isLoading) R.string.access_queue_loading else R.string.access_queue_refresh
                            ),
                            fontSize = 12.sp
                        )
                    }
                }

                Text(
                    text = stringResource(R.string.access_queue_explainer),
                    fontSize = 11.5.sp,
                    color = Slate600
                )

                if (state.errorMessage != null) {
                    Text(text = state.errorMessage, fontSize = 11.5.sp, color = RedDanger)
                }

                val selected = state.selected
                if (selected != null) {
                    // The decision panel replaces the list for the row being decided. Leaving the list
                    // visible beside it invites a second tap on a different person mid-decision.
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = stringResource(R.string.access_queue_deciding, selected.requestId),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate900
                        )
                        Text(
                            text = selected.statusLabel,
                            fontSize = 11.5.sp,
                            color = Slate600
                        )

                        // "How did you check it was them" is a choice, not a free-text box. The three
                        // methods are the ones the server accepts, and each is named by what the officer
                        // physically did -- because "verified" with no account of how is a ritual.
                        Text(
                            text = stringResource(R.string.access_queue_method_label),
                            fontSize = 12.sp,
                            color = Slate700
                        )
                        var method by remember(selected.requestId) { mutableStateOf("CALLBACK_TO_NUMBER_ON_FILE") }
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            listOf(
                                "CALLBACK_TO_NUMBER_ON_FILE",
                                "DOCUMENT_CHECK",
                                "IN_APP_CHALLENGE"
                            ).forEach { value ->
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { method = value }
                                ) {
                                    RadioButton(
                                        selected = method == value,
                                        onClick = { method = value }
                                    )
                                    Text(
                                        text = when (value) {
                                            "CALLBACK_TO_NUMBER_ON_FILE" ->
                                                stringResource(R.string.access_queue_method_callback)
                                            "DOCUMENT_CHECK" ->
                                                stringResource(R.string.access_queue_method_document)
                                            else ->
                                                stringResource(R.string.access_queue_method_challenge)
                                        },
                                        fontSize = 12.sp,
                                        color = Slate800
                                    )
                                }
                            }
                        }

                        Text(
                            text = stringResource(R.string.access_queue_verify_warning),
                            fontSize = 10.5.sp,
                            color = Amber700
                        )

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onVerify(method) },
                                enabled = !state.isLoading
                            ) {
                                Text(
                                    text = stringResource(
                                        if (state.isLoading) R.string.access_queue_saving else R.string.access_queue_verify
                                    ),
                                    fontSize = 12.sp
                                )
                            }
                            OutlinedButton(onClick = { onSelect(null) }, enabled = !state.isLoading) {
                                Text(stringResource(R.string.incident_cancel), fontSize = 12.sp)
                            }
                        }
                    }
                } else {
                    if (state.rows.isEmpty() && !state.isLoading) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = stringResource(R.string.access_queue_empty),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = Slate800
                            )
                            Text(
                                text = stringResource(R.string.access_queue_empty_help),
                                fontSize = 11.sp,
                                color = Slate500
                            )
                        }
                    } else {
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(state.rows) { row ->
                                Surface(
                                    color = if (row.actionable) {
                                        MaterialTheme.colorScheme.surfaceVariant
                                    } else {
                                        MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)
                                    },
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable(enabled = row.actionable) { onSelect(row) }
                                ) {
                                    Column(
                                        Modifier.padding(12.dp),
                                        verticalArrangement = Arrangement.spacedBy(3.dp)
                                    ) {
                                        Text(
                                            text = row.requestId,
                                            fontSize = 12.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Slate900
                                        )
                                        // The requester's own words for where their request is, not an
                                        // internal status code.
                                        Text(
                                            text = row.statusLabel,
                                            fontSize = 11.sp,
                                            color = Slate600
                                        )
                                        // Days, not milliseconds: an operator decides whether to act
                                        // today, and "2419200000 ms" does not answer that.
                                        Text(
                                            text = if (row.overdue) {
                                                stringResource(R.string.access_queue_overdue)
                                            } else {
                                                stringResource(
                                                    R.string.access_queue_days_left,
                                                    (row.msRemaining / 86_400_000L).coerceAtLeast(0L)
                                                )
                                            },
                                            fontSize = 11.sp,
                                            color = if (row.overdue) RedDanger else Amber700
                                        )
                                        if (!row.actionable) {
                                            // The server's own sentence, rendered as written.
                                            Text(
                                                text = stringResource(
                                                    R.string.access_queue_cannot,
                                                    row.blockedReason
                                                ),
                                                fontSize = 10.5.sp,
                                                color = Slate500
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                TextButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(R.string.incident_cancel), fontSize = 12.sp, color = Slate500)
                }
            }
        }
    }
}

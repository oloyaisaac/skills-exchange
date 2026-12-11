package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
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
 * Requirement 48: the operator's safety-appeal queue.
 *
 * WHY THIS SCREEN IS THE WHOLE POINT. `decideSafetyAppeal` was written and tested, and it could not be
 * reached: nothing listed appeals, so deciding one required somebody outside the system to tell the
 * operator a reference. An appeal window is a promise that somebody will look, and for as long as this
 * screen did not exist the platform was freezing accounts with only the *appearance* of a review.
 *
 * THE ONE RULE THIS SCREEN ENFORCES. It never offers a decision the server will refuse. `actionable` and
 * its sentence come from the server, which computes them with the same predicate the decision uses — so
 * the officer who issued the restriction sees "you issued the decision being appealed" instead of a
 * button that fails after they have typed a paragraph of reasoning.
 *
 * Ordering is by TIME REMAINING, not arrival: the deadline is what runs out. A three-week-old appeal with
 * two days left is more urgent than one filed yesterday that closes next month.
 */
@Composable
fun SafetyAppealQueueSheet(
    isOpen: Boolean,
    state: com.example.ui.viewmodel.SkillsExchangeViewModel.SafetyAppealQueueState,
    onRefresh: () -> Unit,
    onSelect: (FirebaseService.AppealQueueRow?) -> Unit,
    onOutcomeChange: (String) -> Unit,
    onRationaleChange: (String) -> Unit,
    onDecide: () -> Unit,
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
                        text = stringResource(R.string.appeal_queue_title),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900
                    )
                    TextButton(onClick = onRefresh, enabled = !state.isLoading) {
                        Text(
                            text = stringResource(
                                if (state.isLoading) R.string.appeal_queue_loading else R.string.appeal_queue_refresh
                            ),
                            fontSize = 12.sp
                        )
                    }
                }

                Text(text = stringResource(R.string.appeal_queue_explainer), fontSize = 11.5.sp, color = Slate600)

                if (state.errorMessage != null) {
                    Text(text = state.errorMessage, fontSize = 11.5.sp, color = RedDanger)
                }
                if (state.decisionMessage != null) {
                    Text(text = state.decisionMessage, fontSize = 11.5.sp, color = IndustrialEmerald)
                }

                val selected = state.selected
                if (selected != null) {
                    // The decision form replaces the list for the row being decided: leaving the list
                    // visible beside it invites a second tap on a different appeal mid-decision.
                    Column(
                        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.appeal_queue_deciding, selected.appealRef),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate900
                        )
                        Text(
                            text = stringResource(R.string.appeal_queue_against, selected.enforcementRef),
                            fontSize = 11.sp,
                            color = Slate600
                        )

                        Text(text = stringResource(R.string.appeal_queue_outcome_label), fontSize = 12.sp, color = Slate700)
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            listOf("OVERTURNED", "REDUCED", "UPHELD").forEach { value ->
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.fillMaxWidth().clickable { onOutcomeChange(value) }
                                ) {
                                    RadioButton(
                                        selected = state.outcome == value,
                                        onClick = { onOutcomeChange(value) }
                                    )
                                    Text(
                                        // Each option states its consequence, because "OVERTURNED" on its
                                        // own does not tell an operator that somebody's income resumes.
                                        text = when (value) {
                                            "OVERTURNED" -> stringResource(R.string.appeal_outcome_overturned)
                                            "REDUCED" -> stringResource(R.string.appeal_outcome_reduced)
                                            else -> stringResource(R.string.appeal_outcome_upheld)
                                        },
                                        fontSize = 12.sp,
                                        color = Slate800
                                    )
                                }
                            }
                        }

                        OutlinedTextField(
                            value = state.rationale,
                            onValueChange = onRationaleChange,
                            label = { Text(stringResource(R.string.appeal_queue_rationale), fontSize = 12.sp) },
                            modifier = Modifier.fillMaxWidth().heightIn(min = 110.dp),
                            enabled = !state.isDeciding
                        )
                        Text(
                            text = stringResource(R.string.appeal_queue_rationale_help),
                            fontSize = 10.5.sp,
                            color = Slate500
                        )

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = onDecide,
                                enabled = !state.isDeciding && state.rationale.trim().length >= 20
                            ) {
                                Text(
                                    text = stringResource(
                                        if (state.isDeciding) R.string.appeal_queue_saving else R.string.appeal_queue_decide
                                    ),
                                    fontSize = 12.sp
                                )
                            }
                            OutlinedButton(onClick = { onSelect(null) }, enabled = !state.isDeciding) {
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
                                text = stringResource(R.string.appeal_queue_empty),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = Slate800
                            )
                            Text(
                                text = stringResource(R.string.appeal_queue_empty_help),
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
                                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text(
                                            text = row.appealRef,
                                            fontSize = 12.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Slate900
                                        )
                                        Text(
                                            text = stringResource(R.string.appeal_queue_against, row.enforcementRef),
                                            fontSize = 11.sp,
                                            color = Slate600
                                        )
                                        // Time remaining in DAYS, because "2419200000 ms" means nothing to a
                                        // person deciding whether to act today.
                                        Text(
                                            text = if (row.expired) {
                                                stringResource(R.string.appeal_queue_expired)
                                            } else {
                                                stringResource(
                                                    R.string.appeal_queue_days_left,
                                                    (row.msRemaining / 86_400_000L).coerceAtLeast(0L)
                                                )
                                            },
                                            fontSize = 11.sp,
                                            color = if (row.expired) RedDanger else Amber700
                                        )
                                        if (!row.actionable) {
                                            // The server's own sentence, rendered as written. This is what
                                            // stops the screen offering a decision that will be refused.
                                            Text(
                                                text = stringResource(R.string.appeal_queue_cannot, row.blockedReason),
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

package com.example.ui.components

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Remove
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
import com.example.ui.theme.*
import com.example.ui.viewmodel.SkillsExchangeViewModel

/**
 * Item C: the maintenance switch, as an operator uses it at 2am.
 *
 * WHAT THIS SCREEN IS FOR. Something is broken, and half-working is worse than stopped: a collection that
 * starts and cannot confirm leaves a resident's money in a state nobody can see. This is where an operator
 * stops ONE capability so the platform refuses plainly instead of failing halfway.
 *
 * WHY IT IS A LIST OF CAPABILITIES AND NOT ONE BIG SWITCH. During a payout-provider outage the platform
 * must stop moving money and must keep letting workers answer the customers waiting on them. A single
 * global stop would make the outage worse in order to make it safe, and operators route around switches
 * that force that choice.
 *
 * WHY EVERY SWITCH DEMANDS A REASON AND AN END. The reason is shown, word for word, to whoever is refused
 * -- so it must be written for them, not for the operator's notes. The end is the promise the support
 * queue can quote, and it is what makes an OVERDUE window visible: a switch nobody remembers turning on
 * is how a temporary outage becomes a permanent one.
 *
 * EMERGENCY IS SHOWN BUT CANNOT BE SWITCHED OFF. That is the server's rule, and the disabled row is how a
 * person learns it rather than discovering it by being refused.
 */
@Composable
fun MaintenanceModeSheet(
    isOpen: Boolean,
    state: SkillsExchangeViewModel.MaintenanceState,
    onCapabilityChange: (String) -> Unit,
    onReasonChange: (String) -> Unit,
    onEndsInHoursChange: (Int) -> Unit,
    onEnter: () -> Unit,
    onExit: (String) -> Unit,
    onRefresh: () -> Unit,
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
                .fillMaxHeight(0.94f),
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
                        text = stringResource(R.string.maintenance_title),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900
                    )
                    TextButton(onClick = onRefresh, enabled = !state.isLoading) {
                        Text(
                            text = stringResource(
                                if (state.isLoading) R.string.maintenance_loading else R.string.maintenance_refresh
                            ),
                            fontSize = 12.sp
                        )
                    }
                }

                Text(
                    text = stringResource(R.string.maintenance_explainer),
                    fontSize = 11.5.sp,
                    color = Slate600
                )

                if (state.message != null) {
                    Text(text = state.message, fontSize = 11.5.sp, color = Slate800)
                }

                Column(
                    modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    // WHAT IS OFF RIGHT NOW. Overdue first, because the window everyone has stopped thinking
                    // about is the one that is a problem.
                    if (state.pauses.isEmpty()) {
                        Text(
                            text = stringResource(R.string.maintenance_none),
                            fontSize = 12.sp,
                            color = Slate600
                        )
                    } else {
                        val ordered = state.pauses.sortedByDescending { it.overdue }
                        ordered.forEach { pause ->
                            Surface(
                                color = if (pause.overdue) Amber100 else MaterialTheme.colorScheme.surfaceVariant,
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    Modifier.padding(10.dp),
                                    verticalArrangement = Arrangement.spacedBy(3.dp)
                                ) {
                                    Text(
                                        text = pause.capability,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Slate900
                                    )
                                    // The operator's own sentence, as the market is seeing it.
                                    Text(text = pause.reason, fontSize = 11.sp, color = Slate700)
                                    if (pause.overdue) {
                                        Text(
                                            text = stringResource(R.string.maintenance_overdue),
                                            fontSize = 10.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = RedDanger
                                        )
                                    }
                                    if (state.canManage && pause.windowId.isNotBlank()) {
                                        OutlinedButton(
                                            onClick = { onExit(pause.windowId) },
                                            enabled = !state.isLoading
                                        ) {
                                            Text(
                                                stringResource(R.string.maintenance_reopen),
                                                fontSize = 11.5.sp
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))

                    if (!state.canManage) {
                        // Said plainly rather than hiding the form: a person who can see the switch and not
                        // use it knows who to ask; one who sees nothing assumes it does not exist.
                        Text(
                            text = stringResource(R.string.maintenance_no_permission),
                            fontSize = 11.sp,
                            color = Slate500
                        )
                    } else {
                        Text(
                            text = stringResource(R.string.maintenance_pause_label),
                            fontSize = 12.sp,
                            color = Slate700
                        )
                        Column {
                            // Only the capabilities that are ENFORCED are selectable. MESSAGING and ONBOARDING
                            // are shown, greyed, with the reason: a switch that changes nothing teaches the
                            // operator the console cannot be trusted, and they find that out mid-incident.
                            // The server refuses them too -- this is the explanation, not the gate.
                            listOf("PAYMENTS", "NEW_WORK", "MESSAGING", "ONBOARDING", "EMERGENCY").forEach { value ->
                                val isEmergency = value == "EMERGENCY"
                                // Every capability in this list now has a real enforcement point, so the
                                // only row that cannot be selected is EMERGENCY. If one is ever removed
                                // from ENFORCED_CAPABILITIES server-side, the enter call refuses it and
                                // says why -- the screen does not need a second, older copy of that list.
                                val isSelectable = !isEmergency
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    RadioButton(
                                        selected = state.capability == value,
                                        // Unselectable rows say WHY beside them, so the operator learns the
                                        // constraint from the screen rather than from a refusal.
                                        onClick = { if (isSelectable) onCapabilityChange(value) },
                                        enabled = isSelectable && !state.isLoading
                                    )
                                    Column {
                                        Text(
                                            text = when (value) {
                                                "PAYMENTS" -> stringResource(R.string.maintenance_cap_payments)
                                                "NEW_WORK" -> stringResource(R.string.maintenance_cap_new_work)
                                                "MESSAGING" -> stringResource(R.string.maintenance_cap_messaging)
                                                "ONBOARDING" -> stringResource(R.string.maintenance_cap_onboarding)
                                                else -> stringResource(R.string.maintenance_cap_emergency)
                                            },
                                            fontSize = 12.sp,
                                            color = if (isEmergency) Slate500 else Slate800
                                        )
                                        if (isEmergency) {
                                            Text(
                                                text = stringResource(R.string.maintenance_emergency_locked),
                                                fontSize = 10.sp,
                                                color = Slate500
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        OutlinedTextField(
                            value = state.reason,
                            onValueChange = onReasonChange,
                            label = {
                                Text(
                                    stringResource(R.string.maintenance_reason_label),
                                    fontSize = 12.sp
                                )
                            },
                            modifier = Modifier.fillMaxWidth().heightIn(min = 90.dp),
                            enabled = !state.isLoading
                        )
                        Text(
                            text = stringResource(R.string.maintenance_reason_help),
                            fontSize = 10.5.sp,
                            color = Slate500
                        )

                        Text(
                            text = stringResource(R.string.maintenance_ends_label),
                            fontSize = 11.sp,
                            color = Slate600
                        )
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            OutlinedButton(
                                onClick = { onEndsInHoursChange(state.endsInHours - 1) },
                                enabled = !state.isLoading && state.endsInHours > 1
                                                            ) {
                                    Icon(
                                        Icons.Default.Remove,
                                        contentDescription = stringResource(R.string.announcement_compose_fewer_days)
                                    )
                                }
                            Text(
                                text = stringResource(R.string.maintenance_hours, state.endsInHours),
                                modifier = Modifier.padding(horizontal = 12.dp),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold
                            )
                            OutlinedButton(
                                onClick = { onEndsInHoursChange(state.endsInHours + 1) },
                                enabled = !state.isLoading && state.endsInHours < 168
                                                            ) {
                                    Icon(
                                        Icons.Default.Add,
                                        contentDescription = stringResource(R.string.announcement_compose_more_days)
                                    )
                                }
                        }

                        Button(
                            onClick = onEnter,
                            enabled = !state.isLoading && state.reason.trim().length >= 20
                        ) {
                            Text(
                                text = stringResource(
                                    if (state.isLoading) {
                                        R.string.maintenance_saving
                                    } else {
                                        R.string.maintenance_pause_now
                                    }
                                ),
                                fontSize = 12.sp
                            )
                        }
                    }
                }

                TextButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(R.string.announcements_close), fontSize = 12.sp, color = Slate500)
                }
            }
        }
    }
}

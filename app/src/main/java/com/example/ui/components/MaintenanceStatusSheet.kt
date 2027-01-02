package com.example.ui.components

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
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
import java.text.DateFormat
import java.util.Date

/** Read-only service status for signed-in customers and workers; no operator controls are composed here. */
@Composable
fun MaintenanceStatusSheet(
    isOpen: Boolean,
    state: SkillsExchangeViewModel.MaintenanceState,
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
                .fillMaxWidth(0.94f)
                .fillMaxHeight(0.82f),
            shape = RoundedCornerShape(18.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier.fillMaxSize().padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
                ) {
                    Text(
                        text = stringResource(R.string.service_status_title),
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900
                    )
                    TextButton(onClick = onRefresh, enabled = !state.isLoading) {
                        Text(
                            stringResource(
                                if (state.isLoading) R.string.maintenance_loading else R.string.common_refresh
                            ),
                            fontSize = 12.sp
                        )
                    }
                }

                Text(
                    text = stringResource(R.string.service_status_intro),
                    fontSize = 12.sp,
                    color = Slate600
                )

                if (state.statusRefreshFailed && state.statusAvailable && state.pauses.isNotEmpty()) {
                    Text(
                        text = stringResource(R.string.service_status_refresh_failed),
                        fontSize = 11.5.sp,
                        color = Slate600
                    )
                }

                Column(
                    modifier = Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    when {
                        !state.statusAvailable && state.isLoading -> Text(
                            text = stringResource(R.string.service_status_checking),
                            fontSize = 12.sp,
                            color = Slate600
                        )
                        !state.statusAvailable && state.statusRefreshFailed -> Text(
                            text = stringResource(R.string.service_status_unavailable),
                            fontSize = 12.sp,
                            color = RedDanger
                        )
                        !state.statusAvailable -> Text(
                            text = stringResource(R.string.service_status_unknown),
                            fontSize = 12.sp,
                            color = Slate600
                        )
                        state.statusRefreshFailed && state.pauses.isEmpty() -> Text(
                            text = stringResource(R.string.service_status_unavailable),
                            fontSize = 12.sp,
                            color = RedDanger
                        )
                        state.pauses.isEmpty() -> Text(
                            text = stringResource(R.string.maintenance_none),
                            fontSize = 12.sp,
                            color = Slate600
                        )
                        else -> state.pauses.sortedByDescending { it.overdue }.forEach { pause ->
                            val capabilityLabel = when (pause.capability.uppercase()) {
                                "PAYMENTS" -> R.string.maintenance_cap_payments
                                "NEW_WORK" -> R.string.maintenance_cap_new_work
                                "MESSAGING" -> R.string.maintenance_cap_messaging
                                "ONBOARDING" -> R.string.maintenance_cap_onboarding
                                "EMERGENCY" -> R.string.maintenance_cap_emergency
                                else -> R.string.service_status_other
                            }
                            val expectedEnd = remember(pause.expectedEndAt) {
                                if (pause.expectedEndAt > 0L) {
                                    DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT)
                                        .format(Date(pause.expectedEndAt))
                                } else null
                            }
                            Surface(
                                color = if (pause.overdue) Amber100 else MaterialTheme.colorScheme.surfaceVariant,
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Text(
                                        text = stringResource(capabilityLabel),
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Slate900
                                    )
                                    Text(text = pause.reason, fontSize = 12.sp, color = Slate700)
                                    Text(
                                        text = expectedEnd?.let {
                                            stringResource(R.string.service_status_expected_end, it)
                                        } ?: stringResource(R.string.service_status_time_unknown),
                                        fontSize = 11.sp,
                                        color = Slate600
                                    )
                                    if (pause.overdue) {
                                        Text(
                                            text = stringResource(R.string.maintenance_overdue),
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = RedDanger
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                HorizontalDivider()
                TextButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(R.string.common_close), fontSize = 12.sp, color = Slate500)
                }
            }
        }
    }
}

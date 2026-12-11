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
import com.example.ui.theme.*
import com.example.ui.viewmodel.SkillsExchangeViewModel

/**
 * Requirement 49: announcements, as a person sees them.
 *
 * WHY A SHEET AND NOT A NOTIFICATION ALONE. A push is a courtesy that an OS may drop, a person may swipe
 * away, or a 2G handset may never receive. The record is the announcement; this screen reads it. Somebody
 * who was asleep when a notice went out can still find it here, and the platform can still say what it
 * told people and when.
 *
 * WHY DISMISSAL IS NOT ACKNOWLEDGEMENT. Closing the sheet only collapses it. A CRITICAL notice stays on the
 * badge until the person presses "I have read this", because a product that treats a closed dialog as a
 * read receipt has no way to know whether a safety notice reached anyone -- and that number is the whole
 * point of read state.
 *
 * ORDERING IS THE SERVER'S. Priority first, then newest. This screen does not re-sort: a client that
 * reordered would put the freshest ROUTINE note above an older CRITICAL one, which is the mistake the
 * ranking exists to prevent.
 */
@Composable
fun AnnouncementsSheet(
    isOpen: Boolean,
    state: SkillsExchangeViewModel.AnnouncementsState,
    onAcknowledge: (String) -> Unit,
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
                        text = stringResource(R.string.announcements_title),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900
                    )
                    TextButton(onClick = onRefresh, enabled = !state.isLoading) {
                        Text(
                            text = stringResource(
                                if (state.isLoading) R.string.announcements_loading else R.string.announcements_refresh
                            ),
                            fontSize = 12.sp
                        )
                    }
                }

                if (state.errorMessage != null) {
                    Text(text = state.errorMessage, fontSize = 11.5.sp, color = RedDanger)
                }

                if (state.items.isEmpty() && !state.isLoading) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.announcements_empty),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate800
                        )
                        Text(
                            text = stringResource(R.string.announcements_empty_help),
                            fontSize = 11.sp,
                            color = Slate500
                        )
                    }
                } else {
                    Column(
                        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        state.items.forEach { item ->
                            Surface(
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    // The priority is shown as a word, not a colour alone: a red border with
                                    // no label is invisible to a person with colour blindness and to anyone
                                    // reading in bright sunlight, which is most of this market.
                                    Text(
                                        text = when (item.priority) {
                                            "CRITICAL" -> stringResource(R.string.announcements_priority_critical)
                                            "IMPORTANT" -> stringResource(R.string.announcements_priority_important)
                                            else -> stringResource(R.string.announcements_priority_routine)
                                        },
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = if (item.priority == "CRITICAL") RedDanger else Slate500
                                    )
                                    Text(
                                        text = item.title,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Slate900
                                    )
                                    Text(text = item.body, fontSize = 12.sp, color = Slate700)

                                    if (item.acknowledged) {
                                        Text(
                                            text = stringResource(R.string.announcements_read),
                                            fontSize = 10.5.sp,
                                            color = IndustrialEmerald
                                        )
                                    } else {
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            if (item.mustAcknowledge) {
                                                // Only CRITICAL gets a "mark as read" that is also the only way
                                                // to clear the badge. Everything else can be left unread
                                                // without nagging, or the nag would be trained away.
                                                Button(onClick = { onAcknowledge(item.announcementId) }) {
                                                    Text(
                                                        stringResource(R.string.announcements_mark_read),
                                                        fontSize = 11.5.sp
                                                    )
                                                }
                                            } else {
                                                TextButton(onClick = { onAcknowledge(item.announcementId) }) {
                                                    Text(
                                                        stringResource(R.string.announcements_mark_read),
                                                        fontSize = 11.5.sp
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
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

/**
 * Requirement 49: the operator's composer and history.
 *
 * WHY PUBLISHING IS A FORM AND NOT A TEXT BOX. The three fields besides the sentence are the controls: an
 * END DATE means the notice stops being true rather than becoming furniture; an AUDIENCE means a customer
 * is not told about worker payouts; a PRIORITY means CRITICAL still means something the tenth time. A
 * single box "send to everyone" is the version of this feature that gets misused.
 *
 * WITHDRAWAL IS SHOWN BESIDE PUBLICATION, not hidden in a settings screen. Taking something back is the
 * action most likely to be needed under time pressure and least likely to be findable.
 */
@Composable
fun AnnouncementComposerSheet(
    isOpen: Boolean,
    state: SkillsExchangeViewModel.AnnouncementComposerState,
    onTitleChange: (String) -> Unit,
    onBodyChange: (String) -> Unit,
    onPriorityChange: (String) -> Unit,
    onAudienceChange: (String) -> Unit,
    onDistrictChange: (String) -> Unit,
    onStartDaysChange: (Int) -> Unit,
    onRunDaysChange: (Int) -> Unit,
    onPublish: () -> Unit,
    onRefreshHistory: () -> Unit,
    onWithdraw: (String, String) -> Unit,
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
                Text(
                    text = stringResource(R.string.announcement_compose_title),
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate900
                )
                Text(
                    text = stringResource(R.string.announcement_compose_explainer),
                    fontSize = 11.sp,
                    color = Slate600
                )

                if (state.message != null) {
                    Text(text = state.message, fontSize = 11.5.sp, color = Slate800)
                }

                Column(
                    modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = state.title,
                        onValueChange = onTitleChange,
                        label = { Text(stringResource(R.string.announcement_compose_heading), fontSize = 12.sp) },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !state.isPublishing
                    )
                    OutlinedTextField(
                        value = state.body,
                        onValueChange = onBodyChange,
                        label = { Text(stringResource(R.string.announcement_compose_message), fontSize = 12.sp) },
                        modifier = Modifier.fillMaxWidth().heightIn(min = 100.dp),
                        enabled = !state.isPublishing
                    )
                    Text(
                        text = stringResource(R.string.announcement_compose_body_help),
                        fontSize = 10.5.sp,
                        color = Slate500
                    )

                    Text(
                        text = stringResource(R.string.announcement_compose_priority),
                        fontSize = 12.sp,
                        color = Slate700
                    )
                    Column {
                        listOf("CRITICAL", "IMPORTANT", "ROUTINE").forEach { value ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                RadioButton(
                                    selected = state.priority == value,
                                    onClick = { onPriorityChange(value) }
                                )
                                Text(
                                    text = when (value) {
                                        "CRITICAL" ->
                                            stringResource(R.string.announcement_compose_priority_critical)
                                        "IMPORTANT" ->
                                            stringResource(R.string.announcement_compose_priority_important)
                                        else -> stringResource(R.string.announcement_compose_priority_routine)
                                    },
                                    fontSize = 12.sp,
                                    color = Slate800
                                )
                            }
                        }
                    }

                    Text(
                        text = stringResource(R.string.announcement_compose_audience),
                        fontSize = 12.sp,
                        color = Slate700
                    )
                    Column {
                        listOf("EVERYONE", "WORKERS", "CUSTOMERS", "DISTRICT").forEach { value ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                RadioButton(
                                    selected = state.audience == value,
                                    onClick = { onAudienceChange(value) }
                                )
                                Text(
                                    text = when (value) {
                                        "EVERYONE" -> stringResource(R.string.announcement_compose_aud_everyone)
                                        "WORKERS" -> stringResource(R.string.announcement_compose_aud_workers)
                                        "CUSTOMERS" -> stringResource(R.string.announcement_compose_aud_customers)
                                        else -> stringResource(R.string.announcement_compose_aud_district)
                                    },
                                    fontSize = 12.sp,
                                    color = Slate800
                                )
                            }
                        }
                    }
                    if (state.audience == "DISTRICT") {
                        OutlinedTextField(
                            value = state.district,
                            onValueChange = onDistrictChange,
                            label = {
                                Text(stringResource(R.string.announcement_compose_district), fontSize = 12.sp)
                            },
                            modifier = Modifier.fillMaxWidth(),
                            enabled = !state.isPublishing
                        )
                    }

                    // Days rather than a date picker. An operator under pressure can answer "for how long"
                    // far more reliably than they can pick the right date on a calendar.
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.announcement_compose_starts_in),
                                fontSize = 11.sp,
                                color = Slate600
                            )
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                // Icons rather than a "−" glyph: a bare symbol typed as copy is not a
                                // sentence, cannot be localised, and reads as text to a screen reader.
                                IconButton(
                                    onClick = { onStartDaysChange(state.startInDays - 1) },
                                    enabled = !state.isPublishing && state.startInDays > 0
                                ) {
                                    Icon(
                                        Icons.Default.Remove,
                                        contentDescription = stringResource(R.string.announcement_compose_fewer_days)
                                    )
                                }
                                Text(
                                    text = state.startInDays.toString(),
                                    modifier = Modifier.padding(horizontal = 10.dp),
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                IconButton(
                                    onClick = { onStartDaysChange(state.startInDays + 1) },
                                    enabled = !state.isPublishing
                                ) {
                                    Icon(
                                        Icons.Default.Add,
                                        contentDescription = stringResource(R.string.announcement_compose_more_days)
                                    )
                                }
                            }
                        }
                        Column(Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.announcement_compose_runs_for),
                                fontSize = 11.sp,
                                color = Slate600
                            )
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(
                                    onClick = { onRunDaysChange(state.runForDays - 1) },
                                    enabled = !state.isPublishing && state.runForDays > 1
                                ) {
                                    Icon(
                                        Icons.Default.Remove,
                                        contentDescription = stringResource(R.string.announcement_compose_fewer_days)
                                    )
                                }
                                Text(
                                    text = state.runForDays.toString(),
                                    modifier = Modifier.padding(horizontal = 10.dp),
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                IconButton(
                                    onClick = { onRunDaysChange(state.runForDays + 1) },
                                    enabled = !state.isPublishing && state.runForDays < 90
                                ) {
                                    Icon(
                                        Icons.Default.Add,
                                        contentDescription = stringResource(R.string.announcement_compose_more_days)
                                    )
                                }
                            }
                        }
                    }

                    Button(
                        onClick = onPublish,
                        enabled = !state.isPublishing && state.title.trim().length >= 4 &&
                            state.body.trim().length >= 20
                    ) {
                        Text(
                            text = stringResource(
                                if (state.isPublishing) {
                                    R.string.announcement_compose_publishing
                                } else {
                                    R.string.announcement_compose_publish
                                }
                            ),
                            fontSize = 12.sp
                        )
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 6.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = stringResource(R.string.announcement_history_title),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate900
                        )
                        TextButton(onClick = onRefreshHistory, enabled = !state.isLoadingHistory) {
                            Text(stringResource(R.string.announcements_refresh), fontSize = 11.5.sp)
                        }
                    }

                    if (state.history.isEmpty() && !state.isLoadingHistory) {
                        Text(
                            text = stringResource(R.string.announcement_history_empty),
                            fontSize = 11.sp,
                            color = Slate500
                        )
                    }

                    state.history.forEach { row ->
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Text(
                                    text = row.title,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Slate900
                                )
                                Text(
                                    text = stringResource(
                                        R.string.announcement_history_line,
                                        row.priority,
                                        row.audience,
                                        row.state
                                    ),
                                    fontSize = 10.5.sp,
                                    color = Slate600
                                )
                                if (row.state != "Withdrawn" && row.state != "Finished") {
                                    // Withdraw, not delete. The notice stays in the list afterwards with
                                    // its reason, because the people who read it are owed that.
                                    var reason by remember(row.announcementId) { mutableStateOf("") }
                                    OutlinedTextField(
                                        value = reason,
                                        onValueChange = { reason = it },
                                        label = {
                                            Text(
                                                stringResource(R.string.announcement_history_reason),
                                                fontSize = 11.sp
                                            )
                                        },
                                        modifier = Modifier.fillMaxWidth(),
                                        enabled = !state.isPublishing
                                    )
                                    OutlinedButton(
                                        onClick = { onWithdraw(row.announcementId, reason) },
                                        enabled = reason.trim().length >= 20
                                    ) {
                                        Text(
                                            stringResource(R.string.announcement_history_withdraw),
                                            fontSize = 11.5.sp
                                        )
                                    }
                                } else if (row.withdrawnReason.isNotBlank()) {
                                    Text(
                                        text = stringResource(
                                            R.string.announcement_history_why,
                                            row.withdrawnReason
                                        ),
                                        fontSize = 10.5.sp,
                                        color = Slate500
                                    )
                                }
                            }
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

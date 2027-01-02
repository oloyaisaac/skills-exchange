package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.remote.ReportHistoryItem
import com.example.ui.theme.*
import com.example.data.remote.ReportHistoryPresentation

/**
 * GAP-007 AC4: the reports this account filed, and what became of them.
 *
 * WHY THIS SCREEN HAD TO EXIST AT ALL. The story's acceptance criterion is not "a user can file a
 * report" -- `ProviderDetailSheet` and `MessageReportSheet` already did that -- it is "file an abuse
 * report from a real screen AND SEE THEIR REPORT HISTORY". Without the second half, filing is a
 * message into a void: the person has no way to learn whether anyone read it, so the rational move is
 * to file again, and again. That is how one incident becomes five rows in a moderator's queue and how
 * a person concludes that reporting does nothing.
 *
 * WHY IT READS THE SERVER AND NOT ROOM. `ReportEntity`/`getReportsByUser` look like the data source
 * for this screen and are the wrong one. `reportUser` writes a local row only after the server
 * accepts, but `reportMessage` -- reporting harassment inside a job conversation -- deliberately
 * writes NO local row, because the evidence of a message report is the server's copy of the message
 * and a device row would be a weaker second record of the same event. A history built on Room would
 * therefore omit every message report: the person harassed in a chat would open "my reports" and find
 * the one thing missing. The local rows also die with the install.
 *
 * WHAT THIS SCREEN DOES NOT SHOW: the moderators' internal notes. `adminNotes` is written for
 * operators; the person gets `outcome`, the decision an auditor can read. Showing the notes field
 * would leak how a moderator reasoned about a report in drafts.
 *
 * @param items the server's rows, newest first (`createdAt` descending in the query).
 * @param isLoading a refresh is in flight. The button is disabled in this state so a second tap cannot
 *   stack two reads; the existing rows stay visible underneath.
 * @param message the server's refusal, or the "could not reach it" sentence, or null. Never replaces
 *   the rows -- an offline refresh must not blank a real history.
 * @param isSignedIn selects the empty-state wording, because "you have filed nothing" and "you are not
 *   signed in" are opposite facts that both render as an empty list.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReportHistorySheet(
    isOpen: Boolean,
    items: List<ReportHistoryItem>,
    isLoading: Boolean,
    message: String?,
    isSignedIn: Boolean,
    onRefresh: () -> Unit,
    onDismissMessage: () -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.6f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 20.dp)
        ) {
            Text(
                text = stringResource(R.string.report_history_kicker),
                fontSize = 10.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 1.sp,
                color = SignalBlue
            )
            Text(
                text = stringResource(R.string.report_history_heading),
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900,
                modifier = Modifier.padding(top = 2.dp, bottom = 4.dp)
            )
            Text(
                text = stringResource(R.string.report_history_intro),
                fontSize = 11.sp,
                color = Slate700,
                modifier = Modifier.padding(bottom = 8.dp)
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = if (items.isEmpty()) {
                        ""
                    } else {
                        stringResource(R.string.report_history_count, items.size)
                    },
                    fontSize = 11.sp,
                    color = Slate700,
                    modifier = Modifier.weight(1f)
                )
                TextButton(onClick = onRefresh, enabled = !isLoading) {
                    Icon(
                        imageVector = Icons.Filled.Refresh,
                        contentDescription = null,
                        tint = if (isLoading) Slate400 else SignalBlue,
                        modifier = Modifier.size(14.dp)
                    )
                    Spacer(Modifier.width(4.dp))
                    Text(
                        text = stringResource(
                            if (isLoading) R.string.report_history_refreshing
                            else R.string.report_history_refresh
                        ),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isLoading) Slate400 else SignalBlue
                    )
                }
            }

            // The message sits ABOVE the list and dismisses on its own, so it never pushes the rows
            // out of sight. A history screen whose only content is an error is the failure this
            // parameter exists to avoid.
            message?.let { text ->
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = Slate100,
                    border = BorderStroke(1.dp, Slate300),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 8.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(start = 10.dp, end = 4.dp, top = 6.dp, bottom = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = text,
                            fontSize = 11.sp,
                            color = Slate800,
                            modifier = Modifier.weight(1f)
                        )
                        // NOT `Modifier.size(28.dp)`. A dismiss control on a sheet that a person
                        // reaches for one-handed, right after reading "no action was taken" about
                        // their own harassment report, is exactly the target that must not be 28dp.
                        // Material's floor is 48dp and `check_ui_copy` enforces it.
                        IconButton(onClick = onDismissMessage) {
                            Icon(
                                imageVector = Icons.Filled.Clear,
                                contentDescription = stringResource(R.string.report_history_dismiss_message),
                                tint = Slate600,
                                modifier = Modifier.size(14.dp)
                            )
                        }
                    }
                }
            }

            if (items.isEmpty()) {
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = Slate100,
                    border = BorderStroke(1.dp, Slate300),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        // Three different empty states, and they are not interchangeable: signed out,
                        // "could not reach the server", and "you have filed nothing".
                        text = ReportHistoryPresentation.emptyMessage(
                            isSignedIn = isSignedIn,
                            hadError = message != null
                        ),
                        fontSize = 12.sp,
                        color = Slate800,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        // Bounded so the sheet does not try to be infinitely tall inside a
                        // ModalBottomSheet, which clamps its own content height.
                        .heightIn(max = 420.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(items, key = { it.id }) { item ->
                        ReportHistoryRow(item)
                    }
                }
            }
        }
    }
}

/** One report. Split out so the list's key/item pair stays one line and reads as a list. */
@Composable
private fun ReportHistoryRow(item: ReportHistoryItem) {
    // The deadline comparison is computed once per composition with a single "now", not once per
    // call inside the text builder: two rows rendered milliseconds apart must not disagree.
    val now = remember { System.currentTimeMillis() }
    val pastFirstResponse = item.isPastFirstResponseAt(now)

    Surface(
        shape = RoundedCornerShape(6.dp),
        // NOT Color.White: the row is a surface, and a hardcoded white one stays white in dark
        // theme. `check_hardcoded_surfaces` exists because that is a whole-class mistake.
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, Slate300),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = ReportHistoryPresentation.categoryLabel(item.category),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 0.5.sp,
                    color = SignalBlue,
                    modifier = Modifier.weight(1f)
                )
                // The status is the thing a person opens this screen for, so it is styled as the
                // most prominent word on the row, and a closed report is tinted differently from an
                // open one so a long list scans by outcome.
                Text(
                    text = ReportHistoryPresentation.statusLabel(item.status),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = when {
                        item.status == com.example.data.remote.ReportCategories.DISMISSED -> Slate600
                        item.isClosed -> IndustrialEmerald
                        pastFirstResponse -> AmberUrgent
                        else -> Slate700
                    }
                )
            }

            Text(
                text = ReportHistoryPresentation.subjectLine(item),
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 2.dp)
            )

            Text(
                text = ReportHistoryPresentation.nextStep(
                    status = item.status,
                    isPastFirstResponse = pastFirstResponse,
                    hasOutcome = item.outcome.isNotBlank()
                ),
                fontSize = 11.sp,
                color = Slate700,
                modifier = Modifier.padding(top = 2.dp)
            )

            // The reporter's OWN words, echoed back. This is what makes the row recognisable a week
            // later; the subject name alone does not distinguish two reports about the same account.
            if (item.details.isNotBlank()) {
                Text(
                    text = item.details,
                    fontSize = 11.sp,
                    color = Slate600,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 4.dp)
                )
            }

            // The operator's written decision, only when there is one. A message report says where it
            // happened, because "a message" with no job is not something a person can place.
            if (item.outcome.isNotBlank()) {
                Text(
                    text = item.outcome,
                    fontSize = 11.sp,
                    color = Slate800,
                    modifier = Modifier.padding(top = 4.dp)
                )
            }
            if (item.messageRef) {
                Text(
                    text = stringResource(R.string.report_history_message_evidence),
                    fontSize = 10.sp,
                    color = Slate600,
                    modifier = Modifier.padding(top = 4.dp)
                )
            }
        }
    }
}

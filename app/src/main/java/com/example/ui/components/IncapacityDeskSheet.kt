package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R

/**
 * Scenario 3, operator side: the incapacity desk.
 *
 * THE QUEUE SHOWS LESS THAN IT KNOWS, ON PURPOSE. Each row carries the report id, the job, the reporter's
 * role and how long it has waited -- and NO medical note, because `incidentQueueRow` keeps it out and adds
 * `noteRedacted`. An operator scanning this list learns that a report exists, not what somebody said in it.
 * Opening one is a separate, recorded act (`getIncapacityReport` writes to the sensitive-read ledger), which
 * is the difference between "I glanced at the queue" and "I read this person's account of a collapse".
 *
 * WHAT IT DOES NOT OFFER:
 *  - No "dispatch" or "send help" button. There is nothing behind one; the platform cannot send anybody, and
 *    a button implying otherwise on this screen would be the worst place in the app to be untruthful.
 *  - No phone number to call, because none is collected for this flow. If a callback path is ever built, it
 *    appears here and the emergency notice can finally say so.
 *
 * The waiting time is the most important number on the row: `ACKNOWLEDGEMENT_SLA_MS` is five minutes, and a
 * report older than that is the platform having already broken the only promise it makes.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun IncapacityDeskSheet(
    isOpen: Boolean,
    rows: List<Map<String, Any>>,
    isLoading: Boolean,
    error: String?,
    onRefresh: () -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp)
        ) {
            Text(
                text = stringResource(R.string.incapacity_desk_title),
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = stringResource(R.string.incapacity_desk_subtitle),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(14.dp))

            when {
                isLoading -> Row(verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(modifier = Modifier.width(18.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(10.dp))
                    Text(stringResource(R.string.incapacity_desk_loading))
                }
                error != null -> Text(
                    text = error,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.error
                )
                rows.isEmpty() -> Text(
                    text = stringResource(R.string.incapacity_desk_empty),
                    style = MaterialTheme.typography.bodyMedium
                )
                else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(rows, key = { (it["reportId"] as? String) ?: it.hashCode().toString() }) { row ->
                        val waiting = (row["waitingMinutes"] as? Number)?.toInt() ?: 0
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Text(
                                text = (row["reportId"] as? String).orEmpty(),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = stringResource(R.string.incapacity_desk_job) + ": " +
                                    (row["jobId"] as? String).orEmpty(),
                                style = MaterialTheme.typography.bodySmall
                            )
                            Text(
                                text = stringResource(R.string.incapacity_desk_role) + ": " +
                                    (row["reporterRole"] as? String).orEmpty(),
                                style = MaterialTheme.typography.bodySmall
                            )
                            Text(
                                // Waiting time is the row's whole point: past five minutes the platform has
                                // already broken the one promise it made when the button was pressed.
                                text = stringResource(R.string.incapacity_desk_waiting, waiting),
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.Bold,
                                color = if (waiting >= 5) MaterialTheme.colorScheme.error
                                else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            if (row["noteRedacted"] == true) {
                                Text(
                                    text = stringResource(R.string.incapacity_desk_redacted),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
            OutlinedButton(onClick = onRefresh, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.incapacity_desk_refresh))
            }
        }
    }
}

/**
 * Scenario 8, operator side: the impersonation queue.
 *
 * SORTED BY THE SERVER, FRAUD_LOSS first, and the sheet does not re-sort. A report where money has already
 * moved is a loss with a clock on it; one where somebody hung up is advice. Re-ordering on the client would
 * duplicate a rule that already exists in one place, and the two would drift.
 *
 * Row content is fuller than the incapacity queue on purpose: the NOTE is shown, because an operator cannot
 * act on "someone called me" without knowing what was asked for. There is no medical detail to protect here,
 * and the note was redacted of secrets when it was written.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ImpersonationDeskSheet(
    isOpen: Boolean,
    rows: List<Map<String, Any>>,
    isLoading: Boolean,
    error: String?,
    onRefresh: () -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp)
        ) {
            Text(
                text = stringResource(R.string.impersonation_desk_title),
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = stringResource(R.string.impersonation_desk_subtitle),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(14.dp))

            when {
                isLoading -> Row(verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(modifier = Modifier.width(18.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(10.dp))
                    Text(stringResource(R.string.impersonation_desk_loading))
                }
                error != null -> Text(
                    text = error,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.error
                )
                rows.isEmpty() -> Text(
                    text = stringResource(R.string.impersonation_desk_empty),
                    style = MaterialTheme.typography.bodyMedium
                )
                else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(rows, key = { (it["reportId"] as? String) ?: it.hashCode().toString() }) { row ->
                        val waiting = (row["waitingMinutes"] as? Number)?.toInt() ?: 0
                        val isLoss = row["severity"] == "FRAUD_LOSS"
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            if (isLoss) {
                                Text(
                                    text = stringResource(R.string.impersonation_desk_fraud_badge),
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.error
                                )
                            }
                            Text(
                                text = (row["reportId"] as? String).orEmpty(),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            (row["attackerContact"] as? String)?.takeIf { it.isNotBlank() }?.let { number ->
                                Text(text = number, style = MaterialTheme.typography.bodySmall)
                            }
                            (row["note"] as? String)?.takeIf { it.isNotBlank() }?.let { note ->
                                Text(text = note, style = MaterialTheme.typography.bodySmall)
                            }
                            Text(
                                text = stringResource(R.string.impersonation_desk_waiting, waiting),
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.Bold,
                                color = if (waiting >= 5) MaterialTheme.colorScheme.error
                                else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
            OutlinedButton(onClick = onRefresh, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.impersonation_desk_refresh))
            }
        }
    }
}

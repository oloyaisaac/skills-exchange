package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.db.PendingActionEntity

/** User-facing recovery surface for dead-lettered changes. Raw payloads/URIs/server errors are never shown. */
@Composable
fun JobSyncProblemsDialog(
    actions: List<PendingActionEntity>,
    onDismiss: () -> Unit,
    onRetry: (String) -> Unit,
    onDiscardStatus: (String) -> Unit
) {
    var discardCandidate by remember(actions) { mutableStateOf<PendingActionEntity?>(null) }
    val candidate = discardCandidate

    if (candidate != null) {
        AlertDialog(
            onDismissRequest = { discardCandidate = null },
            title = { Text(stringResource(R.string.job_sync_discard_title)) },
            text = { Text(stringResource(R.string.job_sync_discard_body)) },
            confirmButton = {
                TextButton(onClick = {
                    onDiscardStatus(candidate.id)
                    discardCandidate = null
                }) { Text(stringResource(R.string.job_sync_discard_status)) }
            },
            dismissButton = {
                TextButton(onClick = { discardCandidate = null }) {
                    Text(stringResource(R.string.job_sync_keep_status))
                }
            }
        )
        return
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.job_sync_title)) },
        text = {
            Column {
                Text(stringResource(R.string.job_sync_intro))
                Text(
                    text = stringResource(R.string.job_sync_saved_warning),
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(top = 8.dp, bottom = 8.dp)
                )
                if (actions.isEmpty()) {
                    Text(stringResource(R.string.job_sync_no_failed))
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 400.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(actions, key = { it.id }) { action ->
                            val retryable = action.actionType in RETRYABLE_JOB_ACTIONS &&
                                action.failureReason !in NON_RETRYABLE_PHOTO_FAILURES
                            val discardable = action.actionType == STATUS_ACTION
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text(
                                        text = actionTitle(action.actionType),
                                        style = MaterialTheme.typography.titleSmall
                                    )
                                    Text(
                                        text = failureDescription(action.failureReason),
                                        style = MaterialTheme.typography.bodySmall,
                                        modifier = Modifier.padding(top = 4.dp)
                                    )
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(top = 4.dp),
                                        horizontalArrangement = Arrangement.End
                                    ) {
                                        if (retryable) {
                                            TextButton(onClick = { onRetry(action.id) }) {
                                                Text(stringResource(R.string.job_sync_retry))
                                            }
                                        }
                                        if (discardable) {
                                            TextButton(onClick = { discardCandidate = action }) {
                                                Text(stringResource(R.string.job_sync_discard_status))
                                            }
                                        }
                                        if (!retryable && !discardable) {
                                            Text(
                                                text = stringResource(R.string.job_sync_manual_help),
                                                style = MaterialTheme.typography.labelSmall
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text(stringResource(R.string.job_sync_close)) }
        }
    )
}

@Composable
private fun actionTitle(actionType: String): String = when (actionType) {
    MIRROR_ACTION -> stringResource(R.string.job_sync_job_title)
    PHOTO_ACTION -> stringResource(R.string.job_sync_photo_title)
    STATUS_ACTION -> stringResource(R.string.job_sync_status_title)
    else -> stringResource(R.string.job_sync_other_title)
}

@Composable
private fun failureDescription(code: String?): String = when (code) {
    "LOCAL_EDIT_DURING_RETRY" -> stringResource(R.string.job_sync_local_edit)
    "PHOTO_SOURCE_UNAVAILABLE" -> stringResource(R.string.job_sync_photo_source)
    "PHOTO_NOT_AN_IMAGE" -> stringResource(R.string.job_sync_photo_type)
    "NOT_JOB_PARTICIPANT" -> stringResource(R.string.job_sync_photo_authorization)
    "PHOTO_OBJECT_CONFLICT" -> stringResource(R.string.job_sync_photo_conflict)
    "STATUS_CONFLICT", "STATUS_LOCAL_CONFLICT" -> stringResource(R.string.job_sync_status_conflict)
    "STATUS_UNAUTHORIZED" -> stringResource(R.string.job_sync_status_unauthorized)
    "MISSING_LOCAL_PHOTO" -> stringResource(R.string.job_sync_photo_missing)
    "MISSING_LOCAL_JOB" -> stringResource(R.string.job_sync_missing_local)
    "MANUAL_RECONCILIATION_REQUIRED", "UNSUPPORTED_ACTION" -> stringResource(R.string.job_sync_manual_help)
    else -> stringResource(R.string.job_sync_unconfirmed)
}

private const val MIRROR_ACTION = "SYNC_JOB_POST"
private const val PHOTO_ACTION = "UPLOAD_JOB_PHOTO"
private const val STATUS_ACTION = "SYNC_JOB_STATUS"
private val RETRYABLE_JOB_ACTIONS = setOf(MIRROR_ACTION, PHOTO_ACTION, STATUS_ACTION)
private val NON_RETRYABLE_PHOTO_FAILURES = setOf(
    "PHOTO_NOT_AN_IMAGE",
    "PHOTO_OBJECT_CONFLICT",
    "MISSING_LOCAL_PHOTO"
)

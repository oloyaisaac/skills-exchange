package com.example.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R

/**
 * A report reason is a server-validated enum, not free text. Reasons requiring private job evidence are
 * intentionally omitted here because a public profile does not expose that evidence to the reporter.
 */
@Composable
fun ReviewReportDialog(
    reviewId: String?,
    isSubmitting: Boolean,
    resultMessage: String?,
    resultIsError: Boolean,
    onSubmit: (reason: String) -> Unit,
    onDismiss: () -> Unit,
    onDismissResult: () -> Unit
) {
    if (reviewId == null) return

    var selectedReason by remember(reviewId) { mutableStateOf<String?>(null) }
    val resultAvailable = !resultMessage.isNullOrBlank()
    val reasons = listOf(
        "HARASSMENT_OR_THREAT" to R.string.review_report_reason_harassment,
        "HATE_SPEECH" to R.string.review_report_reason_hate_speech,
        "PERSONAL_INFORMATION" to R.string.review_report_reason_personal_information,
        "SPAM_OR_ADVERTISING" to R.string.review_report_reason_spam,
        "OFF_TOPIC" to R.string.review_report_reason_off_topic
    )

    AlertDialog(
        onDismissRequest = { if (!isSubmitting) onDismiss() },
        title = {
            Text(
                stringResource(if (resultAvailable) {
                    if (resultIsError) R.string.review_report_failed else R.string.review_report_ok
                } else R.string.review_report_sheet_title)
            )
        },
        text = {
            if (resultAvailable) {
                Text(
                    text = resultMessage.orEmpty(),
                    color = if (resultIsError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
                    fontSize = 13.sp
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(stringResource(R.string.review_report_hint), fontSize = 12.sp)
                    Text(stringResource(R.string.review_report_reason_required), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    reasons.forEach { (reason, label) ->
                        Row(
                            modifier = Modifier.fillMaxWidth().clickable(enabled = !isSubmitting) { selectedReason = reason },
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            RadioButton(
                                selected = selectedReason == reason,
                                onClick = { selectedReason = reason },
                                enabled = !isSubmitting
                            )
                            Spacer(Modifier.width(4.dp))
                            Text(stringResource(label), fontSize = 12.sp)
                        }
                    }
                }
            }
        },
        confirmButton = {
            if (resultAvailable) {
                TextButton(onClick = {
                    onDismissResult()
                    onDismiss()
                }) { Text(stringResource(R.string.review_report_dismiss)) }
            } else {
                Button(
                    onClick = { selectedReason?.let(onSubmit) },
                    enabled = selectedReason != null && !isSubmitting
                ) {
                    if (isSubmitting) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                    else Text(stringResource(R.string.review_report_send))
                }
            }
        },
        dismissButton = if (resultAvailable) {
            null
        } else {
            {
                TextButton(onClick = onDismiss, enabled = !isSubmitting) {
                    Text(stringResource(R.string.review_report_cancel))
                }
            }
        }
    )
}

package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.unit.sp
import com.example.R

/**
 * GAP-013: the provider a review is about posts ONE response to it.
 *
 * Free text, unlike reporting's closed reason set -- but bounded to the same 1,000 characters the
 * server enforces, and the hint says plainly that the response cannot be edited or posted twice,
 * because the server refuses a second one rather than overwriting the first. Over-length input is
 * refused here as well as server-side: silently truncating a person's words on their own profile
 * would be worse than asking them to shorten it.
 */
@Composable
fun ReviewResponseDialog(
    reviewId: String?,
    isSubmitting: Boolean,
    resultMessage: String?,
    resultIsError: Boolean,
    onSubmit: (response: String) -> Unit,
    onDismiss: () -> Unit,
    onDismissResult: () -> Unit
) {
    if (reviewId == null) return

    var draft by remember(reviewId) { mutableStateOf("") }
    val resultAvailable = !resultMessage.isNullOrBlank()
    val trimmed = draft.trim()
    val canSend = trimmed.isNotEmpty() && trimmed.length <= 1_000 && !isSubmitting

    AlertDialog(
        onDismissRequest = { if (!isSubmitting) onDismiss() },
        title = {
            Text(
                stringResource(if (resultAvailable) {
                    if (resultIsError) R.string.review_response_failed else R.string.review_response_ok
                } else R.string.review_response_sheet_title)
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
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(stringResource(R.string.review_response_hint), fontSize = 12.sp)
                    OutlinedTextField(
                        value = draft,
                        onValueChange = { draft = it },
                        enabled = !isSubmitting,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text(stringResource(R.string.review_response_label)) },
                        isError = trimmed.length > 1_000,
                        supportingText = {
                            Text(
                                stringResource(R.string.review_response_length, trimmed.length),
                                fontSize = 10.sp,
                                color = if (trimmed.length > 1_000) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    )
                }
            }
        },
        confirmButton = {
            if (resultAvailable) {
                TextButton(onClick = {
                    onDismissResult()
                    onDismiss()
                }) { Text(stringResource(R.string.review_response_dismiss)) }
            } else {
                Button(
                    onClick = { onSubmit(trimmed) },
                    enabled = canSend
                ) {
                    if (isSubmitting) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                    else Text(stringResource(R.string.review_response_send))
                }
            }
        },
        dismissButton = if (resultAvailable) {
            null
        } else {
            {
                TextButton(onClick = onDismiss, enabled = !isSubmitting) {
                    Text(stringResource(R.string.review_response_cancel))
                }
            }
        }
    )
}

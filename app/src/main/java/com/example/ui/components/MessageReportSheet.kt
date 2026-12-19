package com.example.ui.components

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.remote.ReportCategories
import com.example.ui.theme.*

/**
 * REM-128: report one message in a job conversation.
 *
 * WHY THIS IS ITS OWN SHEET, and not the existing "report this person" dialog.
 *
 * The person-report form asks the reporter to DESCRIBE what happened, because it is a complaint
 * about a pattern of behaviour and only the reporter knows it. A message report is the opposite: the
 * evidence already exists, it is the message, and asking a person to retype what the message says
 * would (a) discourage reporting, (b) invite paraphrase as if it were evidence, and (c) produce a
 * record that disagrees with the thing it is about. So this sheet collects a reason and nothing else,
 * and the SERVER reads the message itself from Firestore and stores what the document actually says.
 *
 * The consequence the reporter is told explicitly: reporting does not delete or hide the message. A
 * moderator decides, and s/he is not a party to the job (that conflict rule is enforced in
 * `functions/src/reviewModeration.ts` and its report counterpart, not here).
 *
 * @param messagePreview the text of the message, shown read-only so the reporter confirms they are
 *   reporting the message they meant rather than the one above or below it. Truncated by the caller.
 * @param isFiling true while a report is in flight. The send button is disabled in this state AND
 *   the view model drops a second call, because a tap can land twice before the first frame
 *   recomposes and two identical reports cost a moderator a duplicate investigation.
 * @param outcome the server's own acknowledgement, or the reason it was refused.
 */
// `ModalBottomSheet` is still `@ExperimentalMaterial3Api`; every other sheet in this package carries
// the same opt-in, and without it the Kotlin compiler refuses the file rather than warning.
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MessageReportSheet(
    messagePreview: String,
    selectedCategory: String,
    isFiling: Boolean,
    outcome: String?,
    isError: Boolean,
    onCategoryChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onDismissOutcome: () -> Unit,
    onDismiss: () -> Unit
) {
    // A filed report is terminal for this sheet: the next useful action is to close it. Leaving the
    // form open invites a second report of the same message, which is the duplicate this feature
    // must not create.
    val filed = outcome != null && !isError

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
                .verticalScroll(rememberScrollState())
        ) {
            Text(
                text = stringResource(R.string.message_report_title),
                fontSize = 10.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 1.sp,
                color = SignalBlue
            )
            Text(
                text = stringResource(R.string.message_report_heading),
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900,
                modifier = Modifier.padding(top = 2.dp, bottom = 8.dp)
            )

            // The evidence itself, read-only. Shown so the reporter can see they picked the right
            // bubble: a chat list with several messages by the same author is exactly where a
            // mis-tap happens, and the server would faithfully record the wrong one.
            Surface(
                shape = RoundedCornerShape(6.dp),
                color = Slate100,
                border = androidx.compose.foundation.BorderStroke(1.dp, Slate300),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = messagePreview,
                    fontSize = 12.sp,
                    color = Slate800,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(10.dp)
                )
            }

            Text(
                text = stringResource(R.string.message_report_reason_label),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Slate700,
                modifier = Modifier.padding(top = 12.dp, bottom = 6.dp)
            )

            // Straight from the client's copy of the server's vocabulary, so a reason the picker can
            // produce is always one the server accepts.
            ReportCategories.ALL.forEach { category ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    RadioButton(
                        selected = selectedCategory == category,
                        onClick = { if (!isFiling) onCategoryChange(category) },
                        enabled = !isFiling
                    )
                    Text(
                        text = messageReportReasonLabel(category),
                        fontSize = 12.sp,
                        color = Slate900
                    )
                }
            }

            // The promise this sheet does NOT make. Stated before the tap, not after it.
            Text(
                text = stringResource(R.string.message_report_hint),
                fontSize = 10.sp,
                color = Slate500,
                modifier = Modifier.padding(top = 8.dp)
            )

            if (outcome != null) {
                Surface(
                    shape = RoundedCornerShape(4.dp),
                    color = if (isError) AmberUrgentLight else Color(0xFFE8F5E9),
                    border = androidx.compose.foundation.BorderStroke(
                        1.dp,
                        if (isError) AmberUrgent else IndustrialEmeraldDark
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 12.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = if (isError) Icons.Filled.ErrorOutline
                            else Icons.Filled.CheckCircle,
                            contentDescription = null,
                            tint = if (isError) AmberUrgent else IndustrialEmeraldDark,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = outcome,
                            fontSize = 11.sp,
                            color = if (isError) AmberUrgent else IndustrialEmeraldDark,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = onDismissOutcome) {
                            Text(
                                stringResource(R.string.message_report_dismiss),
                                fontSize = 11.sp
                            )
                        }
                    }
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 14.dp),
                horizontalArrangement = Arrangement.End
            ) {
                TextButton(onClick = onDismiss) {
                    Text(stringResource(R.string.message_report_cancel), fontSize = 12.sp)
                }
                Spacer(modifier = Modifier.width(8.dp))
                Button(
                    onClick = onSubmit,
                    // Disabled while filing AND after a successful filing: the second guard is what
                    // stops a duplicate when the confirmation is already on screen.
                    enabled = !isFiling && !filed,
                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                ) {
                    Text(
                        text = stringResource(
                            if (isFiling) R.string.message_report_sending
                            else R.string.message_report_send
                        ),
                        fontSize = 12.sp,
                        color = Color.White
                    )
                }
            }
        }
    }
}

/**
 * The label for a report category.
 *
 * Kept as a `when` over the known vocabulary rather than a string map, so adding a category to
 * `ReportCategories.ALL` without adding a label is a compile error here instead of a blank radio
 * button in the picker.
 */
@Composable
private fun messageReportReasonLabel(category: String): String = stringResource(
    when (category) {
        ReportCategories.SAFETY -> R.string.report_reason_safety
        ReportCategories.FRAUD -> R.string.report_reason_fraud
        ReportCategories.HARASSMENT -> R.string.report_reason_harassment
        ReportCategories.NO_SHOW -> R.string.report_reason_no_show
        ReportCategories.PAYMENT_ABUSE -> R.string.report_reason_payment_abuse
        else -> R.string.report_reason_other
    }
)

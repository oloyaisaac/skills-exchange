package com.example.ui.components

import androidx.compose.foundation.layout.*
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
 * Requirement 48: appealing a safety restriction.
 *
 * WHY THIS SCREEN EXISTS AT ALL.
 *
 * `reportIncident` can freeze a named account at HIGH or CRITICAL severity only when the server verifies
 * that the reporter and subject participated in the referenced job; the intake freeze is currently set
 * for 72 hours. The freeze is written with `appealable: true` and a comment citing §18(1): the
 * person it applies to must be able to challenge it. But nothing could appeal -- `enforcement.ts` had
 * `submitAppeal` and `decideAppeal`, both tested, and neither had a caller. So the platform restricted people
 * and gave them no answer, which is the failure this screen fixes.
 *
 * THE THREE THINGS IT MUST GET RIGHT.
 *
 *   1. **It never claims the restriction is lifted.** A filed appeal is recorded; a person who was not
 *      involved decides it later. Saying "we have lifted this" when nothing has been reviewed is the kind of
 *      false reassurance that leaves someone waiting instead of finding other work.
 *
 *   2. **A failed send says the appeal was NOT sent.** The service is explicit about this, and the screen
 *      keeps it explicit -- because a person relying on this screen to restore their income will stop trying
 *      if they believe it went through.
 *
 *   3. **The reference is discovered, not guessed.** The server returns only the signed-in subject's own
 *      decisions and appeal status. A manual reference field remains as a fallback, but the screen no longer
 *      makes someone guess or obtain an internal enforcement id from an operator.
 */
@Composable
fun SafetyAppealSheet(
    isOpen: Boolean,
    enforcementRef: String,
    statement: String,
    restrictions: List<FirebaseService.SafetyRestrictionRow>,
    isLoadingRestrictions: Boolean,
    restrictionsErrorMessage: String?,
    isSending: Boolean,
    filedMessage: String?,
    errorMessage: String?,
    onRefreshRestrictions: () -> Unit,
    onUseRestriction: (String) -> Unit,
    onReferenceChange: (String) -> Unit,
    onStatementChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    Dialog(
        onDismissRequest = { if (!isSending) onDismiss() },
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth(0.94f)
                .fillMaxHeight(0.9f),
            shape = RoundedCornerShape(18.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = stringResource(R.string.appeal_title),
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate900
                )
                Text(
                    text = stringResource(R.string.appeal_explainer),
                    fontSize = 12.5.sp,
                    color = Slate600
                )

                if (filedMessage != null) {
                    // The filed state replaces the form: there is nothing more to do, and leaving the fields
                    // editable invites a second submission that the server would reject anyway.
                    Card(colors = CardDefaults.cardColors(containerColor = IndustrialEmeraldLight)) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = stringResource(R.string.appeal_filed_title),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = Slate900
                            )
                            Text(text = filedMessage, fontSize = 12.sp, color = Slate700)
                            // Stated plainly so nobody waits by the phone: the account is unchanged until a
                            // person decides, and that can take days.
                            Text(
                                text = stringResource(R.string.appeal_filed_wait),
                                fontSize = 11.5.sp,
                                color = Slate500
                            )
                        }
                    }
                    Button(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                        Text(stringResource(R.string.incident_cancel), fontSize = 12.5.sp)
                    }
                } else {
                    Text(
                        text = stringResource(R.string.appeal_cases_title),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900
                    )
                    if (isLoadingRestrictions) {
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                        Text(
                            text = stringResource(R.string.appeal_cases_loading),
                            fontSize = 11.sp,
                            color = Slate500
                        )
                    }
                    if (!restrictionsErrorMessage.isNullOrBlank()) {
                        Text(text = restrictionsErrorMessage, fontSize = 11.5.sp, color = RedDanger)
                    }
                    if (restrictions.isEmpty() && !isLoadingRestrictions && restrictionsErrorMessage.isNullOrBlank()) {
                        Text(
                            text = stringResource(R.string.appeal_cases_empty),
                            fontSize = 11.5.sp,
                            color = Slate600
                        )
                    }
                    restrictions.forEach { row ->
                        val actionLabel = when (row.action) {
                            "SUSPENSION" -> R.string.appeal_action_suspension
                            "RESTRICTION" -> R.string.appeal_action_restriction
                            "TERMINATION" -> R.string.appeal_action_termination
                            "WARNING" -> R.string.appeal_action_warning
                            else -> R.string.appeal_action_unknown
                        }
                        val outcomeLabel = when (row.appealOutcome) {
                            "OVERTURNED" -> stringResource(R.string.appeal_outcome_overturned)
                            "REDUCED" -> stringResource(R.string.appeal_outcome_reduced)
                            "UPHELD" -> stringResource(R.string.appeal_outcome_upheld)
                            else -> stringResource(R.string.appeal_outcome_unknown)
                        }
                        val statusLabel = when (row.appealStatus) {
                            "PENDING" -> stringResource(R.string.appeal_case_pending)
                            "DECIDED" -> stringResource(R.string.appeal_case_decided, outcomeLabel)
                            else -> when {
                                !row.appealable -> stringResource(R.string.appeal_case_not_appealable)
                                !row.active -> stringResource(R.string.appeal_case_expired)
                                else -> stringResource(R.string.appeal_case_active)
                            }
                        }
                        Card(colors = CardDefaults.cardColors(containerColor = Slate100)) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Text(
                                    text = stringResource(actionLabel),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Slate900
                                )
                                Text(
                                    text = stringResource(R.string.appeal_case_reference, row.enforcementRef),
                                    fontSize = 11.sp,
                                    color = Slate700
                                )
                                Text(text = statusLabel, fontSize = 11.sp, color = Slate600)
                                if (row.appealStatus == "DECIDED" && !row.appealRationale.isNullOrBlank()) {
                                    Text(
                                        text = stringResource(R.string.appeal_case_rationale, row.appealRationale),
                                        fontSize = 11.sp,
                                        color = Slate600
                                    )
                                }
                                if (row.canAppeal) {
                                    OutlinedButton(
                                        onClick = { onUseRestriction(row.enforcementRef) },
                                        enabled = !isSending
                                    ) {
                                        Text(stringResource(R.string.appeal_case_use), fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                    OutlinedButton(
                        onClick = onRefreshRestrictions,
                        enabled = !isLoadingRestrictions && !isSending,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(stringResource(R.string.appeal_cases_refresh), fontSize = 11.5.sp)
                    }

                    OutlinedTextField(
                        value = enforcementRef,
                        onValueChange = onReferenceChange,
                        label = { Text(stringResource(R.string.appeal_reference_label), fontSize = 12.sp) },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !isSending,
                        singleLine = true,
                        // The error sits under the field it belongs to, per the UX directive, rather than in a
                        // banner somewhere else on the screen.
                        isError = errorMessage != null && enforcementRef.isBlank()
                    )
                    Text(
                        text = stringResource(R.string.appeal_reference_help),
                        fontSize = 11.sp,
                        color = Slate500
                    )

                    OutlinedTextField(
                        value = statement,
                        onValueChange = onStatementChange,
                        label = { Text(stringResource(R.string.appeal_statement_label), fontSize = 12.sp) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 120.dp),
                        enabled = !isSending
                    )

                    if (errorMessage != null) {
                        Text(
                            text = errorMessage,
                            fontSize = 11.5.sp,
                            color = RedDanger
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Button(
                            onClick = onSubmit,
                            enabled = !isSending && enforcementRef.isNotBlank(),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(
                                text = stringResource(
                                    if (isSending) R.string.appeal_sending else R.string.appeal_submit
                                ),
                                fontSize = 12.sp
                            )
                        }
                        OutlinedButton(onClick = onDismiss, enabled = !isSending) {
                            Text(stringResource(R.string.incident_cancel), fontSize = 12.sp)
                        }
                    }
                }
            }
        }
    }
}

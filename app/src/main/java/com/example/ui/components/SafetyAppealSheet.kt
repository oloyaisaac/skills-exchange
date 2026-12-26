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
import com.example.ui.theme.*

/**
 * Requirement 48: appealing a safety restriction.
 *
 * WHY THIS SCREEN EXISTS AT ALL.
 *
 * `reportIncident` freezes an account the moment a report names it, at HIGH or CRITICAL severity, for 72 hours
 * or until a human reviews it. The freeze is written with `appealable: true` and a comment citing §18(1): the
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
 *   3. **The reference is asked for, not guessed.** The platform cannot show the person their enforcement
 *      record from here (they may not be able to load anything else while restricted), so the screen asks for
 *      the reference they were given and explains where to find it in plain words.
 */
@Composable
fun SafetyAppealSheet(
    isOpen: Boolean,
    enforcementRef: String,
    statement: String,
    isSending: Boolean,
    filedMessage: String?,
    errorMessage: String?,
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

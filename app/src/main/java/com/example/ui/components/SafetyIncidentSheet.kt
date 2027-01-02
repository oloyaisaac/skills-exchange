package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.a11y.announcementLiveRegion
import com.example.ui.a11y.sectionHeading
import com.example.ui.theme.AmberUrgentLight
import com.example.ui.theme.RedDanger
import com.example.ui.theme.RedDangerLight
import com.example.ui.theme.Slate200
import com.example.ui.theme.Slate600
import com.example.ui.theme.Slate900

/**
 * INCIDENT-01: report that someone is unsafe.
 *
 * This is deliberately NOT the "report this user" dialog. That one files a complaint about the quality
 * of someone's work through `reportUser`, and an operator reads it later. This one goes to
 * `reportIncident`, where HIGH/CRITICAL can freeze a named account only when the authenticated reporter
 * and the named person are verified as participants in the same job; a CRITICAL report also pages the
 * safety officer. This general-purpose sheet sends no subject or job, so its reports do not freeze an account.
 * The two forms must not be merged: they have different consequences, and a person choosing between
 * them is entitled to know which one they are using.
 *
 * Two rules are enforced here because the server's honesty depends on them:
 *
 *  1. The consequence is stated **before** the person commits, not after. `incident_high_warning` tells
 *     them that naming someone at High freezes that account while it is reviewed, so a report cannot be
 *     filed under the impression that nobody will be affected.
 *  2. The outcome shows the server's own `immediateAction` verbatim. The device never composes "we froze
 *     their account" — it may only repeat what the server said it did. Telling a frightened person an
 *     account was frozen when the report was merely queued would be the worst lie this app could tell.
 *
 * Every string is a resource (both English and Swahili), because this is the copy someone reads while
 * they are frightened and it is the copy most worth translating.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SafetyIncidentSheet(
    isOpen: Boolean,
    type: String,
    severity: String,
    narrative: String,
    isSending: Boolean,
    filedImmediateAction: String?,
    filedMessage: String?,
    errorMessage: String?,
    onTypeChange: (String) -> Unit,
    onSeverityChange: (String) -> Unit,
    onNarrativeChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onDismissOutcome: () -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    // The server's own vocabulary, in the server's own order. Kept as constants rather than free text
    // so an unrecognised value is impossible to send: the server refuses anything outside this set.
    val types = listOf(
        "assault_or_threat" to R.string.incident_type_assault_or_threat,
        "harassment" to R.string.incident_type_harassment,
        "theft_or_property_damage" to R.string.incident_type_theft_or_property_damage,
        "fraud_or_scam" to R.string.incident_type_fraud_or_scam,
        "unsafe_conditions" to R.string.incident_type_unsafe_conditions,
        "discrimination" to R.string.incident_type_discrimination,
        "privacy_breach" to R.string.incident_type_privacy_breach,
        "other" to R.string.incapacity_preset_other
    )
    val severities = listOf(
        "LOW" to R.string.incident_severity_low,
        "MEDIUM" to R.string.incident_severity_medium,
        "HIGH" to R.string.incident_severity_high,
        "CRITICAL" to R.string.incident_severity_critical
    )

    // The sentence for the action the server reported, or null when the server used a word this build
    // does not know about (an older APK against a newer backend). Null falls back to the server's own
    // message rather than guessing at a consequence.
    val actionSentence = when (filedImmediateAction) {
        "NONE" -> stringResource(R.string.incident_action_none)
        "FREEZE_ACCOUNT" -> stringResource(R.string.incident_action_freeze_account)
        "FREEZE_AND_PAGE_SAFETY_OFFICER" -> stringResource(R.string.incident_action_freeze_and_page_safety_officer)
        "PAGE_SAFETY_OFFICER" -> stringResource(R.string.incident_action_page_safety_officer)
        else -> null
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.6f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                text = stringResource(R.string.incident_title),
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900,
                modifier = Modifier.sectionHeading()
            )
            Text(
                // "Call the police first" is the first thing on the sheet, above the form. It is not a
                // disclaimer: this app cannot dispatch anyone, and the sheet must not imply it can.
                text = stringResource(R.string.incident_subtitle),
                fontSize = 11.sp,
                color = Slate600
            )

            if (filedImmediateAction != null || filedMessage != null) {
                // Announced, because a screen reader user must hear the consequence without hunting.
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = if (actionSentence != null) RedDangerLight else AmberUrgentLight,
                    border = BorderStroke(1.dp, Slate200),
                    modifier = Modifier
                        .fillMaxWidth()
                        .announcementLiveRegion()
                ) {
                    Column(
                        modifier = Modifier.padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = actionSentence ?: filedMessage.orEmpty(),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate900
                        )
                        // The server's acknowledgement is shown as well as the consequence sentence: one
                        // says what happened to the account, the other says what happens next.
                        if (actionSentence != null && !filedMessage.isNullOrBlank()) {
                            Text(text = filedMessage, fontSize = 11.sp, color = Slate600)
                        }
                        OutlinedButton(onClick = onDismissOutcome) {
                            Text(text = stringResource(R.string.incident_cancel), fontSize = 11.sp)
                        }
                    }
                }
            }

            if (errorMessage != null) {
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = RedDangerLight,
                    border = BorderStroke(1.dp, Slate200),
                    modifier = Modifier
                        .fillMaxWidth()
                        .announcementLiveRegion()
                ) {
                    Text(
                        text = errorMessage,
                        fontSize = 11.sp,
                        color = RedDanger,
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }

            Text(
                text = stringResource(R.string.incident_type_heading),
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900
            )
            // Chips, not a dropdown: choosing what happened should be one tap, not a menu hunt.
            types.forEach { (value, labelRes) ->
                FilterChip(
                    selected = type == value,
                    onClick = { onTypeChange(value) },
                    label = { Text(text = stringResource(labelRes), fontSize = 12.sp) },
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Text(
                text = stringResource(R.string.incident_severity_heading),
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900
            )
            severities.forEach { (value, labelRes) ->
                FilterChip(
                    selected = severity == value,
                    onClick = { onSeverityChange(value) },
                    label = { Text(text = stringResource(labelRes), fontSize = 12.sp) },
                    modifier = Modifier.fillMaxWidth()
                )
            }

            // Stated at the moment the choice becomes consequential, before submit.
            if (severity == "HIGH" || severity == "CRITICAL") {
                Text(
                    text = stringResource(R.string.incident_high_warning),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = RedDanger
                )
            }

            OutlinedTextField(
                value = narrative,
                onValueChange = onNarrativeChange,
                label = { Text(text = stringResource(R.string.incident_narrative_label), fontSize = 12.sp) },
                minLines = 4,
                modifier = Modifier.fillMaxWidth()
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = onSubmit,
                    enabled = !isSending && type.isNotBlank() && severity.isNotBlank() && narrative.trim().length >= 20,
                    colors = ButtonDefaults.buttonColors(containerColor = RedDanger)
                ) {
                    Text(
                        text = stringResource(
                            if (isSending) R.string.incident_sending else R.string.incident_submit
                        ),
                        fontSize = 12.sp
                    )
                }
                OutlinedButton(onClick = onDismiss, enabled = !isSending) {
                    Text(text = stringResource(R.string.incident_cancel), fontSize = 12.sp)
                }
            }

        }
    }
}

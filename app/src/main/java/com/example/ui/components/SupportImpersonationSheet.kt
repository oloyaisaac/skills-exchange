package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.remote.FirebaseService
import com.example.util.SupportCheckLogic
import kotlinx.coroutines.launch

/**
 * Scenario 8: someone impersonates customer support.
 *
 * THE SCREEN A PERSON OPENS minutes after a convincing call. They are shaken, they may already have given
 * something away, and they want one answer: was that us?
 *
 * Design decisions that follow from that, each one a place the screen could do harm:
 *
 *  - **Three answers, not two.** `CANNOT_TELL` exists because a check can fail, and forcing that into
 *    "not us" would tell somebody their real support line is an impostor; forcing it into "us" would clear a
 *    scammer. The screen has a third state and uses it.
 *  - **The "we never ask" sentence appears on EVERY answer, including a confirmed match.** The attack works
 *    by naming the right number. A tool that confirms the number and stops has helped the attacker.
 *  - **The report is always offered**, even when the number was ambiguous. Refusing a report because the
 *    number could not be judged loses a report from somebody who was, by then, already suspicious.
 *  - **Nothing here claims money can be recovered.** The platform cannot reverse a transfer made outside it,
 *    and a message implying otherwise would keep somebody from calling their network provider, which is the
 *    only party that can sometimes stop a payment.
 *
 * The number itself is NEVER hardcoded: it comes from `getSupportContact`, so a leaked or changed number is
 * corrected server-side rather than needing a release.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SupportImpersonationSheet(
    isOpen: Boolean,
    onDismiss: () -> Unit
) {
    if (!isOpen) return
    val service = remember { FirebaseService() }
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var contact by remember { mutableStateOf<Map<String, Any>?>(null) }
    var typedNumber by remember { mutableStateOf("") }
    var checking by remember { mutableStateOf(false) }
    var verdict by remember { mutableStateOf<SupportCheckLogic.Verdict?>(null) }
    var verdictMessage by remember { mutableStateOf<String?>(null) }

    var lostMoney by remember { mutableStateOf(false) }
    var sharedPin by remember { mutableStateOf(false) }
    var sharedCode by remember { mutableStateOf(false) }
    var attackerNumber by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var reporting by remember { mutableStateOf(false) }
    var reportRef by remember { mutableStateOf<String?>(null) }
    var reportMessage by remember { mutableStateOf<String?>(null) }
    var reportError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        service.getSupportContact().onSuccess { contact = it }
    }

    // The server's sentence, shown whatever the verdict. Falls back to nothing rather than to a paraphrase:
    // an invented "we never ask" line is exactly as good as no line at all.
    val neverAsks = contact?.get("neverAsks") as? String

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp)
        ) {
            Text(
                text = stringResource(R.string.impersonation_title),
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = stringResource(R.string.impersonation_intro),
                style = MaterialTheme.typography.bodyMedium
            )

            // The sentence first, before they type anything: if they only read one thing, it should be this.
            if (neverAsks != null) {
                Spacer(Modifier.height(14.dp))
                Row(verticalAlignment = Alignment.Top) {
                    Icon(
                        imageVector = Icons.Filled.Warning,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.error
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(
                        text = neverAsks,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Medium
                    )
                }
            }

            // The contact block, when the server could supply one.
            val phone = contact?.get("phone") as? String
            val email = contact?.get("email") as? String
            val regionWarning = contact?.get("regionWarning") as? String
            if (!regionWarning.isNullOrBlank()) {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = regionWarning,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error
                )
            } else if (contact != null && phone.isNullOrEmpty() && email.isNullOrEmpty()) {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = stringResource(R.string.impersonation_contact_unavailable),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Spacer(Modifier.height(18.dp))
            OutlinedTextField(
                value = typedNumber,
                onValueChange = { typedNumber = it; verdict = null },
                label = { Text(stringResource(R.string.impersonation_number_label)) },
                placeholder = { Text(stringResource(R.string.impersonation_number_hint)) },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                enabled = !checking
            )
            Spacer(Modifier.height(10.dp))
            Button(
                onClick = {
                    checking = true
                    verdictMessage = null
                    scope.launch {
                        val (raw, message) = service.checkSupportNumber(typedNumber.trim()).getOrNull()
                            ?: ("CANNOT_TELL" to "We could not check that number.")
                        checking = false
                        // Parsed through the logic object, never straight from the string: an unrecognised
                        // value must land on CANNOT_TELL rather than being treated as a match by default.
                        verdict = SupportCheckLogic.verdictFrom(raw)
                        verdictMessage = message
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                enabled = !checking && typedNumber.isNotBlank()
            ) {
                if (checking) {
                    CircularProgressIndicator(modifier = Modifier.height(16.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(8.dp))
                    Text(stringResource(R.string.impersonation_checking))
                } else {
                    Text(stringResource(R.string.impersonation_check))
                }
            }

            verdict?.let { result ->
                val heading = when (result) {
                    SupportCheckLogic.Verdict.OURS -> R.string.impersonation_ours_heading
                    SupportCheckLogic.Verdict.NOT_OURS -> R.string.impersonation_not_ours_heading
                    SupportCheckLogic.Verdict.CANNOT_TELL -> R.string.impersonation_cannot_tell_heading
                }
                val emphasis = SupportCheckLogic.emphasisOf(result)
                Spacer(Modifier.height(14.dp))
                Row(verticalAlignment = Alignment.Top) {
                    Icon(
                        imageVector = if (emphasis == SupportCheckLogic.Emphasis.URGENT) Icons.Filled.Warning
                        else Icons.Filled.CheckCircle,
                        contentDescription = null,
                        tint = if (emphasis == SupportCheckLogic.Emphasis.CALM)
                            MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error
                    )
                    Spacer(Modifier.width(10.dp))
                    Column {
                        Text(
                            text = stringResource(heading),
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = if (emphasis == SupportCheckLogic.Emphasis.CALM)
                                MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.error
                        )
                        verdictMessage?.let { message ->
                            Spacer(Modifier.height(4.dp))
                            Text(text = message, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }

            // ---- The report form, always available ------------------------------------------------
            Spacer(Modifier.height(22.dp))
            Text(
                text = stringResource(R.string.impersonation_report_title),
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = stringResource(R.string.impersonation_report_intro),
                style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(10.dp))

            // Three explicit chips rather than a list of triples holding setters. The list version needs a
            // lambda per element and a destructuring `forEach`, which compiles but hides WHICH flag each chip
            // sets -- on the screen where confusing "I lost money" with "I read them a code" changes the
            // routing of the report. Spelled out, the flags are checkable by reading.
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(
                    selected = lostMoney,
                    onClick = { lostMoney = !lostMoney },
                    label = { Text(stringResource(R.string.impersonation_lost_money)) }
                )
                FilterChip(
                    selected = sharedPin,
                    onClick = { sharedPin = !sharedPin },
                    label = { Text(stringResource(R.string.impersonation_shared_pin)) }
                )
                FilterChip(
                    selected = sharedCode,
                    onClick = { sharedCode = !sharedCode },
                    label = { Text(stringResource(R.string.impersonation_shared_code)) }
                )
            }

            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = attackerNumber,
                onValueChange = { attackerNumber = it },
                label = { Text(stringResource(R.string.impersonation_attacker_number)) },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text(stringResource(R.string.impersonation_note_label)) },
                placeholder = { Text(stringResource(R.string.impersonation_note_hint)) },
                modifier = Modifier.fillMaxWidth(),
                minLines = 2,
                maxLines = 4
            )

            reportError?.let {
                Spacer(Modifier.height(8.dp))
                Text(text = it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
            }
            reportRef?.let { ref ->
                Spacer(Modifier.height(10.dp))
                Text(
                    text = stringResource(R.string.impersonation_report_filed),
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = stringResource(R.string.impersonation_report_ref) + ": " + ref,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            reportMessage?.let { message ->
                Spacer(Modifier.height(6.dp))
                Text(text = message, style = MaterialTheme.typography.bodySmall)
            }

            Spacer(Modifier.height(12.dp))
            if (reportRef == null) {
                Button(
                    onClick = {
                        reporting = true
                        reportError = null
                        scope.launch {
                            val (ref, message, _) = service.reportSupportImpersonation(
                                lostMoney = lostMoney,
                                sharedPin = sharedPin,
                                sharedCode = sharedCode,
                                attackerContact = attackerNumber.trim(),
                                note = note.trim()
                            )
                            reporting = false
                            if (ref != null) {
                                reportRef = ref
                                reportMessage = message
                            } else {
                                // Not filed. Saying "thank you" over a failed call would stop them retrying,
                                // and this is the report that reaches the fraud queue.
                                reportError = message.ifBlank {
                                    "The report could not be sent. Please try again."
                                }
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !reporting
                ) {
                    Text(
                        stringResource(
                            if (reporting) R.string.impersonation_reporting
                            else R.string.impersonation_submit_report
                        )
                    )
                }
            }

            Spacer(Modifier.height(10.dp))
            OutlinedButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.incapacity_close))
            }
        }
    }
}

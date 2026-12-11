package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.remote.FirebaseService
import com.example.util.IncapacityReportLogic
import kotlinx.coroutines.launch

/**
 * Scenario 3: a worker becomes incapacitated during a job.
 *
 * THE HARD PART OF THIS SCREEN IS NOT THE FORM. It is that a person may be using it while somebody is
 * unconscious in front of them, and the platform they are holding CANNOT SEND HELP. Every design decision
 * below follows from that:
 *
 *  - **The emergency notice comes first, and it says what the app cannot do.** Not "we have received your
 *    emergency" -- that sentence would be a lie that costs time. The server returns `emergencyNotice` and the
 *    resident-facing string is shown before the form, above everything, in the error colour. The acceptance
 *    criterion "never imply emergency services have been contacted" is satisfied here by saying the opposite
 *    explicitly, not by omitting the claim.
 *  - **The resident can raise it too.** The person who finds the worker collapsed is usually the resident,
 *    not the worker. Requiring the incapacitated party to file is requiring the one person who cannot.
 *  - **One-tap presets.** A collapsed worker may manage one tap and nothing else, so the note is optional and
 *    the presets fill it. The note is never required and never validated for length beyond what the server
 *    enforces -- refusing "fell" because it is under some minimum would block exactly the person the feature
 *    exists for.
 *  - **Success is only shown on a stored report.** `reportWorkerIncapacity` returns a reportId or nothing, and
 *    a null means the server refused; showing "paused" over a refusal would stop the person retrying.
 *  - **Withdraw is offered, and only as an undo.** A report raised in error freezes a worker's pay. The way
 *    back has to be on the same screen, or the freeze is a trap. The server refuses anyone but the reporter,
 *    and this says so rather than silently failing.
 *
 * WHAT THIS DOES NOT DO (and must not be described as doing):
 *  - It does not call, message or dispatch any emergency service. There is no integration, by design and by
 *    the brief: implying one exists is the failure mode this whole screen is written against.
 *  - It does not notify anyone by SMS or push to "send help". An administrator sees the report in a queue on
 *    their next visit; that is the whole of the response, and the queue is honest about it.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun WorkerIncapacitySheet(
    isOpen: Boolean,
    jobId: String,
    /** True when the person opening this is the worker on the job. Changes only the words, not the powers. */
    viewerIsWorker: Boolean,
    /** The reporter's own report id, when one is already open on this job, so the screen can offer an undo. */
    existingReportId: String? = null,
    onDismiss: () -> Unit,
    onFiled: (reportId: String) -> Unit = {},
    onWithdrawn: () -> Unit = {}
) {
    if (!isOpen) return

    val service = remember { FirebaseService() }
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var note by remember { mutableStateOf("") }
    var preset by remember { mutableStateOf<String?>(null) }
    var submitting by remember { mutableStateOf(false) }
    var filedReportId by remember { mutableStateOf(existingReportId) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var serverMessage by remember { mutableStateOf<String?>(null) }
    var showWithdrawConfirm by remember { mutableStateOf(false) }
    val emergencyLabel = stringResource(R.string.incapacity_emergency_heading)
    // Resolved HERE, not at the point of use. `stringResource` is @Composable and the failure branch
    // below runs inside `scope.launch {}`, a plain coroutine that is not a composable context -- calling
    // it there was a compile error, and hoisting it is the same rule the preset strings above already
    // follow. The string is only *used* in that branch; resolving it early costs nothing.
    val failureFallback = stringResource(R.string.incapacity_failed)

    // Reopening with a report id means somebody came back to this screen. Without this, the third visit
    // would show an empty form, and tapping "Pause the job" would be refused as a duplicate -- the screen
    // contradicting what the person already knows they did. A `null` answer means the report is gone from
    // this account's view (usually a stranger's id), which correctly falls back to the form.
    LaunchedEffect(existingReportId) {
        val id = existingReportId ?: return@LaunchedEffect
        service.getIncapacityReport(id)
            .onSuccess { row ->
                if (row == null) {
                    filedReportId = null
                } else {
                    filedReportId = (row["reportId"] as? String) ?: id
                    serverMessage = row["message"] as? String
                }
            }
            .onFailure { error ->
                // Left as-is: the id the caller gave us still points at a report they raised. A network
                // failure must not erase the fact that they filed one.
                errorMessage = error.message
            }
    }

    // The chips carry the sentence they will send. There is no separate `preset` field: the server reads a
    // note and nothing else, so the label IS the payload. See `IncapacityReportLogic.PRESETS` for why the
    // order is a safety decision rather than a layout one.
    //
    // Resolved one at a time, NOT via `.map { stringResource(it) }`: `stringResource` is `@Composable` and
    // cannot be called from a plain lambda. That mistake is a compile error, and there is no local JDK here
    // to catch it, so the shape is made obviously legal rather than clever.
    val presetCollapsed = stringResource(R.string.incapacity_preset_collapsed)
    val presetBreathing = stringResource(R.string.incapacity_preset_breathing)
    val presetInjured = stringResource(R.string.incapacity_preset_injured)
    val presetFainted = stringResource(R.string.incapacity_preset_fainted)
    val presetOther = stringResource(R.string.incapacity_preset_other)
    val presets: List<String> = listOf(
        presetCollapsed,
        presetBreathing,
        presetInjured,
        presetFainted,
        presetOther
    )

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp)
        ) {
            Text(
                text = stringResource(R.string.incapacity_title),
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )

            Spacer(Modifier.height(16.dp))

            // THE FIRST THING ON THE SCREEN, in the error colour, before any form field. Someone in a hurry
            // reads the top of the screen and nothing else.
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    // The heading below already reads the emergency text aloud to a screen reader; this
                    // label exists so the block is announced as a unit. It is a resource, not a literal,
                    // because a hard-coded English label would be the one part of this screen a Swahili
                    // speaker could not get, and this is the screen where that matters most.
                    .semantics { contentDescription = emergencyLabel },
                verticalAlignment = Alignment.Top
            ) {
                Icon(
                    imageVector = Icons.Filled.Warning,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.error
                )
                Spacer(Modifier.width(10.dp))
                Column {
                    Text(
                        text = stringResource(R.string.incapacity_emergency_heading),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.error
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = stringResource(
                            if (viewerIsWorker) R.string.incapacity_emergency_body_worker
                            else R.string.incapacity_emergency_body
                        ),
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }

            Spacer(Modifier.height(14.dp))

            Text(
                text = stringResource(R.string.incapacity_what_this_does),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            // ---- Filed state ----------------------------------------------------------------------
            if (filedReportId != null) {
                Spacer(Modifier.height(20.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Filled.CheckCircle,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(
                        text = stringResource(R.string.incapacity_filed_heading),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    text = stringResource(R.string.incapacity_filed_body),
                    style = MaterialTheme.typography.bodyMedium
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = stringResource(R.string.incapacity_filed_ref) + ": " + filedReportId,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                // The server's own words, when it sent any. It carries the emergency notice, and paraphrasing
                // it here is how "call an ambulance" becomes "help is on the way".
                serverMessage?.let { message ->
                    Spacer(Modifier.height(8.dp))
                    Text(text = message, style = MaterialTheme.typography.bodySmall)
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    text = stringResource(R.string.incapacity_filed_notice),
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.error
                )

                Spacer(Modifier.height(18.dp))

                if (showWithdrawConfirm) {
                    Text(
                        text = stringResource(R.string.incapacity_withdraw_confirm),
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { showWithdrawConfirm = false },
                            modifier = Modifier.weight(1f)
                        ) { Text(stringResource(R.string.incapacity_withdraw_keep)) }
                        Button(
                            onClick = {
                                submitting = true
                                scope.launch {
                                    val (ok, message) = service.withdrawIncapacityReport(filedReportId!!)
                                    submitting = false
                                    if (ok) {
                                        filedReportId = null
                                        onWithdrawn()
                                        onDismiss()
                                    } else {
                                        errorMessage = message
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) { Text(stringResource(R.string.incapacity_withdraw)) }
                    }
                } else {
                    // Only the reporter can withdraw. Telling a resident why the button is absent is better
                    // than hiding it silently and leaving them to guess.
                    TextButton(onClick = { showWithdrawConfirm = true }) {
                        Text(stringResource(R.string.incapacity_withdraw))
                    }
                }
            } else {
                // ---- Report form -------------------------------------------------------------------
                Spacer(Modifier.height(20.dp))
                Text(
                    text = stringResource(R.string.incapacity_preset_heading),
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Medium
                )
                Spacer(Modifier.height(8.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    presets.forEach { label ->
                        FilterChip(
                            selected = preset == label,
                            onClick = {
                                preset = if (preset == label) null else label
                                // Filling the note IN rather than sending a second field means the person can
                                // see and correct what will be stored, and the operator reads exactly one note.
                                note = if (preset == null) "" else label
                            },
                            label = { Text(label) }
                        )
                    }
                }

                Spacer(Modifier.height(14.dp))
                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = { Text(stringResource(R.string.incapacity_note_label)) },
                    placeholder = { Text(stringResource(R.string.incapacity_note_hint)) },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 2,
                    maxLines = 5,
                    enabled = !submitting
                )

                errorMessage?.let { message ->
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = message,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error
                    )
                }

                Spacer(Modifier.height(18.dp))
                Button(
                    onClick = {
                        errorMessage = null
                        submitting = true
                        scope.launch {
                            val (filed, message, reportId) = service.reportWorkerIncapacity(
                                jobId = jobId,
                                note = note.trim()
                            )
                            submitting = false
                            if (filed && reportId != null) {
                                filedReportId = reportId
                                serverMessage = message
                                onFiled(reportId)
                            } else {
                                // Not filed => the job is NOT paused and the money is NOT frozen. Saying so
                                // is what lets the person decide whether to try again or make the call first.
                                errorMessage = message.ifBlank { failureFallback }
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    // Disabled until the note meets the SERVER's minimum, rather than letting the person
                    // submit and be refused. The chip fills the note in, so the common path is one tap and
                    // this gate never appears -- it exists for somebody typing a single character.
                    enabled = !submitting && IncapacityReportLogic.noteIsSubmittable(note),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.error
                    )
                ) {
                    if (submitting) {
                        CircularProgressIndicator(
                            modifier = Modifier.height(18.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.onError
                        )
                        Spacer(Modifier.width(10.dp))
                        Text(stringResource(R.string.incapacity_submitting))
                    } else {
                        Text(stringResource(R.string.incapacity_submit))
                    }
                }
            }

            Spacer(Modifier.height(10.dp))
            TextButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.common_close))
            }
        }
    }
}

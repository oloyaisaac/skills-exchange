package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Gavel
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.TextButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import com.example.R
import com.example.ui.theme.AmberUrgent
import com.example.ui.theme.IndustrialEmerald
import com.example.ui.theme.IndustrialEmeraldDark
import com.example.ui.theme.RedDanger
import com.example.ui.theme.SignalBlue
import com.example.ui.theme.Slate200
import com.example.ui.theme.Slate500
import com.example.ui.theme.Slate600
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate900
import com.example.util.AdminDisputeDecisions

/**
 * AUDIT-A-ARBITRATE: Admin dispute arbitration console -- operator UI surface.
 *
 * Rows arrive ONLY from the admin-gated getDisputesQueue callable; decisions
 * leave ONLY through resolveDispute. The backend admin custom claim + rules
 * stay the real authorizer; the sheet is a viewer with client-side guardrails
 * (AdminDisputeDecisions) so malformed taps never leave the device.
 *
 * All helpers are file-private with the AdminArb prefix so the public
 * SheetHeader/SheetInfoBox names in AccountCenterSheets.kt stay
 * unambiguous (same package).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminDisputeArbitrationSheet(

    isOpen: Boolean,
    disputes: List<Map<String, Any>>,
    isLoading: Boolean,
    arbitrationResult: com.example.ui.viewmodel.SkillsExchangeViewModel.ArbitrationResult?,
    selectedDispute: Map<String, Any>?,
    onRefresh: (purposeRef: String, reference: String?) -> Unit,
    // GAP-006: reading the dispute file needs `dispute.read`, deciding one needs `dispute.decide`.
    //
    // This sheet had NO gate at all -- not even the admin boolean. Every operator who could open the
    // drawer could open a dispute and press Submit on a resolution the server refuses with
    // `permission-denied`, and a `support_officer` (who holds `dispute.read` but not `dispute.decide`)
    // was shown a working-looking decision form for a power they do not have.
    //
    // Default true, not false: a missing argument must not lock a real dispute investigator out of their
    // queue. The server is still the boundary; this only decides what the console offers.
    canReadDisputes: Boolean = true,
    canDecideDisputes: Boolean = true,
    actorUid: String? = null,
    errorMessage: String? = null,
    onSelectDispute: (Map<String, Any>) -> Unit,
    onClearSelection: () -> Unit,
    onSubmitResolution: (
        disputeId: String,
        resolution: String,
        resolutionType: String?,
        resolutionAmount: Double?,
        adminNotes: String?,
        status: String?
    ) -> Unit,
    onDecideAppeal: (disputeId: String, outcome: String) -> Unit = { _, _ -> },
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    var inlineError by remember(isOpen, actorUid) { mutableStateOf<String?>(null) }
    var isSubmitting by remember(isOpen, actorUid) { mutableStateOf(false) }
    // The server refuses this queue without a stated reason and records the refusal in the sensitive-read
    // ledger. The field is therefore part of loading the queue, not an optional annotation.
    var purposeRef by remember(isOpen, actorUid) { mutableStateOf("") }
    var referenceSearch by remember(isOpen, actorUid) { mutableStateOf("") }

    // Say WHY the queue is unavailable, rather than showing an empty list. An operator whose role lacks
    // `dispute.read` would otherwise see "0 dispute(s) pending" and conclude there is no dispute to
    // handle -- on a queue where a missed file means someone is waiting on a decision.
    if (!canReadDisputes) {
        AlertDialog(
            onDismissRequest = onDismiss,
            // No separate title string: the message IS the explanation, and a title that says
            // "Dispute arbitration" above a sentence saying you cannot open it adds nothing the operator
            // needs and another resource to keep in two locales.
            text = { Text(stringResource(R.string.admindispute_no_dispute_read)) },
            confirmButton = {
                TextButton(onClick = onDismiss) { Text(stringResource(R.string.common_close)) }
            },
        )
        return
    }

    // No automatic load on open: there is no reason to record until the operator types one, and the
    // previous auto-refresh is what made the missing purpose invisible -- it failed instantly and the
    // screen showed "0 dispute(s) pending".
    LaunchedEffect(isOpen, actorUid) {
        if (isOpen) {
            inlineError = null
            isSubmitting = false
            purposeRef = ""
            referenceSearch = ""
            onClearSelection()
        }
    }

    val notAuthenticatedMessage = stringResource(R.string.admindispute_appeal_not_authenticated)
    val notAuthorizedMessage = stringResource(R.string.admindispute_appeal_not_authorized)
    LaunchedEffect(arbitrationResult) {
        when (val result = arbitrationResult) {
            is com.example.ui.viewmodel.SkillsExchangeViewModel.ArbitrationResult.Error -> {
                inlineError = result.message
                isSubmitting = false
            }
            is com.example.ui.viewmodel.SkillsExchangeViewModel.ArbitrationResult.Success -> {
                isSubmitting = false
            }
            com.example.ui.viewmodel.SkillsExchangeViewModel.ArbitrationResult.NotAuthenticated -> {
                inlineError = notAuthenticatedMessage
                isSubmitting = false
            }
            com.example.ui.viewmodel.SkillsExchangeViewModel.ArbitrationResult.NotAuthorized -> {
                inlineError = notAuthorizedMessage
                isSubmitting = false
            }
            null -> Unit
        }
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
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            AdminArbHeader(Icons.Filled.Gavel, "ADMIN - DISPUTE ARBITRATION")
            AdminArbBanner()
            AdminArbPurposeField(
                value = purposeRef,
                enabled = !isSubmitting && !isLoading,
                onValueChange = { purposeRef = it }
            )
            OutlinedTextField(
                value = referenceSearch,
                onValueChange = { referenceSearch = it.take(40) },
                enabled = !isSubmitting && !isLoading,
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                label = { Text(stringResource(R.string.admindispute_reference_search)) }
            )
            AdminArbHeaderRow(
                queueSize = disputes.size,
                isLoading = isLoading,
                refreshEnabled = !isSubmitting && purposeRef.isNotBlank(),
                isSearchingReference = referenceSearch.isNotBlank(),
                onRefresh = {
                    inlineError = null
                    onRefresh(purposeRef.trim(), referenceSearch.trim().takeIf { it.isNotEmpty() })
                }
            )
            (inlineError ?: errorMessage)?.let { Text(it, fontSize = 11.5.sp, color = RedDanger) }
            if (arbitrationResult is com.example.ui.viewmodel.SkillsExchangeViewModel.ArbitrationResult.Success) {
                Text(stringResource(R.string.admindispute_decision_recorded),
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = IndustrialEmeraldDark
                )
            }
            if (selectedDispute != null) {
                AdminArbDetailCard(
                    dispute = selectedDispute,
                    isSubmitting = isSubmitting,
                    canDecideDisputes = canDecideDisputes,
                    actorUid = actorUid,
                    onBack = {
                        inlineError = null
                        isSubmitting = false
                        onClearSelection()
                    },
                    onSubmit = { resolution, resolutionType, resolutionAmount, adminNotes, status ->
                        val disputeId = selectedDispute["id"]?.toString().orEmpty()
                        val blocker = AdminDisputeDecisions.decisionBlocker(
                            disputeId = disputeId,
                            resolution = resolution,
                            resolutionType = resolutionType,
                            resolutionAmount = resolutionAmount,
                            status = status,
                            adminNotes = adminNotes
                        )
                        if (blocker != null) {
                            inlineError = blocker
                        } else {
                            inlineError = null
                            isSubmitting = true
                            onSubmitResolution(
                                disputeId, resolution, resolutionType,
                                resolutionAmount, adminNotes, status
                            )
                        }
                    },
                    onDecideAppeal = { outcome ->
                        val disputeId = selectedDispute["id"]?.toString().orEmpty()
                        if (disputeId.isBlank()) {
                            inlineError = "The selected appeal has no valid dispute id."
                        } else {
                            inlineError = null
                            isSubmitting = true
                            onDecideAppeal(disputeId, outcome)
                        }
                    }
                )
            } else if (disputes.isEmpty() && !isLoading) {
                AdminArbBox("Queue is empty - none await review, or this account lacks the admin claim.")
            } else {
                disputes.forEach { dispute ->
                    AdminArbQueueRow(
                        dispute = dispute,
                        onClick = {
                            inlineError = null
                            onSelectDispute(dispute)
                        }
                    )
                }
            }
            AdminArbCloseButton(onDismiss)
        }
    }
}


@Composable
private fun AdminArbHeader(icon: ImageVector, title: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(imageVector = icon, contentDescription = null, tint = SignalBlue)
        Text(
            text = title,
            fontSize = 14.sp,
            fontWeight = FontWeight.ExtraBold,
            letterSpacing = 0.5.sp,
            color = Slate900
        )
    }
}

@Composable
private fun AdminArbBanner() {
    AdminArbBox(
        "Server-enforced queue: rows come only from the admin-gated callable. " +
            "Decisions run through resolveDispute."
    )
}

@Composable
private fun AdminArbBox(message: String) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, Slate200)
    ) {
        Text(
            text = message,
            fontSize = 11.sp,
            color = Slate600,
            lineHeight = 15.sp,
            modifier = Modifier.fillMaxWidth().padding(12.dp)
        )
    }
}

@Composable
private fun AdminArbCloseButton(onDismiss: () -> Unit) {
    Button(
        onClick = onDismiss,
        modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
        shape = RoundedCornerShape(8.dp),
        colors = ButtonDefaults.buttonColors(containerColor = Slate900)
    ) {
        Text(stringResource(R.string.common_close), fontWeight = FontWeight.Bold)
    }
}

/**
 * The reason this operator is opening other people's dispute records.
 *
 * It exists because the callable requires it: `getDisputesQueue` refuses with `NO_PURPOSE` and writes a
 * DENIED line to the hash-chained sensitive-read ledger, so a queue opened "just to look" leaves a mark.
 * Until this field existed the client sent no purpose at all, so the server refused every call.
 */
@Composable
private fun AdminArbPurposeField(
    value: String,
    enabled: Boolean,
    onValueChange: (String) -> Unit
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        enabled = enabled,
        modifier = Modifier.fillMaxWidth(),
        singleLine = true,
        label = { Text(stringResource(R.string.admindispute_purpose_label), fontSize = 11.5.sp) },
        placeholder = { Text(stringResource(R.string.admindispute_purpose_hint), fontSize = 11.5.sp) }
    )
}

@Composable
private fun AdminArbHeaderRow(
    queueSize: Int,
    isLoading: Boolean,
    refreshEnabled: Boolean,
    isSearchingReference: Boolean,
    onRefresh: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = if (isLoading) "Refreshing queue..." else "$queueSize dispute(s) pending",
            fontSize = 11.5.sp,
            fontWeight = FontWeight.Bold,
            color = Slate600
        )
        OutlinedButton(
            onClick = onRefresh,
            enabled = refreshEnabled && !isLoading,
            shape = RoundedCornerShape(8.dp),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
        ) {
            Text(
                stringResource(if (isSearchingReference) R.string.admindispute_search else R.string.common_refresh),
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Bold
            )
        }
    }
}

private fun Map<String, Any>.adminArbString(vararg keys: String): String {
    for (key in keys) {
        val value = this[key] as? String
        if (!value.isNullOrBlank()) return value
    }
    return ""
}

@Composable
private fun AdminArbQueueRow(dispute: Map<String, Any>, onClick: () -> Unit) {
    val disputeId = dispute.adminArbString("id").ifBlank { "Unknown" }
    val publicReference = dispute.adminArbString("reference")
    val reason = dispute.adminArbString("disputeReason", "reason").ifBlank { "N/A" }
    val status = dispute.adminArbString("status").ifBlank { "UNKNOWN" }.uppercase()

    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, Slate200),
        onClick = onClick
    ) {
        Column(
            Modifier.fillMaxWidth().padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = if (publicReference.isNotBlank()) {
                        stringResource(R.string.admindispute_reference_value, publicReference)
                    } else {
                        stringResource(R.string.admindispute_dispute_disputeid, disputeId)
                    },
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate900,
                    modifier = Modifier.weight(1f)
                )
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (status == "OPEN") SignalBlue.copy(alpha = 0.12f) else Slate200,
                    border = BorderStroke(1.dp, if (status == "OPEN") SignalBlue else Slate500)
                ) {
                    Text(
                        text = status.replace('_', ' '),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = if (status == "OPEN") SignalBlue else Slate600,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }
            Text(text = reason, fontSize = 11.sp, color = Slate600)
        }
    }
}

@Composable
private fun AdminArbDetailRow(key: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(text = key, fontSize = 12.sp, fontWeight = FontWeight.Medium, color = Slate700)
        Text(text = value, fontSize = 12.sp, color = Slate900)
    }
}


@Composable
private fun AdminArbDetailCard(
    dispute: Map<String, Any>,
    isSubmitting: Boolean,
    // GAP-006: passed down from the sheet; the callable remains the authorization boundary.
    canDecideDisputes: Boolean,
    actorUid: String?,
    onBack: () -> Unit,
    onSubmit: (
        resolution: String,
        resolutionType: String?,
        resolutionAmount: Double?,
        adminNotes: String?,
        status: String?
    ) -> Unit,
    onDecideAppeal: (outcome: String) -> Unit
) {
    val disputeId = dispute.adminArbString("id").ifBlank { "-" }
    val publicReference = dispute.adminArbString("reference").ifBlank { disputeId }
    val jobId = dispute.adminArbString("jobId").ifBlank { "-" }
    val reportedByRaw = dispute.adminArbString("reportedBy", "raisedBy")
    val reportedUserIdRaw = dispute.adminArbString("reportedUserId", "respondentUid")
    val reportedBy = reportedByRaw.ifBlank { "-" }
    val reportedUserId = reportedUserIdRaw.ifBlank { "-" }
    val partiesVerified = reportedByRaw.isNotBlank() && reportedUserIdRaw.isNotBlank() &&
        reportedByRaw != reportedUserIdRaw
    val reason = dispute.adminArbString("disputeReason", "reason").ifBlank { "-" }
    val description = dispute.adminArbString("description").take(4_000)
    val evidence = adminArbEvidenceText(dispute["evidenceUrlsCsv"] ?: dispute["evidenceUrls"])
    val status = dispute.adminArbString("status").ifBlank { "UNKNOWN" }.uppercase()
    val appeal = dispute["appeal"] as? Map<*, *>
    val originalDecision = appeal?.get("originalDecision") as? Map<*, *>
    val rawAppealOutcome = appeal?.get("outcome")
    val appealOutcome = (rawAppealOutcome as? String)?.trim()?.uppercase()
    val appealSubmitted = (appeal?.get("submittedAt") as? Number)
        ?.toDouble()
        ?.takeIf { it.isFinite() && it >= 0.0 } != null
    val appealPending = status == "ESCALATED" && appealSubmitted && rawAppealOutcome == null
    val appealRecordPresent = appeal != null
    val originalResolver = originalDecision?.get("resolverUid") as? String
    val actorIsParty = !actorUid.isNullOrBlank() && (actorUid == reportedBy || actorUid == reportedUserId)
    val actorIsOriginalResolver = !actorUid.isNullOrBlank() && actorUid == originalResolver
    val reviewerAllowed = canDecideDisputes && !actorUid.isNullOrBlank() && partiesVerified && !actorIsParty &&
        !actorIsOriginalResolver && !originalResolver.isNullOrBlank()

    var selectedResolution by remember(disputeId) { mutableStateOf("RESOLVED") }
    var selectedResolutionType by remember(disputeId) { mutableStateOf<String?>(null) }
    var amountText by remember(disputeId) { mutableStateOf("") }
    var adminNotes by remember(disputeId) { mutableStateOf("") }
    var confirmationOutcome by remember(disputeId) { mutableStateOf<String?>(null) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Surface(
            shape = RoundedCornerShape(10.dp),
            color = MaterialTheme.colorScheme.surfaceVariant,
            border = BorderStroke(1.dp, Slate200)
        ) {
            Column(
                Modifier.fillMaxWidth().padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onBack,
                    enabled = !isSubmitting,
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                ) {
                    Text(stringResource(R.string.admindispute_back_to_queue), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }
                Text(
                    text = stringResource(R.string.admindispute_title_dispute),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate900
                )
                AdminArbDetailRow(stringResource(R.string.admindispute_reference_label), publicReference)
                AdminArbDetailRow("Job", jobId)
                AdminArbDetailRow("Reported by", reportedBy)
                AdminArbDetailRow("Reported worker", reportedUserId)
                AdminArbDetailRow("Reason", reason.replace('_', ' '))
                AdminArbDetailRow("Status", status.replace('_', ' '))
                if (description.isNotBlank()) AdminArbBox("Statement: $description")
                if (evidence.isNotBlank()) {
                    AdminArbBox(stringResource(R.string.admindispute_evidence_references, evidence))
                }

                when {
                    appealPending -> {
                        Text(
                            stringResource(R.string.admindispute_appeal_pending_title),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate900
                        )
                        AdminArbBox(stringResource(
                            R.string.admindispute_appeal_grounds_value,
                            (appeal?.get("grounds") as? String).orEmpty().take(2_000).ifBlank {
                                stringResource(R.string.admindispute_appeal_evidence_unavailable)
                            }
                        ))
                        val originalResolutionType = originalDecision?.get("resolutionType") as? String
                            ?: stringResource(R.string.admindispute_original_type_unavailable)
                        val originalAmount = originalDecision?.get("resolutionAmount")?.toString()
                            ?: stringResource(R.string.admindispute_original_amount_unavailable)
                        AdminArbBox(stringResource(
                            R.string.admindispute_original_decision_value,
                            originalResolver ?: stringResource(R.string.admindispute_original_resolver_unavailable),
                            originalResolutionType,
                            originalAmount
                        ))
                        when {
                            !canDecideDisputes -> AdminArbBox(stringResource(R.string.admindispute_no_dispute_decide))
                            actorUid.isNullOrBlank() -> AdminArbBox(
                                stringResource(R.string.admindispute_appeal_reviewer_unavailable)
                            )
                            !partiesVerified -> AdminArbBox(
                                stringResource(R.string.admindispute_appeal_parties_unverified)
                            )
                            actorIsParty || actorIsOriginalResolver -> AdminArbBox(
                                stringResource(R.string.admindispute_appeal_reviewer_conflict)
                            )
                            originalResolver.isNullOrBlank() -> AdminArbBox(
                                stringResource(R.string.admindispute_appeal_original_unverified)
                            )
                            reviewerAllowed -> {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = { confirmationOutcome = "UPHELD" },
                                        enabled = !isSubmitting,
                                        modifier = Modifier.weight(1f)
                                    ) { Text(stringResource(R.string.admindispute_appeal_uphold)) }
                                    OutlinedButton(
                                        onClick = { confirmationOutcome = "OVERTURNED" },
                                        enabled = !isSubmitting,
                                        modifier = Modifier.weight(1f)
                                    ) { Text(stringResource(R.string.admindispute_appeal_overturn)) }
                                }
                            }
                        }
                    }
                    appealRecordPresent && appealOutcome == "UPHELD" -> AdminArbBox(stringResource(
                        R.string.admindispute_appeal_final_upheld,
                        (appeal?.get("decidedBy") as? String).orEmpty().ifBlank {
                            stringResource(R.string.admindispute_original_resolver_unavailable)
                        }
                    ))
                    appealRecordPresent && appealOutcome == "OVERTURNED" -> AdminArbBox(stringResource(
                        R.string.admindispute_appeal_final_overturned,
                        (appeal?.get("decidedBy") as? String).orEmpty().ifBlank {
                            stringResource(R.string.admindispute_original_resolver_unavailable)
                        }
                    ))
                    appealRecordPresent -> AdminArbBox(stringResource(R.string.admindispute_appeal_not_pending))
                    status == "ESCALATED" -> AdminArbBox(stringResource(R.string.admindispute_appeal_record_unverified))
                    else -> AdminArbResolutionSection(
                        selectedResolution = selectedResolution,
                        onSelectResolution = { selectedResolution = it },
                        selectedResolutionType = selectedResolutionType,
                        onSelectType = { selectedResolutionType = it },
                        amountText = amountText,
                        onAmountChange = { amountText = it },
                        adminNotes = adminNotes,
                        onNotesChange = { adminNotes = it },
                        isSubmitting = isSubmitting,
                        disputeId = disputeId,
                        status = status,
                        canDecideDisputes = canDecideDisputes,
                        onSubmit = onSubmit
                    )
                }
            }
        }
        confirmationOutcome?.let { outcome ->
            val outcomeLabel = stringResource(
                if (outcome == "UPHELD") R.string.admindispute_appeal_uphold
                else R.string.admindispute_appeal_overturn
            )
            AlertDialog(
                onDismissRequest = { if (!isSubmitting) confirmationOutcome = null },
                title = { Text(stringResource(R.string.admindispute_appeal_confirm_title)) },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(stringResource(R.string.admindispute_appeal_confirm_body, outcomeLabel))
                        Text(stringResource(R.string.admindispute_appeal_no_money_effect), color = Slate600)
                    }
                },
                confirmButton = {
                    TextButton(
                        enabled = !isSubmitting,
                        onClick = {
                            confirmationOutcome = null
                            onDecideAppeal(outcome)
                        }
                    ) { Text(stringResource(R.string.admindispute_appeal_confirm_action)) }
                },
                dismissButton = {
                    TextButton(
                        enabled = !isSubmitting,
                        onClick = { confirmationOutcome = null }
                    ) { Text(stringResource(R.string.common_cancel)) }
                }
            )
        }
    }
}

private fun adminArbEvidenceText(value: Any?): String = when (value) {
    is String -> value.trim().take(8_000)
    is List<*> -> value.mapNotNull { it as? String }.map { it.trim() }
        .filter { it.isNotEmpty() && it.length <= 2_000 }.take(20).joinToString("\n").take(8_000)
    else -> ""
}


@Composable
private fun AdminArbResolutionSection(
    selectedResolution: String,
    onSelectResolution: (String) -> Unit,
    selectedResolutionType: String?,
    onSelectType: (String) -> Unit,
    amountText: String,
    onAmountChange: (String) -> Unit,
    adminNotes: String,
    onNotesChange: (String) -> Unit,
    isSubmitting: Boolean,
    disputeId: String,
    status: String,
    // GAP-006: `dispute.decide`. The parent holds it; this section renders the decision form, so it has
    // to receive it rather than resolve it again. Default true keeps a caller that predates the gate
    // working, and the server still refuses the call.
    canDecideDisputes: Boolean = true,
    onSubmit: (
        resolution: String,
        resolutionType: String?,
        resolutionAmount: Double?,
        adminNotes: String?,
        status: String?
    ) -> Unit
) {
    Text(stringResource(R.string.admindispute_resolution), fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = Slate700)
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(modifier = Modifier.weight(1f)) {
            AdminArbResolutionChip(
                selected = selectedResolution == "RESOLVED",
                onClick = { onSelectResolution("RESOLVED") },
                label = "Resolved",
                color = IndustrialEmerald
            )
        }
        Box(modifier = Modifier.weight(1f)) {
            AdminArbResolutionChip(
                selected = selectedResolution == "REJECTED",
                onClick = { onSelectResolution("REJECTED") },
                label = "Rejected",
                color = RedDanger
            )
        }
        Box(modifier = Modifier.weight(1f)) {
            AdminArbResolutionChip(
                selected = selectedResolution == "ESCALATED",
                onClick = { onSelectResolution("ESCALATED") },
                label = "Escalated",
                color = AmberUrgent
            )
        }
    }
    Text(stringResource(R.string.admindispute_resolution_type), fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = Slate700)
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(modifier = Modifier.weight(1f)) {
            AdminArbResolutionTypeChip(
                selected = selectedResolutionType == "REFUND_FULL",
                onClick = { onSelectType("REFUND_FULL") },
                label = "Full Refund"
            )
        }
        Box(modifier = Modifier.weight(1f)) {
            AdminArbResolutionTypeChip(
                selected = selectedResolutionType == "REFUND_PARTIAL",
                onClick = { onSelectType("REFUND_PARTIAL") },
                label = "Partial"
            )
        }
    }
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(modifier = Modifier.weight(1f)) {
            AdminArbResolutionTypeChip(
                selected = selectedResolutionType == "NO_ACTION",
                onClick = { onSelectType("NO_ACTION") },
                label = "No Action"
            )
        }
        Box(modifier = Modifier.weight(1f)) {
            AdminArbResolutionTypeChip(
                selected = selectedResolutionType == "WORKER_SUSPENDED",
                onClick = { onSelectType("WORKER_SUSPENDED") },
                label = "Suspend"
            )
        }
    }
    if (!canDecideDisputes) {
        Surface(
            color = MaterialTheme.colorScheme.surfaceVariant,
            shape = RoundedCornerShape(6.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(
                text = stringResource(R.string.admindispute_no_dispute_decide),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(8.dp)
            )
        }
    }
    if (selectedResolutionType == "REFUND_FULL" || selectedResolutionType == "REFUND_PARTIAL") {
        OutlinedTextField(
            value = amountText,
            onValueChange = onAmountChange,
            label = { Text(stringResource(R.string.admindispute_refund_amount_ugx)) },
            enabled = !isSubmitting,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
    }
    OutlinedTextField(
        value = adminNotes,
        onValueChange = onNotesChange,
        label = { Text(stringResource(R.string.admindispute_admin_notes_sent_to_both_parties)) },
        enabled = !isSubmitting,
        minLines = 2,
        modifier = Modifier.fillMaxWidth()
    )
    Button(
        onClick = {
            val amount = amountText.trim().replace(",", "").toDoubleOrNull()
            onSubmit(
                selectedResolution,
                selectedResolutionType,
                amount,
                adminNotes.trim().ifBlank { null },
                status
            )
        },
        enabled = !isSubmitting && disputeId != "-" && canDecideDisputes,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(6.dp),
        colors = ButtonDefaults.buttonColors(containerColor = IndustrialEmerald),
        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 8.dp)
    ) {
        Text(
            if (isSubmitting) "Submitting..." else "Submit $selectedResolution",
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold
        )
    }
    if (isSubmitting) Text(stringResource(R.string.admindispute_submitting_decision), fontSize = 10.5.sp, color = Slate500)
}


@Composable
private fun AdminArbResolutionChip(selected: Boolean, onClick: () -> Unit, label: String, color: Color) {
    OutlinedButton(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(6.dp),
        border = if (selected) BorderStroke(2.dp, color) else null,
        colors = if (selected) ButtonDefaults.outlinedButtonColors(
            containerColor = color.copy(alpha = 0.15f),
            contentColor = Slate900
        ) else ButtonDefaults.outlinedButtonColors(
            containerColor = MaterialTheme.colorScheme.surfaceVariant,
            contentColor = Slate600
        )
    ) {
        Text(
            text = label,
            fontSize = 11.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal
        )
    }
}

@Composable
private fun AdminArbResolutionTypeChip(selected: Boolean, onClick: () -> Unit, label: String) {
    OutlinedButton(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(6.dp),
        border = if (selected) BorderStroke(1.dp, SignalBlue) else null,
        colors = if (selected) ButtonDefaults.outlinedButtonColors(
            containerColor = SignalBlue,
            contentColor = Color.White
        ) else ButtonDefaults.outlinedButtonColors(
            containerColor = MaterialTheme.colorScheme.surfaceVariant,
            contentColor = Slate600
        )
    ) {
        Text(text = label, fontSize = 11.sp)
    }
}

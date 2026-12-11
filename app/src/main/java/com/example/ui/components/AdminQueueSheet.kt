package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import com.example.R
import com.example.ui.theme.AmberUrgent
import com.example.ui.theme.AmberUrgentLight
import com.example.ui.theme.IndustrialEmerald
import com.example.ui.theme.IndustrialEmeraldDark
import com.example.ui.theme.RedDanger
import com.example.ui.theme.Slate200
import com.example.ui.theme.Slate500
import com.example.ui.theme.Slate600
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate900
import com.example.util.ActivationReasonLogic
import com.example.util.AdminQueueDecisions

/**
 * AUDIT-A-CONSOLE (2026-10-15): Admin verification queue — FIRST operator UI surface.
 *
 * `adminVerificationQueue` + `submitAdminDecision()` had zero Composable call sites.
 * Rows arrive ONLY from the admin-gated callable; decisions leave ONLY through
 * `reviewWorkerApplication`. The backend `admin` custom claim + rules stay the real
 * authorizer; the sheet is a viewer with an explicit operator unlock.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminVerificationQueueSheet(
    isOpen: Boolean,
    queue: List<Map<String, Any>>,
    isLoading: Boolean,
    /**
     * Whether the SERVER confirmed this account is an operator at all. This is the console gate, not a
     * permission: it answers "may this device show the desk", not "may this operator approve".
     */
    isAdminUnlocked: Boolean,
    /**
     * GAP-006: whether the server will honour `verification.review`. A `support_officer` reaches this
     * sheet's queue through `recovery.review` but cannot review a worker application, and used to be shown
     * an enabled Approve button that the callable then refused.
     */
    canReviewVerification: Boolean = true,
    /** GAP-006: whether the server will honour `user.suspend`, which the activation switch needs. */
    canSuspendUser: Boolean = true,
    onUnlockOperator: () -> Unit = {},
    onRefresh: () -> Unit,
    onSubmitDecision: (userId: String, decision: String, feedback: String, onResult: (Boolean) -> Unit) -> Unit,
    /**
     * Activate or suspend a worker, with the reason the audit trail records.
     *
     * Kept separate from [onSubmitDecision] because it is a different callable with a different
     * authority (`verification.review` to admit, `user.suspend` to suspend) and a mandatory reason. The
     * operator's approval of documents and the switch on their income are not the same decision.
     */
    onSetActivation: (userId: String, activate: Boolean, reason: String, onResult: (Boolean) -> Unit) -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    var feedbackByUser by remember(isOpen) { mutableStateOf(mapOf<String, String>()) }
    var pendingUser by remember(isOpen) { mutableStateOf<String?>(null) }
    // The reason is required by the server and recorded beside the operator's uid. Held per row so one
    // operator's explanation cannot be submitted against another worker.
    var reasonByUser by remember(isOpen) { mutableStateOf(mapOf<String, String>()) }
    var inlineError by remember(isOpen) { mutableStateOf<String?>(null) }
    var successNote by remember(isOpen) { mutableStateOf<String?>(null) }

    LaunchedEffect(isOpen) {
        if (isOpen) {
            inlineError = null
            successNote = null
            onRefresh()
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
            AdminQueueTitle()
            AdminQueueBanner(
                isAdminUnlocked = isAdminUnlocked,
                canReviewVerification = canReviewVerification,
                onUnlockOperator = onUnlockOperator
            )
            AdminQueueHeaderRow(
                queueSize = queue.size,
                isLoading = isLoading,
                refreshEnabled = isAdminUnlocked && pendingUser == null,
                onRefresh = {
                    inlineError = null
                    successNote = null
                    onRefresh()
                }
            )
            inlineError?.let { Text(it, fontSize = 11.5.sp, color = RedDanger) }
            successNote?.let {
                Text(it, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = IndustrialEmeraldDark)
            }
            if (queue.isEmpty() && !isLoading) {
                AdminQueueEmptyBox()
            } else {
                queue.forEach { row ->
                    val key = row.adminQueueUserId().orEmpty()
                    AdminVerificationRow(
                        row = row,
                        actionsEnabled = isAdminUnlocked && canReviewVerification && pendingUser == null,
                        feedback = feedbackByUser[key].orEmpty(),
                        onFeedbackChange = { value ->
                            feedbackByUser = feedbackByUser + (key to value)
                            inlineError = null
                            successNote = null
                        },
                        onDecide = { decision ->
                            val feedback = feedbackByUser[key].orEmpty().trim()
                            val blocker = AdminQueueDecisions.decisionBlocker(
                                isAdminUnlocked = isAdminUnlocked,
                                userId = key,
                                decision = decision,
                                feedback = feedback
                            )
                            if (blocker != null) {
                                inlineError = blocker
                            } else {
                                inlineError = null
                                pendingUser = key
                                onSubmitDecision(key, decision, feedback) { ok ->
                                    pendingUser = null
                                    if (ok) successNote = "Decision recorded for $key."
                                    else inlineError = "Backend rejected it (no admin claim or network)."
                                }
                            }
                        },
                        reason = reasonByUser[key].orEmpty(),
                        onReasonChange = { value ->
                            reasonByUser = reasonByUser + (key to value)
                            inlineError = null
                            successNote = null
                        },
                        onSetActivation = { activate ->
                            val reason = reasonByUser[key].orEmpty()
                            // GAP-006: the switch needs `user.suspend`, which is a different capability
                            // from `verification.review`. An operator who may approve documents but not
                            // suspend an income is told which grant is missing instead of watching the
                            // callable refuse with the same sentence a server bug would produce.
                            if (!canSuspendUser) {
                                inlineError = "Changing a worker's activation needs the \"user.suspend\" " +
                                    "capability. Your role does not include it."
                            } else if (!ActivationReasonLogic.isSubmittable(reason)) {
                                inlineError = ActivationReasonLogic.guidance()
                            } else {
                                inlineError = null
                                pendingUser = key
                                onSetActivation(key, activate, ActivationReasonLogic.normalize(reason)) { ok ->
                                    pendingUser = null
                                    if (ok) {
                                        successNote = if (activate) {
                                            "Worker $key activated."
                                        } else {
                                            "Worker $key suspended."
                                        }
                                        reasonByUser = reasonByUser - key
                                    } else {
                                        inlineError = "The decision was refused. Check your capability and retry."
                                    }
                                }
                            }
                        },
                        isPending = pendingUser == key
                    )
                }
            }
            AdminQueueCloseButton(onDismiss)
        }
    }
}

/** Title header (local, so AccountCenterSheets internals stay untouched). */
@Composable
private fun AdminQueueTitle() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        androidx.compose.material3.Icon(imageVector = Icons.Outlined.VerifiedUser, contentDescription = null, tint = com.example.ui.theme.SignalBlue)
        Text(text = stringResource(R.string.adminqueuesh_admin_verification_queue), fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 0.5.sp, color = Slate900)
    }
}

@Composable
private fun AdminQueueBanner(
    isAdminUnlocked: Boolean,
    canReviewVerification: Boolean = true,
    onUnlockOperator: () -> Unit
) {
    AdminQueueBox(
        when {
            !isAdminUnlocked ->
                "Operator access is locked. Rows come only from the admin-gated callable; decisions stay disabled until unlock."
            // GAP-006: the honest state. The operator IS authorized to be here; their role simply does not
            // include reviewing applications. Saying so is better than an enabled button that is refused,
            // and better than an unexplained disabled one, which reads as a bug.
            !canReviewVerification ->
                "Your role can open this queue but not decide on it. Approving or rejecting needs the "
                    .plus("verification.review capability; ask an administrator to grant it.")
            else ->
                "Server-enforced queue: masked IDs + private paths only. Decisions run through reviewWorkerApplication."
        }
    )
    if (!isAdminUnlocked) {
        OutlinedButton(
            onClick = onUnlockOperator,
            shape = RoundedCornerShape(8.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(stringResource(R.string.adminqueuesh_unlock_operator_console_on_this_device), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun AdminQueueEmptyBox() {
    AdminQueueBox("Queue is empty — none await review, or this account lacks the admin claim.")
}

@Composable
private fun AdminQueueBox(message: String) {
    Surface(shape = RoundedCornerShape(10.dp), color = MaterialTheme.colorScheme.surfaceVariant, border = BorderStroke(1.dp, Slate200)) {
        Text(text = message, fontSize = 11.sp, color = Slate600, lineHeight = 15.sp, modifier = Modifier.fillMaxWidth().padding(12.dp))
    }
}

@Composable
private fun AdminQueueCloseButton(onDismiss: () -> Unit) {
    Button(onClick = onDismiss, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), shape = RoundedCornerShape(8.dp), colors = ButtonDefaults.buttonColors(containerColor = Slate900)) {
        Text(stringResource(R.string.common_close), fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun AdminQueueHeaderRow(queueSize: Int, isLoading: Boolean, refreshEnabled: Boolean, onRefresh: () -> Unit) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(text = if (isLoading) "Refreshing queue…" else "$queueSize application(s) pending", fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = Slate600)
        OutlinedButton(onClick = onRefresh, enabled = refreshEnabled && !isLoading, shape = RoundedCornerShape(8.dp), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
            Text(stringResource(R.string.common_refresh), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
        }
    }
}

/** Lenient readers for the untyped callable payload. */
private fun Map<String, Any>.adminQueueString(vararg keys: String): String {
    for (key in keys) {
        val value = this[key] as? String
        if (!value.isNullOrBlank()) return value
    }
    return ""
}

private fun Map<String, Any>.adminQueueTime(vararg keys: String): Long {
    for (key in keys) {
        when (val value = this[key]) {
            is Number -> if (value.toLong() > 0) return value.toLong()
            is String -> value.toLongOrNull()?.let { if (it > 0) return it }
        }
    }
    return 0L
}

private fun Map<String, Any>.adminQueueUserId(): String? =
    (this["userId"] as? String)?.takeIf { it.isNotBlank() }

@Composable
private fun AdminVerificationRow(
    row: Map<String, Any>,
    actionsEnabled: Boolean,
    feedback: String,
    onFeedbackChange: (String) -> Unit,
    onDecide: (String) -> Unit,
    reason: String,
    onReasonChange: (String) -> Unit,
    onSetActivation: (Boolean) -> Unit,
    isPending: Boolean
) {
    val userId = row.adminQueueUserId().orEmpty()
    val name = row.adminQueueString("fullLegalName", "fullName")
    val maskedNin = row.adminQueueString("nationalIdNumberMasked")
    val status = row.adminQueueString("status").ifBlank { "PENDING_REVIEW" }
    val submittedAt = row.adminQueueTime("submittedAt", "guarantorSubmittedAt", "sortTimestamp")
    val submittedLabel = if (submittedAt > 0) {
        java.text.SimpleDateFormat("dd MMM yyyy HH:mm", java.util.Locale.US)
            .format(java.util.Date(submittedAt))
    } else "Timestamp unavailable"
    val idFront = row.adminQueueString("idFrontStoragePath")
    val idBack = row.adminQueueString("idBackStoragePath")
    val guarantorStatus = row.adminQueueString("guarantorStatus")
    val reviewFeedback = row.adminQueueString("reviewFeedback")

    Surface(shape = RoundedCornerShape(10.dp), color = MaterialTheme.colorScheme.surfaceVariant, border = BorderStroke(1.dp, Slate200)) {
        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(text = name.ifBlank { if (userId.isNotBlank()) "Applicant $userId" else "Unknown applicant" }, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
                    Text("UID: ${userId.ifBlank { "—" }}", fontSize = 10.sp, color = Slate500)
                }
                Surface(shape = RoundedCornerShape(12.dp), color = AmberUrgentLight, border = BorderStroke(1.dp, AmberUrgent)) {
                    Text(text = status.replace('_', ' '), fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, color = AmberUrgent, modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp))
                }
            }
            AdminQueueStatusLine(label = "National ID (masked)", value = maskedNin.ifBlank { "Not on file" })
            Text(stringResource(R.string.adminqueuesh_submitted_submittedlabel), fontSize = 10.5.sp, color = Slate600)
            if (guarantorStatus.isNotBlank()) Text(stringResource(R.string.adminqueuesh_guarantors_guarantorstatus_replace), fontSize = 10.5.sp, color = Slate600)
            if (idFront.isNotBlank() || idBack.isNotBlank()) {
                Text(
                    text = "ID evidence (private paths — admin session only):" +
                        (if (idFront.isNotBlank()) "\n• Front: $idFront" else "") +
                        (if (idBack.isNotBlank()) "\n• Back: $idBack" else ""),
                    fontSize = 10.sp, color = Slate500, lineHeight = 14.sp
                )
            }
            if (reviewFeedback.isNotBlank()) AdminQueueBox("Previous feedback: $reviewFeedback")
            OutlinedTextField(value = feedback, onValueChange = onFeedbackChange, label = { Text(stringResource(R.string.adminqueuesh_feedback_required_to_reject_request_changes)) }, enabled = actionsEnabled && !isPending, minLines = 2, modifier = Modifier.fillMaxWidth())
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                AdminDecisionButton(label = "Approve", enabled = actionsEnabled && !isPending && userId.isNotBlank(), container = IndustrialEmerald, modifier = Modifier.weight(1f), onClick = { onDecide("APPROVE") })
                AdminDecisionButton(label = "Changes", enabled = actionsEnabled && !isPending && userId.isNotBlank(), container = AmberUrgent, modifier = Modifier.weight(1f), onClick = { onDecide("CHANGES_REQUIRED") })
                AdminDecisionButton(label = "Reject", enabled = actionsEnabled && !isPending && userId.isNotBlank(), container = RedDanger, modifier = Modifier.weight(1f), onClick = { onDecide("REJECT") })
            }
            // Activation is a separate power from approving documents: `verification.review` admits a
            // worker, `user.suspend` takes a working person's alerts away. Both write an audit row that
            // now must state why, so the reason field is shared by both buttons.
            OutlinedTextField(
                value = reason,
                onValueChange = onReasonChange,
                label = { Text(stringResource(R.string.adminqueuesh_reason_label)) },
                enabled = actionsEnabled && !isPending,
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                AdminDecisionButton(
                    label = stringResource(R.string.adminqueuesh_activate),
                    enabled = actionsEnabled && !isPending && userId.isNotBlank(),
                    container = IndustrialEmerald,
                    modifier = Modifier.weight(1f),
                    onClick = { onSetActivation(true) }
                )
                AdminDecisionButton(
                    label = stringResource(R.string.adminqueuesh_suspend),
                    enabled = actionsEnabled && !isPending && userId.isNotBlank(),
                    container = RedDanger,
                    modifier = Modifier.weight(1f),
                    onClick = { onSetActivation(false) }
                )
            }
            if (isPending) Text(stringResource(R.string.adminqueuesh_submitting_decision), fontSize = 10.5.sp, color = Slate500)
        }
    }
}

@Composable
private fun AdminQueueStatusLine(label: String, value: String) {
    Surface(shape = RoundedCornerShape(10.dp), color = MaterialTheme.colorScheme.surfaceVariant, border = BorderStroke(1.dp, Slate200)) {
        Row(modifier = Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(label, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = Slate700)
            Text(text = value, fontSize = 11.5.sp, fontWeight = FontWeight.ExtraBold, color = Slate700)
        }
    }
}

@Composable
private fun AdminDecisionButton(label: String, enabled: Boolean, container: Color, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Button(onClick = onClick, enabled = enabled, modifier = modifier, shape = RoundedCornerShape(6.dp), colors = ButtonDefaults.buttonColors(containerColor = container), contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp)) {
        Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold)
    }
}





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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.db.SosIncidentEntity
import com.example.data.remote.SosQueueReadWarning
import com.example.ui.theme.IndustrialEmerald
import com.example.ui.theme.IndustrialEmeraldDark
import com.example.ui.theme.RedDanger
import com.example.ui.theme.SignalBlue
import com.example.ui.theme.Slate200
import com.example.ui.theme.Slate500
import com.example.ui.theme.Slate600
import com.example.ui.theme.Slate700
import com.example.ui.theme.Slate900
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * REM-040: the admin SOS desk — the first UI surface that can ACKNOWLEDGE an emergency.
 *
 * This closes a specific, verifiable gap rather than a vague one. Before this sheet:
 * `SkillsExchangeViewModel.acknowledgeSosIncident()` and `resolveSosIncident()` existed and were
 * called from nowhere, `adminSosQueue`/`adminSosError` had zero consumers, and no composable
 * referenced an SOS incident at all — the code's own comment read "backend foundation, no UI yet".
 * So the server could page an operator and the operator could receive that page, but there was no
 * screen on which they could act on it. An SOS that nobody can acknowledge is the same outcome as
 * one that was never dispatched.
 *
 * AUTHORIZATION IS NOT THIS FILE'S JOB, and the sheet is deliberately built that way. Acknowledging
 * and resolving both leave through the `acknowledgeSos` / `resolveSosIncident` callables, which call
 * `checkAdminCaller` and refuse anyone without the `admin` claim. The sheet is a viewer that
 * disables its actions until the *server* has confirmed the operator (`isAdminUnlocked`, which comes
 * from the `getAdminAccess` callable, never from local state). Removing this file would not weaken
 * authorization by one bit; it would only make an authorized operator unable to act.
 *
 * That paragraph was not true when it was written. Both actions were routed to
 * `SkillsExchangeRepository.acknowledgeSos` / `resolveSosIncident`, which write the local Room row
 * and stop -- nothing in the app ever invoked the callables. The sentence above described the design
 * and the code did something else, which is the failure mode this file exists to avoid: an
 * acknowledgement that the operator is told worked, that the server never received and that no
 * `admin_audit` line records. `SkillsExchangeViewModel` now calls the server first and only then
 * writes Room, so the claim and the code agree.
 *
 * Rows are merged from Room and the audited server queue. Room retains an emergency raised while the
 * device was offline; the server read makes an incident raised on another phone visible and supersedes
 * stale local lifecycle state. The server callable remains the authority for transitions and writes the
 * append-only `admin_audit` line; Room holds a replica of that decision after the server made it.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminSosDeskSheet(
    isOpen: Boolean,
    queue: List<SosIncidentEntity>,
    isLoading: Boolean,
    queueWarning: SosQueueReadWarning? = null,
    isAdminUnlocked: Boolean,
    /**
     * GAP-006: whether the server will honour `incident.read` for this operator.
     *
     * The desk's queue comes from a callable gated on `incident.read`, so an operator without it sees no
     * rows at all. The flag exists so the desk can SAY that, rather than showing an empty queue that reads
     * as "no emergencies" -- which, on an emergency desk, is the most dangerous possible ambiguity.
     */
    // GAP-006: `true` while the capability answer is still in flight, so the desk can say "checking"
    // instead of telling an operator their role withholds the list when nobody has looked yet.
    accessPending: Boolean = false,
    canReadIncidents: Boolean = false,
    /**
     * GAP-006: whether the server will honour `incident.investigate`, which the acknowledge and resolve
     * transitions need. `incident.read` and `incident.investigate` are separate grants: an auditor may see
     * the queue and must not be able to clear an incident.
     */
    canInvestigateIncidents: Boolean = false,
    error: String?,
    onUnlockOperator: () -> Unit = {},
    onRefresh: () -> Unit,
    onAcknowledge: (incidentId: String, onResult: (Boolean) -> Unit) -> Unit,
    onResolve: (incidentId: String, onResult: (Boolean) -> Unit) -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    var pendingId by remember(isOpen) { mutableStateOf<String?>(null) }
    var inlineError by remember(isOpen) { mutableStateOf<String?>(null) }
    var successNote by remember(isOpen) { mutableStateOf<String?>(null) }
    // Formatting has to happen inside the (non-composable) result lambdas, with the real job id.
    // `stringResource` is composable-only, so capture the Context and call getString there.
    val context = LocalContext.current
    val rejectedMessage = stringResource(R.string.sos_desk_rejected)

    val mayReadQueue = isAdminUnlocked && canReadIncidents && !accessPending
    val visibleQueue = if (mayReadQueue) queue else emptyList()

    LaunchedEffect(isOpen, mayReadQueue) {
        if (isOpen && mayReadQueue) {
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
            SosDeskTitle()

            if (accessPending) {
                // Before answering, say we are asking. The alternative is the `!canReadIncidents`
                // branch, which tells an operator their permissions are wrong when the truth is that the
                // check has not returned -- on an emergency desk, the worst moment to be told that.
                // Loading intentionally reports unlocked=false, so handle it before that fallback.
                SosDeskBox(stringResource(R.string.sos_desk_checking_access))
            } else if (!isAdminUnlocked) {
                SosDeskBox(stringResource(R.string.sos_desk_locked_body))
                OutlinedButton(
                    onClick = onUnlockOperator,
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(stringResource(R.string.sos_desk_unlock), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }
            } else if (!canReadIncidents) {
                // GAP-006: the queue itself is gated on `incident.read`, so this operator sees no rows.
                // A blank emergency desk reads as "nothing is happening", which is the worst possible
                // wrong answer -- say plainly that the role is what is withholding the list.
                SosDeskBox(stringResource(R.string.sos_desk_no_incident_read))
            } else if (!canInvestigateIncidents) {
                SosDeskBox(stringResource(R.string.sos_desk_no_investigate))
            } else {
                SosDeskBox(stringResource(R.string.sos_desk_trust_body))
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = when {
                        !mayReadQueue -> stringResource(R.string.sos_desk_queue_unverified_count)
                        visibleQueue.isEmpty() && (isLoading || queueWarning != null) ->
                            stringResource(R.string.sos_desk_queue_unverified_count)
                        visibleQueue.isEmpty() -> stringResource(R.string.sos_desk_none_active)
                        else -> stringResource(R.string.sos_desk_active_count, visibleQueue.size)
                    },
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Slate700
                )
                OutlinedButton(
                    onClick = {
                        inlineError = null
                        successNote = null
                        onRefresh()
                    },
                    enabled = mayReadQueue && pendingId == null,
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text(if (isLoading) stringResource(R.string.sos_desk_refreshing) else stringResource(R.string.common_refresh), fontSize = 11.5.sp)
                }
            }

            (inlineError ?: error)?.let { Text(it, fontSize = 11.5.sp, color = RedDanger) }
            if (mayReadQueue) queueWarning?.let { warning ->
                val message = when (warning) {
                    SosQueueReadWarning.SERVER_UNAVAILABLE -> R.string.sos_desk_server_unavailable
                    SosQueueReadWarning.SERVER_MAY_BE_INCOMPLETE -> R.string.sos_desk_queue_may_be_incomplete
                }
                SosDeskBox(stringResource(message))
            }
            successNote?.let {
                Text(it, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = IndustrialEmeraldDark)
            }

            if (mayReadQueue && visibleQueue.isEmpty() && !isLoading && queueWarning == null) {
                SosDeskBox(stringResource(R.string.sos_desk_empty))
            } else {
                visibleQueue.forEach { incident ->
                    SosIncidentRow(
                        incident = incident,
                        actionsEnabled = isAdminUnlocked && canInvestigateIncidents && pendingId == null &&
                            (incident.status == SosIncidentEntity.STATUS_ACTIVE ||
                                incident.status == SosIncidentEntity.STATUS_ACKNOWLEDGED),
                        isPending = pendingId == incident.id,
                        onAcknowledge = {
                            inlineError = null
                            successNote = null
                            pendingId = incident.id
                            onAcknowledge(incident.id) { ok ->
                                pendingId = null
                                if (ok) {
                                    successNote = context.getString(R.string.sos_desk_ack_ok, incident.jobId)
                                } else {
                                    inlineError = rejectedMessage
                                }
                            }
                        },
                        onResolve = {
                            inlineError = null
                            successNote = null
                            pendingId = incident.id
                            onResolve(incident.id) { ok ->
                                pendingId = null
                                if (ok) successNote = context.getString(R.string.sos_desk_resolve_ok, incident.jobId)
                                else inlineError = rejectedMessage
                            }
                        }
                    )
                }
            }

            Button(
                onClick = onDismiss,
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                shape = RoundedCornerShape(8.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Slate900)
            ) {
                Text(stringResource(R.string.common_close), fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun SosDeskTitle() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(imageVector = Icons.Outlined.WarningAmber, contentDescription = null, tint = RedDanger)
        Text(
            text = stringResource(R.string.sos_desk_title),
            fontSize = 14.sp,
            fontWeight = FontWeight.ExtraBold,
            letterSpacing = 0.5.sp,
            color = Slate900
        )
    }
}

@Composable
private fun SosDeskBox(message: String) {
    Surface(shape = RoundedCornerShape(10.dp), color = MaterialTheme.colorScheme.surfaceVariant, border = BorderStroke(1.dp, Slate200)) {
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
private fun SosIncidentRow(
    incident: SosIncidentEntity,
    actionsEnabled: Boolean,
    isPending: Boolean,
    onAcknowledge: () -> Unit,
    onResolve: () -> Unit
) {
    val acknowledged = incident.status == SosIncidentEntity.STATUS_ACKNOWLEDGED
    Surface(
        shape = RoundedCornerShape(10.dp),
        // T48: was `Color.White` with `Slate900` text above it, so this row ignored the dark theme
        // and stayed a white card. The border already carries the acknowledgement state; the fill
        // should be the theme's surface.
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, if (acknowledged) IndustrialEmerald else RedDanger)
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = incident.jobId,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = if (acknowledged) IndustrialEmerald else RedDanger
                ) {
                    Text(
                        text = incident.status,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }
            }
            Text(
                text = if (incident.district.isNotBlank()) {
                    stringResource(R.string.sos_desk_raised_in, formatTimestamp(incident.raisedAt), incident.district)
                } else {
                    stringResource(R.string.sos_desk_raised, formatTimestamp(incident.raisedAt))
                },
                fontSize = 10.5.sp,
                color = Slate500
            )
            Text(
                text = stringResource(
                    R.string.sos_desk_raiser,
                    shortUid(incident.assignedProviderUid ?: incident.postedByUid)
                ),
                fontSize = 10.5.sp,
                color = Slate500
            )
            if (acknowledged && incident.acknowledgedAt > 0) {
                Text(
                    text = stringResource(R.string.sos_desk_acknowledged_at, formatTimestamp(incident.acknowledgedAt)),
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = IndustrialEmeraldDark
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = onAcknowledge,
                    enabled = actionsEnabled,
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (isPending) stringResource(R.string.sos_desk_working) else stringResource(R.string.sos_desk_ack), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }
                Button(
                    onClick = onResolve,
                    enabled = actionsEnabled,
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                ) {
                    Text(if (isPending) stringResource(R.string.sos_desk_working) else stringResource(R.string.sos_desk_resolve), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

/**
 * Show enough to identify an incident, never enough to be a directory. Matches the masking the
 * verification queue already uses — an operator needs to confirm identity, not to collect it.
 */
private fun shortUid(uid: String?): String {
    if (uid.isNullOrBlank()) return "unknown"
    return if (uid.length <= 10) uid else uid.take(6) + "…" + uid.takeLast(4)
}

private fun formatTimestamp(millis: Long): String {
    if (millis <= 0) return "unknown time"
    return SimpleDateFormat("d MMM HH:mm", Locale.getDefault()).format(Date(millis))
}

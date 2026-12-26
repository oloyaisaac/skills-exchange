package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.weight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.SupportAgent
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.text.selection.SelectionContainer
import com.example.R
import com.example.data.remote.SupportTicketList
import com.example.data.remote.SupportTicketMutation
import com.example.data.remote.SupportTicketSummary
import com.example.data.remote.SupportTicketThread
import com.example.util.CrashSafeReporting
import kotlinx.coroutines.launch
import java.util.UUID

/** Capability-gated queue for the authorized support operators; all reads and writes still reauthorize server-side. */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun AdminSupportTicketSheet(
    isOpen: Boolean,
    canManageSupportTickets: Boolean,
    onDismiss: () -> Unit,
    loadQueue: suspend () -> Result<SupportTicketList>,
    loadThread: suspend (String) -> Result<SupportTicketThread>,
    updateTicket: suspend (reference: String, requestId: String, action: String, status: String?, message: String?) -> Result<SupportTicketMutation>,
) {
    if (!isOpen) return

    val scope = rememberCoroutineScope()
    var queue by remember(isOpen, canManageSupportTickets) { mutableStateOf(emptyList<SupportTicketSummary>()) }
    var selectedThread by remember(isOpen, canManageSupportTickets) { mutableStateOf<SupportTicketThread?>(null) }
    var loading by remember(isOpen, canManageSupportTickets) { mutableStateOf(false) }
    var sending by remember(isOpen, canManageSupportTickets) { mutableStateOf(false) }
    var reply by remember(isOpen, canManageSupportTickets) { mutableStateOf("") }
    var replyRequestId by remember(isOpen, canManageSupportTickets) { mutableStateOf(UUID.randomUUID().toString()) }
    var message by remember(isOpen, canManageSupportTickets) { mutableStateOf<String?>(null) }
    val genericError = stringResource(R.string.support_ticket_unavailable)
    val replySentMessage = stringResource(R.string.support_ticket_reply_sent)
    val statusUpdatedMessage = stringResource(R.string.support_ticket_status_updated)

    suspend fun refreshQueue() {
        if (!canManageSupportTickets) return
        loading = true
        message = null
        loadQueue().fold(
            onSuccess = { queue = it.tickets },
            onFailure = { message = CrashSafeReporting.message(it) ?: genericError },
        )
        loading = false
    }

    suspend fun reloadThread(reference: String) {
        loadThread(reference).fold(
            onSuccess = { selectedThread = it },
            onFailure = { message = CrashSafeReporting.message(it) ?: genericError },
        )
    }

    LaunchedEffect(isOpen, canManageSupportTickets) {
        if (isOpen && canManageSupportTickets) {
            refreshQueue()
        } else {
            queue = emptyList()
            selectedThread = null
            message = null
            loading = false
        }
    }

    ModalBottomSheet(onDismissRequest = { if (!sending) onDismiss() }) {
        Column(
            modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                androidx.compose.material3.Icon(Icons.Outlined.SupportAgent, contentDescription = null)
                Text(stringResource(R.string.drawer_support_ticket_queue_title), fontWeight = FontWeight.Bold, fontSize = 18.sp)
            }
            message?.let { SupportTicketNotice(it, isError = true) }

            if (!canManageSupportTickets) {
                SupportTicketNotice(stringResource(R.string.support_ticket_access_denied), isError = true)
            } else if (selectedThread == null) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(stringResource(R.string.support_ticket_queue_intro), modifier = Modifier.weight(1f), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedButton(onClick = { scope.launch { refreshQueue() } }, enabled = !loading) {
                        Text(stringResource(R.string.support_ticket_refresh))
                    }
                }
                if (loading) CircularProgressIndicator(Modifier.size(28.dp))
                if (!loading && queue.isEmpty()) Text(stringResource(R.string.support_ticket_queue_empty), color = MaterialTheme.colorScheme.onSurfaceVariant)
                queue.forEach { ticket ->
                    Surface(
                        onClick = {
                            scope.launch {
                                loading = true
                                message = null
                                reply = ""
                                replyRequestId = UUID.randomUUID().toString()
                                reloadThread(ticket.reference)
                                loading = false
                            }
                        },
                        enabled = !loading,
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(ticket.subject, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            SelectionContainer { Text(stringResource(R.string.support_ticket_reference_status, ticket.reference, supportTicketStatusLabel(ticket.status)), fontSize = 12.sp) }
                        }
                    }
                }
            } else {
                val thread = selectedThread!!
                OutlinedButton(onClick = { selectedThread = null; reply = ""; scope.launch { refreshQueue() } }, enabled = !sending) {
                    Text(stringResource(R.string.support_ticket_back_to_queue))
                }
                Text(thread.ticket.subject, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                SelectionContainer {
                    Text(
                        stringResource(R.string.support_ticket_reference_status, thread.ticket.reference, supportTicketStatusLabel(thread.ticket.status)),
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                    )
                }
                HorizontalDivider()
                thread.messages.forEach { item ->
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            if (item.authorKind == "SUPPORT") stringResource(R.string.support_ticket_support_reply)
                            else stringResource(R.string.support_ticket_customer_message),
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 12.sp,
                        )
                        Text(item.message)
                    }
                }
                if (thread.hasMoreOlderMessages) Text(stringResource(R.string.support_ticket_older_messages), fontSize = 12.sp)

                if (thread.ticket.status != "CLOSED") {
                    OutlinedTextField(
                        value = reply,
                        onValueChange = { reply = it; replyRequestId = UUID.randomUUID().toString() },
                        label = { Text(stringResource(R.string.support_ticket_reply_hint)) },
                        minLines = 2,
                        enabled = !sending,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Button(
                        onClick = {
                            scope.launch {
                                sending = true
                                message = null
                                updateTicket(thread.ticket.reference, replyRequestId, "REPLY", null, reply).fold(
                                    onSuccess = {
                                        reply = ""
                                        replyRequestId = UUID.randomUUID().toString()
                                        reloadThread(thread.ticket.reference)
                                        refreshQueue()
                                        message = replySentMessage
                                    },
                                    onFailure = { message = CrashSafeReporting.message(it) ?: genericError },
                                )
                                sending = false
                            }
                        },
                        enabled = reply.isNotBlank() && reply.trim().length <= 2_000 && !sending,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        if (sending) CircularProgressIndicator(Modifier.size(18.dp)) else Text(stringResource(R.string.support_ticket_reply))
                    }
                    SupportTicketStatusActions(
                        currentStatus = thread.ticket.status,
                        enabled = !sending,
                        onChange = { target ->
                            scope.launch {
                                sending = true
                                message = null
                                updateTicket(thread.ticket.reference, UUID.randomUUID().toString(), "SET_STATUS", target, null).fold(
                                    onSuccess = {
                                        reloadThread(thread.ticket.reference)
                                        refreshQueue()
                                        message = statusUpdatedMessage
                                    },
                                    onFailure = { message = CrashSafeReporting.message(it) ?: genericError },
                                )
                                sending = false
                            }
                        },
                    )
                } else {
                    SupportTicketNotice(stringResource(R.string.support_ticket_closed), isError = false)
                }
            }
        }
    }
}

@Composable
private fun SupportTicketStatusActions(
    currentStatus: String,
    enabled: Boolean,
    onChange: (String) -> Unit,
) {
    val targets = when (currentStatus) {
        "OPEN" -> listOf("IN_PROGRESS", "WAITING_FOR_USER", "CLOSED")
        "IN_PROGRESS" -> listOf("WAITING_FOR_USER", "CLOSED")
        "WAITING_FOR_USER" -> listOf("IN_PROGRESS", "CLOSED")
        else -> emptyList()
    }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        targets.forEach { target ->
            OutlinedButton(onClick = { onChange(target) }, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
                Text(supportTicketActionLabel(target), fontSize = 11.sp)
            }
        }
    }
}

@Composable
private fun supportTicketStatusLabel(status: String): String = when (status) {
    "OPEN" -> stringResource(R.string.support_ticket_status_open)
    "IN_PROGRESS" -> stringResource(R.string.support_ticket_status_in_progress)
    "WAITING_FOR_USER" -> stringResource(R.string.support_ticket_status_waiting)
    "CLOSED" -> stringResource(R.string.support_ticket_status_closed_label)
    else -> status
}

@Composable
private fun supportTicketActionLabel(target: String): String = when (target) {
    "IN_PROGRESS" -> stringResource(R.string.support_ticket_mark_in_progress)
    "WAITING_FOR_USER" -> stringResource(R.string.support_ticket_ask_user)
    "CLOSED" -> stringResource(R.string.support_ticket_close_action)
    else -> target
}

package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.HelpOutline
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.remote.SupportTicketList
import com.example.data.remote.SupportTicketMutation
import com.example.data.remote.SupportTicketThread
import com.example.util.CrashSafeReporting
import kotlinx.coroutines.launch
import java.util.UUID

private enum class SupportTicketCenterMode { LIST, CREATE, THREAD }

/** Customer-owned support inbox. Ticket references identify a record but never grant access to it. */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun SupportTicketCenterSheet(
    isOpen: Boolean,
    sessionKey: String?,
    onDismiss: () -> Unit,
    loadTickets: suspend () -> Result<SupportTicketList>,
    loadThread: suspend (String) -> Result<SupportTicketThread>,
    createTicket: suspend (requestId: String, subject: String, description: String) -> Result<SupportTicketMutation>,
    replyToTicket: suspend (reference: String, requestId: String, message: String) -> Result<SupportTicketMutation>,
) {
    if (!isOpen) return

    val scope = rememberCoroutineScope()
    var mode by remember(isOpen, sessionKey) { mutableStateOf(SupportTicketCenterMode.LIST) }
    var tickets by remember(isOpen, sessionKey) { mutableStateOf(emptyList<com.example.data.remote.SupportTicketSummary>()) }
    var selectedThread by remember(isOpen, sessionKey) { mutableStateOf<SupportTicketThread?>(null) }
    var loading by remember(isOpen, sessionKey) { mutableStateOf(false) }
    var sending by remember(isOpen, sessionKey) { mutableStateOf(false) }
    var subject by remember(isOpen, sessionKey) { mutableStateOf("") }
    var description by remember(isOpen, sessionKey) { mutableStateOf("") }
    var reply by remember(isOpen, sessionKey) { mutableStateOf("") }
    var requestId by remember(isOpen, sessionKey) { mutableStateOf(UUID.randomUUID().toString()) }
    var receiptReference by remember(isOpen, sessionKey) { mutableStateOf<String?>(null) }
    var error by remember(isOpen, sessionKey) { mutableStateOf<String?>(null) }

    val genericError = stringResource(R.string.support_ticket_unavailable)
    val canCreate = subject.trim().length in 5..120 && description.trim().length in 20..4_000 && !sending
    val canReply = reply.isNotBlank() && reply.trim().length <= 2_000 && !sending && selectedThread?.ticket?.status != "CLOSED"

    suspend fun refreshList() {
        if (!sessionKey.isNullOrBlank()) {
            loading = true
            error = null
            loadTickets().fold(
                onSuccess = { tickets = it.tickets },
                onFailure = { error = CrashSafeReporting.message(it) ?: genericError },
            )
            loading = false
        } else {
            tickets = emptyList()
            selectedThread = null
            mode = SupportTicketCenterMode.LIST
            error = null
        }
    }

    LaunchedEffect(isOpen, sessionKey) { refreshList() }

    ModalBottomSheet(
        onDismissRequest = { if (!sending) onDismiss() },
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                androidx.compose.material3.Icon(Icons.Outlined.HelpOutline, contentDescription = null)
                Text(stringResource(R.string.support_ticket_title), fontWeight = FontWeight.Bold, fontSize = 18.sp)
            }

            error?.let { SupportTicketNotice(it, isError = true) }
            receiptReference?.let { reference ->
                Surface(color = MaterialTheme.colorScheme.secondaryContainer, shape = RoundedCornerShape(12.dp)) {
                    Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text(stringResource(R.string.support_ticket_received), fontWeight = FontWeight.Bold)
                        SelectionContainer { Text(reference, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold) }
                    }
                }
            }

            if (sessionKey.isNullOrBlank()) {
                SupportTicketNotice(stringResource(R.string.support_ticket_sign_in_required), isError = true)
            } else when (mode) {
                SupportTicketCenterMode.LIST -> {
                    Text(stringResource(R.string.support_ticket_intro), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = {
                            mode = SupportTicketCenterMode.CREATE
                            error = null
                            receiptReference = null
                            subject = ""
                            description = ""
                            requestId = UUID.randomUUID().toString()
                        }) { Text(stringResource(R.string.support_ticket_new)) }
                        OutlinedButton(onClick = { scope.launch { refreshList() } }, enabled = !loading) {
                            Text(stringResource(R.string.support_ticket_refresh))
                        }
                    }
                    if (loading) CircularProgressIndicator(Modifier.size(28.dp))
                    if (!loading && tickets.isEmpty()) Text(stringResource(R.string.support_ticket_empty), color = MaterialTheme.colorScheme.onSurfaceVariant)
                    tickets.forEach { ticket ->
                        Surface(
                            modifier = Modifier.fillMaxWidth().clickable(enabled = !loading) {
                                scope.launch {
                                    loading = true
                                    error = null
                                    loadThread(ticket.reference).fold(
                                        onSuccess = { selectedThread = it; mode = SupportTicketCenterMode.THREAD },
                                        onFailure = { error = CrashSafeReporting.message(it) ?: genericError },
                                    )
                                    loading = false
                                }
                            },
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                        ) {
                            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(ticket.subject, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                SelectionContainer {
                                    Text(
                                        stringResource(R.string.support_ticket_reference_status, ticket.reference, supportTicketStatusLabel(ticket.status)),
                                        fontSize = 12.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }
                }
                SupportTicketCenterMode.CREATE -> {
                    OutlinedButton(onClick = { mode = SupportTicketCenterMode.LIST; error = null }, enabled = !sending) {
                        Text(stringResource(R.string.support_ticket_back))
                    }
                    Text(stringResource(R.string.support_ticket_intro), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                    OutlinedTextField(
                        value = subject,
                        onValueChange = { subject = it; requestId = UUID.randomUUID().toString() },
                        label = { Text(stringResource(R.string.support_ticket_subject)) },
                        singleLine = true,
                        enabled = !sending,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = description,
                        onValueChange = { description = it; requestId = UUID.randomUUID().toString() },
                        label = { Text(stringResource(R.string.support_ticket_description)) },
                        minLines = 4,
                        enabled = !sending,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Button(
                        onClick = {
                            scope.launch {
                                sending = true
                                error = null
                                createTicket(requestId, subject, description).fold(
                                    onSuccess = { result ->
                                        receiptReference = result.reference
                                        subject = ""
                                        description = ""
                                        requestId = UUID.randomUUID().toString()
                                        mode = SupportTicketCenterMode.LIST
                                        refreshList()
                                    },
                                    onFailure = { error = CrashSafeReporting.message(it) ?: genericError },
                                )
                                sending = false
                            }
                        },
                        enabled = canCreate,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        if (sending) CircularProgressIndicator(Modifier.size(18.dp)) else Text(stringResource(R.string.support_ticket_send))
                    }
                }
                SupportTicketCenterMode.THREAD -> {
                    val thread = selectedThread
                    OutlinedButton(onClick = { mode = SupportTicketCenterMode.LIST; selectedThread = null; reply = "" }, enabled = !sending) {
                        Text(stringResource(R.string.support_ticket_back))
                    }
                    if (thread == null) {
                        Text(stringResource(R.string.support_ticket_unavailable), color = MaterialTheme.colorScheme.error)
                    } else {
                        Text(thread.ticket.subject, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        SelectionContainer {
                            Text(
                                stringResource(R.string.support_ticket_reference_status, thread.ticket.reference, supportTicketStatusLabel(thread.ticket.status)),
                                fontFamily = FontFamily.Monospace,
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        HorizontalDivider()
                        thread.messages.forEach { message ->
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    if (message.authorKind == "SUPPORT") stringResource(R.string.support_ticket_support_reply)
                                    else stringResource(R.string.support_ticket_your_reply),
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 12.sp,
                                )
                                Text(message.message)
                            }
                            Spacer(Modifier.height(4.dp))
                        }
                        if (thread.hasMoreOlderMessages) Text(stringResource(R.string.support_ticket_older_messages), fontSize = 12.sp)
                        if (thread.ticket.status == "CLOSED") {
                            SupportTicketNotice(stringResource(R.string.support_ticket_closed), isError = false)
                        } else {
                            OutlinedTextField(
                                value = reply,
                                onValueChange = { reply = it; requestId = UUID.randomUUID().toString() },
                                label = { Text(stringResource(R.string.support_ticket_reply_hint)) },
                                minLines = 2,
                                enabled = !sending,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Button(
                                onClick = {
                                    scope.launch {
                                        sending = true
                                        error = null
                                        replyToTicket(thread.ticket.reference, requestId, reply).fold(
                                            onSuccess = {
                                                reply = ""
                                                requestId = UUID.randomUUID().toString()
                                                loadThread(thread.ticket.reference).fold(
                                                    onSuccess = { selectedThread = it },
                                                    onFailure = { error = CrashSafeReporting.message(it) ?: genericError },
                                                )
                                                refreshList()
                                            },
                                            onFailure = { error = CrashSafeReporting.message(it) ?: genericError },
                                        )
                                        sending = false
                                    }
                                },
                                enabled = canReply,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                if (sending) CircularProgressIndicator(Modifier.size(18.dp)) else Text(stringResource(R.string.support_ticket_reply))
                            }
                        }
                    }
                }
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
fun SupportTicketNotice(message: String, isError: Boolean) {
    Surface(
        color = if (isError) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.secondaryContainer,
        shape = RoundedCornerShape(10.dp),
    ) {
        Text(
            message,
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            color = if (isError) MaterialTheme.colorScheme.onErrorContainer else MaterialTheme.colorScheme.onSecondaryContainer,
            fontSize = 13.sp,
        )
    }
}

package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.R
import com.example.data.remote.PublicProviderActionState
import com.example.data.remote.PublicProviderContactMessage
import com.example.data.remote.PublicProviderContactThread
import com.example.data.remote.PublicProviderDirectoryEntry
import com.example.data.remote.PublicProviderInboxState
import com.example.data.remote.PublicProviderContactThreadState
import com.example.data.remote.PublicProviderServiceRequest
import java.text.DateFormat
import java.util.Date

@Composable
fun PublicProviderServiceRequestDialog(
    provider: PublicProviderDirectoryEntry,
    actionState: PublicProviderActionState,
    onSubmit: (serviceId: String, message: String) -> Unit,
    onDismiss: () -> Unit
) {
    val services = provider.skills.value.orEmpty().filter { provider.skills.isCurrent }
    var selectedServiceId by remember(provider.uid) { mutableStateOf(provider.mainSkill?.id ?: services.firstOrNull()?.id) }
    var serviceMenuOpen by remember { mutableStateOf(false) }
    var message by rememberSaveable(provider.uid) { mutableStateOf("") }
    val selectedService = services.firstOrNull { it.id == selectedServiceId }
    val hasSuccess = actionState.completionRef != null && !actionState.isError

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.ArrowBack, contentDescription = stringResource(R.string.public_provider_back))
                    }
                    Text(stringResource(R.string.public_provider_request_service), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                }
                Column(
                    Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(provider.name, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                    Text(stringResource(R.string.public_provider_request_targeted_disclosure), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedButton(onClick = { serviceMenuOpen = true }, enabled = services.isNotEmpty() && !actionState.isWorking) {
                        Text(selectedService?.name ?: stringResource(R.string.public_provider_services_unavailable))
                    }
                    DropdownMenu(expanded = serviceMenuOpen, onDismissRequest = { serviceMenuOpen = false }) {
                        services.forEach { skill ->
                            DropdownMenuItem(
                                text = { Text(skill.name) },
                                onClick = { selectedServiceId = skill.id; serviceMenuOpen = false }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = message,
                        onValueChange = { message = it.take(2_000) },
                        label = { Text(stringResource(R.string.public_provider_request_message_hint)) },
                        minLines = 4,
                        maxLines = 8,
                        enabled = !actionState.isWorking && !hasSuccess,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Text(stringResource(R.string.public_provider_request_privacy_note), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    actionState.message?.let {
                        Text(it, color = if (actionState.isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary, fontSize = 12.sp)
                    }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = onDismiss, modifier = Modifier.weight(1f)) {
                        Text(stringResource(R.string.public_provider_back))
                    }
                    Button(
                        onClick = { selectedServiceId?.let { onSubmit(it, message.trim()) } },
                        enabled = !actionState.isWorking && !hasSuccess && selectedServiceId != null && message.trim().isNotEmpty(),
                        modifier = Modifier.weight(1f)
                    ) {
                        if (actionState.isWorking) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                        else Text(stringResource(if (hasSuccess) R.string.public_provider_request_sent else R.string.public_provider_request_submit))
                    }
                }
            }
        }
    }
}

@Composable
fun PublicProviderFirstContactDialog(
    providerUid: String?,
    serviceRequestId: String?,
    providerName: String,
    actionState: PublicProviderActionState,
    onSubmit: (providerUid: String?, serviceRequestId: String?, message: String) -> Unit,
    onDismiss: () -> Unit
) {
    var message by rememberSaveable(providerUid, serviceRequestId) { mutableStateOf("") }
    val success = actionState.completionRef != null && !actionState.isError
    LaunchedEffect(actionState.completionRef) {
        if (success) onDismiss()
    }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.ArrowBack, contentDescription = stringResource(R.string.public_provider_back))
                    }
                    Text(stringResource(R.string.public_provider_contact_new_title, providerName), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                }
                Spacer(Modifier.height(14.dp))
                OutlinedTextField(
                    value = message,
                    onValueChange = { message = it.take(1_500) },
                    label = { Text(stringResource(R.string.public_provider_contact_message_hint)) },
                    minLines = 5,
                    maxLines = 10,
                    enabled = !actionState.isWorking && !success,
                    modifier = Modifier.fillMaxWidth().weight(1f)
                )
                Text(stringResource(R.string.public_provider_contact_privacy_note), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(vertical = 10.dp))
                actionState.message?.let {
                    Text(it, color = if (actionState.isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary, fontSize = 12.sp)
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = onDismiss, modifier = Modifier.weight(1f)) {
                        Text(stringResource(R.string.public_provider_back))
                    }
                    Button(
                        onClick = { onSubmit(providerUid, serviceRequestId, message.trim()) },
                        enabled = !actionState.isWorking && !success && message.trim().isNotEmpty(),
                        modifier = Modifier.weight(1f)
                    ) {
                        if (actionState.isWorking) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                        else Text(stringResource(R.string.public_provider_contact_send))
                    }
                }
            }
        }
    }
}

@Composable
fun PublicProviderInboxDialog(
    state: PublicProviderInboxState,
    actionState: PublicProviderActionState,
    onRefresh: () -> Unit,
    onOpenThread: (String) -> Unit,
    onMessageRequest: (PublicProviderServiceRequest) -> Unit,
    onRespondToRequest: (requestId: String, status: String) -> Unit,
    onDismiss: () -> Unit
) {
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(horizontal = 14.dp, vertical = 8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.ArrowBack, contentDescription = stringResource(R.string.public_provider_back))
                    }
                    Text(stringResource(R.string.public_provider_inbox_title), fontWeight = FontWeight.Bold, fontSize = 18.sp, modifier = Modifier.weight(1f))
                    IconButton(onClick = onRefresh, enabled = !state.isLoading) {
                        if (state.isLoading) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        else Icon(Icons.Default.Refresh, contentDescription = stringResource(R.string.public_provider_inbox_refresh))
                    }
                }
                state.errorMessage?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 11.sp, modifier = Modifier.padding(8.dp)) }
                actionState.message?.let {
                    Text(it, color = if (actionState.isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary, fontSize = 11.sp, modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp))
                }
                LazyColumn(
                    Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    item { Text(stringResource(R.string.public_provider_inbox_requests), fontWeight = FontWeight.Bold, fontSize = 15.sp, modifier = Modifier.padding(top = 6.dp)) }
                    if (state.requests.isEmpty()) {
                        item { Text(stringResource(R.string.public_provider_inbox_empty_requests), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp) }
                    } else {
                        items(state.requests, key = { "request-${it.requestId}" }) { request ->
                            ProviderServiceRequestCard(request, actionState, onMessageRequest, onRespondToRequest)
                        }
                    }
                    item { Text(stringResource(R.string.public_provider_inbox_conversations), fontWeight = FontWeight.Bold, fontSize = 15.sp, modifier = Modifier.padding(top = 12.dp)) }
                    if (state.threads.isEmpty()) {
                        item { Text(stringResource(R.string.public_provider_inbox_empty_threads), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp) }
                    } else {
                        items(state.threads, key = { "thread-${it.threadId}" }) { thread ->
                            ProviderContactThreadCard(thread, onClick = { onOpenThread(thread.threadId) })
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ProviderServiceRequestCard(
    request: PublicProviderServiceRequest,
    actionState: PublicProviderActionState,
    onMessage: (PublicProviderServiceRequest) -> Unit,
    onRespond: (requestId: String, status: String) -> Unit
) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(request.serviceName, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, modifier = Modifier.weight(1f))
                Text(requestStatusLabel(request.status), fontSize = 10.sp, color = MaterialTheme.colorScheme.primary)
            }
            Text(request.message, fontSize = 12.sp)
            Text(DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(request.createdAtMillis)), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (request.viewerRole == "PROVIDER" && request.status == "OPEN") {
                    OutlinedButton(onClick = { onRespond(request.requestId, "ACKNOWLEDGED") }, enabled = !actionState.isWorking) {
                        Text(stringResource(R.string.public_provider_request_acknowledge), fontSize = 10.sp)
                    }
                    OutlinedButton(onClick = { onRespond(request.requestId, "DECLINED") }, enabled = !actionState.isWorking) {
                        Text(stringResource(R.string.public_provider_request_decline), fontSize = 10.sp)
                    }
                }
                TextButton(onClick = { onMessage(request) }, enabled = !actionState.isWorking) {
                    Text(stringResource(
                        if (request.viewerRole == "PROVIDER") R.string.public_provider_request_message_customer
                        else R.string.public_provider_request_message_provider
                    ), fontSize = 10.sp)
                }
            }
        }
    }
}

@Composable
private fun ProviderContactThreadCard(thread: PublicProviderContactThread, onClick: () -> Unit) {
    Card(onClick = onClick, colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                if (thread.viewerRole == "REQUESTER") thread.providerDisplayName else stringResource(R.string.public_provider_request_inbox_title),
                fontWeight = FontWeight.SemiBold,
                fontSize = 13.sp
            )
            Text(thread.lastMessagePreview, maxLines = 2, overflow = TextOverflow.Ellipsis, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
fun PublicProviderContactConversationDialog(
    threadState: PublicProviderContactThreadState,
    viewerUid: String?,
    actionState: PublicProviderActionState,
    onSend: (threadId: String, message: String) -> Unit,
    onDismiss: () -> Unit
) {
    val threadId = threadState.threadId ?: return
    var message by rememberSaveable(threadId) { mutableStateOf("") }
    var sendPending by remember { mutableStateOf(false) }
    var sendStarted by remember { mutableStateOf(false) }
    LaunchedEffect(actionState.isWorking, actionState.isError, actionState.message) {
        if (sendPending && actionState.isWorking) sendStarted = true
        else if (sendPending && sendStarted && !actionState.isWorking) {
            if (!actionState.isError) message = ""
            sendPending = false
            sendStarted = false
        }
    }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(horizontal = 12.dp, vertical = 8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onDismiss) { Icon(Icons.Default.ArrowBack, contentDescription = stringResource(R.string.public_provider_back)) }
                    Text(stringResource(R.string.public_provider_contact_thread_title), fontWeight = FontWeight.Bold, fontSize = 17.sp)
                }
                if (threadState.isLoading && threadState.messages.isEmpty()) {
                    Column(Modifier.fillMaxSize().weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                        CircularProgressIndicator()
                    }
                } else if (threadState.messages.isEmpty()) {
                    Text(stringResource(R.string.public_provider_contact_thread_empty), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp, modifier = Modifier.weight(1f).padding(12.dp))
                } else {
                    LazyColumn(
                        Modifier.fillMaxWidth().weight(1f),
                        contentPadding = PaddingValues(vertical = 8.dp),
                        verticalArrangement = Arrangement.spacedBy(7.dp)
                    ) {
                        items(threadState.messages, key = { it.messageId }) { row ->
                            ContactMessageBubble(row, isSelf = row.authorUid == viewerUid)
                        }
                    }
                }
                actionState.message?.let {
                    Text(it, color = if (actionState.isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary, fontSize = 10.sp, modifier = Modifier.padding(4.dp))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                    OutlinedTextField(
                        value = message,
                        onValueChange = { message = it.take(1_500) },
                        label = { Text(stringResource(R.string.public_provider_contact_message_hint)) },
                        maxLines = 4,
                        enabled = !actionState.isWorking,
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = {
                            sendPending = true
                            sendStarted = false
                            onSend(threadId, message.trim())
                        },
                        enabled = !actionState.isWorking && message.trim().isNotEmpty()
                    ) {
                        if (actionState.isWorking) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                        else Text(stringResource(R.string.public_provider_contact_send), fontSize = 10.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun ContactMessageBubble(message: PublicProviderContactMessage, isSelf: Boolean) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (isSelf) Arrangement.End else Arrangement.Start) {
        Card(
            modifier = Modifier.fillMaxWidth(0.88f),
            shape = RoundedCornerShape(12.dp),
            colors = CardDefaults.cardColors(
                containerColor = if (isSelf) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant
            )
        ) {
            Column(Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    stringResource(if (isSelf) R.string.public_provider_contact_you else R.string.public_provider_contact_other),
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 10.sp
                )
                Text(message.body, fontSize = 12.sp)
                Text(DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(message.createdAtMillis)), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun requestStatusLabel(status: String): String = when (status) {
    "ACKNOWLEDGED" -> stringResource(R.string.public_provider_request_status_acknowledged)
    "DECLINED" -> stringResource(R.string.public_provider_request_status_declined)
    "WITHDRAWN" -> stringResource(R.string.public_provider_request_status_withdrawn)
    else -> stringResource(R.string.public_provider_request_status_open)
}

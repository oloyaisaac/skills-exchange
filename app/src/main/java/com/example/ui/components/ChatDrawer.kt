package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Send
import androidx.compose.material3.*
import androidx.compose.runtime.*
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import com.example.R
import com.example.data.db.ChatMessageEntity
import com.example.data.remote.ReportCategories
import com.example.data.db.JobPostEntity
import com.example.ui.theme.*
import androidx.compose.material3.MaterialTheme

// Phone number masking helper
fun maskPhoneNumbersInChat(text: String): String {
    val phoneRegex = Regex("""(\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}""")
    return if (phoneRegex.containsMatchIn(text) && text.length >= 7) {
        phoneRegex.replace(text, "[🛡️ PHONE MASKED - USE IN-APP CHAT]")
    } else {
        text
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatDrawer(
    job: JobPostEntity,
    messages: List<ChatMessageEntity>,
    onSendMessage: suspend (String) -> Boolean,
    onDismiss: () -> Unit,
    /**
     * REM-128: report the message with this id. Defaulted to a no-op so the sheet stays usable in
     * previews and in any host that has not wired moderation yet; a reporter who cannot report still
     * sees the conversation, which is the safe direction to fail.
     */
    onReportMessage: (messageId: String, reason: String) -> Unit = { _, _ -> },
    /**
     * The report form's state, supplied by the host.
     *
     * These are parameters rather than local `remember` on purpose: the in-flight flag has to survive
     * the sheet being recreated, and the outcome has to outlive a recomposition of the drawer, or a
     * report in flight would show its button re-enabled and invite the duplicate the view model is
     * there to prevent.
     */
    messageReportIsFiling: Boolean = false,
    messageReportOutcome: String? = null,
    messageReportIsError: Boolean = false,
    onDismissMessageReportOutcome: () -> Unit = {},
    historyLoading: Boolean = false,
    historyHasMore: Boolean = false,
    historyPageFailed: Boolean = false,
    historyReadFailed: Boolean = false,
    historyFromCache: Boolean = false,
    onLoadOlder: () -> Unit = {},
    onRetryHistory: () -> Unit = {},
    onLoadDraft: suspend () -> String = { "" },
    onSaveDraft: suspend (String) -> Unit = {},
    /** Read-only local recovery view; loading never triggers an automatic send. */
    onLoadPendingMessages: suspend () -> List<com.example.data.remote.ChatSendRequest> = { emptyList() },
    /** Must retry the listed immutable request, not create a new message ID. */
    onRetryPendingMessage: suspend (com.example.data.remote.ChatSendRequest) -> Boolean = { false }
) {
    // Which message is being reported, if any. Held here rather than in the screen because it is
    // scoped to THIS conversation: closing the drawer must not leave a report sheet open over the
    // next job's chat.
    var reportingMessageId by remember(job.id) { mutableStateOf<String?>(null) }
    // The chosen reason, scoped to this conversation like the target above. The host does not need
    // to know it until the moment of submission, so it is not lifted into the screen: lifting it
    // would put a per-drawer form field in application-wide state.
    var selectedReason by remember(job.id) { mutableStateOf(ReportCategories.HARASSMENT) }
    var inputText by remember(job.id) { mutableStateOf("") }
    var isSending by remember(job.id) { mutableStateOf(false) }
    var retryingMessageId by remember(job.id) { mutableStateOf<String?>(null) }
    var deliveryUnconfirmed by remember(job.id) { mutableStateOf(false) }
    var draftReady by remember(job.id) { mutableStateOf(false) }
    var draftFailed by remember(job.id) { mutableStateOf(false) }
    var draftSaving by remember(job.id) { mutableStateOf(false) }
    var draftReadAttempt by remember(job.id) { mutableStateOf(0) }
    var pendingMessages by remember(job.id) { mutableStateOf(emptyList<com.example.data.remote.ChatSendRequest>()) }
    var pendingReadReady by remember(job.id) { mutableStateOf(false) }
    var pendingReadFailed by remember(job.id) { mutableStateOf(false) }
    var pendingReadAttempt by remember(job.id) { mutableStateOf(0) }
    LaunchedEffect(job.id, draftReadAttempt) {
        try {
            inputText = onLoadDraft()
            draftReady = true
            draftFailed = false
        } catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled
        } catch (_: Exception) { draftFailed = true }
    }
    suspend fun refreshPendingMessages() {
        try {
            pendingMessages = onLoadPendingMessages()
            pendingReadReady = true
            pendingReadFailed = false
        } catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled
        } catch (_: Exception) {
            pendingReadReady = false
            pendingReadFailed = true
        }
    }
    LaunchedEffect(job.id, pendingReadAttempt) {
        pendingReadReady = false
        refreshPendingMessages()
    }
    LaunchedEffect(inputText, draftReady, isSending, retryingMessageId) {
        if (draftReady && !isSending && retryingMessageId == null) {
            draftSaving = true
            try {
                onSaveDraft(inputText)
                draftFailed = false
            } catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled
            } catch (_: Exception) { draftFailed = true
            } finally { draftSaving = false }
        }
    }
    val sendScope = rememberCoroutineScope()
    fun sendDraft() {
        if (isSending || retryingMessageId != null || !draftReady || !pendingReadReady || inputText.isBlank() ||
            pendingMessages.any { it.text == inputText }) return
        val submitted = inputText
        isSending = true
        deliveryUnconfirmed = false
        sendScope.launch {
            try {
                // Flush the exact text before transport; acknowledgement removes it atomically with its intent.
                try {
                    onSaveDraft(submitted)
                    draftFailed = false
                } catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled
                } catch (_: Exception) { draftFailed = true; return@launch }
                if (onSendMessage(submitted)) {
                    if (inputText == submitted) inputText = ""
                    refreshPendingMessages()
                    deliveryUnconfirmed = pendingMessages.isNotEmpty()
                } else {
                    deliveryUnconfirmed = true
                    refreshPendingMessages()
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                deliveryUnconfirmed = true
                refreshPendingMessages()
            } finally {
                isSending = false
            }
        }
    }
    fun retryPendingMessage(request: com.example.data.remote.ChatSendRequest) {
        if (!pendingReadReady || isSending || retryingMessageId != null) return
        retryingMessageId = request.messageId
        sendScope.launch {
            try {
                if (onRetryPendingMessage(request)) {
                    pendingMessages = pendingMessages.filterNot { it == request }
                    if (inputText == request.text) inputText = ""
                    refreshPendingMessages()
                    deliveryUnconfirmed = pendingMessages.isNotEmpty()
                } else {
                    deliveryUnconfirmed = true
                    refreshPendingMessages()
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                deliveryUnconfirmed = true
            } finally {
                retryingMessageId = null
            }
        }
    }
    val containsPhoneAttempt = remember(inputText) {
        Regex("""\+?\d{7,13}""").containsMatchIn(inputText.replace(" ", "").replace("-", ""))
    }

    val quickActionChips = listOf(
        "📍 I've arrived on site",
        "📋 Sending updated quote",
        "📸 Can you send a photo?",
        "✅ Job completed & verified"
    )

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.6f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.85f)
                .padding(horizontal = 16.dp)
                .padding(bottom = 16.dp)
        ) {
            // Chat Drawer Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = stringResource(R.string.chatdrawer_direct_neighbor_chat),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 1.sp,
                        color = SignalBlue
                    )
                    Text(
                        text = job.title,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900,
                        // T47 / OBS-002: a job title clipped with no ellipsis reads as a broken
                        // string rather than a shortened one.
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Surface(
                    shape = RoundedCornerShape(4.dp),
                    color = Slate100,
                    border = androidx.compose.foundation.BorderStroke(1.dp, Slate200)
                ) {
                    Text(
                        text = job.status,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate800,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }

            if (!draftReady || draftSaving || draftFailed) {
                Text(stringResource(if (draftFailed) R.string.chat_draft_failed else R.string.chat_draft_saving))
                if (draftFailed) TextButton(onClick = { if (!draftReady) draftReadAttempt++ else {
                    sendScope.launch {
                        try { onSaveDraft(inputText); draftFailed = false
                        } catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled
                        } catch (_: Exception) { draftFailed = true }
                    }
                } }) { Text(stringResource(R.string.chat_retry_refresh)) }
            }
            if (!pendingReadReady || pendingReadFailed) {
                Text(stringResource(if (pendingReadFailed) R.string.chat_pending_recovery_failed else R.string.chat_pending_recovery_loading))
                if (pendingReadFailed) TextButton(onClick = { pendingReadAttempt++ }) {
                    Text(stringResource(R.string.chat_pending_recovery_retry_read))
                }
            }
            pendingMessages.firstOrNull()?.let { uncertain ->
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = Color(0xFFFFFBEB),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFCD34D)),
                    modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.chat_pending_recovery_title),
                            fontWeight = FontWeight.Bold,
                            color = Slate900
                        )
                        Text(
                            text = stringResource(R.string.chat_pending_recovery_count, pendingMessages.size),
                            fontSize = 11.sp,
                            color = Slate700
                        )
                        Text(
                            text = stringResource(R.string.chat_pending_recovery_explanation),
                            fontSize = 11.sp,
                            color = Slate700
                        )
                        Text(
                            text = maskPhoneNumbersInChat(uncertain.text),
                            maxLines = 3,
                            overflow = TextOverflow.Ellipsis,
                            fontSize = 12.sp,
                            color = Slate800
                        )
                        Button(
                            onClick = { retryPendingMessage(uncertain) },
                            enabled = pendingReadReady && !isSending && retryingMessageId == null
                        ) {
                            Text(stringResource(
                                if (retryingMessageId == uncertain.messageId) R.string.chat_retrying_same_message
                                else R.string.chat_retry_same_message
                            ))
                        }
                    }
                }
            }
            // Safety & Anti-Disintermediation Guardrail Banner
            Surface(
                shape = RoundedCornerShape(6.dp),
                color = Color(0xFFEFF6FF),
                border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBFDBFE)),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp)
            ) {
                Row(
                    modifier = Modifier.padding(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(text = "🛡️", fontSize = 14.sp)
                    Text(
                        text = stringResource(R.string.chatdrawer_safety_firewall_keep_contacts_on_app),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Medium,
                        color = Color(0xFF1E40AF)
                    )
                }
            }

            HorizontalDivider(thickness = 1.dp, color = Slate200)

            if (historyReadFailed || historyFromCache) {
                Text(
                    text = stringResource(if (historyReadFailed) R.string.chat_read_failed else R.string.chat_cached_history),
                    color = MaterialTheme.colorScheme.error,
                    fontSize = 12.sp
                )
                TextButton(onClick = onRetryHistory) {
                    Text(stringResource(R.string.chat_retry_refresh))
                }
            }

            // Message Stream
            LazyColumn(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                item(key = "history_controls") {
                    Column {
                        if (historyPageFailed) {
                            Text(
                                text = stringResource(R.string.chat_older_failed),
                                color = MaterialTheme.colorScheme.error,
                                fontSize = 12.sp
                            )
                        }
                        if (historyHasMore) {
                            TextButton(onClick = onLoadOlder, enabled = !historyLoading) {
                                Text(stringResource(if (historyLoading) R.string.chat_loading_older else R.string.chat_load_older))
                            }
                        }
                    }
                }
                items(messages, key = { "message:${it.id}" }) { msg ->
                    if (msg.isSystemNotification) {
                        // System notification pill
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Slate100,
                                border = androidx.compose.foundation.BorderStroke(1.dp, Slate200)
                            ) {
                                Column(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                    verticalArrangement = Arrangement.spacedBy(3.dp)
                                ) {
                                    Text(
                                        text = stringResource(R.string.chatdrawer_msg_message),
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Slate600
                                    )
                                    Text(
                                        text = maskPhoneNumbersInChat(msg.message),
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = Slate700
                                    )
                                }
                            }
                        }
                    } else {
                        val isUser = msg.isFromUser
                        val filteredText = maskPhoneNumbersInChat(msg.message)

                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalAlignment = if (isUser) Alignment.End else Alignment.Start
                        ) {
                            Text(
                                // AUDIT-R39: the name is now resolved from the author's profile
                                // and can legitimately be absent (a legacy message, or an author
                                // with no local profile). Rendering the template anyway would put a
                                // leading "• 14:32" under a nameless bubble, so the separator is
                                // part of the conditional rather than the template.
                                text = if (msg.senderName.isBlank()) {
                                    msg.timestampText
                                } else {
                                    "${msg.senderName} • ${msg.timestampText}"
                                },
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Slate500,
                                modifier = Modifier.padding(bottom = 2.dp)
                            )

                            Surface(
                                shape = RoundedCornerShape(
                                    topStart = 8.dp,
                                    topEnd = 8.dp,
                                    bottomStart = if (isUser) 8.dp else 0.dp,
                                    bottomEnd = if (isUser) 0.dp else 8.dp
                                ),
                                color = if (isUser) SignalBlue else Slate100,
                                border = androidx.compose.foundation.BorderStroke(
                                    1.dp,
                                    if (isUser) SignalBlueDark else Slate300
                                )
                            ) {
                                Text(
                                    text = filteredText,
                                    fontSize = 13.sp,
                                    color = if (isUser) Color.White else Slate900,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                                )
                            }

                            // REM-128: reporting your own message is pointless -- the server
                            // refuses it, because a report whose evidence you wrote yourself is not
                            // evidence -- so the affordance is only offered on the other party's
                            // messages. Offering it and then refusing it would teach the user that
                            // the feature is broken.
                            if (!isUser && !msg.isSystemNotification) {
                                Text(
                                    text = stringResource(R.string.message_report_action),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Slate500,
                                    modifier = Modifier
                                        .padding(top = 2.dp)
                                        .clickable { reportingMessageId = msg.id }
                                )
                            }
                        }
                    }
                }
            }

            // Phone number warning indicator if typing digits
            if (containsPhoneAttempt) {
                Surface(
                    shape = RoundedCornerShape(4.dp),
                    color = AmberUrgentLight,
                    border = androidx.compose.foundation.BorderStroke(1.dp, AmberUrgent),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 4.dp)
                ) {
                    Text(
                        text = stringResource(R.string.chatdrawer_direct_phone_numbers_are_masked_to),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = AmberUrgent,
                        modifier = Modifier.padding(6.dp)
                    )
                }
            }

            // Quick Action Chips
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                quickActionChips.forEach { action ->
                    Surface(
                        onClick = {
                            inputText = action
                            sendDraft()
                        },
                        enabled = draftReady && pendingReadReady && !isSending && retryingMessageId == null && inputText.isBlank() &&
                            pendingMessages.none { it.text == action },
                        shape = RoundedCornerShape(16.dp),
                        color = Slate100,
                        border = androidx.compose.foundation.BorderStroke(1.dp, Slate300)
                    ) {
                        Text(
                            text = action,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Slate800,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                        )
                    }
                }
            }

            if (deliveryUnconfirmed) {
                Text(
                    text = stringResource(R.string.chat_delivery_unconfirmed),
                    color = MaterialTheme.colorScheme.error,
                    fontSize = 12.sp
                )
            }

            // Input Row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = inputText,
                    onValueChange = { inputText = it },
                    enabled = draftReady && pendingReadReady && !isSending && retryingMessageId == null,
                    placeholder = { Text(stringResource(R.string.chatdrawer_type_message_or_response), fontSize = 13.sp, color = Slate500) },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(6.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = SignalBlue,
                        unfocusedBorderColor = Slate300
                    ),
                    singleLine = true
                )

                IconButton(
                    onClick = { sendDraft() },
                    enabled = !isSending && retryingMessageId == null && pendingReadReady && inputText.isNotBlank() && draftReady &&
                        pendingMessages.none { it.text == inputText },
                    modifier = Modifier
                        .size(52.dp)
                        .background(SignalBlue, RoundedCornerShape(8.dp))
                ) {
                    if (isSending) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            color = Color.White,
                            strokeWidth = 2.dp
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Default.Send,
                            contentDescription = "Send",
                            tint = Color.White,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }
            }
        }
    }

    // REM-128: the report sheet for the message that was tapped.
    //
    // Mounted as a sibling of this drawer's own ModalBottomSheet rather than nested inside it: the
    // drawer occupies the bottom of the screen, and a second sheet drawn inside it would size itself
    // against the drawer's remaining height. The caller supplies the outcome text and the in-flight
    // flag, because both live in the view model and a sheet that owned its own copy would lose the
    // pending state on any recomposition.
    val reportTarget = reportingMessageId?.let { id -> messages.firstOrNull { it.id == id } }
    if (reportTarget != null) {
        MessageReportSheet(
            messagePreview = maskPhoneNumbersInChat(reportTarget.message),
            selectedCategory = selectedReason,
            isFiling = messageReportIsFiling,
            outcome = messageReportOutcome,
            isError = messageReportIsError,
            onCategoryChange = { selectedReason = it },
            onSubmit = {
                onReportMessage(reportTarget.id, selectedReason)
            },
            onDismissOutcome = onDismissMessageReportOutcome,
            onDismiss = {
                reportingMessageId = null
                onDismissMessageReportOutcome()
            }
        )
    }
}

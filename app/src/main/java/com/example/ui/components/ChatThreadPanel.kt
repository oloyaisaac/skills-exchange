package com.example.ui.components

import androidx.compose.runtime.*
import com.example.data.db.ChatMessageEntity
import com.example.data.db.JobPostEntity
import com.example.data.remote.ChatHistoryCursor
import com.example.data.remote.ChatHistoryItem
import com.example.data.remote.ChatHistoryPage
import com.example.data.remote.ChatHistoryRead
import com.example.data.remote.ChatSendRequest
import com.example.data.remote.mergeChatHistory
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** One viewer/conversation owns its loaded history, paging cursor, draft and cancellation scope. */
@Composable
fun ChatThreadPanel(
    job: JobPostEntity,
    viewerUid: String?,
    live: ChatHistoryRead<ChatHistoryItem<ChatMessageEntity>>,
    onRetryLive: () -> Unit,
    onLoadOlder: suspend (ChatHistoryCursor?) -> ChatHistoryPage<ChatHistoryItem<ChatMessageEntity>>,
    onSendMessage: suspend (String) -> Boolean,
    onLoadDraft: suspend () -> String,
    onSaveDraft: suspend (String) -> Unit,
    onLoadPendingMessages: suspend () -> List<ChatSendRequest>,
    onRetryPendingMessage: suspend (ChatSendRequest) -> Boolean,
    onDismiss: () -> Unit,
    onReportMessage: (ChatMessageEntity, String) -> Unit,
    messageReportIsFiling: Boolean,
    messageReportOutcome: String?,
    messageReportIsError: Boolean,
    onDismissMessageReportOutcome: () -> Unit
) {
    key(job.id, viewerUid) {
        var history by remember { mutableStateOf(emptyList<ChatHistoryItem<ChatMessageEntity>>()) }
        var loadingOlder by remember { mutableStateOf(false) }
        var hasMore by remember { mutableStateOf(true) }
        var pageFailed by remember { mutableStateOf(false) }
        val scope = rememberCoroutineScope()
        LaunchedEffect(live.items) {
            history = mergeChatHistory(history, live.items)
        }
        ChatDrawer(
            job = job,
            messages = history.map { it.value },
            onSendMessage = onSendMessage,
            onLoadDraft = onLoadDraft,
            onSaveDraft = onSaveDraft,
            onLoadPendingMessages = onLoadPendingMessages,
            onRetryPendingMessage = onRetryPendingMessage,
            onDismiss = onDismiss,
            onReportMessage = { id, reason ->
                // Resolve from ALL displayed pages, not just the newest live tail.
                history.firstOrNull { it.id == id }?.let { onReportMessage(it.value, reason) }
            },
            historyLoading = loadingOlder,
            historyHasMore = hasMore,
            historyPageFailed = pageFailed,
            historyReadFailed = live.failed,
            historyFromCache = live.fromCache,
            onRetryHistory = onRetryLive,
            onLoadOlder = {
                if (!loadingOlder && hasMore) {
                    loadingOlder = true
                    pageFailed = false
                    val cursor = history.firstOrNull()?.let { ChatHistoryCursor(it.id, it.timestamp) }
                    scope.launch {
                        try {
                            val page = onLoadOlder(cursor)
                            history = mergeChatHistory(history, page.items)
                            hasMore = page.hasMore
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (_: Exception) {
                            // Retain cursor/history and allow a real retry. Failure is not EOF.
                            pageFailed = true
                        } finally {
                            loadingOlder = false
                        }
                    }
                }
            },
            messageReportIsFiling = messageReportIsFiling,
            messageReportOutcome = messageReportOutcome,
            messageReportIsError = messageReportIsError,
            onDismissMessageReportOutcome = onDismissMessageReportOutcome
        )
    }
}

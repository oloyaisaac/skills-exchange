package com.example.data.remote

import java.io.File
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * AUDIT-R39: a chat message carried the sender's point of view to the receiver.
 *
 * `sendChatMessage` wrote two fields that only make sense to one of the two people in the thread:
 *
 *   - `senderName`, which the ViewModel set to the literal string `"You (<district>)"`, and
 *   - `isFromUser`, which was always `true`.
 *
 * `ChatDrawer` renders `"${msg.senderName} • ${msg.timestampText}"` and aligns the bubble by
 * `isFromUser`. Both fields were read back verbatim, so the party who did NOT write the message saw
 * every bubble -- theirs and the other party's alike -- labelled "You" and pushed to their own right
 * edge. Nothing in the thread told them which side was which.
 *
 * A stored message has an *author*, not a point of view. These assertions pin that: the write path
 * stores only the author, and the read path derives the perspective per reader.
 */
class ChatPerspectiveContractTest {

    /**
     * Locate a source file regardless of the test worker's working directory.
     *
     * Gradle runs unit tests with the module directory (`app/`) as the working directory, not the
     * repository root, and a test cannot assume that away. Walk upward to the directory holding
     * `settings.gradle.kts` — the same helper `DoorstepPinAndScopeTest` already uses in this repo,
     * so there is one answer to this question rather than two. The first version of this method
     * tried three fixed relative bases and failed in CI for exactly this reason.
     */
    private fun repoRoot(): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (dir != null) {
            if (File(dir, "settings.gradle.kts").exists()) return dir
            dir = dir.parentFile
        }
        throw AssertionError(
            "could not find the repository root from ${System.getProperty("user.dir")}"
        )
    }

    private fun repoFile(relative: String): String {
        val file = File(repoRoot(), relative)
        if (!file.exists()) throw AssertionError("could not locate $relative under ${repoRoot()}")
        return file.readText()
    }

    private val sources = "app/src/main/java/com/example"
    private val repository = repoFile("$sources/data/repository/SkillsExchangeRepository.kt")
    private val service = repoFile("$sources/data/remote/FirebaseService.kt")
    private val viewModel = repoFile("$sources/ui/viewmodel/SkillsExchangeViewModel.kt")

    /** The braces of the function named `name`, so assertions cannot match a neighbour. */
    private fun functionBody(source: String, signatureFragment: String): String {
        val start = source.indexOf(signatureFragment)
        require(start >= 0) { "could not find $signatureFragment" }
        val open = source.indexOf('{', start)
        require(open >= 0) { "no body for $signatureFragment" }
        var depth = 0
        var index = open
        while (index < source.length) {
            when (source[index]) {
                '{' -> depth += 1
                '}' -> {
                    depth -= 1
                    if (depth == 0) return source.substring(open, index + 1)
                }
            }
            index += 1
        }
        throw AssertionError("unbalanced braces in $signatureFragment")
    }

    @Test
    fun `the wire write no longer carries a perspective`() {
        val body = functionBody(service, "suspend fun sendChatMessage(")
        // Only the fix removes these. `"isFromUser" to` is the exact map key; the field name also
        // appears in the comment above it, so assert on the map entry rather than the word.
        assertFalse(
            "the Firestore write must not store the sender's isFromUser",
            body.contains("\"isFromUser\" to")
        )
        assertFalse(
            "the Firestore write must not store the sender's own \"You (...)\" label",
            body.contains("\"senderName\" to")
        )
        assertTrue(
            "the wire write must still carry the authoritative author",
            body.contains("\"senderId\" to senderId")
        )
    }

    @Test
    fun `the view model stops passing a display label and a perspective`() {
        assertFalse(
            "the sender must not dictate how the reader sees the bubble",
            viewModel.contains("senderName = \"You (")
        )
        assertFalse(
            "the sender must not dictate which side the bubble is on",
            viewModel.contains("isFromUser = true,")
        )
    }

    @Test
    fun `the reader decides both fields from the author uid`() {
        val body = functionBody(repository, "private suspend fun mapChatHistory(")
        // The fix compares the author against the READER's own uid; nothing before it did.
        assertTrue(
            "isFromUser must be derived by comparing the author to the reader",
            body.contains("senderId == readerUid") || body.contains("senderId == readerUid")
        )
        assertTrue(
            "the reader's uid must come from the single authoritative resolver",
            body.contains("resolveAuthoritativeUid(")
        )
        // Reciting the stored values is the bug; the fix must not read them back.
        assertFalse(
            "isFromUser must not be read back from the document",
            body.contains("msg[\"isFromUser\"]")
        )
        assertFalse(
            "senderName must not be read back from the document",
            body.contains("msg[\"senderName\"]")
        )
    }

    @Test
    fun `a send awaits server acknowledgement and cannot insert a local success`() {
        val start = repository.indexOf("private val chatSender =")
        val end = repository.indexOf("fun isMessageAuthoredByCurrentUser", start)
        assertTrue(start >= 0 && end > start)
        val sendPath = repository.substring(start, end)
        assertTrue(sendPath.contains("resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)"))
        assertTrue(sendPath.contains("firebaseService.sendChatMessage(request)"))
        assertTrue(sendPath.contains("chatSender.send(jobId, text)"))
        assertTrue(sendPath.contains("store = RoomChatIntentStore(db)"))
        assertFalse(sendPath.contains("insertMessage("))
        val body = functionBody(service, "suspend fun sendChatMessage(")
        assertTrue(body.contains("val db = firestore ?: return false"))
        assertTrue(body.contains(".document(request.messageId)"))
        assertTrue(body.contains("db.runTransaction"))
        assertTrue(body.contains("transaction.get(ref)"))
        assertTrue(body.contains("existing.get(field) == value"))
        assertFalse(body.contains(".add("))
        assertFalse(body.contains("transaction.update("))
    }

    @Test
    fun `the composer awaits delivery and keeps an unconfirmed draft`() {
        val drawer = repoFile("$sources/ui/components/ChatDrawer.kt")
        assertTrue(drawer.contains("onSendMessage: suspend (String) -> Boolean"))
        assertTrue(drawer.contains("if (onSendMessage(submitted))"))
        assertTrue(drawer.contains("if (inputText == submitted) inputText = \"\""))
        assertTrue(drawer.contains("deliveryUnconfirmed = true"))
        assertTrue(drawer.contains("enabled = !isSending && retryingMessageId == null && pendingReadReady"))
        assertTrue(drawer.contains("onLoadPendingMessages"))
        assertTrue(drawer.contains("onRetryPendingMessage(request)"))
        assertTrue(drawer.contains("pendingMessages.any { it.text == inputText }"))
        assertTrue(drawer.contains("maskPhoneNumbersInChat(uncertain.text)"))
        assertTrue(viewModel.contains("suspend fun sendChatMessage(jobId: String, messageText: String): Boolean"))
        val host = repoFile("$sources/ui/screens/MainScreen.kt")
        assertTrue(host.contains("viewModel.sendChatMessage(chatJob.id, msg)"))
        assertTrue(host.contains("request.jobId != chatJob.id"))
    }

    @Test
    fun `durable intents are not generic background replays and logout closes the writer first`() {
        val store = repoFile("$sources/data/repository/RoomChatIntentStore.kt")
        assertTrue(store.contains("const val AWAITING_ACK = \"AWAITING_ACK\""))
        assertTrue(store.contains("status = AWAITING_ACK"))
        assertTrue(store.contains("getActionsByTypeAndStatus"))
        assertTrue(store.contains("MAX_PENDING_INTENTS + 1"))
        assertTrue(store.contains("Too many unconfirmed chat messages to create another send"))
        assertTrue(store.contains("db.withTransaction"))
        assertTrue(store.contains("getActionById(id)"))
        assertTrue(store.contains("check(decode(row) == request)"))
        val coordinator = repoFile("$sources/data/remote/ChatSendCoordinator.kt")
        assertTrue(coordinator.contains("suspend fun retryPending(request: ChatSendRequest)"))
        assertTrue(coordinator.contains("store.getPending(uid, jobId, text)"))
        assertTrue(coordinator.contains("store.listPending(uid, jobId)"))
        val logout = functionBody(viewModel, "fun logoutUser()")
        assertTrue(logout.indexOf("firebaseService.signOut()") >= 0)
        assertTrue(logout.indexOf("firebaseService.signOut()") < logout.indexOf("repository.clearAllUserData()"))
        val clear = functionBody(repository, "suspend fun clearAllUserData()")
        assertTrue(clear.contains("chatSender.clearPrivateState { db.pendingActionDao().clearAll() }"))
    }

    @Test
    fun `live and paged history use the same perspective mapper`() {
        val live = functionBody(repository, "fun getRealtimeChatHistory(")
        val page = functionBody(repository, "suspend fun loadOlderChatHistory(")
        assertTrue(live.contains("mapChatHistory(jobId, batch.items)"))
        assertTrue(page.contains("mapChatHistory(jobId, page.items)"))
        val mapper = functionBody(repository, "private suspend fun mapChatHistory(")
        assertTrue(mapper.contains("chatTimestamp(msg[\"timestamp\"])"))
        assertFalse(mapper.contains("?: System.currentTimeMillis()"))
    }

    @Test
    fun `older history is server paged with a complete stable cursor`() {
        val page = functionBody(service, "suspend fun loadOlderChatHistory(")
        assertTrue(page.contains("Source.SERVER"))
        assertTrue(page.contains("Query.Direction.DESCENDING"))
        assertTrue(page.contains("FieldPath.documentId()"))
        assertTrue(page.contains("startAfter(before.timestamp, before.id)"))
        assertTrue(page.contains("query.limit(101)"))
        assertTrue(page.contains("snapshot.documents.take(100).reversed()"))
        assertTrue(page.contains("hasMore = snapshot.size() > 100"))
        assertTrue(page.contains("auth?.currentUser?.uid == viewerUid"))
        val stream = functionBody(service, "fun streamChatHistory(")
        assertTrue(stream.contains("close(error)"))
        assertTrue(stream.contains("snapshot.metadata.isFromCache"))
        assertTrue(stream.contains("awaitClose { listener.remove() }"))
    }

    @Test
    fun `history failures remain visible and moderation includes older pages`() {
        val panel = repoFile("$sources/ui/components/ChatThreadPanel.kt")
        assertTrue(panel.contains("key(job.id, viewerUid)"))
        assertTrue(panel.contains("mergeChatHistory(history, page.items)"))
        assertTrue(panel.contains("ChatHistoryCursor(it.id, it.timestamp)"))
        assertTrue(panel.contains("pageFailed = true"))
        assertTrue(panel.contains("history.firstOrNull { it.id == id }"))
        val host = repoFile("$sources/ui/screens/MainScreen.kt")
        assertTrue(host.contains("key(chatJob.id, viewerUid)"))
        assertTrue(host.contains("remember(chatJob.id, viewerUid, chatReadAttempt)"))
        assertTrue(host.contains("viewModel.getChatHistory(chatJob.id)"))
        val drawer = repoFile("$sources/ui/components/ChatDrawer.kt")
        assertTrue(drawer.contains("R.string.chat_read_failed"))
        assertTrue(drawer.contains("R.string.chat_older_failed"))
        assertTrue(drawer.contains("onClick = onLoadOlder"))
    }

    @Test
    fun `an unknown author is never rendered as the reader`() {
        val body = functionBody(repository, "private suspend fun mapChatHistory(")
        // Fail-closed shape: `readerUid != null && senderId == readerUid`. Without the null guard a
        // reader with no resolvable uid plus a legacy document with no senderId would compare
        // null == null and claim authorship of a message they did not write.
        assertTrue(
            "a null reader uid must not make an unauthored message look like the reader's",
            body.contains("readerUid != null")
        )
    }
}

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
        val body = functionBody(repository, "fun getRealtimeChatMessages(")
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
    fun `an unknown author is never rendered as the reader`() {
        val body = functionBody(repository, "fun getRealtimeChatMessages(")
        // Fail-closed shape: `readerUid != null && senderId == readerUid`. Without the null guard a
        // reader with no resolvable uid plus a legacy document with no senderId would compare
        // null == null and claim authorship of a message they did not write.
        assertTrue(
            "a null reader uid must not make an unauthored message look like the reader's",
            body.contains("readerUid != null")
        )
    }
}

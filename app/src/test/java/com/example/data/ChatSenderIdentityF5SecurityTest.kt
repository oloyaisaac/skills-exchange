package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.room.withTransaction
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.ChatMessageEntity
import com.example.data.db.JobPostEntity
import com.example.data.db.UserProfileEntity
import com.example.data.remote.FirebaseService
import com.example.data.repository.SkillsExchangeRepository
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * C2-2 Fix #5 (audit finding **F5**): chat sender identity.
 *
 * The defect under test: `sendChatMessage()` derived `senderId = currentUser?.id ?: "unknown"` from
 * the legacy newest-Room-row query, so a device holding another account attributed chat authorship
 * to the wrong person — and `"unknown"` is not an identity at all.
 *
 * `senderId` must come from `FirebaseAuth.currentUser.uid` only. This Robolectric context has no
 * Firebase user, so the uid-bearing assertions are exercised through the same shared resolver the
 * repository consumes, while the fail-closed and ownership assertions run against the real database.
 *
 * NOTE: `user_profiles` has a UNIQUE index on `phoneNumber`, so seeded rows need distinct numbers.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ChatSenderIdentityF5SecurityTest {

    private lateinit var db: AppDatabase
    private lateinit var repository: SkillsExchangeRepository

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        repository = SkillsExchangeRepository(db, FirebaseService())
    }

    @After
    fun tearDown() {
        db.close()
    }

    private fun profile(id: String, phoneNumber: String, updatedAtTimestamp: Long) = UserProfileEntity(
        id = id,
        phoneNumber = phoneNumber,
        fullName = "Person $id",
        district = "Nakawa",
        initialRole = "WORKER",
        currentActiveMode = "WORKER",
        workerKycStatus = "UNVERIFIED",
        isWorkerActivated = false,
        trainingCompleted = false,
        isOnboardingCompleted = true,
        updatedAtTimestamp = updatedAtTimestamp
    )

    // chat_messages.jobId has a FOREIGN KEY onto job_posts (ON DELETE CASCADE), so every message
    // fixture needs a real parent job row to exist first.
    private fun parentJob() = JobPostEntity(
        id = "job_1",
        title = "Repair kitchen sink",
        category = "Plumbing",
        description = "Tap is dripping.",
        postedByUid = "uid_A",
        postedByResident = "You (Nakawa)",
        district = "Nakawa",
        budgetMinor = 5000L,
        urgency = "Today",
        status = "Requested",
        assignedProviderId = null,
        assignedProviderName = null,
        createdTimestamp = 1_000L,
        estimatedHours = 1.0,
        materialsCostMinor = 0L,
        safetyFeeMinor = 0L
    )

    private fun message(
        id: String = "msg_1",
        senderId: String? = null,
        senderName: String = "You (Nakawa)",
        isSystemNotification: Boolean = false
    ) = ChatMessageEntity(
        id = id,
        jobId = "job_1",
        senderId = senderId,
        senderName = senderName,
        isFromUser = true,
        message = "hello",
        timestampText = "Just now",
        isSystemNotification = isSystemNotification
    )

    private suspend fun attemptToSend(): Boolean = repository.sendChatMessage(
        jobId = "job_1",
        text = "hello"
    )

    // --- TEST A: the author is the authenticated uid ---------------------------------------

    @Test
    fun `test A the author is the authenticated firebase uid not a display string`() {
        // The uid that sendChatMessage writes is produced by the single shared resolver it calls.
        assertEquals("uid_A", SkillsExchangeRepository.resolveAuthoritativeUid("uid_A"))
        // A legacy `"unknown"` sender and display text must never resolve to an identity.
        for (notAnIdentity in listOf("unknown", "system", "anonymous", "guest", "none",
                "You (Nakawa)", "Robert K.", "user_default_me", "", "   ")) {
            assertNull(
                "'$notAnIdentity' must not resolve to an authenticated identity",
                SkillsExchangeRepository.resolveAuthoritativeUid(notAnIdentity)
            )
        }
    }

    // --- TEST C / D: no Firebase user, or an invalid uid => fail closed -------------------

    @Test
    fun `test C sending fails closed with no authenticated firebase user`() = runBlocking {
        // A profile row exists on the device, which is exactly the trap the old newest-row query
        // fell into: it would have attributed the message to whoever happened to be newest.
        db.userProfileDao().insertUserProfile(profile("uid_A", "+256 700 000 501", 1_000L))

        val sent = attemptToSend()

        assertFalse("sendChatMessage must report failure without an authenticated uid", sent)
        assertTrue(
            "No message may be persisted without an authenticated author",
            db.chatMessageDao().getMessagesForJob("job_1").first().isEmpty()
        )
    }

    @Test
    fun `test D an invalid firebase uid also fails closed`() = runBlocking {
        for (invalid in listOf(null, "", "   ", "user_default_me", "unknown", "system")) {
            assertNull(
                "invalid uid '$invalid' must not resolve",
                SkillsExchangeRepository.resolveAuthoritativeUid(invalid)
            )
        }
        assertFalse(attemptToSend())
        assertTrue(
            "no \"unknown\" sender may ever be written",
            db.chatMessageDao().getMessagesForJob("job_1").first().isEmpty()
        )
    }

    // --- TEST B: the newer Room row must never become the author -------------------------

    @Test
    fun `test B the newer room row never becomes the sender`() = runBlocking {
        db.userProfileDao().insertUserProfile(profile("uid_A", "+256 700 000 501", 1_000L))
        db.userProfileDao().insertUserProfile(profile("uid_B", "+256 700 000 502", 9_000L))

        // Sanity: the legacy newest-row query answers with the OTHER account — precisely why it
        // must never be an identity source.
        assertEquals("uid_B", db.userProfileDao().getCurrentUser().first()?.id)
        assertEquals("uid_B", repository.currentUser.first()?.id)

        // With no authenticated Firebase user the write still fails closed rather than falling
        // back to uid_B, and nothing is attributed to uid_A or uid_B.
        assertFalse(attemptToSend())
        val stored = db.chatMessageDao().getMessagesForJob("job_1").first()
        assertTrue("nothing may be persisted", stored.isEmpty())
        assertTrue(db.chatMessageDao().getMessagesAuthoredBy("uid_B").first().isEmpty())
    }

    // --- TEST E: authorship is uid-to-uid, never display text --------------------------------

    @Test
    fun `test E a message authored by uid_A is never treated as uid_B's`() = runBlocking {
        val byA = message("msg_A", senderId = "uid_A", senderName = "You (Nakawa)")
        db.jobPostDao().insertJob(parentJob())
        db.chatMessageDao().insertMessage(byA)

        // With no authenticated Firebase user the predicate fails closed: uid_B (and any other
        // account) can never claim uid_A's message.
        assertFalse(
            "a message with no authenticated viewer is nobody's message",
            repository.isMessageAuthoredByCurrentUser(byA)
        )

        // The uid-keyed query still separates the two authors correctly.
        assertEquals(
            listOf("msg_A"),
            db.chatMessageDao().getMessagesAuthoredBy("uid_A").first().map { it.id }
        )
        assertTrue(db.chatMessageDao().getMessagesAuthoredBy("uid_B").first().isEmpty())
    }

    @Test
    fun `test E2 authorship ignores senderName`() = runBlocking {
        // Two DIFFERENT accounts posting messages that carry the IDENTICAL display text
        // "You (Nakawa)". The display string cannot discriminate authorship; the uid can.
        db.jobPostDao().insertJob(parentJob())
        db.chatMessageDao().insertMessage(message("msg_A", senderId = "uid_A", senderName = "You (Nakawa)"))
        db.chatMessageDao().insertMessage(message("msg_B", senderId = "uid_B", senderName = "You (Nakawa)"))

        assertEquals(
            listOf("msg_A"),
            db.chatMessageDao().getMessagesAuthoredBy("uid_A").first().map { it.id }
        )
        assertEquals(
            listOf("msg_B"),
            db.chatMessageDao().getMessagesAuthoredBy("uid_B").first().map { it.id }
        )
        // Neither is ever "mine" while unauthenticated.
        assertFalse(repository.isMessageAuthoredByCurrentUser(message("msg_A", senderId = "uid_A")))
    }

    // --- TEST F: legacy / system messages have an unknown author --------------------------

    @Test
    fun `test F a legacy message with no senderId is never claimed`() = runBlocking {
        val legacy = message("msg_legacy", senderId = null, senderName = "Robert K. (Sunnyside)")
        db.jobPostDao().insertJob(parentJob())
        db.chatMessageDao().insertMessage(legacy)

        assertNull("a pre-F5 message keeps an unknown author", legacy.senderId)

        // The display name must never be parsed into an ownership claim.
        assertFalse(
            "a legacy message must not be claimed by the current user",
            repository.isMessageAuthoredByCurrentUser(legacy)
        )
        assertTrue(db.chatMessageDao().getMessagesAuthoredBy("Robert K. (Sunnyside)").first().isEmpty())

        // The row itself is preserved (no destructive migration).
        assertNotNull(db.chatMessageDao().getMessagesForJob("job_1").first().find { it.id == "msg_legacy" })
    }

    @Test
    fun `test F2 a system notification is never treated as the current user's message`() = runBlocking {
        val system = message("msg_system", senderId = null, senderName = "System", isSystemNotification = true)
        db.jobPostDao().insertJob(parentJob())
        db.chatMessageDao().insertMessage(system)

        assertNull("system rows have no human author", system.senderId)
        assertFalse(repository.isMessageAuthoredByCurrentUser(system))
        assertTrue(db.chatMessageDao().getMessagesAuthoredBy("uid_A").first().isEmpty())
    }
    @Test
    fun `durable chat intent survives store recreation but is not automatically replayed`() = runBlocking {
        val first = com.example.data.remote.ChatSendRequest("id-one", "job_1", "uid_A", "hello", 1000)
        val store = com.example.data.repository.RoomChatIntentStore(db)
        assertEquals(first, store.getOrCreate(first))
        assertEquals(first, store.getPending("uid_A", "job_1", "hello"))
        assertEquals(listOf(first), store.listPending("uid_A", "job_1"))
        assertTrue(store.listPending("uid_B", "job_1").isEmpty())
        assertTrue(store.listPending("uid_A", "job_2").isEmpty())
        assertNull(store.getPending("uid_B", "job_1", "hello"))
        val recreated = com.example.data.repository.RoomChatIntentStore(db)
        assertEquals(first, recreated.getOrCreate(first.copy(messageId = "id-two", timestamp = 2000)))
        assertTrue(db.pendingActionDao().getPendingActionsList().isEmpty())
        assertEquals(0, db.pendingActionDao().countFailedActions())
        val otherActor = first.copy(senderId = "uid_B", messageId = "other-actor")
        assertEquals(otherActor, recreated.getOrCreate(otherActor))
        assertEquals(first, recreated.getOrCreate(first))
        assertEquals(listOf(first), recreated.listPending("uid_A", "job_1"))
        recreated.acknowledge(first)
        assertTrue(recreated.listPending("uid_A", "job_1").isEmpty())
        assertEquals(listOf(otherActor), recreated.listPending("uid_B", "job_1"))
    }

    @Test
    fun `durable chat intent recovery bound also rejects a 201st unconfirmed send`() = runBlocking {
        val store = com.example.data.repository.RoomChatIntentStore(db)
        repeat(200) { index ->
            val request = com.example.data.remote.ChatSendRequest(
                "id-$index", "job_1", "uid_A", "pending message $index", 1000L + index
            )
            assertEquals(request, store.getOrCreate(request))
        }
        assertEquals(200, store.listPending("uid_A", "job_1").size)
        val overflow = com.example.data.remote.ChatSendRequest("id-overflow", "job_1", "uid_A", "one more", 5000)
        var refused = false
        try { store.getOrCreate(overflow) } catch (_: IllegalStateException) { refused = true }
        assertTrue(refused)
        assertEquals(200, store.listPending("uid_A", "job_1").size)
        assertNull(store.getPending("uid_A", "job_1", "one more"))
    }

    @Test
    fun `durable chat acknowledgement cannot erase a replacement`() = runBlocking {
        val first = com.example.data.remote.ChatSendRequest("id-one", "job_1", "uid_A", "hello", 1000)
        val store = com.example.data.repository.RoomChatIntentStore(db)
        store.getOrCreate(first)
        var refused = false
        try { store.acknowledge(first.copy(messageId = "wrong")) } catch (_: IllegalStateException) { refused = true }
        assertTrue(refused)
        assertEquals(first, store.getOrCreate(first))
        store.acknowledge(first)
        val replacement = first.copy(messageId = "new-intent", timestamp = 2000)
        assertEquals(replacement, store.getOrCreate(replacement))
    }

    @Test
    fun `logout cache purge removes private chat recovery text`() = runBlocking {
        val request = com.example.data.remote.ChatSendRequest("id-one", "job_1", "uid_A", "private draft", 1000)
        val store = com.example.data.repository.RoomChatIntentStore(db)
        store.getOrCreate(request)
        db.pendingActionDao().clearAll() // the same cache purge invoked by clearAllUserData
        val fresh = request.copy(messageId = "new-after-purge")
        assertEquals(fresh, store.getOrCreate(fresh))
    }

    @Test
    fun `history value cursor uses the actual Firebase SDK document ID contract`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val options = com.google.firebase.FirebaseOptions.Builder()
            .setProjectId("demo-skills-exchange")
            .setApplicationId("1:1234567890:android:0000000000000000")
            .setApiKey("test-api-key")
            .build()
        val app = com.google.firebase.FirebaseApp.initializeApp(context, options, "chat-cursor-sdk-test")
        try {
            val firestore = com.google.firebase.firestore.FirebaseFirestore.getInstance(app)
            val messages = firestore.collection("jobs").document("job_1").collection("messages")
            val query = messages.orderBy("timestamp", com.google.firebase.firestore.Query.Direction.DESCENDING)
                .orderBy(com.google.firebase.firestore.FieldPath.documentId(), com.google.firebase.firestore.Query.Direction.DESCENDING)
            // Construction only: no .get(), listener, emulator or production query is executed.
            var rejectedReference = false
            try { query.startAfter(10L, messages.document("cursor-id")) }
            catch (error: IllegalArgumentException) {
                rejectedReference = true
                assertTrue(error.message.orEmpty().contains("Expected a string for document ID"))
            }
            assertTrue("DocumentReference is NOT a valid document-ID value cursor", rejectedReference)
            assertNotNull(query.startAfter(10L, "cursor-id").limit(101))
        } finally {
            app.delete()
        }
    }

    @Test
    fun `composer drafts survive recreation and are isolated from other accounts jobs and the drain`() = runBlocking {
        val drafts = com.example.data.repository.RoomChatDraftStore(db)
        drafts.save("uid_A", "job_1", "not sent yet")
        val recreated = com.example.data.repository.RoomChatDraftStore(db)
        assertEquals("not sent yet", recreated.load("uid_A", "job_1"))
        assertEquals("", recreated.load("uid_B", "job_1"))
        assertEquals("", recreated.load("uid_A", "job_2"))
        assertTrue(db.pendingActionDao().getPendingActionsList().isEmpty())
        assertEquals(0, db.pendingActionDao().countFailedActions())
        drafts.save("uid_B", "job_1", "another account")
        drafts.save("uid_A", "job_2", "another conversation")
        drafts.save("uid_A", "job_1", "")
        assertEquals("", drafts.load("uid_A", "job_1"))
        assertEquals("another account", drafts.load("uid_B", "job_1"))
        assertEquals("another conversation", drafts.load("uid_A", "job_2"))
    }

    @Test
    fun `exact acknowledgement atomically removes draft and intent so restart does not resend`() = runBlocking {
        val drafts = com.example.data.repository.RoomChatDraftStore(db)
        val intents = com.example.data.repository.RoomChatIntentStore(db)
        val request = com.example.data.remote.ChatSendRequest("ack-id", "job_1", "uid_A", "hello", 1000)
        drafts.save("uid_A", "job_1", request.text)
        intents.getOrCreate(request)
        intents.acknowledge(request)
        assertEquals("", com.example.data.repository.RoomChatDraftStore(db).load("uid_A", "job_1"))
        val fresh = request.copy(messageId = "deliberately-new", timestamp = 2000)
        assertEquals(fresh, intents.getOrCreate(fresh))
    }

    @Test
    fun `acknowledgement rollback preserves both private draft and exact uncertain retry identity`() = runBlocking {
        val drafts = com.example.data.repository.RoomChatDraftStore(db)
        val intents = com.example.data.repository.RoomChatIntentStore(db)
        val request = com.example.data.remote.ChatSendRequest("ack-id", "job_1", "uid_A", "hello", 1000)
        drafts.save("uid_A", "job_1", request.text)
        intents.getOrCreate(request)
        var rolledBack = false
        try {
            db.withTransaction { intents.acknowledge(request); error("injected commit failure") }
        } catch (_: IllegalStateException) { rolledBack = true }
        assertTrue(rolledBack)
        assertEquals(request.text, drafts.load("uid_A", "job_1"))
        assertEquals(request, intents.getOrCreate(request.copy(messageId = "must-not-replace")))
    }

    @Test
    fun `an older acknowledgement preserves a newer composer edit and logout purges all drafts`() = runBlocking {
        val drafts = com.example.data.repository.RoomChatDraftStore(db)
        val intents = com.example.data.repository.RoomChatIntentStore(db)
        val request = com.example.data.remote.ChatSendRequest("ack-id", "job_1", "uid_A", "hello", 1000)
        drafts.save("uid_A", "job_1", request.text)
        intents.getOrCreate(request)
        drafts.save("uid_A", "job_1", "newer edit")
        intents.acknowledge(request)
        assertEquals("newer edit", drafts.load("uid_A", "job_1"))
        db.pendingActionDao().clearAll()
        assertEquals("", drafts.load("uid_A", "job_1"))
    }

}
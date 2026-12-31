package com.example.data.repository

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import java.util.UUID
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** GAP-015 retry identity is bound to account, case, action, and exact grounds across database reopen. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class RoomDisputeAppealIntentStoreTest {
    private lateinit var context: Context
    private lateinit var dbName: String
    private lateinit var db: AppDatabase

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        dbName = "appeal-intent-${UUID.randomUUID()}.db"
        db = openDatabase()
    }

    @After
    fun tearDown() {
        if (::db.isInitialized) runCatching { db.close() }
        if (::dbName.isInitialized) context.deleteDatabase(dbName)
    }

    private fun openDatabase() = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
        .allowMainThreadQueries()
        .build()

    private fun intent(
        uid: String = "party_0001",
        disputeId: String = "dispute_0001",
        grounds: String = "The dated completion evidence was not considered."
    ) = DisputeAppealIntent(
        accountUid = uid,
        disputeId = disputeId,
        action = "raise",
        binding = grounds,
        requestId = UUID.randomUUID().toString()
    )

    @Test
    fun `exact appeal retry keeps its original request id after process database reopen`() = runBlocking {
        val original = intent()
        val persisted = RoomDisputeAppealIntentStore(db).getOrCreate(original)
        assertEquals(original.requestId, persisted.requestId)
        assertTrue(db.pendingActionDao().getPendingActionsList().isEmpty())

        db.close()
        db = openDatabase()
        val afterRestart = RoomDisputeAppealIntentStore(db).getOrCreate(original.copy(requestId = UUID.randomUUID().toString()))

        assertEquals(original.copy(requestId = persisted.requestId), afterRestart)
        assertEquals(1, db.pendingActionDao().getActionsByTypeAndStatus("DISPUTE_APPEAL_INTENT", "AWAITING_ACK", 101).size)
    }

    @Test
    fun `different grounds accounts cases and action cannot reuse another request identity`() = runBlocking {
        val store = RoomDisputeAppealIntentStore(db)
        val base = intent()
        val first = store.getOrCreate(base)
        val changedGrounds = store.getOrCreate(intent(grounds = "A different reason with its own server request."))
        val changedAccount = store.getOrCreate(intent(uid = "party_0002"))
        val changedDispute = store.getOrCreate(intent(disputeId = "dispute_0002"))
        val decision = store.getOrCreate(DisputeAppealIntent(
            accountUid = base.accountUid,
            disputeId = base.disputeId,
            action = "decide",
            binding = "OVERTURNED",
            requestId = UUID.randomUUID().toString()
        ))

        assertNotEquals(first.requestId, changedGrounds.requestId)
        assertNotEquals(first.requestId, changedAccount.requestId)
        assertNotEquals(first.requestId, changedDispute.requestId)
        assertNotEquals(first.requestId, decision.requestId)
        assertEquals(5, db.pendingActionDao().getActionsByTypeAndStatus("DISPUTE_APPEAL_INTENT", "AWAITING_ACK", 101).size)
    }

    @Test
    fun `only an authoritative exact acknowledgement removes pending appeal identity`() = runBlocking {
        val store = RoomDisputeAppealIntentStore(db)
        val original = store.getOrCreate(intent())
        val mismatched = original.copy(binding = "changed grounds")
        store.acknowledge(mismatched)
        assertEquals(1, db.pendingActionDao().getActionsByTypeAndStatus("DISPUTE_APPEAL_INTENT", "AWAITING_ACK", 101).size)

        store.acknowledge(original)
        assertTrue(db.pendingActionDao().getActionsByTypeAndStatus("DISPUTE_APPEAL_INTENT", "AWAITING_ACK", 101).isEmpty())
    }
}

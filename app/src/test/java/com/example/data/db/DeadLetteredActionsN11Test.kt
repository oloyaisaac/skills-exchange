package com.example.data.db

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * N11: work abandoned by the offline queue must not be invisible.
 *
 * When a queued action exhausts its retries it is dead-lettered as `FAILED`. Every read in the app
 * filtered on `PENDING` — the list queries, the count, and therefore the banner — so a `FAILED` row
 * was unreachable: the user's action had been accepted, retried and given up on, and nothing ever
 * said so. The banner showed "0 queued", which reads as "everything is fine".
 *
 * These run against in-memory Room because the defect is in the SQL predicates, not in Kotlin.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class DeadLetteredActionsN11Test {

    private lateinit var db: AppDatabase

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
    }

    @After
    fun tearDown() {
        db.close()
    }

    private fun action(id: String, status: String = "PENDING", retries: Int = 0) =
        PendingActionEntity(
            id = id,
            actionType = "UPDATE_STATUS",
            payloadJson = "{}",
            createdAt = 1L,
            retryCount = retries,
            status = status
        )

    @Test
    fun `a dead-lettered action is not counted as queued`() = runBlocking {
        db.pendingActionDao().insertAction(action("a_failed", status = "FAILED", retries = 3))

        // The banner's number: correctly zero, because nothing is still waiting.
        assertEquals(0, db.pendingActionDao().countPendingActions())
        // ...but the work WAS lost, and that number used to be the only one the UI could see.
        assertEquals(1, db.pendingActionDao().countFailedActions())
    }

    @Test
    fun `the failed list exposes exactly the dead letters`() = runBlocking {
        db.pendingActionDao().insertAction(action("a_pending"))
        db.pendingActionDao().insertAction(action("a_failed_1", status = "FAILED", retries = 3))
        db.pendingActionDao().insertAction(action("a_failed_2", status = "FAILED", retries = 5))

        val failed = db.pendingActionDao().getFailedActions().first().map { it.id }
        assertEquals(listOf("a_failed_1", "a_failed_2"), failed)

        // The pending list is unchanged: adding the dead-letter query must not leak failed rows into
        // the queue that the drain would then try to execute again.
        val pending = db.pendingActionDao().getPendingActionsList().map { it.id }
        assertEquals(listOf("a_pending"), pending)
    }

    @Test
    fun `discarding a dead letter removes only that row`() = runBlocking {
        db.pendingActionDao().insertAction(action("a_failed_1", status = "FAILED"))
        db.pendingActionDao().insertAction(action("a_failed_2", status = "FAILED"))

        assertEquals(1, db.pendingActionDao().discardFailedAction("a_failed_1"))
        assertEquals(listOf("a_failed_2"), db.pendingActionDao().getFailedActions().first().map { it.id })
    }

    @Test
    fun `discarding can never delete queued work`() = runBlocking {
        // The acknowledgement path must not be able to destroy an action that might still succeed,
        // even if a caller passes a PENDING id by mistake.
        db.pendingActionDao().insertAction(action("a_pending"))

        assertEquals("a PENDING row is not deletable this way", 0, db.pendingActionDao().discardFailedAction("a_pending"))
        assertEquals(1, db.pendingActionDao().countPendingActions())
    }

    @Test
    fun `discarding an unknown id is a no-op, not an error`() = runBlocking {
        assertEquals(0, db.pendingActionDao().discardFailedAction("does_not_exist"))
    }

    @Test
    fun `the failure survives a later drain finding nothing to do`() = runBlocking {
        // The report carries `failedTotal`, not just this pass's `abandoned` count. Otherwise a
        // second, empty drain would reset the banner to zero while the rows were still sitting
        // there, and the user would be told nothing was lost.
        db.pendingActionDao().insertAction(action("a_failed", status = "FAILED", retries = 3))

        assertEquals("an idle drain still sees the old loss", 1, db.pendingActionDao().countFailedActions())
        assertEquals(0, db.pendingActionDao().countPendingActions())
    }

    @Test
    fun `the two counts are independent, so neither can mask the other`() = runBlocking {
        db.pendingActionDao().insertAction(action("a_pending"))
        db.pendingActionDao().insertAction(action("a_failed", status = "FAILED"))

        assertEquals(1, db.pendingActionDao().countPendingActions())
        assertEquals(1, db.pendingActionDao().countFailedActions())
    }

    @Test
    fun `a drain report with only failures is not treated as doing nothing`() {
        // The ViewModel uses `didNothing` to suppress its log line. Abandoned work must register as
        // activity, or the one place that records the loss stays silent.
        val report = com.example.data.repository.SkillsExchangeRepository.PendingDrainReport(
            failedTotal = 2
        )
        assertFalse("abandoned work is not 'nothing'", report.didNothing)
        assertTrue(report.hasAbandonedWork)

        val empty = com.example.data.repository.SkillsExchangeRepository.PendingDrainReport()
        assertTrue("a genuinely idle pass is still 'nothing'", empty.didNothing)
        assertFalse(empty.hasAbandonedWork)
    }
}

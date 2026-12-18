package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.SosIncidentEntity
import com.example.data.remote.FirebaseService
import com.example.data.repository.SkillsExchangeRepository
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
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
 * R04-P2-05: Room and Firestore must not be able to diverge silently.
 *
 * The defect: the SOS mirror was fire-and-forget. `syncSosIncidentToFirestore` returned `Unit` and
 * swallowed every failure, nothing recorded whether the write landed, and there was no retry — so a
 * local incident could exist forever with no server counterpart and nobody would ever know.
 *
 * The fix is a durable, idempotent reconciliation pass over the existing `pending_actions` queue:
 * adopt un-mirrored incidents, attempt each once, mark success, and abandon after the retry cap so
 * the queue cannot spin. These tests drive both outcomes through the injectable sync lambda, so the
 * retry/abandon logic is executed rather than inspected.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class MirrorReconciliationTest {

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

    /** `sos_incidents.jobId` is a real foreign key, so every incident needs a local job row. */
    private suspend fun job(id: String) = db.jobPostDao().insertJob(
        com.example.data.db.JobPostEntity(
            id = id,
            title = "Job $id",
            category = "PLUMBING",
            description = "d",
            postedByResident = "Resident",
            district = "Kampala",
            budgetMinor = 1000L,
            urgency = "NORMAL",
            status = "IN_PROGRESS",
            assignedProviderId = null,
            assignedProviderName = null,
            estimatedHours = 2.0,
            materialsCostMinor = 0L,
            safetyFeeMinor = 0L,
            createdTimestamp = System.currentTimeMillis(),
            postedByUid = "user_1"
        )
    )

    private fun incident(id: String, jobId: String, mirrored: Boolean = false) =
        SosIncidentEntity(
            id = id,
            jobId = jobId,
            postedByUid = "user_1",
            assignedProviderId = null,
            status = SosIncidentEntity.STATUS_ACTIVE,
            latitude = 0.3,
            longitude = 32.6,
            district = "Kampala",
            raisedAt = System.currentTimeMillis(),
            firestoreMirrored = mirrored
        )

    @Test
    fun `an unmirrored incident is adopted and a successful sync marks it mirrored`() = runBlocking {
        job("job_a")
        db.sosIncidentDao().insertSosIncident(incident("sos_a", "job_a"))

        val report = repository.reconcilePendingMirrors { true }

        assertEquals(1, report.adopted)
        assertEquals(1, report.attempted)
        assertEquals(1, report.succeeded)
        assertTrue(db.sosIncidentDao().getSosIncidentById("sos_a")!!.firestoreMirrored)
        assertTrue(
            "the queue is drained on success",
            db.pendingActionDao().getPendingActionsList().isEmpty()
        )
    }

    @Test
    fun `a failed sync keeps the incident local and schedules a retry`() = runBlocking {
        job("job_b")
        db.sosIncidentDao().insertSosIncident(incident("sos_b", "job_b"))

        val report = repository.reconcilePendingMirrors { false }

        assertEquals(1, report.adopted)
        assertEquals(1, report.retryScheduled)
        assertFalse(
            "the local incident is never rolled back by a mirror failure",
            db.sosIncidentDao().getSosIncidentById("sos_b")!!.firestoreMirrored
        )
        val action = db.pendingActionDao().getPendingActionsList().single()
        assertEquals("PENDING", action.status)
        assertEquals(1, action.retryCount)
    }

    @Test
    fun `repeated failures hit the retry cap and the action is abandoned`() = runBlocking {
        job("job_c")
        db.sosIncidentDao().insertSosIncident(incident("sos_c", "job_c"))

        // maxRetries is 3 on a new pending action, so the third failed attempt abandons it.
        repository.reconcilePendingMirrors { false }
        repository.reconcilePendingMirrors { false }
        val third = repository.reconcilePendingMirrors { false }

        assertEquals(1, third.abandoned)
        // An abandoned action leaves the PENDING queue but is kept (with its retry count) so the
        // failure stays visible instead of vanishing.
        assertTrue(db.pendingActionDao().getPendingActionsList().isEmpty())
        val action = db.pendingActionDao().getActionById("sync_sos_sos_c")
        assertEquals("FAILED", action!!.status)
        assertEquals(3, action.retryCount)
        assertFalse(db.sosIncidentDao().getSosIncidentById("sos_c")!!.firestoreMirrored)
    }

    @Test
    fun `a recovered network finishes an abandoned incident on the next pass`() = runBlocking {
        job("job_d")
        db.sosIncidentDao().insertSosIncident(incident("sos_d", "job_d"))
        repository.reconcilePendingMirrors { false }
        repository.reconcilePendingMirrors { false }
        repository.reconcilePendingMirrors { false }

        // The incident is still un-mirrored, so a later pass re-adopts it and a working sync wins.
        val report = repository.reconcilePendingMirrors { true }

        assertTrue(report.succeeded >= 1)
        assertTrue(db.sosIncidentDao().getSosIncidentById("sos_d")!!.firestoreMirrored)
    }

    @Test
    fun `an offline raise persists its actual actor before the first network attempt`() = runBlocking {
        job("job_h")

        val result = repository.triggerSosAlertInternal("job_h", "user_1")

        assertTrue(result is SkillsExchangeRepository.SosRaiseResult.Success)
        val action = db.pendingActionDao().getActionById("sync_sos_sos_job_h")!!
        val payload = JSONObject(action.payloadJson)
        assertEquals("sos_job_h", payload.getString("incidentId"))
        assertEquals("user_1", payload.getString("raiserUid"))
        assertEquals("PENDING", action.status)
        assertFalse(db.sosIncidentDao().getSosIncidentById("sos_job_h")!!.firestoreMirrored)

        // Reconciliation retries under the same persisted identity; it does not replace it with the
        // account that happens to be active when the queue is drained.
        repository.reconcilePendingMirrors { false }
        val retried = db.pendingActionDao().getActionById("sync_sos_sos_job_h")!!
        assertEquals("user_1", JSONObject(retried.payloadJson).getString("raiserUid"))
    }

    @Test
    fun `a later uploader cannot add attribution to a legacy retry`() = runBlocking {
        job("job_j")
        db.sosIncidentDao().insertSosIncident(incident("sos_job_j", "job_j"))
        db.pendingActionDao().insertAction(
            com.example.data.db.PendingActionEntity(
                id = "sync_sos_sos_job_j",
                actionType = "SYNC_SOS_INCIDENT",
                payloadJson = "sos_job_j"
            )
        )

        repository.triggerSosAlertInternal("job_j", "user_1")

        val action = db.pendingActionDao().getActionById("sync_sos_sos_job_j")!!
        assertEquals("sos_job_j", action.payloadJson)
    }

    @Test
    fun `legacy mirror retries retain unknown raiser attribution`() = runBlocking {
        job("job_i")
        db.sosIncidentDao().insertSosIncident(incident("sos_i", "job_i"))

        repository.reconcilePendingMirrors { false }

        val action = db.pendingActionDao().getActionById("sync_sos_sos_i")!!
        // Old-format payloads contain only the incident id, so no current uploader is promoted.
        assertEquals("sos_i", action.payloadJson)
    }

    @Test
    fun `server-applied lifecycle state is never retried through participant intake`() = runBlocking {
        job("job_f")
        db.sosIncidentDao().insertSosIncident(incident("sos_f", "job_f"))
        // Model a failed raise-mirror retry that was already queued before the operator's
        // server-first acknowledge callable succeeded.
        repository.reconcilePendingMirrors { false }
        db.sosIncidentDao().updateSosIncidentStatus(
            "sos_f", SosIncidentEntity.STATUS_ACKNOWLEDGED, 123L, 0L, null
        )

        var intakeCalls = 0
        assertTrue(repository.mirrorSosIncidentState("sos_f") {
            intakeCalls++
            false
        })
        assertEquals(0, intakeCalls)
        assertTrue(db.sosIncidentDao().getSosIncidentById("sos_f")!!.firestoreMirrored)

        // Drain the pre-existing action without calling participant intake again.
        val report = repository.reconcilePendingMirrors {
            intakeCalls++
            false
        }
        assertEquals(0, intakeCalls)
        assertEquals(1, report.succeeded)
        assertTrue(db.pendingActionDao().getPendingActionsList().isEmpty())
    }

    @Test
    fun `active incident mirror failure schedules a durable retry`() = runBlocking {
        job("job_g")
        db.sosIncidentDao().insertSosIncident(incident("sos_g", "job_g"))

        assertFalse(repository.mirrorSosIncidentState("sos_g") { false })

        assertFalse(db.sosIncidentDao().getSosIncidentById("sos_g")!!.firestoreMirrored)
        val action = db.pendingActionDao().getPendingActionsList().single()
        assertEquals("sync_sos_sos_g", action.id)
        assertEquals("PENDING", action.status)
    }

    @Test
    fun `already-mirrored incidents are left alone`() = runBlocking {
        job("job_e")
        db.sosIncidentDao().insertSosIncident(incident("sos_e", "job_e", mirrored = true))

        val report = repository.reconcilePendingMirrors { error("must not sync") }

        assertEquals(0, report.adopted)
        assertEquals(0, report.attempted)
    }
}

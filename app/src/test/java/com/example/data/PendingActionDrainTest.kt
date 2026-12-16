package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.PendingActionEntity
import com.example.data.db.SosIncidentEntity
import com.example.data.remote.FirebaseService
import com.example.data.repository.SkillsExchangeRepository
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * R13-P2-01: a queued action must either run or be dead-lettered — never quietly accumulate.
 *
 * The defect the review found: `flushPendingActions` snapshotted the queue, logged the count and
 * deleted nothing, so every queued row stayed forever and no user could see how much was pending.
 * The drain now executes the one action type the app actually produces (the SOS mirror retry), and
 * retires anything else against its own retry cap. These tests drive both paths through an injected
 * sync lambda, so the retry cap and the dead-letter are executed rather than inspected.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class PendingActionDrainTest {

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

    private suspend fun incident(id: String, jobId: String = "job_$id"): SosIncidentEntity {
        db.jobPostDao().insertJob(
            com.example.data.db.JobPostEntity(
                id = jobId,
                title = "Job $jobId",
                category = "PLUMBING",
                description = "d",
                postedByUid = "resident_1",
                postedByResident = "Resident",
                district = "Nakawa",
                budget = 10.0,
                urgency = "Today",
                status = "In Progress",
                // `job_posts.assignedProviderId` is a real foreign key to `service_providers`; a
                // string that names no provider row aborts the insert (CI caught exactly that).
                assignedProviderId = null,
                assignedProviderName = null,
                createdTimestamp = 1L,
                estimatedHours = 1.0,
                materialsCost = 0.0,
                safetyFee = 0.0
            )
        )
        val entity = SosIncidentEntity(
            id = id,
            jobId = jobId,
            postedByUid = "resident_1",
            assignedProviderId = "worker_1",
            latitude = 0.35,
            longitude = 32.58,
            district = "Nakawa",
            raisedAt = 1L
        )
        db.sosIncidentDao().insertSosIncident(entity)
        return entity
    }

    private suspend fun queue(id: String, type: String, payload: String, retries: Int = 0) {
        db.pendingActionDao().insertAction(
            PendingActionEntity(
                id = id,
                actionType = type,
                payloadJson = payload,
                retryCount = retries
            )
        )
    }

    /** A supported action that succeeds is executed and removed — the queue shrinks. */
    @Test
    fun `a mirrored incident is synced once and leaves the queue`() = runBlocking {
        incident("sos_1")
        queue("sync_sos_sos_1", "SYNC_SOS_INCIDENT", "sos_1")

        val report = repository.drainPendingActionQueue(syncIncident = { true })

        assertEquals(1, report.attempted)
        assertEquals(1, report.succeeded)
        assertEquals(0, report.remaining)
        assertNull(db.pendingActionDao().getActionById("sync_sos_sos_1"))
        assertEquals(true, db.sosIncidentDao().getSosIncidentById("sos_1")?.firestoreMirrored)
    }

    /** A supported action that fails is retried, and is abandoned only at its cap — never lost earlier. */
    @Test
    fun `a failing sync is retried to the cap and then dead-lettered`() = runBlocking {
        incident("sos_2")
        queue("sync_sos_sos_2", "SYNC_SOS_INCIDENT", "sos_2")

        var report = repository.drainPendingActionQueue(syncIncident = { false })
        assertEquals(1, report.retryScheduled)
        assertEquals(1, db.pendingActionDao().getActionById("sync_sos_sos_2")?.retryCount)

        // maxRetries defaults to 3: the third attempt exhausts it and the row stops being pending.
        report = repository.drainPendingActionQueue(syncIncident = { false })
        assertEquals(2, db.pendingActionDao().getActionById("sync_sos_sos_2")?.retryCount)
        report = repository.drainPendingActionQueue(syncIncident = { false })
        assertEquals(1, report.abandoned)
        assertEquals("FAILED", db.pendingActionDao().getActionById("sync_sos_sos_2")?.status)
        assertEquals(0, db.pendingActionDao().countPendingActions())
    }

    /**
     * An action type this build cannot execute is not deleted and not left to spin: it is counted,
     * retried, and finally dead-lettered with its payload intact.
     */
    @Test
    fun `an unknown action type is retired at the cap and its payload survives`() = runBlocking {
        queue("a1", "CREATE_JOB", "{\"title\":\"leaking tap\"}")

        var report = repository.drainPendingActionQueue(syncIncident = { true })
        assertEquals(1, report.unsupported)
        assertEquals(0, report.succeeded)
        assertNotNull(db.pendingActionDao().getActionById("a1"))

        repository.drainPendingActionQueue(syncIncident = { true })
        report = repository.drainPendingActionQueue(syncIncident = { true })

        assertEquals(1, report.abandoned)
        val row = db.pendingActionDao().getActionById("a1")
        assertEquals("FAILED", row?.status)
        assertEquals("{\"title\":\"leaking tap\"}", row?.payloadJson)
    }

    /** Both kinds in one pass: the supported one drains, the unknown one is counted, nothing is lost. */
    @Test
    fun `one pass handles both kinds and reports what is left`() = runBlocking {
        incident("sos_3")
        queue("sync_sos_sos_3", "SYNC_SOS_INCIDENT", "sos_3")
        queue("a2", "SEND_MESSAGE", "{\"text\":\"hello\"}")

        val report = repository.drainPendingActionQueue(syncIncident = { true })

        assertEquals(1, report.succeeded)
        assertEquals(1, report.unsupported)
        assertEquals(1, report.remaining)
        assertNull(db.pendingActionDao().getActionById("sync_sos_sos_3"))
        assertNotNull(db.pendingActionDao().getActionById("a2"))
    }

    // ---- F-24.1: the queue now executes job and dispute re-mirrors -------------------------

    /**
     * A job the server refused is re-mirrored and leaves the queue.
     *
     * This is the half that made two user-facing messages false: they promised a retry and the
     * queue's only executable type was the SOS mirror, so the row would have been dead-lettered
     * without ever being attempted.
     */
    @Test
    fun `a queued job mirror is attempted and leaves the queue on success`() = runBlocking {
        db.jobPostDao().insertJob(
            com.example.data.db.JobPostEntity(
                id = "job_m1",
                title = "Job job_m1",
                category = "PLUMBING",
                description = "d",
                postedByUid = "resident_1",
                postedByResident = "Resident",
                district = "Kampala",
                budget = 10.0,
                urgency = "NORMAL",
                estimatedHours = 2.0,
                materialsCost = 0.0,
                safetyFee = 0.0,
                status = "Requested",
                // Both nullable columns have no default, deliberately: a job row must state who it
                // is assigned to rather than inherit silence. Nothing is assigned at creation.
                assignedProviderId = null,
                assignedProviderName = null,
                createdTimestamp = 1L
            )
        )
        queue("sync_job_job_m1", "SYNC_JOB_POST", "job_m1")

        var mirrored = 0
        val report = repository.drainPendingActionQueue(
            syncIncident = { true },
            syncJob = { mirrored++; true }
        )

        assertEquals(1, mirrored)
        assertEquals(1, report.attempted)
        assertEquals(1, report.succeeded)
        assertEquals(0, report.remaining)
        assertEquals(0, report.unsupported)
        assertNull(db.pendingActionDao().getActionById("sync_job_job_m1"))
    }

    /** A job mirror that keeps failing is retried to its cap and then dead-lettered, never lost early. */
    @Test
    fun `a failing job mirror is retried to the cap and then dead-lettered`() = runBlocking {
        db.jobPostDao().insertJob(
            com.example.data.db.JobPostEntity(
                id = "job_m2",
                title = "Job job_m2",
                category = "PLUMBING",
                description = "d",
                postedByUid = "resident_1",
                postedByResident = "Resident",
                district = "Kampala",
                budget = 10.0,
                urgency = "NORMAL",
                estimatedHours = 2.0,
                materialsCost = 0.0,
                safetyFee = 0.0,
                status = "Requested",
                // Both nullable columns have no default, deliberately: a job row must state who it
                // is assigned to rather than inherit silence. Nothing is assigned at creation.
                assignedProviderId = null,
                assignedProviderName = null,
                createdTimestamp = 1L
            )
        )
        queue("sync_job_job_m2", "SYNC_JOB_POST", "job_m2")
        val cap = db.pendingActionDao().getPendingActionsList().first { it.id == "sync_job_job_m2" }.maxRetries

        repeat(cap) {
            repository.drainPendingActionQueue(syncIncident = { true }, syncJob = { false })
        }

        assertEquals("FAILED", db.pendingActionDao().getActionById("sync_job_job_m2")?.status)
    }

    /** FULL-040: preserve legacy work for reconciliation, without replaying an unaudited filing. */
    @Test
    fun `a legacy queued dispute mirror is preserved as failed work without filing`() = runBlocking {
        // A dispute is foreign-keyed to a job, so the parent has to exist. `incident` creates one --
        // and it also leaves an unmirrored SOS row behind, which the ADOPT step of the drain picks up
        // and re-mirrors, so `succeeded` counted the incident as well as the dispute (2, not 1).
        // The dispute path is what this test is about, so the parent is marked mirrored before the
        // drain runs. The job row it created stays; only the unrelated queue work goes away.
        incident("sos_for_dispute").also { db.sosIncidentDao().setFirestoreMirrored(it.id, true) }
        db.disputeDao().insertDispute(
            com.example.data.db.DisputeEntity(
                id = "dispute_m1",
                jobId = "job_sos_for_dispute",
                reportedBy = "resident_1",
                reportedUserId = "worker_1",
                disputeReason = "NO_SHOW",
                description = "did not arrive",
                createdAt = 1L
            )
        )
        queue("sync_dispute_dispute_m1", "SYNC_DISPUTE", "dispute_m1")

        val report = repository.drainPendingActionQueue(syncIncident = { true })

        assertEquals(0, report.attempted)
        assertEquals(0, report.succeeded)
        assertEquals(1, report.unsupported)
        assertEquals(1, report.abandoned)
        assertEquals(1, report.failedTotal)
        assertEquals(0, report.remaining)
        val preserved = db.pendingActionDao().getActionById("sync_dispute_dispute_m1")
        assertNotNull(preserved)
        assertEquals("FAILED", preserved?.status)
        assertEquals("dispute_m1", preserved?.payloadJson)
        assertNotNull(db.disputeDao().getDisputeById("dispute_m1"))
        val again = repository.drainPendingActionQueue(syncIncident = { true })
        assertEquals(0, again.attempted)
        assertEquals(1, again.failedTotal)
    }

    /**
     * A job mirror whose row is gone is dead-lettered rather than deleted: the work was never
     * executed, and a missing row is not the same as a delivered one.
     */
    @Test
    fun `a job mirror for a missing row is not deleted silently`() = runBlocking {
        queue("sync_job_gone", "SYNC_JOB_POST", "job_does_not_exist")

        val report = repository.drainPendingActionQueue(syncIncident = { true }, syncJob = { true })

        assertEquals(1, report.attempted)
        assertEquals(0, report.succeeded)
        assertNotNull(db.pendingActionDao().getActionById("sync_job_gone"))
    }

    /** An empty queue is a no-op, not a spin: nothing is attempted and nothing is left. */
    @Test
    fun `an empty queue drains to nothing`() = runBlocking {
        val report = repository.drainPendingActionQueue(syncIncident = { true })
        assertEquals(0, report.attempted)
        assertEquals(0, report.unsupported)
        assertEquals(0, report.remaining)
        assertEquals(true, report.didNothing)
    }
}

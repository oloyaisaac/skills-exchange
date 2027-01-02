package com.example.data.db

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * N2: a hired worker must be able to see the job they were hired for.
 *
 * The defect: `assignProvider` writes `assignedProviderId` (a catalogue id) and
 * `assignedProviderName`, but never `assignedProviderUid`. `getJobsVisibleTo` keys the
 * "my assigned work" branch on `assignedProviderUid`, so a worker whose quote was ACCEPTED — the
 * path that prices the job and sends them "your quote has been accepted" — still could not see it.
 * The job vanished into `ACCEPTED`/`WORKER_SELECTED`, a state the public open-work branch
 * (`POSTED`, `QUOTING`) does not show either, so the worker had no way to open it at all.
 *
 * These tests run against a real (in-memory) Room database because the behaviour under test is a
 * SQL predicate, not Kotlin logic: a pure unit test would assert the string and prove nothing.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class AcceptedQuoteAssignmentN2Test {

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

    private fun job(
        id: String,
        owner: String? = "resident_1",
        assignee: String? = null,
        status: String = "WORKER_SELECTED"
    ) = JobPostEntity(
        id = id,
        title = "Job $id",
        category = "PLUMBING",
        description = "d",
        postedByResident = "Resident",
        district = "Kampala",
        budgetMinor = 1000L,
        urgency = "NORMAL",
        estimatedHours = 2.0,
        materialsCostMinor = 0L,
        safetyFeeMinor = 0L,
        status = status,
        assignedProviderId = null,
        assignedProviderName = null,
        createdTimestamp = 1L,
        postedByUid = owner,
        assignedProviderUid = assignee
    )

    /** Minimal catalogue row; the job's `assignedProviderId` foreign key requires one. */
    private fun catalogueProvider(id: String) = ServiceProviderEntity(
        id = id,
        name = "Elena Rostova",
        tagline = "Plumber",
        category = "Plumbing",
        neighborhood = "Kampala",
        residenceYears = 4,
        hourlyRateMinor = 5000000L,
        distanceMiles = 1.0,
        rating = 4.9,
        completedJobsCount = 10,
        avgResponseTime = "12 mins",
        isVerifiedResident = true,
        isBackgroundChecked = true,
        bio = "b",
        skillsCsv = "Plumbing",
        latitude = 0.3,
        longitude = 32.5,
        endorsementsCount = 3
    )

    @Test
    fun `before assignment the hired worker cannot see the job`() = runBlocking {
        // The regression's starting position: accepted and priced, but nobody is recorded as the
        // assignee, so the worker's feed does not contain it.
        db.jobPostDao().insertJob(job("job_hired", status = "WORKER_SELECTED"))

        val visibleToWorker = db.jobPostDao().getJobsVisibleTo("worker_uid").first().map { it.id }
        assertTrue(
            "with no assignee recorded the job is invisible to the worker",
            "job_hired" !in visibleToWorker
        )
    }

    @Test
    fun `assigning the accepted quote's worker makes the job visible to that worker`() = runBlocking {
        db.jobPostDao().insertJob(job("job_hired", status = "WORKER_SELECTED"))

        val updated = db.jobPostDao().assignAcceptedQuoteWorker(
            jobId = "job_hired",
            workerUid = "worker_uid",
            workerName = "Amina Nakato"
        )
        assertEquals("exactly one row is assigned", 1, updated)

        val reloaded = db.jobPostDao().getJobById("job_hired")!!
        assertEquals("worker_uid", reloaded.assignedProviderUid)
        assertEquals("Amina Nakato", reloaded.assignedProviderName)

        val visibleToWorker = db.jobPostDao().getJobsVisibleTo("worker_uid").first().map { it.id }
        assertTrue("the hired worker can now see the job", "job_hired" in visibleToWorker)

        // The recorded assignee is a UID, so it must never be treated as a catalogue id.
        assertNull(
            "assignment must not fabricate a catalogue id from a UID",
            reloaded.assignedProviderId
        )
    }

    @Test
    fun `a different worker still cannot see a job assigned to someone else`() = runBlocking {
        db.jobPostDao().insertJob(job("job_hired", status = "WORKER_SELECTED"))
        db.jobPostDao().assignAcceptedQuoteWorker("job_hired", "worker_uid", "Amina Nakato")

        val visibleToStranger = db.jobPostDao().getJobsVisibleTo("stranger_uid").first().map { it.id }
        assertTrue("assignment grants no visibility to anyone else", "job_hired" !in visibleToStranger)
    }

    @Test
    fun `an already-assigned job is not silently reassigned by a stale quote`() = runBlocking {
        // A job already assigned to worker A must not be taken over by accepting worker B's quote.
        // The predicate only fills a NULL/blank/self assignment, so a competing writer cannot
        // reassign work out from under the worker who already holds it.
        db.jobPostDao().insertJob(
            job("job_hired", assignee = "worker_a", status = "WORKER_SELECTED")
                .copy(assignedProviderName = "Worker A")
        )

        val updated = db.jobPostDao().assignAcceptedQuoteWorker(
            jobId = "job_hired",
            workerUid = "worker_b",
            workerName = "Worker B"
        )
        assertEquals("no row is reassigned", 0, updated)

        val reloaded = db.jobPostDao().getJobById("job_hired")!!
        assertEquals("the original assignee is preserved", "worker_a", reloaded.assignedProviderUid)
        // The name must not be overwritten either: the row update simply does not match, so the
        // worker who already holds the job keeps their name on it. Blanking it would orphan the
        // canonical UID from its display text.
        assertEquals("the original assignee's name is preserved", "Worker A", reloaded.assignedProviderName)
    }

    @Test
    fun `re-assigning the same worker is idempotent`() = runBlocking {
        db.jobPostDao().insertJob(job("job_hired", status = "WORKER_SELECTED"))

        assertEquals(
            1,
            db.jobPostDao().assignAcceptedQuoteWorker("job_hired", "worker_uid", "Amina Nakato")
        )
        // Re-accepting the same quote (a retry) must not fail or duplicate anything.
        assertEquals(
            1,
            db.jobPostDao().assignAcceptedQuoteWorker("job_hired", "worker_uid", "Amina Nakato")
        )
        assertEquals("worker_uid", db.jobPostDao().getJobById("job_hired")!!.assignedProviderUid)
    }

    @Test
    fun `the catalogue hire path records the canonical status, not the display label`() = runBlocking {
        // F-10.3: `assignProvider` used to write the display string 'Accepted' straight into SQL,
        // which neither the state machine nor `firestore.rules` recognises (both use
        // ACCEPTED_FUNDED). The stored value must be the canonical one.
        // `job_posts.assignedProviderId` is a foreign key to `service_providers.id`, so the
        // catalogue row has to exist before a job can point at it.
        db.serviceProviderDao().insertProvider(catalogueProvider("prov_1"))
        db.jobPostDao().insertJob(job("hire_status", status = "REQUESTED"))
        db.jobPostDao().assignProvider(
            jobId = "hire_status",
            providerId = "prov_1",
            workerUid = null,
            providerName = "Elena Rostova",
            status = "ACCEPTED_FUNDED",
            escrowStatus = "DEPOSIT_PROMPTED"
        )
        val stored = db.jobPostDao().getJobById("hire_status")
        assertEquals("ACCEPTED_FUNDED", stored?.status)
        assertEquals("DEPOSIT_PROMPTED", stored?.escrowStatus)
        assertEquals("prov_1", stored?.assignedProviderId)
    }

    @Test
    fun `a resolved worker uid is persisted by the catalogue hire path`() = runBlocking {
        // F-10.2: omitting assignedProviderUid made the job invisible to the worker, because
        // getJobsVisibleTo keys "my assigned work" on that column.
        db.serviceProviderDao().insertProvider(catalogueProvider("prov_1"))
        db.jobPostDao().insertJob(job("hire_uid", status = "REQUESTED"))
        db.jobPostDao().assignProvider(
            jobId = "hire_uid",
            providerId = "prov_1",
            workerUid = "worker_firebase_uid",
            providerName = "Elena Rostova",
            status = "ACCEPTED_FUNDED",
            escrowStatus = "DEPOSIT_PROMPTED"
        )
        val stored = db.jobPostDao().getJobById("hire_uid")
        assertEquals("worker_firebase_uid", stored?.assignedProviderUid)
    }
}

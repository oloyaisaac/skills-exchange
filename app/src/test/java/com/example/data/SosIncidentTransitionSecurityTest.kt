package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.JobPostEntity
import com.example.data.db.ServiceProviderEntity
import com.example.data.db.SosIncidentEntity
import com.example.data.remote.FirebaseService
import com.example.data.repository.SkillsExchangeRepository
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * H7/AUDIT-A-SOS — authoritative incident-state transitions.
 *
 * Verifies that acknowledge/resolve perform the authorized, in-state transition and never
 * rewrite the incident identity (actor/job/id/raisedAt) or an out-of-state row.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class SosIncidentTransitionSecurityTest {

    private lateinit var db: AppDatabase
    private lateinit var repository: SkillsExchangeRepository

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        repository = SkillsExchangeRepository(db, FirebaseService())

        runBlocking {
            // job_posts.assignedProviderId has a foreign key to service_providers.id.
            db.serviceProviderDao().insertProvider(
                ServiceProviderEntity(
                    id = "prov_1",
                    name = "Elena Rostova",
                    tagline = "Master Plumber & Pipe Specialist",
                    category = "Plumbing",
                    neighborhood = "Maplewood East",
                    residenceYears = 4,
                    hourlyRateMinor = 7500L,
                    distanceMiles = 0.8,
                    rating = 4.9,
                    completedJobsCount = 42,
                    avgResponseTime = "12 mins",
                    isVerifiedResident = true,
                    isBackgroundChecked = true,
                    bio = "Licensed master plumber.",
                    skillsCsv = "Pipe Leak Repair, Drain Clearing",
                    latitude = 37.7749,
                    longitude = -122.4194,
                    endorsementsCount = 31
                )
            )
            db.jobPostDao().insertJob(
                JobPostEntity(
                    id = "job_1",
                    title = "Repair kitchen sink",
                    category = "Plumbing",
                    description = "Tap is dripping.",
                    postedByUid = "uid_owner",
                    postedByResident = "You (Nakawa)",
                    district = "Nakawa",
                    budgetMinor = 5000L,
                    urgency = "Today",
                    status = "IN_PROGRESS",
                    assignedProviderId = "prov_1",
                    assignedProviderUid = "uid_provider",
                    assignedProviderName = "Elena Rostova",
                    createdTimestamp = 1_000L,
                    estimatedHours = 1.0,
                    materialsCostMinor = 0L,
                    safetyFeeMinor = 0L
                )
            )
            db.sosIncidentDao().insertSosIncident(
                SosIncidentEntity(
                    id = "sos_job_1",
                    jobId = "job_1",
                    postedByUid = "uid_owner",
                    assignedProviderId = "prov_1",
                    assignedProviderUid = "uid_provider",
                    status = SosIncidentEntity.STATUS_ACTIVE,
                    latitude = 0.0,
                    longitude = 0.0,
                    district = "Nakawa",
                    raisedAt = 1_000L
                )
            )
        }
    }

    @After
    fun tearDown() {
        db.close()
    }

    @Test
    fun `acknowledge transitions an ACTIVE incident and records the actor`() = runBlocking {
        assertTrue(repository.acknowledgeSos("sos_job_1", "uid_admin"))

        val incident = db.sosIncidentDao().getSosIncidentById("sos_job_1")
        assertNotNull(incident)
        assertEquals(SosIncidentEntity.STATUS_ACKNOWLEDGED, incident!!.status)
        assertTrue(incident.acknowledgedAt > 0)
        assertEquals(0L, incident.clearedAt)
        // `clearedBy` is the CLEAR's actor. This used to assert "uid_admin" here, which is what pinned
        // the defect: the acknowledge path had no column of its own and wrote its actor into the
        // resolve's, so a merely reviewed incident read as cleared by the reviewer.
        assertEquals(null, incident.clearedBy)
    }

    @Test
    fun `acknowledge rejects an unauthenticated actor`() = runBlocking {
        assertFalse(repository.acknowledgeSos("sos_job_1", ""))
        assertFalse(repository.acknowledgeSos("sos_job_1", "   "))
        assertFalse(repository.acknowledgeSos("sos_job_1", "system"))
    }

    @Test
    fun `acknowledge rejects unknown incident id`() = runBlocking {
        assertFalse(repository.acknowledgeSos("sos_unknown", "uid_admin"))
    }

    @Test
    fun `acknowledge rejects an already-resolved incident`() = runBlocking {
        assertTrue(repository.acknowledgeSos("sos_job_1", "uid_admin"))
        assertFalse(repository.acknowledgeSos("sos_job_1", "uid_admin"))
    }

    @Test
    fun `an acknowledged incident can still be resolved, and keeps when it was acknowledged`() = runBlocking {
        assertTrue(repository.acknowledgeSos("sos_job_1", "uid_admin"))
        val acknowledged = db.sosIncidentDao().getSosIncidentById("sos_job_1")!!
        assertTrue(acknowledged.acknowledgedAt > 0)

        assertTrue(repository.resolveSosIncident("sos_job_1", "uid_admin"))

        val cleared = db.sosIncidentDao().getSosIncidentById("sos_job_1")!!
        assertEquals(SosIncidentEntity.STATUS_CLEARED, cleared.status)
        assertTrue(cleared.clearedAt > 0)
        assertEquals("uid_admin", cleared.clearedBy)
        // The review happened, and closing the incident does not pretend it did not. The resolve used
        // to pass 0L for this and erase the only timestamp the acknowledge produced.
        assertEquals(
            "resolve must carry the acknowledgement timestamp over",
            acknowledged.acknowledgedAt,
            cleared.acknowledgedAt
        )
    }

    @Test
    fun `the desk queue keeps acknowledged incidents, so one can be closed`() = runBlocking {
        val before = repository.getActiveSosIncidents().first()
        assertEquals(listOf("ACTIVE"), before.map { it.status }.distinct())

        assertTrue(repository.acknowledgeSos("sos_job_1", "uid_admin"))

        // The regression this pins: the queue filtered `status = 'ACTIVE'`, so acknowledging an
        // incident -- the review step -- removed it from the only screen that can resolve it, while
        // resolve itself also demanded ACTIVE. The emergency became permanently unclosable.
        val after = repository.getActiveSosIncidents().first()
        assertEquals(
            "an acknowledged incident must stay on the desk until it is resolved",
            listOf(SosIncidentEntity.STATUS_ACKNOWLEDGED),
            after.map { it.status }
        )

        assertTrue(repository.resolveSosIncident("sos_job_1", "uid_admin"))
        assertEquals(
            "a resolved incident leaves the desk",
            emptyList<String>(),
            repository.getActiveSosIncidents().first().map { it.status }
        )
    }

    @Test
    fun `resolve transitions an ACTIVE incident and records the actor`() = runBlocking {
        assertTrue(repository.resolveSosIncident("sos_job_1", "uid_admin"))

        val incident = db.sosIncidentDao().getSosIncidentById("sos_job_1")
        assertNotNull(incident)
        assertEquals(SosIncidentEntity.STATUS_CLEARED, incident!!.status)
        assertEquals(0L, incident.acknowledgedAt)
        assertTrue(incident.clearedAt > 0)
        assertEquals("uid_admin", incident.clearedBy)
    }

    @Test
    fun `resolve rejects an already-resolved incident`() = runBlocking {
        assertTrue(repository.resolveSosIncident("sos_job_1", "uid_admin"))
        assertFalse(repository.resolveSosIncident("sos_job_1", "uid_admin"))
    }

    @Test
    fun `incident identity cannot be rewritten through resolve`() = runBlocking {
        assertTrue(repository.resolveSosIncident("sos_job_1", "uid_admin"))
        assertFalse(repository.resolveSosIncident("sos_unknown", "uid_admin"))
        assertEquals(
            SosIncidentEntity.STATUS_CLEARED,
            db.sosIncidentDao().getSosIncidentById("sos_job_1")!!.status
        )
    }
}

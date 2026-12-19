package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.JobPostEntity
import com.example.data.db.JobStatus
import com.example.data.db.ServiceProviderEntity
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
 * C2-2 job-status **AUTHORIZATION** (the layer that F6 -- attribution -- did not provide).
 *
 * The defect under test: `transitionJobStatus()` checked only (a) that a Firebase user existed and
 * (b) that `JobStatus.isValidTransition()` allowed the move. It never asked whether the authenticated
 * actor had any relationship to the job, so **any signed-in user could move any other user's job**
 * along a structurally legal transition. Identity (who) and authorization (may they) were conflated:
 * resolving the actor correctly made the change look legitimate, because it was recorded honestly
 * against the wrong person.
 *
 * The policy under test is `SkillsExchangeRepository.isJobTransitionAuthorized`, reached in
 * production through `canCurrentUserTransitionJob` / `transitionJobStatus`. Worker- and admin-authorized
 * transitions fail closed on the client because neither identity exists there: `assignedProviderId` is
 * a `ServiceProviderEntity` FK ("prov_1"), not a Firebase UID, and admin is only the Firestore custom
 * claim `request.auth.token.admin`. That is deliberate -- see DECISIONS.md D-2026-10-05-2.
 *
 * This Robolectric context has no Firebase user, so uid-bearing authorization is driven through the
 * pure policy function using the shared `resolveAuthoritativeUid`, while the persistence/fail-closed
 * assertions run against the real database exactly as the production boundary sees them.
 *
 * NOTE: `user_profiles` carries a UNIQUE index on `phoneNumber`, so seeded rows need distinct numbers.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class JobStatusAuthorizationSecurityTest {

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

    private fun job(
        status: String = JobStatus.POSTED.value,
        postedByUid: String? = "uid_A",
        assignedProviderId: String? = null,
        assignedProviderName: String? = null,
        // REM-118: the canonical worker identity. Added because the policy now grants the assigned worker its
        // own progress edges, and the only field that can legitimately identify them is this one -- never
        // `assignedProviderId`, which is a catalogue foreign key.
        assignedProviderUid: String? = null
    ) = JobPostEntity(
        id = "job_1",
        title = "Repair kitchen sink",
        category = "Plumbing",
        description = "Tap is dripping.",
        postedByUid = postedByUid,
        postedByResident = "You (Nakawa)",
        district = "Nakawa",
        budgetMinor = 5000L,
        urgency = "Today",
        status = status,
        assignedProviderId = assignedProviderId,
        assignedProviderName = assignedProviderName,
        assignedProviderUid = assignedProviderUid,
        createdTimestamp = 1_000L,
        estimatedHours = 1.0,
        materialsCostMinor = 0L,
        safetyFeeMinor = 0L
    )

    // `job_posts.assignedProviderId` is a REAL foreign key onto `service_providers(id)`, so any test
    // that stores a job with an assignment must seed the provider row first or Room throws
    // SQLiteConstraintException. This is exactly why `assignedProviderId` is a provider FK and not a
    // Firebase uid -- the two are different namespaces and must never be compared.
    private fun provider(id: String) = ServiceProviderEntity(
        id = id,
        name = "Elena Rostova",
        tagline = "Plumbing, on time",
        category = "Plumbing",
        neighborhood = "Nakawa",
        residenceYears = 3,
        hourlyRateMinor = 4500L,
        distanceMiles = 1.2,
        rating = 4.8,
        completedJobsCount = 27,
        avgResponseTime = "10 min",
        isVerifiedResident = true,
        isBackgroundChecked = true,
        bio = "Plumber.",
        skillsCsv = "Plumbing",
        latitude = 0.3476,
        longitude = 32.5825,
        endorsementsCount = 12
    )

    private suspend fun storedStatus(): String? = db.jobPostDao().getJobById("job_1")?.status
    private suspend fun auditCount(): Int = db.jobStatusAuditDao().getAuditTrailForJob("job_1").size

    // --- TEST A: the owner may perform an authorized client transition ---------------------

    @Test
    fun `test A the owner may perform an authorized client transition`() = runBlocking {
        db.jobPostDao().insertJob(job(status = JobStatus.POSTED.value))

        // The real production entry point, with the real actor resolution (no Firebase user here,
        // so it fails closed at the identity step -- proven separately in Test F).
        val ok = repository.transitionJobStatus("job_1", JobStatus.POSTED.value, JobStatus.QUOTING.value)

        // With no Firebase user the boundary must refuse. The owner-succeeds case is proven through
        // the pure policy function, which is the identical decision the boundary makes.
        assertFalse("no Firebase user must fail closed", ok)
        assertEquals(JobStatus.POSTED.value, storedStatus())
        assertEquals("no audit row may be written", 0, auditCount())

        val owner = SkillsExchangeRepository.resolveAuthoritativeUid("uid_A")
        assertTrue(
            "the owner must be authorized to move a POSTED job to QUOTING",
            repository.isJobTransitionAuthorized(owner, job(status = JobStatus.POSTED.value), JobStatus.QUOTING)
        )
        assertTrue(
            "the owner may select a worker",
            repository.isJobTransitionAuthorized(owner, job(status = JobStatus.QUOTING.value), JobStatus.WORKER_SELECTED)
        )
        assertTrue(
            "the owner may cancel their own live job",
            repository.isJobTransitionAuthorized(owner, job(status = JobStatus.ACCEPTED.value), JobStatus.CANCELLED)
        )
        assertTrue(
            "the owner may release escrow once the work is complete",
            repository.isJobTransitionAuthorized(owner, job(status = JobStatus.COMPLETED.value), JobStatus.PAYMENT_RELEASED)
        )
    }

    // --- TEST B: another authenticated client may not touch the job ----------------------

    @Test
    fun `test B another authenticated client cannot modify the job`() = runBlocking {
        db.jobPostDao().insertJob(job(status = JobStatus.POSTED.value, postedByUid = "uid_A"))

        val attacker = SkillsExchangeRepository.resolveAuthoritativeUid("uid_B")
        assertFalse(
            "a different authenticated user must not be authorized",
            repository.isJobTransitionAuthorized(
                attacker, job(status = JobStatus.POSTED.value, postedByUid = "uid_A"), JobStatus.QUOTING
            )
        )
        assertFalse(
            "a different authenticated user must not be able to cancel the job",
            repository.isJobTransitionAuthorized(
                attacker, job(status = JobStatus.ACCEPTED.value, postedByUid = "uid_A"), JobStatus.CANCELLED
            )
        )

        // And through the real boundary: a rejected attempt mutates nothing and audits nothing.
        val ok = repository.transitionJobStatus("job_1", JobStatus.POSTED.value, JobStatus.QUOTING.value)
        assertFalse(ok)
        assertEquals(JobStatus.POSTED.value, storedStatus())
        assertEquals(0, auditCount())
    }

    // --- TEST C: worker progress is granted to the ASSIGNED WORKER and nobody else ---------
    //
    // This test used to assert the opposite -- "worker progress must fail closed for everyone on the
    // client" -- and that assertion was correct when it was written, because `assignedProviderId` is a
    // catalogue foreign key ("prov_1") and there was no column holding the worker's Firebase uid. There
    // is now: `assignedProviderUid`, added by AUDIT-R17/R18 because the escrow release needed a payee it
    // could resolve. Leaving the old assertion in place would have pinned the app to a state where a
    // worker could never mark work started or finished, which is a worker who can never be paid, because
    // release requires a finished job (REM-118).
    //
    // What the original test was protecting is preserved exactly, and it is the part that matters:
    // `assignedProviderId` must NEVER authorize anybody. Only the uid column may.

    @Test
    fun `test C worker progress is authorized only by the canonical worker uid`() {
        val owner = SkillsExchangeRepository.resolveAuthoritativeUid("uid_A")
        val worker = "uid_worker_9"
        val assigned = job(
            status = JobStatus.ACCEPTED.value,
            assignedProviderId = "prov_1",
            assignedProviderName = "Elena Rostova",
            assignedProviderUid = worker
        )

        // The owner is not the worker and must not be able to fake progress on their behalf.
        for (workerStatus in listOf(JobStatus.WORKER_EN_ROUTE, JobStatus.ARRIVED, JobStatus.IN_PROGRESS)) {
            assertFalse(
                "owner must not be able to fake worker progress ($workerStatus)",
                repository.isJobTransitionAuthorized(owner, assigned, workerStatus)
            )
        }

        // THE ASSERTION THIS TEST EXISTS FOR: the provider FK is not an identity column and must never
        // authorize, even when the caller's uid is literally that string.
        assertFalse(
            "the provider FK is not a Firebase uid, so it must never authorize",
            repository.isJobTransitionAuthorized("prov_1", assigned, JobStatus.WORKER_EN_ROUTE)
        )

        // The assigned worker, identified by the canonical uid, may move their own job forward.
        assertTrue(
            "the assigned worker must be able to start the work",
            repository.isJobTransitionAuthorized(worker, assigned, JobStatus.IN_PROGRESS)
        )
        assertTrue(
            "the assigned worker must be able to arrive",
            repository.isJobTransitionAuthorized(worker, assigned, JobStatus.ARRIVED)
        )

        // ...but never the owner's moves. A worker who could cancel or release would be a worker who
        // could cancel a job they were hired for, or pay themselves.
        for (ownerMove in listOf(JobStatus.CANCELLED, JobStatus.PAYMENT_RELEASED, JobStatus.POSTED)) {
            assertFalse(
                "the worker must not reach an owner move ($ownerMove)",
                repository.isJobTransitionAuthorized(worker, assigned, ownerMove)
            )
        }
    }

    @Test
    fun `test C2 a job with no worker uid still fails closed for everyone`() {
        // The legacy shape: assigned by catalogue id only, no uid recorded. Nobody can move it as a
        // worker, which is the honest answer -- the app cannot tell who the worker is.
        val assigned = job(
            status = JobStatus.ACCEPTED.value,
            assignedProviderId = "prov_1",
            assignedProviderName = "Elena Rostova"
        )
        for (actor in listOf("prov_1", "uid_worker_9", "uid_A", null, "")) {
            assertFalse(
                "no worker uid recorded, so ${actor ?: "null"} must not be treated as the worker",
                repository.isJobTransitionAuthorized(actor, assigned, JobStatus.IN_PROGRESS)
            )
        }
    }

    // --- TEST D: unassigned / unrelated workers cannot modify another job ----------------

    @Test
    fun `test D an unrelated worker cannot modify another users job`() = runBlocking {
        db.serviceProviderDao().insertProvider(provider("prov_1"))
        db.jobPostDao().insertJob(
            job(status = JobStatus.IN_PROGRESS.value, postedByUid = "uid_A", assignedProviderId = "prov_1")
        )

        for (stranger in listOf("uid_B", "uid_worker_9", "prov_2", null, "")) {
            val actor = SkillsExchangeRepository.resolveAuthoritativeUid(stranger)
            assertFalse(
                "'$stranger' must not be authorized to complete another user's job",
                repository.isJobTransitionAuthorized(
                    actor, job(status = JobStatus.IN_PROGRESS.value, postedByUid = "uid_A", assignedProviderId = "prov_1"),
                    JobStatus.COMPLETED
                )
            )
        }

        val ok = repository.transitionJobStatus("job_1", JobStatus.IN_PROGRESS.value, JobStatus.COMPLETED.value)
        assertFalse(ok)
        assertEquals(JobStatus.IN_PROGRESS.value, storedStatus())
        assertEquals(0, auditCount())
    }

    // --- TEST E: an authenticated user cannot exploit a STRUCTURALLY VALID transition -------

    @Test
    fun `test E authorization rejects a transition the state machine considers legal`() {
        // This is the original vulnerability, stated as a test. POSTED -> CANCELLED is explicitly
        // legal in JobStatus.validTransitions, and pre-fix transitionJobStatus would have performed
        // it for ANY signed-in user. The two checks must be independent.
        val target = JobStatus.CANCELLED
        val from = JobStatus.POSTED
        assertTrue(
            "precondition: the state machine must still consider POSTED -> CANCELLED legal",
            JobStatus.isValidTransition(from.value, target.value)
        )

        // Authorization denies it to the wrong actor, even though the transition itself is legal.
        val attacker = SkillsExchangeRepository.resolveAuthoritativeUid("uid_B")
        assertFalse(
            "a structurally legal transition must still be rejected for the wrong actor",
            repository.isJobTransitionAuthorized(attacker, job(status = from.value, postedByUid = "uid_A"), target)
        )
        // Sanity: the owner IS allowed it, so the denial is about the actor, not the transition.
        assertTrue(
            repository.isJobTransitionAuthorized(
                SkillsExchangeRepository.resolveAuthoritativeUid("uid_A"),
                job(status = from.value, postedByUid = "uid_A"),
                target
            )
        )
    }

    // --- TEST F: no Firebase user means no transition at all -----------------------------

    @Test
    fun `test F no firebase authentication yields no transition`() = runBlocking {
        db.jobPostDao().insertJob(job(status = JobStatus.POSTED.value))
        // Even for the OWNER's job: without Firebase there is no actor, so nothing happens.
        val ok = repository.transitionJobStatus("job_1", JobStatus.POSTED.value, JobStatus.CANCELLED.value)
        assertFalse("no Firebase user must never move a job", ok)
        assertEquals(JobStatus.POSTED.value, storedStatus())
        assertEquals(0, auditCount())

        // The predicate form fails closed for a null job and a null actor alike.
        assertFalse(repository.canCurrentUserTransitionJob(null, JobStatus.CANCELLED.value))
        assertNull(SkillsExchangeRepository.resolveAuthoritativeUid(null))
    }

    // --- TEST G: invalid / synthetic identities are rejected -----------------------------

    @Test
    fun `test G invalid and synthetic identities are rejected`() {
        val ownerJob = job(status = JobStatus.POSTED.value, postedByUid = "uid_A")
        for (bad in listOf(null, "", "   ", "user_default_me", "system", "unknown", "anonymous",
                "guest", "none", "John Doe", "You (Nakawa)")) {
            val actor = SkillsExchangeRepository.resolveAuthoritativeUid(bad)
            assertNull("'$bad' must not resolve to an identity", actor)
            assertFalse(
                "'$bad' must not be authorized on ANY job",
                repository.isJobTransitionAuthorized(actor, ownerJob, JobStatus.QUOTING)
            )
        }
        // The demo placeholder can never be an actor, even against a job it appears to "own".
        val demoJob = job(status = JobStatus.POSTED.value, postedByUid = "user_default_me")
        assertFalse(
            "the seeded demo profile must never be authorized",
            repository.isJobTransitionAuthorized(
                SkillsExchangeRepository.resolveAuthoritativeUid("user_default_me"), demoJob, JobStatus.QUOTING
            )
        )
        // A legacy job with a NULL owner belongs to nobody and may be driven by nobody.
        assertFalse(
            "a job with unknown provenance must not be drivable by anyone",
            repository.isJobTransitionAuthorized(
                SkillsExchangeRepository.resolveAuthoritativeUid("uid_A"),
                job(status = JobStatus.POSTED.value, postedByUid = null),
                JobStatus.QUOTING
            )
        )
    }

    // --- TEST H/I: F6 attribution preserved; the state machine is still enforced ------------

    @Test
    fun `test H attribution is preserved and the state machine is still enforced`() = runBlocking {
        db.jobPostDao().insertJob(job(status = JobStatus.ACCEPTED.value))

        // TEST I - an ILLEGAL transition is still rejected, proving authorization did not replace
        // `JobStatus.isValidTransition`. ACCEPTED -> COMPLETED is not a legal edge.
        assertFalse(
            "precondition: ACCEPTED -> COMPLETED must be structurally illegal",
            JobStatus.isValidTransition(JobStatus.ACCEPTED.value, JobStatus.COMPLETED.value)
        )
        val owner = SkillsExchangeRepository.resolveAuthoritativeUid("uid_A")
        assertFalse(
            repository.isJobTransitionAuthorized(owner, job(status = JobStatus.ACCEPTED.value), JobStatus.COMPLETED)
        )
        assertFalse(repository.transitionJobStatus("job_1", JobStatus.ACCEPTED.value, JobStatus.COMPLETED.value))
        assertEquals(JobStatus.ACCEPTED.value, storedStatus())
        assertEquals("no audit row for a rejected transition", 0, auditCount())

        // The state machine itself is untouched: the original edge set still holds.
        assertTrue(JobStatus.isValidTransition(JobStatus.POSTED.value, JobStatus.QUOTING.value))
        assertTrue(JobStatus.isValidTransition(JobStatus.IN_PROGRESS.value, JobStatus.COMPLETED.value))
        assertTrue(JobStatus.isValidTransition(JobStatus.COMPLETED.value, JobStatus.PAYMENT_RELEASED.value))
        assertFalse(JobStatus.isValidTransition(JobStatus.CANCELLED.value, JobStatus.POSTED.value))
        assertFalse(JobStatus.isValidTransition(JobStatus.EXPIRED.value, JobStatus.POSTED.value))

        // TEST H - F6 attribution is untouched: `changedBy` still comes from the shared resolver fed
        // by FirebaseAuth, never from a caller and never a sentinel/display value.
        assertEquals("uid_A", SkillsExchangeRepository.resolveAuthoritativeUid("uid_A"))
        for (never in listOf("system", "unknown", "user_default_me", "John Doe")) {
            assertFalse(
                "'$never' must never resolve as an actor",
                SkillsExchangeRepository.resolveAuthoritativeUid(never) == never
            )
        }
    }

    // --- TEST J: the newer Room profile trap (protects the earlier C2-2 work) -------------

    @Test
    fun `test J the newer room profile cannot influence authorization`() = runBlocking {
        // Firebase-authenticated uid A, Room profile A, and a NEWER Room profile B -- the exact trap
        // that broke identity resolution before F1/F3.
        db.userProfileDao().insertUserProfile(profile("uid_A", "+256 700 000 601", 1_000L))
        db.userProfileDao().insertUserProfile(profile("uid_B", "+256 700 000 602", 9_999L))
        db.jobPostDao().insertJob(job(status = JobStatus.POSTED.value, postedByUid = "uid_A"))

        // The newest-row query still answers with the WRONG account...
        assertEquals("uid_B", db.userProfileDao().getCurrentUser().first()?.id)

        // ...but authorization for uid_A is decided by the job's postedByUid, not by that row.
        assertTrue(
            "uid_A must still be authorized on its own job despite the newer row",
            repository.isJobTransitionAuthorized(
                SkillsExchangeRepository.resolveAuthoritativeUid("uid_A"),
                job(status = JobStatus.POSTED.value), JobStatus.QUOTING
            )
        )
        // uid_B must not inherit uid_A's rights merely by being the newest local profile.
        assertFalse(
            "the newer room profile must not gain authorization",
            repository.isJobTransitionAuthorized(
                SkillsExchangeRepository.resolveAuthoritativeUid("uid_B"),
                job(status = JobStatus.POSTED.value, postedByUid = "uid_A"),
                JobStatus.QUOTING
            )
        )
    }
    // --- TEST D: job cancellation (cancelJob) ----------------------------------------------------

    @Test
    fun `cancelJob with no authenticated user fails closed`() = runBlocking {
        db.jobPostDao().insertJob(job(status = JobStatus.ACCEPTED.value, postedByUid = "uid_A"))
        val ok = repository.cancelJob("job_1", "should never cancel without an account")
        assertFalse("cancel must fail closed with no Firebase user", ok)
        assertEquals("ACCEPTED must be unchanged", JobStatus.ACCEPTED.value, storedStatus())
        assertEquals("no audit row for a failed cancel", 0, auditCount())
    }

    @Test
    fun `cancelJob with a non-existent job fails closed`() = runBlocking {
        val ok = repository.cancelJob("job_missing", "should never touch a missing job")
        assertFalse("cancel must fail on a missing job", ok)
    }

    @Test
    fun `cancelJob authorization mirrors isJobTransitionAuthorized`() = runBlocking {
        val owner = SkillsExchangeRepository.resolveAuthoritativeUid("uid_A")
        val attacker = SkillsExchangeRepository.resolveAuthoritativeUid("uid_B")
        assertTrue(
            "owner may cancel their own ACCEPTED job",
            repository.isJobTransitionAuthorized(owner, job(status = JobStatus.ACCEPTED.value), JobStatus.CANCELLED)
        )
        assertFalse(
            "a different authenticated user must not cancel the owner's job",
            repository.isJobTransitionAuthorized(
                attacker, job(status = JobStatus.ACCEPTED.value, postedByUid = "uid_A"), JobStatus.CANCELLED
            )
        )
    }

}
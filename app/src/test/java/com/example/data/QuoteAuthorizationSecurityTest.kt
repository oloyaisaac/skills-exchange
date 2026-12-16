package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.JobPostEntity
import com.example.data.db.JobQuoteEntity
import com.example.data.db.JobStatus
import com.example.data.db.ServiceProviderEntity
import com.example.data.db.UserProfileEntity
import com.example.data.pricing.FakePriceSource
import com.example.data.remote.FirebaseService
import com.example.data.repository.SkillsExchangeRepository
import com.example.data.repository.SkillsExchangeRepository.QuoteResponseResult
import com.example.data.repository.SkillsExchangeRepository.QuoteSubmissionResult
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
 * AUDIT-W-QUOTE: Comprehensive unit and security tests for worker quote submission and response.
 *
 * Covers:
 *  1. Unauthenticated submitQuote fails closed
 *  2. Caller cannot spoof worker UID (synthetic, blank, whitespace, display-name rejected)
 *  3. Rate validation (zero, negative, NaN, infinite rejected)
 *  4. Hours validation (zero, negative, NaN, infinite rejected)
 *  5. Job existence validation (non-existent job rejected)
 *  6. Job state validation (only POSTED and QUOTING accepted; terminal/in-progress rejected)
 *  7. Self-quoting prevention (worker quoting own job rejected)
 *  8. Legacy null-owner jobs protected (cannot be quoted)
 *  9. Duplicate pending quote prevention
 * 10. Legitimate quote succeeds, persists in Room with authoritative UID, emits chat and notification
 * 11. Unauthenticated respondToQuote fails closed
 * 12. Non-owner cannot accept/reject quote (unauthorized caller fails closed)
 * 13. Legitimate job owner can accept/reject quote
 * 14. Job mismatch rejected
 * 15. Non-existent quote rejected
 * 16. Already terminal quote cannot be responded to again
 * 17. Terminal job states reject quote response
 * 18. Pure companion policies (isQuoteSubmissionAuthorized, isQuoteResponseAuthorized)
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class QuoteAuthorizationSecurityTest {

    private lateinit var db: AppDatabase
    private lateinit var repository: SkillsExchangeRepository

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        // GAP-026: acceptance now obtains its price from the server, so every test here supplies a
        // deterministic source. `FakePriceSource.pricing()` computes the approved policy the same way
        // `workerDeductedQuote.ts` does; `PricingPolicyParityTest` proves the two agree.
        repository = SkillsExchangeRepository(db, FirebaseService(), FakePriceSource.pricing())

        // Seed provider for foreign key compatibility if needed
        runBlocking {
            db.serviceProviderDao().insertProvider(
                ServiceProviderEntity(
                    id = "uid_worker",
                    name = "Verified Worker",
                    tagline = "Master Electrician",
                    category = "Electrical",
                    neighborhood = "Nakawa",
                    residenceYears = 5,
                    hourlyRate = 25000.0,
                    distanceMiles = 1.2,
                    rating = 4.9,
                    completedJobsCount = 28,
                    avgResponseTime = "15m",
                    isVerifiedResident = true,
                    isBackgroundChecked = true,
                    bio = "Certified technician",
                    skillsCsv = "Wiring,Repair",
                    latitude = 0.33,
                    longitude = 32.61,
                    endorsementsCount = 12
                )
            )
            // `notifications.userId` is a REAL foreign key onto `user_profiles(id)`, so any test
            // that persists a quote (which emits a NEW_QUOTE notification) must seed the worker
            // profile row first or Room throws SQLITE_CONSTRAINT_FOREIGNKEY.
            // The response path notifies the quoting worker (workerId FK on job_quotes, and the
            // notification userId FK), so seed both the worker and the client/owner profiles.
            db.userProfileDao().insertUserProfile(
                UserProfileEntity(
                    id = "uid_worker",
                    phoneNumber = "+256700000001",
                    fullName = "Verified Worker",
                    district = "Nakawa",
                    initialRole = "WORKER",
                    currentActiveMode = "WORKER",
                    workerKycStatus = "APPROVED",
                    isWorkerActivated = true,
                    trainingCompleted = true,
                    isOnboardingCompleted = true,
                    updatedAtTimestamp = 1000L
                )
            )
            db.userProfileDao().insertUserProfile(
                UserProfileEntity(
                    id = "uid_client",
                    phoneNumber = "+256700000002",
                    fullName = "Client Owner",
                    district = "Nakawa",
                    initialRole = "CLIENT",
                    currentActiveMode = "CLIENT",
                    workerKycStatus = "UNVERIFIED",
                    isWorkerActivated = false,
                    trainingCompleted = false,
                    isOnboardingCompleted = true,
                    updatedAtTimestamp = 1000L
                )
            )
        }
    }

    @After
    fun tearDown() {
        db.close()
    }

    private fun testJob(
        id: String = "job_1",
        status: String = JobStatus.POSTED.value,
        postedByUid: String? = "uid_client"
    ) = JobPostEntity(
        id = id,
        title = "Fix water pipe",
        category = "Plumbing",
        description = "Pipe burst in kitchen",
        postedByUid = postedByUid,
        postedByResident = "Client Resident",
        district = "Nakawa",
        budget = 50000.0,
        urgency = "Today",
        status = status,
        assignedProviderId = null,
        assignedProviderName = null,
        createdTimestamp = 1000L,
        estimatedHours = 2.0,
        materialsCost = 0.0,
        safetyFee = 0.0
    )

    private fun testQuote(
        id: String = "quote_1",
        jobId: String = "job_1",
        workerId: String = "uid_worker",
        status: String = "PENDING"
    ) = JobQuoteEntity(
        id = id,
        jobId = jobId,
        workerId = workerId,
        workerName = "Verified Worker",
        proposedRate = 25000.0,
        proposedHours = 2.0,
        totalQuoteMinor = 5_000_000L,
        notes = "Can fix today",
        status = status,
        submittedAt = 1000L,
        respondedAt = 0L
    )

    // =========================================================================
    // 1. AUTHENTICATION & IDENTITY (submitQuote)
    // =========================================================================

    @Test
    fun `test 1 unauthenticated submitQuote fails closed`() = runBlocking {
        db.jobPostDao().insertJob(testJob())

        // Public boundary called with no Firebase user attached
        val result = repository.submitQuote(
            jobId = "job_1",
            workerName = "Verified Worker",
            proposedRate = 25000.0,
            proposedHours = 2.0,
            notes = "Available now"
        )

        assertEquals(QuoteSubmissionResult.NotAuthenticated, result)
        assertTrue("No quote may be persisted when unauthenticated", db.jobQuoteDao().getQuotesForJob("job_1").first().isEmpty())
    }

    @Test
    fun `test 2 caller cannot spoof worker UID with synthetic or presentation strings`() = runBlocking {
        db.jobPostDao().insertJob(testJob())

        val spoofAttempts = listOf(
            null,
            "",
            "   ",
            "system",
            "unknown",
            "anonymous",
            "guest",
            "none",
            "user_default_me",
            "You (Nakawa)",
            "Robert K. (Sunnyside)"
        )

        for (fakeUid in spoofAttempts) {
            val result = repository.submitQuoteInternal(
                jobId = "job_1",
                workerUid = fakeUid,
                workerName = "Spoofer",
                proposedRate = 25000.0,
                proposedHours = 2.0,
                notes = "Spoofed identity"
            )
            assertEquals("Fake UID '$fakeUid' must be rejected", QuoteSubmissionResult.NotAuthenticated, result)
        }
        assertTrue("No quote may be inserted from spoofed UIDs", db.jobQuoteDao().getQuotesForJob("job_1").first().isEmpty())
    }

    // =========================================================================
    // 2. RATE & HOURS VALIDATION (submitQuote)
    // =========================================================================

    @Test
    fun `test 3 zero and negative rates are rejected`() = runBlocking {
        db.jobPostDao().insertJob(testJob())

        for (invalidRate in listOf(0.0, -1.0, -25000.0)) {
            val result = repository.submitQuoteInternal(
                jobId = "job_1",
                workerUid = "uid_worker",
                workerName = "Worker",
                proposedRate = invalidRate,
                proposedHours = 2.0,
                notes = "Invalid rate"
            )
            assertEquals("Rate $invalidRate must be rejected", QuoteSubmissionResult.InvalidRate, result)
        }
        assertTrue(db.jobQuoteDao().getQuotesForJob("job_1").first().isEmpty())
    }

    @Test
    fun `test 4 NaN and infinite rates are rejected`() = runBlocking {
        db.jobPostDao().insertJob(testJob())

        for (invalidRate in listOf(Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY)) {
            val result = repository.submitQuoteInternal(
                jobId = "job_1",
                workerUid = "uid_worker",
                workerName = "Worker",
                proposedRate = invalidRate,
                proposedHours = 2.0,
                notes = "Non-finite rate"
            )
            assertEquals(QuoteSubmissionResult.InvalidRate, result)
        }
        assertTrue(db.jobQuoteDao().getQuotesForJob("job_1").first().isEmpty())
    }

    @Test
    fun `test 5 zero and negative hours are rejected`() = runBlocking {
        db.jobPostDao().insertJob(testJob())

        for (invalidHours in listOf(0.0, -0.5, -5.0)) {
            val result = repository.submitQuoteInternal(
                jobId = "job_1",
                workerUid = "uid_worker",
                workerName = "Worker",
                proposedRate = 25000.0,
                proposedHours = invalidHours,
                notes = "Invalid hours"
            )
            assertEquals("Hours $invalidHours must be rejected", QuoteSubmissionResult.InvalidHours, result)
        }
        assertTrue(db.jobQuoteDao().getQuotesForJob("job_1").first().isEmpty())
    }

    @Test
    fun `test 6 NaN and infinite hours are rejected`() = runBlocking {
        db.jobPostDao().insertJob(testJob())

        for (invalidHours in listOf(Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY)) {
            val result = repository.submitQuoteInternal(
                jobId = "job_1",
                workerUid = "uid_worker",
                workerName = "Worker",
                proposedRate = 25000.0,
                proposedHours = invalidHours,
                notes = "Non-finite hours"
            )
            assertEquals(QuoteSubmissionResult.InvalidHours, result)
        }
        assertTrue(db.jobQuoteDao().getQuotesForJob("job_1").first().isEmpty())
    }

    // =========================================================================
    // 3. JOB EXISTENCE & STATE VALIDATION (submitQuote)
    // =========================================================================

    @Test
    fun `test 7 non-existent job is rejected`() = runBlocking {
        val result = repository.submitQuoteInternal(
            jobId = "job_non_existent",
            workerUid = "uid_worker",
            workerName = "Worker",
            proposedRate = 25000.0,
            proposedHours = 2.0,
            notes = "Non-existent"
        )
        assertEquals(QuoteSubmissionResult.JobNotFound, result)
    }

    @Test
    fun `test 8 non-quotable and terminal jobs are rejected`() = runBlocking {
        val nonQuotableStatuses = listOf(
            JobStatus.DRAFT,
            JobStatus.WORKER_SELECTED,
            JobStatus.ACCEPTED,
            JobStatus.WORKER_EN_ROUTE,
            JobStatus.ARRIVED,
            JobStatus.IN_PROGRESS,
            JobStatus.COMPLETED,
            JobStatus.PAYMENT_RELEASED,
            JobStatus.CANCELLED,
            JobStatus.DISPUTED,
            JobStatus.EXPIRED
        )

        for (status in nonQuotableStatuses) {
            db.jobPostDao().insertJob(testJob(id = "job_${status.value}", status = status.value))
            val result = repository.submitQuoteInternal(
                jobId = "job_${status.value}",
                workerUid = "uid_worker",
                workerName = "Worker",
                proposedRate = 25000.0,
                proposedHours = 2.0,
                notes = "Attempting to quote status ${status.value}"
            )
            assertEquals("Job status ${status.value} must not accept quotes", QuoteSubmissionResult.InvalidJobState, result)
        }
        assertTrue(db.jobQuoteDao().getQuotesByWorker("uid_worker").first().isEmpty())
    }

    // =========================================================================
    // 4. OWNERSHIP & SELF-QUOTING (submitQuote)
    // =========================================================================

    @Test
    fun `test 9 worker cannot quote own job`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_worker"))

        val result = repository.submitQuoteInternal(
            jobId = "job_1",
            workerUid = "uid_worker",
            workerName = "Self Quoter",
            proposedRate = 25000.0,
            proposedHours = 2.0,
            notes = "Quoting myself"
        )

        assertEquals(QuoteSubmissionResult.SelfQuoteForbidden, result)
        assertTrue(db.jobQuoteDao().getQuotesForJob("job_1").first().isEmpty())
    }

    @Test
    fun `test 10 legacy job with null owner cannot be quoted`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = null))

        val result = repository.submitQuoteInternal(
            jobId = "job_1",
            workerUid = "uid_worker",
            workerName = "Worker",
            proposedRate = 25000.0,
            proposedHours = 2.0,
            notes = "Quoting legacy job"
        )

        assertEquals(QuoteSubmissionResult.SelfQuoteForbidden, result)
        assertTrue(db.jobQuoteDao().getQuotesForJob("job_1").first().isEmpty())
    }

    // =========================================================================
    // 5. DUPLICATE PENDING QUOTES (submitQuote)
    // =========================================================================

    @Test
    fun `test 11 duplicate pending quote is rejected`() = runBlocking {
        db.jobPostDao().insertJob(testJob())

        val firstResult = repository.submitQuoteInternal(
            jobId = "job_1",
            workerUid = "uid_worker",
            workerName = "Worker",
            proposedRate = 25000.0,
            proposedHours = 2.0,
            notes = "First quote"
        )
        assertTrue(firstResult is QuoteSubmissionResult.Success)

        // Second submission while first is still PENDING
        val duplicateResult = repository.submitQuoteInternal(
            jobId = "job_1",
            workerUid = "uid_worker",
            workerName = "Worker",
            proposedRate = 30000.0,
            proposedHours = 1.5,
            notes = "Second quote"
        )
        assertEquals(QuoteSubmissionResult.DuplicatePendingQuote, duplicateResult)

        val quotes = db.jobQuoteDao().getQuotesForJob("job_1").first()
        assertEquals(1, quotes.size)
        assertEquals(25000.0, quotes[0].proposedRate, 0.001)
    }

    @Test
    fun `test 12 worker can submit new quote after previous quote was rejected`() = runBlocking {
        db.jobPostDao().insertJob(testJob())
        // Seed an existing rejected quote
        db.jobQuoteDao().insertQuote(testQuote(id = "quote_old", status = "REJECTED"))

        val result = repository.submitQuoteInternal(
            jobId = "job_1",
            workerUid = "uid_worker",
            workerName = "Worker",
            proposedRate = 22000.0,
            proposedHours = 2.0,
            notes = "Revised quote"
        )

        assertTrue(result is QuoteSubmissionResult.Success)
        val quotes = db.jobQuoteDao().getQuotesForJob("job_1").first()
        assertEquals(2, quotes.size)
    }

    // =========================================================================
    // 6. SUCCESSFUL SUBMISSION PERSISTENCE & SIDE EFFECTS (submitQuote)
    // =========================================================================

    @Test
    fun `test 13 legitimate quote succeeds with authoritative UID, chat message, and notification`() = runBlocking {
        db.jobPostDao().insertJob(testJob(status = JobStatus.POSTED.value))

        val result = repository.submitQuoteInternal(
            jobId = "job_1",
            workerUid = "uid_worker",
            workerName = "Verified Worker",
            proposedRate = 25000.0,
            proposedHours = 3.0,
            notes = "Can do it this afternoon"
        )

        assertTrue(result is QuoteSubmissionResult.Success)
        val quoteId = (result as QuoteSubmissionResult.Success).quoteId
        assertNotNull(quoteId)

        val quotes = db.jobQuoteDao().getQuotesForJob("job_1").first()
        assertEquals(1, quotes.size)
        val savedQuote = quotes[0]
        assertEquals(quoteId, savedQuote.id)
        assertEquals("job_1", savedQuote.jobId)
        assertEquals("uid_worker", savedQuote.workerId)
        assertEquals("Verified Worker", savedQuote.workerName)
        assertEquals(25000.0, savedQuote.proposedRate, 0.001)
        assertEquals(3.0, savedQuote.proposedHours, 0.001)
        assertEquals(7_500_000L, savedQuote.totalQuoteMinor)
        assertEquals("PENDING", savedQuote.status)

        // Verify Chat message was inserted with F5 senderId = uid_worker
        val messages = db.chatMessageDao().getMessagesForJob("job_1").first()
        assertEquals(1, messages.size)
        assertEquals("uid_worker", messages[0].senderId)
        assertTrue(messages[0].message.contains("UGX 75,000.00"))

        // Verify Notification was created
        val notifs = db.notificationDao().getNotificationsForUser("uid_worker").first()
        assertEquals(1, notifs.size)
        assertEquals("NEW_QUOTE", notifs[0].type)
    }

    @Test
    fun `quote total is converted to minor units and overflow is refused`() = runBlocking {
        db.jobPostDao().insertJob(testJob(status = JobStatus.POSTED.value))
        val overflow = repository.submitQuoteInternal("job_1", "uid_worker", "Worker", 1e300, 2.0, "")
        assertTrue(overflow is QuoteSubmissionResult.InvalidRate)
        assertEquals(0, db.jobQuoteDao().getQuotesForJob("job_1").first().size)
        val success = repository.submitQuoteInternal("job_1", "uid_worker", "Worker", 1.125, 1.0, "")
        assertTrue(success is QuoteSubmissionResult.Success)
        assertEquals(113L, db.jobQuoteDao().getQuotesForJob("job_1").first().single().totalQuoteMinor)
        val message = db.chatMessageDao().getMessagesForJob("job_1").first().single().message
        assertTrue(message.contains("UGX 1.13"))
        assertTrue(message.contains("UGX 1.125/hr"))
    }

    @Test
    fun `quote ids are unique so two submissions in one millisecond cannot overwrite each other`() = runBlocking {
        // R04: `quote_${System.currentTimeMillis()}` collided for a worker submitting two quotes in
        // the same millisecond (two devices, or a retry after a slow write). insertQuote is an IGNORE
        // then UPDATE, so the second quote silently replaced the first: one quote existed, two were
        // submitted, and the job owner saw only the survivor.
        db.jobPostDao().insertJob(testJob(id = "job_1", status = JobStatus.POSTED.value))
        db.jobPostDao().insertJob(testJob(id = "job_2", status = JobStatus.POSTED.value))
        val first = repository.submitQuoteInternal("job_1", "uid_worker", "Worker", 25_000.0, 2.0, "first")
        val second = repository.submitQuoteInternal("job_2", "uid_worker", "Worker", 30_000.0, 1.0, "second")
        val firstId = (first as QuoteSubmissionResult.Success).quoteId
        val secondId = (second as QuoteSubmissionResult.Success).quoteId
        assertTrue("two submissions shared an id: $firstId", firstId != secondId)
        // The client receives the quote id and re-reads the row by it, so the prefix must survive.
        for (id in listOf(firstId, secondId)) {
            assertTrue("quote ids must keep the repo's quote_ prefix: $id", id.startsWith("quote_"))
        }
        // Both rows survive, each bound to its own job and its own amount.
        val onJob1 = db.jobQuoteDao().getQuotesForJob("job_1").first().single()
        val onJob2 = db.jobQuoteDao().getQuotesForJob("job_2").first().single()
        assertEquals(firstId, onJob1.id)
        assertEquals(5_000_000L, onJob1.totalQuoteMinor)
        assertEquals(secondId, onJob2.id)
        assertEquals(3_000_000L, onJob2.totalQuoteMinor)
        // Chat is ordered by `id ASC`, so the message id must remain time-ordered: a pure UUID as the
        // whole id would shuffle the transcript. The prefix must stay a fixed-width millisecond value.
        val messages = db.chatMessageDao().getMessagesForJob("job_1").first()
        val messageId = messages.single().id
        val stamp = messageId.removePrefix("msg_").substringBefore('_')
        assertEquals("message id must keep a millisecond prefix: $messageId", 13, stamp.length)
        assertTrue("message id must carry a unique suffix: $messageId", messageId.substringAfter('_').isNotBlank())
    }

    @Test
    fun `appendSystemChatMessage keeps every message when two land in the same millisecond`() = runBlocking {
        // R04: the id was `msg_<millis>_system` — a constant for any two messages written in the same
        // millisecond. `insertMessage` is OnConflictStrategy.REPLACE, so the second call replaced the
        // first and a dispute/emergency outcome silently vanished from the transcript. Two distinct
        // outcomes in one tick is the ordinary case, not a stress case: the drain loop appends them
        // back to back.
        db.jobPostDao().insertJob(testJob(id = "job_drain", status = JobStatus.POSTED.value))
        repository.appendSystemChatMessage("job_drain", "System", "payment failed")
        repository.appendSystemChatMessage("job_drain", "System", "retry queued")
        val messages = db.chatMessageDao().getMessagesForJob("job_drain").first()
        assertEquals(
            "both system messages must survive: ${messages.map { it.message }}",
            2,
            messages.size
        )
        assertEquals(setOf("payment failed", "retry queued"), messages.map { it.message }.toSet())
        // Ordering is by id ASC, so the stamp must still lead. Fixed width keeps same-tick ordering stable.
        messages.forEach { message ->
            val stamp = message.id.removePrefix("msg_").substringBefore('_')
            assertEquals("message id must keep a 13-digit millisecond prefix: ${message.id}", 13, stamp.length)
            assertTrue("message id must stay unique: ${message.id}", message.id.substringAfter('_').isNotBlank())
        }
        assertEquals("all ids must differ", messages.map { it.id }.toSet().size, messages.size)
    }

    @Test
    fun `test 14 QUOTING status also accepts quotes`() = runBlocking {
        db.jobPostDao().insertJob(testJob(status = JobStatus.QUOTING.value))

        val result = repository.submitQuoteInternal(
            jobId = "job_1",
            workerUid = "uid_worker",
            workerName = "Worker",
            proposedRate = 20000.0,
            proposedHours = 1.0,
            notes = "Quick fix"
        )
        assertTrue(result is QuoteSubmissionResult.Success)
    }

    // =========================================================================
    // 7. QUOTE RESPONSE AUTHORIZATION (respondToQuote)
    // =========================================================================

    @Test
    fun `test 15 unauthenticated respondToQuote fails closed`() = runBlocking {
        db.jobPostDao().insertJob(testJob())
        db.jobQuoteDao().insertQuote(testQuote())

        val result = repository.respondToQuote(
            quoteId = "quote_1",
            jobId = "job_1",
            accept = true
        )

        assertEquals(QuoteResponseResult.NotAuthenticated, result)
        assertEquals("PENDING", db.jobQuoteDao().getQuoteById("quote_1")?.status)
    }

    @Test
    fun `test 16 stranger cannot accept or reject quotes`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote())

        val strangerResult = repository.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_1",
            actorUid = "uid_stranger",
            accept = true
        )

        assertEquals(QuoteResponseResult.NotAuthorized, strangerResult)
        assertEquals("PENDING", db.jobQuoteDao().getQuoteById("quote_1")?.status)

        // Even worker who submitted quote cannot accept their own quote
        val workerResult = repository.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_1",
            actorUid = "uid_worker",
            accept = true
        )
        assertEquals(QuoteResponseResult.NotAuthorized, workerResult)
        assertEquals("PENDING", db.jobQuoteDao().getQuoteById("quote_1")?.status)
    }

    @Test
    fun `legacy quote requiring amount review cannot be accepted`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote(status = "AMOUNT_REVIEW_REQUIRED"))
        val result = repository.respondToQuoteInternal("quote_1", "job_1", "uid_client", true)
        assertEquals(QuoteResponseResult.QuoteAlreadyTerminal, result)
        assertEquals("AMOUNT_REVIEW_REQUIRED", db.jobQuoteDao().getQuoteById("quote_1")?.status)
    }

    @Test
    fun `legacy invalid quote totals are not accepted or reported as success`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        for ((index, amount) in listOf(0L, -1L, 9_007_199_254_740_992L).withIndex()) {
            val id = "invalid_$index"
            db.jobQuoteDao().insertQuote(testQuote(id = id).copy(totalQuoteMinor = amount))
            assertEquals(QuoteResponseResult.QuoteAmountNeedsReview,
                repository.respondToQuoteInternal(id, "job_1", "uid_client", true))
            assertEquals("PENDING", db.jobQuoteDao().getQuoteById(id)!!.status)
            assertEquals(amount, db.jobQuoteDao().getQuoteById(id)!!.totalQuoteMinor)
        }
        assertTrue(db.notificationDao().getNotificationsForUser("uid_worker").first().isEmpty())
        // Rejecting an invalid pending quote does not purport to accept its amount.
        assertEquals(QuoteResponseResult.Success,
            repository.respondToQuoteInternal("invalid_0", "job_1", "uid_client", false))
        assertEquals("REJECTED", db.jobQuoteDao().getQuoteById("invalid_0")!!.status)
    }

    @Test
    fun `acceptance compare and swap rejects stale quote amount or rate`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote())
        assertEquals(0, db.jobQuoteDao().updateQuoteStatus("quote_1", "ACCEPTED",
            expectedTotalMinor = 4_999_999L, expectedRate = 25_000.0, expectedHours = 2.0,
            expectedJobId = "job_1", expectedWorkerId = "uid_worker", expectedWorkerName = "Verified Worker",
            expectedNotes = "Can fix today", expectedSubmittedAt = 1000L))
        assertEquals(0, db.jobQuoteDao().updateQuoteStatus("quote_1", "ACCEPTED",
            expectedTotalMinor = 5_000_000L, expectedRate = 24_999.0, expectedHours = 2.0,
            expectedJobId = "job_1", expectedWorkerId = "uid_worker", expectedWorkerName = "Verified Worker",
            expectedNotes = "Can fix today", expectedSubmittedAt = 1000L))
        assertEquals(0, db.jobQuoteDao().updateQuoteStatus("quote_1", "ACCEPTED",
            expectedTotalMinor = 5_000_000L, expectedRate = 25_000.0, expectedHours = 2.0,
            expectedJobId = "job_1", expectedWorkerId = "uid_worker", expectedWorkerName = "Verified Worker",
            expectedNotes = "old terms", expectedSubmittedAt = 1000L))
        assertEquals("PENDING", db.jobQuoteDao().getQuoteById("quote_1")!!.status)
        assertEquals(1, db.jobQuoteDao().updateQuoteStatus("quote_1", "ACCEPTED",
            expectedTotalMinor = 5_000_000L, expectedRate = 25_000.0, expectedHours = 2.0,
            expectedJobId = "job_1", expectedWorkerId = "uid_worker", expectedWorkerName = "Verified Worker",
            expectedNotes = "Can fix today", expectedSubmittedAt = 1000L))
    }

    @Test
    fun `acceptance refuses terms changed since user selected them`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        val original = testQuote()
        val shown = com.example.data.repository.QuoteApproval.from(original)
        val changed = listOf(
            original.copy(totalQuoteMinor = 5_000_001L),
            original.copy(proposedRate = 25_001.0),
            original.copy(proposedHours = 2.5),
            original.copy(notes = "Different scope"),
            original.copy(workerName = "Different name"),
            original.copy(submittedAt = 1001L)
        )
        for (newQuote in changed) {
            db.jobQuoteDao().insertQuote(newQuote)
            assertEquals(QuoteResponseResult.QuoteChanged,
                repository.respondToQuoteInternal("quote_1", "job_1", "uid_client", true, shown))
            assertEquals("PENDING", db.jobQuoteDao().getQuoteById("quote_1")!!.status)
        }
        db.jobQuoteDao().insertQuote(original)
        assertEquals(QuoteResponseResult.QuoteChanged,
            repository.respondToQuoteInternal("quote_1", "job_1", "uid_client", true))
        assertTrue(db.notificationDao().getNotificationsForUser("uid_worker").first().isEmpty())
    }

    @Test
    fun `test 17 legitimate job owner can accept quote`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote())

        val result = repository.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_1",
            actorUid = "uid_client",
            accept = true,
            shownTerms = com.example.data.repository.QuoteApproval.from(testQuote())
        )

        assertEquals(QuoteResponseResult.Success, result)
        assertEquals("ACCEPTED", db.jobQuoteDao().getQuoteById("quote_1")?.status)
        // Local acceptance changes the quote, not the job assignment; do not claim otherwise.
        assertEquals(null, db.jobPostDao().getJobById("job_1")?.assignedProviderId)
        val message = db.chatMessageDao().getMessagesForJob("job_1").first().single().message
        assertEquals("✅ Quote accepted.", message)

        // Notification delivered to worker
        val notifs = db.notificationDao().getNotificationsForUser("uid_worker").first()
        assertEquals(1, notifs.size)
        assertEquals("QUOTE_ACCEPTED", notifs[0].type)
    }

    @Test
    fun `acceptance stores the SERVER's breakdown, not a locally derived one`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote())

        // The server here returns figures a local calculation would never produce: materials are
        // present and the deductions are deliberately not 10%. If acceptance were still pricing on the
        // device, the job would show 5,000,000 / 500,000 and this test would fail. Every number below
        // must appear verbatim on the job, which is only true if the response is what gets written.
        val serverFigures = com.example.data.remote.ServerPricing(
            policyVersion = "worker-deducted-v1",
            laborAmount = 4_000_000L,
            materialsAmount = 1_000_000L,
            customerTotal = 5_000_000L,
            customerPlatformFee = 0L,
            commissionAmount = 200_000L,
            maintenanceAmount = 200_000L,
            totalWorkerDeduction = 400_000L,
            workerGrossEarnings = 5_000_000L,
            workerNetEarnings = 4_600_000L,
        )
        val server = FakePriceSource.returning(serverFigures)
        val priced = SkillsExchangeRepository(db, FirebaseService(), server)

        val result = priced.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_1",
            actorUid = "uid_client",
            accept = true,
            shownTerms = com.example.data.repository.QuoteApproval.from(testQuote())
        )

        assertEquals(QuoteResponseResult.Success, result)
        val job = db.jobPostDao().getJobById("job_1")!!
        assertEquals(5_000_000.0, job.grandTotal, 0.001)
        assertEquals(4_000_000.0, job.laborTotal, 0.001)      // the fee base, from the server
        assertEquals(1_000_000.0, job.materialsSubtotal, 0.001)
        assertEquals(0.0, job.platformFee, 0.001)             // no customer fee under D-2026-11-24-48

        // Exactly one call, for the quote's own amounts -- the operands are all the server gets, and
        // nothing here carries a rate. `testQuote` is 25,000 x 2h = 50,000 UGX labour against a
        // 5,000,000-cent (50,000 UGX) total, so materials are zero. Without the cents-to-shillings
        // conversion this would log materials of 4,950,000 and fail here.
        assertEquals(listOf(50_000L to 0L), server.recordedCalls)
    }

    @Test
    fun `acceptance FAILS CLOSED when the server refuses to price`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote())

        val refusing = SkillsExchangeRepository(
            db, FirebaseService(),
            FakePriceSource.refusing("This quote cannot be priced. Ask the worker to resubmit.")
        )

        val result = refusing.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_1",
            actorUid = "uid_client",
            accept = true,
            shownTerms = com.example.data.repository.QuoteApproval.from(testQuote())
        )

        // The whole point of GAP-026: a refusal is a visible failure with the server's own words, not
        // a silently accepted quote and not a locally-invented price.
        assertTrue("expected PriceUnavailable, got $result",
            result is QuoteResponseResult.PriceUnavailable)
        assertEquals("This quote cannot be priced. Ask the worker to resubmit.",
            (result as QuoteResponseResult.PriceUnavailable).reason)

        // Nothing was accepted, nothing was priced, nothing was announced.
        assertEquals("PENDING", db.jobQuoteDao().getQuoteById("quote_1")?.status)
        // The job keeps the untouched defaults from `testJob`, not a zeroed or locally-guessed price:
        // a refusal must leave the record exactly as it was.
        val job = db.jobPostDao().getJobById("job_1")!!
        assertEquals(120.0, job.grandTotal, 0.001)
        assertEquals(120.0, job.laborTotal, 0.001)
        assertEquals(0.0, job.materialsSubtotal, 0.001)
        assertTrue("a refused acceptance must not be announced to the worker",
            db.notificationDao().getNotificationsForUser("uid_worker").first().isEmpty())
        assertTrue("a refused acceptance must not post a system message",
            db.chatMessageDao().getMessagesForJob("job_1").first().isEmpty())
    }

    @Test
    fun `a duplicate acceptance cannot overwrite the price the first one committed`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote())

        // First acceptance prices at 50,000 labour.
        val first = SkillsExchangeRepository(db, FirebaseService(), FakePriceSource.pricing())
        assertEquals(QuoteResponseResult.Success, first.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_1",
            actorUid = "uid_client",
            accept = true,
            shownTerms = com.example.data.repository.QuoteApproval.from(testQuote())
        ))
        val committed = db.jobPostDao().getJobById("job_1")!!
        assertEquals(50_000.0, committed.laborTotal, 0.001)
        assertEquals(50_000.0, committed.grandTotal, 0.001)

        // Second acceptance, from a server that would price it differently. This is the retry a user
        // produces by double-tapping, or a second device racing the first. It must not re-price: the
        // quote is no longer PENDING, so `updateQuoteStatus` matches no row and the transaction aborts
        // -- which is what stops the second response reaching the job.
        val other = com.example.data.remote.ServerPricing(
            policyVersion = "worker-deducted-v1",
            laborAmount = 900_000L,
            materialsAmount = 0L,
            customerTotal = 900_000L,
            customerPlatformFee = 0L,
            commissionAmount = 45_000L,
            maintenanceAmount = 45_000L,
            totalWorkerDeduction = 90_000L,
            workerGrossEarnings = 900_000L,
            workerNetEarnings = 810_000L,
        )
        val second = SkillsExchangeRepository(db, FirebaseService(), FakePriceSource.returning(other))
        assertEquals(QuoteResponseResult.QuoteAlreadyTerminal, second.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_1",
            actorUid = "uid_client",
            accept = true,
            shownTerms = com.example.data.repository.QuoteApproval.from(testQuote())
        ))

        // The committed price is untouched: money that was already promised cannot be moved by a
        // repeated request, which is the property that matters more than the refusal code.
        val after = db.jobPostDao().getJobById("job_1")!!
        assertEquals(50_000.0, after.laborTotal, 0.001)
        assertEquals(50_000.0, after.grandTotal, 0.001)
        assertEquals("ACCEPTED", db.jobQuoteDao().getQuoteById("quote_1")?.status)
        // And exactly one notification: a duplicate must not tell the worker twice.
        assertEquals(1, db.notificationDao().getNotificationsForUser("uid_worker").first().size)
    }

    @Test
    fun `test 18 legitimate job owner can reject quote`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote())

        val result = repository.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_1",
            actorUid = "uid_client",
            accept = false
        )

        assertEquals(QuoteResponseResult.Success, result)
        assertEquals("REJECTED", db.jobQuoteDao().getQuoteById("quote_1")?.status)

        val notifs = db.notificationDao().getNotificationsForUser("uid_worker").first()
        assertEquals(1, notifs.size)
        assertEquals("QUOTE_REJECTED", notifs[0].type)
    }

    @Test
    fun `test 19 quote cannot be responded to on mismatched jobId`() = runBlocking {
        db.jobPostDao().insertJob(testJob(id = "job_1", postedByUid = "uid_client"))
        db.jobPostDao().insertJob(testJob(id = "job_2", postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote(id = "quote_1", jobId = "job_1"))

        val result = repository.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_2", // wrong job
            actorUid = "uid_client",
            accept = true
        )

        assertEquals(QuoteResponseResult.JobMismatch, result)
        assertEquals("PENDING", db.jobQuoteDao().getQuoteById("quote_1")?.status)
    }

    @Test
    fun `test 20 non-existent quote returns QuoteNotFound`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))

        val result = repository.respondToQuoteInternal(
            quoteId = "quote_missing",
            jobId = "job_1",
            actorUid = "uid_client",
            accept = true
        )

        assertEquals(QuoteResponseResult.QuoteNotFound, result)
    }

    @Test
    fun `test 21 already terminal quote cannot be modified again`() = runBlocking {
        db.jobPostDao().insertJob(testJob(postedByUid = "uid_client"))
        db.jobQuoteDao().insertQuote(testQuote(id = "quote_1", status = "ACCEPTED"))

        val result = repository.respondToQuoteInternal(
            quoteId = "quote_1",
            jobId = "job_1",
            actorUid = "uid_client",
            accept = false
        )

        assertEquals(QuoteResponseResult.QuoteAlreadyTerminal, result)
        assertEquals("ACCEPTED", db.jobQuoteDao().getQuoteById("quote_1")?.status)
    }

    @Test
    fun `test 22 quote cannot be responded to on cancelled or completed jobs`() = runBlocking {
        for (terminalStatus in listOf(JobStatus.CANCELLED, JobStatus.COMPLETED, JobStatus.EXPIRED, JobStatus.PAYMENT_RELEASED)) {
            db.jobPostDao().insertJob(testJob(id = "job_${terminalStatus.value}", status = terminalStatus.value, postedByUid = "uid_client"))
            db.jobQuoteDao().insertQuote(testQuote(id = "quote_${terminalStatus.value}", jobId = "job_${terminalStatus.value}"))

            val result = repository.respondToQuoteInternal(
                quoteId = "quote_${terminalStatus.value}",
                jobId = "job_${terminalStatus.value}",
                actorUid = "uid_client",
                accept = true
            )

            assertEquals(QuoteResponseResult.InvalidJobState, result)
            assertEquals("PENDING", db.jobQuoteDao().getQuoteById("quote_${terminalStatus.value}")?.status)
        }
    }

    @Test
    fun `quote acceptance refuses local job changes while waiting for server pricing`() = runBlocking {
        for ((index, change) in listOf("cancel", "assignment", "price", "escrow").withIndex()) {
            val jobId = "job_stale_$index"
            val quoteId = "quote_stale_$index"
            db.jobPostDao().insertJob(testJob(id = jobId, postedByUid = "uid_client"))
            val quote = testQuote(id = quoteId, jobId = jobId)
            db.jobQuoteDao().insertQuote(quote)
            val changingPriceSource = object : com.example.data.pricing.PriceSource {
                override suspend fun price(laborTotal: Long, materialsSubtotal: Long): com.example.data.remote.ServerPricingResult {
                    val current = db.jobPostDao().getJobById(jobId)!!
                    db.jobPostDao().insertJob(when (change) {
                        "cancel" -> current.copy(status = "CANCELLED")
                        "assignment" -> current.copy(assignedProviderUid = "another_worker")
                        "price" -> current.copy(grandTotal = current.grandTotal + 1)
                        else -> current.copy(escrowStatus = "FUNDS_LOCKED_IN_ESCROW")
                    })
                    return FakePriceSource.pricing().price(laborTotal, materialsSubtotal)
                }
            }
            val changing = SkillsExchangeRepository(db, FirebaseService(), changingPriceSource)
            val result = changing.respondToQuoteInternal(quoteId, jobId, "uid_client", true,
                com.example.data.repository.QuoteApproval.from(quote))
            assertEquals("job change $change", QuoteResponseResult.QuoteChanged, result)
            assertEquals("PENDING", db.jobQuoteDao().getQuoteById(quoteId)?.status)
            val after = db.jobPostDao().getJobById(jobId)!!
            when (change) {
                "cancel" -> assertEquals("CANCELLED", after.status)
                "assignment" -> assertEquals("another_worker", after.assignedProviderUid)
                "price" -> assertEquals(121.0, after.grandTotal, 0.001)
                else -> assertEquals("FUNDS_LOCKED_IN_ESCROW", after.escrowStatus)
            }
        }
    }

    @Test
    fun `quote responses fail closed on terminal labels and unknown job statuses`() = runBlocking {
        for ((index, status) in listOf("Review", "Completed", "Cancelled", "Expired", "Payment Released", "unrecognized").withIndex()) {
            val jobId = "job_label_$index"
            val quoteId = "quote_label_$index"
            db.jobPostDao().insertJob(testJob(id = jobId, status = status, postedByUid = "uid_client"))
            db.jobQuoteDao().insertQuote(testQuote(id = quoteId, jobId = jobId))
            val result = repository.respondToQuoteInternal(quoteId, jobId, "uid_client", true)
            assertEquals("status $status", QuoteResponseResult.InvalidJobState, result)
            assertEquals("PENDING", db.jobQuoteDao().getQuoteById(quoteId)?.status)
        }
    }

    @Test
    fun `quote submission recognizes posted display labels but not unknown or terminal states`() = runBlocking {
        for ((index, status) in listOf("Requested", "Quoted").withIndex()) {
            val jobId = "job_posted_label_$index"
            val job = testJob(id = jobId, status = status, postedByUid = "uid_client")
            db.jobPostDao().insertJob(job)
            assertTrue(SkillsExchangeRepository.isQuoteSubmissionAuthorized("uid_worker", job))
            val result = repository.submitQuoteInternal(jobId, "uid_worker", "Worker", 25000.0, 2.0, "")
            assertTrue("status $status", result is QuoteSubmissionResult.Success)
        }
        for (status in listOf("Review", "Cancelled", "unknown")) {
            assertFalse(SkillsExchangeRepository.isQuoteSubmissionAuthorized("uid_worker", testJob(status = status)))
        }
    }

    @Test
    fun `quote acceptance refuses escrow that may already be moving`() = runBlocking {
        for ((index, escrow) in listOf("DEPOSIT_PROMPTED", "FUNDS_LOCKED_IN_ESCROW", "REFUNDED", "unknown").withIndex()) {
            val jobId = "job_escrow_$index"
            val quoteId = "quote_escrow_$index"
            db.jobPostDao().insertJob(testJob(id = jobId).copy(escrowStatus = escrow))
            db.jobQuoteDao().insertQuote(testQuote(id = quoteId, jobId = jobId))
            assertEquals(QuoteResponseResult.InvalidJobState,
                repository.respondToQuoteInternal(quoteId, jobId, "uid_client", true))
            assertEquals("PENDING", db.jobQuoteDao().getQuoteById(quoteId)?.status)
        }
    }

    // =========================================================================
    // 8. PURE POLICY UNIT TESTS
    // =========================================================================

    @Test
    fun `test 23 pure quote submission policy correctly authorizes legitimate inputs`() {
        val quotableJob = testJob(status = JobStatus.POSTED.value, postedByUid = "uid_client")

        assertTrue(
            SkillsExchangeRepository.isQuoteSubmissionAuthorized("uid_worker", quotableJob)
        )
        // Self-quoting denied
        assertFalse(
            SkillsExchangeRepository.isQuoteSubmissionAuthorized("uid_client", quotableJob)
        )
        // Legacy job with null postedByUid denied
        assertFalse(
            SkillsExchangeRepository.isQuoteSubmissionAuthorized("uid_worker", testJob(postedByUid = null))
        )
        // Terminal job denied
        assertFalse(
            SkillsExchangeRepository.isQuoteSubmissionAuthorized("uid_worker", testJob(status = JobStatus.CANCELLED.value))
        )
        // Synthetic / unauthenticated actor denied
        assertFalse(
            SkillsExchangeRepository.isQuoteSubmissionAuthorized(null, quotableJob)
        )
        assertFalse(
            SkillsExchangeRepository.isQuoteSubmissionAuthorized("system", quotableJob)
        )
    }

    @Test
    fun `test 24 pure quote response policy correctly authorizes owner only`() {
        val job = testJob(status = JobStatus.POSTED.value, postedByUid = "uid_client")
        val quote = testQuote(jobId = "job_1", status = "PENDING")

        // Owner authorized
        assertTrue(
            SkillsExchangeRepository.isQuoteResponseAuthorized("uid_client", job, quote)
        )
        // Non-owner stranger denied
        assertFalse(
            SkillsExchangeRepository.isQuoteResponseAuthorized("uid_stranger", job, quote)
        )
        // Worker who quoted denied
        assertFalse(
            SkillsExchangeRepository.isQuoteResponseAuthorized("uid_worker", job, quote)
        )
        // Mismatched job denied
        assertFalse(
            SkillsExchangeRepository.isQuoteResponseAuthorized("uid_client", job, testQuote(jobId = "other_job"))
        )
        // Already terminal quote denied
        assertFalse(
            SkillsExchangeRepository.isQuoteResponseAuthorized("uid_client", job, testQuote(status = "ACCEPTED"))
        )
        // Cancelled job denied
        assertFalse(
            SkillsExchangeRepository.isQuoteResponseAuthorized("uid_client", testJob(status = JobStatus.CANCELLED.value), quote)
        )
    }
}

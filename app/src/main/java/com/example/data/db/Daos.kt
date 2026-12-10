package com.example.data.db

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface ServiceProviderDao {
    /**
     * R04-P2-06: the marketplace listing is scoped to providers the directory may show —
     * only a provider whose KYC is APPROVED is visible. Unverified/rejected rows stay on the
     * device for the owner's own screens but never enter the browse feed.
     */
    @Query("SELECT * FROM service_providers WHERE kycStatus = 'APPROVED' ORDER BY rating DESC LIMIT 500")
    fun getApprovedProviders(): Flow<List<ServiceProviderEntity>>

    /**
     * R04-P2-06: DEVICE-LOCAL and unfiltered. It exists for seeding and maintenance only; it is
     * not a viewer-scoped read and must not back a user-facing list or an authorization decision.
     */
    @Deprecated("Unscoped local read: use getApprovedProviders() for anything user-facing.")
    @Query("SELECT * FROM service_providers LIMIT 500")
    fun getAllProviders(): Flow<List<ServiceProviderEntity>>

    @Query("SELECT * FROM service_providers WHERE id = :providerId LIMIT 500")
    suspend fun getProviderById(providerId: String): ServiceProviderEntity?

    // Preserve dependent jobs, quotes and their recovery records on updates.
    @Upsert
    suspend fun insertProvider(provider: ServiceProviderEntity)

    @Upsert
    suspend fun insertProviders(providers: List<ServiceProviderEntity>)

    @Query("UPDATE service_providers SET endorsementsCount = endorsementsCount + 1 WHERE id = :providerId")
    suspend fun incrementEndorsements(providerId: String)

    @Query("""DELETE FROM service_providers WHERE NOT EXISTS (
        SELECT 1 FROM job_quotes JOIN quote_amount_recovery ON quote_amount_recovery.quoteId = job_quotes.id
        WHERE job_quotes.workerId = service_providers.id)""")
    suspend fun clearAll()
}

@Dao
interface SkillEndorsementDao {
    @Query("SELECT * FROM skill_endorsements WHERE providerId = :providerId LIMIT 100")
    fun getEndorsementsForProvider(providerId: String): Flow<List<SkillEndorsementEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertEndorsement(endorsement: SkillEndorsementEntity)

    @Query("DELETE FROM skill_endorsements")
    suspend fun clearAll()
}

@Dao
interface JobPostDao {
    @Query("SELECT * FROM job_posts WHERE postedByUid = :uid ORDER BY createdTimestamp DESC LIMIT 200")
    fun getJobsPostedBy(uid: String): Flow<List<JobPostEntity>>

    /**
     * C2-2 Fix #4 (F4): jobs with NO trustworthy owner (created before the `postedByUid` column
     * existed). They belong to nobody and must never surface as "my jobs" for any account.
     */
    @Query("SELECT * FROM job_posts WHERE postedByUid IS NULL ORDER BY createdTimestamp DESC LIMIT 200")
    fun getJobsWithUnknownOwner(): Flow<List<JobPostEntity>>

    /**
     * R04-P2-06: the job feed a given viewer may see. Open work is public; anything else is only
     * visible to the resident who posted it or the worker assigned to it. Rows with an unknown
     * owner (created before authorship existed) stay visible for local display but are never
     * treated as anybody's job by the authorization paths.
     */
    @Query(
        "SELECT * FROM job_posts WHERE status IN ('POSTED', 'QUOTING') " +
            "OR postedByUid = :viewerUid OR assignedProviderUid = :viewerUid " +
            "OR postedByUid IS NULL ORDER BY createdTimestamp DESC LIMIT 200"
    )
    fun getJobsVisibleTo(viewerUid: String): Flow<List<JobPostEntity>>

    /**
     * R04-P2-06: DEVICE-LOCAL and unfiltered. Maintenance/seeding only — every user-facing list
     * and every authorization decision goes through [getJobsVisibleTo] or [getJobById].
     */
    @Deprecated("Unscoped local read: use getJobsVisibleTo(viewerUid) for anything user-facing.")
    @Query("SELECT * FROM job_posts ORDER BY createdTimestamp DESC LIMIT 200")
    fun getAllJobs(): Flow<List<JobPostEntity>>

    /**
     * C2-2 job-status authorization: the authorization boundary must load the REAL job row to
     * establish the actor's relationship to it (`postedByUid`, `assignedProviderId`). Callers
     * cannot supply the job, so a caller cannot assert an ownership relationship of its choosing.
     */
    @Query("SELECT * FROM job_posts WHERE id = :jobId LIMIT 1")
    suspend fun getJobById(jobId: String): JobPostEntity?

    // REPLACE deletes and recreates the parent, cascading into dependent recovery records.
    @Upsert
    suspend fun insertJob(job: JobPostEntity)

    @Upsert
    suspend fun insertJobs(jobs: List<JobPostEntity>)

    @Query("UPDATE job_posts SET status = :status WHERE id = :jobId")
    suspend fun updateJobStatus(jobId: String, status: String)

    /**
     * F-10.2 / F-10.3 / F-11.2: the catalogue-hire path.
     *
     * This is the ONLY writer that used to leave a job's canonical worker identity unset. It writes
     * `assignedProviderId` (a catalogue id such as `prov_1`) and never `assignedProviderUid`, while
     * `getJobsVisibleTo` keys "my assigned work" on `assignedProviderUid` — so a job hired this way
     * was invisible to the worker and stuck in a state the open-work branch does not show either.
     * It also set the raw display strings `'Accepted'` / `'DEPOSIT_PROMPTED'` directly in SQL,
     * bypassing `JobStatusVocabulary` and the transition guard entirely.
     *
     * `workerUid` is now passed explicitly. Under the current product a catalogue row is seed data
     * with no account behind it, so callers may pass a null UID — the row is still assigned for
     * display — but the value is no longer silently omitted: the caller must have resolved it or
     * decided there is none. The status is written through the canonical vocabulary so the stored
     * value is `ACCEPTED_FUNDED`, matching what the quote-acceptance path and the rules expect.
     *
     * UNCALLED as of this pass: it belonged to `hireProviderForJob`, the direct-hire path, and the UI
     * only offers "Request Job" -- hiring happens by accepting a quote, which goes through
     * `assignAcceptedQuoteWorker` (see N2). Kept as the documented shape of a direct hire so the
     * difference between the two assignment paths is visible rather than remembered.
     */
    @Query("UPDATE job_posts SET assignedProviderId = :providerId, assignedProviderUid = :workerUid, assignedProviderName = :providerName, status = :status, escrowStatus = :escrowStatus WHERE id = :jobId")
    suspend fun assignProvider(
        jobId: String,
        providerId: String,
        workerUid: String?,
        providerName: String,
        status: String,
        escrowStatus: String
    )

    @Query("UPDATE job_posts SET workerLatitude = :latitude, workerLongitude = :longitude, workerLocationUpdatedAt = :timestamp WHERE id = :jobId")
    suspend fun updateWorkerLocation(jobId: String, latitude: Double, longitude: Double, timestamp: Long = System.currentTimeMillis())

    @Query("UPDATE job_posts SET escrowStatus = :escrowStatus WHERE id = :jobId")
    suspend fun updateEscrowStatus(jobId: String, escrowStatus: String)

    /**
     * N1: apply the price the resident just ACCEPTED.
     *
     * The quote is the negotiated price, so it becomes what the job is charged at. Every component
     * is written together so the row can never hold a grand total that disagrees with its own
     * parts. `budget` moves with `grandTotal` because the payment sheet and the review screen read
     * them interchangeably.
     */
    @Query(
        "UPDATE job_posts SET grandTotal = :grandTotal, budget = :grandTotal, " +
            "laborTotal = :laborTotal, materialsSubtotal = :materialsSubtotal, " +
            "platformFee = :platformFee, laborRate = :laborRate, laborHours = :laborHours " +
            "WHERE id = :jobId"
    )
    suspend fun applyAcceptedQuotePrice(
        jobId: String,
        grandTotal: Double,
        laborTotal: Double,
        materialsSubtotal: Double,
        platformFee: Double,
        laborRate: Double,
        laborHours: Double
    )

    /**
     * N2: assign the worker whose QUOTE the resident just accepted.
     *
     * `assignedProviderUid` is the canonical authorization identity (H7 / AUDIT-A-SOS) and the key
     * `getJobsVisibleTo` uses, so leaving it NULL meant the hired worker could never see the job they
     * had been hired for. The quote-acceptance path — the one that actually prices the job and
     * notifies the worker — did not write it either. (An earlier version of this comment claimed
     * `hireProviderForJob` already did; it did not, which is why the defect survived N2. Both paths
     * write it now.)
     *
     * `quote.workerId` IS a Firebase UID (set from `resolveAuthoritativeUid` in `submitQuote`), so
     * it can be copied directly. `assignedProviderId` is a catalogue id and is deliberately left
     * alone here: a UID and a catalogue id are different identity classes and joining them would
     * reintroduce the identity-semantics bug that field exists to prevent.
     *
     * Only NULL-owner rows and rows with no existing assignment are touched; a job that is already
     * assigned to a different worker must not be silently reassigned by accepting a stale quote.
     */
    @Query(
        "UPDATE job_posts SET assignedProviderUid = :workerUid, assignedProviderName = :workerName " +
            "WHERE id = :jobId AND (assignedProviderUid IS NULL OR assignedProviderUid = '' " +
            "OR assignedProviderUid = :workerUid)"
    )
    suspend fun assignAcceptedQuoteWorker(jobId: String, workerUid: String, workerName: String): Int


    @Query("UPDATE job_posts SET emergencyAddonRequested = :requested, emergencyAddonAmount = :amount, emergencyAddonReason = :reason, emergencyAddonStatus = :status WHERE id = :jobId")
    suspend fun updateEmergencyAddon(jobId: String, requested: Boolean, amount: Double, reason: String, status: String)

    @Query("UPDATE job_posts SET paymentChannel = :channel, momoPhoneNumber = :phone WHERE id = :jobId")
    suspend fun updatePaymentChannel(jobId: String, channel: String, phone: String)

    @Query("UPDATE job_posts SET isDoorstepVerified = 1, status = 'In Progress', escrowStatus = 'WORK_IN_PROGRESS' WHERE id = :jobId")
    suspend fun verifyDoorstepPin(jobId: String)

    @Query("UPDATE job_posts SET materialAdvanceRequested = :requested, materialAdvanceAmount = :amount, materialAdvanceStatus = :status, materialAdvanceReceiptUrl = :receiptUrl WHERE id = :jobId")
    suspend fun updateMaterialAdvance(jobId: String, requested: Boolean, amount: Double, status: String, receiptUrl: String)

    @Query("UPDATE job_posts SET isSosTriggered = :sosTriggered WHERE id = :jobId")
    suspend fun setSosAlert(jobId: String, sosTriggered: Boolean)

    @Query("UPDATE job_posts SET recurringContractProposal = :proposalJson, recurringNegotiatedRate = :negotiatedRate, recurringProposalStatus = :status WHERE id = :jobId")
    suspend fun updateRecurringProposal(jobId: String, proposalJson: String, negotiatedRate: Double, status: String)

    @Query("UPDATE job_posts SET recurringProposalStatus = :status WHERE id = :jobId")
    suspend fun updateRecurringProposalStatus(jobId: String, status: String)

    // A job with retained quote/dispute recovery cannot be removed by logout cache clearing.
    @Query("""DELETE FROM job_posts WHERE NOT EXISTS (
        SELECT 1 FROM job_quotes JOIN quote_amount_recovery ON quote_amount_recovery.quoteId = job_quotes.id
        WHERE job_quotes.jobId = job_posts.id) AND NOT EXISTS (
        SELECT 1 FROM disputes WHERE disputes.jobId = job_posts.id AND (
        disputes.resolutionAmountMinor IS NULL OR disputes.resolutionAmountMinor NOT BETWEEN 0 AND 9007199254740991 OR
        CAST(ROUND(disputes.resolutionAmountMinor / 100.0 * 100.0) AS INTEGER) != disputes.resolutionAmountMinor OR
        EXISTS (SELECT 1 FROM dispute_amount_recovery WHERE disputeId = disputes.id)))""")
    suspend fun clearAll()
}

/**
 * MARKET-002: Job Quote Data Access Object
 */
@Dao
interface JobQuoteDao {
    @Query("SELECT * FROM job_quotes WHERE jobId = :jobId ORDER BY (status = 'AMOUNT_REVIEW_REQUIRED') ASC, totalQuoteMinor ASC LIMIT 200")
    fun getQuotesForJob(jobId: String): Flow<List<JobQuoteEntity>>

    @Query("SELECT * FROM job_quotes WHERE workerId = :workerId ORDER BY submittedAt DESC LIMIT 200")
    fun getQuotesByWorker(workerId: String): Flow<List<JobQuoteEntity>>

    // Both primitives are safe even if called directly: insertion never replaces a row and
    // updates include the recovery predicate in the SQL itself.
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertQuoteIfAbsent(quote: JobQuoteEntity): Long

    @Query("""UPDATE job_quotes SET jobId = :jobId, workerId = :workerId, workerName = :workerName,
        proposedRate = :proposedRate, proposedHours = :proposedHours, totalQuoteMinor = :totalQuoteMinor,
        notes = :notes, status = :status, submittedAt = :submittedAt, respondedAt = :respondedAt
        WHERE id = :id AND NOT EXISTS (SELECT 1 FROM quote_amount_recovery WHERE quoteId = :id)""")
    suspend fun updateQuoteWithoutRecovery(id: String, jobId: String, workerId: String, workerName: String,
        proposedRate: Double, proposedHours: Double, totalQuoteMinor: Long, notes: String, status: String,
        submittedAt: Long, respondedAt: Long): Int

    @Transaction
    suspend fun insertQuote(quote: JobQuoteEntity) {
        if (insertQuoteIfAbsent(quote) != -1L) return
        check(updateQuoteWithoutRecovery(quote.id, quote.jobId, quote.workerId, quote.workerName,
            quote.proposedRate, quote.proposedHours, quote.totalQuoteMinor, quote.notes, quote.status,
            quote.submittedAt, quote.respondedAt) == 1) { "quote_needs_reconciliation" }
    }

    @Query("""UPDATE job_quotes SET status = :status, respondedAt = :respondedAt
        WHERE id = :quoteId AND status = 'PENDING' AND NOT EXISTS
        (SELECT 1 FROM quote_amount_recovery WHERE quoteId = :quoteId) AND
        (:status != 'ACCEPTED' OR (totalQuoteMinor BETWEEN 1 AND 9007199254740991 AND
        proposedRate > 0 AND proposedRate <= 1.7976931348623157e308 AND
        proposedHours > 0 AND proposedHours <= 1.7976931348623157e308 AND
        totalQuoteMinor = :expectedTotalMinor AND proposedRate = :expectedRate AND proposedHours = :expectedHours AND
        jobId = :expectedJobId AND workerId = :expectedWorkerId AND workerName = :expectedWorkerName AND
        notes = :expectedNotes AND submittedAt = :expectedSubmittedAt))""")
    suspend fun updateQuoteStatus(quoteId: String, status: String, respondedAt: Long = System.currentTimeMillis(),
        expectedTotalMinor: Long? = null, expectedRate: Double? = null, expectedHours: Double? = null,
        expectedJobId: String? = null, expectedWorkerId: String? = null, expectedWorkerName: String? = null,
        expectedNotes: String? = null, expectedSubmittedAt: Long? = null): Int

    @Query("SELECT COUNT(*) FROM job_quotes WHERE jobId = :jobId AND status = 'PENDING'")
    suspend fun countPendingQuotesForJob(jobId: String): Int

    @Query("SELECT COUNT(*) FROM job_quotes WHERE jobId = :jobId AND workerId = :workerId AND status = 'PENDING'")
    suspend fun countPendingQuotesForWorkerAndJob(jobId: String, workerId: String): Int

    /** Original amount and status for a legacy quote quarantined by migration. */
    @Query("SELECT * FROM quote_amount_recovery WHERE quoteId = :quoteId LIMIT 1")
    suspend fun getAmountRecovery(quoteId: String): QuoteAmountRecoveryEntity?

    @Query("SELECT * FROM job_quotes WHERE id = :quoteId LIMIT 200")
    suspend fun getQuoteById(quoteId: String): JobQuoteEntity?

    @Query("DELETE FROM job_quotes WHERE NOT EXISTS (SELECT 1 FROM quote_amount_recovery WHERE quoteId = job_quotes.id)")
    suspend fun clearAll()
}

/**
 * OFF-001: Pending Action Queue Data Access Object
 */
@Dao
interface PendingActionDao {
    @Query("SELECT * FROM pending_actions WHERE status = 'PENDING' ORDER BY createdAt ASC LIMIT 100")
    fun getPendingActions(): Flow<List<PendingActionEntity>>

    @Query("SELECT * FROM pending_actions WHERE status = 'PENDING' ORDER BY createdAt ASC LIMIT 100")
    suspend fun getPendingActionsList(): List<PendingActionEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAction(action: PendingActionEntity)

    @Query("UPDATE pending_actions SET status = :status, retryCount = :retryCount WHERE id = :id")
    suspend fun updateActionStatus(id: String, status: String, retryCount: Int = 0)

    @Query("DELETE FROM pending_actions WHERE id = :id")
    suspend fun deleteAction(id: String)

    @Query("SELECT * FROM pending_actions WHERE id = :id LIMIT 1")
    suspend fun getActionById(id: String): PendingActionEntity?

    @Query("SELECT COUNT(*) FROM pending_actions WHERE status = 'PENDING'")
    suspend fun countPendingActions(): Int

    /**
     * N11: the dead-letter list.
     *
     * Rows are dead-lettered as `FAILED` when they exhaust their retries, but NO query could read
     * that status — `getPendingActions` and `getPendingActionsList` both filter on `'PENDING'`, and
     * the count did too. The rows were therefore write-only: queued work was abandoned in place,
     * invisible to the user and to every screen, while the banner said "0 queued". Bounded, like
     * every other list query in this DAO.
     */
    @Query("SELECT * FROM pending_actions WHERE status = 'FAILED' ORDER BY createdAt ASC LIMIT 100")
    fun getFailedActions(): Flow<List<PendingActionEntity>>

    /** N11: how much work was abandoned, so the UI can say so instead of implying nothing was lost. */
    @Query("SELECT COUNT(*) FROM pending_actions WHERE status = 'FAILED'")
    suspend fun countFailedActions(): Int

    /**
     * N11: discard one dead letter the user has been told about.
     *
     * Deliberately scoped to `FAILED`: this can never delete queued work that is still going to be
     * executed, so acknowledging a failure cannot lose an action that might yet succeed.
     */
    @Query("DELETE FROM pending_actions WHERE id = :id AND status = 'FAILED'")
    suspend fun discardFailedAction(id: String): Int

    @Query("DELETE FROM pending_actions")
    suspend fun clearAll()
}

@Dao
interface ChatMessageDao {
    @Query("SELECT * FROM chat_messages WHERE jobId = :jobId ORDER BY id ASC LIMIT 500")
    fun getMessagesForJob(jobId: String): Flow<List<ChatMessageEntity>>

    @Query("SELECT * FROM chat_messages WHERE senderId = :uid ORDER BY id ASC LIMIT 500")
    fun getMessagesAuthoredBy(uid: String): Flow<List<ChatMessageEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMessage(message: ChatMessageEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMessages(messages: List<ChatMessageEntity>)

    @Query("DELETE FROM chat_messages")
    suspend fun clearAll()
}

/**
 * KYC-003: Two-Guarantor Data Access Object
 */
@Dao
interface GuarantorDao {
    @Query("SELECT * FROM guarantors WHERE workerKycId = :workerKycId LIMIT 20")
    fun getGuarantorsForWorker(workerKycId: String): Flow<List<GuarantorEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertGuarantor(guarantor: GuarantorEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertGuarantors(guarantors: List<GuarantorEntity>)

    @Query("DELETE FROM guarantors WHERE workerKycId = :workerKycId")
    suspend fun deleteGuarantorsForWorker(workerKycId: String)

    @Query("SELECT COUNT(*) FROM guarantors WHERE workerKycId = :workerKycId")
    suspend fun countGuarantorsForWorker(workerKycId: String): Int

    /**
     * REG-002: non-reactive read used by the submission flow (build the payload, verify
     * the stored pair, restore the sheet for editing).
     */
    @Query("SELECT * FROM guarantors WHERE workerKycId = :workerKycId ORDER BY createdAt ASC LIMIT 20")
    suspend fun getGuarantorsForWorkerOnce(workerKycId: String): List<GuarantorEntity>

    /**
     * REG-002 / SEC-010: contact-number lookup used to detect a guarantor who is already
     * listed for another worker. Returns rows only — no caller-side write is possible.
     */
    @Query("SELECT * FROM guarantors WHERE phoneNumber = :phoneNumber LIMIT 20")
    suspend fun findGuarantorsByPhone(phoneNumber: String): List<GuarantorEntity>

    /**
     * REG-002: applies an admin decision to the locally cached rows. Admin-privileged
     * fields are never taken from user input — this is called with values read back from
     * the signed guarantor_submissions document.
     */
    @Query("UPDATE guarantors SET ninVerificationStatus = :ninStatus WHERE workerKycId = :workerKycId")
    suspend fun updateNinStatusForWorker(workerKycId: String, ninStatus: String)

    @Query("DELETE FROM guarantors")
    suspend fun clearAll()
}

/**
 * KYC-001: Worker KYC Data Access Object
 */
@Dao
interface WorkerKycDao {
    @Query("SELECT * FROM worker_kyc WHERE userId = :userId LIMIT 10")
    fun getWorkerKyc(userId: String): Flow<WorkerKycEntity?>

    @Query("SELECT * FROM worker_kyc LIMIT 1")
    fun getCurrentWorkerKyc(): Flow<WorkerKycEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertWorkerKyc(kyc: WorkerKycEntity)

    @Query("UPDATE worker_kyc SET status = :status, submittedAt = :submittedAt WHERE userId = :userId")
    suspend fun updateKycStatus(userId: String, status: String, submittedAt: Long = System.currentTimeMillis())

    @Query("UPDATE worker_kyc SET status = :status, reviewedAt = :reviewedAt, reviewFeedback = :feedback WHERE userId = :userId")
    suspend fun updateKycReview(userId: String, status: String, reviewedAt: Long = System.currentTimeMillis(), feedback: String = "")

    /** REG-002: non-reactive read used by the guarantor submission + status refresh flow. */
    @Query("SELECT * FROM worker_kyc WHERE userId = :userId LIMIT 10")
    suspend fun getWorkerKycOnce(userId: String): WorkerKycEntity?

    /**
     * REG-002: records the guarantor step on the worker's own KYC row. Only ever called
     * with the caller's authenticated uid (the repository gates the write), and the admin
     * outcome fields are supplied from the synced submission document, not from user input.
     */
    @Query(
        "UPDATE worker_kyc SET guarantorStatus = :guarantorStatus, " +
            "groupPhotoStoragePath = :groupPhotoStoragePath, " +
            "guarantorsSubmittedAt = :submittedAt, " +
            "guarantorReviewFeedback = :feedback WHERE userId = :userId"
    )
    suspend fun updateGuarantorStep(
        userId: String,
        guarantorStatus: String,
        groupPhotoStoragePath: String,
        submittedAt: Long,
        feedback: String = ""
    )

    @Query("DELETE FROM worker_kyc")
    suspend fun clearAll()
}

/**
 * ROLE-001: User Profile & Mode Switching DAO
 */
@Dao
interface UserProfileDao {
    @Query("SELECT * FROM user_profiles WHERE id = :userId LIMIT 10")
    fun getUserProfile(userId: String): Flow<UserProfileEntity?>

    /**
     * F-16.1: does this device hold an account with this id?
     *
     * A one-shot existence check, deliberately a suspend function rather than a Flow: the caller is
     * deciding whether a foreign-key insert can succeed, and needs the answer now, not later.
     */
    @Query("SELECT EXISTS(SELECT 1 FROM user_profiles WHERE id = :userId)")
    suspend fun profileExists(userId: String): Int

    /**
     * C2-2 Fix #7 (F3 remainder): LEGACY / NON-AUTHORITATIVE. This query answers "the most recently
     * updated REAL profile row on this device", which is a cache of device state, NOT an identity.
     *
     * It has ZERO production consumers as of Fix #7: SkillsExchangeRepository.currentUser is the
     * only wrapper, and the ViewModel reads currentUserByUid instead. It is deliberately RETAINED
     * rather than deleted, because security tests use it as the trap: they insert two accounts and
     * assert this query answers with the WRONG one, proving no identity path consumes its answer.
     * Deleting it would destroy that evidence.
     *
     * It must never be used to decide who is signed in, who owns a write, or who an action is
     * attributed to. Use getCurrentUserByUid with FirebaseAuth.currentUser.uid.
     */
    @Query("SELECT * FROM user_profiles WHERE id != 'user_default_me' ORDER BY updatedAtTimestamp DESC LIMIT 1")
    fun getCurrentUser(): Flow<UserProfileEntity?>

    /**
     * C2-2 Fix #1: UID-keyed current-user lookup. When a Firebase UID is available it is
     * the authoritative identity key — this query selects ONLY the row whose id matches,
     * with no timestamp ordering and no fallback of any kind. Returns null when the UID
     * has no Room row (caller must fail closed, never substitute another row).
     */
    @Query("SELECT * FROM user_profiles WHERE id = :uid LIMIT 1")
    fun getCurrentUserById(uid: String): Flow<UserProfileEntity?>

    /**
     * AUDIT-R39: a chat bubble needs the author's display name for an author who is not the
     * reader, and a `Flow` is the wrong shape for that inside a per-emission mapping loop. This is
     * a one-shot read by the same authoritative key; it returns null rather than another row when
     * the uid has no local profile, so the caller degrades to a nameless bubble instead of
     * mislabelling the message.
     */
    @Query(
        "SELECT id, phoneNumber, fullName, district, initialRole, currentActiveMode, workerKycStatus, " +
            "isWorkerActivated, trainingCompleted, nationalIdNumber, additionalSkillsCsv, avatarUrl, " +
            "backupContactName, backupContactPhone, momoNumber, momoProvider, walletBalanceDisplay, " +
            "isOnboardingCompleted, createdAtTimestamp, updatedAtTimestamp " +
            "FROM user_profiles WHERE id = :uid LIMIT 1"
    )
    suspend fun getUserProfileByIdOnce(uid: String): UserProfileEntity?

    // SQLite REPLACE deletes the old profile before inserting it, cascading into the wallet
    // ledger, quarantine and recovery tables. Insert or update by primary key without deletion.
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertProfileIfAbsent(user: UserProfileEntity): Long

    @Update(onConflict = OnConflictStrategy.ABORT)
    suspend fun updateExistingProfile(user: UserProfileEntity): Int

    @Transaction
    suspend fun insertUserProfile(user: UserProfileEntity) {
        if (insertProfileIfAbsent(user) == -1L && updateExistingProfile(user) != 1) {
            // A different profile may own a unique phone number. Never delete it to resolve this.
            throw IllegalStateException("profile_conflict")
        }
    }

    @Query("UPDATE user_profiles SET currentActiveMode = :mode, updatedAtTimestamp = :timestamp WHERE id = :userId")
    suspend fun updateActiveMode(userId: String, mode: String, timestamp: Long = System.currentTimeMillis())

    @Query("UPDATE user_profiles SET workerKycStatus = :status, updatedAtTimestamp = :timestamp WHERE id = :userId")
    suspend fun updateWorkerKycStatus(userId: String, status: String, timestamp: Long = System.currentTimeMillis())

    /**
     * Client-side write to `isWorkerActivated`. Deliberately UNCALLED since N6.
     *
     * Activation is a grant the server owns: `workers` may not write `isWorkerActivated` on their own
     * `users/{uid}` document (firestore.rules pins it), and the only real grant is
     * `setWorkerActivationStatus`, an admin callable. The previous caller (`repository.activateWorker`)
     * let a worker flip their own flag locally after checking only local KYC and training rows, which
     * unlocked the worker UI while the server refused every privileged action that followed -- a screen
     * that says "activated" over an account that is not.
     *
     * It is kept, not deleted, as the documented shape of the write that must not exist. If this
     * regains a caller, that caller is a privilege-escalation bug and should be reviewed as one.
     */
    @Query("UPDATE user_profiles SET isWorkerActivated = :activated, updatedAtTimestamp = :timestamp WHERE id = :userId")
    suspend fun updateWorkerActivation(userId: String, activated: Boolean, timestamp: Long = System.currentTimeMillis())

    @Query("UPDATE user_profiles SET trainingCompleted = :completed, updatedAtTimestamp = :timestamp WHERE id = :userId")
    suspend fun updateTrainingStatus(userId: String, completed: Boolean, timestamp: Long = System.currentTimeMillis())

    @Query("UPDATE user_profiles SET walletBalanceDisplay = :newBalance, updatedAtTimestamp = :timestamp WHERE id = :userId")
    suspend fun updateWalletBalance(userId: String, newBalance: Double, timestamp: Long = System.currentTimeMillis())

    /**
     * H5 (SKILL-003 wiring): persists the worker's validated trade skills on their OWN
     * profile row only. Called exclusively with the authenticated UID's row — never
     * another account's row. Skills are display/catalog metadata, not identity.
     */
    @Query("UPDATE user_profiles SET primarySkill = :primarySkill, additionalSkillsCsv = :additionalSkillsCsv, updatedAtTimestamp = :timestamp WHERE id = :userId")
    suspend fun updateWorkerSkills(userId: String, primarySkill: String, additionalSkillsCsv: String, timestamp: Long = System.currentTimeMillis())

    // Local wallet/recovery rows have CASCADE foreign keys. Keep their parent profiles on logout
    // until an authorized recovery/retention policy exists; other profiles can still be cleared.
    @Query("""DELETE FROM user_profiles WHERE
        NOT EXISTS (SELECT 1 FROM wallet_ledger WHERE workerId = user_profiles.id) AND
        NOT EXISTS (SELECT 1 FROM wallet_withdrawals WHERE workerId = user_profiles.id) AND
        NOT EXISTS (SELECT 1 FROM wallet_quarantine WHERE workerId = user_profiles.id) AND
        NOT EXISTS (SELECT 1 FROM wallet_amount_recovery WHERE workerId = user_profiles.id)""")
    suspend fun clearAll()
}

/**
 * TRAIN-001: Worker Training Progress Data Access Object
 */
@Dao
interface WorkerTrainingDao {
    @Query("SELECT * FROM worker_training WHERE userId = :userId LIMIT 10")
    fun getTrainingForUser(userId: String): Flow<WorkerTrainingEntity?>

    @Query("SELECT * FROM worker_training LIMIT 1")
    fun getCurrentUserTraining(): Flow<WorkerTrainingEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTraining(training: WorkerTrainingEntity)

    @Query("UPDATE worker_training SET status = :status, updatedAt = :timestamp WHERE userId = :userId")
    suspend fun updateTrainingStatus(userId: String, status: String, timestamp: Long = System.currentTimeMillis())

    @Query("UPDATE worker_training SET completedModulesCsv = :modules, currentModuleIndex = :index, updatedAt = :timestamp WHERE userId = :userId")
    suspend fun updateCompletedModules(userId: String, modules: String, index: Int, timestamp: Long = System.currentTimeMillis())

    @Query("UPDATE worker_training SET status = 'COMPLETED', completionTimestamp = :timestamp, updatedAt = :timestamp WHERE userId = :userId")
    suspend fun completeTraining(userId: String, timestamp: Long = System.currentTimeMillis())

    @Query("DELETE FROM worker_training")
    suspend fun clearAll()
}

// DISP-001: Dispute Data Access Object
@Dao
interface DisputeDao {
    @Query("SELECT * FROM disputes ORDER BY createdAt DESC LIMIT 200")
    fun getAllDisputes(): Flow<List<DisputeEntity>>

    @Query("SELECT * FROM disputes WHERE reportedBy = :userId OR reportedUserId = :userId ORDER BY createdAt DESC LIMIT 200")
    fun getDisputesForUser(userId: String): Flow<List<DisputeEntity>>

    @Query("SELECT * FROM disputes WHERE jobId = :jobId LIMIT 200")
    suspend fun getDisputeForJob(jobId: String): DisputeEntity?

    @Query("SELECT * FROM disputes WHERE id = :id LIMIT 1")
    suspend fun getDisputeById(id: String): DisputeEntity?

    @Query("SELECT * FROM disputes WHERE status = :status ORDER BY createdAt DESC LIMIT 200")
    suspend fun getDisputesByStatus(status: String): List<DisputeEntity>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertDisputeIfAbsent(dispute: DisputeEntity): Long

    @Query("""UPDATE disputes SET jobId = :jobId, reportedBy = :reportedBy, reportedUserId = :reportedUserId,
        disputeReason = :disputeReason, description = :description, evidenceUrlsCsv = :evidenceUrlsCsv,
        status = :status, adminNotes = :adminNotes, resolutionType = :resolutionType,
        resolutionAmountMinor = :resolutionAmountMinor, createdAt = :createdAt, updatedAt = :updatedAt,
        resolvedAt = :resolvedAt, resolvedBy = :resolvedBy
        WHERE id = :id AND resolutionAmountMinor BETWEEN 0 AND 9007199254740991 AND
        CAST(ROUND(resolutionAmountMinor / 100.0 * 100.0) AS INTEGER) = resolutionAmountMinor AND
        :resolutionAmountMinor BETWEEN 0 AND 9007199254740991 AND
        CAST(ROUND(:resolutionAmountMinor / 100.0 * 100.0) AS INTEGER) = :resolutionAmountMinor AND
        NOT EXISTS (SELECT 1 FROM dispute_amount_recovery WHERE disputeId = :id)""")
    suspend fun updateDisputeWithoutRecovery(id: String, jobId: String, reportedBy: String,
        reportedUserId: String, disputeReason: String, description: String, evidenceUrlsCsv: String,
        status: String, adminNotes: String, resolutionType: String, resolutionAmountMinor: Long?,
        createdAt: Long, updatedAt: Long, resolvedAt: Long, resolvedBy: String): Int

    @Transaction
    suspend fun insertDispute(dispute: DisputeEntity) {
        if (insertDisputeIfAbsent(dispute) != -1L) return
        check(updateDisputeWithoutRecovery(dispute.id, dispute.jobId, dispute.reportedBy,
            dispute.reportedUserId, dispute.disputeReason, dispute.description, dispute.evidenceUrlsCsv,
            dispute.status, dispute.adminNotes, dispute.resolutionType, dispute.resolutionAmountMinor,
            dispute.createdAt, dispute.updatedAt, dispute.resolvedAt, dispute.resolvedBy) == 1) {
            "dispute_needs_reconciliation"
        }
    }

    @Query("""UPDATE disputes SET status = :status, adminNotes = :notes, resolutionType = :resolutionType, resolutionAmountMinor = :amountMinor, resolvedAt = :resolvedAt, resolvedBy = :resolvedBy, updatedAt = :timestamp
        WHERE id = :id AND resolutionAmountMinor BETWEEN 0 AND 9007199254740991 AND
        CAST(ROUND(resolutionAmountMinor / 100.0 * 100.0) AS INTEGER) = resolutionAmountMinor AND
        :amountMinor BETWEEN 0 AND 9007199254740991 AND
        CAST(ROUND(:amountMinor / 100.0 * 100.0) AS INTEGER) = :amountMinor AND
        NOT EXISTS (SELECT 1 FROM dispute_amount_recovery WHERE disputeId = :id)""")
    suspend fun updateDisputeStatus(id: String, status: String, notes: String = "", resolutionType: String = "", amountMinor: Long = 0L, resolvedAt: Long = 0, resolvedBy: String = "", timestamp: Long = System.currentTimeMillis()): Int

    @Query("SELECT * FROM dispute_amount_recovery WHERE disputeId = :disputeId LIMIT 1")
    suspend fun getAmountRecovery(disputeId: String): DisputeAmountRecoveryEntity?

    @Query("""DELETE FROM disputes WHERE resolutionAmountMinor BETWEEN 0 AND 9007199254740991 AND
        CAST(ROUND(resolutionAmountMinor / 100.0 * 100.0) AS INTEGER) = resolutionAmountMinor AND
        NOT EXISTS (SELECT 1 FROM dispute_amount_recovery WHERE disputeId = disputes.id)""")
    suspend fun clearAll()
}

// RATE-001: Rating Data Access Object
@Dao
interface RatingDao {
    @Query("SELECT * FROM ratings ORDER BY createdAt DESC LIMIT 200")
    fun getAllRatings(): Flow<List<RatingEntity>>

    @Query("SELECT * FROM ratings WHERE toUserId = :userId ORDER BY createdAt DESC LIMIT 200")
    fun getRatingsForUser(userId: String): Flow<List<RatingEntity>>

    @Query("SELECT * FROM ratings WHERE jobId = :jobId LIMIT 200")
    suspend fun getRatingForJob(jobId: String): RatingEntity?

    @Query("SELECT * FROM ratings WHERE fromUserId = :fromUserId AND toUserId = :toUserId AND jobId = :jobId LIMIT 200")
    suspend fun getRatingFromToJob(fromUserId: String, toUserId: String, jobId: String): RatingEntity?

    @Query("SELECT AVG(rating) FROM ratings WHERE toUserId = :userId")
    suspend fun getAverageRatingForUser(userId: String): Double?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertRating(rating: RatingEntity)

    @Query("DELETE FROM ratings")
    suspend fun clearAll()
}

// NOTIF-001: Notification Data Access Object
@Dao
interface NotificationDao {
    @Query("SELECT * FROM notifications WHERE userId = :userId ORDER BY createdAt DESC LIMIT 200")
    fun getNotificationsForUser(userId: String): Flow<List<NotificationEntity>>

    @Query("SELECT * FROM notifications WHERE userId = :userId AND isRead = 0 ORDER BY createdAt DESC LIMIT 200")
    fun getUnreadNotificationsForUser(userId: String): Flow<List<NotificationEntity>>

    @Query("SELECT COUNT(*) FROM notifications WHERE userId = :userId AND isRead = 0")
    suspend fun getUnreadCountForUser(userId: String): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNotification(notification: NotificationEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNotifications(notifications: List<NotificationEntity>)

    @Query("UPDATE notifications SET isRead = 1 WHERE id = :id")
    suspend fun markAsRead(id: String)

    @Query("UPDATE notifications SET isRead = 1 WHERE userId = :userId AND isRead = 0")
    suspend fun markAllAsRead(userId: String)

    @Query("DELETE FROM notifications WHERE userId = :userId")
    suspend fun deleteAllForUser(userId: String)

    @Query("DELETE FROM notifications")
    suspend fun clearAll()
}

// JOB-005: Job Status Audit Trail DAO
@Dao
interface JobStatusAuditDao {
    @Query("SELECT * FROM job_status_audit WHERE jobId = :jobId ORDER BY changedAt ASC LIMIT 500")
    suspend fun getAuditTrailForJob(jobId: String): List<JobStatusAuditEntity>

    @Query("SELECT * FROM job_status_audit ORDER BY changedAt DESC LIMIT 500")
    fun getAllAuditEntries(): Flow<List<JobStatusAuditEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAuditEntry(entry: JobStatusAuditEntity)

    @Query("DELETE FROM job_status_audit")
    suspend fun clearAll()
}

// DISP-004: User/Worker Reporting DAO
@Dao
interface ReportDao {
    @Query("SELECT * FROM reports ORDER BY createdAt DESC LIMIT 200")
    fun getAllReports(): Flow<List<ReportEntity>>

    @Query("SELECT * FROM reports WHERE reportedBy = :userId ORDER BY createdAt DESC LIMIT 200")
    fun getReportsByUser(userId: String): Flow<List<ReportEntity>>

    @Query("SELECT * FROM reports WHERE reportedUserId = :userId ORDER BY createdAt DESC LIMIT 200")
    fun getReportsForUser(userId: String): Flow<List<ReportEntity>>

    @Query("SELECT * FROM reports WHERE status = :status ORDER BY createdAt DESC LIMIT 200")
    suspend fun getReportsByStatus(status: String): List<ReportEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertReport(report: ReportEntity)

    @Query("UPDATE reports SET status = :status, adminNotes = :adminNotes, resolvedAt = :resolvedAt, resolvedBy = :resolvedBy, updatedAt = :timestamp WHERE id = :id")
    suspend fun updateReportStatus(id: String, status: String, adminNotes: String = "", resolvedAt: Long = 0, resolvedBy: String = "", timestamp: Long = System.currentTimeMillis())

    @Query("DELETE FROM reports")
    suspend fun clearAll()
}

@Dao
interface WalletRecoveryDao {
    // Device-local evidence only; this says nothing about other devices or server history.
    @Query("""SELECT EXISTS(SELECT 1 FROM wallet_ledger WHERE workerId = :workerId) OR
        EXISTS(SELECT 1 FROM wallet_withdrawals WHERE workerId = :workerId) OR
        EXISTS(SELECT 1 FROM wallet_quarantine WHERE workerId = :workerId) OR
        EXISTS(SELECT 1 FROM wallet_amount_recovery WHERE workerId = :workerId)""")
    suspend fun hasLocalWalletHistory(workerId: String): Boolean

    // Association with an authenticated UID may be incomplete in legacy rows. Fail closed for
    // any quote/dispute recovery or unrepresentable dispute amount on this device, not guessed ownership.
    @Query("""SELECT EXISTS(SELECT 1 FROM quote_amount_recovery) OR
        EXISTS(SELECT 1 FROM dispute_amount_recovery) OR
        EXISTS(SELECT 1 FROM disputes WHERE resolutionAmountMinor IS NULL OR
            resolutionAmountMinor NOT BETWEEN 0 AND 9007199254740991 OR
            CAST(ROUND(resolutionAmountMinor / 100.0 * 100.0) AS INTEGER) != resolutionAmountMinor)""")
    suspend fun hasAnyLocalQuoteOrDisputeRecovery(): Boolean

    @Query("SELECT COUNT(*) FROM wallet_quarantine WHERE workerId = :workerId")
    suspend fun countQuarantine(workerId: String): Int

    @Query("SELECT COUNT(*) FROM wallet_quarantine WHERE workerId = :workerId")
    fun countQuarantineSync(workerId: String): Int

    // Recovery without a marker is an inconsistent state, never permission to use the wallet.
    @Query("""SELECT EXISTS(SELECT 1 FROM wallet_quarantine WHERE workerId = :workerId) OR
        EXISTS(SELECT 1 FROM wallet_amount_recovery WHERE workerId = :workerId)""")
    suspend fun hasUnresolvedWalletRecovery(workerId: String): Boolean

    @Query("""SELECT EXISTS(SELECT 1 FROM wallet_quarantine WHERE workerId = :workerId) OR
        EXISTS(SELECT 1 FROM wallet_amount_recovery WHERE workerId = :workerId)""")
    fun observeUnresolvedWalletRecovery(workerId: String): Flow<Boolean>

    @Query("SELECT COUNT(*) FROM wallet_amount_recovery WHERE workerId = :workerId")
    suspend fun countRecoveryRecords(workerId: String): Int

    // A bounded fragment only, never proof that the complete history was read.
    @Query("SELECT * FROM wallet_amount_recovery WHERE workerId = :workerId ORDER BY sourceTable, sourceId LIMIT 500")
    suspend fun getRecoveryRecordsFirstPage(workerId: String): List<WalletAmountRecoveryEntity>

    /** Fail closed rather than present a truncated list as complete; does not prove wallet history. */
    @Transaction
    suspend fun getRecoveryRecords(workerId: String): List<WalletAmountRecoveryEntity> {
        val count = countRecoveryRecords(workerId)
        check(count <= 500) { "wallet_recovery_history_too_large" }
        val records = getRecoveryRecordsFirstPage(workerId)
        check(records.size == count) { "wallet_recovery_history_incomplete" }
        return records
    }
}

// AUDIT-W-CASHOUT: Wallet Ledger DAO
/**
 * Data access for the wallet ledger. The available balance is ALWAYS computed from these rows via
 * `computeAvailableBalance` (never read from a mutable balance field). This is only a local
 * record; server cashout decisions use the server wallet. Quarantined local wallets are not usable.
 */
@Dao
interface WalletLedgerDao {
    @Query("SELECT COUNT(*) FROM wallet_ledger WHERE workerId = :workerId")
    suspend fun countEntries(workerId: String): Int

    @Query("SELECT * FROM wallet_ledger WHERE workerId = :workerId ORDER BY createdAt ASC LIMIT 500")
    suspend fun getEntriesForWorker(workerId: String): List<WalletLedgerEntity>

    @Query("SELECT * FROM wallet_ledger WHERE workerId = :workerId ORDER BY createdAt DESC LIMIT 500")
    fun observeEntriesForWorker(workerId: String): Flow<List<WalletLedgerEntity>>

    // Two rows are enough to prove the lifecycle is not a single untouched reservation.
    @Query("SELECT * FROM wallet_ledger WHERE withdrawalId = :withdrawalId LIMIT 2")
    fun getWithdrawalEntriesSync(withdrawalId: String): List<WalletLedgerEntity>

    @Query("SELECT * FROM wallet_ledger WHERE withdrawalId = :withdrawalId LIMIT 2")
    suspend fun getWithdrawalEntries(withdrawalId: String): List<WalletLedgerEntity>

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertEntry(entry: WalletLedgerEntity)

    // Synchronous variant used ONLY inside `db.runInTransaction { }`. Room executes the transaction
    // block synchronously on one thread with the transaction held, so a blocking DAO call is safe
    // here and is what makes the multi-write block atomic.
    @Insert(onConflict = OnConflictStrategy.ABORT)
    fun insertEntrySync(entry: WalletLedgerEntity)

    // No DAO bulk-delete method: local history needs an explicit retention/deletion policy.
}

// AUDIT-W-CASHOUT: Worker Withdrawal DAO
/**
 * Data access for worker withdrawals (cashouts). There is deliberately NO public "set status to
 * anything" query: the repository drives the state machine through the narrow, typed queries below
 * so an arbitrary status write (e.g. marking a withdrawal COMPLETED from the client) is not even
 * expressible at the DAO layer.
 */
@Dao
interface WalletWithdrawalDao {
    @Query("SELECT COUNT(*) FROM wallet_withdrawals WHERE workerId = :workerId")
    suspend fun countWithdrawals(workerId: String): Int

    @Query("SELECT * FROM wallet_withdrawals WHERE workerId = :workerId ORDER BY createdAt DESC LIMIT 200")
    suspend fun getWithdrawalsForWorker(workerId: String): List<WalletWithdrawalEntity>

    @Query("SELECT * FROM wallet_withdrawals WHERE workerId = :workerId ORDER BY createdAt DESC LIMIT 200")
    fun observeWithdrawalsForWorker(workerId: String): Flow<List<WalletWithdrawalEntity>>

    @Query("SELECT * FROM wallet_withdrawals WHERE id = :id LIMIT 1")
    suspend fun getWithdrawalById(id: String): WalletWithdrawalEntity?

    @Query("SELECT * FROM wallet_withdrawals WHERE id = :id LIMIT 1")
    fun getWithdrawalByIdSync(id: String): WalletWithdrawalEntity?

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertWithdrawal(withdrawal: WalletWithdrawalEntity)

    // Synchronous variants used ONLY inside `db.runInTransaction { }`. See WalletLedgerDao comment:
    // Room runs the transaction block synchronously on one thread with the transaction held, so
    // blocking DAO calls are safe here and keep the multi-statement block atomic.
    @Insert(onConflict = OnConflictStrategy.ABORT)
    fun insertWithdrawalSync(withdrawal: WalletWithdrawalEntity)

    // Narrow, typed state transitions driven ONLY by the repository's state machine. `ABORT` on
    // conflict makes the guard part of the SQL WHERE clause atomic: a stale read cannot overwrite.
    @Query("""UPDATE wallet_withdrawals SET status = :toStatus, updatedAt = :timestamp
        WHERE id = :id AND status = :fromStatus AND NOT EXISTS
        (SELECT 1 FROM wallet_quarantine WHERE workerId = wallet_withdrawals.workerId) AND NOT EXISTS
        (SELECT 1 FROM wallet_amount_recovery WHERE workerId = wallet_withdrawals.workerId)""")
    suspend fun transitionStatus(id: String, fromStatus: String, toStatus: String, timestamp: Long = System.currentTimeMillis()): Int

    @Query("""UPDATE wallet_withdrawals SET status = :toStatus, updatedAt = :timestamp
        WHERE id = :id AND status = :fromStatus AND NOT EXISTS
        (SELECT 1 FROM wallet_quarantine WHERE workerId = wallet_withdrawals.workerId) AND NOT EXISTS
        (SELECT 1 FROM wallet_amount_recovery WHERE workerId = wallet_withdrawals.workerId)""")
    fun transitionStatusSync(id: String, fromStatus: String, toStatus: String, timestamp: Long = System.currentTimeMillis()): Int

    // No DAO bulk-delete method: a terminal status is not permission to erase the history.
}

/**
 * AUDIT-A-SOS: Data access for the authoritative local SOS incident records.
 */
@Dao
interface SosIncidentDao {
    @Query("SELECT * FROM sos_incidents WHERE id = :incidentId LIMIT 1")
    suspend fun getSosIncidentById(incidentId: String): SosIncidentEntity?

    @Query("SELECT * FROM sos_incidents WHERE jobId = :jobId LIMIT 1")
    suspend fun getSosIncidentByJobId(jobId: String): SosIncidentEntity?

    /**
     * AUDIT-A-SOS: the desk queue -- every incident an operator still has something to do about.
     *
     * This was `WHERE status = 'ACTIVE'`, and the effect was the opposite of a queue: acknowledging an
     * incident is the review step, so the acknowledged row DISAPPEARED from the desk that exists to let
     * an operator close it, and `resolveSosIncident` then accepted only ACTIVE rows as well. One tap
     * of "acknowledge" therefore took a live emergency off the desk permanently, with no path to
     * CLEARED for anyone. `SosIncidentEntity` documents ACKNOWLEDGED as a lifecycle state and the desk
     * row already renders an acknowledged style, which is what made the omission hard to see: the code
     * for the second state was all there, and nothing could ever reach it.
     */
    @Query("SELECT * FROM sos_incidents WHERE status IN ('ACTIVE', 'ACKNOWLEDGED') ORDER BY raisedAt DESC LIMIT 200")
    fun getActiveSosIncidents(): Flow<List<SosIncidentEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSosIncident(incident: SosIncidentEntity)

    /** R04-P2-05: the mirror state is written only with the outcome of an actual sync attempt. */
    @Query("UPDATE sos_incidents SET firestoreMirrored = :mirrored WHERE id = :id")
    suspend fun setFirestoreMirrored(id: String, mirrored: Boolean)

    /** R04-P2-05: incidents the mirror has not accepted yet (reconciliation input). */
    @Query("SELECT * FROM sos_incidents WHERE firestoreMirrored = 0 ORDER BY raisedAt ASC LIMIT 100")
    suspend fun getUnmirroredIncidents(): List<SosIncidentEntity>

    /**
     * AUDIT-R22: removes this device's SOS history on sign-out / account deletion.
     *
     * An incident carries the raiser's uid plus `latitude`/`longitude`. Without this the previous
     * account's emergency log -- including where they were when they raised it -- stayed in Room
     * after logout and after a completed account deletion, because `clearAllUserData()` has no way
     * to reach a table with no bulk-delete method.
     */
    @Query("DELETE FROM sos_incidents")
    suspend fun clearAllSosIncidents()

    /**
     * AUDIT-A-SOS: move an incident to [status].
     *
     * `acknowledgedAt` must be the value already on the row when resolving, not `0L`: the resolve used
     * to zero it, so an incident that had been reviewed and then closed lost the record of when the
     * review happened -- the one timestamp the feature exists to produce.
     *
     * `clearedBy` is for the CLEAR only. The acknowledge path used to write its actor there because
     * there was no other column, so a merely reviewed incident read as "cleared by" that operator, and
     * the operator who actually closed it then overwrote the name. The durable record of who did which
     * is the server's append-only `admin_audit` line, written by the callable for every action.
     */
    @Query("UPDATE sos_incidents SET status = :status, acknowledgedAt = :acknowledgedAt, clearedAt = :clearedAt, clearedBy = :clearedBy WHERE id = :id")
    suspend fun updateSosIncidentStatus(
        id: String,
        status: String,
        acknowledgedAt: Long,
        clearedAt: Long,
        clearedBy: String?
    )
}


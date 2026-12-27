@file:OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)

package com.example.data.repository

import com.example.data.remote.QuoteWorkflowDecoder
import com.example.data.remote.QuoteWorkflowState
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.delay
import kotlinx.coroutines.CancellationException
import com.example.data.remote.WorkerTrainingStatus
import com.example.data.remote.WorkerTrainingServerState
import com.example.data.remote.TrainingReviewRequestOutcome
import com.example.data.remote.TrainingReviewRequestResult
import android.util.Log
import android.net.Uri
import androidx.room.withTransaction
import com.example.data.db.*
import com.example.data.remote.DoorstepPinResult
import com.example.data.remote.DoorstepPinRules
import com.example.data.remote.ConsentVersions
import com.example.data.pricing.AcceptedQuoteAmounts
import com.example.data.remote.FirebaseService
import com.example.data.pricing.FirebasePriceSource
import com.example.data.pricing.PriceSource
import com.example.data.remote.ServerPricing
import com.example.data.remote.ServerPricingResult
import com.example.data.remote.ReportHistoryItem
import com.example.data.remote.GuarantorSubmissionOutcome
import com.example.data.remote.IncidentSubmissionOutcome
import com.example.data.remote.ReviewModerationOutcome
import com.example.data.remote.ReviewReportOutcome
import com.example.data.remote.AgreementAcceptanceResult
import com.example.data.remote.AgreementProposalResult
import com.example.data.remote.DisputeFiledResult
import com.example.data.remote.Whereabouts
import com.example.util.DisputeCategories
import com.example.data.remote.MaterialAdvanceResult
import com.example.data.remote.RatingSubmissionOutcome
import com.example.data.remote.ReportCategories
import com.example.data.remote.ReportResolutionOutcome
import com.example.data.remote.ReportSubmissionOutcome
import com.example.data.remote.SosDispatchInfo
import com.example.data.remote.AdminSosQueueSnapshot
import com.example.data.remote.SosIncidentQueue
import com.example.data.remote.SosQueueCallResult
import com.example.data.remote.ServerCashoutResult
import com.example.data.remote.ServerRefundStatus
import com.example.data.remote.ServerWalletService
import com.example.data.remote.ServerWalletSnapshot
import com.example.data.remote.serverUgxToMinorOrNull
import com.example.util.CurrencyRegion
import com.example.util.GuarantorInput
import com.example.util.GuarantorValidators
import com.example.util.JobMoney
import com.example.util.JobStatusVocabulary
import com.example.util.LocalIds
import com.example.util.Money
import com.example.util.ProfileValidators
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import org.json.JSONObject

/** A write-guard failed after a quote acceptance transaction had started mutating rows. */
private class QuoteAcceptanceTransactionAborted : RuntimeException()

class SkillsExchangeRepository(
    private val db: AppDatabase,
    private val firebaseService: FirebaseService = FirebaseService(),
    /**
     * GAP-026 / D-2026-11-24-48: where an accepted quote's price comes from.
     *
     * Defaulted to the real server call, so every existing construction site keeps working unchanged
     * and production behaviour is the same as before this port existed. A test passes a fake and gets
     * a priced or refused response deterministically, which is what lets the ACCEPTANCE path be tested
     * at all -- previously it could only be exercised through a local calculation, which is precisely
     * why acceptance never awaited the server.
     *
     * This is a constructor parameter rather than a settable property on purpose: a mutable hook is a
     * thing production code can be tricked into using, and a value fixed at construction cannot be
     * swapped out mid-operation.
     */
    private val priceSource: PriceSource = FirebasePriceSource { laborTotal, materialsSubtotal ->
        firebaseService.priceJobQuote(laborTotal, materialsSubtotal)
    },
    /**
     * REM-082: the sensitive queue reader. Fixed at construction so tests can prove the server-only
     * path and purpose reference without initializing Firebase Functions; production always delegates
     * to the real FirebaseService callable.
     */
    private val sosQueueReader: suspend (String) -> SosQueueCallResult = { purposeRef ->
        firebaseService.getSosQueue(purposeRef)
    }
) {
    /**
     * R08-P2-02: the server wallet. Constructed lazily so unit tests that never touch money do not
     * need Firebase Functions initialised.
     */
    private val serverWallet: ServerWalletService by lazy { ServerWalletService() }
    /** SEC-008: proof photos; mirrors through this repository's own retry queue. */
    private val proofPhotoRecorder: ProofPhotoRecorder by lazy {
        ProofPhotoRecorder(db, firebaseService) { id -> db.jobPostDao().getJobById(id)?.let { syncJobWithRetry(it) } }
    }
    private val jobPhotoRetries: JobPhotoUploadRetryQueue by lazy {
        JobPhotoUploadRetryQueue(
            db,
            upload = { job, photo -> proofPhotoRecorder.uploadInitialPhoto(job, photo) },
            releaseSourcePermission = { uri -> firebaseService.releasePersistedPhotoPermission(uri) }
        )
    }
    /** Release an unsubmitted picker grant only when no durable photo row still references it. */
    suspend fun releaseUnusedJobPhotoPermission(uri: Uri): Boolean =
        jobPhotoRetries.releaseSelectionPermissionIfUnreferenced(uri)

    /** Recover persisted grants whose unsubmitted form was lost when the previous process died. */
    suspend fun cleanupOrphanedJobPhotoPermissions(): Int =
        jobPhotoRetries.releaseSelectionPermissionsIfUnreferenced(
            firebaseService.persistedReadUriGrantUris()
        )

    private val jobStatusRetries: JobStatusRetryQueue by lazy {
        JobStatusRetryQueue(
            db,
            authorize = { actorUid, job, target -> isJobTransitionAuthorized(actorUid, job, target) },
            applyRemote = { job, from, to, actorUid ->
                firebaseService.applyJobStatusTransition(job, from, to, actorUid)
            }
        )
    }
    // R04-P2-06: both feeds are viewer-scoped. Providers must be KYC-approved to be listed; jobs
    // are open work plus the viewer's own or assigned jobs. Neither flow is an authorization
    // boundary — every mutation still reloads the row and checks the actor.
    val providers: Flow<List<ServiceProviderEntity>> = db.serviceProviderDao().getApprovedProviders()
    val jobs: Flow<List<JobPostEntity>> = firebaseService.currentUserState.flatMapLatest { user ->
        combine(db.jobPostDao().getJobsVisibleTo(user?.uid.orEmpty()), observeConnectedQuoteState()) { local, read ->
            if (user == null) local else QuoteWorkflowDecoder.mergeParticipantJobs(local, read, user.uid)
        }
    }
    /**
     * LEGACY / NON-AUTHORITATIVE (C2-2 Fix #3, audit finding **F7**): "the most recently updated
     * profile row on this device" is a cache of device state — it is NOT an identity. It must never
     * decide who is signed in, who owns a write, or who an action is attributed to. Use
     * [getCurrentUserByUid] with `FirebaseAuth.currentUser.uid` instead.
     *
     * After the F7 sweep the SOS notification/alert paths, the worker authorization gate,
     * notifications, ratings, disputes, guarantors, training, profile writes and account deletion
     * all resolve the authenticated user through the UID-keyed path.
     *
     * After F6 there are **no** remaining production consumers of this newest-row flow; it survives
     * only as a documented legacy helper. Job authorship (F4) uses `JobPostEntity.postedByUid`, chat
     * senders (F5) and job-status attribution (F6) are all resolved from
     * `FirebaseAuth.currentUser.uid`.
     */
    val currentUser: Flow<UserProfileEntity?> = db.userProfileDao().getCurrentUser()
    val currentTraining: Flow<WorkerTrainingEntity?> = db.workerTrainingDao().getCurrentUserTraining()
    val serviceTaxonomyCatalog: List<ServiceTaxonomyItem> = ServiceTaxonomyCatalog.services

    fun getServicesByCategory(category: String): List<ServiceTaxonomyItem> {
        return ServiceTaxonomyCatalog.getServicesByCategory(category)
    }

    fun validateWorkerSkills(primarySkill: String, additionalSkills: List<String>): SkillValidationResult {
        return ServiceTaxonomyCatalog.validateWorkerSkills(primarySkill, additionalSkills)
    }

    fun getUserProfile(userId: String): Flow<UserProfileEntity?> {
        return db.userProfileDao().getUserProfile(userId)
    }

    /**
     * C2-2 Fix #1: UID-keyed current-user lookup. When [firebaseUid] is available it is the
     * authoritative identity — only the Room row whose id matches is returned, never the
     * newest row, never `user_default_me`, never a placeholder. Returns a null-emitting Flow
     * when no UID is available or no row matches (caller must fail closed).
     */
    // C2-2 Fix #7 (F3 remainder): this previously carried its OWN weaker rule
    // (isNotBlank() && != "user_default_me"), i.e. a COMPETING identity resolver. It accepted
    // whitespace-padded values, presentation text such as "John Doe" / "You (Nakawa)", and the
    // literal synthetic sentinels ("system", "unknown", "anonymous", "guest", "none") -- none of
    // which Firebase can ever issue. Because SkillsExchangeViewModel.currentUserByUid (the app's
    // only current-user source) flows through here, that divergence was a real identity-binding
    // gap. It now delegates to the single shared resolveAuthoritativeUid rule, so every
    // authenticated path enforces exactly one definition of "valid identity".
    fun getCurrentUserByUid(firebaseUid: String?): Flow<UserProfileEntity?> {
        val uid = resolveAuthoritativeUid(firebaseUid)
            ?: return kotlinx.coroutines.flow.flowOf(null)
        return db.userProfileDao().getCurrentUserById(uid)
    }

    /**
     * C2-2 Fix #3 (F7): the authenticated user's OWN profile row, or `null` (fail closed).
     *
     * The identity is `FirebaseAuth.currentUser.uid` (see [resolveAuthoritativeUid]); the row must
     * match that uid exactly. The legacy newest-row [currentUser] query is deliberately NOT
     * consulted, so no security-sensitive operation can resolve "whoever was updated last".
     */
    private suspend fun authenticatedProfileOnce(): UserProfileEntity? {
        val uid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid) ?: return null
        return db.userProfileDao().getCurrentUserById(uid).first()
    }

    /**
     * C2-2 Fix #4 (F4): "my jobs" — the jobs owned by the AUTHENTICATED account.
     *
     * Keyed exclusively on `postedByUid` vs `FirebaseAuth.currentUser.uid`. The display string
     * `postedByResident` is never compared, and jobs with a NULL `postedByUid` (pre-F4 rows with
     * no provable owner) are excluded — they belong to nobody, so they never appear as anybody's.
     * With no authenticated uid this returns an empty list (fail closed).
     */
    fun getMyJobs(): Flow<List<JobPostEntity>> {
        val uid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return kotlinx.coroutines.flow.flowOf(emptyList())
        return db.jobPostDao().getJobsPostedBy(uid)
    }

    /**
     * C2-2 Fix #4 (F4): ownership predicate for edit/cancel/manage/authorize decisions.
     *
     * Returns `false` when there is no authenticated uid, when [job]'s `postedByUid` is NULL
     * (unknown legacy owner) or when it names a different account. There is no display-string
     * fallback and no newest-Row fallback — both would let one account act on another's job.
     */
    fun isJobOwnedByCurrentUser(job: JobPostEntity): Boolean {
        val uid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid) ?: return false
        return job.postedByUid != null && job.postedByUid == uid
    }

    fun getChatMessages(jobId: String): Flow<List<ChatMessageEntity>> {
        return db.chatMessageDao().getMessagesForJob(jobId)
    }

    fun getEndorsements(providerId: String): Flow<List<SkillEndorsementEntity>> {
        return db.skillEndorsementDao().getEndorsementsForProvider(providerId)
    }

    fun getGuarantorsForWorker(workerKycId: String): Flow<List<GuarantorEntity>> {
        return db.guarantorDao().getGuarantorsForWorker(workerKycId)
    }

    suspend fun insertGuarantor(guarantor: GuarantorEntity) {
        db.guarantorDao().insertGuarantor(guarantor)
    }

    suspend fun insertGuarantors(guarantors: List<GuarantorEntity>) {
        db.guarantorDao().insertGuarantors(guarantors)
    }

    suspend fun deleteGuarantorsForWorker(workerKycId: String) {
        db.guarantorDao().deleteGuarantorsForWorker(workerKycId)
    }

    suspend fun validateGuarantorCount(workerKycId: String): Boolean {
        return db.guarantorDao().countGuarantorsForWorker(workerKycId) == 2
    }

    // ==================== REG-002: GUARANTOR VERIFICATION SUBMISSION ====================

    /** Non-reactive read used to restore a saved (unsubmitted) guarantor draft. */
    suspend fun getGuarantorsOnce(workerKycId: String): List<GuarantorEntity> =
        db.guarantorDao().getGuarantorsForWorkerOnce(workerKycId)

    /**
     * REG-002: saves and files the worker's two guarantors together with the group photograph.
     *
     * Order of operations: validate → persist locally (always, offline-first) → upload the
     * photographs that are not in Storage yet → file for admin review → record SUBMITTED +
     * submittedAt locally, but only once the remote copy was accepted. A remote failure keeps
     * the saved draft and reports a friendly, identifier-free reason so the worker can retry.
     *
     * Guarantor records are third-party personal data, so exactly two distinct guarantors
     * (never the worker's own phone number), consent from both, and a structural check on the
     * National ID number are required before anything leaves the device — see
     * [GuarantorValidators.validateGuarantorSet]. No name, phone number or NIN is ever logged.
     *
     * @param guarantors the two drafts; photo slots may still hold content URIs while offline.
     * @param groupPhotoSource content URI or Storage path of the worker + both guarantors photo.
     * @param isSignedIn whether the caller holds a real authenticated account — demo data must
     *   never file another person's identity data.
     */
    suspend fun submitGuarantorVerification(
        workerId: String,
        guarantors: List<GuarantorEntity>,
        groupPhotoSource: String,
        isSignedIn: Boolean
    ): Result<Unit> {
        if (!isSignedIn || workerId.isBlank()) {
            return Result.failure(GuarantorSubmissionException(GUARANTOR_SIGN_IN_MESSAGE))
        }
        val profile = db.userProfileDao().getUserProfile(workerId).first()
            ?: return Result.failure(GuarantorSubmissionException(GUARANTOR_ACCOUNT_MESSAGE))
        val isWorkerAccount = profile.initialRole.equals("WORKER", ignoreCase = true) ||
            profile.currentActiveMode.equals("WORKER", ignoreCase = true)
        if (!isWorkerAccount) {
            return Result.failure(GuarantorSubmissionException(GUARANTOR_WORKER_MODE_MESSAGE))
        }

        val blocker = GuarantorValidators.validateGuarantorSet(
            guarantors = guarantors.map {
                GuarantorInput(
                    fullName = it.fullName,
                    nationalIdNumber = it.nationalIdNumber,
                    phoneNumber = it.phoneNumber,
                    relationship = it.relationship,
                    district = it.district,
                    consentProvided = it.consentProvided,
                    guarantorPhotoPath = it.guarantorPhotoStoragePath,
                    workerWithGuarantorPhotoPath = it.workerWithGuarantorPhotoStoragePath
                )
            },
            workerPrimaryPhone = profile.phoneNumber,
            groupPhotoPath = groupPhotoSource
        )
        if (blocker != null) {
            return Result.failure(GuarantorSubmissionException(blocker))
        }

        val now = System.currentTimeMillis()
        ensureWorkerKycRow(workerId, profile.fullName)

        // Persist locally first, so a lost connection never costs the worker their photos.
        db.guarantorDao().deleteGuarantorsForWorker(workerId)
        db.guarantorDao().insertGuarantors(guarantors)
        // Upload the photographs that are not in private Storage yet. Failures are reported
        // without identifiers; the rows saved above survive so nothing has to be retyped.
        val uploaded = guarantors.map { draft ->
            val portraitPath = resolveVerificationPhoto(
                workerId,
                draft.guarantorPhotoStoragePath,
                GuarantorValidators.PHOTO_SLOT_GUARANTOR
            ) ?: return Result.failure(GuarantorSubmissionException(GUARANTOR_UPLOAD_MESSAGE))
            val togetherPath = resolveVerificationPhoto(
                workerId,
                draft.workerWithGuarantorPhotoStoragePath,
                GuarantorValidators.PHOTO_SLOT_WITH_WORKER
            ) ?: return Result.failure(GuarantorSubmissionException(GUARANTOR_UPLOAD_MESSAGE))
            draft.copy(
                guarantorPhotoStoragePath = portraitPath,
                workerWithGuarantorPhotoStoragePath = togetherPath
            )
        }
        val groupPhotoPath = resolveVerificationPhoto(
            workerId,
            groupPhotoSource,
            GuarantorValidators.PHOTO_SLOT_GROUP
        ) ?: return Result.failure(GuarantorSubmissionException(GUARANTOR_UPLOAD_MESSAGE))
        // Keep the real Storage paths locally, not the temporary content URIs.
        db.guarantorDao().deleteGuarantorsForWorker(workerId)
        db.guarantorDao().insertGuarantors(uploaded)

        // R10-P2-04: file through the server, which owns the uniqueness checks (duplicate NIN,
        // duplicate phone, self-guaranteeing, submission velocity) and verifies the consent receipt.
        // A refusal carries the server's own sentence, so the worker learns *why* rather than seeing
        // a generic failure for a duplicate they cannot see.
        val outcome = firebaseService.submitGuarantorVerification(
            guarantors = uploaded,
            consentVersion = ConsentVersions.GUARANTOR_VERSION,
            groupPhotoStoragePath = groupPhotoPath
        )
        val filed = outcome is GuarantorSubmissionOutcome.Filed
        db.workerKycDao().updateGuarantorStep(
            userId = workerId,
            guarantorStatus = if (filed) "SUBMITTED" else "DRAFT",
            groupPhotoStoragePath = groupPhotoPath,
            submittedAt = if (filed) now else 0L
        )
        return when (outcome) {
            is GuarantorSubmissionOutcome.Filed -> Result.success(Unit)
            is GuarantorSubmissionOutcome.Rejected ->
                Result.failure(GuarantorSubmissionException(outcome.message.ifBlank { GUARANTOR_SUBMIT_MESSAGE }))
        }
    }

    /**
     * REG-002: keeps the local guarantor state honest about the admin's decision by pulling
     * the worker's own submission (status, feedback, aggregate NIN result) into Room.
     * Returns a friendly failure when offline or when nothing has been filed yet.
     */
    suspend fun refreshGuarantorVerificationStatus(workerId: String): Result<Unit> {
        if (workerId.isBlank()) {
            return Result.failure(GuarantorSubmissionException(GUARANTOR_ACCOUNT_MESSAGE))
        }
        val submission = firebaseService.fetchGuarantorSubmission(workerId)
            ?: return Result.failure(GuarantorSubmissionException(GUARANTOR_STATUS_MESSAGE))
        val current = db.workerKycDao().getWorkerKycOnce(workerId)
            ?: return Result.failure(GuarantorSubmissionException(GUARANTOR_ACCOUNT_MESSAGE))
        // Review fields come from the worker's own submission document, never from user input.
        db.workerKycDao().updateGuarantorStep(
            userId = workerId,
            guarantorStatus = remoteGuarantorStatus(submission["status"] as? String),
            groupPhotoStoragePath = current.groupPhotoStoragePath,
            submittedAt = current.guarantorsSubmittedAt,
            feedback = submission["reviewFeedback"] as? String ?: ""
        )
        db.guarantorDao().updateNinStatusForWorker(
            workerKycId = workerId,
            ninStatus = when (submission["ninVerificationStatus"] as? String) {
                "VERIFIED" -> "VERIFIED"
                "FAILED" -> "FAILED"
                else -> "PENDING"
            }
        )
        return Result.success(Unit)
    }

    /**
     * REG-002: stores the guarantor drafts and the group photograph locally without filing
     * anything, so a long form can be abandoned and resumed (requirement: drafts survive
     * app restarts). Photos stay as content URIs until [submitGuarantorVerification] uploads
     * them — a draft never leaves the device.
     */
    suspend fun saveGuarantorDraft(
        workerId: String,
        guarantors: List<GuarantorEntity>,
        groupPhotoStoragePath: String
    ) {
        val fullName = db.userProfileDao().getUserProfile(workerId).first()?.fullName.orEmpty()
        ensureWorkerKycRow(workerId, fullName)
        db.guarantorDao().deleteGuarantorsForWorker(workerId)
        db.guarantorDao().insertGuarantors(guarantors)
        db.workerKycDao().updateGuarantorStep(
            userId = workerId,
            guarantorStatus = "DRAFT",
            groupPhotoStoragePath = groupPhotoStoragePath,
            submittedAt = 0L
        )
    }

    /**
     * Guarantor rows carry a foreign key on worker_kyc, the row identity verification
     * (KYC-001/002) owns. Nothing in the app writes that table today, so the known profile
     * facts are filed here rather than dropping an otherwise valid submission.
     */
    private suspend fun ensureWorkerKycRow(workerId: String, fullName: String) {
        if (db.workerKycDao().getWorkerKycOnce(workerId) != null) return
        db.workerKycDao().insertWorkerKyc(
            WorkerKycEntity(
                userId = workerId,
                fullLegalName = fullName,
                nationalIdNumber = "",
                dateOfBirth = "",
                gender = "",
                idFrontStoragePath = "",
                idBackStoragePath = ""
            )
        )
    }

    /**
     * REG-002: an already-uploaded path is reused as is (idempotent re-submission); a content
     * URI is uploaded once into the worker's private verification prefix. Null means the photo
     * is missing or the upload failed — the caller stops before filing anything incomplete.
     */
    private suspend fun resolveVerificationPhoto(
        workerId: String,
        source: String,
        slot: String
    ): String? {
        if (source.isBlank()) return null
        if (source.startsWith("users/$workerId/guarantors/")) return source
        return firebaseService.uploadGuarantorPhoto(workerId, slot, Uri.parse(source))
    }

    /** REG-002: remote review state → the locally stored guarantor status. */
    private fun remoteGuarantorStatus(raw: String?): String = when (raw) {
        "APPROVED" -> "APPROVED"
        "REJECTED" -> "REJECTED"
        "CHANGES_REQUIRED" -> "CHANGES_REQUIRED"
        "PENDING_REVIEW", "UNDER_REVIEW" -> "PENDING_REVIEW"
        else -> "SUBMITTED"
    }



    suspend fun startKycReview(userId: String) {
        db.workerKycDao().updateKycStatus(userId, "UNDER_REVIEW")
    }

    suspend fun requestKycChanges(userId: String, feedback: String) {
        db.workerKycDao().updateKycReview(userId, "CHANGES_REQUIRED", feedback = feedback)
        createNotification(
            NotificationEntity(
                id = LocalIds.of("notif_kyc"),
                userId = userId,
                type = "VERIFICATION_DECISION",
                title = "Changes Required",
                body = "Your verification application requires changes: $feedback",
                jobId = "",
                createdAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun approveKyc(userId: String) {
        db.workerKycDao().updateKycReview(userId, "APPROVED")
        createNotification(
            NotificationEntity(
                id = LocalIds.of("notif_kyc"),
                userId = userId,
                type = "VERIFICATION_DECISION",
                title = "Verification Approved",
                body = "Your worker verification has been approved! You can now proceed to training.",
                jobId = "",
                createdAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun rejectKyc(userId: String, feedback: String) {
        db.workerKycDao().updateKycReview(userId, "REJECTED", feedback = feedback)
        createNotification(
            NotificationEntity(
                id = LocalIds.of("notif_kyc"),
                userId = userId,
                type = "VERIFICATION_DECISION",
                title = "Verification Rejected",
                body = "Your worker verification was rejected: $feedback",
                jobId = "",
                createdAt = System.currentTimeMillis()
            )
        )
    }

    fun getKycSlaDeadline(submittedAt: Long): Long {
        return submittedAt + (48 * 60 * 60 * 1000)
    }

    suspend fun insertJob(job: JobPostEntity) {
        db.jobPostDao().insertJob(job)
    }

    suspend fun insertProvider(provider: ServiceProviderEntity) {
        db.serviceProviderDao().insertProvider(provider)
    }

    suspend fun saveUserProfile(profile: UserProfileEntity) {
        db.userProfileDao().insertUserProfile(profile)
    }

    /**
     * H5 (SKILL-003 wiring): persists validated trade skills on the authenticated
     * user's OWN profile row + Firestore mirror. Fails closed (returns false) when
     * there is no authoritative uid, when no UID-bound row exists, or when the skill
     * set fails `ServiceTaxonomyCatalog.validateWorkerSkills`. Skills are catalog
     * metadata, never identity — the own-row gate mirrors `saveBackupContact`.
     */
    suspend fun saveWorkerSkills(primarySkill: String, additionalSkills: List<String>): Boolean {
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return false
        if (!ServiceTaxonomyCatalog.validateWorkerSkills(primarySkill, additionalSkills).isValid) return false
        val row = db.userProfileDao().getCurrentUserById(actorUid).first() ?: return false
        if (row.id != actorUid) return false
        db.userProfileDao().updateWorkerSkills(
            userId = actorUid,
            primarySkill = primarySkill,
            additionalSkillsCsv = additionalSkills.joinToString(",")
        )
        saveUserIdentityToServer(
            row.copy(
                primarySkill = primarySkill,
                additionalSkillsCsv = additionalSkills.joinToString(","),
                updatedAtTimestamp = System.currentTimeMillis()
            )
        )
        return true
    }

    /**
     * AUTH-002/AUTH-006: Mirror the identity record to Firestore (`users/{uid}`) so an
     * account can still be recognised on a later sign-in after logout, app-data clear,
     * reinstall, or when signing in on a different device.
     *
     * Kept separate from [saveUserProfile] on purpose: the device-local rebuild performed by
     * `restoreSession()` must never be pushed to the server as if it were authoritative.
     */
    suspend fun saveUserIdentityToServer(profile: UserProfileEntity): Boolean {
        return firebaseService.saveUserIdentity(profile)
    }

    /** AUTH-006: Server-side identity lookup by Firebase UID. */
    suspend fun fetchUserIdentityFromServer(userId: String): UserProfileEntity? {
        return firebaseService.fetchUserIdentity(userId)
    }

    /**
     * N6: read the ADMIN-granted worker privileges (`worker_kyc.status`, `providers.isActivated`)
     * for [userId] from the server.
     *
     * Read-only by design. The grants belong to the admin callables and `firestore.rules` forbids a
     * client from writing them; this only makes the client able to SEE a decision that was already
     * made. It fails closed for every unknown case and never returns `APPROVED` unless the server
     * document says exactly that.
     */
    suspend fun fetchWorkerPrivilegesFromServer(userId: String): FirebaseService.WorkerPrivileges {
        return firebaseService.fetchWorkerPrivileges(userId)
    }

    /**
     * C2-1: server-side phone lookup. NON-AUTHORITATIVE — retained for future migration work
     * only. It must never be used as an ownership gate: the authenticated Firebase UID is the
     * only identity allowed to own a profile or inherit privileged state.
     */
    // C2-2 Fix #7 (F3 remainder): still has ZERO callers. The device-local counterpart
    // getUserProfileByPhone and its DAO query were REMOVED in this fix, because selecting a local
    // Room profile by a mutable field (a phone number) is exactly the unbound recovery path this
    // finding targets. This remote variant is retained only because the tightened `users` read rule
    // already denies it for non-owners (it returns null in practice); if it is ever revived it may
    // only feed display, never authenticated identity.
    suspend fun fetchUserIdentityByPhoneFromServer(phoneNumber: String): UserProfileEntity? {
        return firebaseService.fetchUserIdentityByPhone(phoneNumber)
    }

    suspend fun switchActiveMode(userId: String, mode: String) {
        db.userProfileDao().updateActiveMode(userId, mode)
    }

    /** KYC-001: Streams the worker's own KYC submission for the identity-verification view. */
    fun getWorkerKyc(userId: String): Flow<com.example.data.db.WorkerKycEntity?> {
        return db.workerKycDao().getWorkerKyc(userId)
    }

    // N6 / PAY-004 audit: three local privilege-grant writers were REMOVED here. Their absence is the
    // fix, not a tidy-up.
    //
    //   updateWorkerKycStatus(userId, status)   -> user_profiles.workerKycStatus
    //   updateWorkerActivation(userId, activated) -> user_profiles.isWorkerActivated
    //   updateTrainingStatus(userId, completed) -> user_profiles.trainingCompleted
    //
    // All three wrote to the LOCAL profile row with no authorization and no server call, and all three
    // fields feed `isWorkerAuthorized`, which decides whether a worker sees the paid dashboard. A
    // `suspend fun` on the repository is one autocomplete away from any screen; the next feature that
    // wanted to "just set" activation had a one-line path to doing it on the device.
    //
    // N6 already established the rule: these grants are server-owned. `worker_kyc/{uid}.status` and
    // `providers/{uid}.isActivated` are written only by the admin callables, and the client reads them
    // back through `FirebaseService.fetchWorkerPrivileges` (read-only, upgrade-only, fail-closed). The
    // firestore.rules side is `touchesPrivilegedUserFields`, which denies a client write to every one
    // of these fields.
    //
    // They had zero callers when removed, so nothing breaks -- which is exactly why they survived: a
    // dead function that grants privileges raises no test failure and no compile error.

    suspend fun seedInitialDataIfNeeded() {
        @Suppress("DEPRECATION") // seeding inspects every stored row, scoped by nothing
        val existingProviders = db.serviceProviderDao().getAllProviders().first()
        if (existingProviders.isEmpty()) {
            db.serviceProviderDao().insertProviders(initialProviders)
            db.jobPostDao().insertJobs(initialJobs)
            db.chatMessageDao().insertMessages(initialChatMessages)
            initialEndorsements.forEach {
                db.skillEndorsementDao().insertEndorsement(it)
            }
            // NOTE: No demo user_profiles row is seeded. The authenticated user's profile is
            // persisted from the onboarding/auth flow (loginUser -> repository.saveUserProfile).
            // Seeding a fake identity used to shadow the real profile in getCurrentUser().
        }
    }

    /**
     * C2-2 Fix #4 (audit finding **F4**): job authorship.
     *
     * Every job is stamped with `postedByUid = FirebaseAuth.currentUser.uid` (validated by
     * [resolveAuthoritativeUid]) BEFORE it is persisted. Returns `null` — persisting nothing —
     * when there is no authoritative authenticated uid. That is a deliberate fail-closed abort:
     * a job with no provable owner can never be cancelled, edited or attributed, so creating it
     * would be worse than refusing it.
     *
     * `postedByResident` remains a pure display string; it is never an ownership key.
     */

    suspend fun addJobPost(
        title: String,
        category: String,
        description: String,
        budget: Double,
        urgency: String,
        district: String,
        streetAddress: String = "",
        apartmentSuite: String = "",
        landmarkDirections: String = "",
        scheduledAt: Long = 0,
        photos: List<String> = emptyList(),
        /**
         * MATCH / D-2026-11-24-2: where the service is needed, from the device's fix at creation time.
         *
         * Defaulted to null rather than required so existing call sites and tests keep compiling; a
         * null here means the job genuinely has no pinned point and the dispatcher will say
         * NO_LOCATION rather than guess a district centroid.
         */
        latitude: Double? = null,
        longitude: Double? = null,
        materialsProvidedBy: String = "RESIDENT",
        laborHours: Double = 2.0,
        laborRate: Double = 60.0,
        jobType: String = "ONE_TIME",
        recurringSchedule: String = "WEEKLY",
        photoUris: List<android.net.Uri> = emptyList()
    ): String? {
        // F4: the ONLY acceptable owner identity. Never the newest Room row, never a display
        // name/district, never "unknown"/"system"/a synthetic or anonymous id.
        val ownerUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return null
        // N7: the payment number is the RESIDENT'S OWN, never a constant.
        //
        // This used to hard-code "+256 772 198 420" on every job, and EscrowAndProofSheet pre-fills
        // the pay-from field with job.momoPhoneNumber. A resident tapping through the payment sheet
        // would have paid from a stranger's number, and the number travelled to Firestore with every
        // job document. Reading it from the owner's profile means the field starts as the account
        // that is actually signed in, and stays empty (never wrong) when no number is saved -- the
        // sheet then asks for one.
        val ownerMomoNumber = ProfileValidators.effectivePaymentNumber(
            db.userProfileDao().getUserProfile(ownerUid).first()?.momoNumber.orEmpty()
        )
        // This id is the Room primary key AND the Firestore document id (`jobs/<newJobId>`), so a
        // millisecond-only value let a second post in the same tick overwrite the first document.
        val newJobId = LocalIds.of("job")
        // R05-P2-03: every money amount is whole Uganda shillings, the single unit the provider
        // payloads use (`momoCollection` refuses a non-integer total). `JobMoney.split` rounds each
        // component once and sums the rounded parts, so what is stored equals what is displayed.
        val laborRateMinor = Money.toMinorUnits(laborRate)
            ?.takeIf { it in 1L..9_007_199_254_740_991L }
            ?: return null
        val money = JobMoney.split(laborHours, laborRate, budget, materialsProvidedBy) ?: return null
        val laborTotalMinor = money.laborTotalMinor
        val materialsSubtotalMinor = money.materialsSubtotalMinor
        // D-2026-11-24-48: the job document records NO customer platform fee. The fee the worker
        // bears is decided by the server at payout time and never stored as a customer charge --
        // `momoCollection` refuses a job whose stored `platformFee` is non-zero, precisely so a stale
        // surcharge cannot be collected. `money.platformFeeMinor` is still computed for the worker-facing
        // breakdown, but persisting it here would describe a charge the resident does not pay.
        val platformFeeMinor = 0L
        val grandTotalMinor = money.grandTotalMinor

        val randomDoorstepPin = (1000..9999).random().toString()

        val job = JobPostEntity(
            id = newJobId,
            title = title,
            latitude = latitude,
            longitude = longitude,
            category = category,
            description = description,
            // F4: authoritative ownership (immutable authenticated uid).
            postedByUid = ownerUid,
            // F4: DISPLAY-ONLY text — never an ownership key.
            postedByResident = "You ($district)",
            district = district,
            streetAddress = streetAddress,
            apartmentSuite = apartmentSuite,
            landmarkDirections = landmarkDirections,
            scheduledAt = scheduledAt,
            // SEC-008: empty here by construction; the recorder fills it once the job is mirrored.
            photos = emptyList(),
            budgetMinor = grandTotalMinor,
            urgency = urgency,
            status = "Requested",
            assignedProviderId = null,
            assignedProviderName = null,
            createdTimestamp = System.currentTimeMillis(),
            estimatedHours = laborHours,
            materialsCostMinor = materialsSubtotalMinor,
            safetyFeeMinor = platformFeeMinor,
            materialsProvidedBy = materialsProvidedBy,
            laborHours = laborHours,
            laborRateMinor = laborRateMinor,
            laborTotalMinor = laborTotalMinor,
            materialsSubtotalMinor = materialsSubtotalMinor,
            platformFeeMinor = platformFeeMinor,
            grandTotalMinor = grandTotalMinor,
            paymentChannel = "MTN_MOMO",
            momoPhoneNumber = ownerMomoNumber,
            escrowStatus = "QUOTE_PENDING",
            doorstepPin = randomDoorstepPin,
            jobType = jobType,
            recurringSchedule = if (jobType == "RECURRING") recurringSchedule else "",
            firestoreMirrored = false
        )

        // The job row, mirror outbox item, and picked-photo references are one Room transaction.
        // A process death can therefore leave either all recoverable state or none of the post.
        val initialPhotos = photoUris.distinctBy { it.toString() }.take(3).mapIndexed { index, uri ->
            val objectName = java.util.UUID.randomUUID().toString()
            JobPhotoUploadEntity(
                id = java.util.UUID.randomUUID().toString(),
                jobId = newJobId,
                ordinal = index,
                sourceUri = uri.toString(),
                objectName = objectName
            )
        }
        db.withTransaction {
            db.jobPostDao().insertJob(job)
            db.pendingActionDao().insertAction(
                PendingActionEntity(
                    id = JobMirrorRetryQueue.actionId(newJobId),
                    actionType = JobMirrorRetryQueue.ACTION_TYPE,
                    payloadJson = newJobId
                )
            )
            if (initialPhotos.isNotEmpty()) db.jobPhotoUploadDao().insertUploads(initialPhotos)
            initialPhotos.forEach { photo ->
                db.pendingActionDao().insertAction(
                    PendingActionEntity(
                        id = JobPhotoUploadRetryQueue.actionId(photo.id),
                        actionType = JobPhotoUploadRetryQueue.ACTION_TYPE,
                        payloadJson = photo.id
                    )
                )
            }
        }

        // The first mirror is attempted only after all recovery state is durable. Photos are not
        // uploaded until Storage can authorize the mirrored job document. Stable per-photo object
        // names let the next attempt recover an upload whose server acknowledgement was interrupted.
        val mirrored = syncJobWithRetry(job)
        if (mirrored && initialPhotos.isNotEmpty()) {
            jobPhotoRetries.drain()
            db.jobPostDao().getJobById(newJobId)?.let { syncJobWithRetry(it) }
        }

        // R07-P2-01: hand the PIN to the server (hashed) so verification never depends on a value the
        // caller supplies. Best-effort here: the first verification attempt registers it if the
        // device was offline at creation time.
        runCatching { registerDoorstepPin(newJobId, randomDoorstepPin) }

        // Add initial system message
        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = newJobId,
                senderName = "System",
                isFromUser = false,
                message = "Job request (${if (JobMoney.isLaborOnly(materialsProvidedBy)) "Labor Only" else "Labor + Materials"}) broadcasted to verified local $category specialists in $district.",
                timestampText = "Just now",
                isSystemNotification = true
            )
        )
        return newJobId
    }

    /** this legacy wrapper previously wrote `job_posts.status`     * directly with NO identity check, NO ownership check, NO state-machine check and NO audit row.
     * It is now a thin, AUTHORIZED delegate to [transitionJobStatus], which is the single secured
     * boundary. Callers that need to move a job's status go through the boundary or not at all.
     *
     * @return true only when the transition was both authorized and structurally legal.
     */
    suspend fun updateJobStatus(jobId: String, newStatus: String): Boolean {
        val job = db.jobPostDao().getJobById(jobId) ?: return false
        return transitionJobStatus(jobId, job.status, newStatus)
    }

    /** AUDIT-C-TRACKING: Update real-time worker location for a job */
    suspend fun updateWorkerLocation(
        jobId: String,
        latitude: Double,
        longitude: Double
    ) {
        db.jobPostDao().updateWorkerLocation(jobId, latitude, longitude)
    }

    /**
     * R02-P2-01: RELEASED_TO_WORKER is a server outcome, never a client choice.
     *
     * The sheet used to call this with "RELEASED_TO_WORKER" and the client wrote the status plus a
     * "payout dispatched" notification without any provider call. A release is now applied only
     * through [applyServerConfirmedEscrowRelease], after `releaseEscrowToWorker` returned success.
     * Any direct client attempt is refused before it can write.
     */
    suspend fun updateEscrowStatus(
        jobId: String,
        newEscrowStatus: String,
        serverConfirmed: Boolean = false
    ) {
        if (newEscrowStatus == "RELEASED_TO_WORKER" && !serverConfirmed) {
            Log.w("SkillsExchangeRepository", "Refused client-side release for $jobId")
            return
        }
        // AUDIT-R39: worker-progress escrow states were writable by ANYONE holding the sheet, and
        // `EscrowAndProofSheet` takes no role -- the owner sees the same "Begin Labor" and "Submit
        // proof" buttons, because it renders from the status, not from who is looking. The status
        // write immediately below has always been owner-gated; this one was not, so the resident
        // could stamp "the worker has started" and "the worker submitted proof" on the worker's
        // behalf. Locally that makes the job appear in job history (which filters on
        // `escrowStatus == "RELEASED_TO_WORKER"`) and shows a proof-submitted badge for proof that
        // nobody captured. The server boundary is correct -- `escrowTransitionAllowed()` permits
        // these only for the assigned worker -- so the write was denied and then swallowed, which
        // is the divergence pattern this codebase has fixed elsewhere rather than a data breach.
        // The authorisation now matches the rule: these two states are the worker's to claim.
        if (newEscrowStatus == "WORK_IN_PROGRESS" || newEscrowStatus == "PROOF_SUBMITTED") {
            val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            val job = db.jobPostDao().getJobById(jobId)
            val workerUid = job?.assignedProviderUid
                ?: job?.assignedProviderId
            if (actorUid == null || workerUid == null || actorUid != workerUid) {
                Log.w(
                    "SkillsExchangeRepository",
                    "Refused $newEscrowStatus for $jobId: only the assigned worker may claim it"
                )
                return
            }
        }
        db.jobPostDao().updateEscrowStatus(jobId, newEscrowStatus)

        val notificationMsg = when (newEscrowStatus) {
            "DEPOSIT_PROMPTED" -> "USSD push sent to resident phone to lock funds in escrow."
            "FUNDS_LOCKED_IN_ESCROW" -> "🔒 Escrow Locked! Customer approved MoMo transfer into secure escrow."
            "WORK_IN_PROGRESS" -> "🛠️ Work in progress. Service provider is performing labor."
            "PROOF_SUBMITTED" -> "📷 Ground proof photos uploaded by worker. Awaiting resident release."
            "RELEASED_TO_WORKER" -> "Escrow released by the server. The payout is queued with the mobile money provider."
            "CASH_SETTLEMENT_ACKNOWLEDGED" -> "Cash settlement recorded. No funds are held by the platform."
            else -> "Escrow status updated to $newEscrowStatus."
        }

        val job = db.jobPostDao().getJobById(jobId)
        val assignedProviderId = job?.assignedProviderId

        if (assignedProviderId != null && (newEscrowStatus == "FUNDS_LOCKED_IN_ESCROW" || newEscrowStatus == "RELEASED_TO_WORKER")) {
            createNotification(
                NotificationEntity(
                    id = LocalIds.of("notif_escrow"),
                    userId = assignedProviderId,
                    type = "PAYMENT_STATUS",
                    title = when (newEscrowStatus) {
                        "FUNDS_LOCKED_IN_ESCROW" -> "Payment Secured"
                        "RELEASED_TO_WORKER" -> "Payment Released"
                        else -> "Payment Update"
                    },
                    body = notificationMsg,
                    jobId = jobId,
                    createdAt = System.currentTimeMillis()
                )
            )
        }

        val mappedJobStatus = when (newEscrowStatus) {
            "FUNDS_LOCKED_IN_ESCROW", "WORK_IN_PROGRESS" -> "In Progress"
            "PROOF_SUBMITTED" -> "Review"
            "RELEASED_TO_WORKER" -> "Completed"
            else -> null
        }
        if (mappedJobStatus != null) {
            // Never write job_posts.status as a side effect of an escrow field. Route the mapped
            // canonical edge through the same actor/state CAS outbox as every other status change;
            // an illegal, stale or non-participant edge leaves job status untouched.
            val latestJob = db.jobPostDao().getJobById(jobId)
            if (latestJob != null &&
                JobStatusVocabulary.canonical(latestJob.status) != JobStatusVocabulary.canonical(mappedJobStatus)
            ) {
                transitionJobStatus(
                    jobId = jobId,
                    fromStatus = latestJob.status,
                    toStatus = mappedJobStatus
                )
            }
        }

        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderName = "MoMo Escrow Engine",
                isFromUser = false,
                message = notificationMsg,
                timestampText = "Just now",
                isSystemNotification = true
            )
        )
    }

    /**
     * R02-P2-01: record a release the backend actually confirmed.
     *
     * Called only after `releaseEscrowToWorker` succeeds. The message shown to the user is the
     * server's, not a client invention, and the local row moves only now.
     */
    suspend fun applyServerConfirmedEscrowRelease(jobId: String, serverMessage: String) {
        updateEscrowStatus(jobId, "RELEASED_TO_WORKER", serverConfirmed = true)
        createNotification(
            com.example.data.db.NotificationEntity(
                id = LocalIds.of("notif_escrow_server"),
                userId = db.jobPostDao().getJobById(jobId)?.assignedProviderId ?: "",
                type = "PAYMENT_STATUS",
                title = "Payment Released",
                body = serverMessage,
                jobId = jobId,
                createdAt = System.currentTimeMillis()
            )
        )
    }

    /** SEC-008: one proof photo; null (never a placeholder) when nothing was filed. */
    suspend fun attachProofPhoto(jobId: String, slot: ProofPhotoPolicy.Slot, uri: android.net.Uri) =
        proofPhotoRecorder.file(jobId, slot, uri)

    private suspend fun isJobMoneyRepresentable(jobId: String): Boolean {
        val job = db.jobPostDao().getJobById(jobId) ?: return false
        return job.hasRepresentableMoneyFields && db.jobPostDao().getMoneyRecoveryFields(jobId).isEmpty()
    }

    suspend fun requestEmergencyAddon(jobId: String, amount: Double, reason: String) {
        // A request is user-entered money, not display text. Reject fractions below a minor unit,
        // non-finite values and overflow; never normalize a financial request by rounding it.
        val amountMinor = Money.toMinorUnitsExact(amount)
            ?.takeIf { it > 0L } ?: return
        if (!isJobMoneyRepresentable(jobId)) return
        if (db.jobPostDao().updateEmergencyAddon(
                jobId = jobId,
                requested = true,
                amountMinor = amountMinor,
                reason = reason,
                status = "PENDING"
            ) != 1) return
        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderName = "Worker Alert",
                isFromUser = false,
                message = "⚠️ Emergency Material Add-on Request: $reason (${CurrencyRegion.formatMinor(amountMinor)}). Customer approval required.",
                timestampText = "Just now",
                isSystemNotification = false
            )
        )
    }

    suspend fun respondToEmergencyAddon(jobId: String, approve: Boolean) {
        if (!isJobMoneyRepresentable(jobId)) return
        val newStatus = if (approve) "APPROVED" else "REJECTED"
        // This decision changes workflow state only. Keep the requested amount and reason as history;
        // approving must not zero the add-on that the escrow display uses, and rejecting must not
        // erase the request that was reviewed.
        if (db.jobPostDao().updateEmergencyAddonStatus(jobId, requested = false, status = newStatus) != 1) return

        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderName = "System",
                isFromUser = false,
                message = if (approve) "✅ Emergency material expense authorized by resident and added to escrow." else "❌ Emergency material expense request declined by resident.",
                timestampText = "Just now",
                isSystemNotification = true
            )
        )
    }

    /**
     * R07-P2-01: verify the doorstep PIN — on the server, with the PIN the caller typed.
     *
     * The device used to compare the typed code with a second value the UI handed in
     * (`expectedPin` == the stored PIN), so the comparison proved nothing and a modified client could
     * pass it. Now only `enteredPin` is sent; `verifyDoorstepPin` (Cloud Function) compares it with a
     * salted hash in `job_secrets/{jobId}`, counts attempts and locks after five, and is the only
     * place that may start the job.
     *
     * Authorization is still enforced here as well (resident or assigned worker, authenticated uid
     * only), and the local row is updated only when the server says `Verified`. If the resident's
     * device created the job offline, the PIN may not be registered yet: the owner registers it once
     * and the verification is retried, so a flaky connection does not leave a job unstartable.
     */
    suspend fun verifyDoorstepPin(jobId: String, enteredPin: String): Pair<Boolean, String?> {
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return false to "Sign in again to verify the PIN."
        val job = db.jobPostDao().getJobById(jobId) ?: return false to "That job is no longer on this device."

        val isResident = job.postedByUid != null && job.postedByUid == actorUid
        val isAssignedWorker = job.assignedProviderId == actorUid
        if (!isResident && !isAssignedWorker) {
            return false to "Only the resident or the assigned worker can verify this PIN."
        }
        if (!DoorstepPinRules.isWellFormed(enteredPin)) {
            return false to "Enter the 4-digit PIN."
        }

        var result = firebaseService.verifyDoorstepPinWithServer(jobId, enteredPin)

        // The resident holds the PIN, so the resident is who registers it when it is missing.
        if (result is DoorstepPinResult.NotRegistered && isResident &&
            DoorstepPinRules.isWellFormed(job.doorstepPin)
        ) {
            firebaseService.registerDoorstepPin(jobId, job.doorstepPin)
            result = firebaseService.verifyDoorstepPinWithServer(jobId, enteredPin)
        }

        if (result !is DoorstepPinResult.Verified) {
            return false to DoorstepPinRules.failureMessage(result)
        }

        db.jobPostDao().verifyDoorstepPin(jobId)
        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderName = "Doorstep Security",
                isFromUser = false,
                message = "🔑 Doorstep PIN verified by the server. Resident and worker confirmed present; the job has started.",
                timestampText = "Just now",
                isSystemNotification = true
            )
        )
        return true to null
    }

    /**
     * R07-P2-01: give the job's doorstep PIN to the server so it can verify it later.
     *
     * Called right after the job is created. A failure is not fatal — the PIN is registered lazily on
     * the first verification attempt — but it is attempted eagerly so the common path needs no retry.
     */
    suspend fun registerDoorstepPin(jobId: String, pin: String): Boolean {
        val ownerUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid) ?: return false
        val job = db.jobPostDao().getJobById(jobId) ?: return false
        if (job.postedByUid != ownerUid) return false
        return firebaseService.registerDoorstepPin(jobId, pin).isSuccess
    }

    suspend fun requestMaterialAdvance(jobId: String, amount: Double) {
        // The caller supplies a major-unit amount. Persist only an exact minor-unit conversion;
        // this must not silently change the requested advance by rounding to whole shillings.
        val amountMinor = Money.toMinorUnitsExact(amount)
            ?.takeIf { it > 0L } ?: return
        if (!isJobMoneyRepresentable(jobId)) return
        if (db.jobPostDao().updateMaterialAdvance(
                jobId = jobId,
                requested = true,
                amountMinor = amountMinor,
                status = "REQUESTED",
                receiptUrl = ""
            ) != 1) return
        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderName = "Worker Alert",
                isFromUser = false,
                // No receipt deadline here either. The capture step does not exist, so promising a
                // mandatory 60-minute upload to a worker who has no way to perform it is a false
                // instruction -- the same defect class as the fabricated receipt this path used to
                // write.
                message = "🛒 Early Parts Advance Requested: Worker requested 50% parts advance (${CurrencyRegion.formatMinor(amountMinor)}) from escrow to buy hardware.",
                timestampText = "Just now",
                isSystemNotification = false
            )
        )
    }

    /**
     * PAY-004: the resident's decision on a 50% materials advance.
     *
     * DECLINING is local: it moves the job's own flag and tells the worker. APPROVING is not a local
     * decision at all -- it spends money -- so it is delegated to the server and this method never
     * writes "DISBURSED" itself.
     *
     * What this replaced: the approval branch wrote `status = "DISBURSED"`, `amount = 0.0` and a
     * hard-coded receipt id `"img_receipt_hardware_store"` straight into Room, then posted a chat line
     * saying the money had reached the worker's MoMo wallet. No payout call was made. The sheet renders
     * "✅ 50% Advance Disbursed (UGX 0). Receipt upload verified." from exactly that flag, and the
     * server callable that does pay -- `createMoMoMaterialAdvance` -- had no client caller anywhere.
     * A worker could see a disbursement that never happened, with a fabricated receipt, at zero
     * shillings.
     *
     * Returns the server's verdict so the caller can say what actually happened instead of assuming
     * the happy path.
     */
    suspend fun respondToMaterialAdvance(jobId: String, approve: Boolean): MaterialAdvanceResult {
        if (!isJobMoneyRepresentable(jobId)) {
            return MaterialAdvanceResult.Unconfirmed("This job has money requiring review. No advance action was made; refresh the shared state before retrying.")
        }
        if (!approve) {
            if (db.jobPostDao().updateMaterialAdvanceStatus(
                    jobId = jobId,
                    requested = false,
                    status = "REJECTED"
                ) != 1) {
                return MaterialAdvanceResult.Unconfirmed("No open advance request changed. Refresh the job before trying again.")
            }
            db.chatMessageDao().insertMessage(
                ChatMessageEntity(
                    id = newChatMessageId(),
                    jobId = jobId,
                    senderName = "MoMo Vault",
                    isFromUser = false,
                    message = "❌ Material Advance Request declined by resident.",
                    timestampText = "Just now",
                    isSystemNotification = true
                )
            )
            return MaterialAdvanceResult.Failed("The resident declined the advance.")
        }

        val outcome = firebaseService.createMaterialAdvance(jobId)
        when (outcome) {
            is MaterialAdvanceResult.Disbursed -> {
                // The amount comes from the SERVER, never from the local materials subtotal. Reject
                // out-of-range/malformed result values and keep the request unchanged for review.
                val amountMinor = outcome.amountMinor.takeIf { it in 1L..9_007_199_254_740_991L }
                    ?: return MaterialAdvanceResult.Unconfirmed("The payout was reported but its amount could not be verified. Refresh the server status before retrying.")
                if (db.jobPostDao().updateMaterialAdvanceOutcome(
                        jobId = jobId,
                        requested = false,
                        amountMinor = amountMinor,
                        status = "DISBURSED"
                    ) != 1) {
                    return MaterialAdvanceResult.Unconfirmed("The payout was reported, but the local request changed. Refresh the server status before retrying.")
                }
                db.chatMessageDao().insertMessage(
                    ChatMessageEntity(
                        id = newChatMessageId(),
                        jobId = jobId,
                        senderName = "MoMo Vault",
                        isFromUser = false,
                        message = "💸 50% Material Advance Disbursed (${CurrencyRegion.formatMinor(amountMinor)}). Hardware store receipt photo pending.",
                        timestampText = "Just now",
                        isSystemNotification = true
                    )
                )
            }
            is MaterialAdvanceResult.Pending -> {
                // The server has initiated a payout, but the wallet has not settled it. Persist its
                // exact server amount in minor units, and do not alter the receipt evidence.
                val amountMinor = outcome.amountMinor.takeIf { it in 1L..9_007_199_254_740_991L }
                    ?: return MaterialAdvanceResult.Unconfirmed("The payout request may have started, but its amount could not be verified. Refresh the server status before retrying.")
                if (db.jobPostDao().updateMaterialAdvanceOutcome(
                        jobId = jobId,
                        requested = true,
                        amountMinor = amountMinor,
                        status = "REQUESTED"
                    ) != 1) {
                    return MaterialAdvanceResult.Unconfirmed("The payout request may have started, but the local request changed. Refresh the server status before retrying.")
                }
                // The server's sentence is for the person; it is not reconstructed from local data.
                val pendingNotice = outcome.message
                db.chatMessageDao().insertMessage(
                    ChatMessageEntity(
                        id = newChatMessageId(),
                        jobId = jobId,
                        senderName = "MoMo Vault",
                        isFromUser = false,
                        message = "💸 $pendingNotice",
                        timestampText = "Just now",
                        isSystemNotification = true
                    )
                )
            }
            is MaterialAdvanceResult.Failed -> {
                // A failure response is not a reason to erase the requested amount or receipt. Keep
                // the request retryable only if it is still the same open local request.
                if (db.jobPostDao().updateMaterialAdvanceStatus(
                        jobId = jobId,
                        requested = true,
                        status = "REQUESTED"
                    ) == 1) {
                    val failureNotice = outcome.message
                    db.chatMessageDao().insertMessage(
                        ChatMessageEntity(
                            id = newChatMessageId(),
                            jobId = jobId,
                            senderName = "MoMo Vault",
                            isFromUser = false,
                            message = "⚠️ Material Advance not sent. $failureNotice",
                            timestampText = "Just now",
                            isSystemNotification = true
                        )
                    )
                }
            }
            is MaterialAdvanceResult.Unconfirmed -> Unit
        }
        return outcome
    }

    suspend fun updatePaymentChannel(jobId: String, channel: String, phone: String) {
        db.jobPostDao().updatePaymentChannel(jobId, channel, phone)
    }

    private val chatSender = com.example.data.remote.ChatSendCoordinator(
        currentUid = { resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid) },
        send = { request -> firebaseService.sendChatMessage(request) },
        store = RoomChatIntentStore(db)
    )

    suspend fun loadChatDraft(jobId: String, uid: String): String =
        chatSender.withPrivateState(uid) { RoomChatDraftStore(db).load(uid, jobId) }
    suspend fun saveChatDraft(jobId: String, uid: String, text: String) =
        chatSender.withPrivateState(uid) { RoomChatDraftStore(db).save(uid, jobId, text) }
    suspend fun loadPendingChatMessages(jobId: String, uid: String): List<com.example.data.remote.ChatSendRequest> =
        chatSender.pendingFor(jobId, uid)

    /** FULL-029: retry only a durable, owner-scoped uncertain intent; never allocate a new ID here. */
    suspend fun retryPendingChatMessage(request: com.example.data.remote.ChatSendRequest): Boolean =
        chatSender.retryPending(request)

    /** FULL-029: do not cache a successful-looking bubble before server acknowledgement. */
    suspend fun sendChatMessage(jobId: String, text: String): Boolean =
        chatSender.send(jobId, text)

    /**
     * C2-2 Fix #5 (F5): authorship predicate for edit/delete/moderation/attribution decisions.
     *
     * Returns `false` when there is no authenticated uid, when the message's `senderId` is NULL
     * (a legacy message or a system notification with no human author) or when it names another
     * account. There is no display-name, `isFromUser`, phone or newest-row fallback.
     */
    fun isMessageAuthoredByCurrentUser(message: ChatMessageEntity): Boolean {
        val uid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid) ?: return false
        return message.senderId != null && message.senderId == uid
    }

    /**
     * GAP-007 AC4: the reports this account filed, live from the server.
     *
     * Deliberately not [getReportsForUser], which is the local Room query: a message report writes no
     * local row (see [reportMessage]), so the Room list would omit exactly the reports filed inside a
     * conversation. That list also dies with the install. The server collection is the record and the
     * rules already scope it to `reportedBy == request.auth.uid`.
     */
    fun getMyReportHistory(reporterUid: String): Flow<List<ReportHistoryItem>> =
        firebaseService.streamMyReports(reporterUid)

    fun getFirestoreChatMessages(jobId: String): Flow<List<Map<String, Any>>> {
        return firebaseService.streamChatMessages(jobId)
    }

    fun getRealtimeChatMessages(jobId: String): Flow<List<ChatMessageEntity>> =
        getRealtimeChatHistory(jobId).map { batch -> batch.items.map { it.value } }

    fun getRealtimeChatHistory(jobId: String): Flow<com.example.data.remote.ChatHistoryRead<com.example.data.remote.ChatHistoryItem<ChatMessageEntity>>> =
        firebaseService.streamChatHistory(jobId).map { batch ->
            com.example.data.remote.ChatHistoryRead(
                items = mapChatHistory(jobId, batch.items), fromCache = batch.fromCache
            )
        }

    suspend fun loadOlderChatHistory(jobId: String, before: com.example.data.remote.ChatHistoryCursor?):
        com.example.data.remote.ChatHistoryPage<com.example.data.remote.ChatHistoryItem<ChatMessageEntity>> {
        val page = firebaseService.loadOlderChatHistory(jobId, before)
        return com.example.data.remote.ChatHistoryPage(mapChatHistory(jobId, page.items), page.hasMore)
    }

    private suspend fun mapChatHistory(jobId: String, firestoreMessages: List<Map<String, Any>>):
        List<com.example.data.remote.ChatHistoryItem<ChatMessageEntity>> {
        // AUDIT-R39: `isFromUser` and `senderName` are now derived HERE, for the reader, instead
        // of being read back from the document. The stored values were whatever the sender
        // meant: the name was the literal "You (<district>)" and `isFromUser` was always true,
        // so the receiving party saw every bubble -- theirs and mine -- labelled "You" and
        // aligned right. A stored message has an author, not a point of view; the point of view
        // belongs to whoever is reading, which is this loop.
        val readerUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
        check(readerUid != null) { "Sign in to read chat" }
        // Resolve each distinct other-author name ONCE per emission, not once per message: a
        // 200-message thread between two people has one name to look up, not 200.
        val authorNames = firestoreMessages
            .mapNotNull { it["senderId"] as? String }
            .filter { it.isNotBlank() && it != readerUid }
            .distinct()
            .associateWith { uid ->
                db.userProfileDao().getUserProfileByIdOnce(uid)?.fullName?.takeIf { it.isNotBlank() }
            }
        val mapped = firestoreMessages.map { msg ->
            val id = msg["docId"] as? String ?: error("Chat document ID is unavailable")
            // C2-2 Fix #5 (F5): preserve the authenticated author through deserialization.
            // Legacy documents have no `senderId` key, so this stays null = unknown author —
            // it is NEVER back-filled from senderName, and a null never means "mine".
            val senderId = msg["senderId"] as? String
            val text = msg["text"] as? String ?: ""
            // Fail closed: an unknown author is never "me". A legacy document with no senderId
            // therefore renders on the left with no name, rather than claiming to be mine.
            val isFromUser = readerUid != null && senderId == readerUid
            // Display text only; it is never identity. `senderName` written by older builds is
            // ignored on purpose -- it was the sender's own "You (<district>)" label, which is
            // wrong on the other party's screen. A name that cannot be resolved degrades to a
            // nameless bubble: never the uid, and never a label borrowed from another field.
            val senderName = when {
                isFromUser -> "You"
                senderId == null -> ""
                else -> authorNames[senderId].orEmpty()
            }
            val timestamp = com.example.data.remote.chatTimestamp(msg["timestamp"])
            com.example.data.remote.ChatHistoryItem(id, timestamp, ChatMessageEntity(
                id = id,
                jobId = jobId,
                senderId = senderId?.takeIf { it.isNotBlank() },
                senderName = senderName,
                isFromUser = isFromUser,
                message = text,
                timestampText = formatTimestamp(timestamp),
                isSystemNotification = false
            ))
        }
        check(resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid) == readerUid) { "Chat account changed" }
        return mapped
    }

    // Local row ids come from `LocalIds` — see that file for why a millisecond-only id loses rows
    // under `OnConflictStrategy.REPLACE` and why a bare UUID would scramble the chat transcript.
    private fun newChatMessageId(): String = LocalIds.chatMessage()

    private fun newLocalId(prefix: String): String = LocalIds.of(prefix)

    private fun formatTimestamp(timestamp: Long): String {
        val now = System.currentTimeMillis()
        val diff = now - timestamp
        return when {
            diff < 60000 -> "Just now"
            diff < 3600000 -> "${diff / 60000} min ago"
            diff < 86400000 -> "${diff / 3600000} hrs ago"
            else -> "${diff / 86400000} days ago"
        }
    }

    suspend fun endorseSkill(providerId: String, skillName: String, neighborName: String, district: String) {
        val endorsement = SkillEndorsementEntity(
            id = newLocalId("end"),
            providerId = providerId,
            skillName = skillName,
            endorsedByNeighborName = neighborName,
            neighborDistrict = district
        )
        db.skillEndorsementDao().insertEndorsement(endorsement)
        db.serviceProviderDao().incrementEndorsements(providerId)
    }

    /**
     * REM-023 / GAP-006: server-verified operator access, with the capabilities the server will honour.
     *
     * The UI must not unlock on a local boolean, and it must not render a control the server would refuse;
     * both come from this one answer.
     */
    suspend fun checkAdminAccess(forceRefreshToken: Boolean = false): com.example.data.remote.AdminAccess {
        return firebaseService.checkAdminAccess(forceRefreshToken)
    }

    suspend fun getAdminVerificationQueue(): List<Map<String, Any>> {
        return firebaseService.getPendingVerificationQueue()
    }

    suspend fun submitAdminVerificationDecision(userId: String, decision: String, feedback: String): Boolean {
        return firebaseService.reviewWorkerApplication(userId, decision, feedback)
    }

    suspend fun setWorkerActivation(userId: String, activate: Boolean, reason: String): Boolean {
        return firebaseService.setWorkerActivationStatus(userId, activate, reason)
    }

    // ==================== R10: Safety Desk (reports triage) ====================

    /** R10-P2-02/P2-07: the safety-desk queue, admin-gated on the server. */
    suspend fun getReportsQueue(status: String? = null): List<Map<String, Any>> {
        return firebaseService.getReportsQueue(status)
    }

    /** R10-P2-02: record a triage decision; the server's sentence comes back verbatim. */
    suspend fun resolveReport(
        reportId: String,
        status: String,
        outcome: String,
        notes: String = ""
    ): ReportResolutionOutcome {
        if (reportId.isBlank()) {
            return ReportResolutionOutcome.Rejected("No report selected — nothing was sent.")
        }
        if (ReportCategories.closesReport(status) && outcome.trim().length < 5) {
            return ReportResolutionOutcome.Rejected(
                "Closing a report needs an outcome an auditor can read — nothing was sent."
            )
        }
        return firebaseService.resolveReport(reportId, status, outcome, notes)
    }

    /** R10-P2-07: the desk's metrics line. Null means it could not be read, not that the desk is clear. */
    suspend fun getSafetyMetrics(): String? = firebaseService.fetchSafetyMetrics()

    // ==================== AUDIT-A-ARBITRATE: Dispute Arbitration ====================

    /**
     * Fetches the admin dispute queue via the `getDisputesQueue` Cloud Function.
     * Admin-gated server-side; returns empty list on failure.
     */
    suspend fun getDisputesQueue(
        purposeRef: String,
        status: String? = null,
        reference: String? = null
    ): List<Map<String, Any>> {
        return firebaseService.getDisputesQueue(purposeRef, status, reference)
    }

    /**
     * Resolves/rejects/escalates a dispute via the `resolveDispute` Cloud Function.
     * Admin-gated server-side; returns true on success.
     */
    suspend fun resolveDispute(
        disputeId: String,
        resolution: String,
        resolutionType: String?,
        resolutionAmount: Double?,
        adminNotes: String?
    ): Boolean {
        return firebaseService.resolveDispute(
            disputeId, resolution, resolutionType, resolutionAmount, adminNotes
        )
    }

    /** Records an exact, minor-unit recurring-rate proposal locally; it is not a server agreement. */
    suspend fun submitRecurringProposal(jobId: String, workerId: String, proposedRate: Double, proposalTerms: String): Boolean {
        val negotiatedRateMinor = Money.toMinorUnitsExact(proposedRate)
            ?.takeIf { it > 0L } ?: return false
        if (!isJobMoneyRepresentable(jobId)) return false
        val rateText = Money.format(negotiatedRateMinor)
        val schedule = proposalTerms.ifBlank { "recurring schedule" }
        // The former `proposal` map here was never written anywhere; keeping it implied a persisted
        // proposal document that does not exist. The job row and the chat message are the record.
        if (db.jobPostDao().updateRecurringProposal(
                jobId = jobId,
                proposalJson = "Worker $workerId proposes UGX $rateText/$schedule",
                negotiatedRateMinor = negotiatedRateMinor,
                status = "PENDING"
            ) != 1) return false
        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderName = "Worker",
                isFromUser = false,
                message = "📋 Recurring contract proposal submitted: UGX $rateText/$schedule. Awaiting client acceptance.",
                timestampText = "Just now",
                isSystemNotification = false
            )
        )
        return true
    }

    suspend fun respondToRecurringProposal(jobId: String, accept: Boolean) {
        if (!isJobMoneyRepresentable(jobId)) return
        val newStatus = if (accept) "ACCEPTED" else "REJECTED"
        if (db.jobPostDao().updateRecurringProposalStatus(jobId, newStatus) != 1) return

        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderName = "System",
                isFromUser = false,
                message = if (accept) "✅ Recurring contract proposal accepted! Negotiated rate is now locked." else "❌ Recurring contract proposal declined by client.",
                timestampText = "Just now",
                isSystemNotification = true
            )
        )
    }

    /** Poll only while a foreground collector is active; no offline queue or optimistic decision. */
    fun observeConnectedQuoteState(jobId: String? = null): Flow<QuoteWorkflowState> = flow {
        val uid = firebaseService.getCurrentUser()?.uid
        var last = QuoteWorkflowState()
        emit(last)
        while (uid != null && firebaseService.getCurrentUser()?.uid == uid) {
            last = try {
                firebaseService.fetchConnectedQuoteState(jobId)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                last.copy(confirmed = false, message = "Quote sync could not be confirmed. Displayed terms may be out of date. Reconnect and refresh before deciding.")
            }
            if (firebaseService.getCurrentUser()?.uid != uid) break
            emit(last)
            delay(15_000)
        }
    }

    fun getQuotesForJob(jobId: String): Flow<List<JobQuoteEntity>> {
        return db.jobQuoteDao().getQuotesForJob(jobId)
    }

    fun getQuotesByWorker(workerId: String): Flow<List<JobQuoteEntity>> {
        return db.jobQuoteDao().getQuotesByWorker(workerId)
    }

    /**
     * AUDIT-W-QUOTE: Outcome of a secured quote submission.
     */
    sealed class QuoteSubmissionResult {
        data class Success(val quoteId: String) : QuoteSubmissionResult()
        object NotAuthenticated : QuoteSubmissionResult()
        object InvalidRate : QuoteSubmissionResult()
        object InvalidHours : QuoteSubmissionResult()
        object InvalidTotal : QuoteSubmissionResult()
        object JobNotFound : QuoteSubmissionResult()
        object InvalidJobState : QuoteSubmissionResult()
        object SelfQuoteForbidden : QuoteSubmissionResult()
        object DuplicatePendingQuote : QuoteSubmissionResult()
        data class Unconfirmed(val reason: String) : QuoteSubmissionResult()
    }

    /**
     * AUDIT-W-QUOTE: Outcome of a secured quote response (accept/reject).
     */
    sealed class QuoteResponseResult {
        object Success : QuoteResponseResult()
        object NotAuthenticated : QuoteResponseResult()
        object JobNotFound : QuoteResponseResult()
        object QuoteNotFound : QuoteResponseResult()
        object JobMismatch : QuoteResponseResult()
        object NotAuthorized : QuoteResponseResult()
        object QuoteAlreadyTerminal : QuoteResponseResult()
        object QuoteAmountNeedsReview : QuoteResponseResult()
        object QuoteChanged : QuoteResponseResult()
        object InvalidJobState : QuoteResponseResult()

        /**
         * GAP-026: the server would not price the job, so nothing was accepted and nothing was written.
         *
         * Carries the server's own sentence where it sent one, because "this quote is for a job that no
         * longer exists" is something the resident can act on and a generic failure is not. The quote
         * stays PENDING and the job untouched -- a refusal here is a no-op, which is what makes retrying
         * safe.
         */
        data class PriceUnavailable(val reason: String) : QuoteResponseResult()
    }


    /**
     * GAP-026: the LABOUR base a quote contributes, as whole UGX.
     *
     * Delegates to `AcceptedQuoteAmounts` so there is exactly ONE mapping from a quote to the server's
     * labour input. That mapping decides the fee base, so a second copy could drift from the one the
     * tests execute -- which is the class of defect `check_platform_fee_single_source` exists for.
     */
    internal fun acceptedLaborUgx(quote: JobQuoteEntity): Long? =
        AcceptedQuoteAmounts.laborUgx(quote.proposedRateMinor, quote.proposedHours)

    /**
     * GAP-026: the materials the customer reimburses -- the agreed total less labour.
     *
     * Materials are OUTSIDE the fee base by policy, so this figure must never enter the deduction; it
     * exists only so the server can state what the customer is paying for.
     */
    internal fun acceptedMaterialsUgx(quote: JobQuoteEntity): Long? =
        AcceptedQuoteAmounts.materialsUgx(quote.totalQuoteMinor, acceptedLaborUgx(quote))

    /**
     * Connected mutation boundary for worker quotes. Amount shape is checked locally for prompt
     * feedback, while the callable authorizes the Firebase identity, job state/ownership, worker
     * eligibility and duplicate rules. Only its validated quote receipt is treated as success.
     */
    suspend fun submitQuote(
        jobId: String,
        workerName: String,
        proposedRate: Double,
        proposedHours: Double,
        notes: String
    ): QuoteSubmissionResult {
        val proposedRateMinor = Money.toMinorUnitsExact(proposedRate)
            ?.takeIf { it in 1L..9_007_199_254_740_991L && Money.toMajorUnitsExact(it) != null }
            ?: return QuoteSubmissionResult.InvalidRate
        if (!proposedHours.isFinite() || proposedHours <= 0.0) return QuoteSubmissionResult.InvalidHours
        if (com.example.util.QuoteMoney.wholeUgxTotalMinor(proposedRate, proposedHours) == null) {
            return QuoteSubmissionResult.InvalidTotal
        }
        val workerUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
        if (workerUid == null) return QuoteSubmissionResult.NotAuthenticated
        return try {
            val (quote, _) = QuoteWorkflowDecoder.decision(
                firebaseService.submitConnectedQuote(jobId, proposedRateMinor, proposedHours, notes)
            )
            check(firebaseService.getCurrentUser()?.uid == workerUid && quote.workerId == workerUid && quote.jobId == jobId)
            check(quote.proposedRateMinor == proposedRateMinor && quote.proposedHours == proposedHours && quote.notes == notes)
            QuoteSubmissionResult.Success(quote.id)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            // A timeout may follow a commit. Exact terms derive the same server ID on every device.
            QuoteSubmissionResult.Unconfirmed("Submission was not confirmed. Refresh quotes, then retry the same terms if needed. The server may already have saved it.")
        }
    }

    /** Legacy Room-only compatibility helper. NOT a connected mutation boundary; no production caller. */
    internal suspend fun submitQuoteInternal(
        jobId: String,
        workerUid: String?,
        workerName: String,
        proposedRate: Double,
        proposedHours: Double,
        notes: String
    ): QuoteSubmissionResult {
        // 1. Authoritative worker identity (F6/F7 rule). Never caller-supplied, never synthetic.
        val uid = resolveAuthoritativeUid(workerUid)
            ?: return QuoteSubmissionResult.NotAuthenticated

        // 2. Validate proposedRate (finite, positive, non-NaN).
        if (proposedRate.isNaN() || proposedRate.isInfinite() || proposedRate <= 0.0) {
            return QuoteSubmissionResult.InvalidRate
        }

        // 3. Validate proposedHours (finite, positive, non-NaN).
        if (proposedHours.isNaN() || proposedHours.isInfinite() || proposedHours <= 0.0) {
            return QuoteSubmissionResult.InvalidHours
        }

        // 4. Load authoritative job from database.
        val job = db.jobPostDao().getJobById(jobId)
            ?: return QuoteSubmissionResult.JobNotFound

        // 5. Validate job state: Room also stores display labels such as "Requested".
        val jobStatus = JobStatusVocabulary.canonical(job.status)
        if (jobStatus == null || jobStatus !in QUOTABLE_JOB_STATES) {
            return QuoteSubmissionResult.InvalidJobState
        }

        // 6. Self-quoting prevention and owner verification.
        if (job.postedByUid == null || job.postedByUid == uid) {
            return QuoteSubmissionResult.SelfQuoteForbidden
        }

        // 7. Duplicate pending quote check.
        if (db.jobQuoteDao().countPendingQuotesForWorkerAndJob(jobId, uid) > 0) {
            return QuoteSubmissionResult.DuplicatePendingQuote
        }

        // R04: a millisecond timestamp is not a unique key. Two submissions in the same millisecond
        // produced the same id, and `insertQuote` resolves a duplicate id by UPDATE — so the second
        // quote overwrote the first and the job owner never saw it. The same generator already made
        // withdrawal rows collide across workers (fixed there with a UUID); use it here too.
        val quoteId = "quote_" + java.util.UUID.randomUUID().toString()
        val proposedRateMinor = Money.toMinorUnitsExact(proposedRate)
            ?.takeIf { it in 1L..9_007_199_254_740_991L && Money.toMajorUnitsExact(it) != null }
            ?: return QuoteSubmissionResult.InvalidRate
        val totalQuoteMinor = com.example.util.QuoteMoney.wholeUgxTotalMinor(proposedRate, proposedHours)
            ?: return QuoteSubmissionResult.InvalidTotal
        val quote = JobQuoteEntity(
            id = quoteId,
            jobId = jobId,
            workerId = uid,
            workerName = workerName,
            proposedRateMinor = proposedRateMinor,
            proposedHours = proposedHours,
            totalQuoteMinor = totalQuoteMinor,
            notes = notes,
            status = "PENDING"
        )
        db.jobQuoteDao().insertQuote(quote)
        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderId = uid,
                senderName = workerName,
                isFromUser = false,
                // Both rate and total are rendered from their stored integer minor units.
                message = "📋 Quote submitted: ${Money.formatUgx(totalQuoteMinor)} (${proposedHours}hrs @ ${Money.formatUgx(proposedRateMinor)}/hr). ${if (notes.isNotBlank()) "Note: $notes" else ""}",
                timestampText = "Just now",
                isSystemNotification = false
            )
        )

        createNotification(
            NotificationEntity(
                id = LocalIds.of("notif_quote"),
                userId = uid,
                type = "NEW_QUOTE",
                title = "Quote Submitted",
                body = "Your quote for job $jobId has been submitted successfully.",
                jobId = jobId,
                createdAt = System.currentTimeMillis()
            )
        )

        return QuoteSubmissionResult.Success(quoteId)
    }

    suspend fun respondToQuote(quoteId: String, jobId: String, accept: Boolean, shownTerms: QuoteApproval? = null): QuoteResponseResult {
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
        if (actorUid == null) return QuoteResponseResult.NotAuthenticated
        if (shownTerms == null || shownTerms.quoteId != quoteId || shownTerms.jobId != jobId) return QuoteResponseResult.QuoteChanged
        if (accept && !com.example.util.QuoteMoney.isUsable(shownTerms.totalMinor, shownTerms.rateMinor, shownTerms.hours)) {
            return QuoteResponseResult.QuoteAmountNeedsReview
        }
        if (accept) {
            val job = db.jobPostDao().getJobById(jobId) ?: return QuoteResponseResult.JobNotFound
            if (!job.hasRepresentableMoneyFields || db.jobPostDao().getMoneyRecoveryFields(jobId).isNotEmpty()) {
                return QuoteResponseResult.QuoteAmountNeedsReview
            }
        }
        return try {
            val (quote, job) = QuoteWorkflowDecoder.decision(firebaseService.respondToConnectedQuote(quoteId, jobId, accept, shownTerms))
            check(firebaseService.getCurrentUser()?.uid == actorUid && quote.id == quoteId && quote.jobId == jobId)
            check(job["postedByUid"] == actorUid && quote.status == (if (accept) "ACCEPTED" else "REJECTED"))
            check(QuoteApproval.from(quote) == shownTerms)
            if (accept) check(job["acceptedQuoteId"] == quote.id && job["assignedProviderUid"] == quote.workerId)
            QuoteResponseResult.Success
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            QuoteResponseResult.PriceUnavailable("Decision was not confirmed. Refresh the shared quote and job state before retrying the same decision; it may already have committed.")
        }
    }

    /** Legacy Room-only compatibility helper. NOT a connected mutation boundary; no production caller. */
    internal suspend fun respondToQuoteInternal(
        quoteId: String,
        jobId: String,
        actorUid: String?,
        accept: Boolean,
        shownTerms: QuoteApproval? = null
    ): QuoteResponseResult {
        // 1. Authoritative actor identity.
        val uid = resolveAuthoritativeUid(actorUid)
            ?: return QuoteResponseResult.NotAuthenticated

        // 2. Load authoritative job.
        val job = db.jobPostDao().getJobById(jobId)
            ?: return QuoteResponseResult.JobNotFound
        if (accept && (!job.hasRepresentableMoneyFields || db.jobPostDao().getMoneyRecoveryFields(jobId).isNotEmpty())) {
            return QuoteResponseResult.QuoteAmountNeedsReview
        }

        // 3. Ownership authorization: only the job owner can respond to quotes.
        if (job.postedByUid == null || job.postedByUid != uid) {
            return QuoteResponseResult.NotAuthorized
        }

        // 4. Load quote.
        val quote = db.jobQuoteDao().getQuoteById(quoteId)
            ?: return QuoteResponseResult.QuoteNotFound

        // 5. Job binding check.
        if (quote.jobId != jobId) {
            return QuoteResponseResult.JobMismatch
        }

        // 6. Terminal quote check: only PENDING quotes can be responded to.
        if (quote.status != "PENDING") {
            return QuoteResponseResult.QuoteAlreadyTerminal
        }

        // 7. Job state check: job cannot be in a terminal state.
        // Room may contain display labels such as "Review" or "Completed". A null parse must
        // not let a terminal or unknown status bypass the quote-response gate.
        val jobStatus = JobStatusVocabulary.canonical(job.status) ?: return QuoteResponseResult.InvalidJobState
        if (jobStatus in setOf(
                JobStatus.CANCELLED,
                JobStatus.COMPLETED,
                JobStatus.EXPIRED,
                JobStatus.PAYMENT_RELEASED
            ) || (accept && job.escrowStatus != "QUOTE_PENDING")
        ) {
            return QuoteResponseResult.InvalidJobState
        }

        // A different row means the person is deciding on stale terms, regardless of whether the
        // replacement is itself priceable. Tell them to refresh before classifying the new amount;
        // this still fails closed and never accepts the changed quote.
        if (accept && shownTerms != null && shownTerms != QuoteApproval.from(quote)) {
            return QuoteResponseResult.QuoteChanged
        }
        if (accept && !com.example.util.QuoteMoney.isUsable(quote.totalQuoteMinor, quote.proposedRateMinor, quote.proposedHours)) {
            return QuoteResponseResult.QuoteAmountNeedsReview
        }
        // Accept only the terms the user actually selected, not a newer row fetched after the tap.
        // The snapshot is a local stale-data guard, not proof of authorization or server agreement.
        if (accept && shownTerms == null) {
            return QuoteResponseResult.QuoteChanged
        }
        val newStatus = if (accept) "ACCEPTED" else "REJECTED"
        // N1: the quote is the negotiated price, so accepting it must price the job. This was the
        // gap: acceptance updated the quote row and told the worker "your quote has been accepted"
        // while the job kept its original grandTotal, which is what EscrowAndProofSheet charges.
        // A worker who quoted 400,000 on a 250,000 job was paid out of a 250,000 escrow.
        //
        // Pricing and the status change happen in ONE transaction: the quote can never end up
        // ACCEPTED with the old price still on the job, and a pricing failure leaves both untouched
        // so the resident can retry or reject.
        // GAP-026 / D-2026-11-24-48: THE PRICE COMES FROM THE SERVER, OR THERE IS NO ACCEPTANCE.
        //
        // This used to call `JobMoney.fromAcceptedQuote`, which computed labour, the 10% deduction and
        // the split here, on the device, and then stored the result as the job's price. The arithmetic
        // agreed with the server, but it was still the client deciding what the job costs -- and the
        // amount it wrote became the FEE BASE that `onJobPricedByQuote` later re-derived the snapshot
        // from. So a client that wrote a different `laborTotal` moved the worker's payout, even though
        // the snapshot itself was computed server-side.
        //
        // Now the labour figure is published by the server and the job stores what the server said. If
        // the server cannot price it, acceptance does not happen: there is deliberately no branch that
        // falls back to the local calculation, because a fallback would silently reintroduce the
        // authority this change removes -- and it would do so exactly when the network is unreliable,
        // which is when a wrong price is hardest to notice.
        //
        // `PriceUnavailable` is its own result rather than `QuoteAmountNeedsReview`: the quote may be
        // perfectly well formed and the server simply unreachable. Collapsing the two would tell the
        // resident their quote is bad when the truth is that nothing was decided and they can retry.
        val priced: ServerPricing? = if (accept) {
            // Both operands are NULLABLE, and that is deliberate: `AcceptedQuoteAmounts` refuses a
            // quote whose rate x hours will not produce a whole positive shilling figure, and one
            // whose agreed total contradicts its own labour. This call site previously passed them
            // straight to `PriceSource.price(Long, Long)` and did not compile -- the compiler, not a
            // test, was what caught it. Null means "cannot be priced", so it is answered as a refusal
            // with an actionable sentence. It is NOT floored to zero and NOT replaced with the local
            // `JobMoney` calculation this change exists to remove: a zero would ask the server to
            // price nothing, and a fallback would restore client authority exactly when the quote is
            // malformed.
            val labor = acceptedLaborUgx(quote)
            val materials = acceptedMaterialsUgx(quote)
            if (labor == null || materials == null) {
                return QuoteResponseResult.PriceUnavailable(
                    "This quote's amounts cannot be priced. Ask the worker to resubmit it."
                )
            }
            when (val result = priceSource.price(laborTotal = labor, materialsSubtotal = materials)) {
                is ServerPricingResult.Priced -> result.pricing.takeIf { it.isSelfConsistent }
                    ?: return QuoteResponseResult.PriceUnavailable("The pricing response could not be verified. No changes were made.")
                is ServerPricingResult.Refused -> return QuoteResponseResult.PriceUnavailable(result.reason)
            }
        } else {
            null
        }

        data class PersistedPrice(
            val grandTotalMinor: Long,
            val laborTotalMinor: Long,
            val materialsSubtotalMinor: Long,
            val platformFeeMinor: Long,
            val laborRateMinor: Long
        )
        val persistedPrice: PersistedPrice? = priced?.let { serverPrice ->
            val grandTotalMinor = Money.toMinorUnitsExact(serverPrice.customerTotal)
                ?: return QuoteResponseResult.PriceUnavailable("The agreed total is outside the supported amount range.")
            val laborTotalMinor = Money.toMinorUnitsExact(serverPrice.laborAmount)
                ?: return QuoteResponseResult.PriceUnavailable("The labor amount is outside the supported amount range.")
            val materialsSubtotalMinor = Money.toMinorUnitsExact(serverPrice.materialsAmount)
                ?: return QuoteResponseResult.PriceUnavailable("The materials amount is outside the supported amount range.")
            val platformFeeMinor = Money.toMinorUnitsExact(serverPrice.customerPlatformFee)
                ?: return QuoteResponseResult.PriceUnavailable("The fee amount is outside the supported amount range.")
            val laborRateMinor = quote.proposedRateMinor
                ?: return QuoteResponseResult.PriceUnavailable("The quote rate needs review before acceptance.")
            PersistedPrice(grandTotalMinor, laborTotalMinor, materialsSubtotalMinor, platformFeeMinor, laborRateMinor)
        }

        val accepted = try {
            db.withTransaction {
                // Pricing suspends on a server call. Re-read the job in the same Room transaction as
                // the quote update so a cancellation, reassignment, changed price or new recovery row
                // is not overwritten. This protects only the local database; the separate Firestore
                // acceptance gap remains.
                val current = db.jobPostDao().getJobById(jobId) ?: return@withTransaction false
                if (accept && (!current.hasRepresentableMoneyFields ||
                        db.jobPostDao().getMoneyRecoveryFields(jobId).isNotEmpty())) {
                    return@withTransaction false
                }
                if (current.postedByUid != job.postedByUid || current.status != job.status ||
                    current.escrowStatus != job.escrowStatus || current.assignedProviderUid != job.assignedProviderUid ||
                    current.assignedProviderId != job.assignedProviderId || current.grandTotalMinor != job.grandTotalMinor ||
                    current.budgetMinor != job.budgetMinor || current.materialsCostMinor != job.materialsCostMinor ||
                    current.laborTotalMinor != job.laborTotalMinor || current.materialsSubtotalMinor != job.materialsSubtotalMinor ||
                    current.platformFeeMinor != job.platformFeeMinor || current.laborRateMinor != job.laborRateMinor ||
                    current.laborHours != job.laborHours) {
                    return@withTransaction false
                }
                val updated = db.jobQuoteDao().updateQuoteStatus(quoteId, newStatus,
                    expectedTotalMinor = shownTerms?.totalMinor, expectedRate = shownTerms?.rateMinor,
                    expectedHours = shownTerms?.hours, expectedJobId = shownTerms?.jobId,
                    expectedWorkerId = shownTerms?.workerId, expectedWorkerName = shownTerms?.workerName,
                    expectedNotes = shownTerms?.notes, expectedSubmittedAt = shownTerms?.submittedAt)
                if (updated != 1) return@withTransaction false
                if (priced != null) {
                    // `withTransaction` commits a normal return, including false. Once the quote row
                    // has changed, every later guarded-write failure must throw so Room rolls back all
                    // earlier changes instead of committing an accepted quote without its price.
                    val amounts = persistedPrice ?: throw QuoteAcceptanceTransactionAborted()
                    if (db.jobPostDao().applyAcceptedQuotePrice(
                            jobId = jobId,
                            grandTotalMinor = amounts.grandTotalMinor,
                            laborTotalMinor = amounts.laborTotalMinor,
                            materialsSubtotalMinor = amounts.materialsSubtotalMinor,
                            platformFeeMinor = amounts.platformFeeMinor,
                            laborRateMinor = amounts.laborRateMinor,
                            laborHours = quote.proposedHours
                        ) != 1) throw QuoteAcceptanceTransactionAborted()
                    // N2: assignment and pricing commit together. Accepting a quote IS hiring the worker
                    // who submitted it: the worker is told "your quote has been accepted", so the job
                    // must record them as the assigned provider in the same transaction.
                    //
                    // `quote.workerId` is a Firebase UID, not a catalogue id -- see the DAO contract.
                    val workerUid = resolveAuthoritativeUid(quote.workerId)
                        ?: throw QuoteAcceptanceTransactionAborted()
                    if (db.jobPostDao().assignAcceptedQuoteWorker(
                            jobId = jobId,
                            workerUid = workerUid,
                            workerName = quote.workerName
                        ) != 1) throw QuoteAcceptanceTransactionAborted()
                }
                true
            }
        } catch (_: QuoteAcceptanceTransactionAborted) {
            false
        }
        if (!accepted) {
            // A competing writer, quarantine or changed terms invalidates the earlier read.
            return if (accept) QuoteResponseResult.QuoteChanged else QuoteResponseResult.QuoteAlreadyTerminal
        }

        val workerId = quote.workerId.takeIf { it.isNotBlank() }
        if (workerId != null) {
            db.chatMessageDao().insertMessage(
                ChatMessageEntity(
                    id = newChatMessageId(),
                    jobId = jobId,
                    senderId = uid,
                    senderName = "System",
                    isFromUser = false,
                    message = if (accept) "✅ Quote accepted." else "❌ Quote declined.",
                    timestampText = "Just now",
                    isSystemNotification = true
                )
            )

            createNotification(
                NotificationEntity(
                    id = LocalIds.of("notif_quote"),
                    userId = workerId,
                    type = if (accept) "QUOTE_ACCEPTED" else "QUOTE_REJECTED",
                    title = if (accept) "Quote Accepted!" else "Quote Declined",
                    body = if (accept) "Your quote for job $jobId has been accepted!" else "Your quote for job $jobId has been declined.",
                    jobId = jobId,
                    createdAt = System.currentTimeMillis()
                )
            )
        }

        return QuoteResponseResult.Success
    }

    suspend fun countPendingQuotesForJob(jobId: String): Int {
        return db.jobQuoteDao().countPendingQuotesForJob(jobId)
    }

    fun getPendingActions(): Flow<List<PendingActionEntity>> {
        return db.pendingActionDao().getPendingActions()
    }

    /**
     * N11: the work that was abandoned, not the work still waiting.
     *
     * A queued action that exhausts its retries is dead-lettered as `FAILED`, and until now nothing
     * could read that status: every query filtered on `PENDING`, so an action could be given up on
     * with no screen, banner or message ever mentioning it. Exposing the rows is what lets the app
     * tell the user their action will not happen on its own.
     */
    fun getFailedActions(): Flow<List<PendingActionEntity>> {
        return db.pendingActionDao().getFailedActions()
    }

    suspend fun getFailedActionsCount(): Int = db.pendingActionDao().countFailedActions()

    /**
     * Explicit discard is allowed only for a failed status intent, whose job row stays unchanged.
     * Job creation and photo failures cannot be discarded here: the local request/photo is the only
     * copy and must remain retryable until it is confirmed remotely.
     */
    suspend fun retryFailedAction(actionId: String): Boolean {
        val action = db.pendingActionDao().getActionById(actionId) ?: return false
        if (action.status != "FAILED") return false
        return when (action.actionType) {
            JobMirrorRetryQueue.ACTION_TYPE -> jobMirrorRetries.retryFailed(action.payloadJson)
            JobPhotoUploadRetryQueue.ACTION_TYPE -> jobPhotoRetries.retryFailed(action.payloadJson)
            JobStatusRetryQueue.ACTION_TYPE -> jobStatusRetries.retryFailed(action.id)
            else -> false
        }
    }

    /**
     * Discard is intentionally narrower than the DAO primitive: only an explicit failed status intent
     * may be dropped. Job creation/photo failures remain retained because deleting their retry row
     * could strand customer data without a server copy.
     */
    suspend fun discardFailedAction(actionId: String): Boolean =
        jobStatusRetries.discardFailed(actionId)

    suspend fun markActionCompleted(actionId: String) {
        db.pendingActionDao().deleteAction(actionId)
    }

    suspend fun incrementActionRetry(actionId: String) {
        val pending = db.pendingActionDao().getPendingActionsList()
        pending.find { it.id == actionId }?.let { action ->
            val newRetry = action.retryCount + 1
            if (newRetry >= action.maxRetries) {
                db.pendingActionDao().updateActionStatus(actionId, "FAILED", newRetry)
            } else {
                db.pendingActionDao().updateActionStatus(actionId, "PENDING", newRetry)
            }
        }
    }

    suspend fun getPendingActionsCount(): Int {
        return db.pendingActionDao().countPendingActions()
    }

    fun getTrainingForUser(userId: String): Flow<WorkerTrainingEntity?> {
        return db.workerTrainingDao().getTrainingForUser(userId)
    }

    fun getCurrentUserTraining(): Flow<WorkerTrainingEntity?> {
        return db.workerTrainingDao().getCurrentUserTraining()
    }

    suspend fun startTraining(userId: String) {
        if (firebaseService.getCurrentUser()?.uid != userId) return
        // Local study notes only. Keep existing notes on repeated starts.
        if (db.workerTrainingDao().getTrainingForUser(userId).first() != null) return
        val training = WorkerTrainingEntity(
            userId = userId,
            status = "IN_PROGRESS",
            startedAt = System.currentTimeMillis(),
            updatedAt = System.currentTimeMillis()
        )
        db.workerTrainingDao().insertTraining(training)
    }

    suspend fun updateTrainingModule(userId: String, modulesCsv: String, moduleIndex: Int) {
        if (firebaseService.getCurrentUser()?.uid != userId) return
        db.workerTrainingDao().updateCompletedModules(
            userId = userId,
            modules = modulesCsv,
            index = moduleIndex,
            timestamp = System.currentTimeMillis()
        )
    }

    /**
     * STEP 0 (offline queue data-loss fix): read the pending queue without touching it.
     *
     * Deliberately separate from the drain. The defect this covers was a "flush" that took a
     * snapshot, logged the count and deleted nothing -- or worse, deleted items it had not sent. A
     * read that cannot write is the shape the guarantee needs, and
     * `PendingActionPreservationStep0Test` asserts that overlapping reads neither drop nor duplicate a
     * queued action.
     *
     * UNCALLED FROM RUNTIME CODE on purpose: the drain reads the DAO directly under its own mutex. The
     * caller this serves is the test that proves the read is side-effect free.
     */
    suspend fun getPendingActionsSnapshot(): List<PendingActionEntity> {
        return db.pendingActionDao().getPendingActionsList()
    }

    /** Read server training/review state; local study notes never establish either state. */
    suspend fun refreshMyWorkerTrainingState(
        userId: String,
        isCurrent: () -> Boolean
    ): WorkerTrainingServerState {
        if (firebaseService.getCurrentUser()?.uid != userId) return WorkerTrainingServerState.UNCONFIRMED
        val state = firebaseService.fetchMyWorkerTrainingState()
        if (firebaseService.getCurrentUser()?.uid != userId || !isCurrent()) return WorkerTrainingServerState.UNCONFIRMED
        applyServerTrainingState(userId, state, isCurrent)
        return state
    }

    /** Record a request for future trusted training verification; the request itself cannot mark completion. */
    suspend fun requestMyWorkerTrainingReview(
        userId: String,
        isCurrent: () -> Boolean
    ): TrainingReviewRequestResult {
        if (firebaseService.getCurrentUser()?.uid != userId) {
            return TrainingReviewRequestResult(TrainingReviewRequestOutcome.FAILED_UNAUTHENTICATED)
        }
        val result = firebaseService.requestMyWorkerTrainingReview()
        if (firebaseService.getCurrentUser()?.uid != userId || !isCurrent()) {
            return TrainingReviewRequestResult(TrainingReviewRequestOutcome.FAILED_ACCOUNT_CHANGED)
        }
        result.state?.let { applyServerTrainingState(userId, it, isCurrent) }
        return result
    }

    private suspend fun applyServerTrainingState(
        userId: String,
        state: WorkerTrainingServerState,
        isCurrent: () -> Boolean
    ) {
        if (firebaseService.getCurrentUser()?.uid != userId || !isCurrent()) return
        // Only the exact COMPLETED status grants the cached training fact; unknown clears any legacy
        // self-written grant. Module notes are in a different table and remain untouched.
        db.userProfileDao().updateTrainingStatus(userId, state.status == WorkerTrainingStatus.COMPLETED)
    }

    companion object {
        /**
         * C2-2 Fix #4 (F4): literal, non-identity values that must never be accepted as an owner
         * or sender id. Firebase will never issue these; they are the fallbacks this codebase
         * historically used when no authenticated user was available.
         */
        private val SYNTHETIC_ID_SENTINELS = setOf("unknown", "system", "anonymous", "guest", "none")

        /**
         * C2-2 job-status authorization: the states in which the CLIENT (job owner) is still driving
         * the setup of the job -- publishing it, collecting quotes, choosing a worker, accepting.
         * These mirror the client-facing part of `JobStatus.isValidTransition`, which continues to
         * decide whether the move is *structurally* legal; this set only decides *who* may make it.
         */
        val CLIENT_SETUP_STATES = setOf(
            JobStatus.DRAFT, JobStatus.POSTED, JobStatus.QUOTING,
            JobStatus.WORKER_SELECTED, JobStatus.ACCEPTED
        )

        /** States a job owner may cancel their own job from. Never includes CANCELLED/EXPIRED. */
        val CANCELLABLE_STATES = setOf(
            JobStatus.DRAFT, JobStatus.POSTED, JobStatus.QUOTING, JobStatus.WORKER_SELECTED,
            JobStatus.ACCEPTED, JobStatus.WORKER_EN_ROUTE, JobStatus.ARRIVED,
            JobStatus.IN_PROGRESS, JobStatus.DISPUTED
        )

        /**
         * REM-118: states from which the ASSIGNED WORKER may move a job forward.
         *
         * Read against `functions/src/jobTransitions.ts` `EDGE_ACTORS`, which records the same edges:
         * WORKER_SELECTED>ACCEPTED, ACCEPTED>WORKER_EN_ROUTE, ACCEPTED>IN_PROGRESS,
         * WORKER_EN_ROUTE>ARRIVED, ARRIVED>IN_PROGRESS, IN_PROGRESS>COMPLETED.
         *
         * The four entry states are therefore WORKER_SELECTED, ACCEPTED, WORKER_EN_ROUTE, ARRIVED and
         * IN_PROGRESS. `scripts/check_job_transition_parity.mjs` compares the server graph edge by edge;
         * this set is the client's projection of it, filtered to one actor.
         *
         * Deliberately NOT including COMPLETED or PAYMENT_RELEASED: a worker has no move from either.
         */
        val WORKER_PROGRESS_STATES = setOf(
            JobStatus.WORKER_SELECTED, JobStatus.ACCEPTED, JobStatus.WORKER_EN_ROUTE,
            JobStatus.ARRIVED, JobStatus.IN_PROGRESS
        )

        /** States on which either party may raise a dispute. */
        val DISPUTABLE_STATES = setOf(
            JobStatus.ACCEPTED, JobStatus.WORKER_EN_ROUTE, JobStatus.ARRIVED,
            JobStatus.IN_PROGRESS, JobStatus.COMPLETED, JobStatus.PAYMENT_RELEASED
        )

        /**
         * AUDIT-W-QUOTE: The states in which a job may legitimately accept quotes from workers.
         */
        val QUOTABLE_JOB_STATES = setOf(JobStatus.POSTED, JobStatus.QUOTING)

        /**
         * AUDIT-W-QUOTE: Pure quote submission authorization policy.
         * May [workerUid] submit a quote for [job]?
         *
         * Pure, actor-explicit, fail-closed policy:
         * 1. [workerUid] must be an authoritative Firebase UID (resolved via [resolveAuthoritativeUid]).
         * 2. [job] must be in a quotable state ([QUOTABLE_JOB_STATES]: POSTED or QUOTING).
         * 3. [job.postedByUid] must exist (legacy null-owner jobs belong to nobody and cannot be quoted).
         * 4. Worker cannot quote their own job ([job.postedByUid] != [workerUid]).
         */
        fun isQuoteSubmissionAuthorized(workerUid: String?, job: JobPostEntity): Boolean {
            val uid = resolveAuthoritativeUid(workerUid) ?: return false
            val status = JobStatusVocabulary.canonical(job.status) ?: return false
            if (status !in QUOTABLE_JOB_STATES) return false
            if (job.postedByUid == null || job.postedByUid == uid) return false
            return true
        }

        /**
         * AUDIT-W-QUOTE: Pure quote response authorization policy.
         * May [actorUid] accept or decline [quote] on [job]?
         *
         * Pure, actor-explicit, fail-closed policy:
         * 1. [actorUid] must be an authoritative Firebase UID.
         * 2. Only the job owner ([job.postedByUid] == [actorUid]) may accept/reject quotes.
         * 3. [quote.jobId] must match [job.id].
         * 4. [quote.status] must be "PENDING" (terminal quotes cannot be re-decided).
         * 5. [job.status] must not be terminal (CANCELLED, COMPLETED, EXPIRED).
         */
        fun isQuoteResponseAuthorized(
            actorUid: String?,
            job: JobPostEntity,
            quote: JobQuoteEntity
        ): Boolean {
            val uid = resolveAuthoritativeUid(actorUid) ?: return false
            if (job.postedByUid == null || job.postedByUid != uid) return false
            if (quote.jobId != job.id) return false
            if (quote.status != "PENDING") return false
            val jobStatus = JobStatusVocabulary.canonical(job.status) ?: return false
            if (jobStatus in setOf(JobStatus.CANCELLED, JobStatus.COMPLETED, JobStatus.EXPIRED, JobStatus.PAYMENT_RELEASED)) return false
            return true
        }

        /**
         * C2-2 Fix #3 (F7): the ONLY identity a security-sensitive operation may use.
         *
         * `FirebaseAuth.currentUser.uid` is authoritative; a missing, blank, whitespace-padded or
         * legacy demo id (`user_default_me`) yields `null` so the caller fails closed instead of
         * promoting the newest Room row, a placeholder, an anonymous or a synthetic id.
         */
        fun resolveAuthoritativeUid(firebaseUid: String?): String? =
            firebaseUid?.trim()?.takeIf { candidate ->
                if (candidate.isEmpty() || candidate == "user_default_me") return@takeIf false
                // C2-2 Fix #4 (F4): a real Firebase uid (including an anonymous one) is
                // alphanumeric. A value carrying whitespace or brackets is presentation text
                // ("Robert K. (Sunnyside)", "You (Nakawa)") and must never be treated as an
                // identity — and neither may the literal synthetic sentinels this codebase
                // historically fell back to.
                if (candidate.any { it.isWhitespace() || it == '(' || it == ')' }) return@takeIf false
                candidate.lowercase() !in SYNTHETIC_ID_SENTINELS
            }

        /**
         * C2-2 Fix #3 (F7): the ONLY profile whose contact details may be broadcast in an SOS
         * alert.
         *
         * Without an authenticated uid, without a matching row, or with a row that carries no
         * usable phone number, this returns `null` — callers must fail closed rather than send
         * another account's (or a fabricated) name and number to emergency responders.
         */
        fun resolveSosContactProfile(
            firebaseUid: String?,
            row: UserProfileEntity?
        ): UserProfileEntity? {
            val uid = resolveAuthoritativeUid(firebaseUid) ?: return null
            return row?.takeIf { it.id == uid && it.phoneNumber.isNotBlank() }
        }

        /**
         * RATE-003 rating **authorization** -- may [actorUid] rate [job], crediting [toUserId]?
         *
         * Pure, actor-explicit and fail-closed, mirroring [isJobTransitionAuthorized]. A client rates
         * the worker who actually did their job, only after escrow was released -- the same
         * `RELEASED_TO_WORKER` state under which the "Rate Worker" action appears in the UI:
         *
         *  1. The actor must own the job (`postedByUid`, the F4 ownership identity). A legacy job
         *     with a null `postedByUid` belongs to nobody and may be rated by nobody.
         *  2. The job must be in the terminal `RELEASED_TO_WORKER` escrow state (job-status rule):
         *     you may not rate an in-progress, quoted, disputed or merely funded job.
         *  3. The target ([toUserId]) must be exactly the provider actually assigned to THIS job, so
         *     a caller cannot credit or defame an unrelated worker by passing an arbitrary id.
         *
         * Any missing/blank/synthetic actor uid, missing owner, wrong escrow state, or mismatched /
         * absent provider all deny. The caller-supplied [toUserId] is never trusted to establish a
         * relationship on its own; it is only accepted when it matches the real job row.
         */
        fun isRatingAuthorized(
            actorUid: String?,
            job: JobPostEntity,
            toUserId: String
        ): Boolean {
            // F7/F4: only a real, authoritative uid is an identity; synthetic/blank/padded ids deny.
            val uid = resolveAuthoritativeUid(actorUid) ?: return false
            if (job.postedByUid == null || job.postedByUid != uid) return false

            // Job-status rule: only a released (completed-and-paid) job may be rated.
            if (job.escrowStatus != "RELEASED_TO_WORKER") return false

            // The credited party must be the provider actually assigned to THIS job.
            val provider = job.assignedProviderId ?: return false
            return provider.isNotBlank() && provider == toUserId
        }

        /**
         * SAFE-003 SOS **stand-down** authorization -- may [actorUid] clear the emergency SOS flag
         * on [job]?
         *
         * Pure, actor-explicit and fail-closed, mirroring [isRatingAuthorized]. Raising the panic
         * flag is an emergency action, but standing it down is a **status mutation on somebody's
         * job**, so it is owner-gated:
         *
         *  1. The actor must be a real, authoritative uid (F7 rule); synthetic/blank/padded ids deny.
         *  2. The actor must own the job (`postedByUid`, the F4 ownership identity). A legacy job
         *     with a null `postedByUid` belongs to nobody and may be stood down by nobody, and a
         *     stranger can never silence another account's emergency flag.
         *  3. The flag must actually be raised -- there is nothing to clear on a job that is not in
         *     an SOS state, and clearing a non-SOS row is a no-op we refuse to authorise.
         *
         * The job is always loaded by the secured boundary from its own id, so the caller can never
         * assert an ownership relationship of its choosing.
         */
        fun isSosClearAuthorized(
            actorUid: String?,
            job: JobPostEntity
        ): Boolean {
            // F7/F4: only a real, authoritative uid is an identity; synthetic/blank/padded ids deny.
            val uid = resolveAuthoritativeUid(actorUid) ?: return false
            if (job.postedByUid == null || job.postedByUid != uid) return false
            // Nothing to stand down unless the flag is actually raised.
            return job.isSosTriggered
        }

        /**
         * AUDIT-A-SOS: SOS **raise** authorization policy -- may [actorUid] raise an emergency SOS
         * on [job]?
         *
         * Raising the panic flag is an emergency action, but it mutates somebody's job and
         * broadcasts their location, so it is participant-gated and fail-closed, mirroring
         * [isSosClearAuthorized]:
         *
         *  1. The actor must be a real, authoritative uid (F7 rule); synthetic/blank/padded ids deny.
         *  2. The actor must be a participant of the job: the owner (`postedByUid`) or the assigned
         *     provider (`assignedProviderId`). A stranger can never trigger another account's SOS.
         *  3. A legacy job with a null `postedByUid` belongs to nobody and may be raised on by
         *     nobody.
         *
         * The job is always loaded by the secured boundary from its own id, so the caller can never
         * assert an ownership relationship of its choosing.
         */
        fun isSosRaiseAuthorized(
            actorUid: String?,
            job: JobPostEntity
        ): Boolean {
            // F7/F4: only a real, authoritative uid is an identity; synthetic/blank/padded ids deny.
            val uid = resolveAuthoritativeUid(actorUid) ?: return false
            // A legacy job with a null postedByUid belongs to nobody.
            if (job.postedByUid == null) return false
            // Participant gate: owner OR assigned provider.
            val isOwner = job.postedByUid == uid
            // The assigned-provider gate uses assignedProviderUid (the assigned account's
            // Firebase Auth UID). assignedProviderId is the service_providers catalog foreign
            // key (a display/join id, e.g. "prov_1") — DISPLAY-ONLY, never an authorization
            // key. Comparing an account uid against it is the identity-semantics defect this
            // gate no longer contains.
            val isAssignedProvider = job.assignedProviderUid == uid
            return isOwner || isAssignedProvider
        }

        // F-23.1 / F-8.6: the seed states `kycStatus = "APPROVED"` on every row, and that is the
        // whole of what makes these demo providers visible. It used to be a constructor default,
        // which meant two things at once: eight invented people were certified to every user, AND
        // the browse feed (`getApprovedProviders`, filtering on APPROVED) was non-empty only because
        // of it -- nothing in the app can ever move a provider into APPROVED (F-8.6, F-20.1). The
        // default is gone; the intent is unchanged and now written down where it is decided, so a
        // reader can see that these rows are demo content rather than real verification.
        val initialProviders = listOf(
            ServiceProviderEntity(
                id = "prov_1",
                name = "Elena Rostova",
                tagline = "Master Plumber & Pipe Specialist",
                category = "Plumbing",
                neighborhood = "Kampala",
                residenceYears = 4,
                hourlyRateMinor = 27750000L,
                distanceMiles = 0.8,
                rating = 4.9,
                completedJobsCount = 42,
                avgResponseTime = "12 mins",
                isVerifiedResident = true,
                isBackgroundChecked = true,
                bio = "Licensed master plumber with 12+ years experience. Specializes in emergency pipe leaks, water heater installs, and drain clearing for neighborhood residents.",
                skillsCsv = "Pipe Leak Repair, Drain Clearing, Water Heater Install, Garbage Disposal Fix",
                latitude = 37.7749,
                longitude = -122.4194,
                endorsementsCount = 31,
                kycStatus = "APPROVED"
            ),
            ServiceProviderEntity(
                id = "prov_2",
                name = "Marcus Vance",
                tagline = "Certified Master Electrician",
                category = "Electrical",
                neighborhood = "Nakawa Division",
                residenceYears = 6,
                hourlyRateMinor = 31450000L,
                distanceMiles = 1.2,
                rating = 5.0,
                completedJobsCount = 58,
                avgResponseTime = "8 mins",
                isVerifiedResident = true,
                isBackgroundChecked = true,
                bio = "Licensed commercial & residential electrician. Expert in EV charger line runs, smart breaker upgrades, and fixture rewiring.",
                skillsCsv = "240V EV Charging, Panel Upgrades, Recessed Lighting, Ceiling Fans",
                latitude = 37.7810,
                longitude = -122.4110,
                endorsementsCount = 45,
                kycStatus = "APPROVED"
            ),
            ServiceProviderEntity(
                id = "prov_3",
                name = "David Chen",
                tagline = "Automotive Specialist & Mobile Diagnostic",
                category = "Mechanic",
                neighborhood = "Wakiso",
                residenceYears = 3,
                hourlyRateMinor = 24050000L,
                distanceMiles = 2.1,
                rating = 4.8,
                completedJobsCount = 31,
                avgResponseTime = "15 mins",
                isVerifiedResident = true,
                isBackgroundChecked = true,
                bio = "ASE-certified mechanic providing driveway maintenance, brake jobs, battery installs, and OBD-II engine diagnostics.",
                skillsCsv = "Brake Replacement, Battery Swap, Oil & Filter, Engine Diagnostics",
                latitude = 37.7650,
                longitude = -122.4280,
                endorsementsCount = 22,
                kycStatus = "APPROVED"
            ),
            ServiceProviderEntity(
                id = "prov_4",
                name = "Sarah Jenkins",
                tagline = "STEM & High School Math Tutor",
                category = "Tutoring",
                neighborhood = "Nakawa Division",
                residenceYears = 5,
                hourlyRateMinor = 18500000L,
                distanceMiles = 0.5,
                rating = 4.9,
                completedJobsCount = 64,
                avgResponseTime = "5 mins",
                isVerifiedResident = true,
                isBackgroundChecked = true,
                bio = "M.S. in Applied Mathematics. Tutoring middle & high school students in AP Calculus, AP Physics, Algebra II, and SAT prep.",
                skillsCsv = "AP Calculus, AP Physics, SAT Math Prep, Geometry",
                latitude = 37.7710,
                longitude = -122.4160,
                endorsementsCount = 52,
                kycStatus = "APPROVED"
            ),
            ServiceProviderEntity(
                id = "prov_5",
                name = "Devon Miller",
                tagline = "Eco-Friendly Deep Clean Specialist",
                category = "Cleaning",
                neighborhood = "Kampala",
                residenceYears = 2,
                hourlyRateMinor = 16650000L,
                distanceMiles = 1.5,
                rating = 4.7,
                completedJobsCount = 29,
                avgResponseTime = "20 mins",
                isVerifiedResident = true,
                isBackgroundChecked = true,
                bio = "Detail-oriented deep cleaner using non-toxic pet-safe plant based products. Move-in/move-out and post-renovation cleanups.",
                skillsCsv = "Deep Cleaning, Eco Sanitation, Move-Out Prep, Carpet Washing",
                latitude = 37.7680,
                longitude = -122.4050,
                endorsementsCount = 18,
                kycStatus = "APPROVED"
            ),
            ServiceProviderEntity(
                id = "prov_6",
                name = "Amina Al-Mansoor",
                tagline = "Custom Woodwork & Finish Carpenter",
                category = "Carpentry",
                neighborhood = "Kira",
                residenceYears = 7,
                hourlyRateMinor = 33300000L,
                distanceMiles = 3.4,
                rating = 5.0,
                completedJobsCount = 46,
                avgResponseTime = "10 mins",
                isVerifiedResident = true,
                isBackgroundChecked = true,
                bio = "Craftsman carpenter crafting built-in shelving, hardwood floor repairs, door fitting, and custom deck repairs.",
                skillsCsv = "Custom Shelving, Trim & Crown Molding, Hardwood Repair, Door Framing",
                latitude = 37.7890,
                longitude = -122.4350,
                endorsementsCount = 38,
                kycStatus = "APPROVED"
            ),
            ServiceProviderEntity(
                id = "prov_7",
                name = "Carlos Ruiz",
                tagline = "Lawn Care & Irrigation Tech",
                category = "Gardening",
                neighborhood = "Nakawa Division",
                residenceYears = 4,
                hourlyRateMinor = 14800000L,
                distanceMiles = 0.9,
                rating = 4.8,
                completedJobsCount = 52,
                avgResponseTime = "15 mins",
                isVerifiedResident = true,
                isBackgroundChecked = true,
                bio = "Local landscaping pro offering lawn aeration, sprinkler repairs, hedge trimming, and seasonal cleanup.",
                skillsCsv = "Irrigation Repair, Lawn Aeration, Hedge Trimming, Garden Prep",
                latitude = 37.7730,
                longitude = -122.4220,
                endorsementsCount = 27,
                kycStatus = "APPROVED"
            ),
            ServiceProviderEntity(
                id = "prov_8",
                name = "Maya Lin",
                tagline = "Appliance Repair Specialist",
                category = "Mechanic",
                neighborhood = "Wakiso",
                residenceYears = 5,
                hourlyRateMinor = 25900000L,
                distanceMiles = 1.8,
                rating = 4.9,
                completedJobsCount = 37,
                avgResponseTime = "18 mins",
                isVerifiedResident = true,
                isBackgroundChecked = true,
                bio = "Fixing refrigerators, washing machines, dryers, and dishwashers with genuine OEM replacement parts.",
                skillsCsv = "Washer/Dryer Fix, Refrigerator Repair, Dishwasher Service",
                latitude = 37.7610,
                longitude = -122.4200,
                endorsementsCount = 29,
                kycStatus = "APPROVED"
            )
        )

        val initialJobs = listOf(
            JobPostEntity(
                id = "job_1",
                title = "Emergency main valve leak under kitchen sink",
                category = "Plumbing",
                description = "Constant drip under shutoff valve near disposal unit. Customer provides new shutoff valve and Teflon tape on site.",
                postedByResident = "Robert K. (Nakawa Division)",
                district = "Nakawa Division",
                budgetMinor = 41625000L,
                urgency = "Today",
                status = "In Progress",
                assignedProviderId = "prov_1",
                assignedProviderName = "Elena Rostova",
                createdTimestamp = System.currentTimeMillis() - 3600000,
                estimatedHours = 1.5,
                materialsCostMinor = 0L,
                safetyFeeMinor = 0L,
                materialsProvidedBy = "RESIDENT",
                laborHours = 1.5,
                laborRateMinor = 27750000L,
                laborTotalMinor = 41625000L,
                materialsSubtotalMinor = 0L,
                platformFeeMinor = 0L,
                grandTotalMinor = 41625000L,
                // SEC-008: seeded jobs carry NO proof. These fields used to hold the names of two
                // drawables bundled in the APK, which put a stock picture where the evidence a
                // resident releases escrow against belongs -- in demo data. Absent is the honest
                // state, and the proof section renders it as absent rather than substituting art.
                beforePhotoUrl = null,
                afterPhotoUrl = null,
                paymentChannel = "MTN_MOMO",
                // Demo data. Not a live resident's number: sample numbers use the 700 000 xxx range
                // reserved for examples, so a seeded job can never point a payment at a real person.
                momoPhoneNumber = "+256 700 000 001",
                escrowStatus = "FUNDS_LOCKED_IN_ESCROW"
            ),
            JobPostEntity(
                id = "job_2",
                title = "EV Charger 240V Outlet Installation in Garage",
                category = "Electrical",
                description = "Install NEMA 14-50 receptacle near main electrical panel in attached garage. Worker sources 50A breaker and 6/3 Romex wire.",
                postedByResident = "Sarah M. (Kampala)",
                district = "Kampala",
                budgetMinor = 122100000L,
                urgency = "This Week",
                status = "Accepted",
                assignedProviderId = "prov_2",
                assignedProviderName = "Marcus Vance",
                createdTimestamp = System.currentTimeMillis() - 7200000,
                estimatedHours = 3.0,
                materialsCostMinor = 27750000L,
                safetyFeeMinor = 0L,
                materialsProvidedBy = "PROVIDER",
                laborHours = 3.0,
                laborRateMinor = 31450000L,
                laborTotalMinor = 94350000L,
                materialsSubtotalMinor = 27750000L,
                platformFeeMinor = 0L,
                grandTotalMinor = 122100000L,
                paymentChannel = "MTN_MOMO",
                momoPhoneNumber = "+256 751 883 910",
                escrowStatus = "DEPOSIT_PROMPTED"
            ),
            JobPostEntity(
                id = "job_3",
                title = "Fix squeaky hardwood floor & loose stair step",
                category = "Carpentry",
                description = "2 squeaky oak floorboards in hallway and top riser on staircase flexes under weight. Resident provides screws and glue.",
                postedByResident = "David B. (Wakiso)",
                district = "Wakiso",
                budgetMinor = 66600000L,
                urgency = "Today",
                status = "Requested",
                assignedProviderId = null,
                assignedProviderName = null,
                createdTimestamp = System.currentTimeMillis() - 10800000,
                estimatedHours = 2.0,
                materialsCostMinor = 0L,
                safetyFeeMinor = 0L,
                materialsProvidedBy = "RESIDENT",
                laborHours = 2.0,
                laborRateMinor = 33300000L,
                laborTotalMinor = 66600000L,
                materialsSubtotalMinor = 0L,
                platformFeeMinor = 0L,
                grandTotalMinor = 66600000L,
                paymentChannel = "MTN_MOMO",
                momoPhoneNumber = "+256 774 302 911",
                escrowStatus = "QUOTE_PENDING"
            ),
            JobPostEntity(
                id = "job_4",
                title = "Brake Pad Replacement & Rotor Polish - 2021 Civic",
                category = "Mechanic",
                description = "Squealing noise when braking on front wheels. Have replacement ceramic pads ready on site.",
                postedByResident = "Annette W. (Nakawa Division)",
                district = "Nakawa Division",
                budgetMinor = 60125000L,
                urgency = "Today",
                status = "Review",
                assignedProviderId = "prov_3",
                assignedProviderName = "David Chen",
                createdTimestamp = System.currentTimeMillis() - 14400000,
                estimatedHours = 2.5,
                materialsCostMinor = 0L,
                safetyFeeMinor = 0L,
                materialsProvidedBy = "RESIDENT",
                laborHours = 2.5,
                laborRateMinor = 24050000L,
                laborTotalMinor = 60125000L,
                materialsSubtotalMinor = 0L,
                platformFeeMinor = 0L,
                grandTotalMinor = 60125000L,
                // SEC-008: seeded jobs carry NO proof. These fields used to hold the names of two
                // drawables bundled in the APK, which put a stock picture where the evidence a
                // resident releases escrow against belongs -- in demo data. Absent is the honest
                // state, and the proof section renders it as absent rather than substituting art.
                beforePhotoUrl = null,
                afterPhotoUrl = null,
                paymentChannel = "MTN_MOMO",
                momoPhoneNumber = "+256 788 112 009",
                escrowStatus = "PROOF_SUBMITTED"
            ),
            JobPostEntity(
                id = "job_5",
                title = "Weekly AP Physics & Calculus Prep",
                category = "Tutoring",
                description = "10th grade student needing 2 hours/week problem solving prep for AP exams.",
                postedByResident = "Gregory S. (Kira)",
                district = "Kira",
                budgetMinor = 37000000L,
                urgency = "Scheduled",
                status = "Completed",
                assignedProviderId = "prov_4",
                assignedProviderName = "Sarah Jenkins",
                createdTimestamp = System.currentTimeMillis() - 86400000,
                estimatedHours = 2.0,
                materialsCostMinor = 0L,
                safetyFeeMinor = 0L,
                materialsProvidedBy = "NONE_NEEDED",
                laborHours = 2.0,
                laborRateMinor = 18500000L,
                laborTotalMinor = 37000000L,
                materialsSubtotalMinor = 0L,
                platformFeeMinor = 0L,
                grandTotalMinor = 37000000L,
                paymentChannel = "MTN_MOMO",
                momoPhoneNumber = "+256 779 400 112",
                escrowStatus = "RELEASED_TO_WORKER"
            ),
            JobPostEntity(
                id = "job_6",
                title = "Post-renovation deep clean for 3BR bungalow",
                category = "Cleaning",
                description = "Dust removal from baseboards, windowsills, and hardwood floors after kitchen remodeling.",
                postedByResident = "Priya N. (Kampala)",
                district = "Kampala",
                budgetMinor = 66600000L,
                urgency = "This Week",
                status = "Requested",
                assignedProviderId = null,
                assignedProviderName = null,
                createdTimestamp = System.currentTimeMillis() - 28800000,
                estimatedHours = 4.0,
                materialsCostMinor = 0L,
                safetyFeeMinor = 0L,
                materialsProvidedBy = "RESIDENT",
                laborHours = 4.0,
                laborRateMinor = 16650000L,
                laborTotalMinor = 66600000L,
                materialsSubtotalMinor = 0L,
                platformFeeMinor = 0L,
                grandTotalMinor = 66600000L,
                paymentChannel = "MTN_MOMO",
                momoPhoneNumber = "+256 770 551 234",
                escrowStatus = "QUOTE_PENDING"
            )
        )

        val initialChatMessages = listOf(
            ChatMessageEntity(
                id = "m1",
                jobId = "job_1",
                senderName = "System",
                isFromUser = false,
                message = "Job assigned to Elena Rostova (Verified Master Plumber).",
                timestampText = "10:00 AM",
                isSystemNotification = true
            ),
            ChatMessageEntity(
                id = "m2",
                jobId = "job_1",
                senderName = "Elena Rostova",
                isFromUser = false,
                message = "Good morning Robert! I'm in Nakawa Division finishing a pressure check. Can stop by in 15 mins.",
                timestampText = "10:05 AM",
                isSystemNotification = false
            ),
            ChatMessageEntity(
                id = "m3",
                jobId = "job_1",
                senderName = "Robert K.",
                isFromUser = true,
                message = "Great! I shut off the main valve so water is stopped. Side gate is open.",
                timestampText = "10:08 AM",
                isSystemNotification = false
            ),
            ChatMessageEntity(
                id = "m4",
                jobId = "job_1",
                senderName = "Elena Rostova",
                isFromUser = false,
                message = "I've arrived and parked out front.",
                timestampText = "10:20 AM",
                isSystemNotification = false
            ),

            ChatMessageEntity(
                id = "m5",
                jobId = "job_2",
                senderName = "Marcus Vance",
                isFromUser = false,
                message = "Hi Sarah! I reviewed the garage photo you sent. Main panel has two spare 50A slots. I can execute this Thursday at 2 PM.",
                timestampText = "Yesterday",
                isSystemNotification = false
            )
        )

        val initialEndorsements = listOf(
            SkillEndorsementEntity(
                id = "e1",
                providerId = "prov_1",
                skillName = "Pipe Leak Repair",
                endorsedByNeighborName = "Marcus Vance",
                neighborDistrict = "Nakawa Division"
            ),
            SkillEndorsementEntity(
                id = "e2",
                providerId = "prov_1",
                skillName = "Drain Clearing",
                endorsedByNeighborName = "Annette W.",
                neighborDistrict = "Kampala"
            ),
            SkillEndorsementEntity(
                id = "e3",
                providerId = "prov_2",
                skillName = "240V EV Charging",
                endorsedByNeighborName = "David Chen",
                neighborDistrict = "Wakiso"
            )
        )
    }

    // PAY-004: `approveMaterialAdvance` was REMOVED here, deliberately, and its absence is the fix.
    //
    // It computed `materialsSubtotal * 0.5` on the device, wrote `materialAdvanceStatus = "DISBURSED"`
    // to Room and returned the figure -- so any future caller would have inherited a function that
    // marks money as sent without sending any. It had zero callers when it was found, which is the
    // only reason it had never paid a worker who was not paid.
    //
    // The advance is a real MoMo payout and only the server can perform it. Use
    // `respondToMaterialAdvance(jobId, approve = true)`, which calls `createMoMoMaterialAdvance` and
    // reports what the server actually did. Do not re-add a local "approve" that writes DISBURSED.

    suspend fun triggerEmergencySos(jobId: String, latitude: Double, longitude: Double, district: String): SosRaiseResult {
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return SosRaiseResult.NotAuthenticated
        return raiseSos(jobId, latitude, longitude, district, actorUid, sendSms = true)
    }

    /**
     * AUDIT-A-SOS: internal test seam — raises an SOS with an explicitly injected actor UID
     * instead of resolving `FirebaseAuth.currentUser.uid`. Mirrors `submitQuoteInternal`.
     */
    internal suspend fun triggerEmergencySosInternal(
        jobId: String,
        latitude: Double,
        longitude: Double,
        district: String,
        actorUid: String
    ): SosRaiseResult = raiseSos(jobId, latitude, longitude, district, actorUid, sendSms = false)

    suspend fun triggerSosAlert(jobId: String): SosRaiseResult {
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return SosRaiseResult.NotAuthenticated
        val job = db.jobPostDao().getJobById(jobId) ?: return SosRaiseResult.JobNotFound
        return raiseSos(jobId, 0.0, 0.0, job.district, actorUid, sendSms = false)
    }

    /**
     * AUDIT-A-SOS: internal test seam — raises an SOS alert with an explicitly injected actor UID.
     */
    internal suspend fun triggerSosAlertInternal(jobId: String, actorUid: String): SosRaiseResult {
        val job = db.jobPostDao().getJobById(jobId) ?: return SosRaiseResult.JobNotFound
        return raiseSos(jobId, 0.0, 0.0, job.district, actorUid, sendSms = false)
    }

    /**
     * AUDIT-A-SOS: shared secured raise core. Identity (who), authorization (may they) and the
     * authoritative Room incident record are decided here; the Firestore mirror is best-effort
     * and never rolls back the local record.
     */
    private suspend fun raiseSos(
        jobId: String,
        latitude: Double,
        longitude: Double,
        district: String,
        actorUid: String,
        sendSms: Boolean
    ): SosRaiseResult {
        val job = db.jobPostDao().getJobById(jobId) ?: return SosRaiseResult.JobNotFound
        if (!isSosRaiseAuthorized(actorUid, job)) return SosRaiseResult.NotAuthorized

        db.jobPostDao().setSosAlert(jobId, true)
        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderName = "🚨 EMERGENCY SOS",
                isFromUser = false,
                // R10-P2-03: this used to claim that contacts and security had been alerted before
                // anything left the phone. The server writes the real outcome and the app reports it.
                message = "🚨 Emergency SOS raised on this device. Sending your alert to the platform — " +
                    "the dispatch result will be reported here.",
                timestampText = "Just now",
                isSystemNotification = true
            )
        )

        // Authoritative local incident record (Room is the source of truth).
        val incidentDistrict = district.takeIf { it.isNotBlank() } ?: job.district
        val incident = SosIncidentEntity(
            id = "sos_$jobId",
            jobId = jobId,
            postedByUid = job.postedByUid ?: "",
            assignedProviderId = job.assignedProviderId,
            assignedProviderUid = job.assignedProviderUid,
            status = SosIncidentEntity.STATUS_ACTIVE,
            latitude = latitude,
            longitude = longitude,
            district = incidentDistrict,
            raisedAt = System.currentTimeMillis()
        )
        // Persist the incident and the actor-bound retry atomically before making a network call.
        // If the process dies after the local raise, reconciliation can retry only as this actor;
        // a later account on the device is never treated as the historical raiser.
        val persistedRaiserUid = db.withTransaction {
            db.sosIncidentDao().insertSosIncident(incident)
            enqueueMirrorRetry(incident.id, actorUid)
        }
        // Best-effort mirror — a network failure never rolls back the local incident. The durable
        // action already exists, so an uncertain response or process death cannot lose attribution.
        val mirrored = firebaseService.syncSosIncidentToFirestore(incident, raiserUid = persistedRaiserUid)
        db.sosIncidentDao().setFirestoreMirrored(incident.id, mirrored)
        if (mirrored) {
            // Keep mark-before-delete ordering: if the process dies between them the idempotent
            // action still carries the same immutable actor and can safely acknowledge the server.
            db.pendingActionDao().deleteAction("sync_sos_${incident.id}")
        }

        if (sendSms) {
            val currentUserId = authenticatedProfileOnce()?.id
            if (currentUserId != null) {
                createNotification(
                    NotificationEntity(
                        id = LocalIds.of("notif_sos"),
                        userId = currentUserId,
                        type = "SOS_EVENT",
                        title = "Emergency SOS Triggered",
                        // R10-P2-03: no promise of rescue before the platform reports a delivery.
                        body = "Your alert is being sent to the platform. We will tell you whether your " +
                            "emergency contacts were reached.",
                        jobId = jobId,
                        createdAt = System.currentTimeMillis()
                    )
                )
                // R05-P2-01: this device no longer "sends" an SOS SMS at all. The stub that
                // fabricated a `SENT` status is deleted; the SMS to emergency contacts is produced
                // by the server-side `onSosIncidentCreated` trigger, which holds the Africa's
                // UgaText credential and can report a real provider outcome. What this device owns
                // is the local incident above and its Firestore mirror, which is what the trigger
                // reacts to. Emergency contact details are resolved server-side from the incident's
                // authenticated owner — never from this device's newest Room row.
            }
        }

        return SosRaiseResult.Success(incidentId = incident.id)
    }

    /**
     * R10-P2-03: record a system line in a job's chat.
     *
     * Used for outcomes that must survive the screen that produced them — the dispatch result of an
     * emergency, for instance. The message is not user-authored, so it carries no authorship claim
     * and cannot be mistaken for a participant's words.
     *
     * AUDIT-R39: it used to be MIRRORED to Firestore with `senderId = "system"`. That both invented
     * an account that does not exist and wrote a message the read path would then attribute to
     * whoever it liked: the old reader took `isFromUser` from the document (`false` here, so a
     * system line appeared as the other participant's words) and under the new reader `"system"` is
     * not the reader's uid, so it correctly resolves to "not mine" — but with no profile behind it,
     * so it renders nameless. A system line is local-only by design: it records what THIS device
     * observed, and the other party learns the outcome from the job, the notification and the SOS
     * queue rather than from a chat bubble with no author. It is therefore inserted locally and not
     * mirrored.
     */
    suspend fun appendSystemChatMessage(jobId: String, senderName: String, message: String) {
        if (jobId.isBlank() || message.isBlank()) return
        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderId = null,
                senderName = senderName,
                isFromUser = false,
                message = message,
                timestampText = "Just now",
                isSystemNotification = true
            )
        )
    }

    /**
     * R10-P2-03: read back what the platform actually did with an emergency alert.
     *
     * Returns null when the server has not stored the incident yet (the mirror is still in flight);
     * the caller polls while the state is pending and then records the sentence it gets.
     */
    suspend fun fetchSosDispatch(incidentId: String): SosDispatchInfo? {
        if (incidentId.isBlank()) return null
        return firebaseService.fetchSosDispatchStatus(incidentId)
    }

    /**
     * SAFE-003: stand down an active emergency SOS flag. The panic flag is a safety latch the user
     * raised from the escrow sheet; clearing it is a **status mutation on somebody's job**, so it is
     * owner-gated and fail-closed (mirroring [submitJobRating]):
     *
     * 1. The actor is resolved from `FirebaseAuth.currentUser.uid` via [resolveAuthoritativeUid];
     *    it is never a caller-supplied id. No authoritative uid ⇒ [SosClearResult.NotAuthenticated]
     *    and the flag is left untouched.
     * 2. The REAL job row is loaded by id (the caller-supplied `jobId` is never trusted to establish
     *    ownership). A missing row ⇒ [SosClearResult.JobNotFound].
     * 3. [isSosClearAuthorized] decides whether that actor may clear that job's flag — owner-only,
     *    and only when it is actually raised. A failure returns [SosClearResult.NotAuthorized] and
     *    the database is untouched, so a stranger can never silence another account's emergency.
     *
     * Returns [SosClearResult.Success] only after the flag is actually lowered.
     */
    suspend fun clearEmergencySos(jobId: String): SosClearResult {
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return SosClearResult.NotAuthenticated

        val job = db.jobPostDao().getJobById(jobId) ?: return SosClearResult.JobNotFound

        if (!isSosClearAuthorized(actorUid, job)) return SosClearResult.NotAuthorized

        db.jobPostDao().setSosAlert(jobId, false)
        db.chatMessageDao().insertMessage(
            ChatMessageEntity(
                id = newChatMessageId(),
                jobId = jobId,
                senderName = "🚨 EMERGENCY SOS",
                isFromUser = false,
                message = "✅ Emergency SOS stood down by the job owner. Safety status is back to normal.",
                timestampText = "Just now",
                isSystemNotification = true
            )
        )
        return SosClearResult.Success
    }


    // ==================== H7 / AUDIT-A-SOS: SOS Incident Methods ====================

    /** Room's still-open SOS incidents, retained even when the device could not mirror them. */
    fun getActiveSosIncidents(): Flow<List<SosIncidentEntity>> =
        db.sosIncidentDao().getActiveSosIncidents()

    /**
     * REM-082: reconcile the live operator desk from local Room rows and the audited server queue.
     *
     * [purposeRef] is supplied by the desk and sent unchanged (after trimming) to `getSosQueue`. A
     * server failure remains distinguishable from a confirmed empty response; the snapshot retains
     * local rows and carries a warning so the UI cannot present a network failure as an all-clear.
     */
    suspend fun getAdminSosQueueSnapshot(purposeRef: String): AdminSosQueueSnapshot {
        val normalizedPurpose = purposeRef.trim()
        require(normalizedPurpose.isNotEmpty()) { "A purpose reference is required to read the SOS queue." }
        val local = getActiveSosIncidents().first()
        val serverResult = try {
            sosQueueReader(normalizedPurpose)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            SosQueueCallResult.Unavailable
        }
        return SosIncidentQueue.snapshot(local, serverResult)
    }

    /**
     * ADMIN DESK: acknowledge [incidentId] as reviewed. The server callable enforces the
     * admin claim; this boundary is the client-side fail-closed gate. Returns true only
     * after the Room record is actually transitioned to ACKNOWLEDGED.
     */
    suspend fun acknowledgeSos(incidentId: String, acknowledgedBy: String): Boolean {
        // The caller (ViewModel) resolves the authenticated UID and fails closed on null; this
        // boundary validates the value it is given instead of re-reading a second identity source.
        val actorUid = resolveAuthoritativeUid(acknowledgedBy) ?: return false
        val incident = db.sosIncidentDao().getSosIncidentById(incidentId) ?: return false
        if (incident.status != SosIncidentEntity.STATUS_ACTIVE) return false
        db.sosIncidentDao().updateSosIncidentStatus(
            incidentId,
            SosIncidentEntity.STATUS_ACKNOWLEDGED,
            System.currentTimeMillis(),
            // `clearedBy` belongs to the resolve, not here. The server's append-only `admin_audit`
            // line is what records who acknowledged.
            0L,
            null
        )
        return true
    }

    /**
     * ADMIN DESK: resolve [incidentId] as complete. The server callable enforces the
     * admin claim; this boundary is the client-side fail-closed gate. Returns true only
     * after the Room record is actually transitioned to CLEARED.
     *
     * An incident that is already ACKNOWLEDGED may be resolved. It could not before: both actions
     * demanded ACTIVE, so the review step made the incident permanently unclosable -- and, with the
     * desk queue filtering to ACTIVE, invisible too. `acknowledgedAt` is carried over rather than
     * zeroed, so closing an incident does not erase when it was reviewed.
     */
    suspend fun resolveSosIncident(incidentId: String, resolvedBy: String): Boolean {
        // Same contract as acknowledgeSos: the explicit actor is validated, never re-derived.
        val actorUid = resolveAuthoritativeUid(resolvedBy) ?: return false
        val incident = db.sosIncidentDao().getSosIncidentById(incidentId) ?: return false
        if (incident.status != SosIncidentEntity.STATUS_ACTIVE &&
            incident.status != SosIncidentEntity.STATUS_ACKNOWLEDGED
        ) {
            return false
        }
        db.sosIncidentDao().updateSosIncidentStatus(
            incidentId,
            SosIncidentEntity.STATUS_CLEARED,
            incident.acknowledgedAt,
            System.currentTimeMillis(),
            actorUid
        )
        return true
    }

    /**
     * AUDIT-A-SOS: after the admin desk moves an incident, record that the server already owns it.
     *
     * The ViewModel calls the server callable first (`acknowledgeSos` / `resolveSosIncident`), which
     * updates the server incident and writes the append-only audit line. This function runs only after
     * that callable succeeded, so a non-ACTIVE local row is already server-applied. It must NOT call
     * the participant-only intake callable: an operator is not a job participant, and replaying intake
     * would either fail or, worse, overwrite dispatch evidence. Marking the local row mirrored here is
     * the honest acknowledgement that the server transition landed.
     */
    internal suspend fun mirrorSosIncidentState(
        incidentId: String,
        sync: suspend (SosIncidentEntity) -> Boolean = { firebaseService.syncSosIncidentToFirestore(it) }
    ): Boolean {
        val incident = db.sosIncidentDao().getSosIncidentById(incidentId) ?: return false
        if (incident.status != SosIncidentEntity.STATUS_ACTIVE) {
            db.sosIncidentDao().setFirestoreMirrored(incidentId, true)
            return true
        }
        val mirrored = sync(incident)
        db.sosIncidentDao().setFirestoreMirrored(incidentId, mirrored)
        if (!mirrored) {
            // Same durable retry the raise path uses, so a mirror lost to a flaky network is repaired
            // rather than leaving the two copies disagreeing about whether an emergency is over.
            enqueueMirrorRetry(incidentId)
        }
        return mirrored
    }

    // ==================== DISP-001: Dispute Methods ====================

    fun getAllDisputes(): Flow<List<DisputeEntity>> = db.disputeDao().getAllDisputes()

    fun getDisputesForUser(userId: String): Flow<List<DisputeEntity>> = db.disputeDao().getDisputesForUser(userId)

    suspend fun getDisputeForJob(jobId: String): DisputeEntity? = db.disputeDao().getDisputeForJob(jobId)

    suspend fun getMyDisputePage(
        cursor: com.example.data.remote.DisputePageCursor?,
        limit: Int = 25
    ): Result<com.example.data.remote.PartyDisputePage> = firebaseService.getMyDisputePage(cursor, limit)

    suspend fun getMyDisputeAppealStatus(disputeId: String): Result<com.example.data.remote.DisputeAppealSnapshot> =
        firebaseService.getMyDisputeAppealStatus(disputeId)

    suspend fun getMyDisputeAppealStatuses(): Result<Map<String, com.example.data.remote.DisputeAppealSnapshot>> =
        firebaseService.getMyDisputeAppealStatuses()

    suspend fun appealDispute(disputeId: String, grounds: String, requestId: String): Boolean =
        firebaseService.appealDispute(disputeId, grounds = grounds, requestId = requestId)

    suspend fun getMyPaymentReceiptHistory(
        limit: Int,
        cursor: com.example.data.remote.PaymentReceiptCursor?
    ): Result<com.example.data.remote.PaymentReceiptPage> =
        firebaseService.getMyPaymentReceiptHistory(limit, cursor)

    suspend fun getMyPaymentReceipt(receiptId: String): Result<com.example.data.remote.PaymentReceipt> =
        firebaseService.getMyPaymentReceipt(receiptId)

    /** FULL-040: legacy local-first filing is retired; no local case may imply server acceptance. */
    @Deprecated("Use fileDispute and its authoritative receipt")
    suspend fun createDispute(dispute: DisputeEntity): Boolean = false

    /**
     * PHASE 2 / §9: what the server is willing to say about where the assigned worker is.
     *
     * No local cache and no fallback coordinate: a position is meaningful only while it is current, so
     * a stored one would be a worse answer than "Location not available".
     */
    suspend fun getWorkerWhereabouts(jobId: String): Whereabouts = firebaseService.getWorkerWhereabouts(jobId)

    /**
     * PHASE 4 / §11: propose the terms of a job, or amend the current version.
     *
     * Server-first, like [fileDispute]: nothing is written locally until the server has accepted the
     * terms. The reason is the same and it is not obvious -- a locally-recorded agreement that the
     * server refused would show two parties a price that does not exist, and the discrepancy would
     * surface only when one of them tried to enforce it.
     */
    suspend fun proposeJobAgreement(
        jobId: String,
        terms: Map<String, Any>,
        priorVersion: Int? = null,
        reason: String? = null,
    ): AgreementProposalResult = firebaseService.proposeJobAgreement(jobId, terms, priorVersion, reason)

    /**
     * PHASE 4 / §11: accept one exact version.
     *
     * Pass the version the person actually read. Accepting "the current version" would sign whichever
     * text happened to be latest at the moment the tap landed, which after a concurrent amendment is
     * text they have never seen.
     */
    suspend fun acceptJobAgreement(jobId: String, version: Int): AgreementAcceptanceResult =
        firebaseService.acceptJobAgreement(jobId, version)

    /** Server-first filing: only a bound receipt may produce a local filed projection. */
    suspend fun fileDispute(jobId: String, category: String, description: String): DisputeFiledResult {
        val outcome = firebaseService.fileDispute(jobId, DisputeCategories.toServer(category), description)
        if (outcome is DisputeFiledResult.Filed) {
            val now = System.currentTimeMillis()
            // Keep the server id/parties. This is a cache projection, not a new filing or a
            // replacement of any newer local case state; server lookup/reconciliation is separate.
            try {
                db.disputeDao().insertDisputeIfAbsent(
                    DisputeEntity(
                        id = outcome.disputeId,
                        jobId = outcome.jobId,
                        reportedBy = outcome.reportedBy,
                        reportedUserId = outcome.reportedUserId,
                        disputeReason = category,
                        description = description,
                        evidenceUrlsCsv = "",
                        status = "AWAITING_RESPONSE",
                        adminNotes = "",
                        resolutionType = "",
                        resolutionAmountMinor = 0L,
                        createdAt = now,
                        updatedAt = now,
                        resolvedAt = 0L,
                        resolvedBy = ""
                    )
                )
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                // The server receipt is authoritative even if the local projection cannot be saved.
                android.util.Log.w("SkillsRepository", "Confirmed dispute could not be cached locally")
            }
        }
        return outcome
    }

    /** FULL-040: local status and notifications cannot stand in for an operator decision. */
    @Deprecated("Use the authoritative resolveDispute workflow")
    suspend fun updateDisputeStatus(disputeId: String, status: String, adminNotes: String = "", resolutionType: String = "", amount: Double = 0.0, resolvedBy: String = "") {
        error("Dispute decisions require the authoritative server workflow")
    }

    // ==================== RATE-001: Rating Methods ====================

    fun getAllRatings(): Flow<List<RatingEntity>> = db.ratingDao().getAllRatings()

    fun getRatingsForUser(userId: String): Flow<List<RatingEntity>> = db.ratingDao().getRatingsForUser(userId)

    suspend fun getRatingForJob(jobId: String): RatingEntity? = db.ratingDao().getRatingForJob(jobId)

    suspend fun hasUserRatedJob(fromUserId: String, toUserId: String, jobId: String): Boolean {
        return db.ratingDao().getRatingFromToJob(fromUserId, toUserId, jobId) != null
    }

    suspend fun getAverageRatingForUser(userId: String): Double = db.ratingDao().getAverageRatingForUser(userId) ?: 0.0

    /**
     * Submit identity documents for admin review.
     *
     * Returns false when submission could not be confirmed (a lost response may follow a write).
     * Only a positive server receipt permits the screen to claim "submitted". The local Room KYC row is NOT advanced here: the
     * authoritative status is the server document, read back through `fetchWorkerPrivileges`, and a
     * local row claiming SUBMITTED would be a second, disagreeing source of truth.
     */
    suspend fun submitWorkerKycApplication(
        photoPaths: List<String>,
        dateOfBirth: String,
        adultConfirmed: Boolean,
        expectedRevision: String? = null
    ): Boolean = firebaseService.submitWorkerKycApplication(photoPaths, dateOfBirth, adultConfirmed, expectedRevision)

    /**
     * Record the submission locally ONLY after the server accepted it, and notify the worker.
     *
     * Split from the write above so the ordering cannot be reversed by a caller: the notice says
     * "submitted for review", which is only true once `worker_kyc/{uid}` exists. The superseded
     * version of this took a `userId` and did exactly this local flip WITHOUT the server write,
     * which reported a submission that no reviewer could ever see.
     */
    suspend fun recordWorkerKycSubmitted(userId: String) {
        db.workerKycDao().updateKycStatus(userId, "SUBMITTED")
        createNotification(
            NotificationEntity(
                id = LocalIds.of("notif_kyc"),
                userId = userId,
                type = "VERIFICATION_DECISION",
                title = "Application submitted",
                body = "Your identity documents are with the review team.",
                jobId = "",
                createdAt = System.currentTimeMillis()
            )
        )
    }

    /**
     * R10-P2-06: the worker's real reputation from the server, or null when they have none.
     *
     * The provider cards display `provider.rating`, which is seed catalogue data. This is the number
     * that should be shown instead, and null means "no reviews yet" rather than zero stars.
     */
    suspend fun fetchWorkerStats(userId: String): FirebaseService.WorkerStats? =
        firebaseService.fetchWorkerStats(userId)

    suspend fun submitRating(rating: RatingEntity) {
        db.ratingDao().insertRating(rating)
    }

    /**
     * Outcome of a secured rating submission. Discriminated so the UI can surface a precise,
     * honest message and so tests can assert each failure path without a persisted side effect.
     */
    sealed class RatingResult {
        object Success : RatingResult()
        object NotAuthenticated : RatingResult()
        object InvalidRating : RatingResult()
        object JobNotFound : RatingResult()
        object NotAuthorized : RatingResult()
        object AlreadyRated : RatingResult()

        /** R10-P2-06: the server refused or could not record it — nothing was stored locally. */
        data class NotRecorded(val message: String) : RatingResult()
    }

    /**
     * SAFE-003: outcome of an SOS stand-down attempt, mirroring [RatingResult]. Each distinct
     * failure lets the caller surface an honest message and lets tests assert each path without a
     * persisted side effect.
     */
    sealed class SosClearResult {
        object Success : SosClearResult()
        object NotAuthenticated : SosClearResult()
        object JobNotFound : SosClearResult()
        object NotAuthorized : SosClearResult()
    }

    /**
     * Outcome of a secured SOS raise. Discriminated so the caller can surface a precise,
     * honest message and tests can assert each failure path without a persisted side effect.
     */
    sealed class SosRaiseResult {
        /** R10-P2-03: the incident id lets the caller ask the server what actually happened. */
        data class Success(val incidentId: String) : SosRaiseResult()
        object NotAuthenticated : SosRaiseResult()
        object JobNotFound : SosRaiseResult()
        object NotAuthorized : SosRaiseResult()
    }

    /**
     * The single SECURED boundary for submitting a job rating. Identity (who), authorization (may
     * they) and structural validity are all decided here, in that order, and the caller is trusted
     * for none of them — mirroring [transitionJobStatus]:
     *
     * 1. The actor is resolved from `FirebaseAuth.currentUser.uid` via [resolveAuthoritativeUid]; it
     *    is NOT the caller-supplied `fromUserId`. No uid ⇒ [RatingResult.NotAuthenticated], no write.
     *    This is what prevents impersonation: the rating is always attributed to the authenticated
     *    user, never to a `fromUserId` the caller chose.
     * 2. The rating value must be 1..5.
     * 3. The REAL job row is loaded by id (the caller-supplied `jobId`/`toUserId` are never trusted
     *    to establish ownership). A missing row ⇒ [RatingResult.JobNotFound].
     * 4. [isRatingAuthorized] decides whether that actor may rate that job as that target —
     *    owner-only, released-only, and the target must be the job's assigned provider. A failure
     *    returns [RatingResult.NotAuthorized] and the database is untouched.
     * 5. Duplicate prevention: an existing `(fromUserId, toUserId, jobId)` row ⇒
     *    [RatingResult.AlreadyRated].
     *
     * Only after all five checks is the rating inserted with `fromUserId = actorUid`.
     */
    suspend fun submitJobRating(
        jobId: String,
        toUserId: String,
        rating: Int,
        review: String,
        isFromClient: Boolean
    ): RatingResult {
        // 1. Authoritative identity (F6/F7 rule). Never the newest Room row, never a display name.
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return RatingResult.NotAuthenticated

        // 2. Rating value.
        if (rating < 1 || rating > 5) return RatingResult.InvalidRating

        // 3. Load the REAL job; a caller cannot assert an ownership relationship of its choosing.
        val job = db.jobPostDao().getJobById(jobId) ?: return RatingResult.JobNotFound

        // 4. Authorization BEFORE any duplicate/persistence work, so an unauthorized caller can
        //    neither rate an unrelated job nor learn anything about existing ratings.
        if (!isRatingAuthorized(actorUid, job, toUserId)) return RatingResult.NotAuthorized

        // 5. Duplicate prevention.
        if (db.ratingDao().getRatingFromToJob(actorUid, toUserId, jobId) != null) {
            return RatingResult.AlreadyRated
        }

        // R10-P2-06: the server records the rating. If it refuses (already rated, job not actually
        // completed on the server's copy, not a participant) the device does not store a row that
        // would show a rating nobody else can see.
        val outcome = firebaseService.submitRating(
            jobId = jobId,
            subjectUid = toUserId,
            stars = rating,
            review = review
        )
        if (outcome is RatingSubmissionOutcome.Rejected) {
            return RatingResult.NotRecorded(outcome.message)
        }

        db.ratingDao().insertRating(
            RatingEntity(
                id = newLocalId("rating"),
                jobId = jobId,
                // Authoritative actor, resolved above — never caller-supplied.
                fromUserId = actorUid,
                toUserId = toUserId,
                rating = rating,
                review = review,
                isFromClient = isFromClient,
                createdAt = System.currentTimeMillis()
            )
        )
        return RatingResult.Success
    }

    // ==================== NOTIF-001: Notification Methods ====================

    fun getNotificationsForUser(userId: String): Flow<List<NotificationEntity>> = db.notificationDao().getNotificationsForUser(userId)

    fun getUnreadNotificationsForUser(userId: String): Flow<List<NotificationEntity>> = db.notificationDao().getUnreadNotificationsForUser(userId)

    suspend fun getUnreadNotificationCount(userId: String): Int = db.notificationDao().getUnreadCountForUser(userId)

    /**
     * Store an in-app notification for **this device's own account**.
     *
     * F-16.1: the `notifications` table has a foreign key to `user_profiles(userId)`, and the drawer
     * only ever reads rows for the signed-in uid (`getNotificationsForUser`). Six call sites were
     * addressed to *somebody else*: `updateEscrowStatus` and `applyServerConfirmedEscrowRelease`
     * notify `assignedProviderId`, `respondToQuoteInternal` notifies the worker who quoted, and
     * `updateDisputeStatus` notifies `reportedBy`. A worker's profile is not in `user_profiles` on
     * the resident's device -- providers are seeded into `service_providers`, and only the account
     * that has actually signed in on this device has a profile row -- so those inserts violated the
     * foreign key.
     *
     * `updateEscrowStatus` is not inside a transaction and its ViewModel caller is a bare
     * `viewModelScope.launch`, so the resulting `SQLiteConstraintException` was not caught anywhere:
     * the crash landed on the coroutine and could take the process down in the middle of a real
     * escrow transition that had *already* been written. A notification nobody can see is not worth
     * risking the operation it is attached to.
     *
     * So the rule is stated once, here: a row is written only when it is addressed to an account
     * this device holds, which is also the only kind of row the drawer can show. A notification for
     * another user is the server's job (`sendUserPush` plus the `notifications` collection), not a
     * local write pretending to deliver one. Returns whether a row was stored.
     */
    suspend fun createNotification(notification: NotificationEntity): Boolean {
        val recipient = notification.userId
        if (recipient.isBlank()) return false
        if (db.userProfileDao().profileExists(recipient) == 0) {
            Log.d(
                "SkillsExchangeRepository",
                "Skipped an in-app notification for an account this device does not hold"
            )
            return false
        }
        db.notificationDao().insertNotification(notification)
        return true
    }

    suspend fun markNotificationRead(notificationId: String) {
        db.notificationDao().markAsRead(notificationId)
    }

    suspend fun markAllNotificationsRead(userId: String) {
        db.notificationDao().markAllAsRead(userId)
    }

    // ==================== JOB-004: Job State Machine Methods ====================

    fun isValidJobStatusTransition(fromStatus: String, toStatus: String): Boolean {
        return JobStatus.isValidTransition(fromStatus, toStatus)
    }

    /**
     * C2-2 job-status **AUTHORIZATION** (the layer F6 did not have).
     *
     * F6 answers "who did this?"; this answers "was that actor allowed to do it?". The two are
     * deliberately separate and this function is the single place the second question is decided.
     *
     * It resolves the actor itself from `FirebaseAuth.currentUser.uid` via [resolveAuthoritativeUid]
     * -- it never accepts a caller-supplied actor, never reads the newest Room row, never compares a
     * display name, a phone number, a district or `"system"`/`"unknown"`, and never uses the UI mode.
     * With no valid uid the answer is `false` (fail closed).
     *
     * @param job the REAL row loaded from the database, never a caller-constructed object.
     * @param toStatus the requested target status.
     * @return true only when the authenticated actor is permitted to perform this transition.
     */
    suspend fun canCurrentUserTransitionJob(job: JobPostEntity?, toStatus: String): Boolean {
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return false // fail closed: no authenticated Firebase identity
        if (job == null) return false // fail closed: the job does not exist (or was never loaded)
        // Re-resolve the job's stored status through the state machine's own vocabulary.
        val target = JobStatus.fromValue(toStatus) ?: return false // unknown target status
        return isJobTransitionAuthorized(actorUid, job, target)
    }

    /**
     * Pure, actor-explicit form of the check above, so the policy is unit-testable without Firebase
     * and so the reasoning for each status is written down in one readable place.
     *
     * ## Why this is owner-only today (and worker transitions therefore fail closed)
     *
     * `JobPostEntity.assignedProviderId` is a `ServiceProviderEntity` primary key (seeded values
     * like `"prov_1"`), **not** a Firebase UID, and `ServiceProviderEntity` carries no UID column at
     * all. There is therefore NO way to compare the authenticated uid against the assigned worker
     * without inventing a new identity column -- which would be a schema/product decision, not a
     * security fix. Admin is likewise unavailable here: the project recognizes admins solely through
     * the Firestore custom claim `request.auth.token.admin`, which is evaluated server-side by
     * `firestore.rules` and is deliberately NOT mirrored into a client-side boolean.
     *
     * REM-118 CORRECTION: the paragraph above is no longer true. `assignedProviderUid` (added by
     * AUDIT-R17/R18 for the escrow payee) IS the canonical worker uid, so the assigned worker is now
     * identifiable and its progress edges are granted below. What still fails closed is ADMIN dispute
     * resolution, which is an adjudication with its own record rather than a status change.
     *
     * The server remains the authority: `functions/src/jobTransitions.ts` holds the full graph and actor
     * table, `firestore.rules` gates the write, and `check_job_transition_parity.mjs` fails the build if
     * the two disagree. This function is a fast path that avoids sending a request certain to be refused.
     *
     * Client (job owner) transitions are the ones the client can decide safely, because
     * `postedByUid` is the authoritative owner identity established by C2-2 Fix #4 (F4):
     *  - DRAFT/POSTED/QUOTING/WORKER_SELECTED/ACCEPTED -> publishing, selecting a worker, accepting
     *  - CANCELLED (from a cancellable state) -> cancelling own job
     *  - DISPUTED (from an active state) -> raising a dispute on own job
     *  - PAYMENT_RELEASED -> the client approving release of escrow, matching `releaseEscrowToWorker`
     *
     * Worker-progress statuses (WORKER_EN_ROUTE, ARRIVED, IN_PROGRESS, COMPLETED) and admin
     * resolutions (from DISPUTED) are NOT granted to the owner and NOT granted to anyone else here.
     */
    fun isJobTransitionAuthorized(
        actorUid: String?,
        job: JobPostEntity,
        target: JobStatus
    ): Boolean {
        // F4: postedByUid is the ONLY ownership identity. A NULL postedByUid means a legacy job of
        // unknown provenance, which belongs to nobody and may be driven by nobody.
        val isOwner = actorUid != null && job.postedByUid != null && job.postedByUid == actorUid

        // REM-118: the WORKER is now identifiable too. The comment above this function used to say it
        // could not be, because `assignedProviderId` holds a catalogue id like "prov_1" -- but
        // AUDIT-R17/R18 added `assignedProviderUid`, the canonical uid, precisely because the escrow
        // release needed to resolve a payee. That means worker-progress transitions can be authorised on
        // the client instead of failing closed, which is what let the local state machine and the server's
        // disagree: the worker's Next button was refused locally while the server allowed it.
        val isWorker = actorUid != null && job.assignedProviderUid != null && job.assignedProviderUid == actorUid
        if (!isOwner && !isWorker) return false

        // N4: resolve through the vocabulary. `JobStatus.fromValue("Requested")` is null, so every
        // job created by addJobPost() failed here and the owner could not perform even the
        // transitions the policy grants them. An unknown value still fails closed.
        val from = JobStatusVocabulary.canonical(job.status) ?: return false
        if (isWorker && !isOwner) {
            // The worker's edges, exactly as `functions/src/jobTransitions.ts` records them. Kept as a
            // separate branch rather than folded into the owner's `when` below, because the two roles can
            // reach the SAME target from DIFFERENT states and a shared branch would grant one role the
            // other's moves. A worker may never cancel, release, or resolve a dispute.
            return when (target) {
                JobStatus.WORKER_EN_ROUTE, JobStatus.ARRIVED, JobStatus.IN_PROGRESS, JobStatus.COMPLETED ->
                    from in WORKER_PROGRESS_STATES
                // Either party may raise a dispute, because either can be wronged.
                JobStatus.DISPUTED -> from in DISPUTABLE_STATES
                else -> false
            }
        }
        return when (target) {
            // Client-side lifecycle while the job is still being set up.
            JobStatus.POSTED, JobStatus.QUOTING, JobStatus.WORKER_SELECTED, JobStatus.ACCEPTED ->
                from in CLIENT_SETUP_STATES
            // The owner may cancel their own job, but never resurrect it.
            JobStatus.CANCELLED -> from in CANCELLABLE_STATES
            // Either party may raise a dispute on a live job.
            JobStatus.DISPUTED -> from in DISPUTABLE_STATES
            // The owner approves release of escrow for finished work.
            JobStatus.PAYMENT_RELEASED -> from == JobStatus.COMPLETED
            // REM-118: these used to say "worker progress: fail closed for everyone on the client".
            // The worker branch above now grants exactly the worker's edges, so what remains here is
            // the set the OWNER may never reach. Admin dispute resolution (DISPUTED to a terminal state)
            // stays closed on the client: it is an adjudication, and an adjudication has its own record.
            JobStatus.DRAFT, JobStatus.WORKER_EN_ROUTE, JobStatus.ARRIVED, JobStatus.IN_PROGRESS,
            JobStatus.COMPLETED, JobStatus.EXPIRED, JobStatus.PAYMENT_RELEASED /*handled*/,
            JobStatus.DISPUTED /*handled*/, JobStatus.CANCELLED /*handled*/,
            JobStatus.POSTED /*handled*/, JobStatus.QUOTING /*handled*/,
            JobStatus.WORKER_SELECTED /*handled*/, JobStatus.ACCEPTED /*handled*/ -> false
        }
    }

    /**
     * Secured status boundary with a durable, server-first compare-and-set outbox. Identity,
     * authorization and the legal edge are checked against the stored Room job; then a stable action
     * records the exact expected and target states before transport. Firestore updates only `status`
     * inside a document transaction and refuses a stale source state. The local status/audit are
     * committed only after that transaction is acknowledged (or an idempotent retry observes the
     * target already in place). Cancellation is deliberately excluded and must use [cancelJob].
     */
    suspend fun transitionJobStatus(jobId: String, fromStatus: String, toStatus: String, reason: String = ""): Boolean {
        // F6: the ONLY acceptable actor identity. Never infer it from a Room profile row.
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid) ?: return false
        val job = db.jobPostDao().getJobById(jobId) ?: return false
        val target = JobStatusVocabulary.canonical(toStatus) ?: return false

        // Cancellation has money and refund semantics and must always use the server callable first.
        if (target == JobStatus.CANCELLED || !isJobTransitionAuthorized(actorUid, job, target)) return false
        val storedFrom = job.status
        val canonicalFrom = JobStatusVocabulary.canonical(storedFrom) ?: return false
        val requestedFrom = JobStatusVocabulary.canonical(fromStatus) ?: return false
        // The caller's state is a stale-write guard, not authority. A screen that rendered an older
        // job must refresh instead of turning an intent for that version into a transition from a
        // newer stored state.
        if (requestedFrom != canonicalFrom || !JobStatus.canTransition(canonicalFrom, target)) return false

        // Do not place a state change ahead of an unconfirmed job-create/photo mirror. Status edges
        // are a separate durable CAS outbox, not a full stale-document replay.
        if (!job.firestoreMirrored) return false
        val mirrorAction = db.pendingActionDao().getActionById(JobMirrorRetryQueue.actionId(jobId))
        if (mirrorAction != null) return false

        val actionId = jobStatusRetries.enqueue(
            job = job,
            expectedStoredStatus = storedFrom,
            targetStatus = target,
            actorUid = actorUid,
            reason = reason
        ) ?: return false
        jobStatusRetries.drain()

        // A true result means the server CAS (or an idempotent read-after-unknown-outcome) and the
        // local compare-and-set both completed. Failure leaves the durable action for bounded retry;
        // Room never claims a status the remote document has not confirmed.
        val latest = db.jobPostDao().getJobById(jobId) ?: return false
        return db.pendingActionDao().getActionById(actionId) == null &&
            JobStatusVocabulary.canonical(latest.status) == target
    }

    /** Cancel a job owned by the authenticated client. Dispatches through the
     *  secured [transitionJobStatus] boundary (F6 identity, F4 ownership,
     *  authorization, structural legality, audit row). Returns true only when
     *  CANCELLED was written. Fail-closed: no authoritative uid, no owner, or a
     *  non-cancellable status aborts with nothing persisted. */
    suspend fun cancelJob(jobId: String, reason: String = ""): Boolean {
        lastCancellationMessage = null // Do not reuse a previous attempt when local checks refuse.
        // REM-027: the shape of this function is deliberate, and it is the opposite of what it used to
        // be. `transitionJobStatus` wrote the DEVICE's Room row and nothing else -- correct-looking
        // authorization, correct-looking audit, no server. A resident could cancel a funded job, be told
        // it worked, and leave UGX 400,000 locked in a job Firestore still consider live.
        //
        // So the local checks below are NOT the authority; they are a cheap, honest refusal for a
        // caller who is plainly not allowed (nobody signed in, a job that is not this device's, a
        // status that cannot be cancelled). They run first so that the device never asks the server
        // something it already knows is wrong, and so a unit test with no Firebase can still see the
        // fail-closed behaviour. The server is what decides the case, the amount owed and who may
        // release it; if it refuses, nothing local is written.
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return false
        val job = db.jobPostDao().getJobById(jobId) ?: return false
        if (!isJobTransitionAuthorized(actorUid, job, JobStatus.CANCELLED)) return false
        val canonicalFrom = JobStatusVocabulary.canonical(job.status) ?: return false
        if (!JobStatus.canTransition(canonicalFrom, JobStatus.CANCELLED)) {
            // The local status machine already says no. Telling the user is better than a silent false.
            lastCancellationMessage = "This job can no longer be cancelled."
            return false
        }

        // Now ask the server. It owns the money and the record.
        val outcome = firebaseService.cancelJob(jobId, reason)
        lastCancellationMessage = outcome.message
        if (!outcome.ok) return false

        // Mirror only after the server agrees, so the two cannot disagree. The audit row records the
        // server's sentence rather than implying a refund already happened.
        db.jobPostDao().updateJobStatus(jobId, JobStatus.CANCELLED.value)
        db.jobStatusAuditDao().insertAuditEntry(
            JobStatusAuditEntity(
                id = newLocalId("audit"),
                jobId = jobId,
                fromStatus = job.status,
                toStatus = JobStatus.CANCELLED.value,
                changedBy = actorUid,
                reason = reason
            )
        )
        return true
    }

    var lastCancellationMessage: String? = null
        private set

    suspend fun getJobAuditTrail(jobId: String): List<JobStatusAuditEntity> {
        return db.jobStatusAuditDao().getAuditTrailForJob(jobId)
    }

    // ==================== AUTH-003: Logout & Session Clearing ====================

    /** True while a job mirror, status intent, selected photo, or picker grant still needs resolution. */
    suspend fun hasUnresolvedJobWork(): Boolean {
        // Grant release is local-only and safe to retry even when the network is unavailable. Give
        // logout/deletion preflights a chance to finish an acknowledged upload's cleanup first.
        jobPhotoRetries.releaseAcknowledgedSourcePermissions()
        return db.jobPostDao().countUnmirroredJobs() > 0 ||
            db.jobPhotoUploadDao().countIncompleteUploads() > 0 ||
            db.jobPhotoUploadDao().countUploadedAwaitingGrantRelease() > 0 ||
            db.pendingActionDao().countUnresolvedJobActions() > 0
    }

    /** Local evidence is not a server-wide account or wallet check. */
    suspend fun hasLocalWalletHistory(uid: String): Boolean = db.walletRecoveryDao().hasLocalWalletHistory(uid)

    /** Conservative device-wide check: legacy quote/dispute ownership may be incomplete. */
    suspend fun hasAnyLocalQuoteOrDisputeRecovery(): Boolean =
        db.walletRecoveryDao().hasAnyLocalQuoteOrDisputeRecovery()

    suspend fun clearAllUserData() {
        // Uploaded Photo Picker URIs can outlive a process death between the durable upload receipt
        // and grant release. Retry that local permission cleanup before deleting its only URI copy.
        jobPhotoRetries.releaseAcknowledgedSourcePermissions()
        // This is a cache purge, not permission to erase a job/photo/status intent that has not been
        // confirmed remotely or a picker grant that still needs cleanup. Logout and account deletion
        // preflight this same guard; keep it here too so a future caller cannot bypass the boundary.
        check(!hasUnresolvedJobWork()) {
            "Unconfirmed job data must be synced or explicitly resolved before local account data is cleared."
        }
        // The guard leaves only acknowledged uploads whose Photo Picker grants were released. Clear
        // their journal even when an associated job is retained as unreconciled money evidence.
        db.jobPhotoUploadDao().clearAll()
        // Profile parents of local wallet/recovery rows must survive logout's cache clearing.
        //
        // AUDIT-R22: `sos_incidents` is cleared here by name. It is a per-account record (raiser uid
        // + GPS coordinates), so it must not outlive the session -- and until now nothing cleared it
        // on logout OR after a completed account deletion. The wallet/recovery tables below stay by
        // design: they are unreconciled evidence, and `hasLocalWalletHistory` depends on them.
        db.sosIncidentDao().clearAllSosIncidents()
        db.userProfileDao().clearAll()
        db.workerKycDao().clearAll()
        db.guarantorDao().clearAll()
        db.workerTrainingDao().clearAll()
        db.jobPostDao().clearAll()
        db.jobQuoteDao().clearAll()
        db.chatMessageDao().clearAll()
        db.disputeDao().clearAll()
        db.ratingDao().clearAll()
        db.notificationDao().clearAll()
        db.skillEndorsementDao().clearAll()
        chatSender.clearPrivateState { db.pendingActionDao().clearAll() }
        db.jobStatusAuditDao().clearAll()
        db.reportDao().clearAll()
    }

    // ==================== DISP-004: User/Worker Reporting ====================

    fun getAllReports(): Flow<List<ReportEntity>> = db.reportDao().getAllReports()

    fun getReportsForUser(userId: String): Flow<List<ReportEntity>> = db.reportDao().getReportsForUser(userId)

    /**
     * R10-P2-02: file a report where an operator can see it.
     *
     * The local row used to be the *only* record, so a report filed on one phone was invisible to
     * every operator and disappeared with a reinstall. The server record is the report; the local row
     * is a copy for display, written only after the server accepts it.
     *
     * The category comes from [ReportEntity.reason], which the report dialog sets to one of the
     * server's categories; anything unrecognised is filed as OTHER rather than guessed at.
     */
    suspend fun reportUser(report: ReportEntity): ReportSubmissionOutcome {
        val outcome = firebaseService.fileReport(
            subjectUid = report.reportedUserId,
            subjectName = report.reportedUserName,
            // The report dialog is about a person, not a job; the server accepts an empty job id.
            jobId = "",
            category = ReportCategories.normalise(report.reason),
            details = report.description
        )
        if (outcome is ReportSubmissionOutcome.Filed) {
            db.reportDao().insertReport(
                report.copy(
                    reason = ReportCategories.normalise(report.reason),
                    status = "PENDING",
                    updatedAt = System.currentTimeMillis()
                )
            )
        }
        return outcome
    }

    /**
     * INCIDENT-01: file a safety incident where the safety team sees it.
     *
     * A separate door from [reportUser] on purpose. A report is a complaint about a person's work; an
     * incident is a claim that someone is unsafe, and the server treats them differently — an incident
     * with a HIGH severity freezes the named account at intake and a CRITICAL one also pages the safety
     * officer. The two must not be collapsed into one form, because the consequence differs.
     *
     * No local row is written: the incident lives on the server, and a device copy of a safety case
     * would outlive the account it describes.
     */
    suspend fun reportSafetyIncident(
        type: String,
        severity: String,
        narrative: String,
        subjectUid: String? = null,
        jobId: String? = null
    ): IncidentSubmissionOutcome = firebaseService.reportIncident(
        type = type,
        severity = severity,
        narrative = narrative,
        subjectUid = subjectUid,
        jobId = jobId
    )

    /**
     * REVIEW-MOD: report a review that should not be public.
     *
     * Filing hides nothing — a moderator who is not a party decides later — so the caller must not
     * treat [ReviewReportOutcome.Filed] as "the review is gone".
     */
    suspend fun reportReviewForModeration(reviewId: String, reason: String): ReviewReportOutcome =
        firebaseService.reportReview(reviewId = reviewId, reason = reason)

    /**
     * GAP-007: block a person, server-side.
     *
     * No local row. A device copy of "people I have blocked" would be a second authority: it would
     * survive a reinstall, it would be absent on a second device, and it could disagree with the
     * record the server actually enforces. `blocked_users` is readable by its owner through Firestore,
     * so the list has one source and the UI reads it.
     */
    suspend fun blockUser(blockedUid: String, reason: String, note: String = ""): String? =
        firebaseService.blockUser(blockedUid = blockedUid, reason = reason, note = note)

    /** GAP-007: remove a block. Returns null on success, or a message to show. */
    suspend fun unblockUser(blockedUid: String): String? =
        firebaseService.unblockUser(blockedUid = blockedUid)

    /**
     * REM-128: report a specific message inside a job.
     *
     * Deliberately NOT routed through [reportUser]. That path writes a local `ReportEntity` row
     * keyed to a person and defaults the job to empty; a message report is keyed to a message, and
     * the whole point of the feature is that the server's copy of the message -- not a local
     * retelling -- is the evidence. A device row would be a second, weaker record of the same event,
     * and it would survive the app that filed it.
     *
     * The `subjectUid`/`subjectName` sent here are the AUTHOR of the message, which is what the
     * moderation queue groups by. The server overrides `subjectUid` with the message's own
     * `senderId`, so a caller that lies about the author cannot redirect the report.
     */
    suspend fun reportMessage(
        jobId: String,
        messageId: String,
        authorUid: String,
        authorName: String,
        category: String,
        details: String
    ): ReportSubmissionOutcome = firebaseService.fileReport(
        subjectUid = authorUid,
        subjectName = authorName,
        jobId = jobId,
        category = ReportCategories.normalise(category),
        details = details,
        reportedMessage = FirebaseService.ReportedMessage(jobId = jobId, messageId = messageId)
    )

    /**
     * REVIEW-MOD: decide a review report. Admin-only; the server refuses anyone else.
     *
     * `outcome` is HIDE, RESTORE or DISMISS, and `rationale` is mandatory on the server: a moderation
     * that cannot be explained afterwards is not allowed to happen.
     */
    suspend fun decideReviewModeration(
        reportId: String,
        outcome: String,
        rationale: String
    ): ReviewModerationOutcome = firebaseService.decideReviewReport(
        reportId = reportId,
        outcome = outcome,
        rationale = rationale
    )

    suspend fun getPendingReports(): List<ReportEntity> {
        return db.reportDao().getReportsByStatus("PENDING")
    }

    /**
     * AUDIT-W-CASHOUT: Outcome of a secured worker cashout (withdrawal) request.
     *
     * Produced by the repository boundary after the pure security core has run. The caller is
     * trusted for NONE of identity, balance, amount, destination, idempotency or state.
     */
    sealed class CashoutRequestResult {
        /**
         * A withdrawal was recorded (created OR reused via the idempotency key). It is PENDING:
         * the funds are RESERVED but NOT yet disbursed. No money has moved yet — real mobile-money
         * disbursement is a separate server-authority integration step.
         */
        data class RequestRecorded(val withdrawalId: String, val status: String) : CashoutRequestResult()

        /** A prior active withdrawal already exists; its id is returned so the UI can show it. */
        data class DuplicateActiveWithdrawal(val existingWithdrawalId: String) : CashoutRequestResult()

        object NotAuthenticated : CashoutRequestResult()
        object InvalidAmount : CashoutRequestResult()
        object AmountExceedsAvailable : CashoutRequestResult()
        object DestinationNotSet : CashoutRequestResult()
        object DestinationInvalid : CashoutRequestResult()
        /** The same retry key was used for a different amount or destination. */
        object IdempotencyConflict : CashoutRequestResult()
        object NeedsReconciliation : CashoutRequestResult()
        /** The bounded local history is incomplete or inconsistent; do not calculate a balance. */
        object LocalHistoryUnavailable : CashoutRequestResult()
    }

    /** AUDIT-W-CASHOUT: Outcome of a worker-initiated withdrawal cancellation. */
    sealed class WithdrawalCancelResult {
        object Success : WithdrawalCancelResult()
        object NotAuthenticated : WithdrawalCancelResult()
        object WithdrawalNotFound : WithdrawalCancelResult()
        object NotAuthorized : WithdrawalCancelResult()
        /** The withdrawal is not PENDING (already terminal or already moving) — cannot cancel. */
        object InvalidState : WithdrawalCancelResult()
        object NeedsReconciliation : WithdrawalCancelResult()
    }

    // ==================== R04-P2-05: ROOM <-> FIRESTORE RECONCILIATION ====================

    /** Action type used by the durable retry queue for un-mirrored SOS incidents. */
    private val ACTION_SYNC_SOS = "SYNC_SOS_INCIDENT"

    /**
     * The identity attached to a newly raised incident is durable retry data, not a property of the
     * account currently signed in when the worker next drains the queue. Older queue rows contain
     * only the incident id; those remain explicitly unattributed rather than inheriting an uploader.
     */
    private data class SosMirrorRetryPayload(val incidentId: String, val raiserUid: String?)

    private fun encodeSosMirrorPayload(incidentId: String, raiserUid: String?): String {
        val knownRaiser = raiserUid?.takeIf { it.isNotBlank() } ?: return incidentId
        return JSONObject().put("incidentId", incidentId).put("raiserUid", knownRaiser).toString()
    }

    private fun decodeSosMirrorPayload(payloadJson: String): SosMirrorRetryPayload {
        return try {
            val json = JSONObject(payloadJson)
            val incidentId = json.optString("incidentId", "")
            if (incidentId.isBlank()) SosMirrorRetryPayload(payloadJson, null)
            else SosMirrorRetryPayload(
                incidentId,
                json.optString("raiserUid", "").takeIf { it.isNotBlank() }
            )
        } catch (_: Exception) {
            // Legacy rows stored the bare incident id. Never derive the missing actor from the
            // current Firebase session or from the incident uploader.
            SosMirrorRetryPayload(payloadJson, null)
        }
    }

    /**
     * F-24.1: a job mirror the server refused, retried through the same capped queue.
     *
     * Two paths told the user "it will be retried" and nothing retried them, because the queue's
     * only executable type was the SOS re-mirror. Rather than weaken the message, the job path now
     * joins the queue: `drainPendingActionQueue` gains one more executable branch, and an unknown
     * type keeps its existing bounded-retry-then-dead-letter treatment.
     */
    private val ACTION_SYNC_JOB = JobMirrorRetryQueue.ACTION_TYPE

    /** Legacy dispute mirrors are preserved as failed work, never replayed as new filings. */
    private val ACTION_SYNC_DISPUTE = "SYNC_DISPUTE"

    /** What one reconciliation pass did. Returned so callers/tests can see it, never inferred. */
    internal data class MirrorReconciliationReport(
        val adopted: Int = 0,
        val attempted: Int = 0,
        val succeeded: Int = 0,
        val retryScheduled: Int = 0,
        val abandoned: Int = 0
    )

    private val jobMirrorRetries = JobMirrorRetryQueue(db)

    /**
     * Mirrors a job and, when the server refuses it, queues the retry it promised.
     *
     * Returns the server's answer so a caller can still surface it immediately; the queue is what
     * makes the promise true rather than optimistic.
     */
    suspend fun syncJobWithRetry(job: JobPostEntity): Boolean {
        val current = db.jobPostDao().getJobById(job.id) ?: return false
        val actionId = JobMirrorRetryQueue.actionId(job.id)
        val existing = db.pendingActionDao().getActionById(actionId)
        if (existing != null) {
            check(existing.actionType == JobMirrorRetryQueue.ACTION_TYPE && existing.payloadJson == job.id) {
                "Job retry binding conflict"
            }
            if (existing.status == "FAILED") return false
        } else if (current.firestoreMirrored) {
            return true
        } else {
            jobMirrorRetries.enqueue(job.id)
        }

        jobMirrorRetries.drain { snapshot -> firebaseService.syncJobToFirestore(snapshot) }
        val latest = db.jobPostDao().getJobById(job.id) ?: return false
        return latest.firestoreMirrored && db.pendingActionDao().getActionById(actionId) == null
    }

    /** FULL-040: do not enqueue/replay local disputes as new authoritative filings. */
    @Deprecated("Use fileDispute; legacy pending mirrors require reconciliation")
    suspend fun createDisputeWithRetry(dispute: DisputeEntity): Boolean = false

    private suspend fun enqueueMirrorRetry(incidentId: String, raiserUid: String? = null): String? {
        val dao = db.pendingActionDao()
        val actionId = "sync_sos_$incidentId"
        val existing = dao.getActionById(actionId)
            ?: dao.getPendingActionsList().firstOrNull { action ->
                action.actionType == ACTION_SYNC_SOS && decodeSosMirrorPayload(action.payloadJson).incidentId == incidentId
            }
        if (existing != null) {
            check(existing.actionType == ACTION_SYNC_SOS) { "SOS mirror action id is owned by another action type" }
            val payload = decodeSosMirrorPayload(existing.payloadJson)
            check(payload.incidentId == incidentId) { "SOS mirror action id does not match its incident" }
            // An existing origin is immutable. A legacy row with no raiser stays unattributed;
            // passing a later uploader here must not convert it into a verified origin.
            val persistedRaiserUid = payload.raiserUid
            val updatedPayload = encodeSosMirrorPayload(incidentId, persistedRaiserUid)
            val replacement = if (existing.status == "PENDING") {
                existing.copy(payloadJson = updatedPayload)
            } else {
                existing.copy(payloadJson = updatedPayload, retryCount = 0, status = "PENDING", createdAt = System.currentTimeMillis())
            }
            if (replacement != existing) dao.insertAction(replacement)
            return persistedRaiserUid
        }

        val knownRaiser = raiserUid?.takeIf { it.isNotBlank() }
        dao.insertAction(
            PendingActionEntity(
                id = actionId,
                actionType = ACTION_SYNC_SOS,
                payloadJson = encodeSosMirrorPayload(incidentId, knownRaiser),
                status = "PENDING"
            )
        )
        return knownRaiser
    }

    /**
     * R04-P2-05: reconcile the local mirror state with what actually reached Firestore.
     *
     * Two-step and idempotent:
     *  1. ADOPT — every incident the mirror has not accepted is put on the durable retry queue, so a
     *     process death between the local insert and the sync is repaired on the next pass.
     *  2. DRAIN — each queued sync is attempted once; success marks the incident mirrored and
     *     removes the action, failure increments the retry counter and abandons the action after
     *     `maxRetries` so the queue cannot spin forever.
     *
     * [sync] is injectable only so tests can drive both outcomes without a live Firestore; the
     * production default is the real gateway.
     */
    internal suspend fun reconcilePendingMirrors(
        sync: (suspend (SosIncidentEntity) -> Boolean)? = null
    ): MirrorReconciliationReport {
        // 1. ADOPT durable local rows whose network attempt never reached a queue action.
        var adopted = 0
        val uid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
        if (uid != null) {
            adopted += jobMirrorRetries.adoptUnmirrored(uid)
            adopted += jobPhotoRetries.adoptIncomplete(uid)
        }
        for (incident in db.sosIncidentDao().getUnmirroredIncidents()) {
            if (incident.status != SosIncidentEntity.STATUS_ACTIVE) {
                // Server lifecycle callable already applied this transition; do not enqueue intake.
                db.sosIncidentDao().setFirestoreMirrored(incident.id, true)
                continue
            }
            val before = db.pendingActionDao().getPendingActionsList()
                .any { action -> action.actionType == ACTION_SYNC_SOS &&
                    decodeSosMirrorPayload(action.payloadJson).incidentId == incident.id }
            if (!before) {
                enqueueMirrorRetry(incident.id)
                adopted++
            }
        }

        // 2. DRAIN
        var attempted = 0
        var succeeded = 0
        var retryScheduled = 0
        var abandoned = 0
        val queue = db.pendingActionDao().getPendingActionsList()
            .filter { it.actionType == ACTION_SYNC_SOS }
        for (action in queue) {
            val payload = decodeSosMirrorPayload(action.payloadJson)
            val incident = db.sosIncidentDao().getSosIncidentById(payload.incidentId)
            attempted++
            // A non-ACTIVE local row only exists after the server lifecycle callable succeeded
            // (the ViewModel is server-first). Replaying participant intake for it would fail for an
            // operator and could overwrite dispatch evidence, so clear the stale retry instead.
            // For active raises, retry with the actor stored before the first network call. A bare
            // legacy payload deliberately uses legacy mode; the currently signed-in user is never
            // substituted for an unknown historical raiser.
            val ok = when {
                incident == null -> false
                incident.status != SosIncidentEntity.STATUS_ACTIVE -> true
                sync != null -> sync(incident)
                else -> {
                    val syncResult = firebaseService.syncSosIncidentToFirestore(incident, raiserUid = payload.raiserUid)
                    syncResult
                }
            }
            when {
                ok -> {
                    db.sosIncidentDao().setFirestoreMirrored(incident!!.id, true)
                    db.pendingActionDao().deleteAction(action.id)
                    succeeded++
                }
                else -> {
                    val nextRetry = action.retryCount + 1
                    if (nextRetry >= action.maxRetries) {
                        db.pendingActionDao().updateActionStatus(action.id, "FAILED", nextRetry)
                        abandoned++
                    } else {
                        db.pendingActionDao().updateActionStatus(action.id, "PENDING", nextRetry)
                        retryScheduled++
                    }
                }
            }
        }
        return MirrorReconciliationReport(adopted, attempted, succeeded, retryScheduled, abandoned)
    }

    /**
     * R13-P2-01: the queue drains, once, in order, with a retry cap.
     *
     * The finding: `flushPendingActions` took a snapshot, logged the count and deleted nothing — a
     * queue that could only grow. The one real producer of queued rows is the SOS mirror retry, whose
     * drain already existed (R04); what was missing was a single entry point that (a) runs that drain
     * and (b) refuses to let any *other* action type accumulate forever.
     *
     * An action type this build does not know how to execute is not silently dropped — it is retried
     * up to its own `maxRetries` and then dead-lettered as `FAILED`, so a row is never deleted without
     * having been executed, and no row can spin past the cap. `remaining` is the honest answer to
     * "how much is still queued", which the UI now shows.
     */
    internal suspend fun drainPendingActionQueue(
        syncIncident: (suspend (SosIncidentEntity) -> Boolean)? = null,
        // Inside the drain the action row is what owns the retry, so the sync must NOT re-enqueue
        // on failure -- that would reset the row it is already stepping toward its cap.
        syncJob: suspend (JobPostEntity) -> Boolean = { firebaseService.syncJobToFirestore(it) }
    ): PendingDrainReport {
        // 1. Adopt local jobs/photos that were committed before a process stopped, then sync jobs.
        val mirror = reconcilePendingMirrors(syncIncident)
        var attempted = mirror.attempted
        var succeeded = mirror.succeeded
        var retryScheduled = mirror.retryScheduled
        var abandoned = mirror.abandoned
        var unsupported = 0

        val jobs = jobMirrorRetries.drain(syncJob)
        attempted += jobs.attempted
        succeeded += jobs.succeeded
        retryScheduled += jobs.retryScheduled
        abandoned += jobs.abandoned

        // 2. Upload only photos whose parent job mirror was acknowledged. Each object path is stable;
        // successful upload state is committed with the local URL and a new job-mirror outbox row.
        val photos = jobPhotoRetries.drain()
        attempted += photos.attempted
        succeeded += photos.succeeded
        retryScheduled += photos.retryScheduled
        abandoned += photos.abandoned
        if (photos.succeeded > 0) {
            val photoMirrors = jobMirrorRetries.drain(syncJob)
            attempted += photoMirrors.attempted
            succeeded += photoMirrors.succeeded
            retryScheduled += photoMirrors.retryScheduled
            abandoned += photoMirrors.abandoned
        }

        // 3. Status outbox uses a Firestore compare-and-set; cancellation remains callable-first.
        val statuses = jobStatusRetries.drain()
        attempted += statuses.attempted
        succeeded += statuses.succeeded
        retryScheduled += statuses.retryScheduled
        abandoned += statuses.abandoned

        // FULL-040: a legacy mirror is not an idempotent server filing request. Preserve its row
        // and payload for manual reconciliation; never replay, delete, reset its cap or claim sent.
        for (action in db.pendingActionDao().getPendingActionsList().filter { it.actionType == ACTION_SYNC_DISPUTE }) {
            db.pendingActionDao().updateActionStatus(
                action.id,
                "FAILED",
                action.retryCount,
                "MANUAL_RECONCILIATION_REQUIRED"
            )
            unsupported++
            abandoned++
        }

        // 4. Anything else: bounded retries, then dead-letter. Never deleted while still PENDING.
        for (action in db.pendingActionDao().getPendingActionsList().filter {
            it.actionType != ACTION_SYNC_SOS && it.actionType != ACTION_SYNC_JOB &&
                it.actionType != JobPhotoUploadRetryQueue.ACTION_TYPE &&
                it.actionType != JobStatusRetryQueue.ACTION_TYPE &&
                it.actionType != ACTION_SYNC_DISPUTE
        }) {
            unsupported++
            if (advanceOrDeadLetter(action)) abandoned++
        }

        return PendingDrainReport(
            attempted = attempted,
            succeeded = succeeded,
            retryScheduled = retryScheduled,
            abandoned = abandoned,
            unsupported = unsupported,
            remaining = db.pendingActionDao().countPendingActions(),
            // N11: counted after the loop, so it includes this pass's dead letters as well as any
            // left over from earlier drains.
            failedTotal = db.pendingActionDao().countFailedActions()
        )
    }

    /**
     * One retry step for a queued action: increment, dead-letter at the cap, otherwise re-pend.
     * Returns true when the action has just been abandoned, so the caller's count stays honest
     * without duplicating the cap rule in three places.
     */
    private suspend fun advanceOrDeadLetter(action: PendingActionEntity): Boolean {
        val nextRetry = action.retryCount + 1
        return if (nextRetry >= action.maxRetries) {
            db.pendingActionDao().updateActionStatus(action.id, "FAILED", nextRetry, "UNSUPPORTED_ACTION")
            true
        } else {
            db.pendingActionDao().updateActionStatus(action.id, "PENDING", nextRetry, "UNSUPPORTED_ACTION")
            false
        }
    }

    /** What one drain pass did. Returned so the caller can show it, never inferred from a log. */
    internal data class PendingDrainReport(
        val attempted: Int = 0,
        val succeeded: Int = 0,
        val retryScheduled: Int = 0,
        val abandoned: Int = 0,
        val unsupported: Int = 0,
        val remaining: Int = 0,
        /**
         * N11: how many actions are sitting dead-lettered, across all earlier drains too -- not just
         * the ones abandoned in this pass. `abandoned` alone would forget yesterday's losses when a
         * later drain found nothing to do, and the banner would fall silent while the rows remained.
         */
        val failedTotal: Int = 0
    ) {
        val didNothing: Boolean
            get() = attempted == 0 && unsupported == 0 && remaining == 0 && failedTotal == 0

        /** True when the user has lost queued work that only they can now act on. */
        val hasAbandonedWork: Boolean
            get() = failedTotal > 0
    }

    // ==================== AUDIT-W-CASHOUT: WORKER WALLET CASHOUT ====================

    /**
     * AUDIT-W-CASHOUT: the SECURED boundary for requesting a worker wallet cashout.
     *
     * Takes only the REQUESTED amount, destination and an idempotency key. It never accepts a
     * `workerId` — the actor is resolved internally from `FirebaseAuth.currentUser.uid`, so a
     * caller cannot withdraw from anyone else's wallet. All rules live in
     * [requestWorkerCashoutInternal] and the pure WorkerCashoutSecurityCore.
     */
    suspend fun requestWorkerCashout(
        amount: Double,
        destinationMomoNumber: String,
        idempotencyKey: String
    ): CashoutRequestResult {
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
        return requestWorkerCashoutInternal(amount, destinationMomoNumber, idempotencyKey, actorUid)
    }

    /**
     * Internal cashout boundary. [actorUid] is injected ONLY so tests can drive the real
     * authorization path with a chosen (or null) identity; production always resolves it from
     * `FirebaseAuth.currentUser.uid` in [requestWorkerCashout].
     */
    internal suspend fun requestWorkerCashoutInternal(
        amount: Double,
        destinationMomoNumber: String,
        idempotencyKey: String,
        actorUid: String?
    ): CashoutRequestResult {
        // 1. Authoritative identity. Fail closed when there is no valid authenticated uid.
        val uid = resolveAuthoritativeUid(actorUid)
            ?: return CashoutRequestResult.NotAuthenticated
        val key = idempotencyKey.trim()
        if (key.isEmpty() || key.any { it.isWhitespace() }) return CashoutRequestResult.InvalidAmount

        // Keep the completeness check, idempotency decision, balance check and writes in one
        // transaction. A concurrent retry sees and reuses the first committed request.
        return db.withTransaction {
            if (db.walletRecoveryDao().hasUnresolvedWalletRecovery(uid)) return@withTransaction CashoutRequestResult.NeedsReconciliation
            if (db.walletLedgerDao().countEntries(uid) > 500 || db.walletWithdrawalDao().countWithdrawals(uid) > 200) {
                return@withTransaction CashoutRequestResult.LocalHistoryUnavailable
            }
            val withdrawals = db.walletWithdrawalDao().getWithdrawalsForWorker(uid)
            if (withdrawals.any { it.amountMinor == null || WithdrawalStatus.fromValue(it.status) == null }) {
                return@withTransaction CashoutRequestResult.LocalHistoryUnavailable
            }
            if (withdrawals.count { WithdrawalStatus.fromValue(it.status) in ACTIVE_WITHDRAWAL_STATUSES } > 1) {
                return@withTransaction CashoutRequestResult.LocalHistoryUnavailable
            }
            // Duplicate legacy keys make a retry ambiguous even if one row happens to match.
            if (withdrawals.count { it.idempotencyKey == key } > 1) return@withTransaction CashoutRequestResult.LocalHistoryUnavailable
            val ledgerRows = db.walletLedgerDao().getEntriesForWorker(uid)
            if (ledgerRows.any { it.amountMinor == null }) return@withTransaction CashoutRequestResult.LocalHistoryUnavailable
            val entries = ledgerRows.map { WalletLedgerEntrySnapshot(it.entryType, it.amountMinor!!, it.withdrawalId) }
            val availableMinor = checkedAvailableBalanceMinor(entries) ?: return@withTransaction CashoutRequestResult.LocalHistoryUnavailable
            val existing = withdrawals.map { WithdrawalSnapshot(it.id, it.workerId, it.amountMinor!!, it.status, it.idempotencyKey) }
            when (val idem = evaluateCashoutIdempotency(existing, key)) {
                is CashoutIdempotencyOutcome.ReuseExisting -> {
                    val reused = withdrawals.first { it.id == idem.withdrawalId }
                    val retriedAmount = Money.toMinorUnits(amount)
                        ?: return@withTransaction CashoutRequestResult.InvalidAmount
                    if (retriedAmount <= 0L) return@withTransaction CashoutRequestResult.InvalidAmount
                    if (destinationMomoNumber.isBlank()) return@withTransaction CashoutRequestResult.DestinationNotSet
                    val retriedDestination = normalizeMomoDestination(destinationMomoNumber)
                        ?: return@withTransaction CashoutRequestResult.DestinationInvalid
                    if (reused.amountMinor != retriedAmount || reused.destinationMomoNumber != retriedDestination) {
                        return@withTransaction CashoutRequestResult.IdempotencyConflict
                    }
                    // Match the cancellation guard across all owners, not just this wallet's
                    // ledger. Otherwise a foreign or extra lifecycle row can go unnoticed.
                    if (WithdrawalStatus.fromValue(reused.status) in ACTIVE_WITHDRAWAL_STATUSES) {
                        val reserve = db.walletLedgerDao().getWithdrawalEntries(reused.id).singleOrNull()
                        if (reserve == null || reserve.id != "led_${reused.id}_reserve" ||
                            reserve.workerId != uid || reserve.entryType != LedgerEntryType.RESERVE.value ||
                            reserve.amountMinor != reused.amountMinor) {
                            return@withTransaction CashoutRequestResult.LocalHistoryUnavailable
                        }
                    }
                    return@withTransaction CashoutRequestResult.RequestRecorded(reused.id, reused.status)
                }
                is CashoutIdempotencyOutcome.ActiveWithdrawalExists -> {
                    val active = existing.first { WithdrawalStatus.fromValue(it.status) in ACTIVE_WITHDRAWAL_STATUSES }
                    return@withTransaction CashoutRequestResult.DuplicateActiveWithdrawal(active.id)
                }
                CashoutIdempotencyOutcome.Proceed -> Unit
            }
            val requestedMinor = Money.toMinorUnits(amount) ?: return@withTransaction CashoutRequestResult.InvalidAmount
            val validation = validateCashoutRequest(requestedMinor, destinationMomoNumber, availableMinor)
            val valid = validation as? CashoutRequestValidation.Valid
                ?: return@withTransaction when ((validation as CashoutRequestValidation.Invalid).reason) {
                    CashoutRejectReason.NOT_AUTHENTICATED -> CashoutRequestResult.NotAuthenticated
                    CashoutRejectReason.INVALID_AMOUNT -> CashoutRequestResult.InvalidAmount
                    CashoutRejectReason.AMOUNT_EXCEEDS_AVAILABLE -> CashoutRequestResult.AmountExceedsAvailable
                    CashoutRejectReason.DESTINATION_NOT_SET -> CashoutRequestResult.DestinationNotSet
                    CashoutRejectReason.DESTINATION_INVALID -> CashoutRequestResult.DestinationInvalid
                }

            // Random global row IDs avoid collisions between different workers using the same key.
            // The key itself remains stored and scoped to the worker for retries.
            val withdrawalId = "wd_" + java.util.UUID.randomUUID().toString()
            val now = System.currentTimeMillis()
            db.walletWithdrawalDao().insertWithdrawal(
                WalletWithdrawalEntity(
                    id = withdrawalId, workerId = uid, amountMinor = valid.normalizedAmountMinor,
                    destinationMomoNumber = valid.normalizedDestination, status = WithdrawalStatus.PENDING.value,
                    idempotencyKey = key, createdAt = now, updatedAt = now
                )
            )
            db.walletLedgerDao().insertEntry(
                WalletLedgerEntity(
                    id = "led_${withdrawalId}_reserve", workerId = uid, entryType = LedgerEntryType.RESERVE.value,
                    amountMinor = valid.normalizedAmountMinor, withdrawalId = withdrawalId,
                    description = "Reserved for withdrawal request", createdAt = now
                )
            )
            CashoutRequestResult.RequestRecorded(withdrawalId, WithdrawalStatus.PENDING.value)
        }
    }

    /**
     * AUDIT-W-CASHOUT: the SECURED boundary for CANCELLING a worker's own pending withdrawal.
     *
     * Only the withdrawal's owner may cancel, only while it is still PENDING, and the RESERVE is
     * released back to the ledger in the same transaction (funds are never destroyed). A worker
     * can never reach the terminal money-moving states through this path.
     */
    suspend fun cancelWorkerWithdrawal(withdrawalId: String): WithdrawalCancelResult {
        val actorUid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
        return cancelWorkerWithdrawalInternal(withdrawalId, actorUid)
    }

    internal suspend fun cancelWorkerWithdrawalInternal(
        withdrawalId: String,
        actorUid: String?
    ): WithdrawalCancelResult {
        val uid = resolveAuthoritativeUid(actorUid) ?: return WithdrawalCancelResult.NotAuthenticated
        return db.withTransaction {
            val withdrawal = db.walletWithdrawalDao().getWithdrawalById(withdrawalId)
                ?: return@withTransaction WithdrawalCancelResult.WithdrawalNotFound
            if (withdrawal.workerId != uid) return@withTransaction WithdrawalCancelResult.NotAuthorized
            if (db.walletRecoveryDao().hasUnresolvedWalletRecovery(uid)) return@withTransaction WithdrawalCancelResult.NeedsReconciliation
            val amountMinor = withdrawal.amountMinor ?: return@withTransaction WithdrawalCancelResult.NeedsReconciliation
            if (withdrawal.status != WithdrawalStatus.PENDING.value) return@withTransaction WithdrawalCancelResult.InvalidState

            // Reserve one slot for the RELEASE so the resulting ledger remains within the
            // bounded complete-history read. Check both before and after adding the release.
            if (db.walletLedgerDao().countEntries(uid) >= 500) return@withTransaction WithdrawalCancelResult.NeedsReconciliation
            val ledgerRows = db.walletLedgerDao().getEntriesForWorker(uid)
            if (ledgerRows.any { it.amountMinor == null }) return@withTransaction WithdrawalCancelResult.NeedsReconciliation
            val entries = ledgerRows.map { WalletLedgerEntrySnapshot(it.entryType, it.amountMinor!!, it.withdrawalId) }
            if (checkedAvailableBalanceMinor(entries) == null) return@withTransaction WithdrawalCancelResult.NeedsReconciliation

            // The lifecycle query is global: a foreign or duplicate entry is also ambiguous.
            val reserve = db.walletLedgerDao().getWithdrawalEntries(withdrawalId).singleOrNull()
            if (amountMinor <= 0L || reserve == null || reserve.amountMinor == null ||
                reserve.id != "led_${withdrawalId}_reserve" || reserve.workerId != uid ||
                reserve.entryType != LedgerEntryType.RESERVE.value || reserve.amountMinor != amountMinor) {
                return@withTransaction WithdrawalCancelResult.NeedsReconciliation
            }
            val release = WalletLedgerEntrySnapshot(LedgerEntryType.RELEASE.value, amountMinor, withdrawalId)
            if (checkedAvailableBalanceMinor(entries + release) == null) return@withTransaction WithdrawalCancelResult.NeedsReconciliation

            val now = System.currentTimeMillis()
            val updated = db.walletWithdrawalDao().transitionStatus(
                id = withdrawalId, fromStatus = WithdrawalStatus.PENDING.value,
                toStatus = WithdrawalStatus.CANCELLED.value, timestamp = now
            )
            // F-25.2: this used to `throw java.util.concurrent.CancellationException(...)` as a way
            // to roll the transaction back. `CancellationException` is how the coroutine machinery
            // unwinds a coroutine, so what actually left this function was a cancellation: the
            // caller's `runBlocking`/scope treated the cancel as its own cancellation rather than a
            // failed operation, and any `catch (e: Exception)` between here and the UI swallowed it
            // as one. The transaction still rolls back if we return early -- `withTransaction` only
            // commits a normal return -- so the outcome can simply be the result that already
            // exists for "the withdrawal moved under us".
            if (updated != 1) return@withTransaction WithdrawalCancelResult.InvalidState
            db.walletLedgerDao().insertEntry(WalletLedgerEntity(
                id = "led_${withdrawalId}_release", workerId = uid,
                entryType = LedgerEntryType.RELEASE.value, amountMinor = amountMinor,
                withdrawalId = withdrawalId, description = "Reservation released (withdrawal cancelled)",
                createdAt = now
            ))
            WithdrawalCancelResult.Success
        }
    }

    // ==================== R08-P2-02: SERVER-AUTHORITATIVE WALLET ====================

    /**
     * The server's wallet: balance, limits and the recent statement.
     *
     * This is a separate server aggregate and recent statement, not proof that legacy Room history
     * has been recovered or reconciled. Local quarantine remains in force.
     */
    suspend fun getServerWallet(): Result<ServerWalletSnapshot> = serverWallet.fetchWallet()

    /**
     * Server-reported available balance in MINOR units (1 UGX = 100), or null when unavailable
     * or not safely representable. It does not prove reconciliation of the local ledger.
     */
    suspend fun getServerAvailableBalanceMinor(): Long? =
        serverWallet.fetchWallet().getOrNull()?.availableUgx?.let { serverUgxToMinorOrNull(it) }

    /**
     * Request a cashout through the server.
     *
     * The amount, the velocity limits, the verified destination and the provider payout are all
     * decided server-side. Server cashouts are currently disabled pending payout safety review;
     * [requestId] alone does not prove concurrent provider calls are idempotent.
     * The local withdrawal row is mirrored on success so the UI can show the pending request offline.
     */
    suspend fun requestServerWalletCashout(
        amountUgx: Long,
        requestId: String
    ): Result<ServerCashoutResult> {
        val outcome = serverWallet.requestCashout(amountUgx, requestId)
        outcome.getOrNull()?.let { accepted ->
            try {
                val uid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
                val amountMinor = serverUgxToMinorOrNull(accepted.amountUgx)
                if (uid != null && amountMinor != null && !db.walletRecoveryDao().hasUnresolvedWalletRecovery(uid)) {
                    val now = System.currentTimeMillis()
                    db.walletWithdrawalDao().insertWithdrawal(
                        WalletWithdrawalEntity(
                            id = accepted.withdrawalId,
                            workerId = uid,
                            amountMinor = amountMinor,
                            destinationMomoNumber = "",
                            status = WithdrawalStatus.PENDING.value,
                            idempotencyKey = requestId,
                            createdAt = now,
                            updatedAt = now
                        )
                    )
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                // The mirror is only a local convenience; the server record is authoritative.
            }
        }
        return outcome
    }

    /** Cashout cancellation is disabled until provider outcomes can be reconciled safely. */
    suspend fun cancelServerWalletCashout(requestId: String): Result<Unit> =
        serverWallet.cancelCashout(requestId)

    /**
     * The refreshing refund lookup, and it is deliberately disabled.
     *
     * `getRefundStatus` is not a read: it calls `refreshRefundStatus`, which can settle escrow through
     * `applyRefundEffect`. A client polling it would be asking to settle. `ServerWalletService` refuses
     * and `IntegrationHygieneTest` pins that refusal -- do not "fix" it by letting this through.
     */
    suspend fun getServerRefundStatus(refundRef: String): Result<ServerRefundStatus> =
        serverWallet.fetchRefundStatus(refundRef)

    /** Read by job without provider calls or writes. Multiple records require manual review. */
    suspend fun readRefundStatusForJob(jobId: String): Result<ServerRefundStatus> =
        serverWallet.readJobRefundStatus(jobId)

    /** Local balance is unavailable, not zero, when identity is absent or reconciliation is needed. */
    suspend fun getAvailableWalletBalance(): Double? =
        getAvailableWalletBalanceMinor()?.let { Money.toMajorUnits(it) }

    suspend fun getAvailableWalletBalanceMinor(): Long? {
        val uid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid) ?: return null
        return getAvailableWalletBalanceMinorFor(uid)
    }

    internal suspend fun getAvailableWalletBalanceMinorFor(uid: String): Long? = db.withTransaction {
        if (db.walletRecoveryDao().hasUnresolvedWalletRecovery(uid) || db.walletLedgerDao().countEntries(uid) > 500) {
            null
        } else {
            val rows = db.walletLedgerDao().getEntriesForWorker(uid)
            if (rows.any { it.amountMinor == null }) null
            else checkedAvailableBalanceMinor(
                rows.map { WalletLedgerEntrySnapshot(it.entryType, it.amountMinor!!, it.withdrawalId) }
            )
        }
    }

    sealed class LocalWalletWithdrawals {
        data class Available(val rows: List<WalletWithdrawalEntity>) : LocalWalletWithdrawals()
        object NeedsReconciliation : LocalWalletWithdrawals()
        object NotAuthenticated : LocalWalletWithdrawals()
    }

    /** A quarantined wallet never exposes placeholder amounts as a usable local statement. */
    fun getWorkerWithdrawals(): Flow<LocalWalletWithdrawals> {
        val uid = resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)
            ?: return kotlinx.coroutines.flow.flowOf(LocalWalletWithdrawals.NotAuthenticated)
        return observeLocalWithdrawalsFor(uid)
    }

    internal fun observeLocalWithdrawalsFor(uid: String): Flow<LocalWalletWithdrawals> {
        return combine(db.walletRecoveryDao().observeUnresolvedWalletRecovery(uid),
            db.walletWithdrawalDao().observeWithdrawalsForWorker(uid)) { unresolved, rows ->
            if (unresolved || rows.any { it.amountMinor == null }) LocalWalletWithdrawals.NeedsReconciliation
            else LocalWalletWithdrawals.Available(rows)
        }
    }

    suspend fun updateReportStatus(reportId: String, status: String, adminNotes: String = "", resolvedBy: String = "") {
        db.reportDao().updateReportStatus(reportId, status, adminNotes, System.currentTimeMillis(), resolvedBy)
    }
}

// ==================== REG-002: GUARANTOR VERIFICATION FAILURES ====================

/**
 * REG-002: a guarantor submission could not be saved or filed. The message is always
 * user-presentable and never contains a guarantor name, phone number or National ID
 * number — those stay in the Room row and the private Storage objects.
 */
class GuarantorSubmissionException(message: String) : Exception(message)

private const val GUARANTOR_SIGN_IN_MESSAGE =
    "Please sign in before submitting your guarantors. Their identity details may only be filed against a real account."
private const val GUARANTOR_ACCOUNT_MESSAGE =
    "We could not find your account on this device. Refresh the app and try again."
private const val GUARANTOR_WORKER_MODE_MESSAGE =
    "Guarantor verification is only available on worker accounts."
private const val GUARANTOR_UPLOAD_MESSAGE =
    "A verification photo could not be uploaded. Check your connection and try again — your answers are still saved."
private const val GUARANTOR_SUBMIT_MESSAGE =
    "We could not submit your guarantors for review. Your answers are saved, so you can try again."
private const val GUARANTOR_STATUS_MESSAGE =
    "Could not reach the verification service. Your saved guarantors are still here."


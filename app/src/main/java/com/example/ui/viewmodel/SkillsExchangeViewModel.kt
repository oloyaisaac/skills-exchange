package com.example.ui.viewmodel

import com.example.data.remote.WorkerTrainingStatus
import com.example.data.remote.WorkerTrainingReviewStatus
import com.example.data.remote.WorkerTrainingServerState
import com.example.data.remote.TrainingAuthorityState
import com.example.data.remote.TrainingReviewRequestOutcome
import com.example.data.remote.TrainingReviewRequestResult
import android.app.Application
import android.util.Log
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.SpecialistSearch
import com.example.data.db.AppDatabase
import com.example.data.db.ChatMessageEntity
import com.example.data.db.DisputeEntity
import com.example.data.db.NotificationEntity
import com.example.data.db.DisputeReason
import com.example.data.db.DisputeStatus
import com.example.data.db.SosIncidentEntity
import com.example.data.db.JobPostEntity
import com.example.data.db.ServiceProviderEntity
import com.example.data.db.SkillEndorsementEntity
import com.example.data.db.UserProfileEntity
import com.example.data.remote.ServerRefundStatus
import com.example.data.remote.cancellationDisplayMessage
import com.example.data.remote.ReportHistoryItem
import com.example.data.remote.TradeLicensing
import com.example.data.remote.LicenceQueueRow
import com.example.data.remote.AccountDeletionOutcome
import com.example.data.remote.ConsentOutcome
import com.example.data.remote.MaterialAdvanceResult
import com.example.data.remote.ConsentVersions
import com.example.data.remote.ReportResolutionOutcome
import com.example.data.remote.ReportSubmissionOutcome
import com.example.data.remote.SosDispatchInfo
import com.example.data.remote.SosIncidentQueue
import com.example.data.remote.SosQueueReadWarning
import com.example.data.remote.AdminCapability
import com.example.data.remote.AccountDeletionRules
import com.example.data.remote.PhoneVerificationService
import com.example.data.remote.PhoneVerificationService.OtpResponse
import com.example.data.remote.PhoneVerificationService.VerificationResponse
import com.example.data.remote.DeletionStep
import com.example.data.remote.CollectionSettlementBus
import com.example.data.remote.FirebaseService
import com.example.data.remote.WorkerPerformanceCardState
import com.example.data.remote.PublicProviderDirectoryState
import com.example.data.remote.PublicProviderProfileState
import com.example.data.remote.PublicProviderProfileDraft
import com.example.data.remote.PublicProviderPhotoUploadState
import com.example.data.remote.PublicProviderInboxState
import com.example.data.remote.PublicProviderActionState
import com.example.data.remote.PublicProviderContactThreadState
import com.example.data.remote.PublicProviderServiceRequest
import com.example.data.remote.PublicProviderContactThread
import com.example.data.remote.PublicProviderContactMessage
import com.example.data.remote.MyPublicProviderProfileState
import com.example.data.remote.isFreshPublicOriginFix
import com.example.data.remote.DisputeAppealSnapshot
import com.example.data.remote.DisputePageCursor
import com.example.data.remote.PartyDisputeRecord
import com.example.data.remote.matchesSubmissionIdentity
import com.example.data.repository.DisputeAppealIntent
import com.example.data.repository.RoomDisputeAppealIntentStore
import com.example.data.remote.PaymentReceipt
import com.example.data.remote.PaymentReceiptCursor
import com.example.data.remote.WorkerAvailabilitySnapshot
import com.example.data.remote.IdentityLinkRules
import com.example.data.remote.IncidentSubmissionOutcome
import com.example.data.remote.ReviewModerationOutcome
import com.example.data.remote.ReviewReportOutcome
import com.example.data.remote.ReviewResponseOutcome
import com.example.data.remote.DataCorrectionOutcome
import com.example.data.remote.GeminiAudioTranscriptionService
import com.example.data.remote.GeminiMapsGroundingService
import com.example.data.remote.MapsGroundingResult
import com.example.data.remote.MoMoPaymentIntent
import com.example.data.remote.MoMoPaymentPhase
import com.example.data.remote.MoMoPaymentUiState
import com.example.data.remote.mapBackendStatusToPhase
import com.example.data.remote.safeMoMoStatusMessage
import com.example.data.remote.SkillsExchangeMessagingService
import com.example.data.remote.TranscribedVoiceJob
import com.example.data.repository.SkillsExchangeRepository
import com.example.util.OpportunityLinkMessage
import com.example.util.ActivationReasonLogic
import com.example.util.AdminDisputeDecisions
import com.example.util.AudioRecorderHelper
import com.example.util.AvailabilityBlockReason
import com.example.util.AvailabilityPublishing
import com.example.util.AvailabilityTick
import com.example.util.CrashSafeReporting
import com.example.util.CustomerMatchingState
import com.example.util.CustomerMatchingStateReader
import com.example.util.CurrencyRegion
import com.example.util.Money
import com.example.util.DeviceLocationResult
import com.example.util.DistanceUtil
import com.example.util.DistrictVocabulary
import com.example.util.GpsLocationRequestGate
import com.example.util.isValidGpsFix
import com.example.util.LocalIds
import com.example.util.LocationCapability
import com.example.util.LocationHelper
import com.example.util.LocationRequestHandle
import com.example.util.MobileTab
import com.example.util.OpportunityPresentation
import com.example.util.OpportunityState
import com.example.util.ProfileValidators
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.functions.FirebaseFunctionsException
import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.util.UUID

data class FilterState(
    val district: String = "Current Location",
    val category: String? = null,
    val urgency: String? = null,
    val searchQuery: String = ""
)

data class GpsLocationState(
    val isLocating: Boolean = false,
    val isPermissionGranted: Boolean = false,
    val isBannerDismissed: Boolean = false,
    // R10-P2-05: false until a real fix arrives — the old default claimed a position nobody had.
    val isUsingCurrentLocation: Boolean = false,
    val latitude: Double? = null,
    val longitude: Double? = null,
    /** Monotonic receipt time for the actual fix; prevents a long-lived in-memory point being relabeled current. */
    val locationFixElapsedRealtimeMillis: Long? = null,
    // Null means reverse geocoding did not identify a name; keep it distinct from a cached district.
    val detectedNeighborhood: String? = null,
    val accuracyMeters: Float = 12f,
    val errorMessage: String? = null
)

data class DisputeAppealUiState(
    val accountUid: String? = null,
    val isLoading: Boolean = true,
    val snapshot: DisputeAppealSnapshot? = null,
    val isSubmitting: Boolean = false,
    val submissionConfirmed: Boolean = false,
    val errorCode: String? = null
)

data class WorkerPrivilegeRefreshState(
    val ownerUid: String? = null,
    val isLoading: Boolean = false,
    val privileges: FirebaseService.WorkerPrivileges? = null
)

data class DisputeDiscoveryUiState(
    val accountUid: String? = null,
    val isLoading: Boolean = false,
    val isLoadingMore: Boolean = false,
    val records: List<PartyDisputeRecord> = emptyList(),
    val hasMore: Boolean = false,
    val nextCursor: DisputePageCursor? = null,
    val skippedMalformed: Int = 0,
    val errorCode: String? = null
)

data class PaymentReceiptHistoryUiState(
    val accountUid: String? = null,
    val isLoading: Boolean = false,
    val isLoadingMore: Boolean = false,
    val receipts: List<PaymentReceipt> = emptyList(),
    val hasMore: Boolean = false,
    val nextCursor: PaymentReceiptCursor? = null,
    val errorCode: String? = null
)

data class PaymentReceiptDetailUiState(
    val isLoading: Boolean = false,
    val receipt: PaymentReceipt? = null,
    val receiptId: String? = null,
    val errorCode: String? = null
)

/** Server-confirmed feedback for an owner's job-level worker-matching choice. */
data class DispatchConsentUiState(
    val isPending: Boolean = false,
    val recordedChoice: Boolean? = null,
    /** The callable response was not confirmed; refresh before treating the choice as recorded. */
    val confirmationUnknown: Boolean = false
)

class SkillsExchangeViewModel(application: Application) : AndroidViewModel(application) {

    private val appContext: Application = application

    private val db = AppDatabase.getDatabase(application)
    // REM-023/R01: ONE Firebase gateway per ViewModel. It is constructed before the repository and
    // injected into it, so authentication state has a single owner. A second instance used to be
    // created for the UI; each kept its own auth listener, which is how "who is signed in" could
    // disagree with itself. The gateway is no longer exposed to composables.
    private val firebaseService = FirebaseService(application)
    private val repository = SkillsExchangeRepository(db, firebaseService)
    private val appealIntentStore = RoomDisputeAppealIntentStore(db)
    private val sessionManager = com.example.data.local.SessionManager(application)

    // Remote services for Maps AI grounding, audio AI and SMS. Firebase is repository-owned.
    val geminiMapsService = GeminiMapsGroundingService()
    val geminiAudioService = GeminiAudioTranscriptionService()
    val audioRecorderHelper = AudioRecorderHelper(application)
    private val networkObserver = com.example.util.NetworkConnectivityObserver(application)
    private val networkIsConnected = MutableStateFlow(false)

    // State flows for remote features
    val firebaseUser: StateFlow<FirebaseUser?> = firebaseService.currentUserState

    /**
     * C2-2 Fix #1: UID-keyed authoritative current user. When Firebase reports a signed-in
     * UID, ONLY the Room row whose id matches that UID is exposed — never the newest row,
     * never `user_default_me`, never a placeholder. When Firebase has no signed-in user the
     * flow emits null (fail closed).
     *
     * C2-2 Fix #3 (F7): this is now the ONLY current-user source in the app. It is started
     * eagerly because security gates ([canAccessWorkerFeatures], [isWorkerApprovedAndActivated])
     * and user-owned writes read `.value` synchronously — with a subscription-gated flow a caller
     * that ran before the UI subscribed would have observed `null` and silently denied (or
     * silently skipped) a legitimate operation. The legacy newest-row
     * `repository.currentUser` flow is no longer consulted anywhere in this class.
     */
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val currentUserByUid: StateFlow<UserProfileEntity?> = firebaseUser
        .flatMapLatest { user ->
            repository.getCurrentUserByUid(user?.uid)
        }
        .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    /** Local study notes are UID-keyed; they never determine server completion. */
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val currentTraining: StateFlow<com.example.data.db.WorkerTrainingEntity?> = firebaseUser
        .flatMapLatest { user ->
            if (user == null) kotlinx.coroutines.flow.flowOf<com.example.data.db.WorkerTrainingEntity?>(null)
            else repository.getTrainingForUser(user.uid).catch { error ->
                if (error is kotlinx.coroutines.CancellationException) throw error
                android.util.Log.w(TAG, "Local study notes unavailable")
                emit(null)
            }
        }
        .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    val trainingAuthorityState = MutableStateFlow(TrainingAuthorityState())
    private var trainingReadGeneration = 0L

    /**
     * F-27.1: notifications for whoever is signed in, switching cleanly when that changes.
     *
     * The init block used to collect [currentUserByUid] and then collect this query *inside* that
     * collect. `currentUserByUid` is a StateFlow and never completes, so the outer block never
     * returned: every sign-in, sign-out or account switch started another live Room query and left
     * the previous one subscribed, because nothing cancels a child of a collect that will not
     * finish. All of them kept writing `notifications`; only the last was useful.
     *
     * `flatMapLatest` cancels the previous inner flow on each new user, which is the same shape the
     * three existing switches in this class already use.
     */
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val notificationsForCurrentUser: Flow<List<NotificationEntity>> = currentUserByUid
        .flatMapLatest { user ->
            val userId = user?.id
            // Explicit element type: `flowOf(emptyList())` alone infers List<Nothing>, which does
            // not unify with the DAO's Flow<List<NotificationEntity>>.
            if (userId == null) kotlinx.coroutines.flow.flowOf(emptyList<NotificationEntity>())
            else repository.getNotificationsForUser(userId)
        }

    /**
     * C2-2 Fix #3 (F7): the authenticated Firebase UID, or `null` when there is none — callers
     * MUST fail closed on `null`.
     *
     * Identity is `FirebaseAuth.currentUser.uid` only. The cached DataStore UID, the newest Room
     * row, `user_default_me`, an anonymous uid and any synthetic/"unknown"/"system" stand-in are
     * deliberately NOT accepted substitutes (see [resolveAuthoritativeUid]).
     */
    fun currentAuthenticatedUid(): String? =
        resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)

    /**
     * R05-P2-05: the result carries its own grounded/unverified flag, so the screen can label model
     * prose instead of rendering invented shops as real Google Maps places.
     */
    val mapsSearchResults = MutableStateFlow<MapsGroundingResult?>(null)
    val isMapsSearching = MutableStateFlow(false)

    val audioTranscribedJob = MutableStateFlow<TranscribedVoiceJob?>(null)
    // REM-051: surfaced when server-side transcription is unavailable; never replaced by canned text.
    val audioTranscriptionError = MutableStateFlow<String?>(null)

    /**
     * Why the last "post request" did nothing, or null when it succeeded.
     *
     * `addJobPost` fails closed and returns null when pricing inputs cannot be represented; the
     * sheet used to just not close, with no message, so the button appeared broken. The user must be
     * told their request was not posted rather than left guessing.
     */
    val quickRequestError = MutableStateFlow<String?>(null)
    val isAudioRecording = MutableStateFlow(false)
    val isAudioTranscribing = MutableStateFlow(false)

    // --- REG-003 / REG-004: worker backup contact & profile photo state ---
    val pendingProfilePhotoUri = MutableStateFlow<Uri?>(null)
    val isUploadingProfilePhoto = MutableStateFlow(false)
    val profilePhotoError = MutableStateFlow<String?>(null)
    val backupContactError = MutableStateFlow<String?>(null)
    val profileSettingsSuccess = MutableStateFlow<String?>(null)
    val dataCorrectionState = MutableStateFlow<DataCorrectionUiState>(DataCorrectionUiState.Idle)
    private var dataCorrectionGeneration = 0L

    val filterState = MutableStateFlow(FilterState())
    val gpsLocationState = MutableStateFlow(GpsLocationState())

    /** Live public-directory projection; never substituted with the Room cache on failure. */
    val publicProviderDirectoryState = MutableStateFlow<PublicProviderDirectoryState>(PublicProviderDirectoryState.NotLoaded)
    val publicProviderProfileState = MutableStateFlow<PublicProviderProfileState>(PublicProviderProfileState.NotLoaded)
    val myPublicProviderProfileState = MutableStateFlow<MyPublicProviderProfileState>(MyPublicProviderProfileState.Idle)
    val publicProviderPhotoUploadState = MutableStateFlow(PublicProviderPhotoUploadState())
    val publicProviderInboxState = MutableStateFlow(PublicProviderInboxState())
    val publicProviderRequestActionState = MutableStateFlow(PublicProviderActionState())
    val publicProviderContactActionState = MutableStateFlow(PublicProviderActionState())
    val publicProviderContactThreadState = MutableStateFlow(PublicProviderContactThreadState())
    private var publicProviderInboxGeneration = 0L
    private var publicProviderContactGeneration = 0L
    private var publicProviderContactMessagesJob: kotlinx.coroutines.Job? = null
    val reviewReportState = MutableStateFlow<ReviewReportUiState>(ReviewReportUiState.Idle)
    private var reviewReportGeneration = 0L
    val reviewResponseState = MutableStateFlow<ReviewResponseUiState>(ReviewResponseUiState.Idle)
    private var reviewResponseGeneration = 0L
    private val publicDirectoryMutex = Mutex()
    private var publicDirectoryGeneration = 0L
    private var publicProfileGeneration = 0L
    private var myPublicProviderProfileGeneration = 0L
    private var publicProviderPhotoUploadGeneration = 0L

    // The request token is captured by each platform callback. The gate serializes begin/finish so
    // a superseded result cannot pass an identity check and then race a newer state update.
    private val gpsLocationRequestGate = GpsLocationRequestGate()
    private var activeGpsLocationRequestHandle: LocationRequestHandle? = null

    val userRoleMode = MutableStateFlow("Hire a Neighbor") // "Hire a Neighbor" vs "Offer Skills"
    // REM-003: was a String whose valid values lived in a trailing comment. See [MobileTab].
    val activeMobileTab = MutableStateFlow<MobileTab>(MobileTab.default)
    val themeMode = MutableStateFlow("LIGHT") // "LIGHT", "DARK", "SYSTEM"
    val isNavigationDrawerOpen = MutableStateFlow(false)
    val isWorkerOnline = MutableStateFlow(true)
    /** Server-owned finite pause shown separately from the worker's durable availability consent. */
    val workerUnavailableUntil = MutableStateFlow<Long?>(null)
    val isAvailabilityActionPending = MutableStateFlow(false)

    // Progressive Authentication & Gated Credential state
    val isAuthenticated = MutableStateFlow(false)
    val currentUserPhone = MutableStateFlow<String?>(null)
    val isAuthModalOpen = MutableStateFlow(false)
    val authPendingAction = MutableStateFlow<String?>(null)
    val isOnboardingCompleted = MutableStateFlow(false)
    val isSessionRestored = MutableStateFlow(false)

    // UgaText OTP authentication state
    private val phoneVerificationService = PhoneVerificationService()
    var otpRequestId: String? = null
    private var phoneNumberFromUi by mutableStateOf("")

    val selectedProvider = MutableStateFlow<ServiceProviderEntity?>(null)
    val selectedJob = MutableStateFlow<JobPostEntity?>(null)

    val isQuickRequestOpen = MutableStateFlow(false)
    val isFilterDrawerOpen = MutableStateFlow(false)
    val isSearchModalOpen = MutableStateFlow(false)
    val isNotificationDrawerOpen = MutableStateFlow(false)
    // Pending and failed actions are independently visible; failed work must never look synced.
    val pendingActions = MutableStateFlow<List<com.example.data.db.PendingActionEntity>>(emptyList())

    /** R13-P2-01: how much work is still queued, so the banner can say so. */
    val pendingActionCount = MutableStateFlow(0)
    val logoutBlockedReason = MutableStateFlow<String?>(null)

    /**
     * The outcome of the last drain pass; the UI shows the count, tests read the detail.
     * `internal`, because [SkillsExchangeRepository.PendingDrainReport] is internal to the data layer
     * and a public property cannot expose a narrower type.
     */
    internal val lastDrainReport =
        MutableStateFlow(com.example.data.repository.SkillsExchangeRepository.PendingDrainReport())

    /** N11: failed actions are retained locally, but their automatic retry budget is exhausted. */
    val failedActionCount = MutableStateFlow(0)

    /** Retained failed actions, shown with their safe failure code and supported recovery actions. */
    val failedActions = MutableStateFlow<List<com.example.data.db.PendingActionEntity>>(emptyList())

    /**
     * STEP 0 (offline queue data-loss fix): single-flight guard for [flushPendingActions].
     * Reconnect events must never run overlapping flushes against the same Room queue.
     * `tryLock` semantics are used at the call site so a second trigger is skipped,
     * never queued behind an in-flight flush.
     */
    private val flushMutex = Mutex()
    private val workerPrivilegeRefreshMutex = Mutex()

    /** Server-read worker decisions for the current account; never inferred from Room alone. */
    val workerPrivilegeRefreshState = MutableStateFlow(WorkerPrivilegeRefreshState())

    // C2-2 Fix #3 (F7): the legacy `currentUser` StateFlow (newest Room row) has been REMOVED.
    // "Most recently updated profile row" is device state, not an identity: on a device that ever
    // held another account it fed the WRONG profile to the worker gate, the drawer, the SOS payload
    // and every user-owned write. `SkillsExchangeRepository.currentUser` (and the DAO's newest-row
    // query) remain only as documented, non-authoritative legacy for the un-migrated F5 chat-sender
    // path — nothing in this class or in the UI reads them any more.

    val isWorkerApprovedAndActivated: StateFlow<Boolean> = combine(
        isAuthenticated,
        currentUserByUid,
        workerPrivilegeRefreshState
    ) { authenticated, user, readState ->
        val privileges = readState.privileges?.takeIf {
            !readState.isLoading && readState.ownerUid == user?.id
        }
        user != null && privileges != null &&
            isWorkerAuthorized(authenticated, resolveWorkerPrivileges(user, privileges))
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), false) // no fresh server snapshot, no worker grant

    /**
     * DISP-001: The signed-in user's own disputes (as reporter or reported party).
     *
     * Backs the Trust, Safety & Emergency SOS destination, which previously had no data
     * source at all and could only open the escrow sheet of an unrelated job.
     */
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val myDisputes: StateFlow<List<DisputeEntity>> = currentUserByUid
        .flatMapLatest { user ->
            if (user == null) flowOf(emptyList()) else repository.getDisputesForUser(user.id)
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    /** The worker's own KYC submission, used by the identity-verification destination. */
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val myWorkerKyc: StateFlow<com.example.data.db.WorkerKycEntity?> = currentUserByUid
        .flatMapLatest { user ->
            if (user == null) flowOf(null) else repository.getWorkerKyc(user.id)
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    fun refreshPushRegistration() {
        com.example.data.remote.PushTokenRegistrar.registerCurrentToken(viewModelScope,
            com.example.util.SystemNotificationHelper.hasNotificationPermission(appContext))
    }

    /** Register a device address; private account messages never use client-subscribable topics. */
    private fun syncPushTopic(uid: String?) {
        if (uid == null) return
        try {
            // Migration cleanup only. The server never publishes private payloads to this topic.
            com.google.firebase.messaging.FirebaseMessaging.getInstance().unsubscribeFromTopic("user_$uid")
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (_: Exception) { /* Registration below can still report its own failure. */ }
        com.example.data.remote.PushTokenRegistrar.registerCurrentToken(viewModelScope, com.example.util.SystemNotificationHelper.hasNotificationPermission(appContext))
        // AUTH-002: and keep a local copy so `restoreSession` can show the device's own address
        // before the network answers. This used to live only in an uncalled `onFcmTokenRefreshed`,
        // so nothing ever wrote it while a live read at the top of this class waited for it.
        com.example.data.remote.SkillsExchangeMessagingService.getToken { token ->
            if (token != null) {
                viewModelScope.launch { sessionManager.saveFcmToken(token) }
            }
        }
    }

    init {
        viewModelScope.launch {
            try {
                firebaseService.currentUserState.collect { user -> syncPushTopic(user?.uid) }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.e(TAG, "Push-topic collector stopped", error)
            }
        }
        viewModelScope.launch {
            try {
                firebaseUser.map { it?.uid }.distinctUntilChanged().collect { uid ->
                    if (workerPrivilegeRefreshState.value.ownerUid != uid) {
                        // A server observation is account-scoped. Never carry it across a Firebase
                        // sign-out or a direct account switch, even if Room still has both rows.
                        workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState(ownerUid = uid)
                    }
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.e(TAG, "Worker privilege account-scope collector stopped", error)
            }
        }
        viewModelScope.launch {
            var hasObservedUid = false
            var lastUid: String? = null
            try {
                firebaseUser.map { it?.uid }.distinctUntilChanged().collect { uid ->
                    if (hasObservedUid && lastUid == uid) return@collect
                    hasObservedUid = true
                    lastUid = uid
                    publicDirectoryGeneration++
                    publicProfileGeneration++
                    myPublicProviderProfileGeneration++
                    publicProviderPhotoUploadGeneration++
                    publicProviderPhotoUploadState.value = PublicProviderPhotoUploadState()
                    publicProviderInboxGeneration++
                    publicProviderContactGeneration++
                    publicProviderContactMessagesJob?.cancel()
                    publicProviderInboxState.value = PublicProviderInboxState()
                    publicProviderRequestActionState.value = PublicProviderActionState()
                    publicProviderContactActionState.value = PublicProviderActionState()
                    publicProviderContactThreadState.value = PublicProviderContactThreadState()
                    publicProviderDirectoryState.value = if (uid == null) {
                        PublicProviderDirectoryState.SignInRequired
                    } else {
                        PublicProviderDirectoryState.NotLoaded
                    }
                    publicProviderProfileState.value = PublicProviderProfileState.NotLoaded
                    myPublicProviderProfileState.value = MyPublicProviderProfileState.Idle
                    reviewReportGeneration++
                    reviewReportState.value = ReviewReportUiState.Idle
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.e(TAG, "Public provider state account-scope collector stopped", error)
            }
        }
        viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            // A persisted picker grant may outlive a quick-request form that died before its photo
            // references were committed. On restart, release only grants without a durable Room row.
            try {
                repository.cleanupOrphanedJobPhotoPermissions()
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.w(TAG, "Orphaned picker-grant cleanup failed", error)
            }
            // AUTH-002: Restore session from DataStore
            restoreSession()
            // C2-2 Fix #2 (F2): sync the initial mode from the AUTHENTICATED identity only —
            // Firebase UID → exact Room row. Re-deriving it from the newest Room row would undo
            // the UID-keyed restore performed above.
            repository.getCurrentUserByUid(firebaseService.getCurrentUser()?.uid).first()
                ?.let { profile ->
                    userRoleMode.value =
                        if (profile.currentActiveMode == "WORKER") "Offer Skills" else "Hire a Neighbor"
                }
        }
        // R04: the startup collectors are long-lived and best-effort. An uncaught exception inside
        // one of them crashes the screen and, in tests, leaks into the next test as
        // `UncaughtExceptionsBeforeTest` — which is the intermittent failure CI was seeing. Each
        // collector now logs and stops instead of throwing; cancellation still propagates.
        viewModelScope.launch {
            try {
                repository.getPendingActions().collect { actions ->
                    pendingActions.value = actions
                    // The list is bounded for rendering, so use the DAO's exact count for the banner.
                    pendingActionCount.value = repository.getPendingActionsCount()
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.e(TAG, "Pending-action collector stopped", error)
            }
        }
        viewModelScope.launch {
            try {
                repository.getFailedActions().collect { failed ->
                    failedActions.value = failed
                    failedActionCount.value = repository.getFailedActionsCount()
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.e(TAG, "Failed-action collector stopped", error)
            }
        }
        viewModelScope.launch {
            try {
                networkObserver.observe().collect { isConnected ->
                    networkIsConnected.value = isConnected
                    if (isConnected && firebaseUser.value != null) {
                        flushPendingActions()
                    }
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.e(TAG, "Connectivity collector stopped", error)
            }
        }
        viewModelScope.launch {
            try {
                firebaseUser.filterNotNull().distinctUntilChanged().collect {
                    // Login can happen after the initial connectivity event. Reconcile even when the
                    // pending-action list is empty so an unqueued local job is adopted by its marker.
                    if (networkIsConnected.value) flushPendingActions()
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.e(TAG, "Authenticated recovery collector stopped", error)
            }
        }
    }

    private suspend fun restoreSession() {
        try {
            val authenticated = sessionManager.getIsAuthenticated()
            val onboardingDone = sessionManager.getIsOnboardingCompleted()
            if (authenticated) {
                val phone = sessionManager.getUserPhone()
                val cachedUserId = sessionManager.getUserId()
                val sessionTimestamp = sessionManager.getSessionTimestamp()
                val savedDeviceId = sessionManager.getDeviceId()
                val currentDeviceId = sessionManager.getDeviceId(appContext)

                // AUTH-008: Validate session expiration (7 days)
                val sessionAge = System.currentTimeMillis() - sessionTimestamp
                if (sessionAge > 7 * 24 * 60 * 60 * 1000L) {
                    sessionManager.clearSession()
                    isAuthenticated.value = false
                    authState.value = AuthState.SignedOut
                    isOnboardingCompleted.value = onboardingDone
                    isSessionRestored.value = true
                    return
                }

                // AUTH-008: Validate device ID
                if (savedDeviceId != null && savedDeviceId != currentDeviceId) {
                    sessionManager.clearSession()
                    isAuthenticated.value = false
                    authState.value = AuthState.SignedOut
                    isOnboardingCompleted.value = onboardingDone
                    isSessionRestored.value = true
                    return
                }

                // C2-2 Fix #2 (F2): the cached DataStore identity is NEVER trusted on its own.
                // FirebaseAuth is the authority: the cached UID must MATCH the signed-in Firebase
                // UID, and when Firebase has no authenticated user the cached session is discarded
                // instead of being resurrected from stale device state.
                val identity = decideRestoreIdentity(
                    cachedUid = cachedUserId,
                    firebaseUid = firebaseService.getCurrentUser()?.uid
                )
                val authoritativeUid = (identity as? RestoreIdentity.Authoritative)?.uid
                if (authoritativeUid == null) {
                    // No trustworthy Firebase identity: fail closed to signed-out/guest. A cached
                    // session alone is never enough to resurrect an authenticated session, and no
                    // placeholder, anonymous, "unknown" or synthetic id may stand in for it.
                    sessionManager.clearSession()
                    isAuthenticated.value = false
                    currentUserPhone.value = null
                    authState.value = AuthState.SignedOut
                    isOnboardingCompleted.value = onboardingDone
                    isSessionRestored.value = true
                    return
                }
                val cachedIdentityTrusted =
                    (identity as RestoreIdentity.Authoritative).cachedUidTrusted
                if (!cachedIdentityTrusted) {
                    // Stale cached UID (missing, blank, placeholder, or a DIFFERENT account than the
                    // one Firebase now reports): invalidate it before anything can read it, then
                    // rebuild strictly from the authenticated Firebase UID below.
                    sessionManager.clearSession()
                }

                // AUTH-009: Restore user profile and role mode — via the C2-2 Fix #1 UID-keyed
                // resolution only. The exact Room row whose id equals the authenticated Firebase UID
                // is the sole candidate; the newest row, a foreign row and the demo placeholder can
                // never satisfy it, so a missing row fails closed instead of borrowing another
                // account's identity.
                val restoredProfile = resolveRestoredProfile(
                    authenticatedUid = authoritativeUid,
                    row = repository.getCurrentUserByUid(authoritativeUid).first()
                )
                    // AUTH-006: legitimate UID-keyed recovery from the durable identity record.
                    ?: resolveRestoredProfile(
                        authenticatedUid = authoritativeUid,
                        row = repository.fetchUserIdentityFromServer(authoritativeUid)
                    )?.also { repository.saveUserProfile(it) }
                    // Nothing exists for THIS uid anywhere: start the identity fail-closed, keyed by
                    // the Firebase UID. Cached descriptive fields are reused only when they belong to
                    // this same account (matching cached UID); a stale cache belongs to somebody else
                    // and is dropped rather than attributed to the new identity.
                    ?: resolveAuthenticatedProfile(
                        authenticatedUid = authoritativeUid,
                        existing = null,
                        phone = if (cachedIdentityTrusted) phone.orEmpty() else "",
                        fullName = if (cachedIdentityTrusted) sessionManager.getUserName().orEmpty() else "",
                        district = if (cachedIdentityTrusted) sessionManager.getUserDistrict().orEmpty() else "",
                        initialRole = if (cachedIdentityTrusted) {
                            sessionManager.getUserRole()
                                ?: if (userRoleMode.value == "Offer Skills") "WORKER" else "CLIENT"
                        } else "CLIENT"
                    ).also { repository.saveUserProfile(it) }

                // N6: apply the admin's decisions from the server onto this worker's own row.
                //
                // Without this, an approved worker was still refused the dashboard: `isWorkerAuthorized`
                // requires `workerKycStatus == "APPROVED"` and `isWorkerActivated == true`, and nothing
                // in the app ever wrote either. Both grants already existed server-side and were
                // already written by admin callables; nothing read them back.
                //
                // Every privilege is replaced by the current server observation. A revoked KYC
                // approval or activation must clear cached Room grants; an unread/offline result is
                // unknown, not permission. Training follows the same fail-closed rule.
                val workerRow = refreshWorkerPrivilegesFor(authoritativeUid, restoredProfile) ?: return

                // C2-2 Fix #2 (F2): the restore is only "signed in" with the Firebase UID as the
                // identity; the values below all come from the UID-keyed profile.
                isAuthenticated.value = true
                // The phone exposed to the progressive-auth gates comes from the UID-keyed profile,
                // never from a cached value that may belong to another account.
                currentUserPhone.value = workerRow.phoneNumber.takeIf { it.isNotBlank() }
                authState.value = AuthState.SignedIn
                userRoleMode.value =
                    if (workerRow.currentActiveMode == "WORKER") "Offer Skills" else "Hire a Neighbor"
                // Restore the local choice first, then reconcile the authoritative server pause.
                // The pause marker is durable on the provider row, so a process restart must not
                // restart GPS publishing before `getWorkerAvailability` has had a chance to restore it.
                isWorkerOnline.value = sessionManager.getWorkerOnline()
                val cachedPauseUntil = sessionManager.getWorkerUnavailableUntil()
                setWorkerTemporaryPause(cachedPauseUntil, System.currentTimeMillis())
                val availabilitySnapshot = firebaseService.getMyAvailability().getOrNull()
                if (availabilitySnapshot != null) {
                    applyWorkerAvailabilitySnapshot(availabilitySnapshot)
                } else {
                    availabilityBlockedReason.value = "SERVER_UNAVAILABLE"
                    if (isWorkerOnline.value) startAvailabilityPublisher() else stopAvailabilityPublisher()
                }

                if (!cachedIdentityTrusted) {
                    // The cached identity was stale: rewrite it with the AUTHORITATIVE Firebase UID
                    // (and the UID-keyed profile) so the old value cannot survive a restore. When the
                    // cache already matched, the stored session is left untouched — its 7-day
                    // AUTH-008 expiry is deliberately NOT extended by a mere relaunch.
                    sessionManager.saveSession(
                        isAuthenticated = true,
                        phone = restoredProfile.phoneNumber,
                        userId = authoritativeUid,
                        name = restoredProfile.fullName,
                        district = restoredProfile.district,
                        deviceId = currentDeviceId,
                        role = restoredProfile.currentActiveMode
                    )
                }

                // Restore FCM token if available.
                // NOTE: must be a terminating read. Collecting sessionManager.fcmToken here used to
                // suspend restoreSession() forever (DataStore flows never complete), so
                // isSessionRestored was never set to true and the app hung on the loading spinner
                // after every relaunch of an authenticated session.
                val restoredFcmToken = sessionManager.fcmToken.first()
                if (restoredFcmToken != null) fcmToken.value = restoredFcmToken
                isOnboardingCompleted.value = true
                sessionManager.setOnboardingCompleted(true)
            } else {
                isOnboardingCompleted.value = onboardingDone
                // C1: no local session, but Firebase may still hold a signed-in user
                // (Room wiped / app data cleared while the Firebase token survived).
                // Recover explicitly instead of stranding the user on onboarding.
                // NOTE: a bare `return` here is safe — the surrounding finally block
                // still sets isSessionRestored = true, so MainActivity leaves the
                // loading spinner.
                val firebaseUid = firebaseService.getCurrentUser()?.uid
                if (firebaseUid.isNullOrBlank()) return
                var recovered = repository.getUserProfile(firebaseUid).first()
                    ?.takeIf { it.id != DEMO_PROFILE_ID }
                if (recovered == null) {
                    recovered = repository.fetchUserIdentityFromServer(firebaseUid)
                        ?.takeIf { it.id != DEMO_PROFILE_ID }
                    if (recovered != null) {
                        repository.saveUserProfile(recovered)
                    }
                }
                val completedProfile = recovered
                if (completedProfile?.isOnboardingCompleted == true) {
                    // This Firebase-session recovery path has no cached SessionManager identity, but
                    // Room may still contain old admin grants. Revalidate them exactly as in the
                    // ordinary restore path before persisting a new session.
                    val refreshedProfile = refreshWorkerPrivilegesFor(firebaseUid, completedProfile) ?: return
                    val deviceId = sessionManager.getDeviceId(appContext)
                    sessionManager.saveSession(
                        isAuthenticated = true,
                        phone = refreshedProfile.phoneNumber,
                        userId = refreshedProfile.id,
                        name = refreshedProfile.fullName,
                        district = refreshedProfile.district,
                        deviceId = deviceId,
                        role = refreshedProfile.currentActiveMode
                    )
                    sessionManager.setOnboardingCompleted(true)
                    isAuthenticated.value = true
                    currentUserPhone.value = refreshedProfile.phoneNumber
                    authState.value = AuthState.SignedIn
                    userRoleMode.value =
                        if (refreshedProfile.currentActiveMode == "WORKER") "Offer Skills" else "Hire a Neighbor"
                    isOnboardingCompleted.value = true
                }
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // Session restoration failed, user needs to re-authenticate
            sessionManager.clearSession()
            isAuthenticated.value = false
            authState.value = AuthState.SignedOut
            isOnboardingCompleted.value = false
        } finally {
            isSessionRestored.value = true
        }
    }

    /**
     * Read authoritative worker gates for one Firebase UID. Room is updated only from this result;
     * a failed server read clears cached grants and remains explicitly unavailable for the UI.
     */
    private suspend fun refreshWorkerPrivilegesFor(
        uid: String,
        row: UserProfileEntity
    ): UserProfileEntity? = workerPrivilegeRefreshMutex.withLock {
        if (uid.isBlank() || uid == DEMO_PROFILE_ID || row.id != uid || currentAuthenticatedUid() != uid) {
            return@withLock null
        }
        workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState(ownerUid = uid, isLoading = true)
        val privileges = try {
            repository.fetchWorkerPrivilegesFromServer(uid)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            Log.w(TAG, "Worker privileges could not be read from the server", error)
            FirebaseService.WorkerPrivileges.NONE
        }
        if (currentAuthenticatedUid() != uid) {
            if (workerPrivilegeRefreshState.value.ownerUid == uid) {
                workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState()
            }
            return@withLock null
        }

        var effectivePrivileges = privileges
        var refreshed = resolveWorkerPrivileges(row, privileges)
        try {
            if (refreshed != row) repository.saveUserProfile(refreshed)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            // The cached row could not be reconciled. Do not let its old approval keep the UI gate
            // open; the backend remains authoritative and this read is surfaced as unavailable.
            Log.w(TAG, "Worker privilege cache could not be refreshed", error)
            effectivePrivileges = FirebaseService.WorkerPrivileges.NONE
            refreshed = resolveWorkerPrivileges(row, effectivePrivileges)
        }
        if (currentAuthenticatedUid() != uid) {
            // Do not let a slow Room write from the previous account overwrite a newer account's
            // in-flight or completed server observation.
            if (workerPrivilegeRefreshState.value.ownerUid == uid) {
                workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState(ownerUid = currentAuthenticatedUid())
            }
            return@withLock null
        }
        workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState(
            ownerUid = uid,
            isLoading = false,
            privileges = effectivePrivileges
        )
        refreshed
    }

    /** Called by the worker status screen and account-scoped route when no fresh read is held. */
    fun ensureWorkerPrivilegesLoaded() {
        val uid = currentAuthenticatedUid() ?: return
        val state = workerPrivilegeRefreshState.value
        if (state.ownerUid == uid && (state.isLoading || state.privileges != null)) return
        refreshWorkerPrivileges()
    }

    /** Force a fresh server-only KYC, activation and training read; never trust a Room-only grant. */
    fun refreshWorkerPrivileges() {
        val uid = currentAuthenticatedUid()
        if (uid.isNullOrBlank()) {
            workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState()
            return
        }
        if (workerPrivilegeRefreshState.value.let { it.ownerUid == uid && it.isLoading }) return
        val row = currentUserByUid.value?.takeIf { it.id == uid && it.id != DEMO_PROFILE_ID }
        if (row == null) {
            // Profile loading can finish after the auth UID is already available. Keep the state as
            // "not observed" so the screen's UID/profile-keyed effect retries once the row arrives.
            workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState(ownerUid = uid)
            return
        }
        workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState(ownerUid = uid, isLoading = true)
        viewModelScope.launch {
            refreshWorkerPrivilegesFor(uid, row)
        }
    }

    /**
     * ROLE-001 / AUTH-007: Switches the active account mode.
     *
     * The worker-mode gate is enforced HERE (at the ViewModel boundary), not only inside
     * [toggleUserRoleMode]. Previously any direct caller of this public function could pass
     * "Offer Skills" and bypass the KYC/activation check entirely.
     */
    fun setUserRoleMode(mode: String) {
        if (mode == "Offer Skills" && !canAccessWorkerFeatures()) {
            authError.value = "Worker verification and activation required to switch to worker mode."
            return
        }
        userRoleMode.value = mode
        viewModelScope.launch {
            // C2-2 Fix #3 (F7): the mode switch is written to the AUTHENTICATED UID's exact row.
            // The previous `repository.currentUser.first()` wrote it to whichever Room row happened
            // to be newest — i.e. potentially to a different account's profile on this device.
            val user = currentUserByUid.value ?: return@launch
            val dbMode = if (mode == "Offer Skills") "WORKER" else "CLIENT"
            repository.switchActiveMode(user.id, dbMode)
        }
    }

    // AUTH-007 / SEC-009 / G1 / G3 / H1 / H8: Strict multi-layer permission enforcement for worker dashboard & actions.
    // Worker dashboard and capabilities require:
    // 1. Authenticated session
    // 2. Worker account registration (initialRole == "WORKER")
    // 3. KYC verification status explicitly APPROVED by admin
    // 4. Worker training completed
    // 5. Worker activated by administrator
    fun canAccessWorkerFeatures(): Boolean {
        // UID-keyed Room data is not enough: a cached grant can outlive a review rejection or
        // suspension. Only the current Firebase UID's latest server refresh can satisfy the gate.
        val user = currentUserByUid.value ?: return false
        val readState = workerPrivilegeRefreshState.value
        val privileges = readState.privileges?.takeIf {
            !readState.isLoading && readState.ownerUid == user.id
        } ?: return false
        return isWorkerAuthorized(isAuthenticated.value, resolveWorkerPrivileges(user, privileges))
    }

    fun toggleUserRoleMode() {
        val newMode = if (userRoleMode.value == "Hire a Neighbor") "Offer Skills" else "Hire a Neighbor"
        if (newMode == "Offer Skills" && !canAccessWorkerFeatures()) {
            authError.value = "Worker verification and activation required to switch to worker mode."
            return
        }
        setUserRoleMode(newMode)
    }

    val providers: StateFlow<List<ServiceProviderEntity>> = combine(
        repository.providers,
        filterState
    ) { allProviders, filter ->
        allProviders.filter { provider ->
            // This transform narrows by taxonomy category and text only. Distance, rate, verification,
            // availability, rating and completion do not come from current public evidence here. The
            // upstream Room DAO still has a legacy cached-KYC gate; card UI deliberately does not treat
            // that mirror as proof. Do not use the other cached columns to hide or rank providers.
            val matchQuery = SpecialistSearch.matches(provider, filter.searchQuery)
            val matchCategory = filter.category == null ||
                provider.category.equals(filter.category, ignoreCase = true)
            matchCategory && matchQuery
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val jobs: StateFlow<List<JobPostEntity>> = combine(
        repository.jobs,
        filterState
    ) { allJobs, filter ->
        allJobs.filter { job ->
            val matchCategory = filter.category == null || job.category.equals(filter.category, ignoreCase = true)
            val matchQuery = filter.searchQuery.isBlank() ||
                    job.title.contains(filter.searchQuery, ignoreCase = true) ||
                    job.description.contains(filter.searchQuery, ignoreCase = true)

            matchCategory && matchQuery
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    fun getChatHistory(jobId: String): Flow<com.example.data.remote.ChatHistoryRead<com.example.data.remote.ChatHistoryItem<ChatMessageEntity>>> =
        repository.getRealtimeChatHistory(jobId).catch { error ->
            if (error is kotlinx.coroutines.CancellationException) throw error
            emit(com.example.data.remote.ChatHistoryRead(failed = true))
        }

    suspend fun loadOlderChatHistory(jobId: String, before: com.example.data.remote.ChatHistoryCursor?) =
        repository.loadOlderChatHistory(jobId, before)

    fun getEndorsementsForProvider(providerId: String): Flow<List<SkillEndorsementEntity>> {
        return repository.getEndorsements(providerId)
    }

    fun setSearchQuery(query: String) {
        filterState.update { it.copy(searchQuery = query) }
    }

    fun setCategory(category: String?) {
        filterState.update { it.copy(category = category) }
    }

    fun setDistrict(district: String) {
        CurrencyRegion.currentRegion = CurrencyRegion.fromDistrictOrCountry(district)
        filterState.update { it.copy(district = district) }
    }

    /**
     * Expose the caller's origin only while a genuinely acquired monotonic-clock fix is fresh.
     * The server uses it transiently for rounded distance and never stores it.
     */
    fun currentPublicDistanceOrigin(): Pair<Double, Double>? {
        val gps = gpsLocationState.value
        val nowElapsed = android.os.SystemClock.elapsedRealtime()
        if (!isFreshPublicOriginFix(gps.isUsingCurrentLocation, gps.locationFixElapsedRealtimeMillis, nowElapsed)) return null
        val latitude = gps.latitude ?: return null
        val longitude = gps.longitude ?: return null
        return latitude to longitude
    }

    /** Load the first bounded page from the authenticated, server-owned public projection. */
    fun refreshPublicProviderDirectory() {
        val generation = ++publicDirectoryGeneration
        if (!isAuthenticated.value) {
            publicProviderDirectoryState.value = PublicProviderDirectoryState.SignInRequired
            return
        }
        val previousPage = publicProviderDirectoryState.value as? PublicProviderDirectoryState.Loaded
        publicProviderDirectoryState.value = previousPage?.copy(
            isRefreshing = true,
            isLoadingMore = false,
            errorMessage = null
        ) ?: PublicProviderDirectoryState.Loading
        viewModelScope.launch {
            publicDirectoryMutex.withLock {
                if (generation != publicDirectoryGeneration) return@withLock
                val origin = currentPublicDistanceOrigin()
                val page = repository.fetchPublicProviderDirectory(
                    limit = 30,
                    originLatitude = origin?.first,
                    originLongitude = origin?.second
                )
                if (generation != publicDirectoryGeneration) return@withLock
                publicProviderDirectoryState.value = if (page == null) {
                    PublicProviderDirectoryState.Unavailable("The public provider directory could not be confirmed. Try again.")
                } else {
                    PublicProviderDirectoryState.Loaded(
                        entries = page.providers,
                        nextCursor = page.nextCursor,
                        lastCheckedServerNowMillis = page.serverNowMillis
                    )
                }
            }
        }
    }

    /** Append one server-cursor page; no unbounded query or local cache fallback is used. */
    fun loadMorePublicProviders() {
        val current = publicProviderDirectoryState.value as? PublicProviderDirectoryState.Loaded ?: return
        val cursor = current.nextCursor ?: return
        if (current.isLoadingMore || current.isRefreshing || !isAuthenticated.value) return
        val generation = publicDirectoryGeneration
        publicProviderDirectoryState.value = current.copy(isLoadingMore = true, errorMessage = null)
        viewModelScope.launch {
            publicDirectoryMutex.withLock {
                if (generation != publicDirectoryGeneration) return@withLock
                val origin = currentPublicDistanceOrigin()
                val page = repository.fetchPublicProviderDirectory(
                    afterUid = cursor,
                    limit = 30,
                    originLatitude = origin?.first,
                    originLongitude = origin?.second
                )
                if (generation != publicDirectoryGeneration) return@withLock
                val latest = publicProviderDirectoryState.value as? PublicProviderDirectoryState.Loaded ?: return@withLock
                if (page == null) {
                    publicProviderDirectoryState.value = latest.copy(
                        isLoadingMore = false,
                        errorMessage = "More providers could not be loaded. Try again."
                    )
                } else {
                    val known = latest.entries.mapTo(mutableSetOf()) { it.uid }
                    publicProviderDirectoryState.value = latest.copy(
                        entries = latest.entries + page.providers.filter { known.add(it.uid) },
                        nextCursor = page.nextCursor,
                        isLoadingMore = false,
                        errorMessage = null,
                        isRefreshing = false,
                        lastCheckedServerNowMillis = page.serverNowMillis
                    )
                }
            }
        }
    }

    /** Open one public, allowlisted provider profile. */
    fun loadPublicProviderProfile(providerUid: String) {
        val generation = ++publicProfileGeneration
        if (!isAuthenticated.value) {
            publicProviderProfileState.value = PublicProviderProfileState.Unavailable("Sign in to view this provider profile.")
            return
        }
        val priorProfile = when (val current = publicProviderProfileState.value) {
            is PublicProviderProfileState.Loaded -> current.profile.takeIf { it.provider.uid == providerUid }
            is PublicProviderProfileState.Refreshing -> current.profile.takeIf { it.provider.uid == providerUid }
            else -> null
        }
        publicProviderProfileState.value = priorProfile?.let { PublicProviderProfileState.Refreshing(it) }
            ?: PublicProviderProfileState.Loading
        viewModelScope.launch {
            val origin = currentPublicDistanceOrigin()
            val profile = repository.fetchPublicProviderProfile(providerUid, origin?.first, origin?.second)
            if (generation != publicProfileGeneration) return@launch
            publicProviderProfileState.value = profile?.let { PublicProviderProfileState.Loaded(it) }
                ?: PublicProviderProfileState.Unavailable("This provider profile is unavailable right now. Refresh and try again.")
        }
    }

    fun closePublicProviderProfile() {
        publicProfileGeneration++
        publicProviderProfileState.value = PublicProviderProfileState.NotLoaded
    }

    fun loadMyPublicProviderProfile() {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            myPublicProviderProfileGeneration++
            myPublicProviderProfileState.value = MyPublicProviderProfileState.Unavailable("Sign in to edit your provider profile.")
            return
        }
        val generation = ++myPublicProviderProfileGeneration
        publicProviderPhotoUploadGeneration++
        publicProviderPhotoUploadState.value = PublicProviderPhotoUploadState()
        myPublicProviderProfileState.value = MyPublicProviderProfileState.Loading
        viewModelScope.launch {
            val result = repository.fetchMyPublicProviderProfile()
            if (generation != myPublicProviderProfileGeneration || currentAuthenticatedUid() != actorUid) return@launch
            myPublicProviderProfileState.value = result.fold(
                onSuccess = { MyPublicProviderProfileState.Loaded(it) },
                onFailure = { error ->
                    MyPublicProviderProfileState.Unavailable(
                        error.message?.takeIf { it.isNotBlank() }
                            ?: "Your public profile could not be loaded. Check that this is a worker account and try again."
                    )
                }
            )
        }
    }

    fun saveMyPublicProviderProfile(draft: PublicProviderProfileDraft) {
        if (myPublicProviderProfileState.value is MyPublicProviderProfileState.Saving) return
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            myPublicProviderProfileState.value = MyPublicProviderProfileState.Unavailable(
                "Sign in to save your provider profile.", draft
            )
            return
        }
        val generation = ++myPublicProviderProfileGeneration
        myPublicProviderProfileState.value = MyPublicProviderProfileState.Saving(draft)
        viewModelScope.launch {
            val saved = repository.saveMyPublicProviderProfile(draft)
            if (generation != myPublicProviderProfileGeneration || currentAuthenticatedUid() != actorUid) return@launch
            myPublicProviderProfileState.value = if (saved) {
                MyPublicProviderProfileState.Saved(draft)
            } else {
                MyPublicProviderProfileState.Unavailable("The server did not confirm your profile change. Your edits are still here; try again.", draft)
            }
        }
    }

    fun uploadMyPublicProviderPhoto(uri: Uri) {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            publicProviderPhotoUploadState.value = PublicProviderPhotoUploadState(errorMessage = "Sign in to upload a public profile photo.")
            return
        }
        val generation = ++publicProviderPhotoUploadGeneration
        publicProviderPhotoUploadState.value = PublicProviderPhotoUploadState(isUploading = true)
        viewModelScope.launch {
            val path = repository.uploadPublicProviderPhoto(actorUid, uri)
            if (generation != publicProviderPhotoUploadGeneration || currentAuthenticatedUid() != actorUid) return@launch
            publicProviderPhotoUploadState.value = if (path != null) {
                PublicProviderPhotoUploadState(uploadedPath = path)
            } else {
                PublicProviderPhotoUploadState(errorMessage = "The photo was not uploaded. Choose a JPEG, PNG, or WebP image under 5 MB and try again.")
            }
        }
    }

    fun resetPublicProviderRequestActionState() {
        publicProviderRequestActionState.value = PublicProviderActionState()
    }

    fun resetPublicProviderContactActionState() {
        publicProviderContactActionState.value = PublicProviderActionState()
    }

    fun loadPublicProviderInbox() {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            publicProviderInboxGeneration++
            publicProviderInboxState.value = PublicProviderInboxState(errorMessage = "Sign in to view requests and conversations.")
            return
        }
        val generation = ++publicProviderInboxGeneration
        val prior = publicProviderInboxState.value
        publicProviderInboxState.value = prior.copy(isLoading = true, errorMessage = null)
        viewModelScope.launch {
            val requests = repository.getMyPublicProviderServiceRequests()
            val threads = repository.getMyPublicProviderContactThreads()
            if (generation != publicProviderInboxGeneration || currentAuthenticatedUid() != actorUid) return@launch
            if (requests.isSuccess && threads.isSuccess) {
                publicProviderInboxState.value = PublicProviderInboxState(
                    isLoading = false,
                    requests = requests.getOrThrow(),
                    threads = threads.getOrThrow()
                )
            } else {
                publicProviderInboxState.value = prior.copy(
                    isLoading = false,
                    errorMessage = requests.exceptionOrNull()?.message
                        ?: threads.exceptionOrNull()?.message
                        ?: "Requests and conversations could not be refreshed."
                )
            }
        }
    }

    fun submitPublicProviderServiceRequest(providerUid: String, serviceId: String, message: String) {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            publicProviderRequestActionState.value = PublicProviderActionState(message = "Sign in before sending a service request.", isError = true)
            return
        }
        publicProviderRequestActionState.value = PublicProviderActionState(isWorking = true)
        viewModelScope.launch {
            val result = repository.createPublicProviderServiceRequest(providerUid, serviceId, message)
            if (currentAuthenticatedUid() != actorUid) return@launch
            publicProviderRequestActionState.value = result.fold(
                onSuccess = { requestId ->
                    loadPublicProviderInbox()
                    PublicProviderActionState(message = "Your request was sent to this provider.", completionRef = requestId)
                },
                onFailure = { error -> PublicProviderActionState(
                    message = error.message?.takeIf(String::isNotBlank) ?: "The provider request was not sent. Refresh and try again.",
                    isError = true
                ) }
            )
        }
    }

    fun respondToPublicProviderServiceRequest(requestId: String, status: String) {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) return
        publicProviderRequestActionState.value = PublicProviderActionState(isWorking = true)
        viewModelScope.launch {
            val confirmed = repository.respondPublicProviderServiceRequest(requestId, status)
            if (currentAuthenticatedUid() != actorUid) return@launch
            publicProviderRequestActionState.value = if (confirmed) {
                loadPublicProviderInbox()
                PublicProviderActionState(message = "Your response was saved.", completionRef = requestId)
            } else {
                PublicProviderActionState(message = "The response was not confirmed. Refresh the inbox and try again.", isError = true)
            }
        }
    }

    fun startPublicProviderContact(providerUid: String?, serviceRequestId: String?, message: String) {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            publicProviderContactActionState.value = PublicProviderActionState(message = "Sign in to send a message.", isError = true)
            return
        }
        val generation = ++publicProviderContactGeneration
        publicProviderContactActionState.value = PublicProviderActionState(isWorking = true)
        viewModelScope.launch {
            val result = repository.startPublicProviderContact(providerUid, serviceRequestId, message)
            if (generation != publicProviderContactGeneration || currentAuthenticatedUid() != actorUid) return@launch
            result.fold(
                onSuccess = { threadId ->
                    publicProviderContactActionState.value = PublicProviderActionState(message = "Message sent.", completionRef = threadId)
                    openPublicProviderContactThread(threadId)
                    loadPublicProviderInbox()
                },
                onFailure = { error ->
                    publicProviderContactActionState.value = PublicProviderActionState(
                        message = error.message?.takeIf(String::isNotBlank) ?: "The message was not sent. Try again.",
                        isError = true
                    )
                }
            )
        }
    }

    fun openPublicProviderContactThread(threadId: String) {
        if (threadId.isBlank()) return
        val actorUid = currentAuthenticatedUid() ?: return
        publicProviderContactMessagesJob?.cancel()
        val generation = ++publicProviderContactGeneration
        publicProviderContactThreadState.value = PublicProviderContactThreadState(threadId = threadId, isLoading = true)
        publicProviderContactMessagesJob = viewModelScope.launch {
            repository.streamPublicProviderContactMessages(threadId).collect { messages ->
                if (generation != publicProviderContactGeneration || currentAuthenticatedUid() != actorUid) return@collect
                publicProviderContactThreadState.value = PublicProviderContactThreadState(
                    threadId = threadId,
                    messages = messages,
                    isLoading = false
                )
            }
        }
    }

    fun closePublicProviderContactThread() {
        publicProviderContactGeneration++
        publicProviderContactMessagesJob?.cancel()
        publicProviderContactMessagesJob = null
        publicProviderContactThreadState.value = PublicProviderContactThreadState()
        publicProviderContactActionState.value = PublicProviderActionState()
    }

    fun sendPublicProviderContactMessage(threadId: String, message: String) {
        val actorUid = currentAuthenticatedUid() ?: return
        publicProviderContactActionState.value = PublicProviderActionState(isWorking = true)
        viewModelScope.launch {
            val confirmed = repository.sendPublicProviderContactMessage(threadId, message)
            if (currentAuthenticatedUid() != actorUid) return@launch
            publicProviderContactActionState.value = if (confirmed) PublicProviderActionState(message = "Message sent.")
            else PublicProviderActionState(message = "The message was not confirmed. Try again.", isError = true)
        }
    }

    fun resetMyPublicProviderProfileState() {
        myPublicProviderProfileGeneration++
        publicProviderPhotoUploadGeneration++
        publicProviderPhotoUploadState.value = PublicProviderPhotoUploadState()
        myPublicProviderProfileState.value = MyPublicProviderProfileState.Idle
    }

    fun selectProvider(provider: ServiceProviderEntity?) {
        selectedProvider.value = provider
    }

    fun selectJob(job: JobPostEntity?) {
        selectedJob.value = job
    }

    fun setQuickRequestOpen(open: Boolean) {
        if (open) {
            // A fresh sheet must not open carrying the previous attempt's rejection message.
            quickRequestError.value = null
            audioTranscriptionError.value = null
        }
        isQuickRequestOpen.value = open
    }

    fun setFilterDrawerOpen(open: Boolean) {
        isFilterDrawerOpen.value = open
    }

    fun setSearchModalOpen(open: Boolean) {
        isSearchModalOpen.value = open
    }

    fun setNotificationDrawerOpen(open: Boolean) {
        isNotificationDrawerOpen.value = open
    }

    fun setNavigationDrawerOpen(open: Boolean) {
        if (open && !isNavigationDrawerOpen.value) {
            // Close the one-frame gap before LaunchedEffect revalidates on open: a cached capability
            // snapshot must never be painted as current operator access. Invalidate any older request too.
            adminAccessRequestGeneration++
            adminAccess.value = com.example.data.remote.AdminAccess.Loading
        }
        isNavigationDrawerOpen.value = open
    }

    fun setThemeMode(mode: String) {
        themeMode.value = mode
    }

    fun toggleWorkerOnline() {
        if (!canAccessWorkerFeatures()) {
            authError.value = "Worker verification and activation required to go online."
            return
        }
        val newOnline = !isWorkerOnline.value
        isWorkerOnline.value = newOnline
        // B4: persist the availability choice so a paused/offline state survives an app restart
        // instead of silently resetting to online (in-memory only) on every launch.
        viewModelScope.launch { sessionManager.setWorkerOnline(newOnline) }
        // MATCH-003: the server owns availability. Until this call existed the toggle only changed a
        // local flag, so a worker could believe they were online -- and be invisible to dispatch --
        // for as long as the app stayed installed. The callable stamps `lastLocationAt` handling and
        // erases the stored position when the worker goes offline, neither of which a client can do.
        // The publisher starts only after the server agrees the worker is available. Starting it
        // first would publish a fix for a worker the server still considers offline, and stopping it
        // first would leave the last position stored while the callable is in flight.
        viewModelScope.launch {
            val result = firebaseService.setMyAvailability(newOnline)
            if (result.isSuccess) {
                workerUnavailableUntil.value = null
                workerUnavailableDeadlineElapsedMs = null
                sessionManager.setWorkerUnavailableUntil(null)
                if (newOnline) startAvailabilityPublisher() else stopAvailabilityPublisher()
            }
            result.exceptionOrNull()?.let { error ->
                // The local toggle flipped and the server refused. Saying nothing would leave the
                // worker believing the opposite of what dispatch sees, so it is reverted and stated.
                isWorkerOnline.value = !newOnline
                viewModelScope.launch { sessionManager.setWorkerOnline(!newOnline) }
                authError.value = "Could not change availability: ${CrashSafeReporting.message(error)}"
            }
        }
    }

    /** Set a server-timed availability pause without writing a decline or changing worker statistics. */
    fun markWorkerTemporarilyUnavailable(durationMs: Long) {
        if (!canAccessWorkerFeatures() || !isWorkerOnline.value) {
            authError.value = "Turn availability on before pausing job offers."
            return
        }
        if (!AvailabilityPublishing.isValidTemporaryUnavailabilityDuration(durationMs)) {
            authError.value = "Choose a pause no longer than seven days."
            return
        }
        if (isAvailabilityActionPending.value) return

        isAvailabilityActionPending.value = true
        val localNow = System.currentTimeMillis()
        setWorkerTemporaryPause(localNow + durationMs, localNow)
        stopAvailabilityPublisher()
        viewModelScope.launch {
            try {
                val result = firebaseService.setMyTemporaryUnavailability(durationMs)
                val pause = result.getOrNull()
                if (pause != null) {
                    setWorkerTemporaryPause(pause.unavailableUntil, pause.serverNow)
                    sessionManager.setWorkerUnavailableUntil(workerUnavailableUntil.value)
                    availabilityBlockedReason.value = null
                    startAvailabilityPublisher()
                } else {
                    setWorkerTemporaryPause(null, System.currentTimeMillis())
                    sessionManager.setWorkerUnavailableUntil(null)
                    val failure = result.exceptionOrNull()
                    authError.value = "Could not pause job offers: ${failure?.let(CrashSafeReporting::message) ?: "Please try again."}"
                    if (isWorkerOnline.value) startAvailabilityPublisher()
                }
            } finally {
                isAvailabilityActionPending.value = false
            }
        }
    }

    /** Resume early through the existing server availability callable; never trusts a client-only flag. */
    fun resumeWorkerAvailability() {
        if (!canAccessWorkerFeatures() || isAvailabilityActionPending.value) return
        isAvailabilityActionPending.value = true
        viewModelScope.launch {
            try {
                val result = firebaseService.setMyAvailability(true)
                if (result.isSuccess) {
                    isWorkerOnline.value = true
                    sessionManager.setWorkerOnline(true)
                    setWorkerTemporaryPause(null, System.currentTimeMillis())
                    sessionManager.setWorkerUnavailableUntil(null)
                    availabilityBlockedReason.value = null
                    restartAvailabilityPublisher()
                } else {
                    val failure = result.exceptionOrNull()
                    authError.value = "Could not resume job offers: ${failure?.let(CrashSafeReporting::message) ?: "Please try again."}"
                }
            } finally {
                isAvailabilityActionPending.value = false
            }
        }
    }

    // ---- MATCH-010: the customer's view of matching ----------------------------------------------

    /**
     * Matching state per job, keyed by job id.
     *
     * Keyed rather than a single value because the customer may have several open jobs, and a shared
     * "current job" slot is how one job's state ends up rendered on another's card.
     */
    val matchingStates = MutableStateFlow<Map<String, CustomerMatchingState>>(emptyMap())

    /** Server response state for each job's owner-consent action; never inferred from a local write. */
    val dispatchConsentStates = MutableStateFlow<Map<String, DispatchConsentUiState>>(emptyMap())

    /**
     * Re-read a job's matching state from Firestore.
     *
     * There is no local transition here on purpose: the state is derived from the job document every
     * time, which is what makes it survive a restart, a process death or a network gap without any
     * cache to invalidate. `read()` is pure and tested; this only fetches.
     */
    fun refreshMatchingState(jobId: String) {
        viewModelScope.launch { refreshMatchingStateFromServer(jobId) }
    }

    /**
     * Ask the callable to record the owner's dispatch choice. The job mirror is never used for consent:
     * a timeout remains unconfirmed, and only a server response changes the displayed authorization.
     */
    fun setJobDispatchEnabled(jobId: String, enabled: Boolean) {
        if (jobId.isBlank() || dispatchConsentStates.value[jobId]?.isPending == true) return
        dispatchConsentStates.value = dispatchConsentStates.value +
            (jobId to DispatchConsentUiState(isPending = true))

        viewModelScope.launch {
            try {
                val result = firebaseService.setJobDispatchEnabled(jobId, enabled)
                val serverChoice = result.getOrNull()
                if (serverChoice == enabled) {
                    // The callable response confirms only the authorization choice; it does not
                    // claim that any worker was contacted, notified, or received an offer.
                    matchingStates.value = matchingStates.value + (
                        jobId to if (enabled) CustomerMatchingState.Searching else CustomerMatchingState.NotDispatched
                    )
                    refreshMatchingStateFromServer(jobId)
                    dispatchConsentStates.value = dispatchConsentStates.value +
                        (jobId to DispatchConsentUiState(recordedChoice = serverChoice))
                } else {
                    // A transport failure can happen after the server committed. Re-read before
                    // showing anything, but leave the action explicitly unconfirmed either way.
                    refreshMatchingStateFromServer(jobId)
                    dispatchConsentStates.value = dispatchConsentStates.value +
                        (jobId to DispatchConsentUiState(confirmationUnknown = true))
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                refreshMatchingStateFromServer(jobId)
                dispatchConsentStates.value = dispatchConsentStates.value +
                    (jobId to DispatchConsentUiState(confirmationUnknown = true))
            }
        }
    }

    /** Returns false when the server read could not establish a current state. */
    private suspend fun refreshMatchingStateFromServer(jobId: String): Boolean {
        val job = firebaseService.loadJobMatchingSnapshot(jobId) ?: return false
        val state = CustomerMatchingStateReader.read(
            status = job.status,
            assignedProviderUid = job.assignedProviderUid,
            assignedProviderName = job.assignedProviderName,
            dispatchEnabled = job.dispatchEnabled,
            dispatchOutcome = job.dispatchOutcome
        )
        matchingStates.value = matchingStates.value + (jobId to state)
        return true
    }


    // ---- MATCH-011: opportunity screen ---------------------------------------------------------

    /** The offer on screen, or null when the worker has none. */
    val opportunity = MutableStateFlow<OpportunityState?>(null)

    /**
     * The offer's deadline, server-stamped. Kept here rather than inside `opportunity` because the
     * countdown has to be re-derived as time passes, and a state object holding "seconds remaining"
     * would go stale between recompositions.
     */
    private var opportunityDeadlineMs: Long? = null

    /** True while a response is in flight, so the button cannot be double-tapped into two calls. */
    val opportunityResponsePending = MutableStateFlow(false)

    /** Why an SMS deep link produced no offer. Null when the last link resolved. */
    val opportunityLinkMessage = MutableStateFlow<OpportunityLinkMessage?>(null)

    /**
     * Resolve an SMS deep link into an opportunity.
     *
     * The SMS carries an opaque reference, not a job id, so this cannot reuse [loadOpportunity]: the
     * job and the attempt number are the *server's* answer to "is this link yours", and asking the
     * client to guess them would defeat the point of making the link opaque.
     *
     * A refusal is surfaced as [opportunityLinkMessage] rather than a cleared screen, because the three
     * refusals mean different things to the worker: `not_eligible` means this message was not for you,
     * `job_closed` means the job died, and an invalid reference means the link is old or mangled. Showing
     * one generic "not found" would be technically true and useless.
     */
    fun openOpportunityLink(reference: String) {
        viewModelScope.launch {
            val resolved = firebaseService.resolveOpportunityLink(reference)
            when {
                resolved == null -> {
                    opportunity.value = null
                    opportunityLinkMessage.value = OpportunityLinkMessage.INVALID
                }
                resolved.status == "open" -> {
                    // The server does not return an attempt number with a link, because the link is not
                    // tied to a dispatch attempt -- it names a job and a worker. `loadOpportunity`
                    // reads the attempt document itself, so the newest attempt for this worker is used.
                    opportunityLinkMessage.value = null
                    loadLatestOpportunityForJob(
                        jobId = resolved.jobId,
                        serviceLabel = resolved.serviceLabel.ifBlank { resolved.jobId }
                    )
                }
                resolved.status == "job_closed" -> {
                    opportunity.value = null
                    opportunityLinkMessage.value = OpportunityLinkMessage.JOB_CLOSED
                }
                resolved.status == "not_eligible" -> {
                    opportunity.value = null
                    opportunityLinkMessage.value = OpportunityLinkMessage.NOT_ELIGIBLE
                }
                else -> {
                    opportunity.value = null
                    opportunityLinkMessage.value = OpportunityLinkMessage.INVALID
                }
            }
        }
    }

    /**
     * Open the newest offer this worker has for a job, when the attempt number is not known.
     *
     * A deep link names a job, not an attempt. A job can be dispatched more than once (the platform
     * widens its search after a decline), so "the newest attempt" is the only sensible reading of a
     * link that does not name one — and an older attempt would show a deadline that has already passed.
     */
    /** Clear a deep-link refusal once the worker has acknowledged it. */
    fun dismissOpportunityLinkMessage() {
        opportunityLinkMessage.value = null
    }

    fun loadLatestOpportunityForJob(jobId: String, serviceLabel: String) {
        viewModelScope.launch {
            val latest = firebaseService.latestAttemptNumberForJob(jobId)
            if (latest == null) {
                opportunity.value = null
                opportunityLinkMessage.value = OpportunityLinkMessage.INVALID
                return@launch
            }
            loadOpportunity(jobId = jobId, attemptNumber = latest, serviceLabel = serviceLabel)
        }
    }

    fun loadOpportunity(jobId: String, attemptNumber: Int, serviceLabel: String) {
        viewModelScope.launch {
            val attempt = firebaseService.loadDispatchAttempt(jobId, attemptNumber)
            val deadline = attempt?.deadlineMs
            if (attempt == null || deadline == null) {
                opportunity.value = null
                opportunityDeadlineMs = null
                return@launch
            }
            opportunityDeadlineMs = deadline
            opportunity.value = OpportunityPresentation.present(
                jobId = jobId,
                attemptNumber = attemptNumber,
                serviceLabel = serviceLabel,
                deadlineMs = deadline,
                nowMs = System.currentTimeMillis(),
                myResponse = attempt.myResponse
            )
        }
    }

    /**
     * Re-derive the countdown. Called on a tick by the screen, not by a timer here, so a backgrounded
     * app is not doing work nobody sees.
     */
    fun refreshOpportunity() {
        val current = opportunity.value ?: return
        val deadline = opportunityDeadlineMs ?: return
        val (jobId, attemptNumber, label) = when (current) {
            is OpportunityState.Open -> Triple(current.jobId, current.attemptNumber, current.serviceLabel)
            is OpportunityState.Expired -> Triple(current.jobId, current.attemptNumber, "")
            is OpportunityState.Answered -> Triple(current.jobId, current.attemptNumber, "")
        }
        opportunity.value = OpportunityPresentation.present(
            jobId = jobId,
            attemptNumber = attemptNumber,
            serviceLabel = label,
            deadlineMs = deadline,
            nowMs = System.currentTimeMillis(),
            myResponse = if (current is OpportunityState.Answered) {
                if (current.accepted) "ACCEPTED" else "DECLINED"
            } else {
                null
            }
        )
    }

    /**
     * Decline the offer on screen.
     *
     * Refuses locally when the state is not [OpportunityState.Open], using the same predicate the
     * button uses -- so a tap that slips through on a stale frame cannot reach the server and be told
     * something the screen already knew.
     */
    fun declineOpportunity() {
        val current = opportunity.value
        if (!OpportunityPresentation.canRespond(current ?: return)) return
        val open = current as OpportunityState.Open
        if (opportunityResponsePending.value) return
        opportunityResponsePending.value = true
        viewModelScope.launch {
            try {
                firebaseService.declineDispatch(open.jobId, open.attemptNumber)
                // Whether it recorded now or had already been recorded, the worker answered: show
                // that, not the countdown. The server's own view is what matters on a repeat.
                opportunity.value = OpportunityState.Answered(open.jobId, open.attemptNumber, accepted = false)
            } finally {
                opportunityResponsePending.value = false
            }
        }
    }

    /**
     * Accept the offer on screen. Same local guard as [declineOpportunity]; the server decides.
     */
    fun acceptOpportunity() {
        val current = opportunity.value
        if (!OpportunityPresentation.canRespond(current ?: return)) return
        val open = current as OpportunityState.Open
        if (opportunityResponsePending.value) return
        opportunityResponsePending.value = true
        viewModelScope.launch {
            try {
                val result = firebaseService.acceptDispatch(open.jobId, open.attemptNumber)
                if (result.isSuccess) {
                    opportunity.value = OpportunityState.Answered(open.jobId, open.attemptNumber, accepted = true)
                } else {
                    // Lost the race or the window closed: re-derive from the server rather than
                    // guessing which, because the sentence the worker needs depends on it.
                    loadOpportunity(open.jobId, open.attemptNumber, open.serviceLabel)
                }
            } finally {
                opportunityResponsePending.value = false
            }
        }
    }

    // ---- MATCH-003: publish a fix while the worker is available -------------------------------
    //
    // The loop lives here rather than in a composable so that leaving the worker screen does not stop
    // publishing: a worker who is available but has navigated to the chat tab is still dispatchable,
    // and one whose screen slept would silently stop being reachable.
    //
    // It is deliberately state-driven from `isWorkerOnline` (consent) and re-reads the device each
    // tick. The decision of *what* to do is `AvailabilityPublishing.nextTick`, which is pure and
    // tested; this only carries it out.

    /**
     * A device-reported failure, in the `reportWorkerLocationFailure` vocabulary, surfaced so the UI
     * can tell the worker what to fix. Null means nothing is blocked.
     */
    val availabilityBlockedReason = MutableStateFlow<String?>(null)

    private var availabilityJob: kotlinx.coroutines.Job? = null
    /** Monotonic deadline prevents wall-clock edits from ending a pause early while the process lives. */
    private var workerUnavailableDeadlineElapsedMs: Long? = null

    private fun setWorkerTemporaryPause(unavailableUntil: Long?, serverNow: Long) {
        val activeUntil = unavailableUntil.takeIf {
            AvailabilityPublishing.isTemporaryPauseActive(it, serverNow)
        }
        workerUnavailableUntil.value = activeUntil
        workerUnavailableDeadlineElapsedMs = activeUntil?.let { until ->
            android.os.SystemClock.elapsedRealtime() + (until - serverNow)
        }
    }

    private fun temporaryPauseRemainingMs(): Long {
        val elapsedDeadline = workerUnavailableDeadlineElapsedMs
        if (elapsedDeadline != null) return elapsedDeadline - android.os.SystemClock.elapsedRealtime()
        val until = workerUnavailableUntil.value ?: return 0L
        return until - System.currentTimeMillis()
    }

    private suspend fun applyWorkerAvailabilitySnapshot(snapshot: WorkerAvailabilitySnapshot) {
        isWorkerOnline.value = snapshot.isAvailable
        sessionManager.setWorkerOnline(snapshot.isAvailable)
        setWorkerTemporaryPause(snapshot.unavailableUntil, snapshot.serverNow)
        sessionManager.setWorkerUnavailableUntil(workerUnavailableUntil.value)
        availabilityBlockedReason.value = null
        if (snapshot.isAvailable) startAvailabilityPublisher() else stopAvailabilityPublisher()
    }

    private fun restartAvailabilityPublisher() {
        stopAvailabilityPublisher()
        startAvailabilityPublisher()
    }

    private fun startAvailabilityPublisher() {
        if (availabilityJob?.isActive == true) return
        availabilityJob = viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            var lastPublishAtMs: Long? = null
            // Tracks whether the permission was granted at any point, which is the difference between
            // "never allowed" and "allowed and then withdrawn" -- two different sentences to the user.
            var everGranted = LocationHelper.hasLocationPermission(appContext)
            var lastReported: String? = null
            while (isWorkerOnline.value) {
                val pauseRemainingMs = temporaryPauseRemainingMs()
                if (pauseRemainingMs > 0) {
                    kotlinx.coroutines.delay(pauseRemainingMs)
                    continue
                }
                if (workerUnavailableUntil.value != null) {
                    setWorkerTemporaryPause(null, System.currentTimeMillis())
                    viewModelScope.launch { sessionManager.setWorkerUnavailableUntil(null) }
                }

                val granted = LocationHelper.hasLocationPermission(appContext)
                if (granted) everGranted = true
                val capability = com.example.util.LocationCapability(
                    permissionGranted = granted,
                    previouslyGranted = everGranted,
                    servicesEnabled = locationServicesEnabled()
                )
                when (
                    val tick = AvailabilityPublishing.nextTick(
                        wantsAvailable = isWorkerOnline.value,
                        capability = capability,
                        nowMs = System.currentTimeMillis(),
                        lastPublishAtMs = lastPublishAtMs,
                        hasUsableFix = true
                    )
                ) {
                    is AvailabilityTick.Stop -> return@launch
                    is AvailabilityTick.Idle -> Unit
                    is AvailabilityTick.RequestFix -> {
                        when (requestAndPublishFix()) {
                            AvailabilityPublishOutcome.PUBLISHED -> {
                                lastPublishAtMs = System.currentTimeMillis()
                                availabilityBlockedReason.value = null
                                lastReported = null
                            }
                            AvailabilityPublishOutcome.TEMPORARILY_UNAVAILABLE -> {
                                // A pause may have been set on another device while this fix was in
                                // flight. Re-read the server end; never misreport it as a GPS failure.
                                val snapshot = firebaseService.getMyAvailability().getOrNull()
                                if (snapshot == null) {
                                    availabilityBlockedReason.value = "SERVER_UNAVAILABLE"
                                    stopAvailabilityPublisher()
                                    return@launch
                                }
                                applyWorkerAvailabilitySnapshot(snapshot)
                                lastPublishAtMs = null
                                lastReported = null
                                continue
                            }
                            AvailabilityPublishOutcome.FAILED -> {
                                // A failed fix is reported once, not every tick: repeating it would
                                // spam the server with writes that all say the same thing.
                                if (lastReported != AvailabilityBlockReason.SETTINGS_INSUFFICIENT.wireValue) {
                                    lastReported = AvailabilityBlockReason.SETTINGS_INSUFFICIENT.wireValue
                                    availabilityBlockedReason.value = lastReported
                                }
                            }
                        }
                    }
                    is AvailabilityTick.ReportBlocked -> {
                        if (lastReported != tick.reason.wireValue) {
                            lastReported = tick.reason.wireValue
                            availabilityBlockedReason.value = tick.reason.wireValue
                            // The callable takes the FAILURE, not the stored `LOCATION_*` reason;
                            // it maps, erases the position and clears availability itself.
                            firebaseService.reportLocationFailure(tick.reason.wireValue)
                        }
                    }
                }
                kotlinx.coroutines.delay(AvailabilityPublishing.PUBLISH_INTERVAL_MS / 3)
            }
        }
    }

    private fun stopAvailabilityPublisher() {
        availabilityJob?.cancel()
        availabilityJob = null
    }

    private fun locationServicesEnabled(): Boolean {
        val manager = appContext.getSystemService(android.content.Context.LOCATION_SERVICE)
            as? android.location.LocationManager ?: return false
        return try {
            manager.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER) ||
                manager.isProviderEnabled(android.location.LocationManager.NETWORK_PROVIDER)
        } catch (error: Exception) {
            // A platform that throws when asked is a platform we cannot trust to have a fix.
            false
        }
    }

    private enum class AvailabilityPublishOutcome { PUBLISHED, FAILED, TEMPORARILY_UNAVAILABLE }

    /**
     * One fix, published. A finite-pause refusal is distinct from a device/GPS failure and must not
     * call `reportWorkerLocationFailure`, which would turn the pause into a permanent opt-out.
     */
    private suspend fun requestAndPublishFix(): AvailabilityPublishOutcome {
        // LocationHelper reports one fresh provider fix or a bounded failure/timeout and removes
        // its listener. A callback that races cancellation is safely dropped by CancellableContinuation;
        // `once` additionally protects against a broken provider invoking both callbacks.
        val fix = kotlinx.coroutines.suspendCancellableCoroutine<DeviceLocationResult?> { continuation ->
            val once = java.util.concurrent.atomic.AtomicBoolean(false)
            fun finish(result: DeviceLocationResult?) {
                if (!once.compareAndSet(false, true)) return
                continuation.resume(result)
            }
            val handle = LocationHelper.getCurrentLocation(
                appContext,
                onLocationReceived = { result -> finish(result) },
                onError = { finish(null) }
            )
            continuation.invokeOnCancellation { handle.cancel() }
        } ?: return AvailabilityPublishOutcome.FAILED
        val result = firebaseService.publishMyLocation(
            latitude = fix.latitude,
            longitude = fix.longitude,
            accuracyMeters = fix.accuracy,
            deviceReportedAt = System.currentTimeMillis()
        )
        if (result.isSuccess) return AvailabilityPublishOutcome.PUBLISHED
        val details = (result.exceptionOrNull() as? FirebaseFunctionsException)?.details as? Map<*, *>
        return if (details?.get("blocker") == "TEMPORARILY_UNAVAILABLE") {
            AvailabilityPublishOutcome.TEMPORARILY_UNAVAILABLE
        } else {
            AvailabilityPublishOutcome.FAILED
        }
    }

    override fun onCleared() {
        // Invalidate before stopping the scope: a provider callback already queued on the main looper
        // must not be able to mutate location state after this ViewModel is gone.
        gpsLocationRequestGate.invalidate {
            activeGpsLocationRequestHandle?.cancel()
            activeGpsLocationRequestHandle = null
        }
        super.onCleared()
        // The loop holds no wake lock, so this is not strictly required -- but a tick that lands
        // after the screen is gone would publish from a scope nobody is watching.
        stopAvailabilityPublisher()
    }

    /** Select a destination; takes the type, so a caller cannot pass a name that matches no tab. */
    fun setMobileTab(tab: MobileTab) {
        activeMobileTab.value = tab
    }

    fun searchLocalPlacesWithGoogleMaps(query: String) {
        if (query.isBlank()) return
        viewModelScope.launch {
            isMapsSearching.value = true
            try {
                val currentDistrict = filterState.value.district
                // R05-P2-04/-05: server-side, grounded-only; failures come back as an error result.
                mapsSearchResults.value =
                    geminiMapsService.searchLocalPlacesWithMaps(query, currentDistrict)
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                // The service already never throws, but a crash here would take the search sheet down.
                android.util.Log.w("SkillsExchangeViewModel", "Nearby place search failed", error)
                mapsSearchResults.value = MapsGroundingResult(
                    summary = "",
                    error = "Nearby place search is unavailable right now."
                )
            } finally {
                isMapsSearching.value = false
            }
        }
    }

    fun startVoiceRecording() {
        // ACCURACY: drop any previous take before recording. Otherwise a second recording that comes
        // back empty would leave the FIRST transcription in place, presenting old words as if they
        // were what the user just said.
        audioTranscribedJob.value = null
        audioTranscriptionError.value = null
        isAudioRecording.value = audioRecorderHelper.startRecording()
    }

    fun stopVoiceRecordingAndTranscribe() {
        if (!isAudioRecording.value) return
        isAudioRecording.value = false
        viewModelScope.launch {
            isAudioTranscribing.value = true
            audioTranscriptionError.value = null
            // ACCURACY: there is deliberately no synthetic-audio fallback here. Sending a generated
            // tone to the model produced a confident transcription of audio that contained no
            // speech, so the user could post a job they never described.
            val audioBytes = audioRecorderHelper.stopRecording()
            if (audioBytes == null) {
                audioTranscriptionError.value =
                    "We could not hear that recording. Please try again, or type the request."
                isAudioTranscribing.value = false
                return@launch
            }
            // Send the container the recorder actually produced instead of relying on the default.
            val transcribed = geminiAudioService.transcribeAudio(audioBytes, audioRecorderHelper.mimeType)
            if (transcribed == null) {
                audioTranscriptionError.value = "Voice transcription is unavailable. Please type the request instead."
            }
            // Always publish the outcome: null clears a stale suggestion rather than leaving one.
            audioTranscribedJob.value = transcribed
            isAudioTranscribing.value = false
        }
    }

    /** Release a removed/discarded picker selection unless a durable upload still needs its URI. */
    fun releaseUnusedJobPhotoPermission(uri: Uri) {
        viewModelScope.launch {
            repository.releaseUnusedJobPhotoPermission(uri)
        }
    }

    fun postQuickJob(
        title: String,
        category: String,
        description: String,
        budget: Double,
        urgency: String,
        materialsProvidedBy: String = "RESIDENT",
        laborHours: Double = 2.0,
        laborRate: Double = 60.0,
        jobType: String = "ONE_TIME",
        recurringSchedule: String = "WEEKLY",
        streetAddress: String = "",
        apartmentSuite: String = "",
        landmarkDirections: String = "",
        scheduledAt: Long = 0,
        /** SEC-008: the picked photos as URIs; `addJobPost` uploads them and stores the URLs. */
        photoUris: List<android.net.Uri> = emptyList()
    ) {
        viewModelScope.launch {
            // F-8.1: `filterState.district` starts as the literal "Current Location", a UI
            // placeholder for "we have not resolved one yet". It was written straight into the job
            // row, so a resident who never granted GPS and never picked a manual district posted a
            // job whose district was the word "Current Location". Nothing downstream matches on it,
            // so that job reached no provider and could not be corrected afterwards. A job without a
            // real district is refused here, at the single write boundary, rather than persisted and
            // silently undeliverable.
            val district = filterState.value.district
            if (!DistrictVocabulary.isReal(district)) {
                quickRequestError.value = "Choose your district before posting, so nearby workers can see this job."
                return@launch
            }
            // D-2026-11-24-2: post the job at the point the device actually knows, or at no point.
            //
            // Only a REAL fix is passed. `isUsingCurrentLocation` is false until the GPS callback has
            // delivered one (R10-P2-05), so reading the coordinates without it would send the 0.0
            // initial value -- a real point in the Gulf of Guinea that the dispatcher's
            // `resolveCentre` ACCEPTS, which would dispatch workers around it rather than reporting
            // that no location is known.
            //
            // Null is the honest answer when there is no fix: the matching engine answers
            // NO_LOCATION and does not run, which is a visible outcome rather than a wrong one.
            val fix = gpsLocationState.value
            val jobLatitude = fix.latitude?.takeIf { fix.isUsingCurrentLocation }
            val jobLongitude = fix.longitude?.takeIf { fix.isUsingCurrentLocation }
            val jobId = repository.addJobPost(
                title = title,
                category = category,
                description = description,
                budget = budget,
                urgency = urgency,
                district = district,
                latitude = jobLatitude,
                longitude = jobLongitude,
                streetAddress = streetAddress,
                apartmentSuite = apartmentSuite,
                landmarkDirections = landmarkDirections,
                scheduledAt = scheduledAt,
                photoUris = photoUris,
                materialsProvidedBy = materialsProvidedBy,
                laborHours = laborHours,
                laborRate = laborRate,
                jobType = jobType,
                recurringSchedule = recurringSchedule
            )
            // C2-2 Fix #4 (F4): addJobPost fails closed and returns null when there is no
            // authenticated Firebase uid or pricing inputs cannot be represented safely. Nothing was
            // persisted, so we must not close the sheet,
            // select a "null" job or attempt a Firestore sync.
            if (jobId == null) {
                quickRequestError.value =
                    "Your request was not posted: the hours, rate and budget could not be priced. " +
                        "Check that all three are positive and that the hours x rate fits the budget."
                return@launch
            }
            quickRequestError.value = null
            setQuickRequestOpen(false)
            val createdJob = repository.jobs.first().find { it.id == jobId }
            if (createdJob != null) selectedJob.value = createdJob
            // addJobPost has already committed the job, mirror action and photo references atomically
            // and made one initial attempt. Drain once more to publish any pending/photo failure count;
            // it never deletes a failed job or its selected-photo state.
            if (repository.hasUnresolvedJobWork() && networkIsConnected.value) flushPendingActions()
        }
    }


    /**
     * TASK-005 wiring: the last job-status transition that was REJECTED, so the pipeline can
     * say why instead of appearing to ignore the tap.
     *
     * Before this, `transitionJobStatus` returned false and this method returned silently: the
     * resident tapped "Next", nothing moved, and no message explained it. Cleared on success.
     */
    val jobTransitionError = MutableStateFlow<com.example.ui.components.ErrorState?>(null)

    fun dismissJobTransitionError() {
        jobTransitionError.value = null
    }

    fun updateJobStatus(jobId: String, newStatus: String, reason: String = "") {
        viewModelScope.launch {
            val currentJob = repository.jobs.first().find { it.id == jobId }
            val fromStatus = currentJob?.status ?: ""
            // C2-2 Fix #6 (F6): the actor is NOT resolved here. The repository derives `changedBy`
            // from FirebaseAuth.currentUser.uid and fails closed when there is none, so this call
            // site can no longer attribute the change to the newest Room row ("system" is gone).
            val transitioned = repository.transitionJobStatus(
                jobId = jobId,
                fromStatus = fromStatus,
                toStatus = newStatus,
                reason = reason
            )
            // F6: nothing was written while unauthenticated — do not emit a status-change
            // notification for a transition that did not happen.
            if (!transitioned) {
                // TASK-005: a rejected transition is TERMINAL, not retryable. The secured
                // boundary refuses for a reason a second tap cannot change (not the owner, an
                // illegal transition, or an unparseable stored status), so offering "Try again"
                // would be a lie. Guidance names the actual condition instead.
                // N4: name the actual reason. The board offers moves the state machine does not
                // allow from where the job actually is (for example, work reaching COMPLETED is the
                // assigned worker's action, not the resident's), and the old message told the user
                // only that they were not the owner -- which was often untrue and never explained
                // what to do instead.
                val storedStatus = com.example.util.JobStatusVocabulary.canonical(fromStatus)?.value
                    ?: fromStatus
                val existing = com.example.util.JobStatusVocabulary.canonical(newStatus)
                val structurallyIllegal =
                    com.example.util.JobStatusVocabulary.canonical(fromStatus)?.let { from ->
                        existing != null && !com.example.data.db.JobStatus.canTransition(from, existing)
                    } ?: false
                jobTransitionError.value = com.example.ui.components.ErrorState.Terminal(
                    message = "This job could not be moved to \"$newStatus\".",
                    guidance = when {
                        fromStatus.isBlank() ->
                            "The job is no longer available. Reopen the pipeline to refresh it."
                        structurallyIllegal ->
                            "A job at \"$storedStatus\" does not move straight to \"${existing?.value ?: newStatus}\". " +
                                "Finance and work-completion steps are recorded by the assigned worker " +
                                "and the payment flow, not by this button."
                        else ->
                            "Only the resident who posted the job can change its status, and only " +
                                "along a legal transition. Its current status is \"$storedStatus\"."
                    }
                )
                return@launch
            }
            jobTransitionError.value = null

            // REM-026: completing a job as its client releases escrow on the server. The client
            // never computes the payout amount; it only names the job and worker. A failed release
            // is surfaced and leaves the local escrow untouched so it can be retried.
            // AUDIT-R17/R18: name the worker by CANONICAL uid. `assignedProviderId` may be a seed
            // catalogue id (`prov_1`) that has no `users/{id}` document, so paying against it found
            // no payee; the uid is what `decideEscrowRelease` and the rules authorise against.
            val canonicalWorkerUid = currentJob?.assignedProviderUid?.takeIf { it.isNotBlank() }
                ?: currentJob?.assignedProviderId?.takeIf { it.isNotBlank() }
            if (newStatus == "COMPLETED" &&
                currentJob?.postedByUid == firebaseService.getCurrentUser()?.uid &&
                !canonicalWorkerUid.isNullOrBlank()
            ) {
                val workerId = canonicalWorkerUid
                val (released, message) = firebaseService.releaseEscrowToWorker(jobId, workerId)
                if (released) {
                    repository.applyServerConfirmedEscrowRelease(jobId, message)
                } else {
                    authError.value = "Job completed, but escrow release failed: $message"
                }
            }

            val assignedProviderId = currentJob?.assignedProviderId
            if (assignedProviderId != null) {
                repository.createNotification(
                    com.example.data.db.NotificationEntity(
                        id = LocalIds.of("notif_job"),
                        userId = assignedProviderId,
                        type = "JOB_STATUS_CHANGE",
                        title = "Job Status Updated",
                        body = "Job status changed to: $newStatus",
                        jobId = jobId,
                        createdAt = System.currentTimeMillis()
                    )
                )
            }

            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
        }
    }

    /** Cancel a client-owned job. Dispatches through [repository.cancelJob] (which
     *  runs the F6/F4 authorization + audit). On success the selected job is
     *  refreshed; no worker notification is fired (client cancellation is not a
     *  worker-status change). */
    fun cancelJob(jobId: String, reason: String = "") {
        viewModelScope.launch {
            val canceled = repository.cancelJob(jobId, reason)
            // The server's cancellation assessment is not a confirmed transfer. On refusal, show why.
            cancellationMessage.value = cancellationDisplayMessage(canceled, repository.lastCancellationMessage)
            if (!canceled) return@launch
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob

            // A lookup failure (including multiple records) is not proof that no refund exists.
            // Keep the cancellation result visible, and do not silently hide the uncertainty.
            val displayedCancellation = cancellationMessage.value
            val refundRead = repository.readRefundStatusForJob(jobId)
            if (displayedCancellation == null || cancellationMessage.value != displayedCancellation) return@launch
            pendingRefundStatus.value = refundRead.getOrNull()
            if (refundRead.isFailure) {
                cancellationMessage.value = listOfNotNull(
                    cancellationMessage.value,
                    "Refund status could not be determined; do not assume an outcome."
                ).joinToString("\n\n")
            }
        }
    }

    /** REM-027: what the server said about the last cancellation attempt; null until one is made. */
    val cancellationMessage = MutableStateFlow<String?>(null)

    /**
     * What the refund document says, once the server has answered.
     *
     * Null means "not asked, or the lookup failed" -- never "no refund". A screen must not render
     * null as "nothing is coming back": those are different facts and only one of them is true here.
     */
    val pendingRefundStatus = MutableStateFlow<ServerRefundStatus?>(null)

    /** Cleared when the screen has shown it, so a rotation does not re-announce an old refund. */
    fun clearPendingRefundStatus() {
        pendingRefundStatus.value = null
    }

    /** Called by the screen once it has shown the sentence, so a rotation does not repeat it. */
    fun clearCancellationMessage() {
        cancellationMessage.value = null
    }

    // JOB-005: Get audit trail for a job
    suspend fun getJobAuditTrail(jobId: String): List<com.example.data.db.JobStatusAuditEntity> {
        return repository.getJobAuditTrail(jobId)
    }

    /** R02-P2-01: the release has its own visible state, driven by the server's answer. */
    sealed class EscrowReleaseState {
        object Idle : EscrowReleaseState()
        object Releasing : EscrowReleaseState()
        data class Released(val message: String) : EscrowReleaseState()
        data class Failed(val message: String) : EscrowReleaseState()
    }

    val escrowReleaseState = MutableStateFlow<EscrowReleaseState>(EscrowReleaseState.Idle)

    fun resetEscrowReleaseState() {
        escrowReleaseState.value = EscrowReleaseState.Idle
    }

    /**
     * Requirement 39: the completion evidence for a job, keyed by job id.
     *
     * Null while loading or when the call fails. Distinct from "no evidence": a screen must not tell a
     * resident their worker filed nothing because the network was down.
     */
    val jobEvidence = MutableStateFlow<Map<String, FirebaseService.JobEvidence?>>(emptyMap())

    /**
     * Requirement 39: why the resident is releasing without complete photos.
     *
     * Their decision, not an operator's: it is their money and they may have seen the work themselves.
     * The server records it on the job, so an exception is visible afterwards rather than silently allowed.
     */
    val evidenceOverrideReason = MutableStateFlow("")

    fun setEvidenceOverrideReason(text: String) {
        evidenceOverrideReason.value = text
    }

    fun loadJobEvidence(jobId: String) {
        if (jobId.isBlank() || jobEvidence.value.containsKey(jobId)) return
        viewModelScope.launch {
            val evidence = firebaseService.getJobEvidence(jobId)
            jobEvidence.value = jobEvidence.value + (jobId to evidence)
        }
    }

    /** Re-read after a filing, so the two ticks appear without leaving the job screen. */
    fun refreshJobEvidence(jobId: String) {
        jobEvidence.value = jobEvidence.value - jobId
        loadJobEvidence(jobId)
    }

    /**
     * R02-P2-01/P2-02: release through the `releaseEscrowToWorker` callable and only then record
     * the local status. Single-flight: a second tap while a release is running is ignored.
     *
     * Requirement 39: the server refuses a release without a before/after pair unless a reason is given.
     * The refusal is shown as it comes back rather than pre-empted here -- the server's predicate is the
     * only one that counts, and a second copy on the phone would drift.
     */
    fun releaseEscrow(jobId: String) {
        if (escrowReleaseState.value is EscrowReleaseState.Releasing) return
        viewModelScope.launch {
            escrowReleaseState.value = EscrowReleaseState.Releasing
            val job = repository.jobs.first().find { it.id == jobId }
            // AUDIT-R17/R18: prefer the canonical worker uid; see the completion path above.
            val workerId = job?.assignedProviderUid?.takeIf { it.isNotBlank() }
                ?: job?.assignedProviderId
            if (job == null) {
                escrowReleaseState.value = EscrowReleaseState.Failed("Job not found on this device.")
                return@launch
            }
            if (workerId.isNullOrBlank()) {
                escrowReleaseState.value = EscrowReleaseState.Failed("No worker is assigned to this job.")
                return@launch
            }
            val (released, message) = firebaseService.releaseEscrowToWorker(
                jobId,
                workerId,
                evidenceOverrideReason = evidenceOverrideReason.value
            )
            if (released) {
                repository.applyServerConfirmedEscrowRelease(jobId, message)
                selectedJob.value = repository.jobs.first().find { it.id == jobId }
                escrowReleaseState.value = EscrowReleaseState.Released(message)
                // The override, if one was used, has now been recorded server-side; clearing it stops it
                // being silently reused on the next job.
                evidenceOverrideReason.value = ""
            } else {
                escrowReleaseState.value = EscrowReleaseState.Failed(message)
            }
        }
    }

    /** Non-money transitions (work in progress, proof submitted, cash settlement marks). */
    fun updateEscrowStatus(jobId: String, newEscrowStatus: String) {
        // R02-P2-01: RELEASED_TO_WORKER must come from releaseEscrow(), never from the sheet.
        if (newEscrowStatus == "RELEASED_TO_WORKER") return
        viewModelScope.launch {
            repository.updateEscrowStatus(jobId, newEscrowStatus)
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
        }
    }

    /** SEC-008: proof-photo upload state and the call that drives it. */
    val proofPhotos = ProofPhotoUploads(repository, viewModelScope) { jobId ->
        selectedJob.value = repository.jobs.first().find { it.id == jobId }
        // Requirement 39: the evidence is now recorded server-side, so re-read it. Without this the
        // resident's screen would keep saying a photo is missing until they closed and reopened the job.
        refreshJobEvidence(jobId)
    }

    fun requestEmergencyAddon(jobId: String, amount: Double, reason: String) {
        viewModelScope.launch {
            repository.requestEmergencyAddon(jobId, amount, reason)
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
        }
    }

    fun respondToEmergencyAddon(jobId: String, approve: Boolean) {
        viewModelScope.launch {
            repository.respondToEmergencyAddon(jobId, approve)
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
        }
    }

    fun updatePaymentChannel(jobId: String, channel: String, phone: String) {
        viewModelScope.launch {
            repository.updatePaymentChannel(jobId, channel, phone)
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
        }
    }

    /**
     * R07-P2-01: verify the doorstep PIN. Only the typed code is sent — the expected value is no
     * longer supplied by the caller, because the server holds the salted hash and counts attempts.
     */
    fun verifyDoorstepPin(jobId: String, enteredPin: String, onResult: (Boolean, String?) -> Unit) {
        viewModelScope.launch {
            val (success, message) = repository.verifyDoorstepPin(jobId, enteredPin)
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
            onResult(success, message)
        }
    }

    fun requestMaterialAdvance(jobId: String, amount: Double) {
        viewModelScope.launch {
            repository.requestMaterialAdvance(jobId, amount)
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
        }
    }

    /**
     * PAY-004: the resident's decision, with the server's answer surfaced.
     *
     * This used to reload the job and nothing else, which was harmless while the approval was a local
     * flag. Now that approving spends money, silence is the wrong default: a resident who taps
     * "Approve" and sees an unchanged card cannot tell whether nothing happened or the payout failed.
     * The server's answer -- a failure, or the "payout initiated, upload the receipt" wording of a
     * pending advance -- goes to `materialAdvanceMessage` for the sheet to show. The job is reloaded
     * either way so the card reflects the server's truth rather than the tap.
     */
    fun respondToMaterialAdvance(jobId: String, approve: Boolean) {
        viewModelScope.launch {
            val outcome = repository.respondToMaterialAdvance(jobId, approve)
            materialAdvanceMessage.value = when (outcome) {
                is MaterialAdvanceResult.Failed -> outcome.message
                is MaterialAdvanceResult.Unconfirmed -> outcome.message
                // A Pending advance is not a failure, but it is also not a completed payout: the
                // server initiated it and the wallet settles later. Say that, verbatim.
                is MaterialAdvanceResult.Pending -> outcome.message
                is MaterialAdvanceResult.Disbursed -> null
            }
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
        }
    }

    /** PAY-004: what the server said about the last advance decision, in the server's own words. */
    val materialAdvanceMessage = androidx.compose.runtime.mutableStateOf<String?>(null)

    /** R02-P2-02: one SOS dispatch at a time; repeated taps are ignored, not queued. */
    private var sosDispatchInFlight = false

    fun triggerSosAlert(jobId: String) {
        if (sosDispatchInFlight) return
        sosDispatchInFlight = true
        viewModelScope.launch {
            try {
                val jobPost = repository.jobs.first().find { it.id == jobId } ?: return@launch
                // C2-2 Fix #3 (F7): only the AUTHENTICATED profile's coordinates may be used as the
                // fallback location — never the newest Room row's.
                val user = currentUserByUid.value
                val gps = gpsLocationState.value
                // R02-P2-04: there is no invented fallback. When neither GPS nor the profile has a
                // position, the incident is raised with 0,0 — a sentinel responders can recognise —
                // instead of Kampala city-centre coordinates that look real but may be wrong.
                val latitude = gps.latitude ?: user?.latitude ?: 0.0
                val longitude = gps.longitude ?: user?.longitude ?: 0.0
                val raised = repository.triggerEmergencySos(jobId, latitude, longitude, jobPost.district)
                val updatedJob = repository.jobs.first().find { it.id == jobId }
                selectedJob.value = updatedJob
                // R10-P2-03: ask the server what actually happened to the alert, and keep asking for a
                // short while while the answer is still pending. Until it answers, the app says so.
                if (raised is SkillsExchangeRepository.SosRaiseResult.Success) {
                    watchSosDispatch(raised.incidentId, jobId)
                }
            } finally {
                sosDispatchInFlight = false
            }
        }
    }

    /**
     * R10-P2-03: the platform's own account of what happened to an emergency alert.
     *
     * The app used to print "broadcasted to local emergency contacts and platform security" the
     * instant the button was pressed. It now shows the sentence the server composes from the dispatch
     * record (`functions/src/sosStatus.ts`), and keeps that sentence visible with the job so the person
     * can see whether anyone was actually reached.
     */
    val sosDispatch = MutableStateFlow<SosDispatchInfo?>(null)

    private suspend fun watchSosDispatch(incidentId: String, jobId: String) {
        sosDispatch.value = null
        var info: SosDispatchInfo? = null
        var attempt = 0
        // The mirror may not have landed yet, or the trigger may not have reported: keep asking, but
        // only while the answer is genuinely pending. Anything else — including "could not read" — is
        // shown as it is rather than retried into a better answer.
        while (attempt < SOS_DISPATCH_POLLS) {
            info = repository.fetchSosDispatch(incidentId)
            val current = info
            if (current != null && !current.isPending) break
            attempt += 1
            if (attempt < SOS_DISPATCH_POLLS) kotlinx.coroutines.delay(SOS_DISPATCH_POLL_MS)
        }
        val settled = info
        sosDispatch.value = settled
        if (settled != null && settled.chatMessage.isNotBlank()) {
            // Recorded in the job's chat so the outcome survives the session, not just this screen.
            repository.appendSystemChatMessage(jobId, "Emergency Dispatch", settled.chatMessage)
        }
    }

    /**
     * H7/SAFE-003: stand down an active SOS flag. SOS is a safety latch — only the
     * authenticated job owner may clear it, and the repository enforces that
     * owner boundary (see [SkillsExchangeRepository.clearEmergencySos]). The
     * secured boundary decides identity + authorization and returns a result; this
     * method only maps that result into [sosClearState] so the sheet can react.
     * Never writes any row when the boundary denies it.
     */
    fun clearSosAlert(jobId: String) {
        viewModelScope.launch {
            sosClearState.value = SosClearState.Clearing
            when (val result = repository.clearEmergencySos(jobId)) {
                is com.example.data.repository.SkillsExchangeRepository.SosClearResult.Success -> {
                    sosClearState.value = SosClearState.Success
                    val updatedJob = repository.jobs.first().find { it.id == jobId }
                    selectedJob.value = updatedJob
                }
                is com.example.data.repository.SkillsExchangeRepository.SosClearResult.NotAuthenticated ->
                    sosClearState.value = SosClearState.Error("You must be signed in to clear an emergency alert")
                is com.example.data.repository.SkillsExchangeRepository.SosClearResult.JobNotFound ->
                    sosClearState.value = SosClearState.Error("This job could not be found")
                is com.example.data.repository.SkillsExchangeRepository.SosClearResult.NotAuthorized ->
                    sosClearState.value = SosClearState.Error("Only the job owner can clear this emergency alert")
            }
        }
    }

    fun resetSosClearState() {
        sosClearState.value = SosClearState.Idle
    }

    // --- H7 / AUDIT-A-SOS: admin incident-monitoring queue ---------------------------------------------
    private val _adminSosLoading = MutableStateFlow(false)
    val adminSosLoading: StateFlow<Boolean> = _adminSosLoading.asStateFlow()
    /** Latest queue request wins; logout/account changes invalidate any response still in flight. */
    private var adminSosQueueRequestGeneration = 0L

    private val _adminSosQueue = MutableStateFlow<List<SosIncidentEntity>>(emptyList())
    val adminSosQueue: StateFlow<List<SosIncidentEntity>> = _adminSosQueue.asStateFlow()

    private val _adminSosQueueWarning = MutableStateFlow<SosQueueReadWarning?>(null)
    val adminSosQueueWarning: StateFlow<SosQueueReadWarning?> = _adminSosQueueWarning.asStateFlow()

    private val _adminSosError = MutableStateFlow<String?>(null)
    val adminSosError: StateFlow<String?> = _adminSosError.asStateFlow()

    /**
     * ADMIN DESK: refresh the merged Room/server SOS queue.
     *
     * Room retains a raise made while offline; the audited server read makes an incident raised on
     * another phone visible here. A failed or capped response is surfaced as a warning instead of an
     * empty-list success, and every request carries the desk's recorded purpose reference.
     */
    fun loadAdminSosQueue() {
        val requestGeneration = ++adminSosQueueRequestGeneration
        val sessionUid = currentAuthenticatedUid()
        if (sessionUid == null || !hasSosQueueReadCapability()) {
            _adminSosQueue.value = emptyList()
            _adminSosQueueWarning.value = null
            _adminSosError.value = null
            _adminSosLoading.value = false
            return
        }
        viewModelScope.launch {
            _adminSosLoading.value = true
            _adminSosError.value = null
            // Keep the last snapshot's availability/completeness caveat visible until this refresh succeeds.
            try {
                if (!isCurrentAdminSosQueueRequest(requestGeneration, sessionUid)) return@launch
                val snapshot = repository.getAdminSosQueueSnapshot(
                    purposeRef = SosIncidentQueue.ADMIN_QUEUE_PURPOSE_REF
                )
                if (!isCurrentAdminSosQueueRequest(requestGeneration, sessionUid)) return@launch
                _adminSosQueue.value = snapshot.incidents
                _adminSosQueueWarning.value = snapshot.warning
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Throwable) {
                if (isCurrentAdminSosQueueRequest(requestGeneration, sessionUid)) {
                    // Preserve the last displayed rows; a failure is never evidence that the queue is clear.
                    _adminSosQueueWarning.value = SosQueueReadWarning.SERVER_UNAVAILABLE
                }
            } finally {
                if (requestGeneration == adminSosQueueRequestGeneration) {
                    _adminSosLoading.value = false
                }
            }
        }
    }

    private fun hasSosQueueReadCapability(): Boolean {
        val access = adminAccess.value
        return access is com.example.data.remote.AdminAccess.Granted && !access.malformed &&
            AdminCapability.INCIDENT_READ in access.capabilities
    }

    private fun isCurrentAdminSosQueueRequest(requestGeneration: Long, sessionUid: String): Boolean =
        requestGeneration == adminSosQueueRequestGeneration &&
            currentAuthenticatedUid() == sessionUid && hasSosQueueReadCapability()

    // --- Scenario 3: the worker-incapacity desk -------------------------------------------------------
    //
    // A SEPARATE DESK FROM THE SOS QUEUE, and deliberately so. The SOS queue merges Room's offline raise
    // record with the audited `getSosQueue` server mirror so an incident from another phone is visible too.
    // An incapacity report is written by the SERVER inside a transaction -- it has to be, because the same
    // transaction freezes the escrow -- so there is no local row to read. This desk therefore calls its
    // callable, which is also the only path that records the operator's read in the ledger.
    private val _incapacityQueue = MutableStateFlow<List<Map<String, Any>>>(emptyList())
    val incapacityQueue: StateFlow<List<Map<String, Any>>> = _incapacityQueue.asStateFlow()

    private val _incapacityQueueLoading = MutableStateFlow(false)
    val incapacityQueueLoading: StateFlow<Boolean> = _incapacityQueueLoading.asStateFlow()

    private val _incapacityQueueError = MutableStateFlow<String?>(null)
    val incapacityQueueError: StateFlow<String?> = _incapacityQueueError.asStateFlow()

    /**
     * Load the open incapacity reports for an operator.
     *
     * `status = "OPEN"` by default: a report that has been acknowledged needs looking at too, but the queue
     * that matters when an operator opens the desk is the one nobody has touched yet. `ALL` is available to
     * the callable for a full view.
     */
    fun loadIncapacityQueue(status: String = "OPEN") {
        viewModelScope.launch {
            _incapacityQueueLoading.value = true
            _incapacityQueueError.value = null
            firebaseService.getIncapacityQueue(status)
                .onSuccess { rows -> _incapacityQueue.value = rows }
                .onFailure { error ->
                    // Kept as the server's words where it gave any: "you are not permitted" and "we could not
                    // reach the server" call for different things from the person reading them.
                    _incapacityQueueError.value = error.message ?: "Could not load the incapacity desk."
                }
            _incapacityQueueLoading.value = false
        }
    }

    // --- Scenario 8: the impersonation desk ------------------------------------------------------------
    private val _impersonationQueue = MutableStateFlow<List<Map<String, Any>>>(emptyList())
    val impersonationQueue: StateFlow<List<Map<String, Any>>> = _impersonationQueue.asStateFlow()

    private val _impersonationQueueLoading = MutableStateFlow(false)
    val impersonationQueueLoading: StateFlow<Boolean> = _impersonationQueueLoading.asStateFlow()

    private val _impersonationQueueError = MutableStateFlow<String?>(null)
    val impersonationQueueError: StateFlow<String?> = _impersonationQueueError.asStateFlow()

    /**
     * Load impersonation reports for an operator.
     *
     * The ordering is the SERVER's (FRAUD_LOSS first, oldest-first within a severity) and is not re-sorted
     * here: a report where money has already moved is a loss with a clock on it, and duplicating that rule on
     * the client is how the two copies eventually disagree.
     */
    fun loadImpersonationQueue(status: String = "OPEN") {
        viewModelScope.launch {
            _impersonationQueueLoading.value = true
            _impersonationQueueError.value = null
            firebaseService.getImpersonationQueue(status)
                .onSuccess { rows -> _impersonationQueue.value = rows }
                .onFailure { error ->
                    _impersonationQueueError.value = error.message ?: "Could not load the queue."
                }
            _impersonationQueueLoading.value = false
        }
    }

    /**
     * ADMIN DESK: acknowledge the incident as reviewed.
     * Server callable enforces the admin claim; this boundary is the client-side
     * fail-closed gate (unauthenticated callers are refused).
     */
    fun acknowledgeSosIncident(incidentId: String) {
        acknowledgeSosIncident(incidentId) { }
    }

    /**
     * REM-040: the UI-callable form. The operator needs to know whether the acknowledgement
     * actually landed — an emergency desk that shows a spinner and then silence is worse than one
     * that says the call failed, because the operator will believe the raiser was notified.
     *
     * The SERVER goes first, and the local row moves only if it accepted. The order is the whole fix:
     * this used to write Room and stop there, so the operator was shown a success for a transition the
     * server never heard about. If the server refuses -- no admin claim, another operator was first —
     * the Room row must not claim otherwise. When the server accepts and the local write then fails,
     * the incident has genuinely moved, so that is reported as success and the next queue load
     * corrects the row.
     */
    fun acknowledgeSosIncident(incidentId: String, onResult: (Boolean) -> Unit) {
        viewModelScope.launch {
            val actorUid = currentAuthenticatedUid()
            if (actorUid == null) {
                _adminSosError.value = "Sign in before acknowledging an incident."
                onResult(false)
                return@launch
            }
            val (accepted, serverMessage) = try {
                firebaseService.acknowledgeSosIncident(incidentId)
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (t: Throwable) {
                Pair(false, "")
            }
            if (!accepted) {
                _adminSosError.value = serverMessage.takeIf { it.isNotBlank() }
                    ?: "Could not acknowledge incident (not found or already resolved)."
                onResult(false)
                return@launch
            }
            try {
                repository.acknowledgeSos(incidentId, actorUid)
                repository.mirrorSosIncidentState(incidentId)
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (t: Throwable) {
                // The server accepted and the emergency action took place; what is behind is this
                // device's copy of it, which the queue reload below re-reads. Reporting failure here
                // would tell the operator to try again an action the server has already applied.
            }
            loadAdminSosQueue()
            onResult(true)
        }
    }

    /**
     * ADMIN DESK: resolve the incident as complete.
     * Server callable enforces the admin claim.
     */
    fun resolveSosIncident(incidentId: String) {
        resolveSosIncident(incidentId) { }
    }

    /** REM-040: the UI-callable form, for the same reason as [acknowledgeSosIncident]. */
    fun resolveSosIncident(incidentId: String, onResult: (Boolean) -> Unit) {
        viewModelScope.launch {
            val actorUid = currentAuthenticatedUid()
            if (actorUid == null) {
                _adminSosError.value = "Sign in before resolving an incident."
                onResult(false)
                return@launch
            }
            val (accepted, serverMessage) = try {
                firebaseService.resolveSosIncident(incidentId)
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (t: Throwable) {
                Pair(false, "")
            }
            if (!accepted) {
                _adminSosError.value = serverMessage.takeIf { it.isNotBlank() }
                    ?: "Could not resolve incident (not found or not authorized)."
                onResult(false)
                return@launch
            }
            try {
                repository.resolveSosIncident(incidentId, actorUid)
                repository.mirrorSosIncidentState(incidentId)
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (t: Throwable) {
                // As above: the server applied the transition, so this device's copy is the laggard.
            }
            loadAdminSosQueue()
            onResult(true)
        }
    }

    /**
     * H7: surfaces a client-side pre-submission dispute failure
     */
    fun setDisputeError(message: String) {
        disputeSubmissionGeneration++
        disputeSubmissionState.value = DisputeSubmissionState.Error(message)
    }

    /** FULL-029: composer draft and unconfirmed-send recovery are owner-scoped local reads. */
    suspend fun loadChatDraft(jobId: String, uid: String) = repository.loadChatDraft(jobId, uid)
    suspend fun saveChatDraft(jobId: String, uid: String, text: String) = repository.saveChatDraft(jobId, uid, text)
    suspend fun loadPendingChatMessages(jobId: String, uid: String) = repository.loadPendingChatMessages(jobId, uid)

    /** FULL-029: explicit retry of a previously persisted identity; missing/stale rows do not become new sends. */
    suspend fun retryPendingChatMessage(request: com.example.data.remote.ChatSendRequest): Boolean =
        repository.retryPendingChatMessage(request)

    suspend fun sendChatMessage(jobId: String, messageText: String): Boolean =
        repository.sendChatMessage(jobId = jobId, text = messageText)

    fun endorseSkill(providerId: String, skillName: String) {
        viewModelScope.launch {
            repository.endorseSkill(
                providerId = providerId,
                skillName = skillName,
                neighborName = "Resident (${filterState.value.district})",
                district = filterState.value.district
            )
        }
    }

    /** Start a uniquely identified attempt and clear every previously acquired coordinate. */
    fun beginGpsLocationRequest(
        permissionGranted: Boolean = LocationHelper.hasLocationPermission(appContext)
    ): Long = gpsLocationRequestGate.begin {
        activeGpsLocationRequestHandle?.cancel()
        activeGpsLocationRequestHandle = null
        gpsLocationState.update {
            it.copy(
                isLocating = true,
                isPermissionGranted = permissionGranted,
                errorMessage = null,
                isUsingCurrentLocation = false,
                latitude = null,
                longitude = null,
                locationFixElapsedRealtimeMillis = null,
                detectedNeighborhood = null,
                accuracyMeters = 0f
            )
        }
    }

    fun isGpsLocationRequestActive(requestId: Long): Boolean =
        gpsLocationRequestGate.isActive(requestId)

    /** Bind the platform listener to its request, or stop it immediately if it was superseded. */
    fun attachGpsLocationRequestHandle(requestId: Long, handle: LocationRequestHandle): Boolean {
        val attached = gpsLocationRequestGate.whileActive(requestId) {
            activeGpsLocationRequestHandle?.takeIf { it !== handle }?.cancel()
            activeGpsLocationRequestHandle = handle
        }
        if (!attached) handle.cancel()
        return attached
    }

    fun onGpsLocationAcquired(
        requestId: Long,
        lat: Double,
        lng: Double,
        neighborhood: String?,
        accuracy: Float,
        fixElapsedRealtimeNanos: Long
    ): Boolean = gpsLocationRequestGate.complete(requestId) {
        activeGpsLocationRequestHandle = null
        val permissionGranted = try {
            LocationHelper.hasLocationPermission(appContext)
        } catch (_: Exception) {
            false
        }
        if (!permissionGranted) {
            gpsLocationState.update {
                it.copy(
                    isLocating = false,
                    isPermissionGranted = false,
                    isUsingCurrentLocation = false,
                    latitude = null,
                    longitude = null,
                    locationFixElapsedRealtimeMillis = null,
                    detectedNeighborhood = null,
                    accuracyMeters = 0f,
                    errorMessage = "Location permission was revoked. Your position is unknown."
                )
            }
        } else if (
            !isValidGpsFix(lat, lng, accuracy) ||
            !isFreshPublicOriginFix(true, fixElapsedRealtimeNanos / 1_000_000L, android.os.SystemClock.elapsedRealtime())
        ) {
            gpsLocationState.update {
                it.copy(
                    isLocating = false,
                    isPermissionGranted = LocationHelper.hasLocationPermission(appContext),
                    isUsingCurrentLocation = false,
                    latitude = null,
                    longitude = null,
                    locationFixElapsedRealtimeMillis = null,
                    detectedNeighborhood = null,
                    accuracyMeters = 0f,
                    errorMessage = "A valid current position could not be read. Your location is unknown."
                )
            }
        } else {
            // A coordinate can be current even when reverse geocoding cannot name its district. Keep
            // those facts separate; a missing name never reuses the previous request's district.
            gpsLocationState.update {
                it.copy(
                    isLocating = false,
                    isPermissionGranted = true,
                    isUsingCurrentLocation = true,
                    latitude = lat,
                    longitude = lng,
                    locationFixElapsedRealtimeMillis = fixElapsedRealtimeNanos / 1_000_000L,
                    detectedNeighborhood = neighborhood,
                    accuracyMeters = accuracy,
                    errorMessage = if (neighborhood == null) {
                        "Position found, but its district could not be identified. Choose your district."
                    } else {
                        null
                    }
                )
            }
            if (neighborhood != null) setDistrict(neighborhood)
        }
    }

    /** A failed read is unknown location; only its own active request may publish the error. */
    fun requestGpsDetection(
        requestId: Long,
        targetNeighborhood: String = "",
        permissionGranted: Boolean = LocationHelper.hasLocationPermission(appContext)
    ): Boolean = gpsLocationRequestGate.complete(requestId) {
        activeGpsLocationRequestHandle?.cancel()
        activeGpsLocationRequestHandle = null
        gpsLocationState.update {
            it.copy(
                isLocating = false,
                isPermissionGranted = permissionGranted,
                isUsingCurrentLocation = false,
                latitude = null,
                longitude = null,
                locationFixElapsedRealtimeMillis = null,
                detectedNeighborhood = null,
                accuracyMeters = 0f,
                errorMessage = if (targetNeighborhood.isBlank()) {
                    "No GPS fix — your position is unknown. Type your district instead."
                } else {
                    "No GPS fix near $targetNeighborhood — your position is unknown. Type your district instead."
                }
            )
        }
    }

    fun dismissGpsBanner() {
        gpsLocationState.update { it.copy(isBannerDismissed = true) }
    }

    fun denyGpsPermission(requestId: Long): Boolean = gpsLocationRequestGate.complete(requestId) {
        activeGpsLocationRequestHandle?.cancel()
        activeGpsLocationRequestHandle = null
        gpsLocationState.update {
            it.copy(
                isLocating = false,
                isPermissionGranted = false,
                isUsingCurrentLocation = false,
                latitude = null,
                longitude = null,
                locationFixElapsedRealtimeMillis = null,
                detectedNeighborhood = null,
                accuracyMeters = 0f,
                errorMessage = "Location permission is needed for live GPS neighborhood matching."
            )
        }
    }

    /** Explicit user cancellation invalidates callbacks and never leaves an old point as a fallback. */
    fun cancelGpsLocationRequest() {
        gpsLocationRequestGate.invalidate {
            activeGpsLocationRequestHandle?.cancel()
            activeGpsLocationRequestHandle = null
            gpsLocationState.update {
                it.copy(
                    isLocating = false,
                    isPermissionGranted = LocationHelper.hasLocationPermission(appContext),
                    isUsingCurrentLocation = false,
                    latitude = null,
                    longitude = null,
                    locationFixElapsedRealtimeMillis = null,
                    detectedNeighborhood = null,
                    accuracyMeters = 0f,
                    errorMessage = "Location request cancelled. Your position is unknown. Try again or choose a district."
                )
            }
        }
    }

    /** Backgrounding cancels a live provider listener; a pending system permission prompt is untouched. */
    fun cancelGpsLocationReadForLifecycle(): Boolean {
        var cancelled = false
        gpsLocationRequestGate.cancelActiveIf {
            val handle = activeGpsLocationRequestHandle ?: return@cancelActiveIf false
            activeGpsLocationRequestHandle = null
            handle.cancel()
            gpsLocationState.update {
                it.copy(
                    isLocating = false,
                    isPermissionGranted = LocationHelper.hasLocationPermission(appContext),
                    isUsingCurrentLocation = false,
                    latitude = null,
                    longitude = null,
                    locationFixElapsedRealtimeMillis = null,
                    detectedNeighborhood = null,
                    accuracyMeters = 0f,
                    errorMessage = "Location request cancelled. Your position is unknown. Try again or choose a district."
                )
            }
            cancelled = true
            true
        }
        return cancelled
    }

    fun switchToManualDistrict(district: String) {
        gpsLocationRequestGate.invalidate {
            activeGpsLocationRequestHandle?.cancel()
            activeGpsLocationRequestHandle = null
            gpsLocationState.update {
                it.copy(
                    isLocating = false,
                    isUsingCurrentLocation = false,
                    latitude = null,
                    longitude = null,
                    locationFixElapsedRealtimeMillis = null,
                    detectedNeighborhood = null,
                    accuracyMeters = 0f,
                    errorMessage = null
                )
            }
        }
        setDistrict(district)
    }

    fun triggerAuthFlow(reasonDescription: String = "Unlock direct contact & verified credentials") {
        authPendingAction.value = reasonDescription
        isAuthModalOpen.value = true
    }

    /** Navigate back to the unified onboarding screen from MainScreen. */
    fun navigateToOnboarding() {
        isOnboardingCompleted.value = false
    }

    /** Called by OnboardingScreen to mark onboarding as completed after successful auth. */

    fun closeAuthModal() {
        isAuthModalOpen.value = false
        authPendingAction.value = null
    }

    fun completeOnboarding(
        phone: String,
        fullName: String,
        district: String,
        selectedRole: String
    ) {
        loginUser(
            phone = phone,
            fullName = fullName,
            district = district,
            initialRole = selectedRole
        )
    }

    fun loginUser(phone: String, fullName: String = "", district: String = "", initialRole: String = "CLIENT") {
        // C3: explicit authorisation — an empty/blank or invalid phone is never a completed
        // registration. Surface the error on the phone field and stop before any
        // profile, session, or server write happens.
        if (phone.isBlank()) {
            phoneError.value = "Enter your Mobile Money phone number to continue."
            return
        }
        if (!ProfileValidators.isValidPhone(phone)) {
            phoneError.value = "Enter a valid phone number (9-15 digits)."
            return
        }
        // A prior account's worker decision is not transferable to this sign-in attempt.
        workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState()
        val action = authPendingAction.value
        closeAuthModal()

        viewModelScope.launch {
            // AUTH-006 / C2: Always resolve a REAL Firebase UID before persisting a profile.
            // Previously a synthetic "user_<timestamp>" id was used whenever FirebaseAuth had
            // no current user yet, so the profile was written under an id that a later Google
            // sign-in (real Google UID) could never match — the user then looked brand new.
            // C2: no synthetic-ID fallback remains. When Firebase cannot supply a UID the
            // flow fails closed (error, no profile/session persisted) instead of forking
            // the identity under a throwaway id.
            // C2-1: the identity that owns a profile is the REAL Firebase UID of the
            // authenticated user. `signInAnonymously()` is deliberately NOT used as a
            // fallback here: a phone number alone (or no verification at all) must never mint
            // the identity that owns a profile or a session.
            val firebaseUser = firebaseService.getCurrentUser()
            val uid = firebaseUser?.uid?.takeIf { it.isNotBlank() }
            if (uid == null) {
                isAuthenticated.value = false
                authState.value = AuthState.SignedOut
                val error = "Verify your phone number to continue."
                authError.value = error
                phoneError.value = error
                return@launch
            }

            // C2-1: existing-account recognition is UID-scoped only.
            //
            // Previously this also adopted whatever Room row carried the same phone string
            // (and, failing that, the newest row on the device) and then copied it onto the
            // authenticated uid — including workerKycStatus / isWorkerActivated /
            // trainingCompleted. Knowing a phone number was therefore enough to inherit
            // another account's admin-granted worker state. A record that is not owned by
            // THIS uid is no longer evidence of anything: the user simply completes normal
            // onboarding under their verified identity.
            //
            // The two accepted sources are both keyed by the authenticated uid:
            // 1) the device-local Room row written under that uid, and
            // 2) the durable `users/{uid}` identity record (survives logout, app-data clear,
            //    reinstall and sign-in on another device).
            val existingByUid = repository.getUserProfile(uid).first()?.takeIf { it.id != DEMO_PROFILE_ID }
            val existingOnServer = if (existingByUid == null) {
                repository.fetchUserIdentityFromServer(uid)?.takeIf { it.id == uid && it.id != DEMO_PROFILE_ID }
            } else null
            val existing = existingByUid ?: existingOnServer

            // C2-1: worker privileges are never copied from a record that is not owned by this
            // authenticated uid (see resolveAuthenticatedProfile), so a phone match can never
            // hand over an approved worker's state.
            val identityProfile = resolveAuthenticatedProfile(
                authenticatedUid = uid,
                existing = existing,
                phone = phone,
                fullName = fullName,
                district = district,
                initialRole = initialRole
            )
            // Clear any Room-cached grant before opening the authenticated UI, then re-read each
            // server-owned decision. The profile mirror carries identity only, never these grants.
            val failClosedProfile = resolveWorkerPrivileges(
                identityProfile,
                FirebaseService.WorkerPrivileges.NONE
            )
            repository.saveUserProfile(failClosedProfile)
            // AUTH-002/AUTH-006: Mirror the identity record to Firestore so this account can
            // be recognised again after logout or on another device.
            repository.saveUserIdentityToServer(failClosedProfile)
            val profile = refreshWorkerPrivilegesFor(uid, failClosedProfile)
            if (profile == null) {
                isAuthenticated.value = false
                authState.value = AuthState.SignedOut
                authError.value = "Your account changed while verification status was checked. Sign in again."
                return@launch
            }
            isAuthenticated.value = true
            authState.value = AuthState.SignedIn
            currentUserPhone.value = profile.phoneNumber
            // GAP-008 AC2: record the age confirmation at REGISTRATION, not at KYC. It has to happen
            // here because `firestore.rules` now requires it before a resident may post a job, and a
            // resident may never touch KYC at all -- so anywhere later would leave every new account
            // unable to post. The client cannot write these fields itself: the rule refuses them, and
            // the callable stamps the server's clock.
            //
            // A failure is deliberately NOT fatal to registration. A caller offline at signup would
            // otherwise lose their whole sign-in over a field; instead they are registered and the
            // job-create rule refuses until `confirmAgeEligibility` succeeds, which is the safe
            // direction -- the gate holds, and the person can retry.
            val ageRefusal = firebaseService.confirmAgeEligibility()
            if (ageRefusal != null) {
                Log.w("SkillsExchangeViewModel", "Age confirmation not recorded at signup: $ageRefusal")
            }
            if (district.isNotBlank()) {
                setDistrict(district)
            }
            userRoleMode.value = if (profile.currentActiveMode == "WORKER") "Offer Skills" else "Hire a Neighbor"
            isOnboardingCompleted.value = true
            sessionManager.setOnboardingCompleted(true)

            // AUTH-002: Persist session
            val deviceId = sessionManager.getDeviceId(appContext)
            sessionManager.saveSession(
                isAuthenticated = true,
                phone = profile.phoneNumber,
                userId = profile.id,
                name = profile.fullName,
                district = profile.district,
                deviceId = deviceId,
                role = profile.currentActiveMode
            )
        }

        if (action?.startsWith("hire_") == true) {
            val providerId = action.substringAfter("hire_")
            val p = providers.value.find { it.id == providerId }
            if (p != null) {
                selectedProvider.value = p
                isQuickRequestOpen.value = true
            }
        } else if (action == "post_job") {
            isQuickRequestOpen.value = true
        }
    }

    // Google Sign-In handling
    /**
     * AUTH-002 / AUTH-006: Google sign-in with durable existing-user recognition.
     *
     * Callback contract: `onComplete(true)` = this is a NEW user and the caller must continue
     * into onboarding/profile setup. `onComplete(false)` = the account was recognised (or the
     * flow already completed), so no onboarding is required.
     *
     * Previously the recognition check also required a non-blank `fullName` and `district` on
     * the local Room row. Those are optional profile fields, so any user who had completed
     * onboarding without them was pushed back through onboarding on every sign-in.
     */
    fun loginWithGoogle(idToken: String, initialRole: String = "CLIENT", onComplete: (Boolean) -> Unit = {}) {
        viewModelScope.launch {
            val result = firebaseService.signInWithGoogle(idToken)
            if (result.isSuccess) {
                val user = result.getOrNull()
                // C2: the Firebase UID is the single authoritative identity. A blank UID
                // means sign-in did not actually complete — fail closed instead of writing
                // the profile under a "google_user" placeholder nobody can ever match.
                // C3: no phone is captured on the Google branch — carry the Firebase UID's
                // stored identity forward, but never invent a blank-phone profile for it.
                val uid = user?.uid
                if (uid.isNullOrBlank()) {
                    authError.value = "Google sign-in failed. Please try again."
                    onComplete(false)
                    return@launch
                }
                // A same-device cached approval is not a current server decision. Close the UI gate
                // immediately, before reading either the Room profile or durable identity record.
                workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState(ownerUid = uid, isLoading = true)

                // 1) Local profile row (fast path, survives while the install keeps its data).
                val localProfile = repository.getUserProfile(uid).first()?.takeIf { it.id != DEMO_PROFILE_ID }
                // 2) Durable Firestore identity record (survives logout, app-data clear,
                //    reinstall and sign-in on a different device).
                val serverProfile = if (localProfile == null) {
                    repository.fetchUserIdentityFromServer(uid)?.takeIf { it.id != DEMO_PROFILE_ID }
                } else null
                val existing = localProfile ?: serverProfile

                // Onboarding is ONLY required when we have never seen this account before.
                val isNewUser = existing?.isOnboardingCompleted != true

                if (!isNewUser && existing != null) {
                    // Recognised account — reuse the stored identity and go straight to the app.
                    // C3: never overwrite a stored legal name with the Google display name —
                    // the display name is only a last-resort filler for a blank stored name.
                    val restored = existing.copy(
                        id = uid,
                        fullName = existing.fullName.ifBlank { user?.displayName.orEmpty() },
                        updatedAtTimestamp = System.currentTimeMillis()
                    )
                    if (localProfile == null) {
                        repository.saveUserProfile(restored)
                        repository.saveUserIdentityToServer(restored)
                    }
                    completeAuthForExistingUser(uid, restored, onComplete)
                    return@launch
                }

                if (existing != null) {
                    // Identity exists but onboarding was never finished: keep the identity,
                    // continue to profile setup, and let the UI collect the missing fields.
                    repository.saveUserProfile(existing.copy(id = uid))
                    onComplete(true)
                    return@launch
                }

                // Genuinely unknown account — the caller runs role-specific onboarding.
                onComplete(true)
            } else {
                authError.value = "Google sign-in failed. Please try again."
                onComplete(false)
            }
        }
    }

    /**
     * AUTH-002: Finalizes an already-recognised sign-in — restores session state, closes the
     * auth modal, and replays any pending action (hire_<id> / post_job) the user triggered.
     *
     * Kept as a private helper so the Google, phone-OTP and restore paths cannot drift apart.
     */
    private suspend fun completeAuthForExistingUser(uid: String, profile: UserProfileEntity, onComplete: (Boolean) -> Unit) {
        val refreshedProfile = refreshWorkerPrivilegesFor(uid, profile)
        if (refreshedProfile == null) {
            isAuthenticated.value = false
            authState.value = AuthState.SignedOut
            authError.value = "Your account changed while verification status was checked. Sign in again."
            onComplete(false)
            return
        }
        isAuthenticated.value = true
        authState.value = AuthState.SignedIn
        currentUserPhone.value = refreshedProfile.phoneNumber
        setDistrict(refreshedProfile.district)
        userRoleMode.value = if (refreshedProfile.currentActiveMode == "WORKER") "Offer Skills" else "Hire a Neighbor"
        val deviceId = sessionManager.getDeviceId(appContext)
        sessionManager.saveSession(
            isAuthenticated = true,
            phone = refreshedProfile.phoneNumber,
            userId = uid,
            name = refreshedProfile.fullName,
            district = refreshedProfile.district,
            deviceId = deviceId,
            role = refreshedProfile.currentActiveMode
        )
        sessionManager.setOnboardingCompleted(true)
        isOnboardingCompleted.value = true
        val action = authPendingAction.value
        closeAuthModal()
        if (action?.startsWith("hire_") == true) {
            val providerId = action.substringAfter("hire_")
            val p = providers.value.find { it.id == providerId }
            if (p != null) {
                selectedProvider.value = p
                isQuickRequestOpen.value = true
            }
        } else if (action == "post_job") {
            isQuickRequestOpen.value = true
        }
        onComplete(false)
    }

    /**
     * LOC-003: Update worker operating district and coordinates
     */
    fun updateWorkerLocation(district: String, lat: Double?, lng: Double?, address: String? = null) {
        viewModelScope.launch {
            // C2-2 Fix #3 (F7): the location write targets the AUTHENTICATED UID's exact row.
            val user = currentUserByUid.value ?: return@launch
            // R10-P2-05: a write with no fix keeps the stored coordinates rather than replacing a real
            // position with a default that looks like Kampala city centre.
            if (lat == null || lng == null) {
                val updatedWithoutFix = user.copy(
                    district = district,
                    address = address,
                    updatedAtTimestamp = System.currentTimeMillis()
                )
                repository.saveUserProfile(updatedWithoutFix)
                setDistrict(district)
                return@launch
            }
            val updated = user.copy(
                district = district,
                latitude = lat,
                longitude = lng,
                address = address,
                updatedAtTimestamp = System.currentTimeMillis()
            )
            repository.saveUserProfile(updated)
            setDistrict(district)
        }
    }

    // ============ R09: consent, withdrawal and the subject-access export ============

    /**
     * R09-P2-02: what the privacy sheet is doing. It must not close on a consent that was never
     * written — "I Understand & Agree" is only honest once the server has a receipt.
     */
    val privacyConsentState = MutableStateFlow(PrivacyConsentState.IDLE)
    val privacyConsentMessage = MutableStateFlow<String?>(null)

    /** The policy revision this build quotes; the server validates whatever it is sent. */
    val privacyPolicyVersion: String get() = ConsentVersions.POLICY_VERSION

    fun resetPrivacyConsentState() {
        if (privacyConsentState.value == PrivacyConsentState.RECORDING) return
        privacyConsentState.value = PrivacyConsentState.IDLE
        privacyConsentMessage.value = null
    }

    /**
     * Record the account-level acceptance server-side, with the deadline the policy quotes.
     *
     * The three grants are the ones `REQUIRED_CONSENT_KEYS` names; the server rejects a receipt that
     * is missing any of them, so a partial acceptance cannot be stored as if it were complete.
     */
    fun acceptPrivacyPolicy() {
        if (privacyConsentState.value == PrivacyConsentState.RECORDING) return
        if (currentAuthenticatedUid() == null) {
            privacyConsentState.value = PrivacyConsentState.FAILED
            privacyConsentMessage.value =
                "Sign in first — we can only record an agreement against an account."
            return
        }
        privacyConsentState.value = PrivacyConsentState.RECORDING
        privacyConsentMessage.value = null
        viewModelScope.launch {
            when (val outcome = firebaseService.recordConsent(ConsentVersions.POLICY_VERSION)) {
                is ConsentOutcome.Recorded -> {
                    privacyConsentState.value = PrivacyConsentState.RECORDED
                    privacyConsentMessage.value =
                        "Agreement recorded (policy ${outcome.version}). You can withdraw it at any time."
                }
                is ConsentOutcome.Failed -> {
                    privacyConsentState.value = PrivacyConsentState.FAILED
                    privacyConsentMessage.value = outcome.message
                }
            }
        }
    }

    /**
     * REM-098: stop marketing without withdrawing the consent that governs the service.
     *
     * Kept separate from [withdrawConsent] because the two do different things to the person: one ends
     * their standing on the marketplace, the other stops a category of message. Bundling them would have
     * meant that declining marketing costs you your account, which is exactly the bundling §7 forbids.
     *
     * The state machine is the same one the consent screen already renders, so the user sees the result
     * where they made the choice rather than in a toast that can be missed.
     */
    fun withdrawOptionalConsent(purpose: String = ConsentVersions.MARKETING_PURPOSE) {
        if (privacyConsentState.value == PrivacyConsentState.RECORDING) return
        if (currentAuthenticatedUid() == null) return
        privacyConsentState.value = PrivacyConsentState.RECORDING
        privacyConsentMessage.value = null
        viewModelScope.launch {
            when (val outcome =
                firebaseService.withdrawOptionalConsent(ConsentVersions.POLICY_VERSION, purpose)) {
                is ConsentOutcome.Recorded -> {
                    privacyConsentState.value = PrivacyConsentState.IDLE
                    privacyConsentMessage.value =
                        "Marketing turned off. Your agreement to the terms and your account are unchanged."
                }
                is ConsentOutcome.Failed -> {
                    privacyConsentState.value = PrivacyConsentState.FAILED
                    privacyConsentMessage.value = outcome.message
                }
            }
        }
    }

    /**
     * R09: withdraw consent. The receipt stays and the revocation is added to it, so the history
     * proves both what was agreed and when the platform stopped relying on it.
     */
    fun withdrawConsent() {
        if (privacyConsentState.value == PrivacyConsentState.RECORDING) return
        if (currentAuthenticatedUid() == null) return
        privacyConsentState.value = PrivacyConsentState.RECORDING
        privacyConsentMessage.value = null
        viewModelScope.launch {
            when (val outcome =
                firebaseService.withdrawConsent(ConsentVersions.POLICY_VERSION, "withdrawn in app")) {
                is ConsentOutcome.Recorded -> {
                    privacyConsentState.value = PrivacyConsentState.IDLE
                    privacyConsentMessage.value = "Consent withdrawn. Your records are unchanged."
                }
                is ConsentOutcome.Failed -> {
                    privacyConsentState.value = PrivacyConsentState.FAILED
                    privacyConsentMessage.value = outcome.message
                }
            }
        }
    }

    // ============ Requirement 48: appealing a safety decision ============

    /**
     * The appeal screen's state.
     *
     * Kept here rather than in the composable because the outcome is a SERVER fact: whether the appeal was
     * sent is not something the screen can decide, and a person relying on it to lift a freeze must not be
     * shown a confirmation the server never gave.
     */
    data class SafetyAppealState(
        val enforcementRef: String = "",
        val statement: String = "",
        val restrictions: List<FirebaseService.SafetyRestrictionRow> = emptyList(),
        val isLoadingRestrictions: Boolean = false,
        val restrictionsErrorMessage: String? = null,
        val isSending: Boolean = false,
        val filedMessage: String? = null,
        val errorMessage: String? = null
    )

    private val _safetyAppeal = MutableStateFlow(SafetyAppealState())
    val safetyAppeal: StateFlow<SafetyAppealState> = _safetyAppeal.asStateFlow()

    /**
     * Whether the appeal sheet is showing.
     *
     * A separate flag rather than "the reference is non-empty": the sheet must OPEN with an empty field, which
     * is the thing the person has to fill in. Deriving visibility from content meant the screen was invisible
     * until the first character was typed -- into a field nobody could see.
     */
    private val _isSafetyAppealOpen = MutableStateFlow(false)
    val isSafetyAppealOpen: StateFlow<Boolean> = _isSafetyAppealOpen.asStateFlow()

    fun openSafetyAppeal(enforcementRef: String = "") {
        _safetyAppeal.value = SafetyAppealState(enforcementRef = enforcementRef)
        _isSafetyAppealOpen.value = true
        loadMySafetyRestrictions()
    }

    /** Load only the signed-in subject's own restrictions and appeal outcomes. */
    fun loadMySafetyRestrictions() {
        if (_safetyAppeal.value.isLoadingRestrictions) return
        _safetyAppeal.value = _safetyAppeal.value.copy(
            isLoadingRestrictions = true,
            restrictionsErrorMessage = null
        )
        viewModelScope.launch {
            try {
                firebaseService.getMySafetyRestrictions().fold(
                    onSuccess = { rows ->
                        _safetyAppeal.value = _safetyAppeal.value.copy(
                            restrictions = rows,
                            isLoadingRestrictions = false,
                            restrictionsErrorMessage = null
                        )
                    },
                    onFailure = { error ->
                        _safetyAppeal.value = _safetyAppeal.value.copy(
                            isLoadingRestrictions = false,
                            restrictionsErrorMessage = error.message ?: "Could not load your restrictions."
                        )
                    }
                )
            } finally {
                _safetyAppeal.value = _safetyAppeal.value.copy(isLoadingRestrictions = false)
            }
        }
    }

    /** Typing a reference must not re-open or reset the sheet -- it only updates the field. */
    fun setSafetyAppealReference(text: String) {
        _safetyAppeal.value = _safetyAppeal.value.copy(enforcementRef = text, errorMessage = null)
    }

    fun setSafetyAppealStatement(text: String) {
        _safetyAppeal.value = _safetyAppeal.value.copy(statement = text, errorMessage = null)
    }

    fun closeSafetyAppeal() {
        _safetyAppeal.value = SafetyAppealState()
        _isSafetyAppealOpen.value = false
    }

    /**
     * Send the appeal.
     *
     * The reference is required and is never invented: an appeal against a decision the person cannot name is
     * an appeal nobody can decide. `isSending` is cleared in a `finally` so a failed call cannot leave the
     * button disabled forever.
     */
    fun submitSafetyAppeal() {
        val state = _safetyAppeal.value
        if (state.isSending) return
        if (state.enforcementRef.isBlank()) {
            _safetyAppeal.value = state.copy(
                errorMessage = "Enter the reference from the message about your restriction."
            )
            return
        }
        _safetyAppeal.value = state.copy(isSending = true, errorMessage = null)
        viewModelScope.launch {
            try {
                when (val outcome = firebaseService.appealSafetyDecision(
                    enforcementRef = state.enforcementRef.trim(),
                    statement = state.statement
                )) {
                    is FirebaseService.AppealOutcome.Filed ->
                        _safetyAppeal.value = _safetyAppeal.value.copy(
                            isSending = false, filedMessage = outcome.message
                        )
                    is FirebaseService.AppealOutcome.Rejected ->
                        _safetyAppeal.value = _safetyAppeal.value.copy(
                            isSending = false, errorMessage = outcome.reason
                        )
                }
            } finally {
                _safetyAppeal.value = _safetyAppeal.value.copy(isSending = false)
            }
        }
    }

    // ============ Requirement 48: the operator's safety-appeal queue ============

    /**
     * The queue, the decision being composed, and the result.
     *
     * `actionable` is not recomputed here: the server sends it with a sentence explaining any block, and
     * this state stores it verbatim. A second copy of the conflict-of-interest rule on the client would
     * eventually disagree with the server's, and the disagreement would show as a button that fails.
     */
    data class SafetyAppealQueueState(
        val rows: List<FirebaseService.AppealQueueRow> = emptyList(),
        val isLoading: Boolean = false,
        val errorMessage: String? = null,
        val selected: FirebaseService.AppealQueueRow? = null,
        val rationale: String = "",
        val outcome: String = "OVERTURNED",
        val isDeciding: Boolean = false,
        val decisionMessage: String? = null
    )

    private val _safetyAppealQueue = MutableStateFlow(SafetyAppealQueueState())
    val safetyAppealQueue: StateFlow<SafetyAppealQueueState> = _safetyAppealQueue.asStateFlow()

    fun loadSafetyAppealQueue() {
        if (_safetyAppealQueue.value.isLoading) return
        _safetyAppealQueue.value = _safetyAppealQueue.value.copy(isLoading = true, errorMessage = null)
        viewModelScope.launch {
            try {
                firebaseService.getSafetyAppealQueue().fold(
                    onSuccess = { rows ->
                        _safetyAppealQueue.value = _safetyAppealQueue.value.copy(
                            rows = rows, isLoading = false, errorMessage = null
                        )
                    },
                    onFailure = { error ->
                        _safetyAppealQueue.value = _safetyAppealQueue.value.copy(
                            isLoading = false,
                            errorMessage = error.message ?: "Could not load appeals."
                        )
                    }
                )
            } finally {
                _safetyAppealQueue.value = _safetyAppealQueue.value.copy(isLoading = false)
            }
        }
    }

    fun selectAppealForDecision(row: FirebaseService.AppealQueueRow?) {
        _safetyAppealQueue.value = _safetyAppealQueue.value.copy(
            selected = row, rationale = "", decisionMessage = null
        )
    }

    fun setAppealOutcome(outcome: String) {
        _safetyAppealQueue.value = _safetyAppealQueue.value.copy(outcome = outcome)
    }

    fun setAppealRationale(text: String) {
        _safetyAppealQueue.value = _safetyAppealQueue.value.copy(rationale = text)
    }

    /**
     * Decide the selected appeal.
     *
     * The rationale is required and long, because the person receives it: an outcome with no reason is not
     * reviewable by the person whose income it controls. The server enforces the same minimum, so this is a
     * courtesy to the operator rather than the control.
     */
    fun decideSelectedAppeal() {
        val state = _safetyAppealQueue.value
        val row = state.selected ?: return
        if (state.isDeciding) return
        if (state.rationale.trim().length < 20) {
            _safetyAppealQueue.value = state.copy(
                errorMessage = "Give a reason of at least a sentence. The person receives it."
            )
            return
        }
        _safetyAppealQueue.value = state.copy(isDeciding = true, errorMessage = null)
        viewModelScope.launch {
            try {
                firebaseService.decideSafetyAppeal(
                    appealRef = row.appealRef,
                    outcome = state.outcome,
                    rationale = state.rationale.trim()
                ).fold(
                    onSuccess = { message ->
                        _safetyAppealQueue.value = _safetyAppealQueue.value.copy(
                            isDeciding = false,
                            selected = null,
                            rationale = "",
                            decisionMessage = message
                        )
                        loadSafetyAppealQueue()
                    },
                    onFailure = { error ->
                        _safetyAppealQueue.value = _safetyAppealQueue.value.copy(
                            isDeciding = false,
                            errorMessage = error.message ?: "The decision was not recorded."
                        )
                    }
                )
            } finally {
                _safetyAppealQueue.value = _safetyAppealQueue.value.copy(isDeciding = false)
            }
        }
    }

    /**
     * Requirement 50: the operator's queue of personal-data access requests.
     *
     * One state, one screen. There is no client-side "can I verify this" rule here on purpose: the row
     * carries the server's `actionable` and its sentence, and the screen renders them.
     */
    data class DataAccessQueueState(
        val rows: List<FirebaseService.AccessQueueRow> = emptyList(),
        val isLoading: Boolean = false,
        val errorMessage: String? = null,
        /** The row whose decision panel is open. Null means the list is showing. */
        val selected: FirebaseService.AccessQueueRow? = null
    )

    private val _dataAccessQueue = MutableStateFlow(DataAccessQueueState())
    val dataAccessQueue: StateFlow<DataAccessQueueState> = _dataAccessQueue.asStateFlow()

    fun loadDataAccessQueue() {
        if (_dataAccessQueue.value.isLoading) return
        _dataAccessQueue.value = _dataAccessQueue.value.copy(isLoading = true, errorMessage = null)
        viewModelScope.launch {
            try {
                firebaseService.getDataAccessQueue().fold(
                    onSuccess = { rows ->
                        _dataAccessQueue.value = _dataAccessQueue.value.copy(
                            rows = rows, isLoading = false, errorMessage = null
                        )
                    },
                    onFailure = { error ->
                        _dataAccessQueue.value = _dataAccessQueue.value.copy(
                            isLoading = false,
                            errorMessage = error.message ?: "Could not load requests."
                        )
                    }
                )
            } finally {
                _dataAccessQueue.value = _dataAccessQueue.value.copy(isLoading = false)
            }
        }
    }

    fun selectAccessRequest(row: FirebaseService.AccessQueueRow?) {
        _dataAccessQueue.value = _dataAccessQueue.value.copy(selected = row)
    }

    /**
     * Verify the selected request, naming the method identity was checked by.
     *
     * The method is required rather than defaulted, because "verified" with no account of HOW is the
     * difference between a control and a ritual: a copy of everything held about a person is authorised by
     * this one press, and a reviewer must be able to see what the officer actually checked.
     */
    fun verifySelectedAccessRequest(method: String) {
        val state = _dataAccessQueue.value
        val row = state.selected ?: return
        if (state.isLoading) return
        _dataAccessQueue.value = state.copy(isLoading = true, errorMessage = null)
        viewModelScope.launch {
            try {
                val (ok, message) = firebaseService.decideDataAccessRequest(
                    requestId = row.requestId,
                    action = "VERIFY",
                    method = method
                )
                if (ok) {
                    _dataAccessQueue.value = _dataAccessQueue.value.copy(
                        isLoading = false, selected = null, errorMessage = null
                    )
                    loadDataAccessQueue()
                } else {
                    _dataAccessQueue.value = _dataAccessQueue.value.copy(
                        isLoading = false,
                        errorMessage = message.ifBlank { "The decision was not recorded." }
                    )
                }
            } finally {
                _dataAccessQueue.value = _dataAccessQueue.value.copy(isLoading = false)
            }
        }
    }

    // ================== Item C: maintenance mode ==================

    /**
     * Current customer-visible service status plus the legacy operator draft state.
     *
     * The Android customer surface reads the status only; the server remains the authority for every
     * maintenance mutation. `statusAvailable` prevents a failed read from being presented as "all clear".
     */
    data class MaintenanceState(
        val pauses: List<FirebaseService.MaintenancePause> = emptyList(),
        val isLoading: Boolean = false,
        val statusAvailable: Boolean = false,
        val statusRefreshFailed: Boolean = false,
        val canManage: Boolean = false,
        val capability: String = "PAYMENTS",
        val reason: String = "",
        /** Hours from now, converted to an absolute instant at the moment the switch is thrown. */
        val endsInHours: Int = 3,
        val message: String? = null
    )

    private val _maintenance = MutableStateFlow(MaintenanceState())
    val maintenance: StateFlow<MaintenanceState> = _maintenance.asStateFlow()

    fun loadMaintenanceStatus() {
        if (_maintenance.value.isLoading) return
        _maintenance.value = _maintenance.value.copy(isLoading = true, statusRefreshFailed = false)
        viewModelScope.launch {
            try {
                firebaseService.getMaintenanceStatus().fold(
                    onSuccess = { view ->
                        _maintenance.value = _maintenance.value.copy(
                            pauses = view.pauses,
                            isLoading = false,
                            statusAvailable = true,
                            statusRefreshFailed = false,
                            // The server's answer, not an inference from the payload's shape.
                            canManage = view.canManage
                        )
                    },
                    onFailure = {
                        _maintenance.value = _maintenance.value.copy(
                            isLoading = false,
                            statusRefreshFailed = true
                        )
                    }
                )
            } finally {
                _maintenance.value = _maintenance.value.copy(isLoading = false)
            }
        }
    }

    fun setMaintenanceCapability(value: String) {
        _maintenance.value = _maintenance.value.copy(capability = value)
    }

    fun setMaintenanceReason(value: String) {
        _maintenance.value = _maintenance.value.copy(reason = value, message = null)
    }

    fun setMaintenanceEndsInHours(value: Int) {
        _maintenance.value = _maintenance.value.copy(endsInHours = value.coerceIn(1, 168))
    }

    /**
     * Throw the switch.
     *
     * The expected end is computed from the hour count AT THE MOMENT OF PRESSING, not when the screen was
     * opened: a form left open overnight would otherwise declare a window that was already over.
     */
    fun enterMaintenanceMode() {
        val state = _maintenance.value
        if (state.isLoading) return
        _maintenance.value = state.copy(isLoading = true, message = null)
        viewModelScope.launch {
            try {
                val expectedEndAt = System.currentTimeMillis() + state.endsInHours * 3_600_000L
                val (ok, message) = firebaseService.enterMaintenanceMode(
                    capability = state.capability,
                    reason = state.reason,
                    expectedEndAt = expectedEndAt
                )
                _maintenance.value = _maintenance.value.copy(
                    isLoading = false,
                    // The reason is kept on failure so the operator does not lose what they wrote; the
                    // server's sentence names what to fix.
                    message = message,
                    reason = if (ok) "" else _maintenance.value.reason
                )
                loadMaintenanceStatus()
            } finally {
                _maintenance.value = _maintenance.value.copy(isLoading = false)
            }
        }
    }

    fun exitMaintenanceMode(windowId: String) {
        if (windowId.isBlank()) return
        viewModelScope.launch {
            val (ok, message) = firebaseService.exitMaintenanceMode(windowId)
            _maintenance.value = _maintenance.value.copy(message = message)
            if (ok) loadMaintenanceStatus()
        }
    }

    // ================== Requirement 49: announcements ==================

    /**
     * What this account is being told, and whether it has said it read it.
     *
     * `isOpen` is separate from `items` on purpose: the banner is dismissible, but dismissal is not
     * acknowledgement. A CRITICAL notice collapses to a one-line badge rather than vanishing, because the
     * one announcement that matters must not be dismissible into invisibility.
     */
    data class AnnouncementsState(
        val items: List<FirebaseService.AnnouncementItem> = emptyList(),
        val isLoading: Boolean = false,
        val isOpen: Boolean = false,
        val errorMessage: String? = null
    )

    private val _announcements = MutableStateFlow(AnnouncementsState())
    val announcements: StateFlow<AnnouncementsState> = _announcements.asStateFlow()

    fun loadAnnouncements() {
        if (_announcements.value.isLoading) return
        _announcements.value = _announcements.value.copy(isLoading = true, errorMessage = null)
        viewModelScope.launch {
            try {
                firebaseService.getAnnouncements().fold(
                    onSuccess = { items ->
                        _announcements.value = _announcements.value.copy(
                            items = items, isLoading = false, errorMessage = null
                        )
                    },
                    onFailure = { error ->
                        _announcements.value = _announcements.value.copy(
                            isLoading = false,
                            errorMessage = error.message
                        )
                    }
                )
            } finally {
                _announcements.value = _announcements.value.copy(isLoading = false)
            }
        }
    }

    fun openAnnouncements() {
        _announcements.value = _announcements.value.copy(isOpen = true)
    }

    /**
     * Collapse the banner. NOT an acknowledgement, and it does not remove a CRITICAL notice from the badge:
     * a person who closes the list without reading a safety notice has not read it, and a product that
     * cannot tell the difference has no way to know the notice failed to land.
     */
    fun closeAnnouncements() {
        _announcements.value = _announcements.value.copy(isOpen = false)
    }

    /**
     * Record that one was read, and drop it from the banner only if the server accepted the receipt.
     *
     * Optimistically removing it would show a person a clean list while the platform's only evidence that
     * the notice reached anyone stayed at zero.
     */
    fun acknowledgeAnnouncement(announcementId: String) {
        viewModelScope.launch {
            val accepted = firebaseService.acknowledgeAnnouncement(announcementId)
            if (!accepted) {
                _announcements.value = _announcements.value.copy(
                    errorMessage = "We could not record that you saw this. Check your connection."
                )
                return@launch
            }
            _announcements.value = _announcements.value.copy(
                items = _announcements.value.items.map {
                    if (it.announcementId == announcementId) it.copy(acknowledged = true) else it
                },
                errorMessage = null
            )
        }
    }

    /**
     * The operator's side: drafting, publishing and withdrawing.
     *
     * A separate state from the reader's, because the two are used by different people for different
     * things and sharing one would let an operator's half-finished draft appear in a customer's list.
     */
    data class AnnouncementComposerState(
        val title: String = "",
        val body: String = "",
        val priority: String = "IMPORTANT",
        val audience: String = "EVERYONE",
        val district: String = "",
        /** Whole days from now. Converted to an absolute instant at publish, so a long-open form cannot post
         *  a window that has already half elapsed. */
        val startInDays: Int = 0,
        val runForDays: Int = 7,
        val isPublishing: Boolean = false,
        val message: String? = null,
        val history: List<FirebaseService.AnnouncementHistoryRow> = emptyList(),
        val isLoadingHistory: Boolean = false
    )

    private val _announcementComposer = MutableStateFlow(AnnouncementComposerState())
    val announcementComposer: StateFlow<AnnouncementComposerState> =
        _announcementComposer.asStateFlow()

    fun setAnnouncementTitle(value: String) {
        _announcementComposer.value = _announcementComposer.value.copy(title = value, message = null)
    }

    fun setAnnouncementBody(value: String) {
        _announcementComposer.value = _announcementComposer.value.copy(body = value, message = null)
    }

    fun setAnnouncementPriority(value: String) {
        _announcementComposer.value = _announcementComposer.value.copy(priority = value)
    }

    fun setAnnouncementAudience(value: String) {
        _announcementComposer.value = _announcementComposer.value.copy(
            audience = value,
            // Clearing the district when it stops being meaningful, so a district cannot ride along on an
            // EVERYONE announcement. The server refuses that combination; this stops the form making it.
            district = if (value == "DISTRICT") _announcementComposer.value.district else ""
        )
    }

    fun setAnnouncementDistrict(value: String) {
        _announcementComposer.value = _announcementComposer.value.copy(district = value)
    }

    fun setAnnouncementStartInDays(value: Int) {
        _announcementComposer.value = _announcementComposer.value.copy(
            startInDays = value.coerceAtLeast(0)
        )
    }

    fun setAnnouncementRunForDays(value: Int) {
        _announcementComposer.value = _announcementComposer.value.copy(runForDays = value.coerceAtLeast(1))
    }

    fun loadAnnouncementHistory() {
        if (_announcementComposer.value.isLoadingHistory) return
        _announcementComposer.value = _announcementComposer.value.copy(isLoadingHistory = true)
        viewModelScope.launch {
            try {
                firebaseService.listAnnouncementHistory().fold(
                    onSuccess = { rows ->
                        _announcementComposer.value = _announcementComposer.value.copy(
                            history = rows, isLoadingHistory = false
                        )
                    },
                    onFailure = {
                        _announcementComposer.value = _announcementComposer.value.copy(isLoadingHistory = false)
                    }
                )
            } finally {
                _announcementComposer.value = _announcementComposer.value.copy(isLoadingHistory = false)
            }
        }
    }

    /**
     * Publish what has been drafted.
     *
     * The window is computed from the day counts AT THE MOMENT OF PUBLISHING rather than stored when the
     * form was opened. A form left open overnight would otherwise publish a notice that was already
     * half over -- which is how an announcement about today's closure arrives after the closure.
     */
    fun publishAnnouncement() {
        val state = _announcementComposer.value
        if (state.isPublishing) return
        _announcementComposer.value = state.copy(isPublishing = true, message = null)
        viewModelScope.launch {
            val now = System.currentTimeMillis()
            val day = 86_400_000L
            try {
                val (ok, message) = firebaseService.publishAnnouncement(
                    title = state.title.trim(),
                    body = state.body.trim(),
                    priority = state.priority,
                    audience = state.audience,
                    startsAt = now + state.startInDays * day,
                    endsAt = now + state.startInDays * day + state.runForDays * day,
                    district = if (state.audience == "DISTRICT") state.district.trim() else ""
                )
                _announcementComposer.value = _announcementComposer.value.copy(
                    isPublishing = false,
                    message = message,
                    // The draft is cleared only on success, so a rejected publication does not lose what the
                    // operator wrote -- the server's message names what to fix.
                    title = if (ok) "" else _announcementComposer.value.title,
                    body = if (ok) "" else _announcementComposer.value.body
                )
                if (ok) {
                    loadAnnouncementHistory()
                    loadAnnouncements()
                }
            } finally {
                _announcementComposer.value = _announcementComposer.value.copy(isPublishing = false)
            }
        }
    }

    /** Withdraw one, with a reason the history keeps. */
    fun withdrawAnnouncement(announcementId: String, reason: String) {
        viewModelScope.launch {
            val (ok, message) = firebaseService.withdrawAnnouncement(announcementId, reason.trim())
            _announcementComposer.value = _announcementComposer.value.copy(message = message)
            if (ok) {
                loadAnnouncementHistory()
                loadAnnouncements()
            }
        }
    }

    // ============ Requirement 41: structured discovery filters ============

    /**
     * Criteria derived from the supported discovery inputs only. The cached Room projection has no current
     * public evidence for distance, identity approval, availability, ratings, completions, or published prices,
     * so those selectable controls are inactive. The upstream DAO still applies its legacy cached-KYC gate;
     * that mirror is not proof and is rendered as unconfirmed.
     */
    val discoveryFilter: StateFlow<com.example.data.WorkerFilter.Criteria> =
        filterState.map { shared ->
            com.example.data.WorkerFilter.Criteria(
                category = shared.category?.takeIf { it.isNotBlank() },
                district = shared.district.takeIf { it.isNotBlank() && it != "Current Location" },
                sort = com.example.data.WorkerFilter.Sort.RELEVANCE
            )
        }.stateIn(
            scope = viewModelScope,
            started = kotlinx.coroutines.flow.SharingStarted.WhileSubscribed(5_000),
            initialValue = com.example.data.WorkerFilter.Criteria()
        )

    /** Only category and district relaxations can be offered by the safe discovery criteria. */
    fun relaxDiscovery(reason: com.example.data.WorkerFilter.Reason) {
        when (reason) {
            com.example.data.WorkerFilter.Reason.LOCATION ->
                filterState.update { it.copy(district = "Current Location") }
            com.example.data.WorkerFilter.Reason.CATEGORY ->
                filterState.update { it.copy(category = null) }
            else -> Unit
        }
    }

    fun clearDiscoveryFilter() {
        filterState.update { it.copy(category = null) }
    }

    // ============ Requirement 38: invite codes (foundation, no rewards payable) ============

    val referralCode = MutableStateFlow<String?>(null)
    val referralSummary = MutableStateFlow<Map<String, Any?>>(emptyMap())
    val referralMessage = MutableStateFlow<String?>(null)
    val referralLoading = MutableStateFlow(false)

    fun loadReferrals() {
        if (currentAuthenticatedUid() == null) {
            referralCode.value = null
            referralMessage.value = "Sign in to see your invite code."
            return
        }
        referralLoading.value = true
        referralMessage.value = null
        viewModelScope.launch {
            referralCode.value = firebaseService.getMyReferralCode()
            referralSummary.value = firebaseService.getMyReferrals()
            referralLoading.value = false
        }
    }

    /**
     * Accept an invitation. On success the summary is reloaded rather than incremented locally: the count
     * is a server fact, and a local increment could show a referral that the attribution rules refused.
     */
    fun acceptReferral(code: String) {
        if (code.isBlank()) {
            referralMessage.value = "Enter the code from the person who invited you."
            return
        }
        viewModelScope.launch {
            referralLoading.value = true
            val (ok, message) = firebaseService.acceptReferral(code.trim().uppercase())
            referralMessage.value = message
            if (ok) referralSummary.value = firebaseService.getMyReferrals()
            referralLoading.value = false
        }
    }

    // ============ Requirement 37: saved workers ============

    /** The resident's saved workers, or empty. Empty is a real state the screen explains, not an error. */
    val savedWorkers = MutableStateFlow<List<Map<String, Any?>>>(emptyList())
    val savedWorkersLoading = MutableStateFlow(false)
    val savedWorkersMessage = MutableStateFlow<String?>(null)

    fun loadSavedWorkers() {
        if (currentAuthenticatedUid() == null) {
            savedWorkers.value = emptyList()
            savedWorkersMessage.value = "Sign in to see the workers you have saved."
            return
        }
        savedWorkersLoading.value = true
        savedWorkersMessage.value = null
        viewModelScope.launch {
            val rows = firebaseService.getSavedWorkers()
            savedWorkers.value = rows
            savedWorkersLoading.value = false
        }
    }

    /**
     * Save or unsave, then REFRESH from the server rather than flipping the local row.
     *
     * A local flip would show a saved state the server refused (a suspended worker cannot be saved), which
     * is the same class of defect as an export that reports success without a reference.
     */
    fun toggleSavedWorker(providerId: String, save: Boolean) {
        viewModelScope.launch {
            val (ok, message) = firebaseService.toggleSavedWorker(providerId, save)
            savedWorkersMessage.value = message
            if (ok) loadSavedWorkers()
        }
    }

    /**
     * Requirement 50: asking for a copy of your own information, which is what replaced the button.
     *
     * The old flow called `exportMyData` and handed the JSON straight to a share sheet. That is gone, and
     * so is the callable's willingness to answer it: the server now refuses unless the caller holds a
     * VERIFIED access request. The phone no longer mints copies — it asks, an officer confirms it is
     * really you, and the copy is produced against that request.
     *
     * The state here is deliberately smaller than the old export state. There is no "ready" and no
     * payload, because a request produces a REQUEST, not a file: the copy arrives through support once
     * identity has been confirmed. A state machine with a DONE that downloads something would put the
     * button back.
     */
    val dataAccessState = MutableStateFlow(DataAccessRequestState.IDLE)
    val dataAccessMessage = MutableStateFlow<String?>(null)
    val dataAccessRequestId = MutableStateFlow<String?>(null)

    fun resetDataAccessState() {
        if (dataAccessState.value == DataAccessRequestState.WORKING) return
        dataAccessState.value = DataAccessRequestState.IDLE
        dataAccessMessage.value = null
        dataAccessRequestId.value = null
    }

    /**
     * Ask for a copy. Free text is not required: the reason is a choice, so the platform records WHY
     * without asking a person to compose a sentence about their own data.
     */
    fun requestDataAccess(reason: String = "COPY_OF_MY_DATA") {
        if (dataAccessState.value == DataAccessRequestState.WORKING) return
        if (currentAuthenticatedUid() == null) {
            dataAccessState.value = DataAccessRequestState.FAILED
            dataAccessMessage.value = "Sign in first — we can only send information to the account holder."
            return
        }
        dataAccessState.value = DataAccessRequestState.WORKING
        dataAccessMessage.value = null
        viewModelScope.launch {
            val outcome = firebaseService.requestDataAccess(reason)
            dataAccessRequestId.value = outcome.first
            if (outcome.first == null) {
                dataAccessState.value = DataAccessRequestState.FAILED
                dataAccessMessage.value = outcome.second
            } else {
                dataAccessState.value = DataAccessRequestState.RECORDED
                dataAccessMessage.value = outcome.second
            }
        }
    }

    // ============ R06: account deletion (server-authoritative, ordered) ============

    /**
     * R06-P2-01 / R06-P2-02 / R06-P2-05: what the deletion dialog is doing right now.
     *
     * The dialog used to close itself the instant the button was tapped and then report either
     * nothing or "partially failed" — after the account was already gone. It now renders this state,
     * so it can only claim success once the server has confirmed the purge and the Firebase Auth user
     * has actually been removed.
     */
    val accountDeletionStep = MutableStateFlow(DeletionStep.CONFIRM)
    val accountDeletionMessage = MutableStateFlow<String?>(null)

    /** True once a Firebase code has been sent for the re-authentication step. */
    val accountDeletionCodeSent = MutableStateFlow(false)

    /** Called when the dialog opens: a fresh attempt never inherits the previous outcome. */
    fun resetAccountDeletionState() {
        if (accountDeletionStep.value == DeletionStep.PURGING) return
        accountDeletionStep.value = DeletionStep.CONFIRM
        accountDeletionMessage.value = null
        accountDeletionCodeSent.value = false
    }

    /**
     * R06-P2-01: permanently delete the signed-in account — but only in the order that can be
     * defended.
     *
     * 1. The server purges Firestore documents **and** Cloud Storage objects and reports counts.
     * 2. The Firebase Auth user is deleted only if that report says `complete` (see
     *    [AccountDeletionRules]).
     * 3. Local Room data and the session are cleared last.
     *
     * Any other outcome leaves the session intact and the dialog open, because a deleted identity
     * cannot finish removing its own data. The old code called `deleteCurrentUser()` unconditionally
     * and reported the failure afterwards.
     */
    fun permanentlyDeleteUserAccountAndData() {
        if (accountDeletionStep.value == DeletionStep.PURGING) return
        viewModelScope.launch {
            // C2-2 Fix #3 (F7): account deletion must target the AUTHENTICATED account. The UID
            // comes from FirebaseAuth only — the newest Room row is no longer consulted, so a stale
            // device profile can neither delete nor shield another account's data.
            val userId = currentAuthenticatedUid()
            if (userId == null) {
                accountDeletionStep.value = DeletionStep.FAILED
                accountDeletionMessage.value =
                    "Your session ended before deletion started. Sign in again and retry."
                return@launch
            }
            // Device-local preflight only, not a server gate. Recovery ownership can be unclear,
            // so any quote/dispute recovery on this device conservatively blocks this operation.
            // Pending job/photo/status data also blocks deletion: the server purge must not succeed
            // and then strand the only local copy behind a failed cache-clear guard.
            val localPreflight = try {
                repository.hasUnresolvedJobWork() to (
                    repository.hasLocalWalletHistory(userId) || repository.hasAnyLocalQuoteOrDisputeRecovery()
                )
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                accountDeletionStep.value = DeletionStep.FAILED
                accountDeletionMessage.value = "Cannot check local recovery records. Deletion has not started."
                return@launch
            }
            if (localPreflight.first) {
                accountDeletionStep.value = DeletionStep.FAILED
                accountDeletionMessage.value =
                    "Job or photo changes are not confirmed yet. Sync or review them before account deletion; local data was kept."
                return@launch
            }
            val localEvidence = localPreflight.second
            if (localEvidence) {
                accountDeletionStep.value = DeletionStep.FAILED
                accountDeletionMessage.value = "Local financial records require review before account deletion. Contact support."
                return@launch
            }
            // REM-024 / R06-P2-05: the server enforces the same five-minute window, but checking
            // here avoids a pointless round trip and points the user at the re-authentication step.
            if (!firebaseService.hasFreshAuthentication()) {
                accountDeletionStep.value = DeletionStep.REAUTH
                accountDeletionMessage.value = AccountDeletionRules.progressLabel(DeletionStep.REAUTH)
                return@launch
            }

            accountDeletionStep.value = DeletionStep.PURGING
            accountDeletionMessage.value = AccountDeletionRules.progressLabel(DeletionStep.PURGING)

            // Only jobs this account posted; the server re-verifies ownership of each id before it
            // deletes anything.
            val userJobIds = repository.jobs.first()
                .filter { it.postedByUid == userId }
                .map { it.id }

            when (val outcome = firebaseService.requestAccountDeletion(userJobIds)) {
                is AccountDeletionOutcome.Purged -> {
                    // R06-P2-04: drop this device's push token before the identity disappears.
                    deleteDevicePushToken()
                    if (!firebaseService.deleteCurrentUser()) {
                        // Data is gone but the sign-in survived: say exactly that, keep the session,
                        // and let the person retry (the purge is idempotent).
                        accountDeletionStep.value = DeletionStep.FAILED
                        accountDeletionMessage.value =
                            "Your records and photos were deleted, but this sign-in could not be " +
                                "removed. Sign in again and retry to finish removing the account."
                        return@launch
                    }
                    clearLocalStateAfterSignOut()
                    accountDeletionStep.value = DeletionStep.DONE
                    accountDeletionMessage.value = AccountDeletionRules.progressLabel(DeletionStep.DONE)
                    Log.i("ViewModel", "Account deletion completed (${outcome.storageDeleted} files, ${outcome.firestoreDocsDeleted} records)")
                }
                AccountDeletionOutcome.ReauthRequired -> {
                    accountDeletionStep.value = DeletionStep.REAUTH
                    accountDeletionMessage.value = AccountDeletionRules.progressLabel(DeletionStep.REAUTH)
                }
                is AccountDeletionOutcome.Incomplete -> {
                    accountDeletionStep.value = DeletionStep.FAILED
                    accountDeletionMessage.value = outcome.message
                }
                is AccountDeletionOutcome.Blocked -> {
                    // §8: not a failure to retry. Retrying changes nothing until the job, dispute,
                    // payout or refund is resolved, so the screen says which one and stays put.
                    accountDeletionStep.value = DeletionStep.FAILED
                    accountDeletionMessage.value = outcome.message
                }
                is AccountDeletionOutcome.Failed -> {
                    accountDeletionStep.value = DeletionStep.FAILED
                    accountDeletionMessage.value = outcome.message
                }
            }
        }
    }

    /**
     * R06-P2-05: refresh the five-minute window with a Google credential, then continue deleting.
     *
     * Re-authenticating keeps the same uid, so the purge targets the same account and the person does
     * not lose their place by being told to sign out and back in.
     */
    fun reauthenticateForAccountDeletionWithGoogle(idToken: String) {
        viewModelScope.launch {
            accountDeletionMessage.value = "Checking it is you…"
            firebaseService.reauthenticateWithGoogle(idToken)
                .onSuccess {
                    accountDeletionCodeSent.value = false
                    permanentlyDeleteUserAccountAndData()
                }
                .onFailure { error ->
                    accountDeletionStep.value = DeletionStep.REAUTH
                    accountDeletionMessage.value = IdentityLinkRules.reauthMessage(error)
                }
        }
    }

    /** R06-P2-05: send a Firebase code to the account's own number for the re-authentication step. */
    fun startAccountDeletionPhoneReauth(phoneNumber: String) {
        viewModelScope.launch {
            accountDeletionMessage.value = "Sending a code…"
            firebaseService.sendPhoneVerificationCode(phoneNumber)
                .onSuccess {
                    accountDeletionCodeSent.value = true
                    accountDeletionStep.value = DeletionStep.REAUTH
                    accountDeletionMessage.value = "Enter the 6-digit code we sent to your phone."
                }
                .onFailure { error ->
                    accountDeletionStep.value = DeletionStep.REAUTH
                    accountDeletionMessage.value = IdentityLinkRules.reauthMessage(error)
                }
        }
    }

    /** R06-P2-05: exchange the code for a fresh `auth_time`, then continue deleting. */
    fun confirmAccountDeletionPhoneReauth(code: String) {
        viewModelScope.launch {
            accountDeletionMessage.value = "Checking it is you…"
            firebaseService.reauthenticateWithPhoneCode(code)
                .onSuccess {
                    accountDeletionCodeSent.value = false
                    permanentlyDeleteUserAccountAndData()
                }
                .onFailure { error ->
                    accountDeletionStep.value = DeletionStep.REAUTH
                    accountDeletionMessage.value = IdentityLinkRules.reauthMessage(error)
                }
        }
    }

    /**
     * R06-P2-04: forget this device's FCM token, locally and server-side.
     *
     * The token is a device credential that keeps delivering another person's notifications after
     * sign-out, so it is deleted while the session can still prove ownership.
     */
    private suspend fun deleteDevicePushToken() {
        (appContext.getSystemService(android.content.Context.NOTIFICATION_SERVICE) as? android.app.NotificationManager)?.cancelAll()
        val token = fcmToken.value
        firebaseService.clearMyPushTokens(token)
        withContext(Dispatchers.Main) {
            suspendCancellableCoroutine<Unit> { continuation ->
                SkillsExchangeMessagingService.deleteToken {
                    if (continuation.isActive) continuation.resume(Unit)
                }
            }
        }
        fcmToken.value = null
    }

    /**
     * R06-P2-03: attach Google sign-in to the account that is already signed in.
     *
     * One person, one uid, one wallet: a second Google account must not silently create a second
     * profile, so the result is reported back to the UI as text instead of being swallowed.
     */
    fun linkGoogleAccount(idToken: String, onResult: (String) -> Unit) {
        viewModelScope.launch {
            val result = firebaseService.linkGoogleAccount(idToken)
            onResult(IdentityLinkRules.linkMessage(result))
        }
    }

    /** Shared teardown for sign-out and completed deletion; never runs before the server agrees. */
    private suspend fun clearLocalStateAfterSignOut() {
        repository.clearAllUserData()
        sessionManager.clearSession()
        stopAvailabilityPublisher()
        setWorkerTemporaryPause(null, System.currentTimeMillis())
        isAvailabilityActionPending.value = false
        authState.value = AuthState.SignedOut
        isAuthenticated.value = false
        authError.value = null
        currentUserPhone.value = null
        selectedProvider.value = null
        selectedJob.value = null
        isAuthModalOpen.value = false
        authPendingAction.value = null
        workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState()
        trainingReadGeneration++
        trainingAuthorityState.value = TrainingAuthorityState()
        fcmToken.value = null
        hasNotificationPermission.value = false
        userRoleMode.value = "Hire a Neighbor"
        // R09: consent and export state belong to the account that produced them.
        privacyConsentState.value = PrivacyConsentState.IDLE
        privacyConsentMessage.value = null
        dataAccessState.value = DataAccessRequestState.IDLE
        dataAccessMessage.value = null
        dataAccessRequestId.value = null
    }

    // --- REG-003: WORKER BACKUP CONTACT ---
    /**
     * Saves the signed-in user's backup contact (name + phone).
     *
     * DECISION: updates are IMMEDIATE — contact metadata follows the same path as other
     * profile edits (district, mode); the existing KYC review queue applies only to
     * identity documents. Writes always target [currentUserByUid]'s own Room row and Firestore
     * `users/{uid}` (owner-only write rule), so one user can never modify another user's
     * backup contact. Never touches the guarantors tables: a backup contact is NOT a
     * guarantor.
     *
     * C2-2 Fix #3 (F7): the target row is resolved from the authenticated Firebase UID
     * ([currentUserByUid]) instead of "whatever profile row is newest on this device".
     */
    fun saveBackupContact(name: String, phone: String) {
        viewModelScope.launch {
            val user = currentUserByUid.value
            val blocker = ProfileValidators.backupContactSaveBlocker(
                isAuthenticated = isAuthenticated.value,
                hasOwnProfile = user != null && user.id != DEMO_PROFILE_ID,
                primaryPhone = user?.phoneNumber.orEmpty(),
                backupName = name,
                backupPhone = phone
            )
            if (blocker != null) {
                backupContactError.value = blocker
                return@launch
            }
            backupContactError.value = null
            profileSettingsSuccess.value = null
            val updated = user!!.copy(
                backupContactName = name.trim(),
                backupContactPhone = phone.trim(),
                updatedAtTimestamp = System.currentTimeMillis()
            )
            repository.saveUserProfile(updated)
            repository.saveUserIdentityToServer(updated)
            profileSettingsSuccess.value = "Backup contact saved."
        }
    }

    // --- H5 (SKILL-003 wiring): WORKER TRADE SKILLS ---
    /** Picker visibility for the trade-skills section of ProfileSettingsSheet. */
    val isSkillPickerOpen = MutableStateFlow(false)
    /** Last skills-save error, shown inline in the sheet. Null = no error. */
    val workerSkillsError = MutableStateFlow<String?>(null)

    /**
     * Persists the picker-confirmed skills on the signed-in user's OWN profile row
     * (Room + Firestore mirror) via [repository.saveWorkerSkills], which fails
     * closed on no-auth, wrong-row, or catalog-invalid input. Never touches KYC,
     * activation, or training state — skills are catalog metadata, not credentials.
     */
    fun saveWorkerSkills(primarySkill: String, additionalSkills: List<String>) {
        viewModelScope.launch {
            val user = currentUserByUid.value
            if (!isAuthenticated.value || user == null || user.id == DEMO_PROFILE_ID) {
                workerSkillsError.value = "Sign in to save your trade skills."
                return@launch
            }
            workerSkillsError.value = null
            val ok = repository.saveWorkerSkills(primarySkill, additionalSkills)
            if (ok) {
                isSkillPickerOpen.value = false
                profileSettingsSuccess.value = "Trade skills saved."
            } else {
                workerSkillsError.value =
                    "Could not save those skills. Check they belong to one trade family and try again."
            }
        }
    }

    // --- REG-004: WORKER PROFILE PHOTO ---
    fun selectPendingProfilePhoto(uri: Uri?) {
        if (uri == null) {
            clearPendingProfilePhoto()
            return
        }
        pendingProfilePhotoUri.value = uri
        profilePhotoError.value = null
        profileSettingsSuccess.value = null
    }

    fun clearPendingProfilePhoto() {
        pendingProfilePhotoUri.value = null
        profilePhotoError.value = null
    }

    fun clearProfileSettingsMessages() {
        profilePhotoError.value = null
        backupContactError.value = null
        profileSettingsSuccess.value = null
    }

    /**
     * INT-012: request a correction to one correctable field of the caller's own record.
     *
     * A request, not an edit: the server reads the current value itself, validates the field, and
     * an operator decides. The UI therefore never writes a corrected value locally -- [Requested]
     * carries the request id so the person can withdraw it while it is still open.
     */
    fun requestDataCorrection(field: String, requestedValue: String, explanation: String) {
        if (dataCorrectionState.value is DataCorrectionUiState.Submitting) return
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            dataCorrectionState.value = DataCorrectionUiState.Failed("Sign in to request a correction.")
            return
        }
        val generation = ++dataCorrectionGeneration
        viewModelScope.launch {
            dataCorrectionState.value = DataCorrectionUiState.Submitting
            val outcome = repository.requestDataCorrection(field, requestedValue, explanation)
            if (generation != dataCorrectionGeneration || currentAuthenticatedUid() != actorUid) return@launch
            dataCorrectionState.value = when (outcome) {
                is DataCorrectionOutcome.Requested ->
                    DataCorrectionUiState.Requested(outcome.requestId, outcome.dueAtMillis)
                is DataCorrectionOutcome.Withdrawn ->
                    DataCorrectionUiState.Withdrawn(outcome.requestId)
                is DataCorrectionOutcome.Rejected ->
                    DataCorrectionUiState.Failed(outcome.message)
            }
        }
    }

    /** INT-012: withdraw your own still-open correction request. */
    fun withdrawDataCorrection(requestId: String) {
        if (dataCorrectionState.value is DataCorrectionUiState.Submitting) return
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            dataCorrectionState.value = DataCorrectionUiState.Failed("Sign in to withdraw a correction request.")
            return
        }
        val generation = ++dataCorrectionGeneration
        viewModelScope.launch {
            dataCorrectionState.value = DataCorrectionUiState.Submitting
            val outcome = repository.withdrawDataCorrection(requestId)
            if (generation != dataCorrectionGeneration || currentAuthenticatedUid() != actorUid) return@launch
            dataCorrectionState.value = when (outcome) {
                is DataCorrectionOutcome.Requested ->
                    DataCorrectionUiState.Requested(outcome.requestId, outcome.dueAtMillis)
                is DataCorrectionOutcome.Withdrawn ->
                    DataCorrectionUiState.Withdrawn(outcome.requestId)
                is DataCorrectionOutcome.Rejected ->
                    DataCorrectionUiState.Failed(outcome.message)
            }
        }
    }

    /** INT-012: clear a correction outcome once it has been read or the sheet closes. */
    fun resetDataCorrectionState() {
        dataCorrectionGeneration++
        dataCorrectionState.value = DataCorrectionUiState.Idle
    }

    /**
     * Uploads the pending gallery selection to Firebase Storage `avatars/{uid}/`
     * (owner-only write, public read) and stores the returned download URL on the user's
     * own profile in Room + Firestore. Replaces any previous photo by overwriting the
     * stored URL. Fails closed when signed out, when the profile is the demo placeholder,
     * when no image is selected, or when Storage is unavailable/offline.
     */
    fun uploadPendingProfilePhoto() {
        viewModelScope.launch {
            // C2-2 Fix #3 (F7): the uploaded avatar is written to the authenticated UID's row.
            val user = currentUserByUid.value
            val uri = pendingProfilePhotoUri.value
            val blocker = ProfileValidators.photoUploadBlocker(
                isAuthenticated = isAuthenticated.value,
                hasOwnProfile = user != null && user.id != DEMO_PROFILE_ID,
                hasPendingImage = uri != null
            )
            if (blocker != null) {
                profilePhotoError.value = blocker
                return@launch
            }
            profilePhotoError.value = null
            profileSettingsSuccess.value = null
            isUploadingProfilePhoto.value = true
            val downloadUrl = firebaseService.uploadProfilePhoto(user!!.id, uri!!)
            if (downloadUrl == null) {
                isUploadingProfilePhoto.value = false
                profilePhotoError.value =
                    "Photo upload failed. Check your connection and try again."
                return@launch
            }
            val updated = user.copy(
                avatarUrl = downloadUrl,
                updatedAtTimestamp = System.currentTimeMillis()
            )
            repository.saveUserProfile(updated)
            repository.saveUserIdentityToServer(updated)
            pendingProfilePhotoUri.value = null
            isUploadingProfilePhoto.value = false
            profileSettingsSuccess.value = "Profile photo updated."
        }
    }

    // --- MODULE 2: KYC IDENTITY & GATED CAPABILITIES ---
    /**
     * REG-002: submit identity documents for admin review — the write that was missing.
     *
     * Uploaded paths are private to `users/{uid}/guarantors/`. An owner-only server snapshot selects
     * initial filing or exact-revision CHANGES_REQUIRED correction. State follows the server answer: a
     * submission the rules refused, or that the network dropped, must not tell the worker they are
     * under review.
     */
    val kycSubmissionState = MutableStateFlow<KycSubmissionUiState>(KycSubmissionUiState.Idle)

    fun submitKycDocuments(
        photoUris: List<android.net.Uri>,
        dateOfBirth: String,
        adultConfirmed: Boolean
    ) {
        if (kycSubmissionState.value is KycSubmissionUiState.Submitting) return
        viewModelScope.launch {
            val uid = currentAuthenticatedUid()
            if (uid == null) {
                kycSubmissionState.value =
                    KycSubmissionUiState.Failed("Sign in first — documents are filed against your account.")
                return@launch
            }
            // GAP-008: refuse to FILE an application the server will refuse to approve. The decision
            // that counts is server-side in `reviewWorkerApplication`; this is the same rule applied
            // early so the worker learns now rather than after a review. It is deliberately a copy of
            // the SHAPE (format and affirmation), not of the age arithmetic -- duplicating the
            // leap-year logic in Kotlin is how two implementations start disagreeing.
            if (!ISO_DATE.matches(dateOfBirth)) {
                kycSubmissionState.value = KycSubmissionUiState.Failed(
                    "Enter your date of birth as YYYY-MM-DD."
                )
                return@launch
            }
            if (!adultConfirmed) {
                kycSubmissionState.value = KycSubmissionUiState.Failed(
                    "You must confirm that you are 18 or older to work through Skills Exchange."
                )
                return@launch
            }
            if (photoUris.isEmpty()) {
                kycSubmissionState.value =
                    KycSubmissionUiState.Failed("Attach at least one photo of your ID before submitting.")
                return@launch
            }
            kycSubmissionState.value = KycSubmissionUiState.Submitting
            // Fetch authority before uploading; never infer "absent" from a failed state request.
            val current = firebaseService.getMyKycSubmissionState()
            if (current == null || currentAuthenticatedUid() != uid) {
                kycSubmissionState.value = KycSubmissionUiState.Failed(
                    "Could not confirm your current application. Check your connection and application status."
                )
                return@launch
            }
            if (current.exists && current.status != "CHANGES_REQUIRED") {
                kycSubmissionState.value = KycSubmissionUiState.Failed(
                    "An application already exists. Check its review status; no new documents were submitted."
                )
                return@launch
            }
            val expectedRevision = if (current.exists) current.revision else null
            // Upload first, submit second: a path only exists once the bytes are stored, and the
            // document must never name a path that has nothing behind it. A failed upload aborts
            // with nothing filed, rather than filing a partial application the reviewer cannot read.
            val paths = photoUris.map { uri ->
                firebaseService.uploadKycVerificationPhoto(uri)
                    ?: run {
                        kycSubmissionState.value = KycSubmissionUiState.Failed(
                            "A document could not be uploaded. Nothing was submitted — try again."
                        )
                        return@launch
                    }
            }
            if (currentAuthenticatedUid() != uid) {
                kycSubmissionState.value = KycSubmissionUiState.Failed("Your account changed. Sign in again before submitting.")
                return@launch
            }
            val written = repository.submitWorkerKycApplication(paths, dateOfBirth, adultConfirmed, expectedRevision)
            if (!written) {
                kycSubmissionState.value = KycSubmissionUiState.Failed(
                    "We could not confirm submission. Check your connection and retry, or check your application status."
                )
                return@launch
            }
            // Only now is "submitted for review" true.
            repository.recordWorkerKycSubmitted(uid)
            currentUserByUid.value?.takeIf { it.id == uid }?.let { profile ->
                refreshWorkerPrivilegesFor(uid, profile)
            }
            kycSubmissionState.value = KycSubmissionUiState.Submitted
        }
    }

    fun resetKycSubmissionState() {
        kycSubmissionState.value = KycSubmissionUiState.Idle
    }

    // --- MODULE 3: MOBILE MONEY (MOMO) PAYMENT ENGINE ---
    /**
     * Payment UI state. Collection initiation and status lookup currently fail closed in
     * FirebaseService; NEEDS_ATTENTION can be a local safety warning, not a provider result.
     * No local success or HTTP 202 is proof of funds.
     */
    private val _momoPaymentState = MutableStateFlow<MoMoPaymentUiState?>(null)
    val momoPaymentState: StateFlow<MoMoPaymentUiState?> = _momoPaymentState.asStateFlow()

    /** Entry point retained for callers; FirebaseService currently refuses new collections locally. */
    fun initiateMoMoEscrowPayment(
        jobId: String,
        amountUgx: Double,
        phone: String,
        provider: String = "MTN_MOMO",
        onIntentCreated: (MoMoPaymentIntent) -> Unit,
        onCollectionFailed: (code: String?, message: String?) -> Unit = { _, _ -> }
    ) {
        viewModelScope.launch {
            val result = firebaseService.initiateMoMoCollection(jobId, amountUgx, phone)
            if (result.success) {
                _momoPaymentState.value = MoMoPaymentUiState(
                    phase = MoMoPaymentPhase.PENDING,
                    transactionRef = result.transactionRef,
                    message = result.message
                        ?: "Payment request sent. Approve on your handset; funds are NOT yet in escrow."
                )
                onIntentCreated(
                    MoMoPaymentIntent(
                        transactionId = result.transactionRef ?: "PENDING",
                        amount = amountUgx,
                        currency = "UGX",
                        momoNumber = phone,
                        provider = provider,
                        status = result.status ?: "PENDING",
                        referenceMessage = result.message
                            ?: "Payment request sent. Approve on your handset; funds are NOT yet in escrow."
                    )
                )
                result.transactionRef?.let { pollTrustedMoMoCollectionStatus(it) }
            } else {
                // A callable error may follow a provider request. Do not claim collection failed
                // or invite a retry without checking the provider status.
                _momoPaymentState.value = MoMoPaymentUiState(
                    phase = MoMoPaymentPhase.NEEDS_ATTENTION,
                    transactionRef = result.transactionRef,
                    message = result.message ?: "Payment status is unknown. Do not retry until it is checked."
                )
                onIntentCreated(
                    MoMoPaymentIntent(
                        transactionId = result.transactionRef ?: "UNKNOWN",
                        amount = amountUgx,
                        currency = "UGX",
                        momoNumber = phone,
                        provider = provider,
                        status = "UNKNOWN",
                        referenceMessage = result.message ?: "Payment status is unknown. Do not retry until it is checked."
                    )
                )
                onCollectionFailed(result.errorCode, result.message)
                result.transactionRef?.let { pollTrustedMoMoCollectionStatus(it) }
            }
        }
    }

    /**
     * REM-061: the last settlement a push reported, or null.
     *
     * Read straight from [CollectionSettlementBus] rather than mirrored into a second flow. The bus
     * exists because the messaging service cannot hold a ViewModel; a copy here would be a second
     * source of truth that the poll and the sheet could disagree about.
     */
    private val collectionSettledByPush: StateFlow<CollectionSettlementBus.Settlement?> =
        CollectionSettlementBus.settled

    /**
     * REM-061: the fallback poll, and only the fallback.
     *
     * The settlement push is the primary signal now (`MOMO_COLLECTION_SETTLED` arrives through
     * [onCollectionSettledPush]) and this loop stops the moment one lands: there is no reason to ask
     * the backend a question the answer to which is already in hand. It still exists because FCM is
     * best-effort and a user can have notifications off, and a payment screen that silently stopped
     * checking would leave a payer with no way to learn their money moved.
     *
     * The bound is 8 attempts 5 seconds apart -- forty seconds -- not a magic `repeat(8)`. Past that
     * the provider has not told us anything, and the honest state is the "check it" message the
     * caller already shows.
     */
    private suspend fun pollTrustedMoMoCollectionStatus(transactionRef: String) {
        repeat(MOMO_STATUS_POLL_ATTEMPTS) {
            // Abandoned the instant a push has already settled this transaction. Checked before the
            // delay so a push arriving during a sleep is not followed by one more request.
            if (collectionSettledByPush.value?.transactionRef == transactionRef) return
            delay(MOMO_STATUS_POLL_INTERVAL_MS)
            val statusResult = firebaseService.getMoMoCollectionStatus(transactionRef)
            if (statusResult.status == null) {
                // Backend unreachable / permission / config failure: keep the last known
                // state and surface that the check failed. NEVER treat as successful.
                val current = _momoPaymentState.value ?: return
                _momoPaymentState.value = current.copy(
                    message = "Status check failed — payment NOT confirmed. " +
                        (statusResult.message ?: "Please try again shortly.")
                )
                return
            }
            val phase = mapBackendStatusToPhase(statusResult.status, statusResult.escrowLocked)
            _momoPaymentState.value = MoMoPaymentUiState(
                phase = phase,
                transactionRef = statusResult.transactionRef ?: transactionRef,
                message = safeMoMoStatusMessage(statusResult.status, statusResult.escrowLocked, statusResult.message)
            )
            if (phase != MoMoPaymentPhase.PENDING) return
        }
    }

    /** PAY-002: drop the payment state when the payment sheet closes. */
    fun clearMoMoPaymentState() {
        _momoPaymentState.value = null
        // REM-061: a settlement belongs to the payment that just closed. Leaving it on the bus would
        // make the next collection read somebody else's outcome -- the ids are compared before use,
        // but clearing here is what keeps "compared and equal" from ever being coincidental.
        CollectionSettlementBus.clear()
    }

    /**
     * REM-061: fold a settlement that arrived by push into the state the payment sheet renders.
     *
     * The mapping reuses [mapBackendStatusToPhase] rather than translating the four terminal strings
     * again: a second translation is a second opinion about whether a payment succeeded, and this app
     * has already been burned once by a screen that was more optimistic than the backend.
     *
     * A settlement for a DIFFERENT transaction than the one on screen is ignored -- two payment
     * sheets can be open in a session, and adopting the wrong one would tell a payer their money
     * moved when it did not.
     */
    fun adoptPushedSettlement() {
        val settlement = CollectionSettlementBus.settled.value ?: return
        val current = _momoPaymentState.value
        // No sheet is open: the push is still evidence, so leave it on the bus for the sheet that
        // opens next rather than discarding it.
        if (current == null) return
        if (current.transactionRef == null || current.transactionRef != settlement.transactionRef) return
        _momoPaymentState.value = MoMoPaymentUiState(
            phase = mapBackendStatusToPhase(settlement.status, settlement.escrowLocked),
            transactionRef = settlement.transactionRef,
            message = safeMoMoStatusMessage(settlement.status, settlement.escrowLocked, null)
        )
    }

    // --- MODULE 4: SMS FALLBACK DISPATCH ---
    fun getDistrictJobStatsForProvider(providerId: String): Map<String, Int> {
        return jobs.value
            .filter { it.assignedProviderId == providerId }
            .groupBy { it.district }
            .mapValues { it.value.size }
    }

    // R05-P2-01: `triggerSmsAlertToOfflineWorkers` is gone with the device SMS stub that backed it.
    // Radius SMS dispatch is server-side (`onJobCreated`); the client cannot deliver an SMS and must
    // not be able to claim it did.

    fun saveGuarantors(workerKycId: String, guarantors: List<com.example.data.db.GuarantorEntity>) {
        viewModelScope.launch {
            repository.deleteGuarantorsForWorker(workerKycId)
            repository.insertGuarantors(guarantors)
        }
    }

    suspend fun isValidGuarantorCount(workerKycId: String): Boolean {
        return repository.validateGuarantorCount(workerKycId)
    }

    // ── REG-002: Guarantor verification (two guarantors + group photograph) ───────────────

    /** Whether the guarantor submission sheet is open. */
    var guarantorVerificationOpen by mutableStateOf(false)
        private set

    /** Saved (0–2) guarantors, so a partially completed form resumes after an app restart. */
    var guarantorDrafts by mutableStateOf<List<com.example.data.db.GuarantorEntity>>(emptyList())
        private set

    /** Content URI or Storage path of the group photograph — empty until one is picked. */
    var guarantorGroupPhotoSource by mutableStateOf("")
        private set

    var guarantorSubmissionPending by mutableStateOf(false)
        private set

    /** Validation or network reason the last submission did not go through. */
    var guarantorSubmissionError by mutableStateOf<String?>(null)
        private set

    /** Confirmation shown by the sheet ("submitted" / "draft saved"). */
    var guarantorSubmissionMessage by mutableStateOf<String?>(null)
        private set

    /** Opens the sheet and restores drafts; [currentGroupPhotoPath] is what is already filed. */
    fun openGuarantorVerification(currentGroupPhotoPath: String) {
        // C2-2 Fix #3 (F7): drafts are read for the AUTHENTICATED uid only.
        val userId = currentAuthenticatedUid() ?: return
        viewModelScope.launch {
            guarantorDrafts = repository.getGuarantorsOnce(userId)
            guarantorGroupPhotoSource = currentGroupPhotoPath
            guarantorSubmissionError = null
            guarantorSubmissionMessage = null
            guarantorVerificationOpen = true
        }
    }

    fun closeGuarantorVerification() {
        guarantorVerificationOpen = false
    }

    fun onGuarantorDraftsChanged(
        drafts: List<com.example.data.db.GuarantorEntity>,
        groupPhotoSource: String
    ) {
        guarantorDrafts = drafts
        guarantorGroupPhotoSource = groupPhotoSource
    }

    /** Saves the form as a draft — photos stay on the device until the worker submits. */
    fun saveGuarantorDraft() {
        // C2-2 Fix #3 (F7): drafts are saved under the AUTHENTICATED uid only.
        val userId = currentAuthenticatedUid() ?: return
        val drafts = guarantorDrafts
        val groupPhoto = guarantorGroupPhotoSource
        viewModelScope.launch {
            repository.saveGuarantorDraft(userId, drafts, groupPhoto)
            guarantorSubmissionMessage = "Draft saved on this device."
        }
    }

    /**
     * Files the two guarantors and the group photograph for admin review. The seeded demo
     * profile is not a real account, so it can never file third-party identity data; the
     * repository repeats every check, and validation errors surface inline in the sheet.
     */
    fun submitGuarantorVerification() {
        // C2-2 Fix #3 (F7): third-party identity data is filed under the AUTHENTICATED account's
        // own row — never under whoever's profile happens to be newest on the device.
        val user = currentUserByUid.value ?: return
        if (guarantorSubmissionPending) return
        if (user.id == DEMO_PROFILE_ID) {
            guarantorSubmissionError =
                "Sign in to file your guarantors. Demo data cannot submit other people's identity details."
            return
        }
        // R09-P2-02: every guarantor must have been asked. The server records that consent and
        // refuses the filing without it, so the app checks first and says which one is missing.
        if (guarantorDrafts.size != 2 || guarantorDrafts.any { !it.consentProvided }) {
            guarantorSubmissionError =
                "Confirm that each guarantor knows they are listed and agrees to their details being verified."
            return
        }
        guarantorSubmissionPending = true
        guarantorSubmissionError = null
        guarantorSubmissionMessage = null
        viewModelScope.launch {
            val result = repository.submitGuarantorVerification(
                workerId = user.id,
                guarantors = guarantorDrafts,
                groupPhotoSource = guarantorGroupPhotoSource,
                isSignedIn = true
            )
            guarantorSubmissionPending = false
            result.onSuccess {
                guarantorSubmissionMessage =
                    "Guarantors submitted for review. Decisions usually arrive within 48 hours."
            }.onFailure {
                guarantorSubmissionError =
                    it.message ?: "Could not submit your guarantors. Please try again."
            }
        }
    }

    /** Pulls the admin decision for the sheet and the status card (48h review SLA). */
    fun refreshGuarantorVerificationStatus() {
        // C2-2 Fix #3 (F7): the admin decision is pulled for the AUTHENTICATED uid only.
        val userId = currentAuthenticatedUid() ?: return
        viewModelScope.launch { repository.refreshGuarantorVerificationStatus(userId) }
    }

    fun uploadQualificationEvidence(evidenceType: String, fileBytes: ByteArray? = null, videoUrl: String? = null, onResult: (String?) -> Unit) {
        viewModelScope.launch {
            // C2-2 Fix #3 (F7): evidence is uploaded under the authenticated Firebase UID only.
            // The previous form read the newest Room row FIRST (`currentUser.value?.id`) and only
            // fell back to the Firebase UID, so a second account's cached row could capture the
            // upload. Identity now comes from FirebaseAuth; the demo placeholder is rejected.
            val userId = currentAuthenticatedUid() ?: run {
                onResult(null)
                return@launch
            }
            val path = firebaseService.uploadQualificationEvidence(userId, evidenceType, fileBytes, videoUrl)
            onResult(path)
        }
    }

    val adminVerificationQueue = MutableStateFlow<List<Map<String, Any>>>(emptyList())

    /** AUDIT-A-CONSOLE: loading flag for the operator queue refresh. */
    val isAdminQueueLoading = MutableStateFlow(false)

    // ==================== AUDIT-A-ARBITRATE: Dispute Arbitration State ====================

    /** Dispute queue for the arbitration console. */
    val adminDisputeQueue = MutableStateFlow<List<Map<String, Any>>>(emptyList())

    /** Loading flag for the dispute queue refresh. */
    val isAdminDisputeLoading = MutableStateFlow(false)

    /**
     * Why the queue could not be loaded, or null.
     *
     * Added because the queue call used to fail silently: the screen showed an empty list, which is
     * indistinguishable from "no disputes". A required-but-missing purpose made every load fail that
     * way for as long as the contract omitted the field.
     */
    val adminDisputeError = MutableStateFlow<String?>(null)

    /** Outcome of an arbitration decision submission. */
    sealed class ArbitrationResult {
        object Success : ArbitrationResult()
        object NotAuthenticated : ArbitrationResult()
        object NotAuthorized : ArbitrationResult()
        data class Error(val message: String) : ArbitrationResult()
    }

    /** Last arbitration result, shown inline in the sheet. Null = no pending result. */
    val arbitrationResult = MutableStateFlow<ArbitrationResult?>(null)

    /** Currently selected dispute for detail view. Null = queue view. */
    val selectedDispute = MutableStateFlow<Map<String, Any>?>(null)


    // ==================== R10: Safety Desk (report triage) ====================

    /** R10-P2-02: rows from the admin-gated `getReportsQueue`. Priorities come from the server. */
    val adminReportsQueue = MutableStateFlow<List<Map<String, Any>>>(emptyList())

    val isAdminReportsLoading = MutableStateFlow(false)

    /**
     * R10-P2-07: the desk metrics line, or null when it could not be read. The console shows
     * "unknown" for null — never a reassuring zero it did not receive.
     */
    val adminSafetyMetrics = MutableStateFlow<String?>(null)

    /** R10-P2-02: the server's sentence for the last triage decision. */
    val reportResolutionMessage = MutableStateFlow<String?>(null)

    fun loadAdminReportsQueue() {
        if (isAdminReportsLoading.value) return
        isAdminReportsLoading.value = true
        viewModelScope.launch {
            try {
                adminReportsQueue.value = repository.getReportsQueue()
                adminSafetyMetrics.value = repository.getSafetyMetrics()
            } finally {
                isAdminReportsLoading.value = false
            }
        }
    }

    fun submitReportResolution(reportId: String, status: String, outcome: String, notes: String = "") {
        viewModelScope.launch {
            when (val result = repository.resolveReport(reportId, status, outcome, notes)) {
                is ReportResolutionOutcome.Recorded -> {
                    reportResolutionMessage.value = result.message
                    loadAdminReportsQueue()
                }
                is ReportResolutionOutcome.Rejected ->
                    reportResolutionMessage.value = result.message
            }
        }
    }

    fun clearReportResolutionMessage() {
        reportResolutionMessage.value = null
    }

    /**
     * REM-023 / GAP-006: what the server says this account may do.
     *
     * Started as a boolean that flipped only inside `verifyAdminAccess`. It is now the full model, because
     * a boolean cannot express the difference between "not an administrator", "we could not reach the
     * server", and "an administrator who may read KYC but not refund". `Loading` is the initial value on
     * purpose: the console must not render from an unknown state.
     */
    val adminAccess = MutableStateFlow<com.example.data.remote.AdminAccess>(com.example.data.remote.AdminAccess.Loading)
    /** Latest request wins, so an older token refresh cannot restore a stale grant after a newer failure/logout. */
    private var adminAccessRequestGeneration = 0L

    /** True only after the server confirms the account is an operator. Kept for existing call sites. */
    val isAdminVerified: kotlinx.coroutines.flow.StateFlow<Boolean> = adminAccess
        .map { it is com.example.data.remote.AdminAccess.Granted && !it.malformed }
        .stateIn(viewModelScope, kotlinx.coroutines.flow.SharingStarted.Eagerly, false)

    fun verifyAdminAccess(forceRefreshToken: Boolean = false) {
        val requestGeneration = ++adminAccessRequestGeneration
        viewModelScope.launch {
            val access = repository.checkAdminAccess(forceRefreshToken)
            if (requestGeneration != adminAccessRequestGeneration) return@launch
            adminAccess.value = access
            if (!hasSosQueueReadCapability()) {
                adminSosQueueRequestGeneration++
                _adminSosLoading.value = false
                _adminSosQueue.value = emptyList()
                _adminSosQueueWarning.value = null
            }
            if (access is com.example.data.remote.AdminAccess.Granted && !access.malformed) {
                loadAdminVerificationQueue()
            }
        }
    }

    /**
     * Re-check operator access after invalidating the prior answer.
     *
     * Custom claims live in the ID token. A role change made by another administrator can leave a stale
     * grant in this process, so every explicit refresh first returns the UI to Loading and asks Firebase
     * for a fresh ID token before calling getAdminAccess. A token-refresh failure becomes Unavailable;
     * the old capability set is never used as a fallback.
     */
    fun refreshAdminAccess() {
        adminAccess.value = com.example.data.remote.AdminAccess.Loading
        verifyAdminAccess(forceRefreshToken = true)
    }

    /**
     * Refresh operator access on every drawer opening, not only the first answer in this session.
     *
     * The drawer is the entry point to operator data, so it must not render a cached grant while a fresh
     * token/capability check is pending. `setNavigationDrawerOpen(true)` also invalidates the old answer
     * before Compose displays the drawer. A missing session resolves to NotAdmin; refresh or callable
     * failures resolve to Unavailable and both show no operator destinations.
     *
     * This is an on-demand check only while the drawer opens, not a background poll for ordinary users.
     */
    fun refreshAdminAccessOnDrawerOpen() {
        if (!hasSignedInUser()) {
            adminAccessRequestGeneration++
            adminSosQueueRequestGeneration++
            _adminSosLoading.value = false
            _adminSosQueue.value = emptyList()
            _adminSosQueueWarning.value = null
            adminAccess.value = com.example.data.remote.AdminAccess.NotAdmin
            return
        }
        adminAccess.value = com.example.data.remote.AdminAccess.Loading
        verifyAdminAccess(forceRefreshToken = true)
    }

    /** Whether a signed-in account exists, without throwing if it does not. */
    private fun hasSignedInUser(): Boolean =
        runCatching { com.google.firebase.auth.FirebaseAuth.getInstance().currentUser != null }
            .getOrDefault(false)

    fun loadAdminVerificationQueue() {
        // AUDIT-A-CONSOLE: guard overlapping refreshes; the callable stays the authorizer.
        if (isAdminQueueLoading.value) return
        isAdminQueueLoading.value = true
        viewModelScope.launch {
            try {
                val queue = repository.getAdminVerificationQueue()
                adminVerificationQueue.value = queue
            } finally {
                isAdminQueueLoading.value = false
            }
        }
    }

    fun submitAdminDecision(userId: String, decision: String, feedback: String, onResult: (Boolean) -> Unit) {
        // AUDIT-A-CONSOLE: client-side allow-list mirrors the server vocabulary; malformed
        // taps never leave the device, but the callable remains the real authorizer.
        val normalized = decision.trim().uppercase()
        if (userId.isBlank() || normalized !in setOf("APPROVE", "REJECT", "CHANGES_REQUIRED")) {
            onResult(false)
            return
        }
        if ((normalized == "REJECT" || normalized == "CHANGES_REQUIRED") && feedback.trim().length < 10) {
            authError.value = "Add feedback (10+ characters) so the worker knows what to fix."
            onResult(false)
            return
        }
        viewModelScope.launch {
            val success = repository.submitAdminVerificationDecision(userId, normalized, feedback.trim())
            if (success) loadAdminVerificationQueue()
            onResult(success)
        }
    }

    // ==================== AUDIT-A-ARBITRATE: Dispute Arbitration Methods ====================

    /**
     * Loads the dispute queue via the admin-gated Cloud Function.
     *
     * [purposeRef] is the reason this operator is opening other people's dispute records. The server
     * requires it: the queue exposes both parties' statements and evidence references, so a read with
     * no stated purpose is refused and recorded as a DENIED entry in the sensitive-read ledger. An
     * earlier version of this method supplied no purpose at all, so every load failed and the screen
     * showed an empty queue. A blank value is refused here for the same reason the server refuses it --
     * sending one would write a meaningless rows into an audit trail that is supposed to answer "why".
     */
    /**
     * The reason this operator last opened the queue with.
     *
     * Kept so a refresh after a decision reuses the SAME reason instead of inventing one or forcing the
     * operator to retype it. The server writes every read to the sensitive-read ledger against a stated
     * purpose, so a refresh with a made-up purpose would corrupt the trail just as surely as no purpose.
     */
    private var lastDisputePurpose: String = ""
    private var lastDisputePurposeActorUid: String? = null
    private var adminDisputeQueueOwnerUid: String? = null
    private var adminDisputeQueueRequestGeneration: Long = 0L
    private val disputeAppealDecisionFlights = DisputeAppealDecisionFlightGuard()

    /** Remove sensitive reviewer queue state whenever the signed-in account changes. */
    fun resetDisputeArbitrationForAccount(accountUid: String?) {
        if (adminDisputeQueueOwnerUid == accountUid) return
        adminDisputeQueueRequestGeneration++
        adminDisputeQueueOwnerUid = accountUid
        lastDisputePurpose = ""
        lastDisputePurposeActorUid = null
        isAdminDisputeLoading.value = false
        adminDisputeError.value = null
        adminDisputeQueue.value = emptyList()
        selectedDispute.value = null
        arbitrationResult.value = null
    }

    fun loadDisputesQueue(purposeRef: String, status: String? = null, reference: String? = null) {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            resetDisputeArbitrationForAccount(null)
            adminDisputeError.value = "Sign in to open the disputes queue."
            return
        }
        if (adminDisputeQueueOwnerUid != actorUid) resetDisputeArbitrationForAccount(actorUid)
        if (isAdminDisputeLoading.value) return
        val purpose = purposeRef.trim()
        if (purpose.isEmpty()) {
            adminDisputeError.value = "A reason is required to open the disputes queue."
            return
        }
        lastDisputePurpose = purpose
        lastDisputePurposeActorUid = actorUid
        adminDisputeQueueOwnerUid = actorUid
        val requestGeneration = ++adminDisputeQueueRequestGeneration
        isAdminDisputeLoading.value = true
        arbitrationResult.value = null
        adminDisputeError.value = null
        viewModelScope.launch {
            try {
                val queue = repository.getDisputesQueue(purpose, status, reference?.trim()?.takeIf { it.isNotEmpty() })
                if (requestGeneration != adminDisputeQueueRequestGeneration) return@launch
                if (currentAuthenticatedUid() != actorUid) {
                    resetDisputeArbitrationForAccount(currentAuthenticatedUid())
                    return@launch
                }
                adminDisputeQueue.value = queue
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                if (requestGeneration == adminDisputeQueueRequestGeneration && currentAuthenticatedUid() == actorUid) {
                    adminDisputeError.value = "Could not load the disputes queue. Try again."
                } else if (currentAuthenticatedUid() != actorUid) {
                    resetDisputeArbitrationForAccount(currentAuthenticatedUid())
                }
            } finally {
                if (requestGeneration == adminDisputeQueueRequestGeneration) {
                    isAdminDisputeLoading.value = false
                }
            }
        }
    }

    /** Selects a dispute for the detail/decision view. */
    fun selectDispute(dispute: Map<String, Any>?) {
        selectedDispute.value = dispute
        arbitrationResult.value = null
    }

    /** Clears the selected dispute, returning to queue view. */
    fun clearSelectedDispute() {
        selectedDispute.value = null
        arbitrationResult.value = null
    }

    /**
     * Submits an arbitration decision via the `resolveDispute` Cloud Function.
     * Uses [AdminDisputeDecisions] for client-side guardrails; the callable remains
     * the real authorizer. Single-flight guard prevents duplicate submissions.
     */
    fun submitDisputeResolution(
        disputeId: String,
        resolution: String,
        resolutionType: String?,
        resolutionAmount: Double?,
        adminNotes: String?,
        status: String?,
        onResult: (ArbitrationResult) -> Unit
    ) {
        // AUDIT-A-ARBITRATE: client-side validation mirrors the server contract.
        val blocker = AdminDisputeDecisions.decisionBlocker(
            disputeId, resolution, resolutionType, resolutionAmount, status, adminNotes
        )
        if (blocker != null) {
            arbitrationResult.value = ArbitrationResult.Error(blocker)
            onResult(ArbitrationResult.Error(blocker))
            return
        }

        // Single-flight guard.
        if (arbitrationResult.value is ArbitrationResult.Success ||
            arbitrationResult.value == ArbitrationResult.NotAuthenticated ||
            arbitrationResult.value == ArbitrationResult.NotAuthorized
        ) {
            return
        }

        arbitrationResult.value = null
        viewModelScope.launch {
            val success = repository.resolveDispute(
                disputeId, resolution.trim().uppercase(),
                resolutionType?.trim()?.uppercase(), resolutionAmount, adminNotes?.trim()
            )
            if (success) {
                arbitrationResult.value = ArbitrationResult.Success
                // Refresh with the purpose this queue was opened under. Passing nothing would not
                // compile, and inventing a placeholder would write a false entry to the audit ledger.
                // If no purpose was ever recorded the queue is simply left as it is; the operator sees
                // the refresh's own error state rather than a silent empty list.
                if (lastDisputePurpose.isNotEmpty()) {
                    loadDisputesQueue(lastDisputePurpose)
                }
                onResult(ArbitrationResult.Success)
            } else {
                val result = ArbitrationResult.Error("Failed to resolve dispute. Server may be unavailable.")
                arbitrationResult.value = result
                onResult(result)
            }
        }
    }

    /**
     * Decide a pending dispute appeal through the existing `dispute.decide` capability only. The server
     * independently rejects parties, original resolvers, stale cases and duplicate transitions. A durable
     * request identity is removed only after the admin-gated queue reads back the exact decision.
     */
    fun submitDisputeAppealDecision(
        disputeId: String,
        outcome: String,
        onResult: (ArbitrationResult) -> Unit
    ) {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            arbitrationResult.value = ArbitrationResult.NotAuthenticated
            onResult(ArbitrationResult.NotAuthenticated)
            return
        }
        val access = adminAccess.value as? com.example.data.remote.AdminAccess.Granted
        if (access == null || access.malformed || AdminCapability.DISPUTE_DECIDE !in access.capabilities) {
            arbitrationResult.value = ArbitrationResult.NotAuthorized
            onResult(ArbitrationResult.NotAuthorized)
            return
        }
        val normalizedOutcome = outcome.trim().uppercase()
        if (disputeId.isBlank() || normalizedOutcome !in setOf("UPHELD", "OVERTURNED")) {
            val result = ArbitrationResult.Error("Choose a valid appeal outcome.")
            arbitrationResult.value = result
            onResult(result)
            return
        }
        val purpose = lastDisputePurpose
            .takeIf { lastDisputePurposeActorUid == actorUid && adminDisputeQueueOwnerUid == actorUid }
            .orEmpty()
            .trim()
        if (purpose.isBlank()) {
            val result = ArbitrationResult.Error("Refresh the authorized dispute queue with a purpose before deciding an appeal.")
            arbitrationResult.value = result
            onResult(result)
            return
        }
        if (!disputeAppealDecisionFlights.tryAcquire(actorUid)) return
        arbitrationResult.value = null
        val selectedReference = selectedDispute.value
            ?.takeIf { it["id"]?.toString() == disputeId }
            ?.get("reference") as? String

        viewModelScope.launch {
            try {
                val intent = appealIntentStore.getOrCreate(DisputeAppealIntent(
                    accountUid = actorUid,
                    disputeId = disputeId,
                    action = "decide",
                    binding = normalizedOutcome,
                    requestId = UUID.randomUUID().toString()
                ))
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }
                val firstRead = repository.getDisputesQueue(
                    purposeRef = purpose,
                    reference = selectedReference?.takeIf { it.isNotBlank() }
                )
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }
                val currentCase = firstRead.firstOrNull { it["id"]?.toString() == disputeId }
                    ?: throw IllegalStateException("The appeal case is no longer available in the authorized queue.")
                val appeal = currentCase["appeal"] as? Map<*, *>
                    ?: throw IllegalStateException("No appeal is awaiting a decision.")
                val rawOutcome = appeal["outcome"]
                val existingOutcome = (rawOutcome as? String)?.trim()?.uppercase()
                if (existingOutcome == "UPHELD" || existingOutcome == "OVERTURNED") {
                    val decidedBy = appeal["decidedBy"] as? String
                    val decisionRequestId = appeal["decisionRequestId"] as? String
                    val expectedFinalStatus = if (normalizedOutcome == "UPHELD") "RESOLVED" else "UNDER_REVIEW"
                    val storedFinalStatus = (currentCase["status"] as? String)?.trim()?.uppercase()
                    val exactRetry = existingOutcome == normalizedOutcome && decidedBy == actorUid &&
                        decisionRequestId == intent.requestId &&
                        appeal["resultingStatus"] == expectedFinalStatus && storedFinalStatus == expectedFinalStatus &&
                        appeal["decidedAt"] is Number
                    appealIntentStore.acknowledge(intent)
                    adminDisputeQueue.value = firstRead
                    selectedDispute.value = currentCase
                    val result = if (exactRetry) ArbitrationResult.Success else
                        ArbitrationResult.Error("This appeal already has a final server decision.")
                    arbitrationResult.value = result
                    onResult(result)
                    return@launch
                }
                val currentStatus = (currentCase["status"] as? String)?.trim()?.uppercase()
                val hasValidSubmittedAt = (appeal["submittedAt"] as? Number)?.toDouble()
                    ?.let { it.isFinite() && it >= 0.0 } == true
                if (!hasValidSubmittedAt || currentStatus != "ESCALATED" || rawOutcome != null) {
                    appealIntentStore.acknowledge(intent)
                    throw IllegalStateException("No appeal is awaiting a decision.")
                }
                val reporter = (currentCase["reportedBy"] as? String)
                    ?: (currentCase["raisedBy"] as? String)
                val respondent = (currentCase["reportedUserId"] as? String)
                    ?: (currentCase["respondentUid"] as? String)
                if (reporter.isNullOrBlank() || respondent.isNullOrBlank() || reporter == respondent) {
                    appealIntentStore.acknowledge(intent)
                    throw IllegalStateException("The case parties could not be verified; no appeal decision was sent.")
                }
                val originalDecision = appeal["originalDecision"] as? Map<*, *>
                val originalResolver = originalDecision?.get("resolverUid") as? String
                if (actorUid == reporter || actorUid == respondent || actorUid == originalResolver) {
                    appealIntentStore.acknowledge(intent)
                    val result = ArbitrationResult.Error(
                        "An appeal reviewer must not be a case party or the original decision maker."
                    )
                    arbitrationResult.value = result
                    onResult(result)
                    return@launch
                }
                if (originalResolver.isNullOrBlank()) {
                    appealIntentStore.acknowledge(intent)
                    val result = ArbitrationResult.Error("The original decision maker could not be verified; no appeal decision was sent.")
                    arbitrationResult.value = result
                    onResult(result)
                    return@launch
                }

                repository.decideDisputeAppeal(disputeId, normalizedOutcome, intent.requestId)
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }
                val readBack = repository.getDisputesQueue(
                    purposeRef = purpose,
                    reference = selectedReference?.takeIf { it.isNotBlank() }
                )
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }
                val finalCase = readBack.firstOrNull { it["id"]?.toString() == disputeId }
                val finalAppeal = finalCase?.get("appeal") as? Map<*, *>
                val finalStatus = finalCase?.get("status") as? String
                val finalOutcome = (finalAppeal?.get("outcome") as? String)?.trim()?.uppercase()
                val expectedStatus = if (normalizedOutcome == "UPHELD") "RESOLVED" else "UNDER_REVIEW"
                val confirmed = finalCase != null && finalAppeal != null &&
                    finalOutcome == normalizedOutcome &&
                    finalAppeal["decidedBy"] == actorUid &&
                    finalAppeal["decisionRequestId"] == intent.requestId &&
                    finalAppeal["resultingStatus"] == expectedStatus &&
                    finalAppeal["decidedAt"] is Number &&
                    finalStatus?.trim()?.uppercase() == expectedStatus
                val terminalDecisionRead = finalCase != null &&
                    (finalOutcome == "UPHELD" || finalOutcome == "OVERTURNED")
                if (finalCase != null) {
                    adminDisputeQueue.value = readBack
                    selectedDispute.value = finalCase
                }
                if (terminalDecisionRead) appealIntentStore.acknowledge(intent)
                if (confirmed) {
                    val result = ArbitrationResult.Success
                    arbitrationResult.value = result
                    onResult(result)
                } else {
                    val result = ArbitrationResult.Error(
                        if (terminalDecisionRead) "This appeal already has a different final server decision."
                        else "The decision could not be verified yet. Refresh this case before retrying."
                    )
                    arbitrationResult.value = result
                    onResult(result)
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                } else {
                    val result = ArbitrationResult.Error(
                        error.message?.takeIf { it.length <= 180 } ?: "Appeal decision could not be verified. Try again."
                    )
                    arbitrationResult.value = result
                    onResult(result)
                }
            } finally {
                disputeAppealDecisionFlights.release(actorUid)
            }
        }
    }


    /**
     * Activate or suspend a worker, recording why.
     *
     * [reason] is required by the server, which refuses the decision and writes nothing without it. The
     * check here is a courtesy so an operator sees the problem before a round trip rather than a generic
     * failure after one; the server is still the authority and enforces its own minimum length. A blank
     * or too-short reason is refused locally with [authError] set, matching the message the server would
     * have returned.
     */
    fun setWorkerActivation(userId: String, activate: Boolean, reason: String, onResult: (Boolean) -> Unit) {
        // The same rule the server enforces, in a pure-logic object both sides can be tested against.
        // Refused locally only so the operator sees why before a round trip; the server is the authority
        // and would refuse the decision anyway.
        if (!ActivationReasonLogic.isSubmittable(reason)) {
            authError.value = ActivationReasonLogic.guidance()
            onResult(false)
            return
        }
        val normalized = ActivationReasonLogic.normalize(reason)
        viewModelScope.launch {
            val success = repository.setWorkerActivation(userId, activate, normalized)
            onResult(success)
        }
    }

    fun startTraining() {
        viewModelScope.launch {
            // C2-2 Fix #3 (F7): training rows belong to the AUTHENTICATED Firebase UID.
            val userId = currentAuthenticatedUid() ?: return@launch
            repository.startTraining(userId)
        }
    }

    fun completeTrainingModule(modulesCsv: String, moduleIndex: Int) {
        viewModelScope.launch {
            val userId = currentAuthenticatedUid() ?: return@launch
            val knownModules = setOf("platform_rules", "escrow_guidelines", "customer_etiquette")
            if (modulesCsv !in knownModules) return@launch
            val prior = currentTraining.value?.takeIf { it.userId == userId }?.completedModulesCsv
                .orEmpty().split(",").filter { it in knownModules }
            repository.updateTrainingModule(userId, (prior + modulesCsv).distinct().joinToString(","), moduleIndex.coerceIn(0, knownModules.size))
        }
    }

    fun refreshTrainingStatus() {
        val userId = currentAuthenticatedUid()
        if (userId == null) {
            trainingAuthorityState.value = TrainingAuthorityState(
                requestOutcome = TrainingReviewRequestOutcome.FAILED_UNAUTHENTICATED
            )
            return
        }
        val generation = ++trainingReadGeneration
        trainingAuthorityState.value = TrainingAuthorityState(ownerUid = userId)
        viewModelScope.launch {
            val state = try {
                repository.refreshMyWorkerTrainingState(userId) {
                    generation == trainingReadGeneration && currentAuthenticatedUid() == userId
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.w(TAG, "Training status could not be applied")
                WorkerTrainingServerState.UNCONFIRMED
            }
            if (generation == trainingReadGeneration && currentAuthenticatedUid() == userId) {
                trainingAuthorityState.value = TrainingAuthorityState(
                    ownerUid = userId,
                    status = state.status,
                    reviewStatus = state.reviewStatus,
                    reviewFeedback = state.reviewFeedback
                )
            }
        }
    }

    fun requestTrainingReview() {
        val userId = currentAuthenticatedUid()
        if (userId == null) {
            trainingAuthorityState.value = TrainingAuthorityState(
                requestOutcome = TrainingReviewRequestOutcome.FAILED_UNAUTHENTICATED
            )
            return
        }
        if (trainingAuthorityState.value.requestOutcome == TrainingReviewRequestOutcome.SUBMITTING) return
        val generation = ++trainingReadGeneration
        trainingAuthorityState.value = TrainingAuthorityState(
            ownerUid = userId,
            status = trainingAuthorityState.value.status.takeIf { trainingAuthorityState.value.ownerUid == userId }
                ?: WorkerTrainingStatus.UNCONFIRMED,
            reviewStatus = trainingAuthorityState.value.reviewStatus.takeIf { trainingAuthorityState.value.ownerUid == userId }
                ?: WorkerTrainingReviewStatus.UNCONFIRMED,
            requestOutcome = TrainingReviewRequestOutcome.SUBMITTING
        )
        viewModelScope.launch {
            val result = try {
                repository.requestMyWorkerTrainingReview(userId) {
                    generation == trainingReadGeneration && currentAuthenticatedUid() == userId
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.w(TAG, "Training review request could not be confirmed")
                TrainingReviewRequestResult(TrainingReviewRequestOutcome.FAILED_NETWORK)
            }
            if (generation == trainingReadGeneration && currentAuthenticatedUid() == userId) {
                val state = result.state ?: WorkerTrainingServerState.UNCONFIRMED
                trainingAuthorityState.value = TrainingAuthorityState(
                    ownerUid = userId,
                    status = state.status,
                    reviewStatus = state.reviewStatus,
                    reviewFeedback = state.reviewFeedback,
                    requestOutcome = result.outcome
                )
            }
        }
    }


    fun submitRecurringProposal(jobId: String, proposedRate: Double, terms: String) {
        // C2-2 Fix #3 (F7): worker-gated action — identity is the authenticated Firebase UID, and a
        // missing/placeholder identity aborts rather than filing the proposal under another row.
        if (!canAccessWorkerFeatures()) return
        viewModelScope.launch {
            val userId = currentAuthenticatedUid() ?: return@launch
            // R04: a refused rate writes nothing, so the job is not reloaded as though it changed.
            if (!repository.submitRecurringProposal(jobId, userId, proposedRate, terms)) return@launch
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
        }
    }

    val quoteSubmissionState = MutableStateFlow<SkillsExchangeRepository.QuoteSubmissionResult?>(null)
    val quoteResponseState = MutableStateFlow<SkillsExchangeRepository.QuoteResponseResult?>(null)
    /**
     * AUDIT-W-QUOTE-UI: single-flight guard for the quote sheet. True from the
     * moment a submit leaves the device until the secured boundary answers, so
     * the UI can disable the button + show a spinner and never double-fire.
     */
    val isSubmittingQuote = MutableStateFlow(false)

    fun resetQuoteSubmissionState() {
        quoteSubmissionState.value = null
    }

    fun resetQuoteResponseState() {
        quoteResponseState.value = null
    }

    fun submitQuote(jobId: String, workerName: String, proposedRate: Double, proposedHours: Double, notes: String) {
        if (!canAccessWorkerFeatures()) {
            authError.value = "Only verified and activated workers can submit quotes."
            return
        }
        // AUDIT-W-QUOTE-UI single-flight: ignore re-entrant taps while a submit
        // is in flight. The repository stays the duplicate authority; this only
        // stops accidental double-taps from leaving the device twice.
        if (isSubmittingQuote.value) return
        isSubmittingQuote.value = true
        quoteSubmissionState.value = null
        viewModelScope.launch {
            try {
                val result = repository.submitQuote(jobId, workerName, proposedRate, proposedHours, notes)
                quoteSubmissionState.value = result
                if (result is SkillsExchangeRepository.QuoteSubmissionResult.NotAuthenticated) {
                    authError.value = "Authentication required to submit quotes."
                }
            } finally {
                isSubmittingQuote.value = false
            }
        }
    }

    val isRespondingToQuote = MutableStateFlow(false)
    fun observeConnectedQuoteState(jobId: String) = repository.observeConnectedQuoteState(jobId)

    fun respondToQuote(quoteId: String, jobId: String, accept: Boolean, shownTerms: com.example.data.repository.QuoteApproval? = null) {
        if (isRespondingToQuote.value) return
        isRespondingToQuote.value = true
        quoteResponseState.value = null
        viewModelScope.launch {
            try {
                quoteResponseState.value = repository.respondToQuote(quoteId, jobId, accept, shownTerms)
            } finally {
                isRespondingToQuote.value = false
            }
        }
    }

    fun getQuotesForJob(jobId: String): Flow<List<com.example.data.db.JobQuoteEntity>> {
        return repository.getQuotesForJob(jobId)
    }

    fun getQuotesByWorker(workerId: String): Flow<List<com.example.data.db.JobQuoteEntity>> {
        return repository.getQuotesByWorker(workerId)
    }

    // pendingActions moved above init block
    // DISP-002: Dispute state
    val disputes = MutableStateFlow<List<DisputeEntity>>(emptyList())
    val disputeSubmissionState = MutableStateFlow<DisputeSubmissionState>(DisputeSubmissionState.Idle)
    val disputeAppealStates = MutableStateFlow<Map<String, DisputeAppealUiState>>(emptyMap())
    val disputeDiscoveryState = MutableStateFlow(DisputeDiscoveryUiState())
    val paymentReceiptHistoryState = MutableStateFlow(PaymentReceiptHistoryUiState())
    val paymentReceiptDetailState = MutableStateFlow(PaymentReceiptDetailUiState())
    private var paymentReceiptHistoryGeneration = 0L
    private var paymentReceiptDetailGeneration = 0L
    private var disputeDiscoveryGeneration = 0L
    private var accountScopedEvidenceUid: String? = null
    private var accountScopedEvidenceInitialized = false
    private var disputeSubmissionGeneration = 0L

    // AUTH-001: Authentication state
    val authState = MutableStateFlow<AuthState>(AuthState.SignedOut)
    val authError = MutableStateFlow<String?>(null)
    val phoneError = MutableStateFlow<String?>(null)
    val otpError = MutableStateFlow<String?>(null)

    // NOTIF-002: FCM state
    val fcmToken = MutableStateFlow<String?>(null)
    val hasNotificationPermission = MutableStateFlow(false)

    // NOTIF-004: Notification UI state
    val notifications = MutableStateFlow<List<com.example.data.db.NotificationEntity>>(emptyList())
    val unreadNotificationCount = MutableStateFlow(0)

    // RATE-002: Rating state
    val ratingSubmissionState = MutableStateFlow<RatingSubmissionState>(RatingSubmissionState.Idle)

    sealed class RatingSubmissionState {
        object Idle : RatingSubmissionState()
        object Submitting : RatingSubmissionState()
        object Success : RatingSubmissionState()
        data class Error(val message: String) : RatingSubmissionState()
    }

    // SAFE-003: SOS stand-down state. The sheet observes [sosClearState] so a rejected stand-down
    // (not authenticated / not the job owner / no such job) surfaces a visible message instead of
    // silently leaving the panic banner up — mirroring the dispute/rating submission channels.
    val sosClearState = MutableStateFlow<SosClearState>(SosClearState.Idle)

    sealed class SosClearState {
        object Idle : SosClearState()
        object Clearing : SosClearState()
        object Success : SosClearState()
        data class Error(val message: String) : SosClearState()
    }

    sealed class AuthState {
        object SignedOut : AuthState()
        object SendingOtp : AuthState()
        object OtpSent : AuthState()
        object VerifyingOtp : AuthState()
        object SignedIn : AuthState()
        data class Error(val message: String) : AuthState()
    }

    /**
     * C2-2 Fix #2 (F2): the outcome of cross-checking the cached DataStore session identity
     * against the authoritative Firebase authenticated user during [restoreSession].
     *
     * [None] means no identity may be restored at all (Firebase has no authenticated user, or the
     * only thing present is a placeholder/pseudo id) — the caller must fail closed to
     * signed-out/guest rather than resurrect a session from stale device state.
     *
     * [Authoritative] carries the ONE identity a restore may use — the Firebase UID.
     * [cachedUidTrusted] is true only when the cached UID is non-blank, not the demo placeholder,
     * and equal to the Firebase UID; otherwise the cached identity was stale and must be
     * discarded before anything reads it.
     */
    sealed class RestoreIdentity {
        object None : RestoreIdentity()
        data class Authoritative(val uid: String, val cachedUidTrusted: Boolean) : RestoreIdentity()
    }

    sealed class DisputeSubmissionState {
        object Idle : DisputeSubmissionState()
        object Submitting : DisputeSubmissionState()
        data class Success(val reference: String) : DisputeSubmissionState()
        data class Error(val message: String) : DisputeSubmissionState()
    }

    init {
        viewModelScope.launch {
            repository.getPendingActions().collect { actions ->
                pendingActions.value = actions
            }
        }
        viewModelScope.launch {
            repository.getAllDisputes().collect { disputeList ->
                disputes.value = disputeList
            }
        }
        viewModelScope.launch {
            // C2-2 Fix #3 (F7): notifications are read for the AUTHENTICATED uid only.
            notificationsForCurrentUser.collect { notifList ->
                notifications.value = notifList
            }
        }
        viewModelScope.launch {
            currentUserByUid.collect { user ->
                val userId = user?.id ?: return@collect
                unreadNotificationCount.value = repository.getUnreadNotificationCount(userId)
            }
        }
    }


    /**
     * R13-P2-01: the queue now drains instead of being counted.
     *
     * History: the first version deleted rows without executing them; the current path preserves
     * failed records and exposes supported retry/resolution actions. This runs each supported drain,
     * applies bounded retries to unknown types, and publishes pending/failed counts. A [Mutex]
     * single-flight guard keeps reconnect triggers from overlapping.
     */
    /** Re-enable a supported failed job action without replacing its durable local source data. */
    fun retryFailedAction(actionId: String) {
        viewModelScope.launch {
            try {
                if (repository.retryFailedAction(actionId) && networkIsConnected.value) {
                    flushPendingActions()
                }
                val failed = repository.getFailedActions().first()
                failedActions.value = failed
                failedActionCount.value = repository.getFailedActionsCount()
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.e(TAG, "failed-action retry failed", error)
            }
        }
    }

    /**
     * N11: explicitly discard only a failed status intent after the person acknowledges it.
     * Failed job/photo creation data is never discarded here.
     */
    fun discardFailedAction(actionId: String) {
        viewModelScope.launch {
            try {
                if (repository.discardFailedAction(actionId)) {
                    // One read for both, so the count and the list can never disagree.
                    val remaining = repository.getFailedActions().first()
                    failedActions.value = remaining
                    failedActionCount.value = repository.getFailedActionsCount()
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.e("SkillsExchangeViewModel", "failed-action discard failed", error)
            }
        }
    }

    fun flushPendingActions() {
        viewModelScope.launch {
            if (!flushMutex.tryLock()) return@launch
            try {
                val report = repository.drainPendingActionQueue()
                pendingActionCount.value = report.remaining
                lastDrainReport.value = report
                // Publish failed work separately: zero pending does not mean every local action was
                // acknowledged, and a failed record remains available for explicit resolution.
                val failed = repository.getFailedActions().first()
                failedActions.value = failed
                // Prefer the live row count: `failedTotal` was counted inside the drain, and a row
                // could have been discarded from another screen between then and now.
                failedActionCount.value = repository.getFailedActionsCount()
                if (!report.didNothing) {
                    android.util.Log.d(
                        "SkillsExchangeViewModel",
                        "queue drain: attempted=${report.attempted} succeeded=${report.succeeded} " +
                            "retry=${report.retryScheduled} abandoned=${report.abandoned} " +
                            "unsupported=${report.unsupported} remaining=${report.remaining}"
                    )
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                // A drain failure must never take the reconnect path down with it.
                android.util.Log.e("SkillsExchangeViewModel", "queue drain failed", error)
            } finally {
                flushMutex.unlock()
            }
        }
    }

    fun respondToRecurringProposal(jobId: String, accept: Boolean) {
        viewModelScope.launch {
            repository.respondToRecurringProposal(jobId, accept)
            val updatedJob = repository.jobs.first().find { it.id == jobId }
            selectedJob.value = updatedJob
        }
    }

    // ==================== DISP-002: Dispute Methods ====================

    fun submitDispute(
        jobId: String,
        reason: DisputeReason,
        description: String,
        evidenceUrls: List<String> = emptyList()
    ) {
        val generation = ++disputeSubmissionGeneration
        viewModelScope.launch {
            if (generation != disputeSubmissionGeneration) return@launch
            disputeSubmissionState.value = DisputeSubmissionState.Submitting
            try {
                val ownerUid = currentAuthenticatedUid() ?: run {
                    disputeSubmissionState.value = DisputeSubmissionState.Error("Sign in before filing a dispute.")
                    return@launch
                }
                // This filing endpoint does not accept evidence. Do not silently discard attachments
                // or send private paths through a legacy mirror; evidence intake remains separate.
                if (evidenceUrls.isNotEmpty()) {
                    disputeSubmissionState.value = DisputeSubmissionState.Error(
                        "Evidence attachments are not supported by this filing flow. Keep your evidence and contact support."
                    )
                    return@launch
                }
                val outcome = repository.fileDispute(jobId, reason.value, description)
                if (generation != disputeSubmissionGeneration) return@launch
                if (currentAuthenticatedUid() != ownerUid) {
                    disputeSubmissionState.value = DisputeSubmissionState.Error(
                        com.example.data.remote.DisputeFilingReceipt.UNCONFIRMED
                    )
                    return@launch
                }
                disputeSubmissionState.value = when (outcome) {
                    is com.example.data.remote.DisputeFiledResult.Filed -> DisputeSubmissionState.Success(outcome.reference)
                    is com.example.data.remote.DisputeFiledResult.Failed -> DisputeSubmissionState.Error(outcome.message)
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                if (generation != disputeSubmissionGeneration) return@launch
                disputeSubmissionState.value = DisputeSubmissionState.Error(
                    com.example.data.remote.DisputeFilingReceipt.UNCONFIRMED
                )
            }
        }
    }

    fun resetDisputeSubmissionState() {
        disputeSubmissionGeneration++
        disputeSubmissionState.value = DisputeSubmissionState.Idle
    }

    /** Clear all party-owned cached projections when Firebase changes identities or signs out. */
    fun resetAccountScopedEvidenceUiState(accountUid: String?) {
        if (accountScopedEvidenceInitialized && accountScopedEvidenceUid == accountUid) return
        accountScopedEvidenceInitialized = true
        accountScopedEvidenceUid = accountUid
        paymentReceiptHistoryGeneration++
        paymentReceiptDetailGeneration++
        disputeDiscoveryGeneration++
        paymentReceiptHistoryState.value = if (accountUid == null) {
            PaymentReceiptHistoryUiState(errorCode = "NO_AUTH")
        } else {
            PaymentReceiptHistoryUiState(accountUid = accountUid)
        }
        paymentReceiptDetailState.value = PaymentReceiptDetailUiState()
        disputeDiscoveryState.value = if (accountUid == null) {
            DisputeDiscoveryUiState(errorCode = "NO_AUTH")
        } else {
            DisputeDiscoveryUiState(accountUid = accountUid)
        }
        // Durable intent rows remain bound to their original UID in Room. They are never copied into
        // the next account's UI or automatically sent after an identity transition.
        disputeAppealStates.value = emptyMap()
    }

    private fun clearAppealStateIfOwnedBy(accountUid: String) {
        val current = disputeAppealStates.value
        if (current.values.any { it.accountUid == accountUid }) {
            disputeAppealStates.value = current.filterValues { it.accountUid != accountUid }
        }
    }

    private fun publishAppealSnapshot(
        actorUid: String,
        disputeId: String,
        snapshot: DisputeAppealSnapshot,
        confirmed: Boolean = snapshot.submittedByMe && snapshot.appealStatus == "PENDING"
    ) {
        val owned = disputeAppealStates.value.filterValues { it.accountUid == actorUid }
        disputeAppealStates.value = owned + (disputeId to DisputeAppealUiState(
            accountUid = actorUid,
            isLoading = false,
            snapshot = snapshot,
            submissionConfirmed = confirmed
        ))
        updatePartyDisputeRecord(actorUid, disputeId, snapshot)
    }

    /** Apply only a server status result to the server-backed list; Room never supplies appeal truth. */
    private fun updatePartyDisputeRecord(actorUid: String, disputeId: String, snapshot: DisputeAppealSnapshot) {
        val current = disputeDiscoveryState.value
        if (current.accountUid != actorUid) return
        var changed: PartyDisputeRecord? = null
        val updated = current.records.map { record ->
            if (record.dispute.id != disputeId) record else record.copy(
                dispute = record.dispute.copy(status = snapshot.status),
                appeal = snapshot
            ).also { changed = it }
        }
        if (changed != null) {
            disputeDiscoveryState.value = current.copy(records = updated)
            val record = changed ?: return
            viewModelScope.launch {
                if (currentAuthenticatedUid() == actorUid) repository.reconcilePartyDisputeFromServer(record)
            }
        }
    }

    /** Load appeal eligibility/status from the party-scoped server endpoint; never infer eligibility locally. */
    fun loadDisputeAppealStatus(disputeId: String) {
        if (disputeId.isBlank()) return
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            disputeAppealStates.value = emptyMap()
            return
        }
        if (disputeAppealStates.value.values.any { it.accountUid != null && it.accountUid != actorUid }) {
            disputeAppealStates.value = emptyMap()
        }
        val existing = disputeAppealStates.value[disputeId]?.takeIf { it.accountUid == actorUid }
        if (existing?.isLoading == true) return
        val loadingState = DisputeAppealUiState(accountUid = actorUid, isLoading = true)
        disputeAppealStates.value = disputeAppealStates.value + (disputeId to loadingState)
        viewModelScope.launch {
            try {
                val result = repository.getMyDisputeAppealStatus(disputeId)
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }
                result.fold(
                    onSuccess = { snapshot -> publishAppealSnapshot(actorUid, disputeId, snapshot) },
                    onFailure = {
                        disputeAppealStates.value = disputeAppealStates.value +
                            (disputeId to loadingState.copy(isLoading = false, errorCode = "STATUS_UNAVAILABLE"))
                    }
                )
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                } else {
                    disputeAppealStates.value = disputeAppealStates.value +
                        (disputeId to loadingState.copy(isLoading = false, errorCode = "STATUS_UNAVAILABLE"))
                }
            }
        }
    }

    /** Start a fresh server-authoritative party list. No local Room fallback is rendered on failure. */
    fun refreshMyDisputes() = loadMyDisputePage(refresh = true)

    /** Load the next bounded server page; duplicate IDs are reconciled instead of appended twice. */
    fun loadMoreMyDisputes() = loadMyDisputePage(refresh = false)

    private fun loadMyDisputePage(refresh: Boolean) {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            disputeDiscoveryGeneration++
            disputeDiscoveryState.value = DisputeDiscoveryUiState(errorCode = "NO_AUTH")
            disputeAppealStates.value = emptyMap()
            return
        }
        val prior = disputeDiscoveryState.value
        if (prior.accountUid != actorUid) {
            disputeDiscoveryGeneration++
            disputeDiscoveryState.value = DisputeDiscoveryUiState(accountUid = actorUid)
            disputeAppealStates.value = emptyMap()
        }
        val current = disputeDiscoveryState.value
        if (refresh && current.isLoading) return
        if (!refresh && (current.accountUid != actorUid || current.isLoading || current.isLoadingMore ||
                !current.hasMore || current.nextCursor == null)) return
        val cursor = if (refresh) null else current.nextCursor
        val generation = if (refresh) ++disputeDiscoveryGeneration else disputeDiscoveryGeneration
        val priorRecords = if (refresh) emptyList() else current.records
        if (refresh) {
            disputeDiscoveryState.value = DisputeDiscoveryUiState(accountUid = actorUid, isLoading = true)
            disputeAppealStates.value = emptyMap()
        } else {
            disputeDiscoveryState.value = current.copy(isLoadingMore = true, errorCode = null)
        }

        viewModelScope.launch {
            try {
                val result = repository.getMyDisputePage(cursor)
                if (generation != disputeDiscoveryGeneration) return@launch
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }
                result.fold(
                    onSuccess = { page ->
                        val mergedById = linkedMapOf<String, PartyDisputeRecord>()
                        priorRecords.forEach { mergedById[it.dispute.id] = it }
                        page.records.forEach { mergedById[it.dispute.id] = it }
                        val merged = mergedById.values.toList()
                        val priorPage = disputeDiscoveryState.value
                        disputeDiscoveryState.value = DisputeDiscoveryUiState(
                            accountUid = actorUid,
                            records = merged,
                            hasMore = page.hasMore,
                            nextCursor = page.nextCursor,
                            skippedMalformed = (if (refresh) 0 else priorPage.skippedMalformed) + page.skippedMalformed
                        )
                        val existingAppeals = if (refresh) emptyMap() else
                            disputeAppealStates.value.filterValues { it.accountUid == actorUid }
                        val pageAppeals = page.records.associate { record ->
                            record.dispute.id to DisputeAppealUiState(
                                accountUid = actorUid,
                                isLoading = false,
                                snapshot = record.appeal,
                                submissionConfirmed = record.appeal.submittedByMe && record.appeal.appealStatus == "PENDING"
                            )
                        }
                        disputeAppealStates.value = existingAppeals + pageAppeals
                        for (record in page.records) {
                            if (generation != disputeDiscoveryGeneration || currentAuthenticatedUid() != actorUid) break
                            repository.reconcilePartyDisputeFromServer(record)
                        }
                    },
                    onFailure = {
                        val latest = disputeDiscoveryState.value
                        if (latest.accountUid == actorUid) {
                            disputeDiscoveryState.value = latest.copy(
                                isLoading = false,
                                isLoadingMore = false,
                                errorCode = "LIST_UNAVAILABLE"
                            )
                        }
                    }
                )
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                if (generation != disputeDiscoveryGeneration) return@launch
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                } else {
                    val latest = disputeDiscoveryState.value
                    if (latest.accountUid == actorUid) {
                        disputeDiscoveryState.value = latest.copy(
                            isLoading = false,
                            isLoadingMore = false,
                            errorCode = "LIST_UNAVAILABLE"
                        )
                    }
                }
            }
        }
    }

    /** Fetch the first page of server-generated receipts for the authenticated payer. */
    fun loadPaymentReceiptHistory() {
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            paymentReceiptHistoryGeneration++
            paymentReceiptHistoryState.value = PaymentReceiptHistoryUiState(errorCode = "NO_AUTH")
            return
        }
        val prior = paymentReceiptHistoryState.value
        if (prior.accountUid == actorUid && prior.isLoading) return
        val generation = ++paymentReceiptHistoryGeneration
        paymentReceiptHistoryState.value = if (prior.accountUid == actorUid) {
            prior.copy(isLoading = true, isLoadingMore = false, errorCode = null)
        } else {
            PaymentReceiptHistoryUiState(accountUid = actorUid, isLoading = true)
        }
        viewModelScope.launch {
            try {
                val result = repository.getMyPaymentReceiptHistory(limit = 25, cursor = null)
                if (generation != paymentReceiptHistoryGeneration) return@launch
                if (currentAuthenticatedUid() != actorUid) {
                    paymentReceiptHistoryState.value = PaymentReceiptHistoryUiState(errorCode = "ACCOUNT_CHANGED")
                    return@launch
                }
                result.fold(
                    onSuccess = { page -> PaymentReceiptHistoryUiState(
                        accountUid = actorUid,
                        receipts = page.receipts,
                        hasMore = page.hasMore,
                        nextCursor = page.nextCursor
                    ) },
                    onFailure = {
                        val latest = paymentReceiptHistoryState.value
                        (latest.takeIf { it.accountUid == actorUid } ?: PaymentReceiptHistoryUiState(accountUid = actorUid))
                            .copy(isLoading = false, errorCode = "HISTORY_UNAVAILABLE")
                    }
                ).also { paymentReceiptHistoryState.value = it }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                if (generation != paymentReceiptHistoryGeneration) return@launch
                val latest = paymentReceiptHistoryState.value
                paymentReceiptHistoryState.value = if (currentAuthenticatedUid() == actorUid) {
                    (latest.takeIf { it.accountUid == actorUid } ?: PaymentReceiptHistoryUiState(accountUid = actorUid))
                        .copy(isLoading = false, errorCode = "HISTORY_UNAVAILABLE")
                } else {
                    PaymentReceiptHistoryUiState(errorCode = "ACCOUNT_CHANGED")
                }
            }
        }
    }

    /** Load the next server page only after a valid cursor has been received. */
    fun loadMorePaymentReceipts() {
        val current = paymentReceiptHistoryState.value
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            paymentReceiptHistoryGeneration++
            paymentReceiptHistoryState.value = PaymentReceiptHistoryUiState(errorCode = "NO_AUTH")
            return
        }
        if (current.accountUid != actorUid) {
            loadPaymentReceiptHistory()
            return
        }
        if (!current.hasMore || current.isLoading || current.isLoadingMore || current.nextCursor == null) return
        val cursor = current.nextCursor
        val generation = ++paymentReceiptHistoryGeneration
        paymentReceiptHistoryState.value = current.copy(isLoadingMore = true, errorCode = null)
        viewModelScope.launch {
            try {
                val result = repository.getMyPaymentReceiptHistory(limit = 25, cursor = cursor)
                if (generation != paymentReceiptHistoryGeneration) return@launch
                if (currentAuthenticatedUid() != actorUid) {
                    paymentReceiptHistoryState.value = PaymentReceiptHistoryUiState(errorCode = "ACCOUNT_CHANGED")
                    return@launch
                }
                result.fold(
                    onSuccess = { page ->
                        val latest = paymentReceiptHistoryState.value
                        val byId = (latest.receipts + page.receipts).associateBy { it.receiptId }
                        latest.copy(
                            isLoadingMore = false,
                            receipts = byId.values.toList(),
                            hasMore = page.hasMore,
                            nextCursor = page.nextCursor,
                            errorCode = null
                        )
                    },
                    onFailure = { paymentReceiptHistoryState.value.copy(isLoadingMore = false, errorCode = "HISTORY_UNAVAILABLE") }
                ).also { paymentReceiptHistoryState.value = it }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                if (generation != paymentReceiptHistoryGeneration) return@launch
                val latest = paymentReceiptHistoryState.value
                paymentReceiptHistoryState.value = if (currentAuthenticatedUid() == actorUid) {
                    latest.copy(isLoadingMore = false, errorCode = "HISTORY_UNAVAILABLE")
                } else {
                    PaymentReceiptHistoryUiState(errorCode = "ACCOUNT_CHANGED")
                }
            }
        }
    }

    /** Fetch detail by receipt id; the server repeats the payer ownership check. */
    fun loadPaymentReceiptDetail(receiptId: String) {
        if (receiptId.isBlank()) return
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            paymentReceiptDetailGeneration++
            paymentReceiptDetailState.value = PaymentReceiptDetailUiState(receiptId = receiptId, errorCode = "NO_AUTH")
            return
        }
        val generation = ++paymentReceiptDetailGeneration
        paymentReceiptDetailState.value = PaymentReceiptDetailUiState(isLoading = true, receiptId = receiptId)
        viewModelScope.launch {
            try {
                val result = repository.getMyPaymentReceipt(receiptId)
                if (generation != paymentReceiptDetailGeneration) return@launch
                if (currentAuthenticatedUid() != actorUid) {
                    paymentReceiptDetailState.value = PaymentReceiptDetailUiState(errorCode = "ACCOUNT_CHANGED")
                    return@launch
                }
                paymentReceiptDetailState.value = result.fold(
                    onSuccess = { receipt -> PaymentReceiptDetailUiState(receipt = receipt, receiptId = receipt.receiptId) },
                    onFailure = { PaymentReceiptDetailUiState(receiptId = receiptId, errorCode = "DETAIL_UNAVAILABLE") }
                )
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                if (generation != paymentReceiptDetailGeneration) return@launch
                paymentReceiptDetailState.value = if (currentAuthenticatedUid() == actorUid) {
                    PaymentReceiptDetailUiState(receiptId = receiptId, errorCode = "DETAIL_UNAVAILABLE")
                } else {
                    PaymentReceiptDetailUiState(errorCode = "ACCOUNT_CHANGED")
                }
            }
        }
    }

    fun clearPaymentReceiptDetail() {
        paymentReceiptDetailGeneration++
        paymentReceiptDetailState.value = PaymentReceiptDetailUiState()
    }

    /**
     * Submit one party appeal with a Room-backed retry identity. Every attempt first reads the party-only
     * server status; Room cannot authorize eligibility or replace a server response.
     */
    fun submitDisputeAppeal(disputeId: String, grounds: String) {
        val normalizedGrounds = grounds.trim()
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            disputeAppealStates.value = emptyMap()
            return
        }
        if (normalizedGrounds.length !in 10..2_000 || disputeId.isBlank()) {
            val current = disputeAppealStates.value[disputeId]
                ?.takeIf { it.accountUid == actorUid }
                ?: DisputeAppealUiState(accountUid = actorUid, isLoading = false)
            disputeAppealStates.value = disputeAppealStates.value +
                (disputeId to current.copy(errorCode = "INVALID_GROUNDS"))
            return
        }
        val current = disputeAppealStates.value[disputeId]
            ?.takeIf { it.accountUid == actorUid }
            ?: DisputeAppealUiState(accountUid = actorUid, isLoading = false)
        if (current.isSubmitting) return
        val loading = current.copy(
            accountUid = actorUid,
            isLoading = false,
            isSubmitting = true,
            submissionConfirmed = false,
            errorCode = null
        )
        disputeAppealStates.value = disputeAppealStates.value + (disputeId to loading)

        viewModelScope.launch {
            try {
                val intent = appealIntentStore.getOrCreate(DisputeAppealIntent(
                    accountUid = actorUid,
                    disputeId = disputeId,
                    action = "raise",
                    binding = normalizedGrounds,
                    requestId = UUID.randomUUID().toString()
                ))
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }

                // Reconcile process-death/uncertain outcomes before any retry. An existing authoritative
                // appeal, even one submitted by the other party, prevents another raise attempt.
                val beforeResult = repository.getMyDisputeAppealStatus(disputeId)
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }
                val before = beforeResult.getOrNull()
                if (before == null) {
                    disputeAppealStates.value = disputeAppealStates.value +
                        (disputeId to loading.copy(isSubmitting = false, errorCode = "STATUS_UNAVAILABLE"))
                    return@launch
                }
                if (before.appealStatus != "NOT_SUBMITTED") {
                    appealIntentStore.acknowledge(intent)
                    publishAppealSnapshot(
                        actorUid,
                        disputeId,
                        before,
                        confirmed = before.matchesSubmissionIdentity(intent.requestId, normalizedGrounds)
                    )
                    return@launch
                }
                if (!before.eligible) {
                    // The server has authoritatively resolved this request as ineligible before a raise.
                    appealIntentStore.acknowledge(intent)
                    publishAppealSnapshot(actorUid, disputeId, before, confirmed = false)
                    return@launch
                }

                val submitted = repository.appealDispute(disputeId, normalizedGrounds, intent.requestId)
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }
                val statusResult = repository.getMyDisputeAppealStatus(disputeId)
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                    return@launch
                }
                val snapshot = statusResult.getOrNull()
                if (snapshot == null) {
                    disputeAppealStates.value = disputeAppealStates.value +
                        (disputeId to loading.copy(isSubmitting = false, errorCode = "SUBMISSION_UNCONFIRMED"))
                    return@launch
                }

                val exactRequest = snapshot.matchesSubmissionIdentity(intent.requestId, normalizedGrounds)
                val anotherAuthoritativeAppeal = snapshot.appealStatus != "NOT_SUBMITTED"
                if (exactRequest || anotherAuthoritativeAppeal) {
                    appealIntentStore.acknowledge(intent)
                    publishAppealSnapshot(actorUid, disputeId, snapshot, confirmed = exactRequest)
                } else {
                    disputeAppealStates.value = disputeAppealStates.value + (disputeId to loading.copy(
                        isSubmitting = false,
                        snapshot = snapshot,
                        submissionConfirmed = false,
                        errorCode = if (submitted) "SUBMISSION_UNCONFIRMED" else "SUBMISSION_REJECTED"
                    ))
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                if (currentAuthenticatedUid() != actorUid) {
                    clearAppealStateIfOwnedBy(actorUid)
                } else {
                    val state = disputeAppealStates.value[disputeId]
                        ?.takeIf { it.accountUid == actorUid }
                        ?: loading
                    disputeAppealStates.value = disputeAppealStates.value + (disputeId to state.copy(
                        isLoading = false,
                        isSubmitting = false,
                        submissionConfirmed = false,
                        errorCode = "SUBMISSION_UNCONFIRMED"
                    ))
                }
            }
        }
    }


    // ==================== AUTH-001: Phone Authentication Methods ====================

    // AUTH-002: Store phone number for session persistence
    private var pendingPhoneNumber: String? = null

    fun sendOtp(phoneNumber: String, onResult: (Boolean, String?) -> Unit) {
        pendingPhoneNumber = phoneNumber
        phoneNumberFromUi = phoneNumber
        viewModelScope.launch {
            authState.value = AuthState.SendingOtp
            authError.value = null
            phoneError.value = null

            if (phoneNumber.isBlank() || phoneNumber.length < 10) {
                val error = "Please enter a valid phone number"
                phoneError.value = error
                authState.value = AuthState.Error(error)
                onResult(false, error)
                return@launch
            }

            try {
                val result = phoneVerificationService.sendOtp(phoneNumber)
                when (result) {
                    is OtpResponse.Success -> {
                        authState.value = AuthState.OtpSent
                        phoneError.value = null
                        otpRequestId = result.requestId
                        onResult(true, null)
                    }
                    is OtpResponse.Error -> {
                        val error = result.message
                        phoneError.value = error
                        authState.value = AuthState.Error(error)
                        authError.value = error
                        onResult(false, error)
                    }
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                val error = e.message ?: "Failed to send OTP"
                authState.value = AuthState.Error(error)
                authError.value = error
                onResult(false, error)
            }
        }
    }

    fun verifyOtp(otpCode: String, onResult: (Boolean, String?) -> Unit) {
        viewModelScope.launch {
            authState.value = AuthState.VerifyingOtp
            authError.value = null
            otpError.value = null

            if (otpCode.length != 6) {
                val error = "Please enter the 6-digit code"
                otpError.value = error
                authState.value = AuthState.Error(error)
                onResult(false, error)
                return@launch
            }

            try {
                val result = phoneVerificationService.verifyOtp(phoneNumberFromUi, otpCode, otpRequestId)
                when (result) {
                    is VerificationResponse.Valid -> {
                        authState.value = AuthState.SignedIn
                        isAuthenticated.value = true
                        currentUserPhone.value = phoneNumberFromUi
                        otpError.value = null
                        // AUTH-002: Persist session
                        val deviceId = sessionManager.getDeviceId(appContext)
                        sessionManager.saveSession(
                            isAuthenticated = true,
                            phone = phoneNumberFromUi,
                            userId = result.userId ?: otpRequestId ?: pendingPhoneNumber ?: "",
                            deviceId = deviceId
                        )
                        onResult(true, null)
                    }
                    is VerificationResponse.Error -> {
                        val error = result.message
                        authState.value = AuthState.Error(error)
                        authError.value = error
                        otpError.value = error
                        onResult(false, error)
                    }
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                val error = e.message ?: "Verification failed"
                authState.value = AuthState.Error(error)
                authError.value = error
                otpError.value = error
                onResult(false, error)
            }
        }
    }

    fun retryAuth() {
        authError.value = null
        phoneError.value = null
        otpError.value = null
        if (authState.value is AuthState.Error) {
            authState.value = AuthState.SignedOut
        }
    }

    /** R10-P2-02: the outcome of the last report, shown to the person who filed it. */
    val reportState = MutableStateFlow<ReportUiState>(ReportUiState.Idle)

    /** INCIDENT-01: the safety report flow, kept separate from [reportState] so a failed report does
     *  not overwrite the safety screen's message (or the reverse). */
    val incidentState = MutableStateFlow<IncidentUiState>(IncidentUiState.Idle)
    /**
     * REM-128: the outcome of a MESSAGE report.
     *
     * Its own holder, not a reuse of [reportState]: a message report is opened from the chat bubble
     * for a specific message, and the person-report form can be open in the same session. Sharing
     * one state object would show "your report was filed" against the wrong form.
     */
    val messageReportState = MutableStateFlow<MessageReportUiState>(MessageReportUiState.Idle)
    /**
     * GAP-007: the outcome of the last block or unblock.
     *
     * Separate from every report state: blocking is not reporting. A report asks a moderator to act;
     * a block is the user acting for themselves, immediately and without review. Sharing a state
     * object would put "your report is filed" over a block that already took effect.
     */
    val blockState = MutableStateFlow<BlockUiState>(BlockUiState.Idle)
    val reviewModerationState =
        MutableStateFlow<ReviewModerationUiState>(ReviewModerationUiState.Idle)

    // --- GAP-010: professional licences ---------------------------------------------------------------
    //
    // Its own state holder, not a reuse of the KYC submission state: a licence and an identity document
    // are decided by different reviewers under different capabilities, and showing "identity submitted"
    // over a licence that was refused would be the wrong sentence on the wrong field.
    private val _tradeLicenceState = MutableStateFlow<TradeLicenceUiState>(TradeLicenceUiState.Idle)
    val tradeLicenceState: StateFlow<TradeLicenceUiState> = _tradeLicenceState.asStateFlow()

    /**
     * GAP-010: submit a licence reference for a regulated trade.
     *
     * The trade is checked against the client's copy before the call, so an unregulated trade never
     * becomes a queued review item. That is convenience, not enforcement: `trade_licences` is
     * unwritable by any client, and the quote rule reads the stored record, so the server does not
     * depend on this check having run.
     */
    fun submitTradeLicence(trade: String, reference: String) {
        if (_tradeLicenceState.value is TradeLicenceUiState.Submitting) return
        if (!TradeLicensing.requiresLicence(trade)) {
            _tradeLicenceState.value =
                TradeLicenceUiState.Failed("Only regulated trades need a licence.")
            return
        }
        if (currentAuthenticatedUid() == null) {
            _tradeLicenceState.value =
                TradeLicenceUiState.Failed("Sign in to submit a licence reference.")
            return
        }
        _tradeLicenceState.value = TradeLicenceUiState.Submitting
        viewModelScope.launch {
            val failed = firebaseService.submitTradeLicence(trade, reference)
            _tradeLicenceState.value = if (failed == null) {
                TradeLicenceUiState.Submitted(
                    "Your $trade licence reference is saved and will be reviewed."
                )
            } else {
                TradeLicenceUiState.Failed(failed)
            }
        }
    }

    /** Clear the licence sentence without touching what was typed. */
    fun resetTradeLicenceState() {
        if (_tradeLicenceState.value is TradeLicenceUiState.Submitting) return
        _tradeLicenceState.value = TradeLicenceUiState.Idle
    }

    // ============ GAP-010: the reviewer's licence queue ============

    /**
     * The worklist and the decision being composed.
     *
     * `awaitingDecision` and `expired` are NOT recomputed here: the server sends both, and this state
     * stores them verbatim. A second copy of "is this outstanding" on the client would eventually
     * disagree with the server's, and the disagreement shows as an Approve button on a decided row.
     *
     * `expiresAtInput` starts empty rather than at "0", because 0 is a MEANING and not an absence: it
     * says the authority issued a permanent licence. An operator who never touched the field and an
     * operator who deliberately entered "never" must not produce the same value by accident.
     */
    data class LicenceQueueState(
        val rows: List<LicenceQueueRow> = emptyList(),
        val isLoading: Boolean = false,
        val errorMessage: String? = null,
        val selected: LicenceQueueRow? = null,
        val note: String = "",
        val expiresAtInput: String = "",
        val isDeciding: Boolean = false,
        val decisionMessage: String? = null
    )

    private val _licenceQueue = MutableStateFlow(LicenceQueueState())
    val licenceQueue: StateFlow<LicenceQueueState> = _licenceQueue.asStateFlow()

    fun loadLicenceQueue() {
        if (_licenceQueue.value.isLoading) return
        _licenceQueue.value = _licenceQueue.value.copy(isLoading = true, errorMessage = null)
        viewModelScope.launch {
            try {
                firebaseService.getTradeLicenceQueue().fold(
                    onSuccess = { rows ->
                        _licenceQueue.value = _licenceQueue.value.copy(
                            rows = rows, isLoading = false, errorMessage = null
                        )
                    },
                    onFailure = { error ->
                        _licenceQueue.value = _licenceQueue.value.copy(
                            isLoading = false,
                            errorMessage = error.message ?: "Could not load the licence queue."
                        )
                    }
                )
            } finally {
                _licenceQueue.value = _licenceQueue.value.copy(isLoading = false)
            }
        }
    }

    fun selectLicenceForDecision(row: LicenceQueueRow?) {
        _licenceQueue.value = _licenceQueue.value.copy(
            selected = row, note = "", expiresAtInput = "", decisionMessage = null
        )
    }

    fun setLicenceDecisionNote(text: String) {
        _licenceQueue.value = _licenceQueue.value.copy(note = text)
    }

    /**
     * The expiry, as the authority prints it.
     *
     * Accepts an ISO date (`2027-03-31`) or epoch millis, because a reviewer copying a date off a
     * certificate should not have to convert it. An unparseable value is refused here rather than
     * sent, so the operator is told before a refusal that would not name the field.
     */
    fun setLicenceExpiryInput(text: String) {
        _licenceQueue.value = _licenceQueue.value.copy(expiresAtInput = text)
    }

    fun decideSelectedLicence(status: String) {
        val state = _licenceQueue.value
        val row = state.selected ?: return
        if (state.isDeciding) return
        val note = state.note.trim()
        // The server enforces the same floor. Checked here so the operator is told which field is
        // short, rather than receiving a refusal they cannot map back to the form.
        if (status == "REJECTED" && note.length < 10) {
            _licenceQueue.value = state.copy(
                errorMessage = "Give the reason for the refusal, so the worker can correct the reference."
            )
            return
        }
        val expiresAt = com.example.data.remote.parseExpiry(state.expiresAtInput)
        if (expiresAt == null) {
            _licenceQueue.value = state.copy(
                errorMessage = "Enter the expiry as 2027-03-31, or leave it empty for a licence that never expires."
            )
            return
        }
        _licenceQueue.value = state.copy(isDeciding = true, errorMessage = null)
        viewModelScope.launch {
            try {
                val failed = firebaseService.reviewTradeLicence(
                    workerUid = row.workerUid,
                    trade = row.trade,
                    status = status,
                    note = note,
                    expiresAt = expiresAt
                )
                if (failed == null) {
                    _licenceQueue.value = _licenceQueue.value.copy(
                        isDeciding = false,
                        selected = null,
                        note = "",
                        expiresAtInput = "",
                        decisionMessage = "${row.trade} licence for ${row.workerUid} ${
                            if (status == "APPROVED") "approved" else "refused"
                        }."
                    )
                    loadLicenceQueue()
                } else {
                    _licenceQueue.value = _licenceQueue.value.copy(
                        isDeciding = false, errorMessage = failed
                    )
                }
            } finally {
                _licenceQueue.value = _licenceQueue.value.copy(isDeciding = false)
            }
        }
    }


    // --- GAP-007 AC4: the user's own report history ---------------------------------------------------
    //
    // THREE STATES AND A LIST, rather than a sealed outcome, because they are independent: a refresh
    // that fails must not erase the rows already on screen. A person who opens "my reports" while
    // offline should still see what they filed.
    //
    // The list is loaded on demand (when the screen opens), NOT collected continuously: `reports` is
    // written only by `fileReport` and `resolveReport`, both of which the person triggers or waits
    // for, so a live listener for the whole session would be a listener paying for changes nobody is
    // looking at.
    private val _reportHistory = MutableStateFlow<List<ReportHistoryItem>>(emptyList())
    val reportHistory: StateFlow<List<ReportHistoryItem>> = _reportHistory.asStateFlow()

    private val _reportHistoryLoading = MutableStateFlow(false)
    val reportHistoryLoading: StateFlow<Boolean> = _reportHistoryLoading.asStateFlow()

    private val _reportHistoryMessage = MutableStateFlow<String?>(null)
    val reportHistoryMessage: StateFlow<String?> = _reportHistoryMessage.asStateFlow()

    /**
     * GAP-007 AC4: load the reports this account filed.
     *
     * Reads the SERVER collection, not the local `reports` table: a message report writes no local
     * row, so the Room list would be missing every report filed inside a conversation -- which is
     * the harassment case this feature exists for.
     *
     * A signed-out caller gets an empty list and a sentence, not an empty screen that reads as "you
     * never reported anything". An empty result while signed in says something different again, and
     * the screen is responsible for that wording; here it just decides whether to say anything.
     */
    fun loadReportHistory() {
        val uid = currentAuthenticatedUid()
        if (uid == null) {
            _reportHistory.value = emptyList()
            _reportHistoryMessage.value = "Sign in to see the reports you have filed."
            return
        }
        _reportHistoryLoading.value = true
        _reportHistoryMessage.value = null
        viewModelScope.launch {
            try {
                _reportHistory.value = repository.getMyReportHistory(uid).first()
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (t: Throwable) {
                // The rows already on screen stay. Replacing a real history with an error would hide
                // the only copy the person can see.
                _reportHistoryMessage.value =
                    "Could not load your reports. Your filed reports are not lost — this screen just could not reach them."
            } finally {
                _reportHistoryLoading.value = false
            }
        }
    }

    /** Clear the history screen's sentence without touching the rows. */
    fun clearReportHistoryMessage() {
        _reportHistoryMessage.value = null
    }

    fun resetReportState() {
        if (reportState.value is ReportUiState.Filing) return
        reportState.value = ReportUiState.Idle
    }

    /**
     * R10-P2-02: file a report the platform can act on.
     *
     * The local row used to be the whole report: invisible to every operator, gone on reinstall. The
     * category is chosen in the dialog (and validated on the server), the priority and the response
     * target come back from the server, and the confirmation shows that — not a generic "thanks".
     */
    fun reportUser(report: com.example.data.db.ReportEntity) {
        if (reportState.value is ReportUiState.Filing) return
        viewModelScope.launch {
            // C2: reports need a real reporter id — drop unauthenticated reports instead
            // of filing them under an "anonymous" placeholder nobody can audit.
            // C2-2 Fix #3 (F7): and never file them under the newest Room row's id, which may
            // belong to a different account on this device.
            val currentUserId = currentAuthenticatedUid()
            if (currentUserId == null) {
                reportState.value = ReportUiState.Failed(
                    "Sign in first — a report has to be attributable to reach an operator."
                )
                return@launch
            }
            if (report.description.trim().length < 10) {
                reportState.value = ReportUiState.Failed(
                    "Describe what happened, in at least a sentence, so an operator can act on it."
                )
                return@launch
            }
            reportState.value = ReportUiState.Filing
            val updatedReport = report.copy(reportedBy = currentUserId)
            when (val outcome = repository.reportUser(updatedReport)) {
                is ReportSubmissionOutcome.Filed ->
                    reportState.value = ReportUiState.Filed(outcome.message)
                is ReportSubmissionOutcome.Rejected ->
                    reportState.value = ReportUiState.Failed(outcome.message)
            }
        }
    }

    /**
     * INCIDENT-01: report that someone is unsafe.
     *
     * Kept apart from [reportUser] because the server does something different with it: a HIGH
     * severity freezes the named account at intake and a CRITICAL one also pages the safety officer.
     * The screen shows [IncidentUiState.Filed.immediateAction] verbatim rather than composing its own
     * sentence — telling a frightened person "we froze their account" when the server only queued the
     * report would be the worst kind of lie.
     */
    fun reportSafetyIncident(
        type: String,
        severity: String,
        narrative: String,
        subjectUid: String? = null,
        jobId: String? = null
    ) {
        if (incidentState.value is IncidentUiState.Filing) return
        viewModelScope.launch {
            if (currentAuthenticatedUid() == null) {
                incidentState.value = IncidentUiState.Failed(
                    "Sign in first — a safety report has to be attributable to reach the safety team."
                )
                return@launch
            }
            if (narrative.trim().length < 20) {
                incidentState.value = IncidentUiState.Failed(
                    "Describe what happened, in a sentence or two, so the safety team can act on it."
                )
                return@launch
            }
            incidentState.value = IncidentUiState.Filing
            when (val outcome = repository.reportSafetyIncident(type, severity, narrative, subjectUid, jobId)) {
                is IncidentSubmissionOutcome.Filed ->
                    incidentState.value = IncidentUiState.Filed(outcome.immediateAction, outcome.message)
                is IncidentSubmissionOutcome.Rejected ->
                    incidentState.value = IncidentUiState.Failed(outcome.message)
            }
        }
    }

    /**
     * T43: file a bug report and hand back the reference number.
     *
     * WHY THIS IS A SUSPEND FUNCTION RETURNING A PAIR rather than a UiState flow like the safety-incident
     * reporter above.
     *
     * The bug sheet needs the reference number *in the same interaction* that submitted it -- it renders
     * the reference as the sheet's final content, and the person may copy it before dismissing. A state
     * flow would make the sheet observe a value that could be reset by navigating away, and the one thing
     * that must not be lost is the reference. Returning it directly also lets the sheet decide what to
     * show on failure without a second screen of state.
     *
     * `FirebaseService.submitBugReport` already refuses to report success when the server returns no
     * reference -- a 200 without one means nothing was stored -- so the `null` half of this pair is
     * genuinely "not filed", never "filed but we forgot the number".
     *
     * Sign-in is checked here rather than in the sheet so there is exactly one place that decides what
     * "cannot report" means.
     */
    suspend fun submitBugReport(
        category: String,
        title: String,
        description: String,
        screen: String
    ): Pair<String?, String> {
        if (currentAuthenticatedUid() == null) {
            return null to "Sign in first so we can reach you about the report."
        }
        return firebaseService.submitBugReport(category, title, description, screen)
    }

    /**
     * T44: send a suggested improvement, returning its reference.
     *
     * Same shape as [submitBugReport] and for the same reason -- the sheet renders the reference as its
     * final content, so it must be held by the interaction rather than by an observable state that a
     * navigation could reset.
     */
    suspend fun submitSuggestion(
        title: String,
        description: String,
        area: String,
        screen: String
    ): Pair<String?, String> {
        if (currentAuthenticatedUid() == null) {
            return null to "Sign in first so we can credit the idea to you."
        }
        return firebaseService.submitSuggestion(title, description, area, screen)
    }

    /** REM-132 customer support calls; request ids are created by the sheet and retained for exact retries. */
    suspend fun createSupportTicket(
        requestId: String,
        subject: String,
        description: String,
    ): Result<com.example.data.remote.SupportTicketMutation> {
        if (currentAuthenticatedUid() == null) {
            return Result.failure(IllegalStateException("Sign in to contact support."))
        }
        return firebaseService.createSupportTicket(requestId, subject, description)
    }

    suspend fun getMySupportTickets(): Result<com.example.data.remote.SupportTicketList> {
        if (currentAuthenticatedUid() == null) {
            return Result.failure(IllegalStateException("Sign in to see your support tickets."))
        }
        return firebaseService.getMySupportTickets()
    }

    suspend fun getMySupportTicket(reference: String): Result<com.example.data.remote.SupportTicketThread> {
        if (currentAuthenticatedUid() == null) {
            return Result.failure(IllegalStateException("Sign in to view this support ticket."))
        }
        return firebaseService.getMySupportTicket(reference)
    }

    suspend fun replyToSupportTicket(
        reference: String,
        requestId: String,
        message: String,
    ): Result<com.example.data.remote.SupportTicketMutation> {
        if (currentAuthenticatedUid() == null) {
            return Result.failure(IllegalStateException("Sign in to reply to support."))
        }
        return firebaseService.replyToSupportTicket(reference, requestId, message)
    }

    private fun canManageSupportTickets(): Boolean {
        val access = adminAccess.value as? com.example.data.remote.AdminAccess.Granted ?: return false
        return !access.malformed && AdminCapability.SUPPORT_TICKET_MANAGE in access.capabilities
    }

    suspend fun getSupportTicketQueue(): Result<com.example.data.remote.SupportTicketList> {
        if (!canManageSupportTickets()) {
            return Result.failure(IllegalStateException("Support-ticket access is not available for this operator."))
        }
        return firebaseService.getSupportTicketQueue()
    }

    suspend fun getSupportTicketDetails(reference: String): Result<com.example.data.remote.SupportTicketThread> {
        if (!canManageSupportTickets()) {
            return Result.failure(IllegalStateException("Support-ticket access is not available for this operator."))
        }
        return firebaseService.getSupportTicketDetails(reference)
    }

    suspend fun updateSupportTicket(
        reference: String,
        requestId: String,
        action: String,
        status: String? = null,
        message: String? = null,
    ): Result<com.example.data.remote.SupportTicketMutation> {
        if (!canManageSupportTickets()) {
            return Result.failure(IllegalStateException("Support-ticket access is not available for this operator."))
        }
        return firebaseService.updateSupportTicket(reference, requestId, action, status, message)
    }

    /**
     * INCIDENT-01: clear the last safety-report outcome.
     *
     * Separate from opening the sheet: the outcome is shown *on* the sheet, so dismissing it closes the
     * sheet too, and a stale "your report was filed" must not greet the next person to open it.
     */
    fun resetIncidentState() {
        incidentState.value = IncidentUiState.Idle
    }

    /**
     * REVIEW-MOD: report a review that should not be public.
     *
     * [ReviewReportUiState.Filed] means the report is recorded, not that the review is hidden — those
     * are different sentences and the screen must not merge them.
     */
    fun reportReviewForModeration(reviewId: String, reason: String) {
        if (reviewReportState.value is ReviewReportUiState.Filing) return
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            reviewReportState.value = ReviewReportUiState.Failed("Sign in to report a review.")
            return
        }
        val generation = ++reviewReportGeneration
        viewModelScope.launch {
            reviewReportState.value = ReviewReportUiState.Filing
            val outcome = repository.reportReviewForModeration(reviewId, reason)
            if (generation != reviewReportGeneration || currentAuthenticatedUid() != actorUid) return@launch
            when (outcome) {
                is ReviewReportOutcome.Filed ->
                    reviewReportState.value = ReviewReportUiState.Filed(outcome.message)
                is ReviewReportOutcome.Rejected ->
                    reviewReportState.value = ReviewReportUiState.Failed(outcome.message)
            }
        }
    }

    /**
     * GAP-013: respond to a review about the caller, who must be its subject.
     *
     * Mirrors [reportReviewForModeration]: a generation counter so a stale result from a previous
     * profile visit cannot land on the current one, and a `Responding` guard so a fast double tap
     * cannot fire two calls (the server would refuse the second, but the user should not have to
     * learn that from an error).
     */
    fun respondToReview(reviewId: String, response: String) {
        if (reviewResponseState.value is ReviewResponseUiState.Responding) return
        val actorUid = currentAuthenticatedUid()
        if (actorUid == null) {
            reviewResponseState.value = ReviewResponseUiState.Failed("Sign in to respond to a review.")
            return
        }
        val generation = ++reviewResponseGeneration
        viewModelScope.launch {
            reviewResponseState.value = ReviewResponseUiState.Responding
            val outcome = repository.respondToReview(reviewId, response)
            if (generation != reviewResponseGeneration || currentAuthenticatedUid() != actorUid) return@launch
            when (outcome) {
                is ReviewResponseOutcome.Responded ->
                    reviewResponseState.value = ReviewResponseUiState.Responded(outcome.message)
                is ReviewResponseOutcome.Rejected ->
                    reviewResponseState.value = ReviewResponseUiState.Failed(outcome.message)
            }
        }
    }

    /**
     * REM-128: report a specific message inside a job.
     *
     * Returns immediately while a report is in flight. That guard is the duplicate-submission
     * protection: the sheet's button is disabled while `Filing`, but a fast double tap can land two
     * calls before the first frame recomposes, and two identical reports in the moderation queue is
     * a moderator's time spent on one incident twice. A second tap is dropped, not queued.
     */
    fun reportMessageForModeration(
        jobId: String,
        messageId: String,
        authorUid: String,
        authorName: String,
        category: String,
        details: String
    ) {
        if (messageReportState.value is MessageReportUiState.Filing) return
        viewModelScope.launch {
            if (currentAuthenticatedUid() == null) {
                messageReportState.value =
                    MessageReportUiState.Failed("Sign in to report a message.")
                return@launch
            }
            if (jobId.isBlank() || messageId.isBlank()) {
                messageReportState.value = MessageReportUiState.Failed(
                    "We could not tell which message you meant. Close the chat and open it again."
                )
                return@launch
            }
            messageReportState.value = MessageReportUiState.Filing
            when (
                val outcome = repository.reportMessage(
                    jobId = jobId,
                    messageId = messageId,
                    authorUid = authorUid,
                    authorName = authorName,
                    category = category,
                    details = details
                )
            ) {
                is ReportSubmissionOutcome.Filed ->
                    messageReportState.value = MessageReportUiState.Filed(
                        // The server's own acknowledgement, not a local "thanks": it names the
                        // response target the operator committed to.
                        message = outcome.message.takeIf { it.isNotBlank() }
                            ?: "Your report is recorded. A moderator will review it."
                    )
                is ReportSubmissionOutcome.Rejected ->
                    messageReportState.value = MessageReportUiState.Failed(outcome.message)
            }
        }
    }

    /** REM-128: clear a message-report outcome once the reporter has read it. */
    fun resetMessageReportState() {
        if (messageReportState.value is MessageReportUiState.Filing) return
        messageReportState.value = MessageReportUiState.Idle
    }

    /** REVIEW-MOD: clear a review-report outcome once the user has read it. */
    fun resetReviewReportState() {
        reviewReportGeneration++
        reviewReportState.value = ReviewReportUiState.Idle
    }

    /** GAP-013: clear a review-response outcome once the user has read it. */
    fun resetReviewResponseState() {
        reviewResponseGeneration++
        reviewResponseState.value = ReviewResponseUiState.Idle
    }

    /**
     * GAP-007: block a person.
     *
     * The guard on `Working` is the duplicate-submission protection, for the same reason as the
     * message report: a fast double tap can land two calls before the first frame recomposes, and a
     * second block would only re-write the same hashed document. Dropped, not queued.
     */
    fun blockUser(blockedUid: String, reason: String, note: String = "") {
        if (blockState.value is BlockUiState.Working) return
        viewModelScope.launch {
            if (currentAuthenticatedUid() == null) {
                blockState.value = BlockUiState.Failed("Sign in to block someone.")
                return@launch
            }
            blockState.value = BlockUiState.Working
            val failure = repository.blockUser(blockedUid = blockedUid, reason = reason, note = note)
            blockState.value = if (failure == null) {
                // The consequence is stated, not just "done": a block the user believes hides them
                // from a person they can still see would be a false sense of safety.
                BlockUiState.Done(
                    "Blocked. You will not see their posts, and you cannot quote each other's jobs."
                )
            } else {
                BlockUiState.Failed(failure)
            }
        }
    }

    /** GAP-007: remove a block. */
    fun unblockUser(blockedUid: String) {
        if (blockState.value is BlockUiState.Working) return
        viewModelScope.launch {
            if (currentAuthenticatedUid() == null) {
                blockState.value = BlockUiState.Failed("Sign in to unblock someone.")
                return@launch
            }
            blockState.value = BlockUiState.Working
            val failure = repository.unblockUser(blockedUid)
            blockState.value = if (failure == null) {
                BlockUiState.Done("Unblocked. Their jobs and messages are visible again.")
            } else {
                BlockUiState.Failed(failure)
            }
        }
    }

    /** GAP-007: clear the block outcome once the user has read it. */
    fun resetBlockState() {
        if (blockState.value is BlockUiState.Working) return
        blockState.value = BlockUiState.Idle
    }

    /** REVIEW-MOD: decide a review report. The server refuses this for anyone who is not an admin. */
    fun decideReviewModeration(reportId: String, outcome: String, rationale: String) {
        if (reviewModerationState.value is ReviewModerationUiState.Deciding) return
        viewModelScope.launch {
            if (rationale.trim().length < 10) {
                reviewModerationState.value = ReviewModerationUiState.Failed(
                    "A moderation has to be explainable afterwards — write at least a sentence."
                )
                return@launch
            }
            reviewModerationState.value = ReviewModerationUiState.Deciding
            when (val result = repository.decideReviewModeration(reportId, outcome, rationale)) {
                is ReviewModerationOutcome.Decided ->
                    reviewModerationState.value =
                        ReviewModerationUiState.Decided(result.visibility, result.message)
                is ReviewModerationOutcome.Rejected ->
                    reviewModerationState.value = ReviewModerationUiState.Failed(result.message)
            }
        }
    }

    /**
     * R15-P2-01: opening ONE notification clears ONE badge.
     *
     * The drawer's only read path was `markAllNotificationsRead()`, called from the click handler,
     * so tapping a single "your quote was accepted" cleared the badge on every other unread message
     * too -- including the ones the user had not seen. The per-row repository call already existed
     * (`markNotificationRead`) and had no caller, which is how a correct primitive goes unused.
     *
     * Scoped to the authenticated uid: a notification id from another account must not be editable
     * here, so the row is marked read only if it belongs to the current user.
     */
    fun markNotificationRead(notificationId: String) {
        viewModelScope.launch {
            val userId = currentAuthenticatedUid() ?: return@launch
            val owned = notifications.value.any { it.id == notificationId && it.userId == userId }
            if (!owned) return@launch
            repository.markNotificationRead(notificationId)
        }
    }

    fun markAllNotificationsRead() {
        viewModelScope.launch {
            // C2-2 Fix #3 (F7): only the AUTHENTICATED uid's notifications may be marked read.
            val userId = currentAuthenticatedUid() ?: return@launch
            repository.markAllNotificationsRead(userId)
            unreadNotificationCount.value = 0
        }
    }

    fun dismissLogoutBlockedReason() {
        logoutBlockedReason.value = null
    }

    fun logoutUser() {
        viewModelScope.launch {
            val hasUnresolvedJobData = try {
                repository.hasUnresolvedJobWork()
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                // Fail closed: a failed preflight must not turn into a local data purge.
                true
            }
            if (hasUnresolvedJobData) {
                logoutBlockedReason.value =
                    "Job or photo changes are not confirmed yet. Stay signed in while they sync; " +
                        "if an item has failed, review it before signing out. No saved job data was removed."
                if (networkIsConnected.value) flushPendingActions()
                return@launch
            }
            logoutBlockedReason.value = null
            // AUTH-002/AUTH-006: Mirror the identity record to Firestore BEFORE the
            // local cache clearing. Profiles with wallet records must be retained to avoid
            // cascading deletion of unreconciled evidence; the session is still signed out.
            // A minimal identity record is also mirrored server-side so a returning account can
            // be recognised. Worker KYC/activation is never mirrored (admin-controlled).
            // C2-2 Fix #3 (F7): mirror the AUTHENTICATED account's identity record before the wipe.
            // The newest Room row could belong to a different account on a shared/stale device, and
            // mirroring it to Firestore would overwrite the wrong `users/{uid}` document.
            currentUserByUid.value?.let { profile ->
                if (profile.id != DEMO_PROFILE_ID && isAuthenticated.value) {
                    repository.saveUserIdentityToServer(profile)
                }
            }
            // REM-024: revoke refresh tokens while the ID token is still valid, then clear locally.
            firebaseService.revokeMyTokens("LOGOUT")
            // R06-P2-04: the push token is device state, not account state. Delete it before the
            // session ends, otherwise this phone keeps receiving another person's notifications.
            deleteDevicePushToken()
            // Close the authenticated write window BEFORE purging recoverable private intents.
            // Token revocation/push cleanup above still run while the session is authenticated.
            firebaseService.signOut()
            repository.clearAllUserData()
            sessionManager.clearSession()
            stopAvailabilityPublisher()
            setWorkerTemporaryPause(null, System.currentTimeMillis())
            isAvailabilityActionPending.value = false
            authState.value = AuthState.SignedOut
            isAuthenticated.value = false
            authError.value = null
            currentUserPhone.value = null
            selectedProvider.value = null
            selectedJob.value = null
            isAuthModalOpen.value = false
            authPendingAction.value = null
            workerPrivilegeRefreshState.value = WorkerPrivilegeRefreshState()
            trainingReadGeneration++
            trainingAuthorityState.value = TrainingAuthorityState()
            fcmToken.value = null
            hasNotificationPermission.value = false
            // AUDIT-R39: operator state is session state and was never cleared. `isAdminVerified`
            // is a plain `MutableStateFlow(false)` that only ever flips inside `verifyAdminAccess`,
            // so after an administrator signed out the flag stayed true: the next account to sign in
            // on that device saw the Operator badge in the navigation drawer and a console unlocked
            // for decisions on the previous operator's queue. The callables behind the buttons check
            // the `admin` claim, so nothing was authorized that should not be -- but a non-admin was
            // shown another operator's masked IDs and private document paths, and was told they had
            // operator access.
            //
            // The same leak ran through every other operator queue, so they are cleared together:
            // the SOS queue holds live emergency incidents with their locations, the dispute queue
            // holds two other people's arbitration, and `selectedDispute`/`arbitrationResult` hold a
            // decision in progress. None of it belongs to the next account on the device.
            // GAP-006: the whole model is cleared, not just the boolean. The capability set and the role
            // names belong to the previous operator and must not survive into the next account's session.
            // Invalidate any access/queue request still completing for the account that just signed out.
            adminAccessRequestGeneration++
            adminSosQueueRequestGeneration++
            _adminSosLoading.value = false
            adminAccess.value = com.example.data.remote.AdminAccess.Loading
            adminVerificationQueue.value = emptyList()
            _adminSosQueue.value = emptyList()
            _adminSosQueueWarning.value = null
            _adminSosError.value = null
            adminDisputeQueueRequestGeneration++
            adminDisputeQueueOwnerUid = null
            lastDisputePurpose = ""
            lastDisputePurposeActorUid = null
            isAdminDisputeLoading.value = false
            adminDisputeError.value = null
            adminDisputeQueue.value = emptyList()
            selectedDispute.value = null
            arbitrationResult.value = null
        }
    }

                fun clearAuthError() {
        authError.value = null
        phoneError.value = null
        otpError.value = null
        if (authState.value is AuthState.Error) {
            authState.value = AuthState.SignedOut
        }
    }

    /** AUTH-002: Allows the UI (e.g. the Google sign-in activity-result callback) to
     * surface a failure message so it is never silently swallowed by a stuck spinner. */
    fun reportAuthError(message: String) {
        authError.value = message
    }

    // ==================== NOTIF-002: FCM Methods ====================

    // DELETED: initFcm / onFcmTokenRefreshed / clearFcmToken.
    //
    // None had a caller, and keeping them was not neutral. Push registration already happens on
    // every sign-in (`syncPushTopic` -> PushTokenRegistrar.registerCurrentToken), and a refreshed
    // token is registered by `SkillsExchangeMessagingService.onNewToken`. A second, unreferenced
    // implementation of the same three steps reads like the authority on push and is not: if it
    // ever acquired a caller it would register tokens on a path that does not save them to the
    // session, and a "clear" that only forgot the local value would leave the server still
    // addressing a device that had opted out.

    // ==================== RATE-002/RATE-003: Rating Methods ====================

    fun submitRating(
        jobId: String,
        toUserId: String,
        rating: Int,
        review: String,
        isFromClient: Boolean = true,
        sharePublicly: Boolean = false
    ) {
        viewModelScope.launch {
            ratingSubmissionState.value = RatingSubmissionState.Submitting

            // RATE-003: identity, authorization and validity are ALL decided inside the repository's
            // SECURED boundary (submitJobRating). The caller-supplied jobId/toUserId are never trusted
            // to establish ownership; the actor is resolved from the authoritative Firebase UID; the job
            // must be the caller's OWN released job with toUserId as its actually-assigned provider.
            // This is what prevents rating an unrelated job, impersonating another user, and rating a
            // job whose escrow has not been released. No rating is claimed unless the insert succeeds.
            try {
                val result = repository.submitJobRating(jobId, toUserId, rating, review, isFromClient, sharePublicly)
                ratingSubmissionState.value = when (result) {
                    is com.example.data.repository.SkillsExchangeRepository.RatingResult.Success ->
                        RatingSubmissionState.Success
                    is com.example.data.repository.SkillsExchangeRepository.RatingResult.NotAuthenticated ->
                        RatingSubmissionState.Error("User not authenticated")
                    is com.example.data.repository.SkillsExchangeRepository.RatingResult.InvalidRating ->
                        RatingSubmissionState.Error("Rating must be between 1 and 5")
                    is com.example.data.repository.SkillsExchangeRepository.RatingResult.JobNotFound ->
                        RatingSubmissionState.Error("Job not found")
                    is com.example.data.repository.SkillsExchangeRepository.RatingResult.NotAuthorized ->
                        RatingSubmissionState.Error("You are not authorized to rate this job")
                    is com.example.data.repository.SkillsExchangeRepository.RatingResult.AlreadyRated ->
                        RatingSubmissionState.Error("You have already rated this job")
                    // R10-P2-06: the server refused or could not record it, and nothing was stored
                    // locally — the message is the server's own sentence.
                    is com.example.data.repository.SkillsExchangeRepository.RatingResult.NotRecorded ->
                        RatingSubmissionState.Error(result.message)
                }
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                ratingSubmissionState.value = RatingSubmissionState.Error(e.message ?: "Failed to submit rating")
            }
        }
    }

    fun getAverageRatingForUser(userId: String): Flow<Double> {
        return flow {
            emit(repository.getAverageRatingForUser(userId))
        }
    }
    fun resetRatingSubmissionState() {
        ratingSubmissionState.value = RatingSubmissionState.Idle
    }

    /**
     * H6: surfaces a client-side pre-submission failure (e.g. no assigned worker) through the
     * same [RatingSubmissionState] channel the sheet already observes, so the dialog shows a
     * visible error instead of silently dropping the tap. Never writes any rating row.
     */
    fun setRatingError(message: String) {
        ratingSubmissionState.value = RatingSubmissionState.Error(message)
    }



    /**
     * Requirement 40: server-derived rating and completion evidence for provider cards and profiles.
     *
     * The result is intentionally separate from `ServiceProviderEntity`: its legacy rating, job-count,
     * location and verification columns are catalogue/cache values and are not proof of a current
     * server decision. A missing map entry means not requested yet; `Unavailable` means the request
     * failed; a loaded response can truthfully contain zero jobs and zero reviews.
     */
    val workerPerformance =
        MutableStateFlow<Map<String, WorkerPerformanceCardState>>(emptyMap())

    fun loadWorkerPerformance(userId: String) = requestWorkerPerformance(userId, force = false)

    fun retryWorkerPerformance(userId: String) = requestWorkerPerformance(userId, force = true)

    private fun requestWorkerPerformance(userId: String, force: Boolean) {
        if (userId.isBlank()) return
        val current = workerPerformance.value[userId]
        if (current is WorkerPerformanceCardState.Loading) return
        if (!force && current != null) return

        workerPerformance.value = workerPerformance.value + (userId to WorkerPerformanceCardState.Loading)
        viewModelScope.launch {
            val result = firebaseService.getWorkerPerformance(userId)
            val state = result?.let { WorkerPerformanceCardState.Loaded(it) }
                ?: WorkerPerformanceCardState.Unavailable
            workerPerformance.value = workerPerformance.value + (userId to state)
        }
    }

    /**
     * REG-006: the written reviews a given worker has received, for the detail sheet.
     *
     * The same shape as `getEndorsementsForProvider` beside it: the composable keys the collection on
     * the selected provider id, so a provider change re-subscribes instead of leaking the previous
     * worker's reviews onto the next one's sheet.
     */
    fun getUserRatings(userId: String): Flow<List<com.example.data.db.RatingEntity>> {
        return repository.getRatingsForUser(userId)
    }

    companion object {
        /** R04: log tag for the best-effort startup collectors. */
        const val TAG = "SkillsExchangeViewModel"

        /**
         * PAY-002: how often the app re-asks the trusted backend
         * (`getMoMoCollectionStatus`) for the provider-verified payment status, and how
         * long it waits between attempts while the status is still PENDING.
         */
        const val MOMO_STATUS_POLL_ATTEMPTS = 8
        const val MOMO_STATUS_POLL_INTERVAL_MS = 5_000L



        /**
         * Legacy/seed placeholder profile id. It is never an authenticated account and must never
         * satisfy getCurrentUser() or the onboarding "existing account" lookup.
         */
        const val DEMO_PROFILE_ID = "user_default_me"

        /**
         * Authoritative fail-closed evaluation of worker dashboard authorization (SEC-009 / G1 / G3 / H1 / H8).
         *
         * Requirements:
         * 1. Authenticated session (must be true)
         * 2. Real user profile (non-null, non-blank ID, not demo placeholder)
         * 3. Registered as a Worker (initialRole == "WORKER")
         * 4. KYC verification explicitly approved by admin (workerKycStatus == "APPROVED")
         * 5. Mandatory worker training completed (trainingCompleted == true)
         * 6. Account explicitly activated by admin (isWorkerActivated == true)
         *
         * Any missing, unknown, loading, malformed, or error state FAILS CLOSED (returns false).
         */
        fun isWorkerAuthorized(authenticated: Boolean, user: UserProfileEntity?): Boolean {
            if (!authenticated || user == null) return false
            if (user.id.isBlank() || user.id == DEMO_PROFILE_ID) return false
            if (!user.initialRole.equals("WORKER", ignoreCase = true)) return false
            if (user.workerKycStatus != "APPROVED") return false
            if (!user.trainingCompleted) return false
            if (!user.isWorkerActivated) return false
            return true
        }

        /**
         * C2-1: Builds the profile that an authenticated identity owns.
         *
         * The authenticated Firebase UID is the ONLY identity that may own a profile. A record
         * whose id differs from [authenticatedUid] — for example a device row that merely carries
         * the same phone number — is NEVER treated as this account: nothing at all is copied from
         * it, so knowing a phone number can never hand over another person's worker approval,
         * activation, training state, national ID, avatar, backup contact or wallet.
         *
         * Where a record IS owned by [authenticatedUid] (the same account returning after logout,
         * app-data clear, reinstall or on another device) its identity is kept, including state an
         * admin granted server-side — that is legitimate recovery of the same account.
         *
         * New/unowned identities fail closed exactly like worker onboarding: `UNVERIFIED` (WORKER)
         * or `NOT_APPLIED` (CLIENT), `isWorkerActivated = false`, `trainingCompleted = false`; the
         * admin-approved `worker_kyc/{uid}` record remains the gate (see [isWorkerAuthorized]).
         */
        /**
         * N6: project the current server-owned worker privileges onto the restored row.
         *
         * No cached Room grant is retained: exact server approval/activation are required, and an
         * unavailable or malformed server observation clears cached KYC, activation and training.
         * That makes a KYC rejection or admin suspension effective on the next restore, while the
         * backend independently rechecks every privileged action.
         *
         * Deliberately pure: the decision is testable without Firebase, and the caller decides
         * whether to persist it.
         */
        fun resolveWorkerPrivileges(
            row: UserProfileEntity,
            privileges: FirebaseService.WorkerPrivileges
        ): UserProfileEntity {
            if (row.id.isBlank() || row.id == DEMO_PROFILE_ID) return row
            val isWorker = row.initialRole.equals("WORKER", ignoreCase = true)
            val kyc = if (!isWorker) {
                "NOT_APPLIED"
            } else if (!privileges.kycStatusAvailable) {
                // No fresh answer is not a rejection and is never an approval. The separate
                // refresh state lets the UI say it could not check rather than prompting a resubmit.
                "UNVERIFIED"
            } else {
                when (privileges.kycStatus) {
                    "APPROVED", "REJECTED", "CHANGES_REQUIRED", "SUSPENDED",
                    "SUBMITTED", "UNDER_REVIEW", "PENDING_REVIEW", "UNKNOWN" -> privileges.kycStatus
                    "NOT_STARTED", "NOT_APPLIED", "UNVERIFIED", "" -> "UNVERIFIED"
                    // Exact vocabulary only. A padded/lowercase or future value fails closed and
                    // cannot be normalized into a grant.
                    else -> "UNKNOWN"
                }
            }
            val activated = privileges.activationStatusAvailable && privileges.isActivated
            val trainingCompleted = privileges.trainingStatusAvailable && privileges.trainingCompleted
            if (kyc == row.workerKycStatus && activated == row.isWorkerActivated &&
                trainingCompleted == row.trainingCompleted) return row
            return row.copy(
                workerKycStatus = kyc,
                isWorkerActivated = activated,
                trainingCompleted = trainingCompleted
            )
        }

        fun resolveAuthenticatedProfile(
            authenticatedUid: String,
            existing: UserProfileEntity?,
            phone: String,
            fullName: String,
            district: String,
            initialRole: String
        ): UserProfileEntity {
            val owned = existing?.takeIf { it.id == authenticatedUid && it.id != DEMO_PROFILE_ID }
            if (owned != null) {
                // Restored identity keeps the REAL Firebase UID as its primary key.
                return owned.copy(
                    id = authenticatedUid,
                    phoneNumber = if (phone.isNotBlank()) phone else owned.phoneNumber,
                    fullName = if (fullName.isNotBlank()) fullName else owned.fullName,
                    district = if (district.isNotBlank()) district else owned.district,
                    isOnboardingCompleted = true,
                    updatedAtTimestamp = System.currentTimeMillis()
                )
            }
            // Unowned (or brand-new) identity: only what this user entered, and fail-closed
            // worker state. Deliberately no copy() of the other record's fields.
            val isWorker = initialRole == "WORKER"
            return UserProfileEntity(
                id = authenticatedUid,
                phoneNumber = phone,
                fullName = fullName,
                district = district,
                initialRole = initialRole,
                currentActiveMode = initialRole,
                workerKycStatus = if (isWorker) "UNVERIFIED" else "NOT_APPLIED",
                isWorkerActivated = false,
                trainingCompleted = false,
                isOnboardingCompleted = true
            )
        }

        /**
         * C2-1: The session owner must be the Firebase UID produced by a real phone verification
         * ([verifiedPhoneAuthUid]). The fallback is only accepted when Firebase has a signed-in
         * user at that moment; when neither exists the caller must fail closed instead of writing
         * a session without an authenticated owner.
         */
        // C2-2 Fix #7 (F3 remainder): both candidates are now filtered through the single shared
        // resolveAuthoritativeUid rule instead of a bare isNotBlank(). The old check would have
        // persisted "user_default_me", "system" or presentation text as the session owner, and the
        // cached session UID is later compared during restore -- so a placeholder written here could
        // feed back into the identity decision. Both arguments are Firebase-owned in practice, so
        // this closes the hole without changing legitimate behaviour.
        fun resolveSessionOwnerId(verifiedPhoneAuthUid: String?, fallbackFirebaseUid: String?): String? {
            return resolveAuthoritativeUid(verifiedPhoneAuthUid)
                ?: resolveAuthoritativeUid(fallbackFirebaseUid)
        }

        /**
         * C2-2 Fix #4 (F4): literal, non-identity values that must never be accepted as an owner
         * or sender id. Firebase will never issue these; they are the fallbacks this codebase
         * historically used when no authenticated user was available.
         */
        private val SYNTHETIC_ID_SENTINELS = setOf("unknown", "system", "anonymous", "guest", "none")

        /**
         * C2-2 Fix #3 (F7): the ONLY identity a security-sensitive operation may use.
         *
         * `FirebaseAuth.currentUser.uid` is authoritative; a missing, blank, whitespace-padded or
         * legacy demo id (`user_default_me`) yields `null`, so the caller fails closed instead of
         * promoting the newest Room row, a placeholder, an anonymous or a synthetic id.
         *
         * This is the rule every migrated F7 call site now applies (worker gate, role switch,
         * location, SOS, guarantors, training, quotes/proposals, notifications, disputes, ratings,
         * reports, profile writes, account deletion). The repository applies the identical rule at
         * the data boundary (`SkillsExchangeRepository.resolveAuthoritativeUid`) because the data
         * layer must stay decoupled from the UI layer.
         */
        fun resolveAuthoritativeUid(firebaseUid: String?): String? =
            firebaseUid?.trim()?.takeIf { candidate ->
                if (candidate.isEmpty() || candidate == DEMO_PROFILE_ID) return@takeIf false
                // C2-2 Fix #4 (F4): a real Firebase uid (including an anonymous one) is
                // alphanumeric. A value carrying whitespace or brackets is presentation text
                // ("Robert K. (Sunnyside)", "You (Nakawa)") and must never be treated as an
                // identity — and neither may the literal synthetic sentinels this codebase
                // historically fell back to. Mirrors SkillsExchangeRepository.resolveAuthoritativeUid.
                if (candidate.any { it.isWhitespace() || it == '(' || it == ')' }) return@takeIf false
                candidate.lowercase() !in SYNTHETIC_ID_SENTINELS
            }

        /**
         * C2-2 Fix #2 (F2): decides which identity a session restore is allowed to use.
         *
         * The authoritative identity is ALWAYS the Firebase authenticated UID
         * (`FirebaseAuth.currentUser.uid`). The cached DataStore UID is never an identity on its
         * own: it is only ever compared against Firebase, and a cached UID that is missing, blank,
         * the demo placeholder, or a DIFFERENT account is reported as untrusted so the caller
         * discards it.
         *
         * When Firebase has no authenticated user — or Firebase reports only a
         * placeholder/pseudo id — [RestoreIdentity.None] is returned so the caller fails closed
         * instead of resurrecting an authenticated session from stale DataStore state. There is
         * deliberately no branch that promotes a cached UID, the newest Room row, "unknown", or a
         * synthetic/anonymous id to the authenticated identity.
         */
        fun decideRestoreIdentity(cachedUid: String?, firebaseUid: String?): RestoreIdentity {
            val authoritativeUid = firebaseUid
                ?.trim()
                ?.takeIf { it.isNotEmpty() && it != DEMO_PROFILE_ID }
                ?: return RestoreIdentity.None
            val cached = cachedUid?.trim()?.takeIf { it.isNotEmpty() && it != DEMO_PROFILE_ID }
            return RestoreIdentity.Authoritative(
                uid = authoritativeUid,
                cachedUidTrusted = cached == authoritativeUid
            )
        }

        /**
         * C2-2 Fix #2 (F2): the ONLY profile a restored session may adopt.
         *
         * A row is eligible solely when its id equals the authenticated Firebase UID. A row owned
         * by somebody else (`id != authenticatedUid`) — including a NEWER row, a row that merely
         * shares a phone number, or the seeded `user_default_me` placeholder — yields `null`
         * (fail closed). Callers therefore never fall back to "whatever row is newest".
         */
        fun resolveRestoredProfile(
            authenticatedUid: String?,
            row: UserProfileEntity?
        ): UserProfileEntity? {
            val uid = authenticatedUid
                ?.trim()
                ?.takeIf { it.isNotEmpty() && it != DEMO_PROFILE_ID }
                ?: return null
            return row?.takeIf { it.id == uid }
        }
    }
}

/**
 * R09-P2-02: the privacy sheet's state. `RECORDED` is the only state in which the app may claim the
 * agreement was captured.
 */
enum class PrivacyConsentState { IDLE, RECORDING, RECORDED, FAILED }

/**
 * Requirement 50: the state of a personal-data ACCESS REQUEST.
 *
 * There is no `READY` and no payload on purpose. The old enum had a `DONE` that meant "a file exists in
 * this app's cache, ready to share", and that state is exactly the general-purpose export the brief
 * removes. `RECORDED` means the request exists and has a deadline -- nothing has been handed over yet,
 * because an officer has to confirm who is asking first.
 */
enum class DataAccessRequestState { IDLE, WORKING, RECORDED, FAILED }

/** R10-P2-03: how long the app keeps asking the server for a dispatch outcome (5 × 3s). */
/**
 * GAP-008: the shape of a date of birth. Deliberately only the SHAPE -- whether the date exists and
 * whether the person is old enough is decided by `decideAgeEligibility` on the server, from the
 * server clock. Re-implementing the leap-year arithmetic here would give two answers to one question.
 */
private val ISO_DATE = Regex("""^\d{4}-\d{2}-\d{2}$""")

private const val SOS_DISPATCH_POLLS = 5
private const val SOS_DISPATCH_POLL_MS = 3_000L

/** R10-P2-02: what the reporter should see about their report. */
sealed interface ReportUiState {
    data object Idle : ReportUiState
    data object Filing : ReportUiState
    data class Filed(val message: String) : ReportUiState
    data class Failed(val message: String) : ReportUiState
}

/** INCIDENT-01: where a safety report has got to. [immediateAction] is the server's word, not ours. */
sealed interface IncidentUiState {
    data object Idle : IncidentUiState
    data object Filing : IncidentUiState
    data class Filed(val immediateAction: String, val message: String) : IncidentUiState
    data class Failed(val message: String) : IncidentUiState
}

sealed interface ReviewReportUiState {
    data object Idle : ReviewReportUiState
    data object Filing : ReviewReportUiState
    data class Filed(val message: String) : ReviewReportUiState
    data class Failed(val message: String) : ReviewReportUiState
}

/** INT-012: where a data-correction request has got to. [Requested] never claims the record changed. */
sealed interface DataCorrectionUiState {
    data object Idle : DataCorrectionUiState
    data object Submitting : DataCorrectionUiState
    data class Requested(val requestId: String, val dueAtMillis: Long?) : DataCorrectionUiState
    data class Withdrawn(val requestId: String) : DataCorrectionUiState
    data class Failed(val message: String) : DataCorrectionUiState
}

/** GAP-013: where posting the provider's one response to a review has got to. */
sealed interface ReviewResponseUiState {
    data object Idle : ReviewResponseUiState
    data object Responding : ReviewResponseUiState
    data class Responded(val message: String) : ReviewResponseUiState
    data class Failed(val message: String) : ReviewResponseUiState
}

/**
 * GAP-007: where a block or unblock has got to.
 *
 * [Working] covers both directions, because the UI only needs "the button is busy"; which one is in
 * flight is already known by the screen that started it.
 */
sealed interface BlockUiState {
    data object Idle : BlockUiState
    data object Working : BlockUiState
    data class Done(val message: String) : BlockUiState
    data class Failed(val message: String) : BlockUiState
}

/**
 * REM-128: where a message report has got to.
 *
 * [Filed] means the report is recorded, NOT that the message has been removed. The two are
 * different promises and the UI must not merge them: moderation decides afterwards, and a reporter
 * told "the message is gone" would be told something no code has done yet.
 */
sealed interface MessageReportUiState {
    data object Idle : MessageReportUiState
    data object Filing : MessageReportUiState
    data class Filed(val message: String) : MessageReportUiState
    data class Failed(val message: String) : MessageReportUiState
}

/** REG-002: where an identity submission has got to. */
/**
 * GAP-010: the licence submission's own outcome.
 *
 * `Submitted` carries a sentence rather than being a bare object, because the trade is part of what
 * the person needs to be told -- "your Electrical licence is being reviewed" is the confirmation that
 * they picked the right trade, and "your licence is being reviewed" is not.
 */
sealed interface TradeLicenceUiState {
    data object Idle : TradeLicenceUiState
    data object Submitting : TradeLicenceUiState
    data class Submitted(val message: String) : TradeLicenceUiState
    data class Failed(val message: String) : TradeLicenceUiState
}

sealed interface KycSubmissionUiState {
    data object Idle : KycSubmissionUiState
    data object Submitting : KycSubmissionUiState
    /** The server accepted the write; the documents are in the admin queue. */
    data object Submitted : KycSubmissionUiState
    data class Failed(val message: String) : KycSubmissionUiState
}

sealed interface ReviewModerationUiState {
    data object Idle : ReviewModerationUiState
    data object Deciding : ReviewModerationUiState
    data class Decided(val visibility: String, val message: String) : ReviewModerationUiState
    data class Failed(val message: String) : ReviewModerationUiState
}

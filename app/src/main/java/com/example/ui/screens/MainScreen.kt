package com.example.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.ListAlt
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.WorkOutline
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.R
import com.example.data.SpecialistSearch
import com.example.data.db.JobPostEntity
import com.example.data.db.NotificationEntity
import com.example.data.db.ServiceProviderEntity
import com.example.ui.components.*
import com.example.ui.theme.*
import com.example.data.remote.DeletionStep
import com.example.data.remote.FirebaseService
import com.example.ui.viewmodel.MessageReportUiState
import com.example.ui.viewmodel.ReportUiState
import com.example.ui.viewmodel.SkillsExchangeViewModel
import com.example.ui.viewmodel.DispatchConsentUiState
import com.example.ui.viewmodel.IncidentUiState
import com.example.ui.viewmodel.KycSubmissionUiState
import com.example.ui.viewmodel.TradeLicenceUiState
import com.example.util.LocationHelper
import com.example.util.NetworkConnectivityObserver
import com.example.util.NotificationRouting
import com.example.util.NotificationTarget
import com.example.util.JobStatusVocabulary
import com.example.util.MobileTab
import com.example.util.SystemNotificationHelper
import androidx.compose.material3.MaterialTheme
import com.example.data.remote.has

/** MAP-001: the destinations that own the map pane, so the answer cannot drift from the `when`s. */
private val MAP_TABS = setOf(MobileTab.Providers, MobileTab.Map)

@Composable
fun MainScreen(
    viewModel: SkillsExchangeViewModel,
    modifier: Modifier = Modifier
) {
    val filterState by viewModel.filterState.collectAsStateWithLifecycle()
    // REG-007: read now, not just written. `setFilterDrawerOpen` was called from two places and the
    // flag was read from none, so the filter button opened nothing.
    val isFilterDrawerOpen by viewModel.isFilterDrawerOpen.collectAsStateWithLifecycle()
    // REG-007: read now, not just written. `setFilterDrawerOpen` was called from two places and the
    // flag was read from none, so the filter button opened nothing.

    val providers by viewModel.providers.collectAsStateWithLifecycle()
    val jobs by viewModel.jobs.collectAsStateWithLifecycle()

    // MATCH-011: the offer, and a tick that re-derives its countdown.
    //
    // The tick is one second and it only runs while an offer is on screen. `refreshOpportunity` reads
    // the clock; this composable does not, so the deadline comparison exists in exactly one place.
    val liveOpportunity by viewModel.opportunity.collectAsStateWithLifecycle()
    val opportunityLinkMessage by viewModel.opportunityLinkMessage.collectAsStateWithLifecycle()
    // REM-027: what the server said about the last cancellation -- a refund that has NOT happened
    // yet must not be shown as if it had, and a refused cancellation must not look like a no-op.
    val cancellationMessage by viewModel.cancellationMessage.collectAsStateWithLifecycle()
    // Null means "not asked, or the lookup failed" -- never "no refund". The dialog omits the line
    // rather than telling somebody nothing is coming back.
    val pendingRefundStatus by viewModel.pendingRefundStatus.collectAsStateWithLifecycle()
    val opportunityResponsePending by viewModel.opportunityResponsePending.collectAsStateWithLifecycle()
    androidx.compose.runtime.LaunchedEffect(liveOpportunity) {
        if (liveOpportunity == null) return@LaunchedEffect
        while (true) {
            kotlinx.coroutines.delay(1_000)
            viewModel.refreshOpportunity()
        }
    }

    val selectedProvider by viewModel.selectedProvider.collectAsStateWithLifecycle()
    val selectedJob by viewModel.selectedJob.collectAsStateWithLifecycle()

    val userRoleMode by viewModel.userRoleMode.collectAsStateWithLifecycle()
    // C2-2 Fix #3 (F7): the screen's own profile comes from the UID-keyed flow only. The legacy
    // newest-row `viewModel.currentUser` source has been removed from the ViewModel entirely, so
    // the drawer, worker gate, wallet, identity sheet and guarantor sheet can no longer render
    // another account's cached profile.
    val currentUserProfile by viewModel.currentUserByUid.collectAsStateWithLifecycle()
    val workerPrivilegeRefresh by viewModel.workerPrivilegeRefreshState.collectAsStateWithLifecycle()
    // D-2026-11-24-48: WHO IS LOOKING decides which face of the money a job card shows.
    //
    // Hoisted here, once, because the job card renders the worker's 5% + 5% breakdown only to the
    // worker on THAT job -- a person can be the worker on one job and the customer on another, so this
    // cannot be a screen-wide yes/no. It is also the same expression the incapacity sheet already uses
    // (`job.assignedProviderUid == myUid`), kept identical so the two cannot disagree.
    val viewerUid = viewModel.firebaseUser.collectAsStateWithLifecycle().value?.uid
    LaunchedEffect(viewerUid, currentUserProfile?.id) { viewModel.ensureWorkerPrivilegesLoaded() }
    val isWorkerApprovedAndActivated by viewModel.isWorkerApprovedAndActivated.collectAsStateWithLifecycle()
    val activeMobileTab by viewModel.activeMobileTab.collectAsStateWithLifecycle()
    val gpsState by viewModel.gpsLocationState.collectAsStateWithLifecycle()
    val themeMode by viewModel.themeMode.collectAsStateWithLifecycle()
    val isNavigationDrawerOpen by viewModel.isNavigationDrawerOpen.collectAsStateWithLifecycle()
    val isWorkerOnline by viewModel.isWorkerOnline.collectAsStateWithLifecycle()
    val workerUnavailableUntil by viewModel.workerUnavailableUntil.collectAsStateWithLifecycle()
    val isAvailabilityActionPending by viewModel.isAvailabilityActionPending.collectAsStateWithLifecycle()
    val isWorkerAcceptingJobs = isWorkerOnline && workerUnavailableUntil == null
    val onToggleWorkerAvailability = {
        if (workerUnavailableUntil != null) viewModel.resumeWorkerAvailability()
        else viewModel.toggleWorkerOnline()
    }
    // MATCH-003: a blocked location means the backend has cleared availability even though the local
    // toggle may still read online. Surfaced next to the toggle so the two cannot disagree silently.
    val availabilityBlockedReason by viewModel.availabilityBlockedReason.collectAsStateWithLifecycle()

    // AUDIT FIX (H3/H7/M1): data backing the Account & Services drawer destinations.
    val disputeDiscoveryState by viewModel.disputeDiscoveryState.collectAsStateWithLifecycle()
    val disputeAppealStates by viewModel.disputeAppealStates.collectAsStateWithLifecycle()
    val paymentReceiptHistoryState by viewModel.paymentReceiptHistoryState.collectAsStateWithLifecycle()
    val paymentReceiptDetailState by viewModel.paymentReceiptDetailState.collectAsStateWithLifecycle()
    val myWorkerKyc by viewModel.myWorkerKyc.collectAsStateWithLifecycle()

    val isQuickRequestOpen by viewModel.isQuickRequestOpen.collectAsStateWithLifecycle()
    val isSearchModalOpen by viewModel.isSearchModalOpen.collectAsStateWithLifecycle()
    val isNotificationDrawerOpen by viewModel.isNotificationDrawerOpen.collectAsStateWithLifecycle()

    val mapsSearchResults by viewModel.mapsSearchResults.collectAsStateWithLifecycle()
    val isMapsSearching by viewModel.isMapsSearching.collectAsStateWithLifecycle()

    val audioTranscribedJob by viewModel.audioTranscribedJob.collectAsStateWithLifecycle()
    val audioTranscriptionError by viewModel.audioTranscriptionError.collectAsStateWithLifecycle()
    val quickRequestError by viewModel.quickRequestError.collectAsStateWithLifecycle()
    val isAudioRecording by viewModel.isAudioRecording.collectAsStateWithLifecycle()
    val isAudioTranscribing by viewModel.isAudioTranscribing.collectAsStateWithLifecycle()

    val isAuthenticated by viewModel.isAuthenticated.collectAsStateWithLifecycle()
    val currentUserPhone by viewModel.currentUserPhone.collectAsStateWithLifecycle()
    val isAuthModalOpen by viewModel.isAuthModalOpen.collectAsStateWithLifecycle()
    val authPendingAction by viewModel.authPendingAction.collectAsStateWithLifecycle()

    val context = LocalContext.current
    val networkObserver = remember { NetworkConnectivityObserver(context) }
    val isOnline by networkObserver.observe().collectAsStateWithLifecycle(initialValue = true)
    val failedSyncActions by viewModel.failedActions.collectAsStateWithLifecycle()
    val logoutBlockedReason by viewModel.logoutBlockedReason.collectAsStateWithLifecycle()
    var isSyncProblemsOpen by remember { mutableStateOf(false) }

    var gpsPermissionRequestPending by remember { mutableStateOf(false) }
    var pendingGpsLocationRequestId by remember { mutableStateOf<Long?>(null) }

    fun requestGpsLocationFix(requestId: Long) {
        if (!viewModel.isGpsLocationRequestActive(requestId)) return
        val handle = LocationHelper.getCurrentLocation(
            context = context,
            onLocationReceived = { locResult ->
                viewModel.onGpsLocationAcquired(
                    requestId = requestId,
                    lat = locResult.latitude,
                    lng = locResult.longitude,
                    neighborhood = locResult.neighborhoodName,
                    accuracy = locResult.accuracy
                )
            },
            onError = {
                // A failed or revoked read is NO_LOCATION; it cannot supply an old or guessed point.
                viewModel.requestGpsDetection(
                    requestId = requestId,
                    permissionGranted = LocationHelper.hasLocationPermission(context)
                )
            }
        )
        viewModel.attachGpsLocationRequestHandle(requestId, handle)
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        gpsPermissionRequestPending = false
        val requestId = pendingGpsLocationRequestId
        pendingGpsLocationRequestId = null
        val permissionWasGranted =
            permissions[android.Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                permissions[android.Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (requestId != null && viewModel.isGpsLocationRequestActive(requestId)) {
            if (permissionWasGranted && LocationHelper.hasLocationPermission(context)) {
                requestGpsLocationFix(requestId)
            } else {
                viewModel.denyGpsPermission(requestId)
            }
        }
    }

    val triggerLocationFlow: () -> Unit = {
        val permissionGranted = LocationHelper.hasLocationPermission(context)
        val requestId = viewModel.beginGpsLocationRequest(permissionGranted)
        if (permissionGranted) {
            // A permission dialog may still return later; it no longer owns this request identity.
            pendingGpsLocationRequestId = null
            requestGpsLocationFix(requestId)
        } else {
            // If a system prompt is already open, retarget its result to the newest request rather
            // than launching a second prompt or letting an older denial overwrite newer state.
            pendingGpsLocationRequestId = requestId
            if (!gpsPermissionRequestPending) {
                gpsPermissionRequestPending = true
                try {
                    locationPermissionLauncher.launch(
                        arrayOf(
                            android.Manifest.permission.ACCESS_FINE_LOCATION,
                            android.Manifest.permission.ACCESS_COARSE_LOCATION
                        )
                    )
                } catch (_: IllegalStateException) {
                    gpsPermissionRequestPending = false
                    pendingGpsLocationRequestId = null
                    viewModel.requestGpsDetection(requestId, permissionGranted = false)
                }
            }
        }
    }

    // A real platform listener is cancelled when this screen is stopped or removed. The lifecycle
    // callback intentionally does nothing while the system permission prompt is pending (there is no
    // registered LocationManager listener to cancel yet).
    val locationLifecycleOwner = androidx.lifecycle.compose.LocalLifecycleOwner.current
    DisposableEffect(viewModel, locationLifecycleOwner) {
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
            if (event == androidx.lifecycle.Lifecycle.Event.ON_STOP) {
                viewModel.cancelGpsLocationReadForLifecycle()
            }
        }
        locationLifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            locationLifecycleOwner.lifecycle.removeObserver(observer)
            viewModel.cancelGpsLocationRequest()
        }
    }

    // Since "Use Current Location" is the default, request permission/fix on startup.
    LaunchedEffect(Unit) {
        triggerLocationFlow()
    }

    var isChatOpen by remember { mutableStateOf(false) }
    var isEscrowSheetOpen by remember { mutableStateOf(false) }
    var escrowJobTarget by remember { mutableStateOf<JobPostEntity?>(null) }
    // AUDIT-W-QUOTE-UI: worker quote proposal sheet state. Deliberately separate
    // from the escrow sheet: Submit Quote opens the quote form, never escrow.
    var isQuoteSheetOpen by remember { mutableStateOf(false) }
    var quoteJobTarget by remember { mutableStateOf<JobPostEntity?>(null) }
    var quoteSheetMessage by remember { mutableStateOf<String?>(null) }
    var isQuoteComparisonOpen by remember { mutableStateOf(false) }
    var quoteComparisonJob by remember { mutableStateOf<JobPostEntity?>(null) }

    // T43 / T44: the two Phase-12 doors. They were absent entirely -- see BugReportSheet's header for
    // why an unwired backend is worse than a missing one (it looks implemented on a dashboard).
    var isBugReportOpen by remember { mutableStateOf(false) }
    var isSupportTicketCenterOpen by remember { mutableStateOf(false) }
    var isSupportTicketQueueOpen by remember { mutableStateOf(false) }
    // GAP-007 AC4: the user's own report history. Its own flag rather than a mode of the bug-report
    // sheet: they answer different questions ("what did I report?" vs "something broke").
    var isReportHistoryOpen by remember { mutableStateOf(false) }
    var isImprovementOpen by remember { mutableStateOf(false) }
    var isSavedWorkersOpen by remember { mutableStateOf(false) }
    // Scenario 3: the job whose worker cannot continue, or null when the sheet is closed. Holding the JOB
    // rather than a boolean is what lets the sheet pass a real jobId to the server -- a sheet opened without
    // one would submit against nothing.
    var incapacityJob by remember { mutableStateOf<JobPostEntity?>(null) }
    var isIncapacityDeskOpen by remember { mutableStateOf(false) }
    // Scenario 8: the "was that really you?" screen. Reachable from Help and Support, and from the report
    // button on a channel a person is already looking at.
    var isImpersonationOpen by remember { mutableStateOf(false) }
    var isImpersonationDeskOpen by remember { mutableStateOf(false) }
    var isInviteFriendsOpen by remember { mutableStateOf(false) }
    // Which screen the person was on when they hit the bug. Passed to the sheet so the operator does not
    // have to ask the first question of every report.
    var bugReportScreen by remember { mutableStateOf("main") }
    var isPrivacyPolicyOpen by remember { mutableStateOf(false) }
    var isAccountDeletionOpen by remember { mutableStateOf(false) }
    // R06-P2-03: linking Google sign-in to the current account (one person, one wallet).
    var googleLinkMessage by remember { mutableStateOf<String?>(null) }
    val linkGoogleLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == android.app.Activity.RESULT_OK) {
            com.google.android.gms.auth.api.signin.GoogleSignIn
                .getSignedInAccountFromIntent(result.data)
                .addOnSuccessListener { account ->
                    val token = account.idToken
                    if (token.isNullOrBlank()) {
                        googleLinkMessage = "Google did not return a verifiable token. Please try again."
                    } else {
                        viewModel.linkGoogleAccount(token) { message -> googleLinkMessage = message }
                    }
                }
                .addOnFailureListener {
                    googleLinkMessage = "Google sign-in was cancelled or failed. Your account was not changed."
                }
        }
    }
    var isPermissionRationaleOpen by remember { mutableStateOf(false) }

    // AUDIT FIX (H3/H4/H7/M1): real destinations for the Account & Services drawer items.
    var isWalletSheetOpen by remember { mutableStateOf(false) }
    var isJobHistorySheetOpen by remember { mutableStateOf(false) }
    var isTrustSafetySheetOpen by remember { mutableStateOf(false) }
    var isIdentitySheetOpen by remember { mutableStateOf(false) }
    // REG-003 / REG-004: worker profile photo + backup contact sheet.
    var isProfileSettingsSheetOpen by remember { mutableStateOf(false) }
    // AUDIT-A-CONSOLE: first operator surface for the admin verification queue.
    var isAdminQueueOpen by remember { mutableStateOf(false) }
    // GAP-010: the licence review desk.
    var isLicenceQueueOpen by remember { mutableStateOf(false) }
    // R10-P2-02: safety-desk (report triage) entry.
    var isSafetyDeskOpen by remember { mutableStateOf(false) }
    // Requirement 48: the operator's appeal queue. This is the screen that makes `decideSafetyAppeal`
    // reachable at all -- without it the decision existed and no human could find the appeals to make it on.
    var isAppealQueueOpen by remember { mutableStateOf(false) }
    val appealQueue by viewModel.safetyAppealQueue.collectAsStateWithLifecycle()
    // Requirement 50: the operator's personal-data access queue. The other half of the same defect the
    // appeal queue had -- `decideDataAccessRequest` takes a requestId and nothing produced one, so a
    // statutory deadline was being tracked in someone's memory.
    var isAccessQueueOpen by remember { mutableStateOf(false) }
    val accessQueue by viewModel.dataAccessQueue.collectAsStateWithLifecycle()
    // Requirement 49: announcements. The banner is the reader's half; the composer is the publisher's.
    var isAnnouncementsOpen by remember { mutableStateOf(false) }
    var isAnnouncementComposerOpen by remember { mutableStateOf(false) }
    val announcements by viewModel.announcements.collectAsStateWithLifecycle()
    val announcementComposer by viewModel.announcementComposer.collectAsStateWithLifecycle()
    // Item C: the maintenance switch. A control an operator cannot reach is not a control.
    var isMaintenanceOpen by remember { mutableStateOf(false) }
    val maintenance by viewModel.maintenance.collectAsStateWithLifecycle()
    // REM-040: the admin SOS desk. Before this, the ViewModel's acknowledge/resolve functions had
    // zero call sites and no composable referenced an incident at all — the server could page an
    // operator who then had no screen on which to act.
    var isAdminSosDeskOpen by remember { mutableStateOf(false) }
    // REM-023: no local unlock; the server decides whether this account is an operator.
    val isAdminUnlocked by viewModel.isAdminVerified.collectAsStateWithLifecycle()
    // GAP-006: the console gate and the capability gates are separate. `isAdminUnlocked` answers "is this
    // an operator at all"; these answer "may this operator perform THIS act". The server is still the
    // boundary -- each is rendered from the capability list `getAdminAccess` returned, which is computed
    // with the same table `requireCapability` consults.
    val adminAccess by viewModel.adminAccess.collectAsStateWithLifecycle()
    val canManageSupportTickets = adminAccess.has(com.example.data.remote.AdminCapability.SUPPORT_TICKET_MANAGE)
    var isSmsOperationsOpen by remember(currentUserProfile?.id) { mutableStateOf(false) }
    AdminSmsMessagingSheet(
        isOpen = isSmsOperationsOpen,
        accountUid = currentUserProfile?.id,
        canReadAudit = isAdminUnlocked && adminAccess.has(com.example.data.remote.AdminCapability.AUDIT_READ),
        onDismiss = { isSmsOperationsOpen = false }
    )

    // `dispute.read` and `dispute.decide` are separate capabilities held by different roles on purpose:
    // a support officer investigates, a dispute investigator decides. Collapsing them into one flag would
    // hand the investigator's power to whoever can read the file.
    val canReadDisputes = adminAccess.has(com.example.data.remote.AdminCapability.DISPUTE_READ)
    val canDecideDisputes = adminAccess.has(com.example.data.remote.AdminCapability.DISPUTE_DECIDE)
    val canReviewVerification = adminAccess.let {
        it is com.example.data.remote.AdminAccess.Granted &&
            it.has(com.example.data.remote.AdminCapability.VERIFICATION_REVIEW)
    }
    val canSuspendUser = adminAccess.let {
        it is com.example.data.remote.AdminAccess.Granted &&
            it.has(com.example.data.remote.AdminCapability.USER_SUSPEND)
    }
    val canReadSafetyIncidents = adminAccess.let {
        it is com.example.data.remote.AdminAccess.Granted &&
            it.has(com.example.data.remote.AdminCapability.INCIDENT_READ)
    }
    val canInvestigateIncidents = adminAccess.let {
        it is com.example.data.remote.AdminAccess.Granted &&
            it.has(com.example.data.remote.AdminCapability.INCIDENT_INVESTIGATE)
    }
    // GAP-006: ACKNOWLEDGING an incident is `incident.investigate`, not `incident.read`.
    //
    // The server enforces `incident.investigate` on BOTH `acknowledgeSos` and `resolveSosIncident`.
    // This screen passed `canReadSafetyIncidents` for the acknowledge flag, so a `safety_officer` --
    // who holds `incident.read` and not `incident.investigate` -- was offered a working Acknowledge
    // button that the server refuses. That is the exact defect the dispute sheet had, in the sheet
    // next door, and it survived the first pass because the two capability names differ by one word.
    //
    // On an emergency desk the failure is worse than a dead button: the operator believes the raiser
    // has been told, and nobody is coming. Queue visibility is separately gated by incident.read.
    // Acknowledgement and resolution currently share the same incident.investigate grant.
    val canAcknowledgeIncidents = canInvestigateIncidents
    // The malformed-claim state: the server refuses EVERY capability check for such a token, so the
    // console must say so rather than render a grid of controls that each fail in turn.
    val adminAccessMalformed = adminAccess.let {
        it is com.example.data.remote.AdminAccess.Granted && it.malformed
    }
    val adminAccessUnavailableReason = adminAccess.let {
        (it as? com.example.data.remote.AdminAccess.Unavailable)?.reason
    }
    // GAP-006: "we have not asked yet" is NOT "your role lacks it".
    //
    // `AdminAccess.Loading` is the state before `refreshAdminAccessOnDrawerOpen` answers, and a failed check
    // is `Unavailable`. Every capability flag reads false in both, which is correct -- nothing may be
    // offered on an unanswered question -- but a sheet that renders "your role needs dispute.read" while the
    // check is still in flight tells an operator their permissions are wrong when the truth is that we have
    // not looked. On the SOS desk that message is the worst possible thing to show during an emergency.
    val adminAccessPending = adminAccess is com.example.data.remote.AdminAccess.Loading
    val adminAccessLegacy = adminAccess.let {
        it is com.example.data.remote.AdminAccess.Granted && !it.provisioned && !it.malformed
    }
    val incapacityQueue by viewModel.incapacityQueue.collectAsStateWithLifecycle()
    val impersonationQueue by viewModel.impersonationQueue.collectAsStateWithLifecycle()
    val impersonationQueueLoading by viewModel.impersonationQueueLoading.collectAsStateWithLifecycle()
    val impersonationQueueError by viewModel.impersonationQueueError.collectAsStateWithLifecycle()
    val incapacityQueueLoading by viewModel.incapacityQueueLoading.collectAsStateWithLifecycle()
    val incapacityQueueError by viewModel.incapacityQueueError.collectAsStateWithLifecycle()
    val adminQueue by viewModel.adminVerificationQueue.collectAsStateWithLifecycle()
    // GAP-010: the reviewer's licence worklist, from the server.
    val licenceQueue by viewModel.licenceQueue.collectAsStateWithLifecycle()
    val isAdminQueueLoading by viewModel.isAdminQueueLoading.collectAsStateWithLifecycle()
    val adminSosQueue by viewModel.adminSosQueue.collectAsStateWithLifecycle()
    val adminSosLoading by viewModel.adminSosLoading.collectAsStateWithLifecycle()
    val adminSosQueueWarning by viewModel.adminSosQueueWarning.collectAsStateWithLifecycle()
    val adminSosError by viewModel.adminSosError.collectAsStateWithLifecycle()
    // R10-P2-02: the reporter's own outcome, and the safety desk's rows / metrics / last decision.
    // R10-P2-06: real reputation per worker, read from `worker_stats`. The cards used to show
    // `provider.rating`, which is seed catalogue data.
    val workerStats by viewModel.workerStats.collectAsStateWithLifecycle()
    val reportState by viewModel.reportState.collectAsStateWithLifecycle()
    val adminReportsQueue by viewModel.adminReportsQueue.collectAsStateWithLifecycle()
    val adminSafetyMetrics by viewModel.adminSafetyMetrics.collectAsStateWithLifecycle()
    val isAdminReportsLoading by viewModel.isAdminReportsLoading.collectAsStateWithLifecycle()
    val reportResolutionMessage by viewModel.reportResolutionMessage.collectAsStateWithLifecycle()

    // R10-P2-02 / P2-07: the safety desk. Rows and the metrics line come only from the
    // admin-gated callables; the sentence after a decision is the server's.
    SafetyReportQueueSheet(
        isOpen = isSafetyDeskOpen,
        queue = adminReportsQueue,
        metricsLine = adminSafetyMetrics,
        isLoading = isAdminReportsLoading,
        decisionMessage = reportResolutionMessage,
        onRefresh = { viewModel.loadAdminReportsQueue() },
        onResolve = { reportId, status, outcome ->
            viewModel.submitReportResolution(reportId, status, outcome)
        },
        onDismissDecisionMessage = { viewModel.clearReportResolutionMessage() },
        onDismiss = { isSafetyDeskOpen = false }
    )

    // INCIDENT-01: report that someone is unsafe. Kept separate from the report-a-user dialog above,
    // because the two calls have different consequences on the server: an incident freezes a named
    // account at intake for a HIGH severity, a report is only queued for an operator.
    var isIncidentSheetOpen by remember { mutableStateOf(false) }
    var incidentType by remember { mutableStateOf("") }
    var incidentSeverity by remember { mutableStateOf("") }
    var incidentNarrative by remember { mutableStateOf("") }
    val incidentState by viewModel.incidentState.collectAsStateWithLifecycle()
    val filedIncident = incidentState as? IncidentUiState.Filed

    // Requirement 48: the appeal route. Reachable from the drawer, which is where somebody who has just been
    // told their account is restricted will look -- and it is the ONLY route, because `reportIncident` can
    // restrict an account and, until now, gave the person no way to answer.
    val safetyAppeal by viewModel.safetyAppeal.collectAsStateWithLifecycle()
    val isSafetyAppealOpen by viewModel.isSafetyAppealOpen.collectAsStateWithLifecycle()

    SafetyIncidentSheet(
        isOpen = isIncidentSheetOpen,
        type = incidentType,
        severity = incidentSeverity,
        narrative = incidentNarrative,
        isSending = incidentState is IncidentUiState.Filing,
        filedImmediateAction = filedIncident?.immediateAction,
        filedMessage = filedIncident?.message,
        errorMessage = (incidentState as? IncidentUiState.Failed)?.message,
        onTypeChange = { incidentType = it },
        onSeverityChange = { incidentSeverity = it },
        onNarrativeChange = { incidentNarrative = it },
        onSubmit = {
            viewModel.reportSafetyIncident(
                type = incidentType,
                severity = incidentSeverity,
                narrative = incidentNarrative
            )
        },
        onDismissOutcome = {
            viewModel.resetIncidentState()
            isIncidentSheetOpen = false
            incidentType = ""
            incidentSeverity = ""
            incidentNarrative = ""
        },
        onDismiss = { isIncidentSheetOpen = false }
    )

    SafetyAppealSheet(
        isOpen = isSafetyAppealOpen,
        enforcementRef = safetyAppeal.enforcementRef,
        statement = safetyAppeal.statement,
        isSending = safetyAppeal.isSending,
        filedMessage = safetyAppeal.filedMessage,
        errorMessage = safetyAppeal.errorMessage,
        onReferenceChange = { viewModel.setSafetyAppealReference(it) },
        onStatementChange = { viewModel.setSafetyAppealStatement(it) },
        onSubmit = { viewModel.submitSafetyAppeal() },
        onDismiss = { viewModel.closeSafetyAppeal() }
    )

    SafetyAppealQueueSheet(
        isOpen = isAppealQueueOpen,
        state = appealQueue,
        onRefresh = { viewModel.loadSafetyAppealQueue() },
        onSelect = { viewModel.selectAppealForDecision(it) },
        onOutcomeChange = { viewModel.setAppealOutcome(it) },
        onRationaleChange = { viewModel.setAppealRationale(it) },
        onDecide = { viewModel.decideSelectedAppeal() },
        onDismiss = {
            viewModel.selectAppealForDecision(null)
            isAppealQueueOpen = false
        }
    )

    MaintenanceModeSheet(
        isOpen = isMaintenanceOpen,
        state = maintenance,
        onCapabilityChange = { viewModel.setMaintenanceCapability(it) },
        onReasonChange = { viewModel.setMaintenanceReason(it) },
        onEndsInHoursChange = { viewModel.setMaintenanceEndsInHours(it) },
        onEnter = { viewModel.enterMaintenanceMode() },
        onExit = { viewModel.exitMaintenanceMode(it) },
        onRefresh = { viewModel.loadMaintenanceStatus() },
        onDismiss = { isMaintenanceOpen = false }
    )

    AnnouncementsSheet(
        isOpen = isAnnouncementsOpen,
        state = announcements,
        onAcknowledge = { viewModel.acknowledgeAnnouncement(it) },
        onRefresh = { viewModel.loadAnnouncements() },
        onDismiss = {
            viewModel.closeAnnouncements()
            isAnnouncementsOpen = false
        }
    )

    AnnouncementComposerSheet(
        isOpen = isAnnouncementComposerOpen,
        state = announcementComposer,
        onTitleChange = { viewModel.setAnnouncementTitle(it) },
        onBodyChange = { viewModel.setAnnouncementBody(it) },
        onPriorityChange = { viewModel.setAnnouncementPriority(it) },
        onAudienceChange = { viewModel.setAnnouncementAudience(it) },
        onDistrictChange = { viewModel.setAnnouncementDistrict(it) },
        onStartDaysChange = { viewModel.setAnnouncementStartInDays(it) },
        onRunDaysChange = { viewModel.setAnnouncementRunForDays(it) },
        onPublish = { viewModel.publishAnnouncement() },
        onRefreshHistory = { viewModel.loadAnnouncementHistory() },
        onWithdraw = { id, reason -> viewModel.withdrawAnnouncement(id, reason) },
        onDismiss = { isAnnouncementComposerOpen = false }
    )

    DataAccessQueueSheet(
        isOpen = isAccessQueueOpen,
        state = accessQueue,
        onRefresh = { viewModel.loadDataAccessQueue() },
        onSelect = { viewModel.selectAccessRequest(it) },
        onVerify = { viewModel.verifySelectedAccessRequest(it) },
        onDismiss = {
            viewModel.selectAccessRequest(null)
            isAccessQueueOpen = false
        }
    )

    // AUDIT-A-ARBITRATE: admin dispute arbitration console.
    var isAdminArbitrationOpen by remember { mutableStateOf(false) }
    val adminDisputeQueue by viewModel.adminDisputeQueue.collectAsStateWithLifecycle()
    val isAdminDisputeLoading by viewModel.isAdminDisputeLoading.collectAsStateWithLifecycle()
    val adminDisputeError by viewModel.adminDisputeError.collectAsStateWithLifecycle()
    val arbitrationResult by viewModel.arbitrationResult.collectAsStateWithLifecycle()
    val selectedArbitrationDispute by viewModel.selectedDispute.collectAsStateWithLifecycle()

    val notifications by viewModel.notifications.collectAsStateWithLifecycle(initialValue = emptyList())
    val unreadNotificationCount by viewModel.unreadNotificationCount.collectAsStateWithLifecycle(initialValue = 0)

    Scaffold(
        topBar = {
            TopHeaderBar(
                selectedDistrict = if (gpsState.isUsingCurrentLocation && gpsState.isPermissionGranted) {
                    "Current Location"
                } else if (gpsState.isUsingCurrentLocation) {
                    "Current Location"
                } else {
                    filterState.district
                },
                onDistrictSelect = { viewModel.switchToManualDistrict(it) },
                gpsState = gpsState,
                onRequestGps = triggerLocationFlow,
                onOpenSearch = { viewModel.setSearchModalOpen(true) },
                onOpenNotifications = { viewModel.setNotificationDrawerOpen(true) },
                onOpenFilters = { viewModel.setFilterDrawerOpen(true) },
                userRoleMode = userRoleMode,
                onToggleUserRole = { viewModel.toggleUserRoleMode() },
                activeFilterCount = if (filterState.category != null) 1 else 0,
                unreadNotificationCount = unreadNotificationCount,
                isAuthenticated = isAuthenticated,
                onTriggerAuth = { viewModel.triggerAuthFlow("Sign in to unlock neighbor contact") },
                onLogout = { viewModel.logoutUser() },
                onOpenNavigationDrawer = { viewModel.setNavigationDrawerOpen(true) },
                isWorkerOnline = isWorkerAcceptingJobs,
                onToggleWorkerOnline = onToggleWorkerAvailability,
                availabilityBlockedReason = availabilityBlockedReason,
                temporaryUnavailableUntil = workerUnavailableUntil,
                availabilityActionPending = isAvailabilityActionPending
            )
        },
        floatingActionButton = {
            FloatingActionButton(
                onClick = {
                    if (isAuthenticated) {
                        viewModel.setQuickRequestOpen(true)
                    } else {
                        viewModel.triggerAuthFlow("post_job")
                    }
                },
                containerColor = SignalBlue,
                contentColor = Color.White,
                shape = CircleShape,
                elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 8.dp),
                modifier = Modifier
                    .padding(bottom = 6.dp)
                    .size(48.dp)
            ) {
                Icon(
                    imageVector = Icons.Default.Add,
                    contentDescription = "Post Job Request",
                    modifier = Modifier.size(24.dp)
                )
            }
        },
        bottomBar = {
            // Mobile Segmented Bottom Navigation Control
            Surface(
                color = Slate900,
                contentColor = Color.White,
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, Slate800)
                    .navigationBarsPadding()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp, bottom = 8.dp),
                    horizontalArrangement = Arrangement.SpaceAround,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    // REM-003: from the typed set, so the bar cannot offer a destination the
                    // rendering `when` does not handle, or the reverse.
                    MobileTab.entries.forEach { tab ->
                        val label = tab.label
                        val isSelected = activeMobileTab == tab
                        IconButton(
                            onClick = { viewModel.setMobileTab(tab) },
                            modifier = Modifier.weight(1f)
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Icon(
                                    imageVector = tab.icon,
                                    contentDescription = label,
                                    tint = if (isSelected) SignalBlue else Slate400,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = label,
                                    fontSize = 10.sp,
                                    fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                    color = if (isSelected) Color.White else Slate400,
                                    modifier = Modifier.padding(top = 1.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .background(MaterialTheme.colorScheme.surfaceVariant)
        ) {
            // Real-Time Offline Network Indicator
            val queuedActions by viewModel.pendingActionCount.collectAsStateWithLifecycle()
            // N11: work that exhausted its retries. Shown separately from the queued count so the
            // banner can say it will not happen on its own instead of implying it is still waiting.
            val failedActions by viewModel.failedActionCount.collectAsStateWithLifecycle()
            OfflineStatusBar(
                isOnline = isOnline,
                queuedActions = queuedActions,
                failedActions = failedActions,
                onReviewProblems = { isSyncProblemsOpen = true }
            )
            if (isSyncProblemsOpen) {
                JobSyncProblemsDialog(
                    actions = failedSyncActions,
                    onDismiss = { isSyncProblemsOpen = false },
                    onRetry = viewModel::retryFailedAction,
                    onDiscardStatus = viewModel::discardFailedAction
                )
            }
            logoutBlockedReason?.let { message ->
                AlertDialog(
                    onDismissRequest = viewModel::dismissLogoutBlockedReason,
                    title = { Text(stringResource(R.string.job_sync_logout_blocked_title)) },
                    text = { Text(message) },
                    confirmButton = {
                        TextButton(onClick = viewModel::dismissLogoutBlockedReason) {
                            Text(stringResource(R.string.job_sync_close))
                        }
                    },
                    dismissButton = {
                        if (failedSyncActions.isNotEmpty()) {
                            TextButton(onClick = {
                                viewModel.dismissLogoutBlockedReason()
                                isSyncProblemsOpen = true
                            }) { Text(stringResource(R.string.offline_banner_review)) }
                        }
                    }
                )
            }

            // Automatic GPS Geolocation Soft Banner / Pre-Prompt
            GpsLocationBanner(
                gpsState = gpsState,
                currentDistrict = if (gpsState.isUsingCurrentLocation && gpsState.isPermissionGranted) {
                    gpsState.detectedNeighborhood ?: filterState.district
                } else {
                    filterState.district
                },
                onRequestGps = triggerLocationFlow,
                onDenyGps = { viewModel.cancelGpsLocationRequest() },
                onDismissBanner = { viewModel.dismissGpsBanner() },
                onManualDistrictSelect = { viewModel.switchToManualDistrict(it) }
            )

            // T11 / OBS-008: the dashboard offered seven category chips and no way to type a need.
            // Search is the first of the nine dashboard elements in the brief, and the matching rules
            // it drives live in `SpecialistSearch` (tested) rather than in an inline substring test.
            SpecialistSearchBar(
                query = filterState.searchQuery,
                onQueryChange = { viewModel.setSearchQuery(it) },
                onClear = { viewModel.setSearchQuery("") },
                isSearching = SpecialistSearch.isActive(filterState.searchQuery),
                // Only report a count once a query is actually being applied; a permanent "6 results"
                // label under an empty box is noise.
                resultCount = if (SpecialistSearch.isActive(filterState.searchQuery)) providers.size else null
            )

            // Filter Bar
            // REG-007: the filter drawer the FilterBar button has always aimed at. Before this the
            // button set a flag that no composable read, so tapping it did nothing at all.
            BrowseFilterSheet(
                isOpen = isFilterDrawerOpen,
                maxRate = filterState.maxRate,
                onApplyRate = { min, max -> viewModel.setRateRange(min, max) },
                onDismiss = { viewModel.setFilterDrawerOpen(false) }
            )
            FilterBar(
                selectedCategory = filterState.category,
                onCategorySelect = { viewModel.setCategory(it) },
                selectedRadius = filterState.radiusMiles,
                onRadiusSelect = { viewModel.setRadius(it) },
                onlyVerified = filterState.onlyVerified,
                onToggleVerified = { viewModel.toggleOnlyVerified() },
                onOpenFilterDrawer = { viewModel.setFilterDrawerOpen(true) }
            )

            // Responsive Layout Box
            BoxWithConstraints(modifier = Modifier.weight(1f)) {
                val isWideScreen = maxWidth >= 600.dp

                if (userRoleMode == "Offer Skills") {
                    if (isWorkerApprovedAndActivated) {
                        // WORKER / FREELANCER MODE UI (ACTIVATED & APPROVED)
                        FreelancerDashboardView(
                            jobs = jobs,
                            isOnline = isWorkerAcceptingJobs,
                            onToggleOnline = onToggleWorkerAvailability,
                            temporaryUnavailableUntil = workerUnavailableUntil,
                            availabilityActionPending = isAvailabilityActionPending,
                            onPauseAvailability = { durationMs -> viewModel.markWorkerTemporarilyUnavailable(durationMs) },
                            onResumeAvailability = { viewModel.resumeWorkerAvailability() },
                            // MATCH-011: the offer, if the server has one for this worker.
                            opportunity = liveOpportunity,
                            opportunityResponsePending = opportunityResponsePending,
                            // The SMS-link refusal, if the worker arrived by a link that did not open.
                            opportunityLinkMessage = opportunityLinkMessage,
                            onDismissOpportunityLinkMessage = { viewModel.dismissOpportunityLinkMessage() },
                            onAcceptOpportunity = { viewModel.acceptOpportunity() },
                            onDeclineOpportunity = { viewModel.declineOpportunity() },
                            // AUDIT-W-QUOTE-UI: Submit Quote opens the quote proposal
                            // sheet, NOT the escrow sheet. Escrow stays reachable
                            // from the Jobs pipeline (onOpenEscrowSheet below).
                            onSelectJob = { job ->
                                viewModel.selectJob(job)
                                quoteJobTarget = job
                                quoteSheetMessage = null
                                viewModel.resetQuoteSubmissionState()
                                isQuoteSheetOpen = true
                            },
                            onOpenQuickRequest = { viewModel.setQuickRequestOpen(true) },
                            isAuthenticated = isAuthenticated,
                            onTriggerAuth = { viewModel.triggerAuthFlow(it) },
                            isAuthorized = isWorkerApprovedAndActivated,
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        // ROLE-003: Worker Verification & Activation Gating View
                        val training by viewModel.currentTraining.collectAsStateWithLifecycle(initialValue = null)
                        val kycStatus = currentUserProfile?.workerKycStatus
                        val isTrainingDone = currentUserProfile?.trainingCompleted ?: false

                        if (kycStatus == "APPROVED" && !isTrainingDone) {
                            val authority by viewModel.trainingAuthorityState.collectAsStateWithLifecycle()
                            androidx.compose.runtime.LaunchedEffect(viewerUid) { viewModel.refreshTrainingStatus() }
                            WorkerTrainingScreen(
                                training = training?.takeIf { it.userId == viewerUid },
                                serverStatus = if (authority.ownerUid == viewerUid) authority.status
                                    else com.example.data.remote.WorkerTrainingStatus.UNCONFIRMED,
                                serverReviewStatus = if (authority.ownerUid == viewerUid) authority.reviewStatus
                                    else com.example.data.remote.WorkerTrainingReviewStatus.UNCONFIRMED,
                                reviewFeedback = authority.reviewFeedback.takeIf { authority.ownerUid == viewerUid },
                                reviewRequestOutcome = if (authority.ownerUid == viewerUid) authority.requestOutcome
                                    else com.example.data.remote.TrainingReviewRequestOutcome.IDLE,
                                onStartTraining = { viewModel.startTraining() },
                                onCompleteModule = { modules, index -> viewModel.completeTrainingModule(modules, index) },
                                onRefreshTrainingStatus = { viewModel.refreshTrainingStatus() },
                                onRequestTrainingReview = { viewModel.requestTrainingReview() },
                                onSwitchToClientMode = { viewModel.setUserRoleMode("Hire a Neighbor") },
                                modifier = Modifier.fillMaxSize()
                            )
                        } else {
                            WorkerVerificationStatusView(
                                userProfile = currentUserProfile,
                                onStartVerification = {
                                    isIdentitySheetOpen = true
                                    viewModel.refreshGuarantorVerificationStatus()
                                },
                                onStartTraining = { viewModel.startTraining() },
                                onSwitchToClientMode = { viewModel.setUserRoleMode("Hire a Neighbor") },
                                modifier = Modifier.fillMaxSize(),
                                kycStatusAvailable = workerPrivilegeRefresh.ownerUid == viewerUid &&
                                    !workerPrivilegeRefresh.isLoading &&
                                    workerPrivilegeRefresh.privileges?.kycStatusAvailable == true,
                                isStatusRefreshing = workerPrivilegeRefresh.ownerUid == viewerUid &&
                                    workerPrivilegeRefresh.isLoading,
                                activationStatusAvailable = workerPrivilegeRefresh.ownerUid == viewerUid &&
                                    !workerPrivilegeRefresh.isLoading &&
                                    workerPrivilegeRefresh.privileges?.activationStatusAvailable == true,
                                trainingStatusAvailable = workerPrivilegeRefresh.ownerUid == viewerUid &&
                                    !workerPrivilegeRefresh.isLoading &&
                                    workerPrivilegeRefresh.privileges?.trainingStatusAvailable == true,
                                onRefreshStatus = { viewModel.refreshWorkerPrivileges() }
                            )
                        }
                    }
                } else if (isWideScreen) {
                    // Desktop / Tablet Split View: Left list / pipeline / feed, Right map (only when doing provider discovery)
                    Row(modifier = Modifier.fillMaxSize()) {
                        Column(
                            modifier = Modifier
                                .weight(1.1f)
                                .fillMaxHeight()
                                .background(MaterialTheme.colorScheme.surfaceVariant)
                        ) {
                            when (activeMobileTab) {
                                MobileTab.Jobs -> {
                            val jobTransitionError by viewModel.jobTransitionError.collectAsStateWithLifecycle()
                            JobPipelineKanban(
                                jobs = jobs,
                                onSelectJob = { viewModel.selectJob(it) },
                                onAdvanceStatus = { jobId, newStatus -> viewModel.updateJobStatus(jobId, newStatus) },
                                transitionError = jobTransitionError,
                                onDismissTransitionError = { viewModel.dismissJobTransitionError() },
                                onOpenChat = {
                                    viewModel.selectJob(it)
                                    isChatOpen = true
                                },
                                onOpenEscrowSheet = {
                                    escrowJobTarget = it
                                    isEscrowSheetOpen = true
                                },
                                onOpenQuoteComparison = { job ->
                                    quoteComparisonJob = job
                                    isQuoteComparisonOpen = true
                                },
                                viewerUid = viewerUid,
                                onCancelTask = { job, reason -> viewModel.cancelJob(job.id, reason) },
                                modifier = Modifier.fillMaxSize()
                            )
                                }
                                MobileTab.Providers, MobileTab.Map -> {
                                    // Requirement 41: filtered discovery. The filter and the empty
                                    // explanation are derived from the SAME provider list, so the message
                                    // can never describe a list that is no longer on screen.
                                    val discoveryFilter by viewModel.discoveryFilter.collectAsStateWithLifecycle()
                                    val filteredProviders = remember(providers, discoveryFilter) {
                                        com.example.data.WorkerFilter.apply(providers, discoveryFilter)
                                    }
                                    val emptyExplanation = remember(providers, discoveryFilter) {
                                        com.example.data.WorkerFilter.explainEmpty(providers, discoveryFilter)
                                    }
                                    Column(modifier = Modifier.fillMaxSize()) {
                                        // Deliberately NO second filter bar here. `FilterBar` already sits above
                                        // this branch and owns category, radius and verified, and its rate drawer
                                        // owns price. Adding the controls again inside the tab put two sets of the
                                        // same switches on one screen, which is worse than either alone -- so this
                                        // uses the filter STATE those controls write, and only renders the result
                                        // and the explanation.
                                        DiscoveryControls(
                                            availableNowOnly = discoveryFilter.availableNowOnly,
                                            onToggleAvailableNow = {
                                                viewModel.setAvailableNowOnly(!discoveryFilter.availableNowOnly)
                                            },
                                            sort = discoveryFilter.sort,
                                            onSortChange = { viewModel.setDiscoverySort(it) }
                                        )
                                        if (filteredProviders.isEmpty()) {
                                            NoWorkersFound(
                                                explanation = emptyExplanation,
                                                // The relaxation is applied by the view model, which owns both
                                                // halves of the criteria. Rebuilding the criteria here would need
                                                // this screen to know which half holds each constraint -- the
                                                // coupling that produced the duplicate state in the first place.
                                                onRelax = { suggestion -> viewModel.relaxDiscovery(suggestion.reason) },
                                                onClearFilters = { viewModel.clearDiscoveryFilter() },
                                                onRequestHelp = {
                                                    bugReportScreen = "providers"
                                                    isBugReportOpen = true
                                                }
                                            )
                                        } else {
                                            ProviderListContent(
                                                providers = filteredProviders,
                                        onViewProfile = { viewModel.selectProvider(it) },
                                        onQuickRequest = { viewModel.selectProvider(it) },
                                        isAuthenticated = isAuthenticated,
                                        onTriggerAuth = { viewModel.triggerAuthFlow(it) },
                                                workerStats = workerStats,
                                                onLoadWorkerStats = { viewModel.loadWorkerStats(it) }
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        VerticalDivider(thickness = 1.dp, color = Slate300)

                        // MAP-001/REM-003: typed set, not `== "List" || == "Map"`.
                        if (activeMobileTab in MAP_TABS) {
                            InteractiveMapView(
                                providers = providers,
                                selectedProvider = selectedProvider,
                                onSelectProvider = { viewModel.selectProvider(it) },
                                radiusMiles = filterState.radiusMiles,
                                modifier = Modifier
                                    .weight(1.2f)
                                    .fillMaxHeight()
                            )
                        } else {
                            // Placeholder for non-map tabs to maintain split layout structure
                            Box(
                                modifier = Modifier
                                    .weight(1.2f)
                                    .fillMaxHeight()
                                    .background(MaterialTheme.colorScheme.surfaceVariant)
                            )
                        }
                    }
                } else {
                    // Mobile View: Displays content based on activeMobileTab
                    when (activeMobileTab) {
                        MobileTab.Map -> {
                            InteractiveMapView(
                                providers = providers,
                                selectedProvider = selectedProvider,
                                onSelectProvider = { viewModel.selectProvider(it) },
                                radiusMiles = filterState.radiusMiles,
                                modifier = Modifier.fillMaxSize()
                            )
                        }
                        MobileTab.Jobs -> {
                            val mobileJobTransitionError by viewModel.jobTransitionError.collectAsStateWithLifecycle()
                            JobPipelineKanban(
                                jobs = jobs,
                                onSelectJob = { viewModel.selectJob(it) },
                                onAdvanceStatus = { jobId, newStatus -> viewModel.updateJobStatus(jobId, newStatus) },
                                transitionError = mobileJobTransitionError,
                                onDismissTransitionError = { viewModel.dismissJobTransitionError() },
                                onOpenChat = {
                                    viewModel.selectJob(it)
                                    isChatOpen = true
                                },
                                onOpenEscrowSheet = {
                                    escrowJobTarget = it
                                    isEscrowSheetOpen = true
                                },
                                viewerUid = viewerUid,
                                onCancelTask = { job, reason -> viewModel.cancelJob(job.id, reason) },
                                onReportIncapacity = { job -> incapacityJob = job },
                                modifier = Modifier.fillMaxSize()
                            )
                        }
                        MobileTab.Providers -> {
                            ProviderListContent(
                                providers = providers,
                                onViewProfile = { viewModel.selectProvider(it) },
                                onQuickRequest = { viewModel.selectProvider(it) },
                                isAuthenticated = isAuthenticated,
                                onTriggerAuth = { viewModel.triggerAuthFlow(it) },
                                workerStats = workerStats,
                                onLoadWorkerStats = { viewModel.loadWorkerStats(it) },
                                modifier = Modifier.fillMaxSize()
                            )
                        }
                    }
                }
            }
        }
    }

    // Modal Overlays & Drawers
    if (selectedProvider != null) {
        val endorsements by viewModel.getEndorsementsForProvider(selectedProvider!!.id).collectAsStateWithLifecycle(initialValue = emptyList())
        // REG-006: the written reviews for the worker this sheet is showing. Keyed on the id, so a
        // provider change re-subscribes rather than leaving the previous worker's reviews on screen.
        val providerReviews by viewModel.getUserRatings(selectedProvider!!.id)
            .collectAsStateWithLifecycle(initialValue = emptyList())
        // REVIEW-MOD: a review report is a real server round-trip; the outcome is only honest if the
        // reporter sees it. Before this the state was set and rendered by nobody.
        val reviewReportState by viewModel.reviewReportState.collectAsStateWithLifecycle()
        // GAP-007: the block outcome, collected here for the same reason as the report outcomes --
        // it is a server round-trip and the state outlives a recomposition of the profile sheet.
        val blockState by viewModel.blockState.collectAsStateWithLifecycle()
        val districtJobStats = remember(selectedProvider, jobs) {
            selectedProvider?.let { viewModel.getDistrictJobStatsForProvider(it.id) } ?: emptyMap()
        }
        // Requirement 40: the fuller record, fetched only when a profile is actually opened. A separate
        // map from `workerStats` so opening a profile cannot slow down the scrolling feed.
        val workerPerformance by viewModel.workerPerformance.collectAsStateWithLifecycle()
        LaunchedEffect(selectedProvider?.id) {
            selectedProvider?.let { viewModel.loadWorkerPerformance(it.id) }
        }
        ProviderDetailSheet(
            provider = selectedProvider!!,
            endorsements = endorsements,
            reviews = providerReviews,
            onReportReview = { reviewId, reason ->
                viewModel.reportReviewForModeration(reviewId, reason)
            },
            reviewReportMessage = when (val rr = reviewReportState) {
                is com.example.ui.viewmodel.ReviewReportUiState.Filed -> rr.message
                is com.example.ui.viewmodel.ReviewReportUiState.Failed -> rr.message
                else -> null
            },
            reviewReportIsError = reviewReportState is com.example.ui.viewmodel.ReviewReportUiState.Failed,
            onDismissReviewReport = { viewModel.resetReviewReportState() },
            // GAP-007: blocking, wired to the callables that have existed since the gap was closed
            // server-side. Before this the client could not call either of them: neither name was in
            // CallableContracts, so `payload()` would have thrown and no screen offered the action.
            onBlockUser = { uid, reason -> viewModel.blockUser(uid, reason) },
            blockOutcome = when (val bs = blockState) {
                is com.example.ui.viewmodel.BlockUiState.Done -> bs.message
                is com.example.ui.viewmodel.BlockUiState.Failed -> bs.message
                else -> null
            },
            blockIsError = blockState is com.example.ui.viewmodel.BlockUiState.Failed,
            onDismissBlockOutcome = { viewModel.resetBlockState() },
            districtJobStats = districtJobStats,
            performance = workerPerformance[selectedProvider!!.id],
            onEndorseSkill = { skill -> viewModel.endorseSkill(selectedProvider!!.id, skill) },
            onRequestJob = { prov ->
                viewModel.setQuickRequestOpen(true)
            },
            onReportUser = { report -> viewModel.reportUser(report) },
            // R10-P2-02: the server's answer about the report, shown to the reporter.
            reportMessage = when (val rs = reportState) {
                is ReportUiState.Filed -> rs.message
                is ReportUiState.Failed -> rs.message
                else -> null
            },
            reportIsError = reportState is ReportUiState.Failed,
            onDismissReportMessage = { viewModel.resetReportState() },
            isAuthenticated = isAuthenticated,
                onTriggerAuth = { viewModel.triggerAuthFlow(it) },
            onDismiss = { viewModel.selectProvider(null) }
        )
    }


    if (isQuickRequestOpen) {
        QuickRequestDrawer(
            onPostJob = { title, category, description, budget, urgency, materialsProvidedBy, laborHours, laborRate, jobType, recurringSchedule, streetAddress, apartmentSuite, landmarkDirections, scheduledAt, photoUris ->
                viewModel.postQuickJob(
                    title = title,
                    category = category,
                    description = description,
                    budget = budget,
                    urgency = urgency,
                    materialsProvidedBy = materialsProvidedBy,
                    laborHours = laborHours,
                    laborRate = laborRate,
                    jobType = jobType,
                    recurringSchedule = recurringSchedule,
                    streetAddress = streetAddress,
                    apartmentSuite = apartmentSuite,
                    landmarkDirections = landmarkDirections,
                    scheduledAt = scheduledAt,
                    photoUris = photoUris
                )
            },
            onStartVoiceRecord = { viewModel.startVoiceRecording() },
            onStopVoiceRecordAndTranscribe = { viewModel.stopVoiceRecordingAndTranscribe() },
            transcribedVoiceJob = audioTranscribedJob,
            audioTranscriptionError = audioTranscriptionError,
            postError = quickRequestError,
            isAudioRecording = isAudioRecording,
            isAudioTranscribing = isAudioTranscribing,
            onPhotoUriRemoved = { uri -> viewModel.releaseUnusedJobPhotoPermission(uri) },
            onDismiss = { viewModel.setQuickRequestOpen(false) }
        )
    }

    val proofCapture = rememberProofPhotoCapture(viewModel, escrowJobTarget?.id) // SEC-008
    if (isEscrowSheetOpen && escrowJobTarget != null) {
        // Find latest updated job state from repository
        val liveJob = jobs.find { it.id == escrowJobTarget!!.id } ?: escrowJobTarget!!
        // MATCH-010: one refresh per open sheet, so the state is the backend's rather than a remembered
        // one. It is keyed by job id and re-read on open, which is what makes it survive a restart.
        val matchingStates by viewModel.matchingStates.collectAsStateWithLifecycle()
        val dispatchConsentStates by viewModel.dispatchConsentStates.collectAsStateWithLifecycle()
        val dispatchConsentState = dispatchConsentStates[liveJob.id] ?: DispatchConsentUiState()
        // The UI is a convenience only: owner, open-status and unassigned checks are repeated by the
        // callable transaction. Unknown status/identity stays hidden rather than opening the control.
        val canonicalDispatchStatus = JobStatusVocabulary.canonical(liveJob.status)?.value
        val canManageDispatchConsent = currentUserProfile?.id?.let { uid ->
            uid.isNotBlank() && uid == liveJob.postedByUid
        } == true &&
            liveJob.assignedProviderUid.isNullOrBlank() &&
            liveJob.assignedProviderId.isNullOrBlank() &&
            (canonicalDispatchStatus == "POSTED" || canonicalDispatchStatus == "QUOTING")
        androidx.compose.runtime.LaunchedEffect(liveJob.id) {
            viewModel.refreshMatchingState(liveJob.id)
        }
        val disputeState by viewModel.disputeSubmissionState.collectAsStateWithLifecycle()
        val ratingState by viewModel.ratingSubmissionState.collectAsStateWithLifecycle()
        val sosClearState by viewModel.sosClearState.collectAsStateWithLifecycle()
        val sosDispatchInfo by viewModel.sosDispatch.collectAsStateWithLifecycle()
        // PAY-002: provider-verified payment state published by the trusted backend.
        val momoPaymentState by viewModel.momoPaymentState.collectAsStateWithLifecycle()
        // REM-061: a settlement that arrived by push while this sheet is open is folded into the
        // state the sheet renders. Keyed on the state itself so an unchanged value does not re-run,
        // and on the payment flow so a settlement for another transaction is not adopted.
        androidx.compose.runtime.LaunchedEffect(momoPaymentState) {
            viewModel.adoptPushedSettlement()
        }
        val escrowReleaseState by viewModel.escrowReleaseState.collectAsStateWithLifecycle()
        LaunchedEffect(isEscrowSheetOpen) {
            if (isEscrowSheetOpen) viewModel.resetEscrowReleaseState()
        }
        // Requirement 39: the completion evidence for THIS job, fetched when the sheet opens. Separate
        // from `escrowReleaseState` because it answers a different question -- not "did the release
        // succeed" but "is there anything evidencing that the work was done".
        val jobEvidence by viewModel.jobEvidence.collectAsStateWithLifecycle()
        val evidenceOverrideReason by viewModel.evidenceOverrideReason.collectAsStateWithLifecycle()
        LaunchedEffect(liveJob.id) { viewModel.loadJobEvidence(liveJob.id) }
        EscrowAndProofSheet(
            job = liveJob,
            // AUDIT-R39: the evidence and progress states belong to the assigned worker. The sheet
            // renders from the job's status, so without this the resident was shown the worker's
            // own buttons. Identity is the authenticated profile's id, matching the comparison the
            // repository now enforces.
            canClaimWorkProgress = currentUserProfile?.id?.let { viewer ->
                viewer.isNotBlank() &&
                    (viewer == liveJob.assignedProviderUid || viewer == liveJob.assignedProviderId)
            } ?: false,
            onUpdateEscrowStatus = { newEscrowStatus ->
                viewModel.updateEscrowStatus(liveJob.id, newEscrowStatus)
            },
            onAttachProofPhoto = proofCapture::pick, isUploadingProofPhoto = proofCapture.isUploading,
            proofUploadError = proofCapture.error,
            onRequestEmergencyAddon = { amount, reason ->
                viewModel.requestEmergencyAddon(liveJob.id, amount, reason)
            },
            onRespondEmergencyAddon = { approve ->
                viewModel.respondToEmergencyAddon(liveJob.id, approve)
            },
            onUpdatePaymentChannel = { channel, phone ->
                viewModel.updatePaymentChannel(liveJob.id, channel, phone)
            },
            onInitiateMobileMoneyPayment = { phone ->
                // PAY-002: collection is fail-closed. Convert back to the legacy major-unit API
                // only when the exact minor-unit amount survives the wire representation.
                val amountUgx = liveJob.grandTotalMinor?.let(com.example.util.Money::toMajorUnitsExact)
                if (amountUgx != null) {
                    viewModel.initiateMoMoEscrowPayment(
                        jobId = liveJob.id,
                        amountUgx = amountUgx,
                        phone = phone,
                        onIntentCreated = { /* state surfaced via momoPaymentState */ }
                    )
                }
            },
            mobileMoneyPaymentState = momoPaymentState,
            onReleaseFunds = { viewModel.releaseEscrow(liveJob.id) },
            // Requirement 39: what evidence exists, and whether the server will allow a release. Loaded
            // when the job screen opens; refreshed after a filing so the two ticks appear in place.
            evidence = jobEvidence[liveJob.id],
            evidenceOverrideReason = evidenceOverrideReason,
            onEvidenceOverrideReasonChange = { viewModel.setEvidenceOverrideReason(it) },
            isReleasingFunds = escrowReleaseState is SkillsExchangeViewModel.EscrowReleaseState.Releasing,
            releaseError = (escrowReleaseState as? SkillsExchangeViewModel.EscrowReleaseState.Failed)?.message,
            releaseMessage = (escrowReleaseState as? SkillsExchangeViewModel.EscrowReleaseState.Released)?.message,
            onVerifyDoorstepPin = { pin, callback ->
                viewModel.verifyDoorstepPin(liveJob.id, pin, callback)
            },
            // R07-P2-01: only the resident is shown the PIN; the worker must ask for it.
            viewerIsResident = currentUserProfile?.id == liveJob.postedByUid,
            onRequestMaterialAdvance = { amount ->
                viewModel.requestMaterialAdvance(liveJob.id, amount)
            },
            onRespondMaterialAdvance = { approve ->
                viewModel.respondToMaterialAdvance(liveJob.id, approve)
            },
            // PAY-004: the approval pays real money, so the server's answer is shown where the
            // decision was made -- whether it failed or merely initiated a pending payout.
            materialAdvanceMessage = viewModel.materialAdvanceMessage.value,
            onTriggerSosAlert = {
                viewModel.triggerSosAlert(liveJob.id)
            },
            onClearSosAlert = {
                // H7/SAFE-003: STAND DOWN. The secured repository boundary decides owner-only
                // authorization and maps any rejection into sosClearState for the sheet.
                viewModel.clearSosAlert(liveJob.id)
            },
            onSubmitDispute = { reason, description ->
                // H7: never file a synthetic sentinel as the reported worker. A dispute
                // without an assigned provider has no counterparty on file — fail closed
                // to a visible error rather than writing "unknown_worker" as a
                // reportedUserId no admin queue can ever resolve.
                val workerId = liveJob.assignedProviderId
                if (workerId.isNullOrBlank()) {
                    viewModel.setDisputeError("No worker is assigned to this job yet")
                } else {
                    viewModel.submitDispute(
                        jobId = liveJob.id,
                        reason = reason,
                        description = description
                    )
                }
            },
            isSubmittingDispute = disputeState is SkillsExchangeViewModel.DisputeSubmissionState.Submitting,
            disputeSubmissionSuccess = disputeState is SkillsExchangeViewModel.DisputeSubmissionState.Success,
            disputeReference = (disputeState as? SkillsExchangeViewModel.DisputeSubmissionState.Success)?.reference,
            disputeSubmissionError = (disputeState as? SkillsExchangeViewModel.DisputeSubmissionState.Error)?.message,
            onResetDisputeSubmission = { viewModel.resetDisputeSubmissionState() },
            onSubmitRating = { stars, review ->
                // H6: never submit a synthetic sentinel as the rated worker. The release-gated
                // "Rate Worker" button only appears when assignedProviderId != null (EscrowAndProofSheet),
                // so null here is unreachable; fail closed to a visible error rather than writing
                // "unknown_worker" as a toUserId the repository must then reject.
                val workerId = liveJob.assignedProviderId
                if (workerId.isNullOrBlank()) {
                    viewModel.setRatingError("No worker is assigned to this job yet")
                } else {
                    viewModel.submitRating(
                        jobId = liveJob.id,
                        toUserId = workerId,
                        rating = stars,
                        review = review,
                        isFromClient = true
                    )
                }
            },
            isSubmittingRating = ratingState is SkillsExchangeViewModel.RatingSubmissionState.Submitting,
            ratingSubmissionSuccess = ratingState is SkillsExchangeViewModel.RatingSubmissionState.Success,
            ratingSubmissionError = (ratingState as? SkillsExchangeViewModel.RatingSubmissionState.Error)?.message,
            // MATCH-010: read from the job document, never invented. The map is keyed by job id so two
            // open jobs cannot render each other's state.
            matchingState = matchingStates[liveJob.id],
            onSetDispatchEnabled = if (canManageDispatchConsent) {
                { enabled -> viewModel.setJobDispatchEnabled(liveJob.id, enabled) }
            } else null,
            isDispatchConsentPending = dispatchConsentState.isPending,
            dispatchConsentRecorded = dispatchConsentState.recordedChoice,
            dispatchConsentUnconfirmed = dispatchConsentState.confirmationUnknown,
            isClearingSos = sosClearState is SkillsExchangeViewModel.SosClearState.Clearing,
            sosClearError = (sosClearState as? SkillsExchangeViewModel.SosClearState.Error)?.message,
            // R10-P2-03: the dispatch outcome, in the server's words.
            sosDispatchMessage = sosDispatchInfo?.message,
            sosDispatchAdvisesCall = sosDispatchInfo?.adviseDirectCall == true,
            onDismiss = {
                isEscrowSheetOpen = false
                escrowJobTarget = null
                viewModel.resetDisputeSubmissionState()
                viewModel.resetRatingSubmissionState()
                viewModel.resetSosClearState()
                viewModel.clearMoMoPaymentState()
            }
        )
    }

    if (isQuoteSheetOpen && quoteJobTarget != null) {
        val liveQuoteTarget = jobs.find { it.id == quoteJobTarget!!.id } ?: quoteJobTarget!!
        val quoteResult by viewModel.quoteSubmissionState.collectAsStateWithLifecycle()
        val isSubmittingQuote by viewModel.isSubmittingQuote.collectAsStateWithLifecycle()
        androidx.compose.runtime.LaunchedEffect(quoteResult) {
            if (quoteResult is com.example.data.repository.SkillsExchangeRepository.QuoteSubmissionResult.Success) {
                quoteSheetMessage = "Quote submitted successfully."
                kotlinx.coroutines.delay(900)
                isQuoteSheetOpen = false
                quoteJobTarget = null
                quoteSheetMessage = null
                viewModel.resetQuoteSubmissionState()
            }
        }
        QuoteSubmissionSheet(
            isOpen = true,
            job = liveQuoteTarget,
            isSubmitting = isSubmittingQuote,
            submissionResult = quoteResult,
            submissionError = (quoteResult as? com.example.data.repository.SkillsExchangeRepository.QuoteSubmissionResult.Unconfirmed)?.reason
                ?: quoteSheetMessage?.takeIf { quoteResult is com.example.data.repository.SkillsExchangeRepository.QuoteSubmissionResult.Success },
            onSubmit = { rate, hours, notes ->
                quoteSheetMessage = null
                val displayName = currentUserProfile?.fullName?.trim().orEmpty()
                viewModel.submitQuote(liveQuoteTarget.id, displayName, rate, hours, notes)
            },
            onDismiss = {
                isQuoteSheetOpen = false
                quoteJobTarget = null
                quoteSheetMessage = null
                viewModel.resetQuoteSubmissionState()
            },
        )
    }

    if (isQuoteComparisonOpen && quoteComparisonJob != null) {
        val liveQuoteJob = jobs.find { it.id == quoteComparisonJob!!.id } ?: quoteComparisonJob!!
        val sharedQuoteFlow = androidx.compose.runtime.remember(liveQuoteJob.id, viewerUid) {
            viewModel.observeConnectedQuoteState(liveQuoteJob.id)
        }
        val sharedQuoteRead by sharedQuoteFlow.collectAsStateWithLifecycle(initialValue = com.example.data.remote.QuoteWorkflowState())
        val quotes = sharedQuoteRead.quotes
        val isResponding by viewModel.isRespondingToQuote.collectAsStateWithLifecycle()
        val quoteResponse by viewModel.quoteResponseState.collectAsStateWithLifecycle()
        // Bound to a local because `quoteResponse` is a `by` delegate: an expression with a custom
        // getter cannot be smart-cast, so `is PriceUnavailable -> ...reason` needs a stable value.
        val quoteResponseNow = quoteResponse
        val responseMessage = when (quoteResponseNow) {
            com.example.data.repository.SkillsExchangeRepository.QuoteResponseResult.QuoteChanged ->
                "This quote changed. Review the current terms before accepting."
            com.example.data.repository.SkillsExchangeRepository.QuoteResponseResult.QuoteAmountNeedsReview ->
                "The quote amount needs review. Request a new quote."
            com.example.data.repository.SkillsExchangeRepository.QuoteResponseResult.Success -> "Server confirmed the quote decision. Acceptance does not mean payment or funding."
            // A lost response is not proof of rejection; tell the user to read back the shared state.
            is com.example.data.repository.SkillsExchangeRepository.QuoteResponseResult.PriceUnavailable ->
                quoteResponseNow.reason
            null -> sharedQuoteRead.message ?: if (!sharedQuoteRead.confirmed) "Refreshing shared quotes…" else null
            else -> "The quote response could not be confirmed. Refresh the shared state before retrying."
        }
        QuoteComparisonSheet(
            job = liveQuoteJob,
            quotes = quotes,
            responseMessage = sharedQuoteRead.message ?: responseMessage,
            canDecide = sharedQuoteRead.confirmed && !isResponding &&
                quoteResponseNow !is com.example.data.repository.SkillsExchangeRepository.QuoteResponseResult.Success && sharedQuoteRead.jobs.firstOrNull()?.get("status") in
                setOf("REQUESTED", "QUOTED", "POSTED", "QUOTING"),
            onRejectQuote = { shownTerms ->
                viewModel.respondToQuote(shownTerms.quoteId, liveQuoteJob.id, false, shownTerms)
            },
            onAcceptQuote = { shownTerms ->
                viewModel.respondToQuote(shownTerms.quoteId, liveQuoteJob.id, true, shownTerms)
            },
            onDismiss = {
                isQuoteComparisonOpen = false
                quoteComparisonJob = null
                viewModel.resetQuoteResponseState()
            }
        )
    }

    if (isChatOpen && selectedJob != null) {
        val chatJob = selectedJob!!
        key(chatJob.id, viewerUid) {
            var chatReadAttempt by remember(chatJob.id, viewerUid) { mutableStateOf(0) }
            val chatFlow = remember(chatJob.id, viewerUid, chatReadAttempt) { viewModel.getChatHistory(chatJob.id) }
            val chatRead by chatFlow.collectAsStateWithLifecycle(initialValue = com.example.data.remote.ChatHistoryRead())
            // REM-128: the message-report outcome is a real server round-trip, so the reporter has to
            // see what the server said. Collected here rather than inside the sheet for the same reason
            // the review report is: the state lives in the view model and outlives the drawer.
            val messageReportState by viewModel.messageReportState.collectAsStateWithLifecycle()
            ChatThreadPanel(
                job = chatJob,
                viewerUid = viewerUid,
                live = chatRead,
                onRetryLive = { chatReadAttempt++ },
                onLoadOlder = { cursor ->
                    check(viewModel.currentAuthenticatedUid() == viewerUid && viewerUid != null)
                    viewModel.loadOlderChatHistory(chatJob.id, cursor).also {
                        check(viewModel.currentAuthenticatedUid() == viewerUid)
                    }
                },
                onLoadDraft = { viewModel.loadChatDraft(chatJob.id, checkNotNull(viewerUid)) },
                onSaveDraft = { text -> viewModel.saveChatDraft(chatJob.id, checkNotNull(viewerUid), text) },
                onLoadPendingMessages = {
                    val uid = checkNotNull(viewerUid)
                    check(viewModel.currentAuthenticatedUid() == uid)
                    viewModel.loadPendingChatMessages(chatJob.id, uid).also {
                        check(viewModel.currentAuthenticatedUid() == uid)
                    }
                },
                onRetryPendingMessage = { request ->
                    if (viewerUid == null || request.senderId != viewerUid || request.jobId != chatJob.id ||
                        viewModel.currentAuthenticatedUid() != viewerUid) false
                    else viewModel.retryPendingChatMessage(request)
                },
                onSendMessage = { msg ->
                    if (viewerUid == null || viewModel.currentAuthenticatedUid() != viewerUid) false
                    else viewModel.sendChatMessage(chatJob.id, msg)
                },
                onDismiss = {
                    isChatOpen = false
                    viewModel.resetMessageReportState()
                },
                onReportMessage = { target, reason ->
                    viewModel.reportMessageForModeration(
                        jobId = chatJob.id,
                        messageId = target.id,
                        authorUid = target.senderId.orEmpty(),
                        authorName = target.senderName,
                        category = reason,
                        details = ""
                    )
                },
                messageReportIsFiling = messageReportState is MessageReportUiState.Filing,
                messageReportOutcome = when (val rs = messageReportState) {
                    is MessageReportUiState.Filed -> rs.message
                    is MessageReportUiState.Failed -> rs.message
                    else -> null
                },
                messageReportIsError = messageReportState is MessageReportUiState.Failed,
                onDismissMessageReportOutcome = { viewModel.resetMessageReportState() }
            )
        }
    }

    if (isSearchModalOpen) {
        SearchModal(
            searchQuery = filterState.searchQuery,
            onSearchQueryChange = { viewModel.setSearchQuery(it) },
            searchResults = providers,
            onSelectProvider = { viewModel.selectProvider(it) },
            onSearchGoogleMaps = { query -> viewModel.searchLocalPlacesWithGoogleMaps(query) },
            mapsResults = mapsSearchResults,
            isMapsSearching = isMapsSearching,
            onDismiss = { viewModel.setSearchModalOpen(false) }
        )
    }

    // AUDIT FIX (M5 / B6): a notification tap now navigates to the content it
    // refers to (resolved from its type + jobId) instead of only marking
    // everything read. Unresolvable targets fall back to mark-read-only.
    fun handleNotificationClick(notification: NotificationEntity) {
        // R15-P2-01: opening one notification clears one badge. This used to mark ALL of them read,
        // so a tap on a single message silently cleared the unread state of every other one.
        viewModel.markNotificationRead(notification.id)
        viewModel.setNotificationDrawerOpen(false)
        val job = jobs.firstOrNull { it.id == notification.jobId }
        when (NotificationRouting.targetFor(notification.type)) {
            NotificationTarget.IDENTITY -> isIdentitySheetOpen = true
            NotificationTarget.WALLET -> isWalletSheetOpen = true
            NotificationTarget.TRUST_SAFETY -> {
                isTrustSafetySheetOpen = true
                if (!isAuthenticated) {
                    viewModel.triggerAuthFlow("Sign in to securely view your dispute cases and appeal status")
                }
            }
            NotificationTarget.QUOTE_COMPARISON -> if (job != null) {
                quoteComparisonJob = job
                isQuoteComparisonOpen = true
            }
            NotificationTarget.NONE -> Unit
        }
    }

    if (isNotificationDrawerOpen) {
        NotificationDrawer(
            notifications = notifications,
            onDismiss = { viewModel.setNotificationDrawerOpen(false) },
            onRequestPermissionDialog = { isPermissionRationaleOpen = true },
            onNotificationClick = { notification ->
                handleNotificationClick(notification)
            }
        )
    }

    // REM-145: revalidate on every drawer opening. The cached grant is cleared before the drawer becomes
    // visible, and the ViewModel refreshes the ID token before asking the server for the capability set.
    LaunchedEffect(viewerUid, isAuthenticated) {
        val accountUid = viewerUid.takeIf { isAuthenticated }
        viewModel.resetAccountScopedEvidenceUiState(accountUid)
        viewModel.resetDisputeArbitrationForAccount(accountUid)
        if (accountUid != null && isJobHistorySheetOpen) viewModel.loadPaymentReceiptHistory()
    }

    LaunchedEffect(isNavigationDrawerOpen) {
        if (isNavigationDrawerOpen) viewModel.refreshAdminAccessOnDrawerOpen()
    }

    AppNavigationDrawer(
        isOpen = isNavigationDrawerOpen,
        onDismiss = { viewModel.setNavigationDrawerOpen(false) },
        userRoleMode = userRoleMode,
        onToggleUserRole = { viewModel.toggleUserRoleMode() },
        themeMode = themeMode,
        onSetThemeMode = { viewModel.setThemeMode(it) },
        isAuthenticated = isAuthenticated,
        currentUserPhone = currentUserPhone,
        currentDistrict = filterState.district,
        onTriggerAuth = { viewModel.triggerAuthFlow("Unlock account & verified credentials") },
        onTriggerTrustSafetyAuth = {
            isTrustSafetySheetOpen = true
            viewModel.triggerAuthFlow("Sign in to securely view your dispute cases and appeal status")
        },
        onNavigateToOnboarding = { viewModel.navigateToOnboarding() },
        onLogout = { viewModel.logoutUser() },
        currentUserProfile = currentUserProfile,
        // AUDIT FIX (H3/H4/H7/M1): each drawer item now opens its real destination sheet
        // instead of silently switching to the Jobs tab or doing nothing.
        onOpenWallet = { isWalletSheetOpen = true },
        onOpenProfileSettings = { isProfileSettingsSheetOpen = true },
        onOpenHistory = {
            isJobHistorySheetOpen = true
            viewModel.loadPaymentReceiptHistory()
        },
        onOpenDisputes = { isTrustSafetySheetOpen = true },
        // AUDIT FIX (H3/G5): feed the drawer the real KYC state instead of the
        // "Not verified" default, so the badge can never claim a false "Verified".
        isKycVerified = myWorkerKyc?.status == "APPROVED",
        kycStatusLabel = myWorkerKyc?.status?.replace('_', ' ') ?: "Not verified",
        onOpenLinkGoogle = {
            // R06-P2-06: no client id in this build → explain, do not launch an empty flow.
            val client = com.example.util.GoogleSignInHelper.getClient(context)
            if (client == null) {
                googleLinkMessage = com.example.util.GoogleSignInHelper.NOT_CONFIGURED_MESSAGE
            } else {
                linkGoogleLauncher.launch(client.signInIntent)
            }
        },
        onOpenIdentity = {
            isIdentitySheetOpen = true
            viewModel.refreshGuarantorVerificationStatus()
        },
        // REM-145: operator destinations render only when `adminAccess` contains their server capability.
        adminAccess = adminAccess,
        adminPendingCount = adminQueue.size,
        onOpenAdminQueue = { isAdminQueueOpen = true },
        onOpenSmsOperations = { isSmsOperationsOpen = true },
        onOpenSupportTicketQueue = { isSupportTicketQueueOpen = true },
        onOpenLicenceQueue = {
            isLicenceQueueOpen = true
            viewModel.loadLicenceQueue()
        },
        licenceQueueCount = licenceQueue.rows.size,
        // REM-040: SOS desk entry, action count included so a page is visible from the drawer.
        onOpenAdminSosDesk = { isAdminSosDeskOpen = true },
        adminActiveSosCount = adminSosQueue.size,
        // Scenario 3: the incapacity desk. Counted from the SERVER queue, which is only populated once an
        // operator opens it -- so the drawer badge is a "there is a desk here", not a live emergency count.
        onOpenIncapacityDesk = {
            isIncapacityDeskOpen = true
            viewModel.loadIncapacityQueue()
        },
        incapacityOpenCount = incapacityQueue.size,
        // Scenario 8: anyone can ask whether a number is ours, signed in or not once past authentication.
        onOpenImpersonationCheck = { isImpersonationOpen = true },
        onOpenImpersonationDesk = {
            isImpersonationDeskOpen = true
            viewModel.loadImpersonationQueue()
        },
        // AUDIT-A-ARBITRATE: dispute arbitration console entry.
        onOpenAdminArbitration = { isAdminArbitrationOpen = true },
        // R10-P2-02: the safety desk.
        onOpenSafetyDesk = { isSafetyDeskOpen = true },
        onOpenSafetyIncident = { isIncidentSheetOpen = true },
        onOpenInviteFriends = {
            viewModel.loadReferrals()
            isInviteFriendsOpen = true
        },
        onOpenSafetyAppeal = { viewModel.openSafetyAppeal("") },
        onOpenAppealQueue = {
            viewModel.loadSafetyAppealQueue()
            isAppealQueueOpen = true
        },
        onOpenDataAccessQueue = {
            viewModel.loadDataAccessQueue()
            isAccessQueueOpen = true
        },
        onOpenAnnouncements = {
            viewModel.loadAnnouncements()
            viewModel.openAnnouncements()
            isAnnouncementsOpen = true
        },
        // Derived from the collected state, not stored: the badge is a view of the list, and a separate
        // counter would be a second thing that can disagree with what the sheet shows.
        unreadAnnouncements = announcements.items.count { !it.acknowledged },
        onOpenMaintenanceMode = {
            viewModel.loadMaintenanceStatus()
            isMaintenanceOpen = true
        },
        onOpenAnnouncementComposer = {
            viewModel.loadAnnouncementHistory()
            isAnnouncementComposerOpen = true
        },
        onOpenSavedWorkers = {
            viewModel.loadSavedWorkers()
            isSavedWorkersOpen = true
        },
        onOpenBugReport = {
            bugReportScreen = "tab:${activeMobileTab.id.lowercase()}"
            isBugReportOpen = true
        },
        onOpenSupportTicketCenter = { isSupportTicketCenterOpen = true },
        onSuggestImprovement = { isImprovementOpen = true },
        onOpenReportHistory = {
            // Loaded on OPEN, not on every recomposition: the list is a read of the server, and the
            // drawer can be composed while the sheet is closed.
            viewModel.loadReportHistory()
            isReportHistoryOpen = true
        },
        onOpenPrivacyPolicy = { isPrivacyPolicyOpen = true },
        onOpenDeleteAccount = {
            viewModel.resetAccountDeletionState()
            isAccountDeletionOpen = true
        }
    )

    // Local job records are not proof of payment or a reconciled escrow balance.
    EscrowWalletSheet(
        isOpen = isWalletSheetOpen,
        onDismiss = { isWalletSheetOpen = false }
    )

    // AUDIT-A-CONSOLE: first operator surface — renders the existing admin queue flow.
    // Locked by default; the backend `admin` custom claim remains the authorizer and the
    // callable returns no rows without it. Long-press-free explicit unlock lives here so a
    // field operator can enable it on a provisioned device without a client-side role flag.
    AdminVerificationQueueSheet(
        isOpen = isAdminQueueOpen,
        queue = adminQueue,
        isLoading = isAdminQueueLoading,
        isAdminUnlocked = isAdminUnlocked,
        canReviewVerification = canReviewVerification,
        canSuspendUser = canSuspendUser,
        onUnlockOperator = { viewModel.refreshAdminAccess() },
        onRefresh = { viewModel.loadAdminVerificationQueue() },
        onSubmitDecision = { userId, decision, feedback, onResult ->
            viewModel.submitAdminDecision(userId, decision, feedback, onResult)
        },
        onSetActivation = { userId, activate, reason, onResult ->
            viewModel.setWorkerActivation(userId, activate, reason, onResult)
        },
        onDismiss = { isAdminQueueOpen = false }
    )

    // GAP-010: the licence desk. Every action here goes through `reviewTradeLicence`, which enforces
    // `verification.licence` and writes a TRADE_LICENCE_DECIDE audit row; the sheet is a viewer.
    TradeLicenceQueueSheet(
        isOpen = isLicenceQueueOpen,
        rows = licenceQueue.rows,
        isLoading = licenceQueue.isLoading,
        errorMessage = licenceQueue.errorMessage,
        selected = licenceQueue.selected,
        note = licenceQueue.note,
        expiresAtInput = licenceQueue.expiresAtInput,
        isDeciding = licenceQueue.isDeciding,
        decisionMessage = licenceQueue.decisionMessage,
        onRefresh = { viewModel.loadLicenceQueue() },
        onSelect = { viewModel.selectLicenceForDecision(it) },
        onNoteChange = { viewModel.setLicenceDecisionNote(it) },
        onExpiryChange = { viewModel.setLicenceExpiryInput(it) },
        onDecide = { viewModel.decideSelectedLicence(it) },
        onDismiss = {
            viewModel.selectLicenceForDecision(null)
            isLicenceQueueOpen = false
        }
    )

    // Scenario 8: the impersonation sheet. Deliberately reachable WITHOUT an operator: a targeted person
    // needs the answer immediately, and that is the one thing this screen can give them.
    SupportImpersonationSheet(
        isOpen = isImpersonationOpen,
        onDismiss = { isImpersonationOpen = false }
    )

    // Scenario 8: the operator's impersonation queue.
    ImpersonationDeskSheet(
        isOpen = isImpersonationDeskOpen,
        rows = impersonationQueue,
        isLoading = impersonationQueueLoading,
        error = impersonationQueueError,
        onRefresh = { viewModel.loadImpersonationQueue() },
        onDismiss = { isImpersonationDeskOpen = false }
    )

    // Scenario 3: the incapacity desk, beside the SOS desk it complements.
    IncapacityDeskSheet(
        isOpen = isIncapacityDeskOpen,
        rows = incapacityQueue,
        isLoading = incapacityQueueLoading,
        error = incapacityQueueError,
        onRefresh = { viewModel.loadIncapacityQueue() },
        onDismiss = { isIncapacityDeskOpen = false }
    )

    // REM-040: the first surface on which an operator can ACKNOWLEDGE an emergency. Authorization
    // stays in the callables; this sheet only makes an authorized response possible.
    AdminSosDeskSheet(
        isOpen = isAdminSosDeskOpen,
        queue = adminSosQueue,
        isLoading = adminSosLoading,
        queueWarning = adminSosQueueWarning,
        isAdminUnlocked = isAdminUnlocked,
        accessPending = adminAccessPending,
        canReadIncidents = canReadSafetyIncidents,
        canInvestigateIncidents = canAcknowledgeIncidents,
        error = adminSosError,
        onUnlockOperator = { viewModel.refreshAdminAccess() },
        onRefresh = { viewModel.loadAdminSosQueue() },
        onAcknowledge = { incidentId, onResult ->
            viewModel.acknowledgeSosIncident(incidentId, onResult)
        },
        onResolve = { incidentId, onResult ->
            viewModel.resolveSosIncident(incidentId, onResult)
        },
        onDismiss = { isAdminSosDeskOpen = false }
    )

    // AUDIT-A-ARBITRATE: admin dispute arbitration console.
    AdminDisputeArbitrationSheet(
        isOpen = isAdminArbitrationOpen,
        disputes = adminDisputeQueue,
        isLoading = isAdminDisputeLoading,
        arbitrationResult = arbitrationResult,
        selectedDispute = selectedArbitrationDispute,
        onRefresh = { purpose, reference -> viewModel.loadDisputesQueue(purpose, reference = reference) },
        // GAP-006: `dispute.read` to open the file, `dispute.decide` to resolve it. The sheet had no gate
        // at all before this, so a support officer was offered a decision form the server refuses.
        canReadDisputes = canReadDisputes,
        canDecideDisputes = canDecideDisputes,
        actorUid = viewerUid,
        errorMessage = adminDisputeError,
        onSelectDispute = { viewModel.selectDispute(it) },
        onClearSelection = { viewModel.clearSelectedDispute() },
        onSubmitResolution = { disputeId: String,
            resolution: String,
            resolutionType: String?,
            resolutionAmount: Double?,
            adminNotes: String?,
            status: String? ->
            viewModel.submitDisputeResolution(
                disputeId = disputeId,
                resolution = resolution,
                resolutionType = resolutionType,
                resolutionAmount = resolutionAmount,
                adminNotes = adminNotes,
                status = status,
                onResult = { result ->
                    when (result) {
                        is SkillsExchangeViewModel.ArbitrationResult.Success -> { /* success already reflected in UI state */ }
                        is SkillsExchangeViewModel.ArbitrationResult.Error -> {
                            // Error already surfaced via arbitrationResult state
                        }
                        is SkillsExchangeViewModel.ArbitrationResult.NotAuthenticated -> {
                            // Should not happen — callable handles auth server-side
                        }
                        is SkillsExchangeViewModel.ArbitrationResult.NotAuthorized -> {
                            // Should not happen — callable handles authorization server-side
                        }
                    }
                }
            )
        },
        onDecideAppeal = { disputeId, outcome ->
            viewModel.submitDisputeAppealDecision(disputeId, outcome) { /* state is rendered inline */ }
        },
        onDismiss = { isAdminArbitrationOpen = false }
    )

    // REG-003 / REG-004: profile photo upload & backup contact management.
    ProfileSettingsSheet(
        isOpen = isProfileSettingsSheetOpen,
        userProfile = currentUserProfile,
        viewModel = viewModel,
        onDismiss = { isProfileSettingsSheetOpen = false }
    )

    // AUDIT FIX (M1): Job History & Material Receipts — completed contracts and receipts.
    JobHistorySheet(
        isOpen = isJobHistorySheetOpen,
        jobs = jobs,
        receipts = paymentReceiptHistoryState.receipts,
        isLoadingReceipts = paymentReceiptHistoryState.isLoading,
        isLoadingMoreReceipts = paymentReceiptHistoryState.isLoadingMore,
        hasMoreReceipts = paymentReceiptHistoryState.hasMore,
        receiptHistoryErrorCode = paymentReceiptHistoryState.errorCode,
        receiptDetail = paymentReceiptDetailState.receipt,
        receiptDetailId = paymentReceiptDetailState.receiptId,
        isLoadingReceiptDetail = paymentReceiptDetailState.isLoading,
        receiptDetailErrorCode = paymentReceiptDetailState.errorCode,
        onRefreshReceipts = viewModel::loadPaymentReceiptHistory,
        onLoadMoreReceipts = viewModel::loadMorePaymentReceipts,
        onOpenReceipt = viewModel::loadPaymentReceiptDetail,
        onCloseReceipt = viewModel::clearPaymentReceiptDetail,
        onDismiss = {
            isJobHistorySheetOpen = false
            viewModel.clearPaymentReceiptDetail()
        }
    )

    // AUDIT FIX (H7): Trust, Safety & Emergency SOS — real SOS flags and dispute records.
    TrustSafetySheet(
        isOpen = isTrustSafetySheetOpen,
        jobs = jobs,
        isAuthenticated = isAuthenticated,
        accountUid = viewerUid,
        discoveryState = disputeDiscoveryState,
        appealStates = disputeAppealStates,
        onRefreshDisputes = viewModel::refreshMyDisputes,
        onLoadMoreDisputes = viewModel::loadMoreMyDisputes,
        onTriggerAuth = { viewModel.triggerAuthFlow("Sign in to securely view your dispute cases and appeal status") },
        onRefreshAppeal = viewModel::loadDisputeAppealStatus,
        onSubmitAppeal = viewModel::submitDisputeAppeal,
        onDismiss = { isTrustSafetySheetOpen = false }
    )

    // AUDIT FIX (H3): National ID & Verification — real KYC state, no unconditional "Verified".
    // REG-002: the ID-document picker. One photo per submission is enough to file; the review team
    // can request more. The URI is uploaded then submitted by the view model, so a path in the
    // document always has bytes behind it.
    val kycSubmissionState by viewModel.kycSubmissionState.collectAsStateWithLifecycle()
    val tradeLicenceState by viewModel.tradeLicenceState.collectAsStateWithLifecycle()
    // GAP-008: carried from the sheet's date-of-birth field to the picker callback, which fires
    // after the sheet lambda has returned. Empty/false until the worker supplies them, and the
    // server refuses an approval without them.
    var pendingKycDateOfBirth by androidx.compose.runtime.remember {
        androidx.compose.runtime.mutableStateOf("")
    }
    var pendingKycAdultConfirmed by androidx.compose.runtime.remember {
        androidx.compose.runtime.mutableStateOf(false)
    }
    val kycPhotoPicker = androidx.activity.compose.rememberLauncherForActivityResult(
        contract = androidx.activity.result.contract.ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null) {
            viewModel.submitKycDocuments(listOf(uri), pendingKycDateOfBirth, pendingKycAdultConfirmed)
        }
    }
    IdentityVerificationSheet(
        isOpen = isIdentitySheetOpen,
        userProfile = currentUserProfile,
        workerKyc = myWorkerKyc,
        onManageGuarantors = {
            viewModel.openGuarantorVerification(myWorkerKyc?.groupPhotoStoragePath.orEmpty())
        },
        onSubmitDocuments = { dateOfBirth, adultConfirmed ->
            // GAP-008: the sheet collects these before the picker opens, and they travel to the
            // server with the submission. They are held in a local here because the picker callback
            // fires later, after this lambda has returned.
            pendingKycDateOfBirth = dateOfBirth
            pendingKycAdultConfirmed = adultConfirmed
            viewModel.resetKycSubmissionState()
            kycPhotoPicker.launch("image/*")
        },
        isSubmittingDocuments = kycSubmissionState is KycSubmissionUiState.Submitting,
        submissionMessage = when (val s = kycSubmissionState) {
            is KycSubmissionUiState.Submitted -> stringResource(R.string.kyc_submission_ok)
            is KycSubmissionUiState.Failed -> s.message
            else -> null
        },
        submissionIsError = kycSubmissionState is KycSubmissionUiState.Failed,
        onDismissSubmissionMessage = { viewModel.resetKycSubmissionState() },
        // GAP-010: the licence half of the same screen. Its own state, its own message, because a
        // licence refusal must not render under the identity documents (or the reverse).
        onSubmitLicence = { trade, reference -> viewModel.submitTradeLicence(trade, reference) },
        isSubmittingLicence = tradeLicenceState is TradeLicenceUiState.Submitting,
        licenceMessage = when (val l = tradeLicenceState) {
            is TradeLicenceUiState.Submitted -> l.message
            is TradeLicenceUiState.Failed -> l.message
            else -> null
        },
        licenceIsError = tradeLicenceState is TradeLicenceUiState.Failed,
        onDismissLicenceMessage = { viewModel.resetTradeLicenceState() },
        onDismiss = { isIdentitySheetOpen = false }
    )

    // REG-002: two guarantors + group photograph, filed for admin review.
    if (viewModel.guarantorVerificationOpen) {
        GuarantorVerificationSheet(
            workerId = currentUserProfile?.id.orEmpty(),
            initialGuarantors = viewModel.guarantorDrafts,
            initialGroupPhotoSource = viewModel.guarantorGroupPhotoSource,
            isSubmitting = viewModel.guarantorSubmissionPending,
            submissionError = viewModel.guarantorSubmissionError,
            submissionMessage = viewModel.guarantorSubmissionMessage,
            onChange = viewModel::onGuarantorDraftsChanged,
            onSaveDraft = viewModel::saveGuarantorDraft,
            onSubmit = viewModel::submitGuarantorVerification,
            onDismiss = viewModel::closeGuarantorVerification
        )
    }

    // Critical Production Dialogs & Sheets
    PermissionRationaleDialog(
        isOpen = isPermissionRationaleOpen,
        onDismiss = { isPermissionRationaleOpen = false },
        onPermissionGranted = { viewModel.refreshPushRegistration() }
    )

    // T43: Report a Bug. The backend (submitBugReport + triageBugReports + the diagnostics allowlist and
    // secret redaction in bugReporting.ts) has been complete for several rounds; this is the first caller.
    BugReportSheet(
        isOpen = isBugReportOpen,
        onDismiss = { isBugReportOpen = false },
        currentScreen = bugReportScreen,
        onSubmit = { category, title, description, screen ->
            viewModel.submitBugReport(category, title, description, screen)
        }
    )

    // REM-132: ordinary account questions go through a private owner-only conversation, not the defect queue.
    SupportTicketCenterSheet(
        isOpen = isSupportTicketCenterOpen,
        sessionKey = viewerUid,
        onDismiss = { isSupportTicketCenterOpen = false },
        loadTickets = { viewModel.getMySupportTickets() },
        loadThread = { reference -> viewModel.getMySupportTicket(reference) },
        createTicket = { requestId, subject, description ->
            viewModel.createSupportTicket(requestId, subject, description)
        },
        replyToTicket = { reference, requestId, message ->
            viewModel.replyToSupportTicket(reference, requestId, message)
        },
    )

    AdminSupportTicketSheet(
        isOpen = isSupportTicketQueueOpen,
        canManageSupportTickets = canManageSupportTickets,
        onDismiss = { isSupportTicketQueueOpen = false },
        loadQueue = { viewModel.getSupportTicketQueue() },
        loadThread = { reference -> viewModel.getSupportTicketDetails(reference) },
        updateTicket = { reference, requestId, action, status, message ->
            viewModel.updateSupportTicket(reference, requestId, action, status, message)
        },
    )

    // GAP-007 AC4: "my reports". Beside the bug sheet because both answer "what did I tell the
    // platform, and did anyone act on it" -- the difference is that this one is about ABUSE, and it
    // is the only place a person can see the fate of a report they filed.
    val reportHistoryRows by viewModel.reportHistory.collectAsStateWithLifecycle()
    val reportHistoryLoading by viewModel.reportHistoryLoading.collectAsStateWithLifecycle()
    val reportHistoryMessage by viewModel.reportHistoryMessage.collectAsStateWithLifecycle()
    ReportHistorySheet(
        isOpen = isReportHistoryOpen,
        items = reportHistoryRows,
        isLoading = reportHistoryLoading,
        message = reportHistoryMessage,
        // Signed-out users are sent to auth by the drawer item, but the sheet can still be reached
        // mid-sign-out; the empty state must say WHICH empty this is.
        isSignedIn = viewModel.firebaseUser.collectAsStateWithLifecycle().value != null,
        onRefresh = { viewModel.loadReportHistory() },
        onDismissMessage = { viewModel.clearReportHistoryMessage() },
        onDismiss = { isReportHistoryOpen = false }
    )

    // Scenario 3: worker incapacitation. Placed beside the bug sheet because both are "something is wrong
    // right now" doors; the backend for this one (reportWorkerIncapacity + the escrow freeze) is new.
    incapacityJob?.let { job ->
        // Same source as the job-card role check above, read once so the two cannot drift.
        val myUid = viewerUid
        WorkerIncapacitySheet(
            isOpen = true,
            jobId = job.id,
            // Only changes the wording. The worker gets a line that says their pay is not lost, which is the
            // question a worker in this position actually has and the one the resident does not need.
            viewerIsWorker = job.assignedProviderUid != null && job.assignedProviderUid == myUid,
            existingReportId = null, // the local job row carries no report id yet; the reload path is driven by the caller when it does
            onDismiss = { incapacityJob = null },
            onFiled = { },
            onWithdrawn = { }
        )
    }

    // Requirement 38: invite foundation.
    val referralCode by viewModel.referralCode.collectAsStateWithLifecycle()
    val referralSummary by viewModel.referralSummary.collectAsStateWithLifecycle()
    val referralMessage by viewModel.referralMessage.collectAsStateWithLifecycle()
    val referralLoading by viewModel.referralLoading.collectAsStateWithLifecycle()
    InviteFriendsSheet(
        isOpen = isInviteFriendsOpen,
        onDismiss = { isInviteFriendsOpen = false },
        referralCode = referralCode,
        summary = referralSummary,
        isLoading = referralLoading,
        message = referralMessage,
        onAcceptCode = { code -> viewModel.acceptReferral(code) },
        onReload = { viewModel.loadReferrals() }
    )

    // Requirement 37: saved workers. Loaded when opened rather than kept live, so a stale list cannot
    // outlive the account it belonged to.
    val savedWorkers by viewModel.savedWorkers.collectAsStateWithLifecycle()
    val savedWorkersLoading by viewModel.savedWorkersLoading.collectAsStateWithLifecycle()
    val savedWorkersMessage by viewModel.savedWorkersMessage.collectAsStateWithLifecycle()
    SavedWorkersSheet(
        isOpen = isSavedWorkersOpen,
        onDismiss = { isSavedWorkersOpen = false },
        workers = savedWorkers,
        isLoading = savedWorkersLoading,
        message = savedWorkersMessage,
        onUnsave = { providerId -> viewModel.toggleSavedWorker(providerId, save = false) },
        onFindWorkers = {
            isSavedWorkersOpen = false
            viewModel.setMobileTab(MobileTab.Providers)
        }
    )

    // T44: Suggest an Improvement. Deliberately a separate door from the bug sheet: a suggestion has no
    // "what broke", no diagnostics and no SLA, and pretending otherwise buries it in a defect queue.
    ImprovementSuggestionSheet(
        isOpen = isImprovementOpen,
        onDismiss = { isImprovementOpen = false },
        currentScreen = bugReportScreen,
        onSubmit = { title, description, area, screen ->
            viewModel.submitSuggestion(title, description, area, screen)
        }
    )

    // R09: the privacy sheet records consent, offers the export and records withdrawal — it is no
    // longer a sheet that ends in a dismissal.
    val privacyConsentState by viewModel.privacyConsentState.collectAsStateWithLifecycle()
    val privacyConsentMessage by viewModel.privacyConsentMessage.collectAsStateWithLifecycle()
    // Requirement 50: no payload is collected and nothing is shared. Asking produces a REQUEST; the copy
    // comes through support once identity is confirmed, which is why there is no JSON state to observe.
    val dataAccessState by viewModel.dataAccessState.collectAsStateWithLifecycle()
    val dataAccessMessage by viewModel.dataAccessMessage.collectAsStateWithLifecycle()
    val dataAccessRequestId by viewModel.dataAccessRequestId.collectAsStateWithLifecycle()
    PrivacyAndTermsSheet(
        isOpen = isPrivacyPolicyOpen,
        consentState = privacyConsentState,
        consentMessage = privacyConsentMessage,
        accessState = dataAccessState,
        accessMessage = dataAccessMessage,
        accessRequestId = dataAccessRequestId,
        policyVersion = viewModel.privacyPolicyVersion,
        onAccept = viewModel::acceptPrivacyPolicy,
        onWithdraw = viewModel::withdrawConsent,
        onStopMarketing = viewModel::withdrawOptionalConsent,
        onRequestDataAccess = { viewModel.requestDataAccess() },
        onDismiss = {
            isPrivacyPolicyOpen = false
            viewModel.resetPrivacyConsentState()
            viewModel.resetDataAccessState()
        }
    )

    // R06-P2-01: the dialog is driven by the deletion state, so it cannot report success (or close)
    // before the server has confirmed that every record and photo is gone.
    val deletionStep by viewModel.accountDeletionStep.collectAsStateWithLifecycle()
    val deletionMessage by viewModel.accountDeletionMessage.collectAsStateWithLifecycle()
    val deletionCodeSent by viewModel.accountDeletionCodeSent.collectAsStateWithLifecycle()
    val accountPhone by viewModel.currentUserPhone.collectAsStateWithLifecycle()
    AccountDeletionDialog(
        isOpen = isAccountDeletionOpen,
        step = deletionStep,
        message = deletionMessage,
        codeSent = deletionCodeSent,
        accountPhone = accountPhone,
        onDismiss = {
            if (deletionStep != DeletionStep.PURGING) {
                isAccountDeletionOpen = false
                viewModel.resetAccountDeletionState()
            }
        },
        onConfirmDeleteAccount = {
            // R06-P2-01: no more `onDismiss()` here. The dialog stays and shows what happened.
            viewModel.permanentlyDeleteUserAccountAndData()
        },
        onReauthWithGoogle = { idToken -> viewModel.reauthenticateForAccountDeletionWithGoogle(idToken) },
        onStartPhoneReauth = { phone -> viewModel.startAccountDeletionPhoneReauth(phone) },
        onConfirmPhoneReauth = { code -> viewModel.confirmAccountDeletionPhoneReauth(code) },
        onReset = { viewModel.resetAccountDeletionState() }
    )

    // R06-P2-03: the link outcome is always shown — a collision is never reported as success.
    if (googleLinkMessage != null) {
        AlertDialog(
            onDismissRequest = { googleLinkMessage = null },
            title = { Text(stringResource(R.string.mainscreen_google_sign_in), fontWeight = FontWeight.Bold) },
            text = { Text(googleLinkMessage!!, fontSize = 13.sp) },
            confirmButton = {
                TextButton(onClick = { googleLinkMessage = null }) { Text("OK") }
            }
        )
    }

    // REM-027: a cancellation always ends in a sentence. The server knows whether money is owed and
    // whether an operator still has to release it; the screen must not imply either.
    if (cancellationMessage != null) {
        AlertDialog(
            onDismissRequest = {
                viewModel.clearCancellationMessage()
                viewModel.clearPendingRefundStatus()
            },
            title = { Text(stringResource(R.string.cancel_job_dialog_title), fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    Text(cancellationMessage!!, fontSize = 13.sp)
                    // The read-only answer is not provider confirmation. A lookup failure is
                    // described in the cancellation message instead of being treated as no refund.
                    val refund = pendingRefundStatus
                    if (refund != null) {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = stringResource(R.string.cancel_job_refund_status, refund.message),
                            fontSize = 12.sp
                        )
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    viewModel.clearCancellationMessage()
                    viewModel.clearPendingRefundStatus()
                }) {
                    Text(stringResource(R.string.cancel_job_dialog_ok))
                }
            }
        )
    }

    if (isAuthModalOpen) {
        val authState by viewModel.authState.collectAsStateWithLifecycle()
        val authError by viewModel.authError.collectAsStateWithLifecycle()
        val phoneError by viewModel.phoneError.collectAsStateWithLifecycle()
        val otpError by viewModel.otpError.collectAsStateWithLifecycle()
        AuthModal(
            pendingActionReason = authPendingAction,
            initialDistrict = filterState.district,
            onLoginSuccess = { phone, name, district ->
                viewModel.loginUser(
                    phone = phone,
                    fullName = name,
                    district = district,
                    initialRole = if (userRoleMode == "Offer Skills") "WORKER" else "CLIENT"
                )
            },
            onDismiss = { viewModel.closeAuthModal() },
            onSendOtp = { phone, callback -> viewModel.sendOtp(phone) { success, error -> callback(success, error) } },
            onVerifyOtp = { otp, callback -> viewModel.verifyOtp(otp) { success, error -> callback(success, error) } },
            onGoogleSignIn = { token, onComplete ->
                viewModel.loginWithGoogle(
                    idToken = token,
                    initialRole = if (userRoleMode == "Offer Skills") "WORKER" else "CLIENT",
                    onComplete = onComplete
                )
            },
            isSendingOtp = authState is SkillsExchangeViewModel.AuthState.SendingOtp,
            isVerifyingOtp = authState is SkillsExchangeViewModel.AuthState.VerifyingOtp,
            authError = authError,
            phoneError = phoneError,
            otpError = otpError,
            onRetry = { viewModel.retryAuth() }
        )
    }
}

@Composable
fun ProviderListContent(
    providers: List<ServiceProviderEntity>,
    onViewProfile: (ServiceProviderEntity) -> Unit,
    onQuickRequest: (ServiceProviderEntity) -> Unit,
    isAuthenticated: Boolean = false,
    onTriggerAuth: (String) -> Unit = {},
    /** Real reputation per worker uid, from `worker_stats`; absent = not loaded, null = no reviews. */
    workerStats: Map<String, FirebaseService.WorkerStats?> = emptyMap(),
    /** Asked once per card; the caller decides whether it is already loaded. */
    onLoadWorkerStats: (String) -> Unit = {},
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 10.dp, vertical = 6.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = stringResource(R.string.mainscreen_nearby_verified_specialists_providers_size),
                fontSize = 10.5.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 0.5.sp,
                color = Slate500
            )
        }

        if (providers.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(
                        imageVector = Icons.Default.SearchOff,
                        contentDescription = "No providers",
                        tint = Slate400,
                        modifier = Modifier.size(32.dp)
                    )
                    Text(
                        text = stringResource(R.string.mainscreen_no_verified_providers_match_current_filters),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Slate600,
                        modifier = Modifier.padding(top = 6.dp)
                    )
                }
            }
        } else {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                contentPadding = PaddingValues(bottom = 90.dp)
            ) {
                items(providers, key = { it.id }) { provider ->
                    // Request the real aggregate when the card appears. Doing it here rather than at
                    // feed load keeps the read to what the user actually scrolled to, and the view
                    // model deduplicates so a scroll back does not re-read.
                    LaunchedEffect(provider.id) { onLoadWorkerStats(provider.id) }
                    ProviderCard(
                        provider = provider,
                        onViewProfile = { onViewProfile(provider) },
                        onQuickRequest = { onQuickRequest(provider) },
                        isAuthenticated = isAuthenticated,
                        onTriggerAuth = onTriggerAuth,
                        workerStats = workerStats[provider.id]
                    )
                }
            }
        }
    }
}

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
import com.example.data.remote.WorkerPerformanceCardState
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
    val publicProviderDirectory by viewModel.publicProviderDirectoryState.collectAsStateWithLifecycle()
    val livePublicProviderEntries = (publicProviderDirectory as? com.example.data.remote.PublicProviderDirectoryState.Loaded)?.entries.orEmpty()
    val publicDirectoryEntriesForMap = remember(livePublicProviderEntries, filterState.category) {
        livePublicProviderEntries.filter { entry ->
            filterState.category.isNullOrBlank() || entry.category.value?.equals(filterState.category, ignoreCase = true) == true
        }
    }
    val publicProviderProfile by viewModel.publicProviderProfileState.collectAsStateWithLifecycle()
    val myPublicProviderProfile by viewModel.myPublicProviderProfileState.collectAsStateWithLifecycle()
    val publicProviderPhotoUpload by viewModel.publicProviderPhotoUploadState.collectAsStateWithLifecycle()
    val publicProviderInbox by viewModel.publicProviderInboxState.collectAsStateWithLifecycle()
    val publicProviderRequestAction by viewModel.publicProviderRequestActionState.collectAsStateWithLifecycle()
    val publicProviderContactAction by viewModel.publicProviderContactActionState.collectAsStateWithLifecycle()
    val publicProviderContactThread by viewModel.publicProviderContactThreadState.collectAsStateWithLifecycle()
    val discoveryFilter by viewModel.discoveryFilter.collectAsStateWithLifecycle()
    val filteredProviders = remember(providers, discoveryFilter) {
        com.example.data.WorkerFilter.apply(providers, discoveryFilter)
    }
    val emptyProviderExplanation = remember(providers, discoveryFilter) {
        com.example.data.WorkerFilter.explainEmpty(providers, discoveryFilter)
    }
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
    var selectedPublicProviderUid by remember { mutableStateOf<String?>(null) }
    var publicProviderRequestTarget by remember { mutableStateOf<com.example.data.remote.PublicProviderDirectoryEntry?>(null) }
    var publicProviderMessageTarget by remember { mutableStateOf<Pair<String, String>?>(null) }
    var publicProviderRequestMessageTarget by remember { mutableStateOf<com.example.data.remote.PublicProviderServiceRequest?>(null) }
    var isPublicProviderInboxOpen by remember { mutableStateOf(false) }
    var isPublicProviderEditorOpen by remember { mutableStateOf(false) }
    var publicRequestPrefill by remember { mutableStateOf<Pair<String, String>?>(null) }
    var publicRequestContextName by remember { mutableStateOf<String?>(null) }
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
    val isWidePublicDirectoryLayout = androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp >= 600
    val isPublicDirectoryPaneVisible = activeMobileTab == MobileTab.Providers ||
        (isWidePublicDirectoryLayout && activeMobileTab == MobileTab.Map)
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
    LaunchedEffect(isQuickRequestOpen) {
        if (!isQuickRequestOpen) {
            publicRequestPrefill = null
            publicRequestContextName = null
        }
    }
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
    LaunchedEffect(isAuthenticated) {
        if (!isAuthenticated) {
            if (selectedPublicProviderUid != null) {
                selectedPublicProviderUid = null
                viewModel.closePublicProviderProfile()
                viewModel.resetReviewReportState()
            }
            if (isPublicProviderEditorOpen) {
                isPublicProviderEditorOpen = false
                viewModel.resetMyPublicProviderProfileState()
            }
        }
    }
    LaunchedEffect(viewerUid) {
        if (isPublicProviderEditorOpen) {
            isPublicProviderEditorOpen = false
            viewModel.resetMyPublicProviderProfileState()
        }
    }
    LaunchedEffect(isPublicProviderInboxOpen, viewerUid, isAuthenticated) {
        if (isPublicProviderInboxOpen) viewModel.loadPublicProviderInbox()
    }
    LaunchedEffect(selectedPublicProviderUid, viewerUid, isAuthenticated) {
        val providerUid = selectedPublicProviderUid ?: return@LaunchedEffect
        if (!isAuthenticated || viewerUid.isNullOrBlank()) return@LaunchedEffect
        viewModel.loadPublicProviderProfile(providerUid)
    }
    LaunchedEffect(selectedPublicProviderUid, viewerUid, isAuthenticated) {
        val providerUid = selectedPublicProviderUid ?: return@LaunchedEffect
        if (!isAuthenticated || viewerUid.isNullOrBlank()) return@LaunchedEffect
        while (true) {
            kotlinx.coroutines.delay(60_000)
            if (viewModel.publicProviderProfileState.value !is com.example.data.remote.PublicProviderProfileState.Refreshing) {
                viewModel.loadPublicProviderProfile(providerUid)
            }
        }
    }
    LaunchedEffect(isPublicDirectoryPaneVisible, viewerUid, isAuthenticated, gpsState.locationFixElapsedRealtimeMillis) {
        if (isPublicDirectoryPaneVisible && isAuthenticated) {
            viewModel.refreshPublicProviderDirectory()
        }
    }
    // Directory facts are snapshots. Refresh while the directory pane is visible so availability and
    // the caller-specific distance do not remain labelled current indefinitely.
    LaunchedEffect(isPublicDirectoryPaneVisible, viewerUid, isAuthenticated) {
        if (!isPublicDirectoryPaneVisible || !isAuthenticated) return@LaunchedEffect
        while (true) {
            kotlinx.coroutines.delay(60_000)
            val directoryState = viewModel.publicProviderDirectoryState.value
            val shouldRefresh = when (directoryState) {
                is com.example.data.remote.PublicProviderDirectoryState.Loaded -> !directoryState.isRefreshing
                is com.example.data.remote.PublicProviderDirectoryState.Unavailable -> true
                else -> false
            }
            if (shouldRefresh) {
                viewModel.refreshPublicProviderDirectory()
            }
        }
    }
    // Search is a separate entry point; revalidate on each open rather than treating a loaded page as fresh.
    LaunchedEffect(isSearchModalOpen, viewerUid, isAuthenticated) {
        if (isSearchModalOpen && isAuthenticated) {
            viewModel.refreshPublicProviderDirectory()
        }
    }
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
                    accuracy = locResult.accuracy,
                    fixElapsedRealtimeNanos = locResult.fixElapsedRealtimeNanos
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
    // GAP-007 AC4: the user's own report history. Its own flag rather than a mode of the bug-report
    // sheet: they answer different questions ("what did I report?" vs "something broke").
    var isReportHistoryOpen by remember { mutableStateOf(false) }
    var isImprovementOpen by remember { mutableStateOf(false) }
    var isSavedWorkersOpen by remember { mutableStateOf(false) }
    // Scenario 3: the job whose worker cannot continue, or null when the sheet is closed. Holding the JOB
    // rather than a boolean is what lets the sheet pass a real jobId to the server -- a sheet opened without
    // one would submit against nothing.
    var incapacityJob by remember { mutableStateOf<JobPostEntity?>(null) }
    // Scenario 8: the "was that really you?" screen. Reachable from Help and Support, and from the report
    // button on a channel a person is already looking at.
    var isImpersonationOpen by remember { mutableStateOf(false) }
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
    // The announcement reader and service-status view are customer features; publishing and maintenance
    // controls are not part of the native app.
    var isAnnouncementsOpen by remember { mutableStateOf(false) }
    val announcements by viewModel.announcements.collectAsStateWithLifecycle()
    var isMaintenanceStatusOpen by remember { mutableStateOf(false) }
    val maintenanceStatus by viewModel.maintenance.collectAsStateWithLifecycle()

    val workerPerformanceCards by viewModel.workerPerformance.collectAsStateWithLifecycle()
    val reportState by viewModel.reportState.collectAsStateWithLifecycle()
    // INCIDENT-01: report that someone is unsafe. Kept separate from the report-a-user dialog above,
    // because the two calls have different consequences on the server. This general-purpose sheet sends
    // no job or subject, so it only queues the incident (and pages on CRITICAL); a job-linked report may
    // freeze a verified counterpart; a report-a-user complaint is only queued for an operator.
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
        restrictions = safetyAppeal.restrictions,
        isLoadingRestrictions = safetyAppeal.isLoadingRestrictions,
        restrictionsErrorMessage = safetyAppeal.restrictionsErrorMessage,
        isSending = safetyAppeal.isSending,
        filedMessage = safetyAppeal.filedMessage,
        errorMessage = safetyAppeal.errorMessage,
        onRefreshRestrictions = { viewModel.loadMySafetyRestrictions() },
        onUseRestriction = { viewModel.setSafetyAppealReference(it) },
        onReferenceChange = { viewModel.setSafetyAppealReference(it) },
        onStatementChange = { viewModel.setSafetyAppealStatement(it) },
        onSubmit = { viewModel.submitSafetyAppeal() },
        onDismiss = { viewModel.closeSafetyAppeal() }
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

    MaintenanceStatusSheet(
        isOpen = isMaintenanceStatusOpen,
        state = maintenanceStatus,
        onRefresh = { viewModel.loadMaintenanceStatus() },
        onDismiss = { isMaintenanceStatusOpen = false }
    )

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
                onDismiss = { viewModel.setFilterDrawerOpen(false) }
            )
            FilterBar(
                selectedCategory = filterState.category,
                onCategorySelect = { viewModel.setCategory(it) },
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
                                    PublicProviderDirectoryScreen(
                                        state = publicProviderDirectory,
                                        selectedCategory = filterState.category,
                                        isAuthenticated = isAuthenticated,
                                        canEditOwnProfile = isAuthenticated && userRoleMode == "Offer Skills",
                                        onSignIn = { viewModel.triggerAuthFlow("browse_public_provider_directory") },
                                        onRefresh = {
                                            viewModel.refreshPublicProviderDirectory()
                                        },
                                        onLoadMore = viewModel::loadMorePublicProviders,
                                        onOpenProfile = { entry ->
                                            viewModel.selectProvider(null)
                                            selectedPublicProviderUid = entry.uid
                                        },
                                        onEditOwnProfile = {
                                            isPublicProviderEditorOpen = true
                                            viewModel.loadMyPublicProviderProfile()
                                        },
                                        onOpenInbox = {
                                            isPublicProviderInboxOpen = true
                                        },
                                        modifier = Modifier.fillMaxSize()
                                    )
                                }
                            }
                        }

                        VerticalDivider(thickness = 1.dp, color = Slate300)

                        // MAP-001/REM-003: typed set, not `== "List" || == "Map"`.
                        if (activeMobileTab in MAP_TABS) {
                            InteractiveMapView(
                                providers = filteredProviders,
                                selectedProvider = selectedProvider,
                                onSelectProvider = { viewModel.selectProvider(it) },
                                publicProviders = publicDirectoryEntriesForMap,
                                selectedPublicProviderUid = selectedPublicProviderUid,
                                onSelectPublicProvider = { uid ->
                                    viewModel.selectProvider(null)
                                    selectedPublicProviderUid = uid
                                },
                                workerPerformance = workerPerformanceCards,
                                onLoadWorkerPerformance = { viewModel.loadWorkerPerformance(it) },
                                onRetryWorkerPerformance = { viewModel.retryWorkerPerformance(it) },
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
                                providers = filteredProviders,
                                selectedProvider = selectedProvider,
                                onSelectProvider = { viewModel.selectProvider(it) },
                                publicProviders = publicDirectoryEntriesForMap,
                                selectedPublicProviderUid = selectedPublicProviderUid,
                                onSelectPublicProvider = { uid ->
                                    viewModel.selectProvider(null)
                                    selectedPublicProviderUid = uid
                                },
                                workerPerformance = workerPerformanceCards,
                                onLoadWorkerPerformance = { viewModel.loadWorkerPerformance(it) },
                                onRetryWorkerPerformance = { viewModel.retryWorkerPerformance(it) },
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
                            PublicProviderDirectoryScreen(
                                state = publicProviderDirectory,
                                selectedCategory = filterState.category,
                                isAuthenticated = isAuthenticated,
                                canEditOwnProfile = isAuthenticated && userRoleMode == "Offer Skills",
                                onSignIn = { viewModel.triggerAuthFlow("browse_public_provider_directory") },
                                onRefresh = {
                                    viewModel.refreshPublicProviderDirectory()
                                },
                                onLoadMore = viewModel::loadMorePublicProviders,
                                onOpenProfile = { entry ->
                                    viewModel.selectProvider(null)
                                    selectedPublicProviderUid = entry.uid
                                },
                                onEditOwnProfile = {
                                    isPublicProviderEditorOpen = true
                                    viewModel.loadMyPublicProviderProfile()
                                },
                                onOpenInbox = {
                                    isPublicProviderInboxOpen = true
                                },
                                modifier = Modifier.fillMaxSize()
                            )
                        }
                    }
                }
            }
        }
    }

    // Public directory profiles are server-projected full-screen destinations. Never fall back to the
    // Room entity or its account avatar/coordinates when the callable is unavailable.
    if (selectedPublicProviderUid != null) {
        val reviewReportState by viewModel.reviewReportState.collectAsStateWithLifecycle()
        val reviewResponseState by viewModel.reviewResponseState.collectAsStateWithLifecycle()
        val publicProfileProvider = when (val profileState = publicProviderProfile) {
            is com.example.data.remote.PublicProviderProfileState.Loaded -> profileState.profile.provider
            is com.example.data.remote.PublicProviderProfileState.Refreshing -> profileState.profile.provider
            else -> null
        }
        PublicProviderProfileDialog(
            state = publicProviderProfile,
            canMessage = isAuthenticated && selectedPublicProviderUid != viewerUid,
            isOwnProfile = selectedPublicProviderUid == viewerUid,
            reviewReportMessage = when (val report = reviewReportState) {
                is com.example.ui.viewmodel.ReviewReportUiState.Filed -> report.message
                is com.example.ui.viewmodel.ReviewReportUiState.Failed -> report.message
                else -> null
            },
            reviewReportIsError = reviewReportState is com.example.ui.viewmodel.ReviewReportUiState.Failed,
            reviewReportIsSubmitting = reviewReportState is com.example.ui.viewmodel.ReviewReportUiState.Filing,
            reviewResponseMessage = when (val response = reviewResponseState) {
                is com.example.ui.viewmodel.ReviewResponseUiState.Responded -> response.message
                is com.example.ui.viewmodel.ReviewResponseUiState.Failed -> response.message
                else -> null
            },
            reviewResponseIsError = reviewResponseState is com.example.ui.viewmodel.ReviewResponseUiState.Failed,
            reviewResponseIsSubmitting = reviewResponseState is com.example.ui.viewmodel.ReviewResponseUiState.Responding,
            onDismiss = {
                selectedPublicProviderUid = null
                viewModel.closePublicProviderProfile()
                viewModel.resetReviewReportState()
                viewModel.resetReviewResponseState()
            },
            onReportReview = viewModel::reportReviewForModeration,
            onDismissReviewReport = viewModel::resetReviewReportState,
            onRespondToReview = viewModel::respondToReview,
            onDismissReviewResponse = {
                viewModel.resetReviewResponseState()
                // GAP-013: reload so a just-posted response appears under its review; a failed
                // attempt also reloads harmlessly (the server state is unchanged).
                selectedPublicProviderUid?.let(viewModel::loadPublicProviderProfile)
            },
            onRetry = {
                selectedPublicProviderUid?.let(viewModel::loadPublicProviderProfile)
            },
            onRequestService = { provider ->
                viewModel.resetPublicProviderRequestActionState()
                publicProviderRequestTarget = provider
            },
            onMessage = {
                publicProfileProvider?.let { provider ->
                    viewModel.resetPublicProviderContactActionState()
                    publicProviderMessageTarget = provider.uid to (provider.displayName.value ?: provider.uid)
                }
            }
        )
    }

    publicProviderRequestTarget?.let { provider ->
        PublicProviderServiceRequestDialog(
            provider = provider,
            actionState = publicProviderRequestAction,
            onSubmit = { serviceId, message ->
                viewModel.submitPublicProviderServiceRequest(provider.uid, serviceId, message)
            },
            onDismiss = {
                publicProviderRequestTarget = null
                viewModel.resetPublicProviderRequestActionState()
            }
        )
    }

    if (publicProviderMessageTarget != null || publicProviderRequestMessageTarget != null) {
        val requestTarget = publicProviderRequestMessageTarget
        val providerTarget = publicProviderMessageTarget
        PublicProviderFirstContactDialog(
            providerUid = if (requestTarget == null) providerTarget?.first else null,
            serviceRequestId = requestTarget?.requestId,
            providerName = providerTarget?.second ?: stringResource(R.string.public_provider_contact_thread_title),
            actionState = publicProviderContactAction,
            onSubmit = viewModel::startPublicProviderContact,
            onDismiss = {
                publicProviderMessageTarget = null
                publicProviderRequestMessageTarget = null
                viewModel.resetPublicProviderContactActionState()
            }
        )
    }

    if (isPublicProviderInboxOpen) {
        PublicProviderInboxDialog(
            state = publicProviderInbox,
            actionState = publicProviderRequestAction,
            onRefresh = viewModel::loadPublicProviderInbox,
            onOpenThread = { threadId ->
                isPublicProviderInboxOpen = false
                viewModel.openPublicProviderContactThread(threadId)
            },
            onMessageRequest = { request ->
                isPublicProviderInboxOpen = false
                viewModel.resetPublicProviderContactActionState()
                publicProviderRequestMessageTarget = request
            },
            onRespondToRequest = viewModel::respondToPublicProviderServiceRequest,
            onDismiss = { isPublicProviderInboxOpen = false }
        )
    }

    if (publicProviderContactThread.threadId != null) {
        PublicProviderContactConversationDialog(
            threadState = publicProviderContactThread,
            viewerUid = viewerUid,
            actionState = publicProviderContactAction,
            onSend = viewModel::sendPublicProviderContactMessage,
            onDismiss = viewModel::closePublicProviderContactThread
        )
    }

    if (isPublicProviderEditorOpen) {
        PublicProviderProfileEditorDialog(
            state = myPublicProviderProfile,
            suggestedDisplayName = currentUserProfile?.fullName.orEmpty(),
            onRetry = viewModel::loadMyPublicProviderProfile,
            onSave = viewModel::saveMyPublicProviderProfile,
            photoUploadState = publicProviderPhotoUpload,
            onUploadPhoto = viewModel::uploadMyPublicProviderPhoto,
            onDismiss = {
                isPublicProviderEditorOpen = false
                viewModel.resetMyPublicProviderProfileState()
            }
        )
    }

    // Modal Overlays & Drawers
    if (selectedProvider != null) {
        // GAP-007: the block outcome, collected here for the same reason as the report outcomes --
        // it is a server round-trip and the state outlives a recomposition of the profile sheet.
        val blockState by viewModel.blockState.collectAsStateWithLifecycle()
        val districtJobStats = remember(selectedProvider, jobs) {
            selectedProvider?.let { viewModel.getDistrictJobStatsForProvider(it.id) } ?: emptyMap()
        }
        // Requirement 40: reuse the server-backed performance evidence requested by the visible card.
        // Opening a profile also starts the same request when it was not already loaded by a card.
        LaunchedEffect(selectedProvider?.id) {
            selectedProvider?.let { viewModel.loadWorkerPerformance(it.id) }
        }
        ProviderDetailSheet(
            provider = selectedProvider!!,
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
            performanceState = workerPerformanceCards[selectedProvider!!.id],
            onRetryPerformance = { viewModel.retryWorkerPerformance(selectedProvider!!.id) },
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
            initialTitle = publicRequestPrefill?.first,
            initialCategory = publicRequestPrefill?.second,
            requestContextName = publicRequestContextName,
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
            onDismiss = {
                viewModel.setQuickRequestOpen(false)
                publicRequestPrefill = null
                publicRequestContextName = null
            }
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
                // reportedUserId no reviewer can reliably action.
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
            onSubmitRating = { stars, review, sharePublicly ->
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
                        isFromClient = true,
                        sharePublicly = sharePublicly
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
            selectedCategory = filterState.category,
            directoryState = publicProviderDirectory,
            onSignIn = { viewModel.triggerAuthFlow("browse_public_provider_directory") },
            onRefreshDirectory = {
                viewModel.refreshPublicProviderDirectory()
            },
            onLoadMoreProviders = viewModel::loadMorePublicProviders,
            onSelectProvider = { entry ->
                viewModel.selectProvider(null)
                selectedPublicProviderUid = entry.uid
            },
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
            NotificationTarget.PROVIDER_INBOX -> {
                isPublicProviderInboxOpen = true
                if (!isAuthenticated) viewModel.triggerAuthFlow("browse_public_provider_directory")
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

    // Account-scoped private data is reset when the signed-in identity changes; refresh receipt history
    // only when its customer-facing sheet is already open.
    LaunchedEffect(viewerUid, isAuthenticated) {
        val accountUid = viewerUid.takeIf { isAuthenticated }
        viewModel.resetAccountScopedEvidenceUiState(accountUid)
        if (accountUid != null && isJobHistorySheetOpen) viewModel.loadPaymentReceiptHistory()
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
        onOpenImpersonationCheck = { isImpersonationOpen = true },
        onOpenSafetyIncident = { isIncidentSheetOpen = true },
        onOpenInviteFriends = {
            viewModel.loadReferrals()
            isInviteFriendsOpen = true
        },
        onOpenSafetyAppeal = { viewModel.openSafetyAppeal("") },
        onOpenAnnouncements = {
            viewModel.loadAnnouncements()
            viewModel.openAnnouncements()
            isAnnouncementsOpen = true
        },
        onOpenMaintenanceStatus = {
            viewModel.loadMaintenanceStatus()
            isMaintenanceStatusOpen = true
        },
        // Derived from the collected state, not stored: the badge is a view of the list, and a separate
        // counter would be a second thing that can disagree with what the sheet shows.
        unreadAnnouncements = announcements.items.count { !it.acknowledged },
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

    // Scenario 8: the impersonation sheet. Deliberately reachable WITHOUT an operator: a targeted person
    // needs the answer immediately, and that is the one thing this screen can give them.
    SupportImpersonationSheet(
        isOpen = isImpersonationOpen,
        onDismiss = { isImpersonationOpen = false }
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
    /** Server-derived card facts; a missing entry has not been requested yet. */
    workerPerformance: Map<String, WorkerPerformanceCardState> = emptyMap(),
    onLoadWorkerPerformance: (String) -> Unit = {},
    onRetryWorkerPerformance: (String) -> Unit = {},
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
                text = stringResource(R.string.mainscreen_providers_count, providers.size),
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
                        text = stringResource(R.string.mainscreen_no_providers_match_current_filters),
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
                    // Request real rating and completion evidence only for cards being composed.
                    LaunchedEffect(provider.id) { onLoadWorkerPerformance(provider.id) }
                    ProviderCard(
                        provider = provider,
                        onViewProfile = { onViewProfile(provider) },
                        onQuickRequest = { onQuickRequest(provider) },
                        isAuthenticated = isAuthenticated,
                        onTriggerAuth = onTriggerAuth,
                        performanceState = workerPerformance[provider.id],
                        onRetryPerformance = { onRetryWorkerPerformance(provider.id) }
                    )
                }
            }
        }
    }
}

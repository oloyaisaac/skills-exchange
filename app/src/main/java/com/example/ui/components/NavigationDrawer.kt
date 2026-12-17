package com.example.ui.components

import androidx.compose.animation.*
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.BuildConfig
import com.example.util.DistrictVocabulary
import coil.compose.rememberAsyncImagePainter
import com.example.R
import com.example.data.db.UserProfileEntity
import com.example.ui.theme.*
import com.example.util.CurrencyRegion
import com.example.data.remote.has

/**
 * Extract initials from a full name string.
 * Examples: "Isaac Kato" → "IK", "Isaac" → "I", empty/null → "N"
 */
fun extractInitials(fullName: String?): String {
    if (fullName.isNullOrBlank()) return "N"
    val parts = fullName.trim().split("\\s+".toRegex()).filter { it.isNotEmpty() }
    return when {
        parts.size >= 2 -> "${parts[0].first()}${parts[1].first()}"
        parts.size == 1 -> "${parts[0].first()}"
        else -> "N"
    }.uppercase()
}

@Composable
fun AppNavigationDrawer(
    isOpen: Boolean,
    onDismiss: () -> Unit,
    userRoleMode: String,
    onToggleUserRole: () -> Unit,
    themeMode: String,
    onSetThemeMode: (String) -> Unit,
    isAuthenticated: Boolean,
    currentUserPhone: String?,
    currentDistrict: String,
    onTriggerAuth: () -> Unit,
    onNavigateToOnboarding: () -> Unit = {},
    onLogout: () -> Unit,
    currentUserProfile: UserProfileEntity? = null,
    onOpenWallet: () -> Unit = {},
    /**
     * REG-003 / REG-004: opens the worker's profile photo + backup contact sheet.
     */
    onOpenProfileSettings: () -> Unit = {},
    onOpenHistory: () -> Unit = {},
    onOpenDisputes: () -> Unit = {},
    onOpenPrivacyPolicy: () -> Unit = {},
    onOpenDeleteAccount: () -> Unit = {},
    // R06-P2-03: attach Google sign-in to the account that is already signed in.
    onOpenLinkGoogle: () -> Unit = {},
    /**
     * AUDIT FIX (H3/G5): Real KYC state. Previously any authenticated account was shown a
     * "Verified" / "National ID & Phone Verified" badge regardless of actual KYC status.
     */
    isKycVerified: Boolean = false,
    kycStatusLabel: String = "Not verified",
    onOpenIdentity: () -> Unit = {},
    /**
     * AUDIT-A-CONSOLE: opens the operator verification queue. Locked by default —
     * the host decides the unlock; the backend `admin` claim stays the authorizer.
     */
    isAdminUnlocked: Boolean = false,
    /**
     * GAP-006: what the server said this account may do, so the drawer can show the honest subtitle.
     *
     * The drawer previously had one bit. An operator whose role excluded `incident.read` saw the SOS desk
     * entry exactly like a safety officer's and entered an empty desk; one whose role excluded
     * `verification.review` saw "0 pending" instead of "your role cannot review". Both read as the
     * product being broken rather than the role being scoped. Defaults to `Loading` so the drawer never
     * asserts a capability before the server has answered.
     */
    adminAccess: com.example.data.remote.AdminAccess = com.example.data.remote.AdminAccess.Loading,
    adminPendingCount: Int = 0,
    onOpenAdminQueue: () -> Unit = {},
    onOpenSmsOperations: () -> Unit = {},
    // REM-040: SOS desk. The count is shown so an active emergency is visible from the drawer,
    // not hidden one tap deeper — an operator who has to guess whether someone needs help is
    // the failure mode this story exists to remove.
    onOpenAdminSosDesk: () -> Unit = {},
    /**
     * Scenario 3: the incapacity desk.
     *
     * A SIBLING of the SOS desk rather than a section inside it. An SOS is raised by the person in danger and
     * is written on their device; an incapacity report can be raised by the OTHER party, is written by the
     * server in the same transaction that freezes the escrow, and carries different evidence. Folding them
     * into one list would put two different response obligations behind one queue, and the slower one would
     * inherit the urgency of the faster. Defaulted so every existing caller keeps compiling.
     */
    onOpenIncapacityDesk: () -> Unit = {},
    /**
     * Scenario 8: "was that really you?".
     *
     * A DIFFERENT KIND OF ENTRY from the two desks above it: those are operator queues, and this one is for
     * ANYBODY. It exists because the attack arrives as a phone call, not as a session, and a person needs to
     * be able to answer "was that you?" without finding an operator first -- by the time an operator replies
     * they may have given away a code.
     */
    onOpenImpersonationCheck: () -> Unit = {},
    /** Scenario 8, operator side: the fraud queue. */
    onOpenImpersonationDesk: () -> Unit = {},
    /**
     * GAP-010: the licence review desk.
     *
     * Its own entry rather than a tab inside the verification queue, because the CAPABILITY is
     * different: `verification.review` admits a worker's documents, `verification.licence` certifies
     * that a gas fitter is licensed. They are separate grants in the role matrix, so an officer can
     * legitimately hold one and not the other, and folding the desks together would show the second
     * to somebody the server would refuse.
     */
    onOpenLicenceQueue: () -> Unit = {},
    /** Whether this account holds `verification.licence`, so the entry can say why it is unavailable. */
    canReviewLicences: Boolean = false,
    /** Pending licence submissions, for the subtitle. 0 until an operator opens the desk once. */
    licenceQueueCount: Int = 0,
    adminActiveSosCount: Int = 0,
    /** Open incapacity reports, for the desk's subtitle. Defaulted so no caller must change to compile. */
    incapacityOpenCount: Int = 0,
    /** AUDIT-A-ARBITRATE: opens the dispute arbitration console. UI visibility only —
     * the `resolveDispute` callable + firestore.rules remain the real authorizer.
     */
    onOpenAdminArbitration: () -> Unit = {},
    /** R10-P2-02: opens the safety desk (report triage). UI visibility only — the
     * `getReportsQueue` / `resolveReport` callables require the admin claim.
     */
    onOpenSafetyDesk: () -> Unit = {},
    /** INCIDENT-01: report that someone is unsafe. NOT admin-gated — this is the ordinary user's
     *  door, and it must be reachable by the person who is frightened, not only by an operator. */
    onOpenSafetyIncident: () -> Unit = {},
    /**
     * T43: the Report a Bug sheet. This entry existed nowhere before this pass — the backend had been
     * complete for several rounds and no screen called it, so a user had no way to file a defect.
     */
    onOpenSavedWorkers: () -> Unit = {},
    onOpenInviteFriends: () -> Unit = {},
    /** Requirement 48: the appeal route, so a restricted account has somewhere to answer from. */
    onOpenSafetyAppeal: () -> Unit = {},
    /**
     * Requirement 48: the operator's appeal queue. A separate entry from `onOpenSafetyAppeal` because the
     * two audiences are opposites: one is the person under restriction asking for review, the other is a
     * reviewer deciding it. Sharing an entry would show one to the other.
     */
    onOpenAppealQueue: () -> Unit = {},
    /**
     * Requirement 50: the queue of personal-data access requests. Operator-only in practice -- the
     * callable behind it requires `privacy.request.read` -- so this is another entry most accounts will
     * never be able to load anything from.
     */
    onOpenDataAccessQueue: () -> Unit = {},
    /** Requirement 49: what the platform has told people. Every account can read its own list. */
    onOpenAnnouncements: () -> Unit = {},
    /**
     * Requirement 49: how many notices are unread.
     *
     * A number rather than a dot, because the badge is the only thing that tells a person whether a
     * CRITICAL notice they dismissed without reading is still waiting for them. A dot would be satisfied
     * by the same dismissal it exists to see through.
     */
    unreadAnnouncements: Int = 0,
    /** Requirement 49: the publisher's half. `announcement.publish` is held by `super_admin` only. */
    onOpenAnnouncementComposer: () -> Unit = {},
    /**
     * Item C: the maintenance switch.
     *
     * Visible to everyone, usable by almost nobody: `platform.maintenance` is held by `super_admin`, and
     * the server enforces it. Showing the entry is deliberate -- a person who can see the switch and not
     * use it knows who to ask, while one who sees nothing assumes the platform has no such control.
     */
    onOpenMaintenanceMode: () -> Unit = {},
    onOpenBugReport: () -> Unit = {},
    /**
     * T44: Suggest an Improvement. Distinct from a bug on purpose, and distinct from a support ticket:
     * a suggestion is not a complaint, and routing it into a triage queue with an SLA is how suggestions
     * stop being read.
     */
    onSuggestImprovement: () -> Unit = {},
    /**
     * GAP-007 AC4: the reports this person filed.
     *
     * It lives beside "Report a Bug" in the drawer because that is where a person who has already
     * reported something goes looking afterwards. Without it, filing is a message into a void: the
     * only rational response to not knowing whether a report was read is to file it again.
     */
    onOpenReportHistory: () -> Unit = {}
) {
    if (!isOpen) return

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.55f))
            .clickable { onDismiss() }
    ) {
        Surface(
            modifier = Modifier
                .fillMaxHeight()
                .width(310.dp)
                .clickable(enabled = false) {}, // Prevent dismiss when clicking inside
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 8.dp,
            shadowElevation = 16.dp
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
            ) {
                // 1. Profile & Neighborhood Header
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Slate900)
                        .padding(horizontal = 20.dp, vertical = 22.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        // Top Action Row
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(32.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(SignalBlue),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Handshake,
                                        contentDescription = "Logo",
                                        tint = Color.White,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }

                                Column {
                                    Text(
                                        text = stringResource(R.string.navigationdr_skills_exchange),
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        letterSpacing = 0.5.sp,
                                        color = Color.White
                                    )
                                    Text(
                                        text = stringResource(R.string.navigationdr_hyperlocal_resident_network),
                                        fontSize = 10.sp,
                                        color = Slate500
                                    )
                                }
                            }

                            // Close Button with proper padding
                            IconButton(
                                onClick = onDismiss,
                                // R12-P2-04: 48dp touch target.
                                modifier = Modifier.size(48.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Close,
                                    contentDescription = "Close Drawer",
                                    tint = Slate300,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }

                        // Profile & Status Block (Spacious with breathing room)
                        Column(
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            // Row 1: Large Avatar + User Name
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(48.dp)
                                        .clip(CircleShape)
                                        .background(SignalBlue),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = if (isAuthenticated) {
                                            extractInitials(currentUserProfile?.fullName)
                                        } else {
                                            "G"
                                        },
                                        fontSize = 18.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White
                                    )
                                    // REG-004: show the uploaded profile photo; a missing or
                                    // failed-to-load image falls back to the initials underneath.
                                    val avatarUrl = currentUserProfile?.avatarUrl.orEmpty()
                                    if (isAuthenticated && avatarUrl.isNotBlank()) {
                                        Image(
                                            painter = rememberAsyncImagePainter(model = avatarUrl),
                                            contentDescription = "Profile photo",
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier
                                                .matchParentSize()
                                                .clip(CircleShape)
                                        )
                                    }
                                }

                                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        val displayName = if (isAuthenticated) {
                                            // AUDIT FIX (L2): no fabricated phone number fallback.
                                            currentUserProfile?.fullName?.ifBlank { null }
                                                ?: currentUserPhone
                                                ?: "Signed-in account"
                                        } else {
                                            "Guest Neighbor"
                                        }
                                        Text(
                                            text = displayName,
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color.White
                                        )
                                        // AUDIT FIX (H3/G5): the verified tick now reflects real KYC
                                        // status instead of being shown for every signed-in account.
                                        if (isAuthenticated && isKycVerified) {
                                            Icon(
                                                imageVector = Icons.Default.Verified,
                                                contentDescription = "National ID verified",
                                                tint = IndustrialEmerald,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    }
                                    if (isAuthenticated && !currentUserProfile?.fullName.isNullOrBlank() && currentUserPhone != null) {
                                        Text(
                                            text = currentUserPhone,
                                            fontSize = 11.5.sp,
                                            color = Slate500
                                        )
                                    }
                                }
                            }

                            // Row 2: Status Pill with high contrast background
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = when {
                                    isKycVerified -> IndustrialEmerald.copy(alpha = 0.2f)
                                    isAuthenticated -> SignalBlue.copy(alpha = 0.25f)
                                    else -> AmberUrgent.copy(alpha = 0.2f)
                                },
                                border = androidx.compose.foundation.BorderStroke(
                                    1.dp,
                                    when {
                                        isKycVerified -> IndustrialEmerald
                                        isAuthenticated -> SignalBlue
                                        else -> AmberUrgent
                                    }
                                )
                            ) {
                                Text(
                                    // AUDIT FIX (H3/G5): states the real verification level rather
                                    // than claiming "Verified Resident • ID Linked" for everyone.
                                    text = when {
                                        isKycVerified -> "🛡️ ID Verified"
                                        isAuthenticated -> "✅ Signed in • ID not verified"
                                        else -> "🔒 Guest Mode (Sign in to unlock)"
                                    },
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = when {
                                        isKycVerified -> Color(0xFFA7F3D0)
                                        isAuthenticated -> Color(0xFFBFDBFE)
                                        else -> Color(0xFFFDE68A)
                                    },
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }

                            // Row 3: Location Chip
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.LocationOn,
                                    contentDescription = null,
                                    tint = Slate400,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = DistrictVocabulary.displayName(currentDistrict),
                                    fontSize = 11.sp,
                                    color = Slate300
                                )
                            }
                        }
                    }
                }

                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    // 2. Dual Role Switch Banner
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = if (userRoleMode == "Offer Skills") IndustrialEmeraldDark else SignalBlue,
                        contentColor = Color.White,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp)
                            .clickable { onToggleUserRole() }
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = if (userRoleMode == "Offer Skills") "👷 Worker Dashboard Active" else "🏡 Resident / Client Mode",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    text = if (userRoleMode == "Offer Skills") "Tap to switch to hiring mode" else "Tap to switch to worker dashboard",
                                    fontSize = 11.sp,
                                    lineHeight = 14.sp,
                                    color = Color.White.copy(alpha = 0.9f)
                                )
                            }
                            Spacer(modifier = Modifier.width(8.dp))
                            Surface(
                                shape = CircleShape,
                                color = Color.White.copy(alpha = 0.2f),
                                modifier = Modifier.size(32.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Default.SwapHoriz,
                                        contentDescription = "Switch Role",
                                        tint = Color.White,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        }
                    }

                    // 3. Theme Selector
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = stringResource(R.string.navigationdr_appearance_theme),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate500,
                            letterSpacing = 0.8.sp
                        )

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(Slate100, RoundedCornerShape(8.dp))
                                .padding(3.dp),
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            val options = listOf(
                                Triple("LIGHT", "Light", Icons.Default.LightMode),
                                Triple("DARK", "Dark", Icons.Default.DarkMode),
                                Triple("SYSTEM", "System", Icons.Default.SettingsSuggest)
                            )

                            options.forEach { (modeKey, label, icon) ->
                                val isSelected = themeMode == modeKey
                                Surface(
                                    onClick = { onSetThemeMode(modeKey) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(6.dp),
                                    color = if (isSelected) Slate900 else Color.Transparent,
                                    contentColor = if (isSelected) Color.White else Slate700
                                ) {
                                    Row(
                                        modifier = Modifier.padding(vertical = 8.dp),
                                        horizontalArrangement = Arrangement.Center,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(
                                            imageVector = icon,
                                            contentDescription = label,
                                            modifier = Modifier.size(14.dp)
                                        )
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(
                                            text = label,
                                            fontSize = 11.sp,
                                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Divider(color = Slate200)

                    // 4. Menu Actions
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = stringResource(R.string.navigationdr_account_services),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate500,
                            letterSpacing = 0.8.sp,
                            modifier = Modifier.padding(bottom = 4.dp)
                        )

                        // INCIDENT-01: the safety door, above the wallet and outside the admin
                        // section. Someone who has just been threatened should not have to find an
                        // operator console to reach a human.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Shield,
                            title = stringResource(R.string.drawer_incident_title),
                            subtitle = stringResource(R.string.drawer_incident_sub),
                            onClick = {
                                onDismiss()
                                onOpenSafetyIncident()
                            }
                        )

                        DrawerMenuItem(
                            icon = Icons.Outlined.AccountBalanceWallet,
                            title = stringResource(R.string.drawer_wallet_title),
                            subtitle = if (isAuthenticated) stringResource(R.string.drawer_wallet_sub_auth)
                                else stringResource(R.string.drawer_wallet_sub_guest),
                            badgeText = stringResource(R.string.drawer_wallet_badge),
                            onClick = {
                                onDismiss()
                                onOpenWallet()
                            }
                        )

                        // REG-003 / REG-004: worker backup contact & profile photo entry point.
                        DrawerMenuItem(
                            icon = Icons.Outlined.ManageAccounts,
                            title = stringResource(R.string.drawer_profile_title),
                            subtitle = if (isAuthenticated) stringResource(R.string.drawer_profile_sub_auth)
                                else stringResource(R.string.drawer_profile_sub_guest),
                            onClick = {
                                onDismiss()
                                if (!isAuthenticated) onTriggerAuth() else onOpenProfileSettings()
                            }
                        )

                        DrawerMenuItem(
                            icon = Icons.Outlined.ReceiptLong,
                            title = stringResource(R.string.drawer_history_title),
                            subtitle = stringResource(R.string.drawer_history_sub),
                            onClick = {
                                onDismiss()
                                onOpenHistory()
                            }
                        )

                        DrawerMenuItem(
                            icon = Icons.Outlined.VerifiedUser,
                            title = stringResource(R.string.drawer_kyc_title),
                            // AUDIT FIX (H3/G5): report the actual KYC state instead of
                            // unconditionally asserting "Verified" for any signed-in account.
                            subtitle = if (isAuthenticated) {
                                stringResource(R.string.drawer_kyc_sub_status, kycStatusLabel)
                            } else stringResource(R.string.drawer_kyc_sub_guest),
                            badgeText = stringResource(
                                if (isKycVerified) R.string.drawer_kyc_badge_verified
                                else if (isAuthenticated) R.string.drawer_kyc_badge_pending
                                else R.string.drawer_kyc_badge_guest
                            ),
                            badgeColor = if (isKycVerified) IndustrialEmerald else AmberUrgent,
                            onClick = {
                                onDismiss()
                                if (!isAuthenticated) onTriggerAuth() else onOpenIdentity()
                            }
                        )

                        DrawerMenuItem(
                            icon = Icons.Outlined.Shield,
                            title = stringResource(R.string.drawer_safety_title),
                            subtitle = stringResource(R.string.drawer_safety_sub),
                            onClick = {
                                onDismiss()
                                onOpenDisputes()
                            }
                        )

                        // T44 / T43: HELP & SUPPORT.
                        //
                        // Placed above the operator tools and below the person's own records, because
                        // this is the group an ordinary user looks for when something is wrong, and
                        // "Report a Bug" must not be below an operator console in the reading order.
                        Text(
                            text = stringResource(R.string.drawer_section_help),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate500,
                            letterSpacing = 0.8.sp,
                            modifier = Modifier.padding(top = 12.dp, bottom = 4.dp)
                        )

                        // Requirement 38: the invite foundation. Labelled plainly rather than as
                        // "earn money", because no reward amount has been approved.
                        DrawerMenuItem(
                            icon = Icons.Outlined.CardGiftcard,
                            title = stringResource(R.string.drawer_invite_title),
                            subtitle = stringResource(R.string.drawer_invite_sub),
                            onClick = {
                                onDismiss()
                                if (!isAuthenticated) onTriggerAuth() else onOpenInviteFriends()
                            }
                        )

                        // Requirement 37: the resident's own list. Private, and grouped with their
                        // records rather than with discovery, because it is something they built.
                        DrawerMenuItem(
                            icon = Icons.Outlined.BookmarkBorder,
                            title = stringResource(R.string.drawer_saved_title),
                            subtitle = stringResource(R.string.drawer_saved_sub),
                            onClick = {
                                onDismiss()
                                if (!isAuthenticated) onTriggerAuth() else onOpenSavedWorkers()
                            }
                        )

                        // Requirement 48: the appeal route. Deliberately worded for the person who needs
                        // it ("if your account was restricted") rather than as a general feature, because
                        // somebody who is not restricted should not read it as an accusation.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Gavel,
                            title = stringResource(R.string.drawer_appeal_title),
                            subtitle = stringResource(R.string.drawer_appeal_sub),
                            onClick = {
                                onDismiss()
                                if (!isAuthenticated) onTriggerAuth() else onOpenSafetyAppeal()
                            }
                        )

                        // Scenario 8: "was that really you?". Placed ABOVE the bug report, next to the
                        // safety entries, because the person looking for it is in the middle of being
                        // defrauded -- not browsing for a way to file feedback. Burying it under "Report a
                        // bug" would be exactly the delay the attacker is counting on.
                        DrawerMenuItem(
                            icon = Icons.Outlined.PhoneInTalk,
                            title = stringResource(R.string.impersonation_open_action),
                            subtitle = stringResource(R.string.impersonation_intro),
                            onClick = {
                                onDismiss()
                                if (!isAuthenticated) onTriggerAuth() else onOpenImpersonationCheck()
                            }
                        )

                        // T43: the missing entry. The backend has been complete since bugReporting.ts
                        // landed; nothing in the app called submitBugReport, so the operator triage
                        // queue was staring at an empty list and every non-crashing defect went
                        // unreported.
                        DrawerMenuItem(
                            icon = Icons.Outlined.BugReport,
                            title = stringResource(R.string.drawer_bug_title),
                            subtitle = stringResource(R.string.drawer_bug_sub),
                            onClick = {
                                onDismiss()
                                if (!isAuthenticated) onTriggerAuth() else onOpenBugReport()
                            }
                        )

                        // GAP-007 AC4: where a person checks what became of a report. Placed
                        // immediately AFTER "Report a Bug" and before suggestions, because it is the
                        // follow-up to the entry above it rather than a peer of it.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Shield,
                            title = stringResource(R.string.drawer_reports_title),
                            subtitle = stringResource(R.string.drawer_reports_sub),
                            onClick = {
                                onDismiss()
                                if (!isAuthenticated) onTriggerAuth() else onOpenReportHistory()
                            }
                        )

                        // T44: a suggestion is not a bug and not a complaint. Routing it into a triage
                        // queue with an SLA is how suggestions stop being read.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Lightbulb,
                            title = stringResource(R.string.drawer_improve_title),
                            subtitle = stringResource(R.string.drawer_improve_sub),
                            onClick = {
                                onDismiss()
                                if (!isAuthenticated) onTriggerAuth() else onSuggestImprovement()
                            }
                        )

                        // T44: operator tools, grouped and LAST.
                        //
                        // These four used to sit inside the same flat list as the wallet and the history,
                        // so a resident scrolling their own menu passed the SOS desk, the verification
                        // queue, the arbitration console and the safety desk on the way to "Delete
                        // Account". Grouping them is not cosmetic: it is the difference between an
                        // operator console and a product menu, and it is the arrangement a person can
                        // scan without wondering which of these is theirs.
                        //
                        // They remain VISIBLE rather than hidden, because hiding them behind a secret
                        // would be security theatre -- `requireCapability` on the callable is the real
                        // gate, and the locked subtitle already says so.
                        Text(
                            text = stringResource(R.string.drawer_section_operator),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate500,
                            letterSpacing = 0.8.sp,
                            modifier = Modifier.padding(top = 12.dp, bottom = 4.dp)
                        )

                        DrawerMenuItem(
                            icon = Icons.Outlined.Notifications,
                            title = stringResource(R.string.sms_operations_title),
                            subtitle = if (adminAccess.has(com.example.data.remote.AdminCapability.AUDIT_READ))
                                stringResource(R.string.sms_operations_subtitle)
                            else stringResource(R.string.sms_operations_locked),
                            onClick = { onDismiss(); onOpenSmsOperations() }
                        )

                        // REM-040: the SOS desk. Distinct from the verification queue on purpose:
                        // reviewing a worker application can wait, an active emergency cannot.
                        DrawerMenuItem(
                            icon = Icons.Outlined.WarningAmber,
                            title = stringResource(R.string.drawer_sos_title),
                            subtitle = when {
                                !isAdminUnlocked -> stringResource(R.string.drawer_admin_sub_locked)
                                // GAP-006: the queue is gated on `incident.read`. An operator without it
                                // enters an EMPTY emergency desk, which reads as "nothing is happening".
                                // Saying the role is what withholds the list is the only safe subtitle.
                                !adminAccess.has(com.example.data.remote.AdminCapability.INCIDENT_READ) ->
                                    stringResource(R.string.drawer_sub_needs_incident_read)
                                adminActiveSosCount > 0 ->
                                    stringResource(R.string.drawer_sos_sub_count, adminActiveSosCount)
                                else -> stringResource(R.string.drawer_sos_sub_empty)
                            },
                            badgeText = if (adminActiveSosCount > 0)
                                stringResource(R.string.drawer_sos_badge_count, adminActiveSosCount)
                            else stringResource(R.string.drawer_sos_badge_none),
                            badgeColor = if (adminActiveSosCount > 0) RedDanger else Slate500,
                            onClick = {
                                onDismiss()
                                onOpenAdminSosDesk()
                            }
                        )

                        // Scenario 3: the incapacity desk, beside the SOS desk and below it.
                        //
                        // BELOW, DELIBERATELY. If both queues are full, the SOS is the one where a person is
                        // in danger right now; the incapacity report is a job that has stopped. That ordering
                        // is the only ranking signal this drawer gives, and it should point the right way.
                        DrawerMenuItem(
                            icon = Icons.Outlined.HealthAndSafety,
                            title = stringResource(R.string.drawer_incapacity_title),
                            subtitle = if (!isAdminUnlocked) {
                                stringResource(R.string.drawer_admin_sub_locked)
                            } else if (!adminAccess.has(com.example.data.remote.AdminCapability.INCIDENT_READ)) {
                                stringResource(R.string.drawer_sub_needs_incident_read)
                            } else if (incapacityOpenCount > 0) {
                                stringResource(R.string.drawer_incapacity_sub_count, incapacityOpenCount)
                            } else {
                                stringResource(R.string.drawer_incapacity_sub_empty)
                            },
                            onClick = {
                                onDismiss()
                                onOpenIncapacityDesk()
                            }
                        )

                        // Scenario 8, operator side: reports of impostors, with money lost first.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Gavel,
                            title = stringResource(R.string.impersonation_desk_title),
                            subtitle = if (!isAdminUnlocked) {
                                stringResource(R.string.drawer_admin_sub_locked)
                            } else {
                                stringResource(R.string.impersonation_desk_subtitle)
                            },
                            onClick = {
                                onDismiss()
                                onOpenImpersonationDesk()
                            }
                        )

                        // AUDIT-A-CONSOLE: operator-only queue entry. Locked subtitle by
                        // default; the sheet itself enforces the same lock on actions.
                        DrawerMenuItem(
                            icon = Icons.Outlined.AdminPanelSettings,
                            title = stringResource(R.string.drawer_admin_title),
                            subtitle = when {
                                !isAdminUnlocked -> stringResource(R.string.drawer_admin_sub_locked)
                                !adminAccess.has(com.example.data.remote.AdminCapability.VERIFICATION_REVIEW) ->
                                    stringResource(R.string.drawer_sub_needs_verification_review)
                                adminPendingCount > 0 ->
                                    stringResource(R.string.drawer_admin_sub_count, adminPendingCount)
                                else -> stringResource(R.string.drawer_admin_sub_empty)
                            },
                            badgeText = stringResource(
                                if (isAdminUnlocked) R.string.drawer_admin_badge_open
                                else R.string.drawer_admin_badge_locked
                            ),
                            badgeColor = if (isAdminUnlocked) IndustrialEmerald else Slate500,
                            onClick = {
                                onDismiss()
                                onOpenAdminQueue()
                            }
                        )

                        // GAP-010: the licence desk. Same lock discipline as the admin queue above:
                        // the drawer says whether the SERVER would honour the capability, and the
                        // sheet re-checks nothing -- the callable is the authorizer.
                        DrawerMenuItem(
                            icon = Icons.Outlined.VerifiedUser,
                            title = stringResource(R.string.drawer_licence_queue_title),
                            subtitle = when {
                                !isAdminUnlocked -> stringResource(R.string.drawer_licence_queue_sub_locked)
                                !canReviewLicences ->
                                    stringResource(R.string.drawer_licence_queue_no_capability)
                                licenceQueueCount > 0 ->
                                    stringResource(R.string.drawer_licence_queue_sub_count, licenceQueueCount)
                                else -> stringResource(R.string.drawer_licence_queue_sub_empty)
                            },
                            onClick = {
                                onDismiss()
                                onOpenLicenceQueue()
                            }
                        )

                        // AUDIT-A-ARBITRATE: dispute arbitration console entry. UI
                        // visibility only — the `resolveDispute` callable authorizes.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Gavel,
                            title = stringResource(R.string.drawer_dispute_title),
                            subtitle = stringResource(R.string.drawer_dispute_sub),
                            onClick = {
                                onDismiss()
                                onOpenAdminArbitration()
                            }
                        )

                        // R10-P2-02: the safety desk. Reports used to live only on the
                        // reporter's phone; this is the operator's view of them.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Report,
                            title = stringResource(R.string.drawer_desk_title),
                            subtitle = stringResource(R.string.drawer_desk_sub),
                            onClick = {
                                onDismiss()
                                onOpenSafetyDesk()
                            }
                        )

                        // Item C: the maintenance switch.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Build,
                            title = stringResource(R.string.drawer_maintenance_title),
                            subtitle = stringResource(R.string.drawer_maintenance_sub),
                            onClick = {
                                onDismiss()
                                onOpenMaintenanceMode()
                            }
                        )

                        // Requirement 49: announcements, in both directions.
                        //
                        // Two entries rather than one because the audiences are opposite: every account may
                        // read what it has been told, and only a publisher may address the market. The
                        // composer is visible here for the same reason the operator queues are -- the
                        // capability behind it refuses anyone else, so showing it discloses nothing.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Notifications,
                            title = stringResource(R.string.drawer_announcements_title),
                            subtitle = stringResource(R.string.drawer_announcements_sub),
                            badgeText = if (unreadAnnouncements > 0) unreadAnnouncements.toString() else null,
                            badgeColor = RedDanger,
                            onClick = {
                                onDismiss()
                                onOpenAnnouncements()
                            }
                        )
                        DrawerMenuItem(
                            icon = Icons.Outlined.Campaign,
                            title = stringResource(R.string.drawer_announcement_compose_title),
                            subtitle = stringResource(R.string.drawer_announcement_compose_sub),
                            onClick = {
                                onDismiss()
                                onOpenAnnouncementComposer()
                            }
                        )

                        // Requirement 50: answering requests for a copy of one's own data.
                        //
                        // The queue is the operator half of a statutory right. Visibility only, exactly as
                        // the two above: `getDataAccessQueue` requires `privacy.request.read`, so an ordinary
                        // account that opened this would be refused by the server rather than shown data.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Person,
                            title = stringResource(R.string.drawer_access_queue_title),
                            subtitle = stringResource(R.string.drawer_access_queue_sub),
                            onClick = {
                                onDismiss()
                                onOpenDataAccessQueue()
                            }
                        )

                        // Requirement 48: deciding appeals against safety restrictions.
                        //
                        // UI visibility only, like the desk above it: `getSafetyAppealQueue` and
                        // `decideSafetyAppeal` both require `incident.investigate`, so an ordinary account
                        // that opened this would be refused by the server rather than shown anything.
                        DrawerMenuItem(
                            icon = Icons.Outlined.Gavel,
                            title = stringResource(R.string.drawer_appeal_queue_title),
                            subtitle = stringResource(R.string.drawer_appeal_queue_sub),
                            onClick = {
                                onDismiss()
                                onOpenAppealQueue()
                            }
                        )

                        // Requirement 50: the general-purpose "back up my data" entry is REMOVED.
                        //
                        // It offered a share-sheet of local tables -- a file the ordinary user could send
                        // anywhere, with no identity check and no record that it happened. In its place is
                        // a request for a copy through support, which is what a lawful access request
                        // actually needs: a verified identity, a controlled delivery and an audit row.
                        //
                        // The privacy entry below is NOT the export. It records consent, explains what is
                        // held and how long, and opens that request -- it no longer mints a file.

                        DrawerMenuItem(
                            icon = Icons.Outlined.Policy,
                            title = stringResource(R.string.drawer_privacy_title),
                            subtitle = stringResource(R.string.drawer_privacy_sub),
                            onClick = {
                                onDismiss()
                                onOpenPrivacyPolicy()
                            }
                        )

                        if (isAuthenticated) {
                            // R06-P2-03: one person, one uid, one wallet — link instead of
                            // silently creating a second account on the next Google sign-in.
                            DrawerMenuItem(
                                icon = Icons.Outlined.Link,
                                title = stringResource(R.string.drawer_google_title),
                                subtitle = stringResource(R.string.drawer_google_sub),
                                onClick = {
                                    onDismiss()
                                    onOpenLinkGoogle()
                                }
                            )
                            DrawerMenuItem(
                                icon = Icons.Outlined.DeleteForever,
                                title = stringResource(R.string.drawer_delete_title),
                                subtitle = stringResource(R.string.drawer_delete_sub),
                                badgeText = stringResource(R.string.drawer_delete_badge),
                                badgeColor = RedDanger,
                                onClick = {
                                    onDismiss()
                                    onOpenDeleteAccount()
                                }
                            )
                        }
                    }

                    Divider(color = Slate200)

                    // 5. Authentication Button
                    if (isAuthenticated) {
                        OutlinedButton(
                            onClick = {
                                onLogout()
                                onDismiss()
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = RedDanger)
                        ) {
                            Icon(
                                imageVector = Icons.Default.Logout,
                                contentDescription = "Log Out",
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.navigationdr_sign_out_of_account), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    } else {
                        Button(
                            onClick = {
                                onDismiss()
                                onNavigateToOnboarding()
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                        ) {
                            Icon(
                                imageVector = Icons.Default.LockOpen,
                                contentDescription = "Sign In",
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.navigationdr_sign_in_register), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }

                    Text(
                        // T47 / OBS-005: this footer read "v2.4.0" while `version.properties` --
                        // the repository's single source of truth for the shipped version -- said
                        // 1.0.0. A bug report anchored to a version the build never produced is
                        // untraceable, and the owner's screenshot is now evidence of a version that
                        // does not exist. Read the version the build actually stamped in.
                        text = stringResource(R.string.navigationdr_skills_exchange_app_v_buildconfig_version),
                        fontSize = 10.sp,
                        color = Slate500,
                        modifier = Modifier.padding(top = 8.dp, bottom = 16.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun DrawerMenuItem(
    icon: ImageVector,
    title: String,
    subtitle: String,
    badgeText: String? = null,
    badgeColor: Color = IndustrialEmerald,
    onClick: () -> Unit
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(8.dp),
        color = Color.Transparent,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(vertical = 10.dp, horizontal = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .background(Slate100, CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = title,
                    tint = Slate800,
                    modifier = Modifier.size(18.dp)
                )
            }

            Column(modifier = Modifier.weight(1f)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = title,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f, fill = false),
                        // T47 / OBS-002: `maxLines = 1` with no overflow strategy hard-clipped the
                        // label at the column edge, so "National ID & Verification" rendered as
                        // "National ID &". The strings were never truncated at source -- the sixth
                        // of them was simply cut off. Titles get two lines; subtitles get overflow.
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )

                    if (badgeText != null) {
                        Spacer(modifier = Modifier.width(6.dp))
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = badgeColor.copy(alpha = 0.15f)
                        ) {
                            Text(
                                text = badgeText,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = badgeColor,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(2.dp))

                Text(
                    text = subtitle,
                    fontSize = 10.5.sp,
                    color = Slate500,
                    // T47 / OBS-003: same defect on the subtitle -- "Update photo, backup number &"
                    // is a sentence that continues past the clip. Two lines, and an ellipsis if it
                    // still does not fit, so a reader can tell text was omitted.
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Icon(
                imageVector = Icons.Default.ChevronRight,
                contentDescription = null,
                tint = Slate400,
                modifier = Modifier.size(16.dp)
            )
        }
    }
}

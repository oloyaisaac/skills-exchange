package com.example.ui.components

import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.ui.res.stringResource
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.util.UgandaAdminUnits
import com.example.ui.theme.*
import com.example.ui.viewmodel.GpsLocationState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TopHeaderBar(
    selectedDistrict: String,
    onDistrictSelect: (String) -> Unit,
    gpsState: GpsLocationState = GpsLocationState(),
    onRequestGps: () -> Unit = {},
    onOpenSearch: () -> Unit,
    onOpenNotifications: () -> Unit,
    onOpenFilters: () -> Unit,
    userRoleMode: String,
    onToggleUserRole: () -> Unit,
    activeFilterCount: Int,
    unreadNotificationCount: Int,
    isAuthenticated: Boolean = false,
    onTriggerAuth: () -> Unit = {},
    onLogout: () -> Unit = {},
    onOpenNavigationDrawer: () -> Unit = {},
    isWorkerOnline: Boolean = true,
    onToggleWorkerOnline: () -> Unit = {},
    /**
     * MATCH-003: why the worker is not currently being matched, in the callable's vocabulary. Null
     * when nothing is blocked. A worker whose toggle reads "online" while the backend has cleared
     * their availability needs to be told, or they wait for work that cannot arrive.
     */
    availabilityBlockedReason: String? = null,
    /** REM-125: server-persisted finite pause end; null when not temporarily unavailable. */
    temporaryUnavailableUntil: Long? = null,
    availabilityActionPending: Boolean = false
) {
    var isDistrictDropdownExpanded by remember { mutableStateOf(false) }
    // T5 / OBS-001: this list was six invented American neighbourhood names
    // ("Sunnyside District", "Maplewood East", "Oakridge Heights", "Riverdale North",
    // "Downtown Core", "Greenfield South"). A resident of Kampala opening the location picker was
    // offered places that do not exist in Uganda, and every one of them was storable as a district
    // on a job. It now comes from the bundled Electoral Commission register, with Kampala first
    // because that is where the product starts.
    val context = LocalContext.current
    val hasCurrentGpsFix = gpsState.isPermissionGranted && gpsState.isUsingCurrentLocation &&
        gpsState.latitude != null && gpsState.longitude != null
    val districts = remember {
        val all = UgandaAdminUnits.allDistricts(context)
        val capital = all.firstOrNull { it.equals("Kampala", ignoreCase = true) }
        if (capital != null) listOf(capital) + all.filterNot { it == capital } else all
    }

    val infiniteTransition = rememberInfiniteTransition(label = "header_gps_spin")
    val rotation by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(1000, easing = LinearEasing)
        ),
        label = "spin"
    )

    Surface(
        color = Slate900,
        contentColor = Color.White,
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, Slate800)
            .statusBarsPadding()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            // 1. Left: Hamburger Menu Button
            IconButton(
                onClick = onOpenNavigationDrawer,
                // R12-P2-04: 48dp touch target.
                modifier = Modifier.size(48.dp)
            ) {
                Icon(
                    imageVector = Icons.Default.Menu,
                    contentDescription = "Open Drawer Navigation",
                    tint = Color.White,
                    modifier = Modifier.size(24.dp)
                )
            }

            // 2. Center: Location Section & District Pill
            Box {
                Surface(
                    onClick = { isDistrictDropdownExpanded = true },
                    shape = RoundedCornerShape(20.dp),
                    color = if (hasCurrentGpsFix) Color(0xFF0F291E) else Slate800,
                    border = androidx.compose.foundation.BorderStroke(
                        1.dp,
                        if (hasCurrentGpsFix) IndustrialEmerald else Slate700
                    )
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        if (gpsState.isLocating) {
                            Icon(
                                imageVector = Icons.Default.Refresh,
                                contentDescription = "Locating GPS",
                                tint = SignalBlue,
                                modifier = Modifier
                                    .size(14.dp)
                                    .rotate(rotation)
                            )
                            Text(
                                text = stringResource(R.string.topheaderbar_locating),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = SignalBlue
                            )
                        } else if (hasCurrentGpsFix) {
                            Box(
                                modifier = Modifier
                                    .size(8.dp)
                                    .clip(CircleShape)
                                    .background(IndustrialEmerald)
                            )
                            Text(
                                text = if (gpsState.detectedNeighborhood == null || selectedDistrict == gpsState.detectedNeighborhood) {
                                    "Current Location"
                                } else {
                                    selectedDistrict
                                },
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = IndustrialEmeraldLight
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Default.LocationOn,
                                contentDescription = "District Location",
                                tint = SignalBlue,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = selectedDistrict,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                        }

                        Icon(
                            imageVector = Icons.Default.ArrowDropDown,
                            contentDescription = "Select District",
                            tint = if (hasCurrentGpsFix) IndustrialEmerald else Slate400,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }

                DropdownMenu(
                    expanded = isDistrictDropdownExpanded,
                    onDismissRequest = { isDistrictDropdownExpanded = false },
                    modifier = Modifier
                        .background(Slate900)
                        .widthIn(min = 250.dp)
                        .border(1.dp, Slate700, RoundedCornerShape(8.dp))
                ) {
                    // Option 1: Use Current Location (GPS)
                    DropdownMenuItem(
                        leadingIcon = {
                            Icon(
                                imageVector = if (hasCurrentGpsFix) Icons.Default.GpsFixed else Icons.Default.MyLocation,
                                contentDescription = "Current Location",
                                tint = if (hasCurrentGpsFix) IndustrialEmerald else SignalBlue,
                                modifier = Modifier.size(18.dp)
                            )
                        },
                        text = {
                            Column {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = stringResource(R.string.topheaderbar_use_current_location),
                                        color = if (hasCurrentGpsFix) IndustrialEmeraldLight else Color.White,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.sp
                                    )
                                    if (hasCurrentGpsFix) {
                                        Surface(
                                            shape = RoundedCornerShape(4.dp),
                                            color = IndustrialEmerald
                                        ) {
                                            Text(
                                                text = stringResource(R.string.topheaderbar_gps_live),
                                                color = Color.White,
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp)
                                            )
                                        }
                                    }
                                }
                                Text(
                                    text = if (hasCurrentGpsFix)
                                        "Detected: ${gpsState.detectedNeighborhood ?: "district unknown"} (${gpsState.accuracyMeters.toInt()}m accuracy)"
                                    else if (gpsState.isLocating)
                                        "Acquiring satellite lock..."
                                    else
                                        "Auto-detect precise neighborhood & radius",
                                    // R12-P2-06: this is a sentence, not an icon.
                                    color = Slate500,
                                    fontSize = 10.sp
                                )
                            }
                        },
                        onClick = {
                            onRequestGps()
                            isDistrictDropdownExpanded = false
                        }
                    )

                    HorizontalDivider(
                        color = Slate800,
                        modifier = Modifier.padding(vertical = 4.dp)
                    )

                    // Section Label: Manual Neighborhoods
                    Text(
                        text = stringResource(R.string.topheaderbar_or_choose_neighborhood),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Slate500,
                        letterSpacing = 0.8.sp,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 4.dp)
                    )

                    districts.forEach { district ->
                        val isCurrentSelection = district == selectedDistrict
                        DropdownMenuItem(
                            leadingIcon = {
                                Icon(
                                    imageVector = if (isCurrentSelection) Icons.Default.Check else Icons.Outlined.LocationCity,
                                    contentDescription = null,
                                    tint = if (isCurrentSelection) SignalBlue else Slate500,
                                    modifier = Modifier.size(16.dp)
                                )
                            },
                            text = {
                                Text(
                                    text = district,
                                    color = if (isCurrentSelection) SignalBlue else Color.White,
                                    fontWeight = if (isCurrentSelection) FontWeight.Bold else FontWeight.Normal,
                                    fontSize = 12.5.sp
                                )
                            },
                            onClick = {
                                onDistrictSelect(district)
                                isDistrictDropdownExpanded = false
                            }
                        )
                    }
                }
            }

            // 2b. Availability switch.
            //
            // MATCH-003: before this existed the header received `isWorkerOnline` and
            // `onToggleWorkerOnline` and rendered neither, so a worker had no way to leave or rejoin
            // dispatch from the app. The backend refuses to dispatch to an unavailable worker, which
            // made every dispatch story below this one unreachable in practice.
            IconButton(
                onClick = onToggleWorkerOnline,
                modifier = Modifier.size(48.dp),
                enabled = !availabilityActionPending
            ) {
                Icon(
                    imageVector = if (isWorkerOnline) Icons.Filled.Bolt else Icons.Outlined.Bolt,
                    contentDescription = if (isWorkerOnline) {
                        stringResource(R.string.availability_switch_on_description)
                    } else {
                        stringResource(R.string.availability_switch_off_description)
                    },
                    tint = if (isWorkerOnline) IndustrialEmerald else Slate500,
                    modifier = Modifier.size(24.dp)
                )
            }

            // 3. Right: Notification Bell Button
            Box {
                IconButton(
                    onClick = onOpenNotifications,
                    // R12-P2-04: 48dp touch target.
                    modifier = Modifier.size(48.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Notifications,
                        contentDescription = "Notifications",
                        tint = Color.White,
                        modifier = Modifier.size(22.dp)
                    )
                }
                if (unreadNotificationCount > 0) {
                    Box(
                        modifier = Modifier
                            .size(16.dp)
                            .clip(CircleShape)
                            .background(RedDanger)
                            .align(Alignment.TopEnd)
                            .offset(x = 2.dp, y = 2.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = stringResource(R.string.topheaderbar_unreadnotificationcount),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                    }
                }
            }
        }

        // THE TOGGLE AND THE BACKEND CAN DISAGREE. The toggle says the worker wants to be available;
        // the backend can still have cleared availability because the device stopped producing a
        // fix. Showing only the toggle would let a worker wait for work that cannot reach them.
        if (userRoleMode == "Offer Skills") {
            temporaryUnavailableUntil?.let { until ->
                Surface(
                    color = Slate800,
                    contentColor = Color.White,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = stringResource(
                            R.string.availability_temporary_pause_until,
                            java.text.DateFormat.getDateTimeInstance().format(java.util.Date(until))
                        ),
                        fontSize = 12.sp,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                    )
                }
            }
        }
        availabilityBlockedReason?.let { reason ->
            Surface(
                color = Slate800,
                contentColor = Color.White,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = availabilityBlockedMessage(reason),
                    fontSize = 12.sp,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                )
            }
        }
    }
}

/**
 * The failure vocabulary `reportWorkerLocationFailure` accepts, mapped to the sentence the worker
 * needs. Unknown values fall through to a neutral sentence rather than crashing or staying silent --
 * a worker seeing nothing is the state this banner exists to end.
 */
@Composable
private fun availabilityBlockedMessage(reason: String): String = when (reason) {
    "PERMISSION_DENIED" -> stringResource(R.string.availability_blocked_denied)
    "PERMISSION_REVOKED" -> stringResource(R.string.availability_blocked_revoked)
    "PROVIDER_DISABLED" -> stringResource(R.string.availability_blocked_services)
    "SETTINGS_INSUFFICIENT" -> stringResource(R.string.availability_blocked_insufficient)
    "SERVER_UNAVAILABLE" -> stringResource(R.string.availability_server_unavailable)
    else -> stringResource(R.string.availability_blocked_insufficient)
}

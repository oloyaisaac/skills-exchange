package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.util.OpportunityLinkMessage
import com.example.util.OpportunityState
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import com.example.data.db.JobPostEntity
import com.example.ui.theme.*
import com.example.util.CurrencyRegion
import com.example.util.AvailabilityPublishing

@Composable
fun FreelancerDashboardView(
    jobs: List<JobPostEntity>,
    isOnline: Boolean,
    onToggleOnline: () -> Unit,
    onSelectJob: (JobPostEntity) -> Unit,
    onOpenQuickRequest: () -> Unit,
    isAuthenticated: Boolean,
    onTriggerAuth: (String) -> Unit,
    modifier: Modifier = Modifier,
    isAuthorized: Boolean = false,
    /**
     * MATCH-011: the offer this worker is currently looking at, if any.
     *
     * Nullable and defaulted so every existing call site keeps compiling; when present it is rendered
     * above the feed, because an offer with a 25-second window is not something to scroll for.
     */
    opportunity: OpportunityState? = null,
    opportunityResponsePending: Boolean = false,
    onAcceptOpportunity: () -> Unit = {},
    onDeclineOpportunity: () -> Unit = {},
    /**
     * Why an SMS deep link produced no offer, or null.
     *
     * Defaulted like the offer itself so every existing call site keeps compiling. This is the point
     * where a tapped link becomes something the worker can read: the ViewModel decides *which* refusal
     * it is, and this turns it into a sentence. Without it the state was set and never shown, so a
     * worker whose link was refused saw an ordinary feed and no explanation.
     */
    opportunityLinkMessage: OpportunityLinkMessage? = null,
    onDismissOpportunityLinkMessage: () -> Unit = {},
    /** REM-125: an active server-stored pause remains visible after app restart. */
    temporaryUnavailableUntil: Long? = null,
    availabilityActionPending: Boolean = false,
    onPauseAvailability: (Long) -> Unit = {},
    onResumeAvailability: () -> Unit = {}
) {
    // SEC-009 / G3 / H1 / H8: Authoritative access-control boundary.
    // Fail closed: never display worker dashboard controls, job lists, or toggle
    // buttons to unauthenticated or unapproved users, even if composed maliciously.
    if (!isAuthenticated || !isAuthorized) {
        Surface(
            modifier = modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Lock,
                        contentDescription = "Access Denied",
                        tint = RedDanger,
                        modifier = Modifier.size(48.dp)
                    )
                    Text(
                        text = stringResource(R.string.freelancerda_worker_dashboard_access_denied),
                        fontWeight = FontWeight.Bold,
                        fontSize = 18.sp,
                        color = Slate900
                    )
                    Text(
                        text = stringResource(R.string.freelancerda_worker_registration_approved_identity_verificati),
                        fontSize = 14.sp,
                        color = Slate600,
                        textAlign = TextAlign.Center
                    )
                }
            }
        }
        return
    }

    var showPauseDialog by remember { mutableStateOf(false) }
    val pauseUntilDisplay = remember(temporaryUnavailableUntil) {
        temporaryUnavailableUntil?.let { java.text.DateFormat.getDateTimeInstance().format(java.util.Date(it)) }
    }
    val isTemporarilyUnavailable = temporaryUnavailableUntil != null

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        // 1. Worker Availability & Quick Stats Top Banner
        Surface(
            color = Slate900,
            contentColor = Color.White,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Availability Switch Row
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
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(if (isOnline) IndustrialEmerald else Slate500)
                        )
                        Column {
                            Text(
                                text = if (isTemporarilyUnavailable) stringResource(R.string.availability_pause_status)
                                    else if (isOnline) "🟢 ONLINE & ACCEPTING JOBS" else "⚪ OFFLINE (PAUSED)",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = if (isOnline) IndustrialEmeraldLight else Slate300
                            )
                            Text(
                                text = if (isTemporarilyUnavailable && pauseUntilDisplay != null) {
                                    stringResource(R.string.availability_temporary_pause_until, pauseUntilDisplay)
                                } else if (isOnline) "Receiving job requests within 5 miles" else "Toggle on to receive local resident work orders",
                                fontSize = 10.sp,
                                color = Slate500
                            )
                        }
                    }

                    Switch(
                        checked = isOnline,
                        onCheckedChange = { onToggleOnline() },
                        enabled = !availabilityActionPending,
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = Color.White,
                            checkedTrackColor = IndustrialEmerald,
                            uncheckedThumbColor = Slate300,
                            uncheckedTrackColor = Slate700
                        )
                    )
                }

                if (isTemporarilyUnavailable) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(
                            onClick = onResumeAvailability,
                            enabled = !availabilityActionPending
                        ) {
                            Text(stringResource(R.string.availability_resume_now))
                        }
                    }
                } else if (isOnline) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(
                            onClick = { showPauseDialog = true },
                            enabled = !availabilityActionPending
                        ) {
                            Text(stringResource(R.string.availability_pause_button))
                        }
                    }
                }

                // Quick metrics: payment totals remain unavailable until reconciled.
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    // Job totals/statuses are not evidence of paid earnings or held escrow.
                    MetricCard(
                        title = "Earnings",
                        amount = "—",
                        subtitle = "Awaiting reconciliation",
                        icon = Icons.Default.Payments,
                        iconTint = IndustrialEmerald,
                        modifier = Modifier.weight(1f)
                    )

                    MetricCard(
                        title = "Escrow",
                        amount = "—",
                        subtitle = "Awaiting reconciliation",
                        icon = Icons.Default.LockClock,
                        iconTint = SignalBlue,
                        modifier = Modifier.weight(1f)
                    )

                    MetricCard(
                        title = "Active Bids",
                        amount = "${jobs.count { it.status == "OPEN" }} Open",
                        subtitle = "Nearby requests",
                        icon = Icons.Default.Assignment,
                        iconTint = AmberUrgent,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        // 2. Open Micro-Jobs Feed Section
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(R.string.freelancerda_open_resident_requests_near_you),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onBackground
                )

                Text(
                    text = stringResource(R.string.freelancerda_jobs_size_available),
                    fontSize = 11.sp,
                    color = Slate500,
                    fontWeight = FontWeight.Medium
                )
            }
        }

        if (jobs.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(32.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.WorkHistory,
                        contentDescription = "No jobs",
                        tint = Slate400,
                        modifier = Modifier.size(48.dp)
                    )
                    Text(
                        text = stringResource(R.string.freelancerda_no_open_requests_match_your_filter),
                        fontWeight = FontWeight.Bold,
                        color = Slate700
                    )
                    Text(
                        text = stringResource(R.string.freelancerda_new_requests_will_appear_as_residents),
                        fontSize = 12.sp,
                        color = Slate500
                    )
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                // OBS-009: the Scaffold's `+` FAB floats over this list. `vertical = 4.dp` reserved
                // nothing at the bottom, so the last card sat underneath the button.
                contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 4.dp, bottom = 88.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // A refused deep link, above the offer because it is a response to something the
                // worker just did. The three cases read differently on purpose -- see the strings.
                if (opportunityLinkMessage != null) {
                    item(key = "opportunity_link_message") {
                        OpportunityLinkNotice(
                            message = opportunityLinkMessage,
                            onDismiss = onDismissOpportunityLinkMessage
                        )
                    }
                }

                // MATCH-011: the live offer first. It is the only thing on this screen with a deadline.
                if (opportunity != null) {
                    item(key = "opportunity") {
                        OpportunityCard(
                            state = opportunity,
                            onAccept = onAcceptOpportunity,
                            onDecline = onDeclineOpportunity,
                            isResponsePending = opportunityResponsePending
                        )
                    }
                }

                items(jobs, key = { it.id }) { job ->
                    WorkerJobFeedCard(
                        job = job,
                        onSelectJob = { onSelectJob(job) },
                        isAuthenticated = isAuthenticated,
                        onTriggerAuth = onTriggerAuth
                    )
                }

                item {
                    Spacer(modifier = Modifier.height(80.dp))
                }
            }
        }
    }

    if (showPauseDialog) {
        val pauseOptions = listOf(
            R.string.availability_pause_one_hour to 60L * 60 * 1000,
            R.string.availability_pause_four_hours to 4L * 60 * 60 * 1000,
            R.string.availability_pause_eight_hours to 8L * 60 * 60 * 1000,
            R.string.availability_pause_one_day to 24L * 60 * 60 * 1000,
            R.string.availability_pause_seven_days to AvailabilityPublishing.MAX_TEMPORARY_UNAVAILABILITY_MS
        )
        AlertDialog(
            onDismissRequest = { showPauseDialog = false },
            title = { Text(stringResource(R.string.availability_pause_title)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(stringResource(R.string.availability_pause_explanation))
                    pauseOptions.forEach { (label, durationMs) ->
                        TextButton(
                            onClick = {
                                showPauseDialog = false
                                onPauseAvailability(durationMs)
                            },
                            enabled = !availabilityActionPending,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(stringResource(label))
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showPauseDialog = false }) {
                    Text(stringResource(R.string.availability_pause_cancel))
                }
            }
        )
    }
}

@Composable
private fun MetricCard(
    title: String,
    amount: String,
    subtitle: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    iconTint: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = Slate800,
        border = androidx.compose.foundation.BorderStroke(1.dp, Slate700),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(8.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = iconTint,
                    modifier = Modifier.size(12.dp)
                )
                Text(
                    text = title,
                    fontSize = 10.sp,
                    color = Slate500,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Text(
                text = amount,
                fontSize = 12.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color.White,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Text(
                text = subtitle,
                fontSize = 10.sp,
                color = Slate500,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun WorkerJobFeedCard(
    job: JobPostEntity,
    onSelectJob: () -> Unit,
    isAuthenticated: Boolean,
    onTriggerAuth: (String) -> Unit
) {
    val formattedBudget = CurrencyRegion.formatMinor(job.budgetMinor)

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable {
                if (isAuthenticated) onSelectJob() else onTriggerAuth("Sign in to view job details & submit quote")
            },
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // Header: Urgency badge & Budget
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(4.dp),
                        color = if (job.urgency == "URGENT") RedDangerLight else SignalBlueLight
                    ) {
                        Text(
                            text = if (job.urgency == "URGENT") "⚡ URGENT NEED" else "📅 SCHEDULED",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (job.urgency == "URGENT") RedDanger else SignalBlue,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }

                    Surface(
                        shape = RoundedCornerShape(4.dp),
                        color = Slate100
                    ) {
                        Text(
                            text = job.category.uppercase(),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate700,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }

                Text(
                    text = formattedBudget,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = IndustrialEmeraldDark
                )
            }

            // Title
            Text(
                text = job.title,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )

            // Description
            Text(
                text = job.description,
                fontSize = 11.5.sp,
                color = Slate600,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )

            Divider(color = Slate200, thickness = 0.8.dp)

            // Footer: Resident info & Submit Quote CTA
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.LocationOn,
                        contentDescription = "District",
                        tint = Slate400,
                        modifier = Modifier.size(13.dp)
                    )
                    Text(
                        text = stringResource(R.string.freelancerda_job_district_resident_request),
                        fontSize = 10.5.sp,
                        color = Slate500,
                        fontWeight = FontWeight.Medium
                    )
                }

                Button(
                    onClick = {
                        if (isAuthenticated) {
                            onSelectJob()
                        } else {
                            onTriggerAuth("Sign in to submit a quote for '${job.title}'")
                        }
                    },
                    shape = RoundedCornerShape(6.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                    modifier = Modifier.height(30.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = if (isAuthenticated) Icons.Default.Send else Icons.Default.Lock,
                            contentDescription = "Submit Quote",
                            tint = Color.White,
                            modifier = Modifier.size(12.dp)
                        )
                        Text(
                            text = if (isAuthenticated) "Submit Quote" else "Unlock to Bid",
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
}

/**
 * One sentence explaining why a job link did not open.
 *
 * Deliberately not a dialog: a dialog blocks the feed behind it for something the worker did not ask
 * for in this session, and the feed is the useful next step in all three cases. It is a dismissible card
 * at the top of the list, so "here are other jobs" is literally the next thing on screen.
 */
@androidx.compose.runtime.Composable
private fun OpportunityLinkNotice(
    message: OpportunityLinkMessage,
    onDismiss: () -> Unit
) {
    val text = when (message) {
        OpportunityLinkMessage.NOT_ELIGIBLE -> R.string.opportunity_link_not_eligible
        OpportunityLinkMessage.JOB_CLOSED -> R.string.opportunity_link_job_closed
        OpportunityLinkMessage.INVALID -> R.string.opportunity_link_invalid
    }
    androidx.compose.material3.Surface(
        modifier = androidx.compose.ui.Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 4.dp),
        color = androidx.compose.material3.MaterialTheme.colorScheme.secondaryContainer,
        shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp)
    ) {
        androidx.compose.foundation.layout.Row(
            modifier = androidx.compose.ui.Modifier.padding(12.dp),
            verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
        ) {
            androidx.compose.material3.Text(
                text = androidx.compose.ui.res.stringResource(text),
                style = androidx.compose.material3.MaterialTheme.typography.bodyMedium,
                modifier = androidx.compose.ui.Modifier.weight(1f)
            )
            androidx.compose.material3.TextButton(onClick = onDismiss) {
                androidx.compose.material3.Text(
                    text = androidx.compose.ui.res.stringResource(R.string.opportunity_link_dismiss)
                )
            }
        }
    }
}

package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.Chat
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import android.content.Intent
import android.net.Uri
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import com.example.R
import com.example.data.db.JobPostEntity
import com.example.data.db.JobStatus
import com.example.ui.theme.*
import com.example.util.CurrencyRegion
import com.example.util.JobMoney
import com.example.util.JobStatusVocabulary
import androidx.compose.material3.MaterialTheme

@Composable
fun JobPipelineKanban(
    jobs: List<JobPostEntity>,
    onSelectJob: (JobPostEntity) -> Unit,
    onAdvanceStatus: (String, String) -> Unit,
    onOpenChat: (JobPostEntity) -> Unit,
    onOpenEscrowSheet: (JobPostEntity) -> Unit,
    onOpenQuoteComparison: (JobPostEntity) -> Unit = {},
    onCancelTask: (JobPostEntity, String) -> Unit = { _, _ -> },
    /**
     * Scenario 3: somebody on this job cannot continue. Opens the incapacity sheet for THIS job.
     *
     * It sits beside Cancel because it is the same moment for the person holding the phone -- a job that
     * cannot go on -- but it is a different action with a different consequence: cancelling closes the job
     * on the device, while this PAUSES it on the server and freezes the money. Offering only Cancel would
     * leave a resident whose worker has collapsed with the one button that does not help.
     */
    onReportIncapacity: (JobPostEntity) -> Unit = { },
    onNavigateToSite: (JobPostEntity) -> Unit = { },
    /** TASK-005: a rejected transition is surfaced here; null means nothing to report. */
    transitionError: ErrorState? = null,
    onDismissTransitionError: () -> Unit = {},
    /**
     * D-2026-11-24-48: which face of the money THIS viewer is entitled to see.
     *
     * The card is shown to both parties by the same Jobs tab, and before this it rendered one money
     * block for everyone -- a line labelled "Trust & Safety Platform Fee (~10%)" next to
     * `job.platformFeeMinor`, and a "Total Escrow Amount". That is a customer-surcharge view. Under the
     * approved policy the CUSTOMER pays labour + materials with no fee at all, so showing them a fee
     * line tells them they are being charged one. The WORKER pays 5% + 5% of labour, and needs to see
     * both components and what they take home.
     *
     * A per-JOB decision, not a screen-wide one, and it is made from the uid rather than from a
     * caller-supplied boolean: one person can be the worker on one job and the customer on another, so
     * a single flag for the whole list would show the wrong face for some cards. Null (nobody signed in)
     * falls back to the customer face, which is the safe direction -- telling a customer about deductions
     * they do not pay is worse than telling a worker about a fee they already know.
     */
    viewerUid: String? = null,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    // AUDIT-W-NAV: open a geo: intent for the job's district; the caller may add its own handling.
    val navigateByDistrict: (JobPostEntity) -> Unit = { job ->
        if (job.district.isNotBlank()) {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=${job.district}"))
            try {
                context.startActivity(intent)
            } catch (_: Exception) {
                // No maps application installed: the caller's fallback still runs.
            }
        }
        onNavigateToSite(job)
    }

    val statuses = listOf("Requested", "Accepted", "In Progress", "Review", "Completed")
    var selectedTabStatus by remember { mutableStateOf("In Progress") }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surfaceVariant)
    ) {
        // TASK-005: previously a rejected status change was invisible — the boundary returned
        // false, the ViewModel returned silently, and the pipeline looked like it ignored the tap.
        if (transitionError != null) {
            Box(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                InlineErrorBanner(
                    state = transitionError,
                    modifier = Modifier.padding(end = 28.dp)
                )
                Text(
                    text = stringResource(R.string.kanban_dismiss),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .clickable { onDismissTransitionError() }
                )
            }
        }
        // Pipeline Stage Tab Header
        ScrollableTabRow(
            selectedTabIndex = statuses.indexOf(selectedTabStatus).coerceAtLeast(0),
            edgePadding = 14.dp,
            containerColor = MaterialTheme.colorScheme.surface,
            contentColor = SignalBlue,
            divider = { HorizontalDivider(thickness = 1.dp, color = Slate200) }
        ) {
            statuses.forEach { status ->
                val count = jobs.count { it.status.equals(status, ignoreCase = true) }
                Tab(
                    selected = selectedTabStatus == status,
                    onClick = { selectedTabStatus = status },
                    text = {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = status,
                                fontSize = 12.sp,
                                fontWeight = if (selectedTabStatus == status) FontWeight.Bold else FontWeight.Medium,
                                color = if (selectedTabStatus == status) SignalBlue else Slate600
                            )
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (selectedTabStatus == status) SignalBlue else Slate100
                            ) {
                                Text(
                                    text = stringResource(R.string.kanban_count),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (selectedTabStatus == status) Color.White else Slate700,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                )
                            }
                        }
                    }
                )
            }
        }

        // Job List for Selected Status Pipeline
        // N4: group by the canonical status and compare LABELS, not raw stored strings.
        //
        // This used to be `it.status.equals(selectedTabStatus, ignoreCase = true)`, comparing a
        // stored value against a display label. A row stored as "POSTED" therefore never appeared
        // in the "Requested" column, and the canonical values ("ACCEPTED", "IN_PROGRESS",
        // "COMPLETED") matched none of the five "In Progress" / "Review" columns either. Jobs were
        // invisible even when they existed, on top of every transition being refused.
        val filteredJobs = jobs.filter {
            JobStatusVocabulary.displayLabel(it.status).equals(selectedTabStatus, ignoreCase = true)
        }

        if (filteredJobs.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(32.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(
                        imageVector = Icons.Default.WorkOutline,
                        contentDescription = "Empty",
                        tint = Slate400,
                        modifier = Modifier.size(36.dp)
                    )
                    Text(
                        text = stringResource(R.string.kanban_no_jobs_in_selectedtabstatus_pipeline_stage),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Slate500,
                        modifier = Modifier.padding(top = 8.dp)
                    )
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp),
                contentPadding = PaddingValues(top = 10.dp, bottom = 90.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(filteredJobs, key = { it.id }) { job ->
                    JobPipelineCard(
                        job = job,
                        onSelectJob = { onSelectJob(job) },
                        onAdvanceStatus = { nextStatus -> onAdvanceStatus(job.id, nextStatus) },
                        onOpenChat = { onOpenChat(job) },
                        onOpenEscrowSheet = { onOpenEscrowSheet(job) },
                        onOpenQuoteComparison = { onOpenQuoteComparison(job) },
                        onCancelTask = { cancelledJob, reason -> onCancelTask(cancelledJob, reason) },
                        onReportIncapacity = { onReportIncapacity(it) },
                        viewerUid = viewerUid
                    )
                }
            }
        }
    }
}

@Composable
fun JobPipelineCard(
    job: JobPostEntity,
    onSelectJob: () -> Unit,
    onAdvanceStatus: (String) -> Unit,
    onOpenChat: () -> Unit,
    onOpenEscrowSheet: () -> Unit,
    onOpenQuoteComparison: () -> Unit = {},
    onCancelTask: (JobPostEntity, String) -> Unit = { _, _ -> },
    onReportIncapacity: (JobPostEntity) -> Unit = { },
    /** The signed-in uid, so the card can tell whether THIS viewer is the worker on THIS job. */
    viewerUid: String? = null
) {
    var isPricingExpanded by remember { mutableStateOf(false) }
    var isCancelDialogOpen by remember { mutableStateOf(false) }
    var cancelReason by remember { mutableStateOf("") }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(8.dp)),
        shape = RoundedCornerShape(8.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surface,
            contentColor = MaterialTheme.colorScheme.onSurface
        )
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp)
        ) {
            // Category, Labor-Only & Escrow Badges
            val isLaborOnly = job.materialsProvidedBy == "RESIDENT" || job.materialsProvidedBy == "NONE_NEEDED"

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        shape = RoundedCornerShape(4.dp),
                        color = Slate100,
                        border = androidx.compose.foundation.BorderStroke(1.dp, Slate200)
                    ) {
                        Text(
                            text = job.category.uppercase(),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 0.5.sp,
                            color = Slate700,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }

                    if (isLaborOnly) {
                        Surface(
                            shape = RoundedCornerShape(4.dp),
                            color = Color(0xFFEFF6FF),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFF93C5FD))
                        ) {
                            Text(
                                text = stringResource(R.string.kanban_labor_only),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color(0xFF1D4ED8),
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                }

                // Escrow status badge
                val (escrowBadgeText, escrowBadgeBg, escrowBadgeFg) = when (job.escrowStatus) {
                    "FUNDS_LOCKED_IN_ESCROW" -> Triple("🔒 ESCROW LOCKED", IndustrialEmeraldLight, IndustrialEmeraldDark)
                    "PROOF_SUBMITTED" -> Triple("📷 PROOF SUBMITTED", AmberUrgentLight, AmberUrgent)
                    "RELEASED_TO_WORKER" -> Triple("✅ PAID & RELEASED", IndustrialEmeraldLight, IndustrialEmeraldDark)
                    "WORK_IN_PROGRESS" -> Triple("⚡ IN PROGRESS", SignalBlueLight, SignalBlueDark)
                    else -> Triple("⏳ QUOTE PENDING", Slate100, Slate700)
                }

                Surface(
                    shape = RoundedCornerShape(4.dp),
                    color = escrowBadgeBg,
                    border = androidx.compose.foundation.BorderStroke(1.dp, escrowBadgeFg.copy(alpha = 0.5f))
                ) {
                    Text(
                        text = escrowBadgeText,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = escrowBadgeFg,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }
            }

            // Title & Description
            Text(
                text = job.title,
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.padding(top = 6.dp)
            )

            Text(
                text = job.description,
                fontSize = 12.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 4.dp)
            )

            // Assigned Provider Info & Price
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp)
                    .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(6.dp))
                    .padding(8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Person,
                        contentDescription = "Provider",
                        tint = SignalBlue,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = job.assignedProviderName ?: "Awaiting Provider Accept...",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (job.assignedProviderName != null) MaterialTheme.colorScheme.onSurface else Slate500
                    )
                }

                Text(
                    text = CurrencyRegion.formatMinor(job.grandTotalMinor),
                    fontSize = 14.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = IndustrialEmeraldDark
                )
            }

            // Transparent Pricing Breakdown Trigger Toggle
            Surface(
                onClick = { isPricingExpanded = !isPricingExpanded },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                shape = RoundedCornerShape(4.dp),
                color = Color.Transparent,
                border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.ReceiptLong,
                            contentDescription = "Receipt",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = if (isLaborOnly) "Labor-Only Cost Ledger" else "Transparent Cost Ledger",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Icon(
                        imageVector = if (isPricingExpanded) Icons.Default.KeyboardArrowUp else Icons.Default.KeyboardArrowDown,
                        contentDescription = "Expand",
                        tint = Slate500,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }

            if (isPricingExpanded) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp)
                        .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(6.dp))
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(text = stringResource(R.string.kanban_labor_job_laborhours_hrs), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(text = CurrencyRegion.formatMinor(job.laborTotalMinor), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
                    }
                    if (!isLaborOnly) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(text = stringResource(R.string.kanban_materials_receipts_0_markup), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(text = CurrencyRegion.formatMinor(job.materialsSubtotalMinor), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
                        }
                    } else {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(text = stringResource(R.string.kanban_materials_customer_provides_all), fontSize = 11.sp, color = SignalBlueDark, fontWeight = FontWeight.Bold)
                            Text(text = CurrencyRegion.format(0.0), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = SignalBlueDark)
                        }
                    }
                    // ===================== WHOSE MONEY IS THIS? (D-2026-11-24-48) =====================
                    // Two faces, never one. The block used to render a "Trust & Safety Platform Fee"
                    // line and `job.platformFeeMinor` to whoever was looking -- a customer-surcharge view
                    // shown to the customer, who under this policy pays no fee at all.
                    val laborMinor = job.laborTotalMinor?.takeIf { it >= 0L }
                    // The worker on THIS job, by uid. Legacy rows mirror the uid into
                    // `assignedProviderUid`; a row without one is a job nobody has been assigned, so
                    // there is no worker face to show and the customer face is correct.
                    val viewerIsWorkerOnThisJob =
                        viewerUid != null && job.assignedProviderUid != null && job.assignedProviderUid == viewerUid
                    val breakdown = if (viewerIsWorkerOnThisJob && laborMinor != null) {
                        JobMoney.workerFeeBreakdown(laborMinor)
                    } else null
                    if (breakdown != null) {
                        // THE WORKER'S VIEW: labour, then the two deductions separately (the policy
                        // requires both to stay identifiable), then what they actually receive.
                        MoneyLine(stringResource(R.string.kanban_labor_label), breakdown.laborEarningsMinor)
                        MoneyLine(stringResource(R.string.kanban_commission_5pct), -breakdown.commissionMinor)
                        MoneyLine(stringResource(R.string.kanban_maintenance_5pct), -breakdown.maintenanceMinor)
                        HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp), color = MaterialTheme.colorScheme.outline)
                        MoneyLine(stringResource(R.string.kanban_you_receive), breakdown.expectedNetEarningsMinor, emphasised = true)
                        // Materials are the worker's money too, and are outside the fee base, so they are
                        // added after the deductions rather than reduced by them.
                        if (!isLaborOnly && job.materialsSubtotalMinor?.let { it > 0L } == true) {
                            MoneyLine(stringResource(R.string.kanban_materials_reimbursed), job.materialsSubtotalMinor)
                        }
                    } else {
                        // THE CUSTOMER'S VIEW: what they pay, with no fee line. `grandTotal` already
                        // equals labour + materials; there is no surcharge to disclose because none is
                        // charged. A legacy row that still carries one is not disguised -- the total is
                        // shown as stored, and `job.platformFeeMinor` is not presented as a current charge.
                        MoneyLine(stringResource(R.string.kanban_total_escrow_amount), job.grandTotalMinor, emphasised = true)
                    }
                }
            }

            // Action Row: In-App Chat, MoMo Escrow Sheet, and Pipeline Status Advance
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                OutlinedButton(
                    onClick = onOpenChat,
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(6.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, SignalBlue),
                    contentPadding = PaddingValues(vertical = 6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Chat,
                        contentDescription = "Chat",
                        tint = SignalBlue,
                        modifier = Modifier.size(14.dp)
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(text = stringResource(R.string.kanban_chat), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = SignalBlue)
                }

                Button(
                    onClick = onOpenEscrowSheet,
                    modifier = Modifier.weight(1.3f),
                    shape = RoundedCornerShape(6.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue),
                    contentPadding = PaddingValues(vertical = 6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Security,
                        contentDescription = "Escrow",
                        modifier = Modifier.size(14.dp)
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(text = stringResource(R.string.kanban_momo_escrow), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }

                // N4: offer only a move the secured boundary will actually authorise.
                //
                // The previous mapping walked the five board labels (Requested -> Accepted ->
                // In Progress -> Review -> Completed) and sent them to transitionJobStatus. Three
                // things were wrong with that at once: the labels are not JobStatus values so
                // fromValue() returned null; the state machine has no direct POSTED -> ACCEPTED or
                // ACCEPTED -> IN_PROGRESS edge; and IN_PROGRESS -> COMPLETED is the assigned
                // worker's action, which the resident can never perform (see
                // JobStatusAuthorizationSecurityTest, TEST "authorization rejects a transition the
                // state machine considers legal"). Every one of those taps failed.
                //
                // The resident's real, authorised move is acceptance while the job is still being
                // set up. Work progress and completion belong to the worker and the escrow flow, so
                // the button is simply not offered for them rather than failing when pressed.
                // Each tap advances exactly ONE legal edge. The board's five columns collapse a
                // twelve-state machine, so a single "Requested -> Accepted" jump is not an edge at
                // all and is refused by the state machine. The owner's real path is
                // POSTED -> QUOTING -> WORKER_SELECTED -> ACCEPTED, so the button walks it one step
                // at a time and every step is one the owner is authorised to make.
                val canonicalStatus = JobStatusVocabulary.canonical(job.status)
                val nextStatus: String? = when (canonicalStatus) {
                    JobStatus.DRAFT, JobStatus.POSTED -> JobStatus.QUOTING.value
                    JobStatus.QUOTING -> JobStatus.WORKER_SELECTED.value
                    JobStatus.WORKER_SELECTED -> JobStatus.ACCEPTED.value
                    else -> null
                }

                if (canonicalStatus == JobStatus.POSTED || canonicalStatus == JobStatus.QUOTING) {
                    OutlinedButton(
                        onClick = onOpenQuoteComparison,
                        modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                        shape = RoundedCornerShape(6.dp),
                        border = androidx.compose.foundation.BorderStroke(1.dp, SignalBlue)
                    ) {
                        Icon(
                            imageVector = Icons.Default.People,
                            contentDescription = "Quotes",
                            modifier = Modifier.size(14.dp),
                            tint = SignalBlue
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(text = stringResource(R.string.kanban_compare_quotes_2), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = SignalBlue)
                    }
                }

                if (nextStatus != null) {
                    Button(
                        onClick = {
                            if (nextStatus == "In Progress" && job.escrowStatus != "FUNDS_LOCKED_IN_ESCROW" && job.escrowStatus != "WORK_IN_PROGRESS") {
                                onOpenEscrowSheet()
                            } else {
                                onAdvanceStatus(nextStatus)
                            }
                        },
                        modifier = Modifier.weight(1.1f),
                        shape = RoundedCornerShape(6.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = IndustrialEmerald),
                        contentPadding = PaddingValues(vertical = 6.dp)
                    ) {
                        Text(
                            text = if (nextStatus == "In Progress" && job.escrowStatus != "FUNDS_LOCKED_IN_ESCROW" && job.escrowStatus != "WORK_IN_PROGRESS") "Lock Escrow" else "Next",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            // AUDIT-C-CANCEL: client self-service cancellation. The button is a visibility
            // affordance only — the repository's secured transitionJobStatus boundary still
            // decides authentication, ownership, cancellable-state legality, and audit.
            // N4: decide this from the canonical status. The old list mixed both vocabularies and
            // still missed values, so a row stored as "POSTED" was not offered a Cancel button.
            val isCancellableStatus = JobStatusVocabulary.canonical(job.status)?.let { status ->
                status != JobStatus.CANCELLED && status != JobStatus.COMPLETED &&
                    status != JobStatus.PAYMENT_RELEASED && status != JobStatus.EXPIRED
            } ?: false
            val isTerminalStatus = !isCancellableStatus
            if (isCancellableStatus && !isTerminalStatus) {
                // Scenario 3: placed ABOVE Cancel on purpose. If someone has collapsed, the action that
                // pauses the job and freezes the money is the right one; Cancel is the one that only closes
                // it on this device. Ordering the destructive-but-unhelpful button first invites the wrong tap.
                OutlinedButton(
                    onClick = { onReportIncapacity(job) },
                    modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                    shape = RoundedCornerShape(6.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFB45309)),
                    contentPadding = PaddingValues(vertical = 6.dp)
                ) {
                    Text(
                        text = stringResource(R.string.incapacity_open_action),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFFB45309)
                    )
                }
                OutlinedButton(
                    onClick = { isCancelDialogOpen = true },
                    modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                    shape = RoundedCornerShape(6.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFDC2626)),
                    contentPadding = PaddingValues(vertical = 6.dp)
                ) {
                    Text(text = stringResource(R.string.kanban_cancel_job), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFFDC2626))
                }
            }
            if (isCancelDialogOpen) {
                AlertDialog(
                    onDismissRequest = { isCancelDialogOpen = false },
                    title = { Text(stringResource(R.string.kanban_cancel_this_job), fontSize = 15.sp, fontWeight = FontWeight.Bold) },
                    text = {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                "Cancelling closes this job on your device. It does not contact the server, so " +
                                    "it does not move money: if you have already paid into escrow, that payment " +
                                    "is NOT refunded here. A refund needs an operator to review the case.",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            OutlinedTextField(
                                value = cancelReason,
                                onValueChange = { cancelReason = it },
                                label = { Text(stringResource(R.string.kanban_reason_optional), fontSize = 11.sp) },
                                modifier = Modifier.fillMaxWidth(),
                                maxLines = 3
                            )
                        }
                    },
                    confirmButton = {
                        Button(
                            onClick = {
                                isCancelDialogOpen = false
                                onCancelTask(job, cancelReason.trim())
                                cancelReason = ""
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                        ) {
                            Text(stringResource(R.string.kanban_confirm_cancel), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { isCancelDialogOpen = false }) {
                            Text(stringResource(R.string.kanban_keep_job), fontSize = 11.sp)
                        }
                    }
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuoteComparisonSheet(
    job: JobPostEntity,
    quotes: List<com.example.data.db.JobQuoteEntity>,
    onAcceptQuote: (com.example.data.repository.QuoteApproval) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    responseMessage: String? = null,
    canDecide: Boolean = false,
    onRejectQuote: ((com.example.data.repository.QuoteApproval) -> Unit)? = null
) {
    val context = LocalContext.current
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.6f)
    ) {
        Column(
            modifier = modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp)
        ) {
            Text(
                text = stringResource(R.string.kanban_compare_quotes),
                fontSize = 12.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 1.sp,
                color = SignalBlue
            )
            Text(
                text = job.title,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900,
                modifier = Modifier.padding(bottom = 16.dp)
            )

            Text(stringResource(R.string.quote_selection_unfunded_terms), fontSize = 12.sp, color = Slate600)
            if (responseMessage != null) {
                Text(responseMessage, color = Color(0xFF9B3D00), fontSize = 13.sp,
                    modifier = Modifier.padding(bottom = 8.dp))
            }
            if (quotes.isEmpty()) {
                Box(
                    modifier = Modifier.fillMaxWidth().padding(32.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = stringResource(R.string.kanban_no_quotes_received_yet),
                        fontSize = 13.sp,
                        color = Slate500
                    )
                }
            } else {
                quotes.forEach { quote ->
                    val displayedTerms = com.example.data.repository.QuoteApproval.from(quote)
                    val isAccepted = quote.status == "ACCEPTED"
                    val isRejected = quote.status == "REJECTED"
                    val usableAmount = quote.status != "AMOUNT_REVIEW_REQUIRED" &&
                        com.example.util.QuoteMoney.isUsable(displayedTerms.totalMinor, displayedTerms.rateMinor, displayedTerms.hours)

                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = when {
                            isAccepted -> Color(0xFFE8F5E9)
                            isRejected -> Color(0xFFFBE9E7)
                            else -> MaterialTheme.colorScheme.surfaceVariant
                        },
                        border = androidx.compose.foundation.BorderStroke(
                            1.dp,
                            when {
                                isAccepted -> Color(0xFF4CAF50)
                                isRejected -> Color(0xFFE57373)
                                else -> Slate200
                            }
                        ),
                        modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp)
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = displayedTerms.workerName,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Slate900
                                )
                                when {
                                    quote.status == "AMOUNT_REVIEW_REQUIRED" -> Text(stringResource(R.string.kanban_needs_review), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Slate500)
                                    isAccepted -> Text(stringResource(R.string.kanban_accepted), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFF4CAF50))
                                    isRejected -> Text(stringResource(R.string.kanban_declined), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFFE57373))
                                    else -> Text(stringResource(R.string.kanban_pending), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Slate500)
                                }
                            }

                            // AUDIT-W-NAV: Navigate to site button
                            Button(
                                onClick = {
                                    if (job.district.isNotBlank()) {
                                        val intent = Intent(
                                            Intent.ACTION_VIEW,
                                            Uri.parse("geo:0,0?q=${job.district}")
                                        )
                                        try {
                                            context.startActivity(intent)
                                        } catch (_: Exception) {
                                            // No maps application installed.
                                        }
                                    }
                                },
                                modifier = Modifier.padding(start = 8.dp, top = 4.dp),
                                enabled = job.status == JobStatus.ACCEPTED.value
                            ) {
                                Text(
                                    text = stringResource(R.string.kanban_navigate),
                                    style = MaterialTheme.typography.labelLarge
                                )
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column {
                                    Text(stringResource(R.string.kanban_rate), fontSize = 10.sp, color = Slate500, fontWeight = FontWeight.Bold)
                                    Text(
                                        if (usableAmount) "${displayedTerms.rateMinor?.let(com.example.util.Money::formatUgx) ?: "Needs review"}/hr"
                                        else "Needs review",
                                        fontSize = 12.sp,
                                        color = Slate800
                                    )
                                }
                                Column {
                                    Text(stringResource(R.string.kanban_hours), fontSize = 10.sp, color = Slate500, fontWeight = FontWeight.Bold)
                                    Text(if (usableAmount) "${displayedTerms.hours}hrs" else "Needs review", fontSize = 12.sp, color = Slate800)
                                }
                                Column {
                                    Text(stringResource(R.string.kanban_total), fontSize = 10.sp, color = Slate500, fontWeight = FontWeight.Bold)
                                    val totalLabel = if (!usableAmount)
                                        "Amount needs review — request a new quote"
                                    else displayedTerms.totalMinor?.let(com.example.util.Money::formatUgx) ?: "Amount needs review"
                                    Text(totalLabel, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = IndustrialEmeraldDark)
                                }
                            }

                            if (displayedTerms.notes.isNotBlank()) {
                                Text(
                                    text = displayedTerms.notes,
                                    fontSize = 11.sp,
                                    color = Slate600,
                                    modifier = Modifier.padding(top = 6.dp)
                                )
                            }

                            if (quote.status == "PENDING") {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(top = 10.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    OutlinedButton(
                                        onClick = { onRejectQuote?.invoke(displayedTerms) },
                                        enabled = canDecide && onRejectQuote != null,
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(6.dp)
                                    ) {
                                        Text(stringResource(R.string.kanban_decline), fontSize = 11.sp)
                                    }
                                    Button(
                                        onClick = { onAcceptQuote(displayedTerms) },
                                        modifier = Modifier.weight(1f),
                                        enabled = usableAmount && canDecide,
                                        shape = RoundedCornerShape(6.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4CAF50))
                                    ) {
                                        Text(stringResource(R.string.kanban_accept), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * One label/amount row in a money block.
 *
 * Exists so the customer and worker faces share a single layout instead of two near-copies that drift:
 * the previous code wrote the same `Row(...) { Text(label); Text(amount) }` out by hand per line, and
 * the fee line survived a policy change precisely because nothing forced the pair to be reconsidered.
 *
 * A negative amount renders with a leading minus sign (the worker's deductions) and a positive one does
 * not, so "5,000" and "-5,000" cannot be confused for each other at a glance.
 */
@Composable
private fun MoneyLine(label: String, amountMinor: Long?, emphasised: Boolean = false) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = label,
            fontSize = if (emphasised) 12.sp else 11.sp,
            fontWeight = if (emphasised) FontWeight.Bold else FontWeight.Normal,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            text = CurrencyRegion.formatMinor(amountMinor),
            fontSize = if (emphasised) 12.sp else 11.sp,
            fontWeight = if (emphasised) FontWeight.ExtraBold else FontWeight.SemiBold,
            color = if (emphasised) IndustrialEmeraldDark else MaterialTheme.colorScheme.onSurface
        )
    }
}

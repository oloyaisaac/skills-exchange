package com.example.ui.components

import com.example.data.remote.ReportCategories
import com.example.data.remote.WorkerPerformanceCardState

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.example.R
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.db.ServiceProviderEntity
import com.example.data.db.ReportEntity
import com.example.ui.theme.*
import com.example.util.LocalIds
import com.example.util.ShareHelper
import androidx.compose.material3.MaterialTheme

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProviderDetailSheet(
    provider: ServiceProviderEntity,
    /**
     * GAP-007: block this person. Defaulted to a no-op like every other action here, so a host that
     * has not wired blocking still renders the profile rather than crashing on a missing lambda.
     */
    onBlockUser: (uid: String, reason: String) -> Unit = { _, _ -> },
    /** GAP-007: what the last block attempt returned, or null while there is nothing to say. */
    blockOutcome: String? = null,
    blockIsError: Boolean = false,
    /**
     * GAP-007: clear a block outcome.
     *
     * A block outcome is shown ON this sheet, so it must be cleared when the profile closes --
     * otherwise the next person the user opens greets them with "Blocked." about somebody else.
     */
    onDismissBlockOutcome: () -> Unit = {},
    districtJobStats: Map<String, Int> = emptyMap(),
    /** Server-backed performance state: loading, unavailable, or a real result including zero counts. */
    performanceState: WorkerPerformanceCardState? = null,
    onRetryPerformance: () -> Unit = {},
    onRequestJob: (ServiceProviderEntity) -> Unit,
    onReportUser: (ReportEntity) -> Unit = {},
    // R10-P2-02: the server's acknowledgement (or refusal) for the last report.
    reportMessage: String? = null,
    reportIsError: Boolean = false,
    onDismissReportMessage: () -> Unit = {},
    isAuthenticated: Boolean = false,
    onTriggerAuth: (String) -> Unit = {},
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val canonicalMainSkill = ProviderCardPresenter.resolveCanonicalMainSkill(provider)
    var isReportDialogOpen by remember { mutableStateOf(false) }
    // GAP-007: scoped to this sheet. Closing the profile closes the block prompt, so a block cannot
    // be left armed over the next person the user opens.
    var isBlockSheetOpen by remember { mutableStateOf(false) }
    var reportReason by remember { mutableStateOf("") }
    var reportDescription by remember { mutableStateOf("") }

    // R10-P2-02: the server's answer about the report — a report nobody confirms is not filed.
    if (!reportMessage.isNullOrBlank()) {
        AlertDialog(
            onDismissRequest = onDismissReportMessage,
            title = { Text(if (reportIsError) "Report not filed" else "Report received") },
            text = {
                Text(
                    text = reportMessage,
                    fontSize = 12.sp,
                    color = if (reportIsError) MaterialTheme.colorScheme.error else Slate600
                )
            },
            confirmButton = {
                Button(onClick = onDismissReportMessage) { Text("OK") }
            }
        )
    }

    // GAP-007: the block confirmation.
    //
    // A sheet rather than an immediate action on the button, because a block is unilateral and takes
    // effect at once: the person disappears from the user's feed and the two can no longer quote each
    // other's jobs. A one-tap irreversible-feeling action on a profile screen is how people block
    // someone by accident, so the reason is asked for and the consequence is stated before it lands.
    if (isBlockSheetOpen) {
        BlockUserSheet(
            displayName = provider.name,
            onConfirm = { reason ->
                isBlockSheetOpen = false
                onBlockUser(provider.id, reason)
            },
            onDismiss = { isBlockSheetOpen = false }
        )
    }

    if (isReportDialogOpen) {
        AlertDialog(
            onDismissRequest = { isReportDialogOpen = false },
            title = { Text(stringResource(R.string.provdet_report_user)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    // R10-P2-02: the category is one the server accepts, chosen from a list rather
                    // than typed — a free-text reason cannot drive a priority or an SLA.
                    Text(stringResource(R.string.provdet_why_are_you_reporting_provider_name, provider.name), fontSize = 12.sp, color = Slate600)
                    ReportCategories.ALL.forEach { category ->
                        FilterChip(
                            selected = reportReason == category,
                            onClick = { reportReason = category },
                            label = { Text(ReportCategories.label(category), fontSize = 12.sp) }
                        )
                    }
                    OutlinedTextField(
                        value = reportDescription,
                        onValueChange = { reportDescription = it },
                        label = { Text(stringResource(R.string.provdet_what_happened_required)) },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (reportReason.isNotBlank()) {
                            onReportUser(
                                ReportEntity(
                                    id = LocalIds.of("report"),
                                    reportedBy = "",
                                    reportedUserId = provider.id,
                                    reportedUserName = provider.name,
                                    reason = reportReason,
                                    description = reportDescription
                                )
                            )
                            isReportDialogOpen = false
                            reportReason = ""
                            reportDescription = ""
                        }
                    },
                    // A report needs a category and a sentence: the server refuses anything shorter.
                    enabled = reportReason.isNotBlank() && reportDescription.trim().length >= 10
                ) {
                    Text(stringResource(R.string.provdet_submit_report))
                }
            },
            dismissButton = {
                OutlinedButton(onClick = { isReportDialogOpen = false }) {
                    Text(stringResource(R.string.provdet_cancel))
                }
            }
        )
    } // AlertDialog

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.6f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp)
        ) {
            // Header Info
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = provider.name,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Slate900
                        )
                        IconButton(
                            onClick = {
                                ShareHelper.shareProviderProfile(
                                    context = context,
                                    name = provider.name,
                                    skill = canonicalMainSkill,
                                    district = provider.neighborhood
                                )
                            },
                            // R12-P2-04: 48dp touch target for the share action.
                            modifier = Modifier.size(48.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Share,
                                contentDescription = "Share Profile",
                                tint = SignalBlue,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                    Text(
                        text = if (canonicalMainSkill != null) {
                            stringResource(R.string.provider_card_main_skill, canonicalMainSkill)
                        } else {
                            stringResource(R.string.provider_card_skill_unavailable)
                        },
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = SignalBlue
                    )
                    Text(
                        text = if (provider.neighborhood.isNotBlank()) {
                            stringResource(R.string.provdet_provider_area, provider.neighborhood)
                        } else {
                            stringResource(R.string.provdet_area_unavailable)
                        },
                        fontSize = 12.sp,
                        color = Slate600,
                        modifier = Modifier.padding(top = 2.dp)
                    )
                }
            }

            // Do not turn cached KYC flags, resident labels, or a default MoMo preference into a
            // public approval/payment-readiness claim. No privacy-safe current verification result
            // is wired to this profile yet.
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp),
                shape = RoundedCornerShape(6.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
                border = androidx.compose.foundation.BorderStroke(1.dp, Slate200)
            ) {
                Text(
                    text = stringResource(R.string.provider_card_verification_unconfirmed),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                    color = Slate600,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp)
                )
            }

            HorizontalDivider(
                modifier = Modifier.padding(vertical = 14.dp),
                thickness = 1.dp,
                color = Slate200
            )

            // Bio & Background
            Text(
                text = stringResource(R.string.provdet_about_neighbor_provider),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Slate500,
                letterSpacing = 0.5.sp
            )
            Text(
                text = provider.bio,
                fontSize = 13.sp,
                color = Slate700,
                lineHeight = 18.sp,
                modifier = Modifier.padding(top = 4.dp)
            )

            // Never show demo or masked phone numbers as this provider's verified contact.
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp),
                shape = RoundedCornerShape(8.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
                border = androidx.compose.foundation.BorderStroke(1.dp, Slate200)
            ) {
                Text(
                    text = stringResource(R.string.provdet_contact_unavailable),
                    fontSize = 12.sp,
                    color = Slate600,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
                )
            }

            // LOC-004: Public Location Privacy & District-Level Job Aggregation
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp),
                shape = RoundedCornerShape(8.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
                border = androidx.compose.foundation.BorderStroke(1.dp, Slate200)
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = stringResource(R.string.provdet_district_work_history_coverage),
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate500,
                            letterSpacing = 0.5.sp
                        )
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                            Icon(Icons.Default.Shield, contentDescription = null, tint = Emerald600, modifier = Modifier.size(11.dp))
                            Text(stringResource(R.string.provdet_address_privacy_protected), fontSize = 10.sp, color = Emerald600, fontWeight = FontWeight.Bold)
                        }
                    }

                    // Requirement 40: the record that "4.9 (42)" does not carry.
                    //
                    // THREE NUMBERS, EACH LABELLED AS ITSELF. Completions, cancellations by the customer
                    // and cancellations by the worker are separate facts. A single "success rate" would
                    // hide the distinction that matters most here: in this market a resident commonly
                    // books several people and picks one, and those cancellations are not the worker's
                    // fault. `getWorkerPerformance` keeps them apart and excludes the customer's from the
                    // rate, so this section must not recombine them into one number.
                    //
                    // A HIDDEN RATE STAYS HIDDEN. Below five decided jobs the server declines to compute
                    // one; the note it returns is rendered instead of a percentage, because a worker with
                    // one completed job showing "100%" will collapse on their second.
                    val perf = (performanceState as? WorkerPerformanceCardState.Loaded)?.performance
                    if (perf != null) {
                        val performanceScopeIsExact = perf.scope == "every decided job"
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Surface(
                                color = Blue50,
                                shape = RoundedCornerShape(6.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Column(modifier = Modifier.padding(8.dp)) {
                                    Text(
                                        text = stringResource(
                                            if (performanceScopeIsExact) R.string.performance_completed
                                            else R.string.performance_completed_bounded
                                        ),
                                        fontSize = 10.sp,
                                        color = Slate600
                                    )
                                    Text(
                                        text = perf.completed.toString(),
                                        fontSize = 15.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Slate900
                                    )
                                    Text(
                                        text = if (perf.completionShown) {
                                            stringResource(
                                                if (performanceScopeIsExact) R.string.performance_rate
                                                else R.string.performance_rate_bounded,
                                                perf.completionPercent ?: 0
                                            )
                                        } else {
                                            // The server's own sentence. It explains the threshold rather
                                            // than leaving an unexplained dash.
                                            perf.completionNote
                                        },
                                        fontSize = 10.sp,
                                        color = Slate500
                                    )
                                }
                            }
                            if (perf.cancelledByCustomer > 0) {
                                Surface(
                                    color = Slate100,
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(modifier = Modifier.padding(8.dp)) {
                                        Text(
                                            text = stringResource(
                                                if (performanceScopeIsExact) R.string.performance_customer_cancelled
                                                else R.string.performance_customer_cancelled_bounded
                                            ),
                                            fontSize = 10.sp,
                                            color = Slate600
                                        )
                                        Text(
                                            text = perf.cancelledByCustomer.toString(),
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Slate800
                                        )
                                        // Said explicitly, because a number that looks like a black mark
                                        // is not one: this is the customer changing their mind.
                                        Text(
                                            text = stringResource(R.string.performance_not_counted),
                                            fontSize = 10.sp,
                                            color = Slate500
                                        )
                                    }
                                }
                            }
                            if (perf.cancelledByWorker > 0) {
                                Surface(
                                    color = Slate100,
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(modifier = Modifier.padding(8.dp)) {
                                        Text(
                                            text = stringResource(
                                                if (performanceScopeIsExact) R.string.performance_worker_cancelled
                                                else R.string.performance_worker_cancelled_bounded
                                            ),
                                            fontSize = 10.sp,
                                            color = Slate600
                                        )
                                        Text(
                                            text = perf.cancelledByWorker.toString(),
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Slate800
                                        )
                                    }
                                }
                            }
                        }
                    } else if (performanceState == WorkerPerformanceCardState.Unavailable) {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = stringResource(R.string.provider_card_rating_unavailable),
                                fontSize = 11.sp,
                                color = Slate500
                            )
                            Text(
                                text = stringResource(R.string.provider_card_jobs_unavailable),
                                fontSize = 11.sp,
                                color = Slate500
                            )
                            TextButton(onClick = onRetryPerformance) {
                                Text(
                                    text = stringResource(R.string.provider_card_retry_performance),
                                    fontSize = 11.sp
                                )
                            }
                        }
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = stringResource(R.string.provider_card_rating_loading),
                                fontSize = 11.sp,
                                color = Slate500
                            )
                            Text(
                                text = stringResource(R.string.provider_card_jobs_loading),
                                fontSize = 11.sp,
                                color = Slate500
                            )
                        }
                    }

                    if (districtJobStats.isNotEmpty()) {
                        val topDistricts = districtJobStats.entries.sortedByDescending { it.value }.take(3)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            topDistricts.forEach { (district, count) ->
                                val isPrimary = district == provider.neighborhood
                                Surface(
                                    color = if (isPrimary) Blue50 else Slate100,
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Column(modifier = Modifier.padding(8.dp)) {
                                        Text(
                                            text = district,
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = if (isPrimary) SignalBlue else Slate800
                                        )
                                        Text(
                                            text = if (isPrimary) "Primary • $count jobs" else "$count jobs completed",
                                            fontSize = 10.sp,
                                            color = Slate600
                                        )
                                    }
                                }
                            }
                        }
                    } else {
                        Text(
                            text = stringResource(R.string.provdet_no_job_history_yet_in_records),
                            fontSize = 11.sp,
                            color = Slate500,
                            modifier = Modifier.padding(vertical = 8.dp)
                        )
                    }
                }
            }

            // Local endorsement rows are not the admin-approved, per-service verification source.
            Text(
                text = stringResource(R.string.provdet_verified_skills_title),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Slate500,
                letterSpacing = 0.5.sp,
                modifier = Modifier.padding(top = 16.dp)
            )
            Text(
                text = stringResource(R.string.provdet_verified_skills_unavailable),
                fontSize = 12.sp,
                color = Slate500,
                modifier = Modifier.padding(top = 6.dp)
            )

            // The legacy Room rating row has no persisted public-consent or moderation fields. Fail
            // closed instead of displaying its text here; consented text is available only from the
            // authenticated server-backed full public profile.
            Spacer(modifier = Modifier.height(16.dp))
            Text(
                text = stringResource(R.string.reviews_section_title),
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = Slate500,
                letterSpacing = 0.5.sp
            )
            Text(
                text = stringResource(R.string.public_provider_cached_reviews_withheld),
                fontSize = 11.sp,
                color = Slate500,
                modifier = Modifier.padding(top = 6.dp)
            )

            Spacer(modifier = Modifier.height(8.dp))

            TextButton(
                onClick = { isReportDialogOpen = true },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(text = stringResource(R.string.provdet_report_user), fontSize = 12.sp, color = Color.Red)
            }

            // GAP-007: blocking, as its own action.
            //
            // Blocking is NOT reporting, and the two are offered separately on purpose. A report asks
            // a moderator to decide something in the future; a block is the user deciding for
            // themselves, now, with no review. Collapsing them into one button would make the faster,
            // unilateral action look like it needed permission, and the slower, reviewed one look
            // like it took effect immediately.
            TextButton(
                onClick = { isBlockSheetOpen = true },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(text = stringResource(R.string.block_user_action), fontSize = 12.sp, color = AmberUrgent)
            }

            if (blockOutcome != null) {
                Surface(
                    shape = RoundedCornerShape(4.dp),
                    color = if (blockIsError) AmberUrgentLight else Color(0xFFE8F5E9),
                    border = androidx.compose.foundation.BorderStroke(
                        1.dp,
                        if (blockIsError) AmberUrgent else IndustrialEmeraldDark
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = blockOutcome,
                            fontSize = 11.sp,
                            color = if (blockIsError) AmberUrgent else IndustrialEmeraldDark,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = onDismissBlockOutcome) {
                            Text(stringResource(R.string.block_user_cancel), fontSize = 11.sp)
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Primary Action Button
            Button(
                onClick = {
                    if (isAuthenticated) {
                        onRequestJob(provider)
                        onDismiss()
                    } else {
                        onDismiss()
                        onTriggerAuth("hire_${provider.id}")
                    }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
                shape = RoundedCornerShape(6.dp),
                colors = ButtonDefaults.buttonColors(containerColor = if (isAuthenticated) SignalBlue else AmberUrgent)
            ) {
                Icon(
                    imageVector = if (isAuthenticated) Icons.Default.Send else Icons.Default.Lock,
                    contentDescription = "Request"
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = if (isAuthenticated) "Request Job from ${provider.name}" else "🔒 Sign in to Hire ${provider.name}",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

package com.example.ui.components

import com.example.data.remote.ReportCategories
import com.example.util.GuarantorValidators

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
import com.example.data.db.SkillEndorsementEntity
import com.example.data.db.ReportEntity
import com.example.ui.theme.*
import com.example.util.CurrencyRegion
import com.example.util.LocalIds
import com.example.util.ShareHelper
import androidx.compose.material3.MaterialTheme

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProviderDetailSheet(
    provider: ServiceProviderEntity,
    endorsements: List<SkillEndorsementEntity>,
    /**
     * REG-006: the written reviews this worker has received. `submitRating` has always written these
     * rows; until this parameter existed NOTHING read them back, so a client could write a review
     * that never reached a human. An empty list means "none yet", NOT "not loaded" -- the caller
     * passes `emptyList()` while the query is in flight, so the section shows its empty state rather
     * than a spinner that would look like a failure.
     */
    reviews: List<com.example.data.db.RatingEntity> = emptyList(),
    /** REVIEW-MOD: report a review that should not be public. */
    onReportReview: (reviewId: String, reason: String) -> Unit = { _, _ -> },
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
    /** The server's own answer about the last review report, shown verbatim. */
    reviewReportMessage: String? = null,
    reviewReportIsError: Boolean = false,
    onDismissReviewReport: () -> Unit = {},
    districtJobStats: Map<String, Int> = emptyMap(),
    /**
     * Requirement 40: completions and attributed cancellations, loaded when this sheet opens.
     *
     * Null while loading or when the call fails, and the section then says nothing rather than showing
     * zeroes. A row of zeros is a claim about a worker's record; "not loaded" is not.
     */
    performance: com.example.data.remote.FirebaseService.WorkerPerformance? = null,
    onEndorseSkill: (String) -> Unit,
    onRequestJob: (ServiceProviderEntity) -> Unit,
    onReportUser: (ReportEntity) -> Unit = {},
    // R10-P2-02: the server's acknowledgement (or refusal) for the last report.
    reportMessage: String? = null,
    reportIsError: Boolean = false,
    onDismissReportMessage: () -> Unit = {},
    activeRegion: CurrencyRegion = CurrencyRegion.currentRegion,
    isAuthenticated: Boolean = false,
    onTriggerAuth: (String) -> Unit = {},
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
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
                    Text(stringResource(R.string.provdet_why_are_you_reporting_provider_name), fontSize = 12.sp, color = Slate600)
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
                                    trade = provider.tagline,
                                    rating = provider.rating,
                                    endorsements = provider.endorsementsCount,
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
                        text = provider.tagline,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = SignalBlue
                    )
                    Text(
                        text = stringResource(R.string.provdet_provider_neighborhood_provider_residenceyears_yr),
                        fontSize = 12.sp,
                        color = Slate600,
                        modifier = Modifier.padding(top = 2.dp)
                    )
                }

                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = stringResource(R.string.provdet_currencyregion_format_provider_hourlyrate_active),
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Black,
                        color = IndustrialEmeraldDark
                    )
                    Text(
                        text = stringResource(R.string.provdet_labor_rate),
                        fontSize = 10.sp,
                        color = Slate500,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            // Trust Badges Bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = IndustrialEmeraldLight,
                    border = androidx.compose.foundation.BorderStroke(1.dp, IndustrialEmerald)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.CheckCircle,
                            contentDescription = "Verified",
                            tint = IndustrialEmerald,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = stringResource(R.string.provdet_verified_resident),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = IndustrialEmeraldDark
                        )
                    }
                }

                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = SignalBlueLight,
                    border = androidx.compose.foundation.BorderStroke(1.dp, SignalBlue)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.VerifiedUser,
                            contentDescription = "Background Checked",
                            tint = SignalBlue,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            // F-23.1, two defects in one line.
                            //
                            // The number was never gated on being present, and it was printed in
                            // FULL to every signed-in user who opened a provider's card -- this is a
                            // browsing surface, not a verification desk. A national ID is the
                            // identifier an impersonation attempt needs, so the badge's job is to say
                            // the check happened, not to republish the evidence. `GuarantorValidators
                            // .maskIdentifier` is the masking the admin queue already uses for the
                            // same field; it was written and tested and had no production caller.
                            //
                            // The second defect was the empty case: rendering "National ID Verified
                            // ()" for an approved provider with no stored number invites the reader to
                            // assume a check that has no evidence behind it.
                            text = if (provider.kycStatus == "APPROVED" && provider.nationalIdNumber.isNotBlank()) {
                                "National ID Verified (${GuarantorValidators.maskIdentifier(provider.nationalIdNumber)})"
                            } else if (provider.kycStatus == "APPROVED") {
                                "National ID Verified"
                            } else {
                                "KYC ${provider.kycStatus}"
                            },
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = SignalBlueDark
                        )
                    }
                }

                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = Color(0xFFFFF3E0),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFF9800))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = "📲 ${provider.momoProvider.replace("_", " ")} Ready",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFFE65100)
                        )
                    }
                }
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

            // Gated Direct Contact Credentials Card
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp),
                shape = RoundedCornerShape(8.dp),
                color = if (isAuthenticated) IndustrialEmeraldLight else Color(0xFFFFFBEB),
                border = androidx.compose.foundation.BorderStroke(
                    1.dp,
                    if (isAuthenticated) IndustrialEmerald else AmberUrgent
                )
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (isAuthenticated) "VERIFIED DIRECT CONTACT" else "DIRECT CONTACT & CREDENTIALS",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = if (isAuthenticated) IndustrialEmeraldDark else AmberUrgent
                        )
                        Text(
                            text = if (isAuthenticated) "📞 Phone: +256 701 234 567 • 💬 WhatsApp Verified" else "📞 Phone: +256 7** *** **8 • 🔒 Locked for Public",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate900,
                            modifier = Modifier.padding(top = 2.dp)
                        )
                    }

                    if (!isAuthenticated) {
                        Button(
                            onClick = {
                                onDismiss()
                                onTriggerAuth("Unlock ${provider.name}'s verified phone number & direct contact")
                            },
                            shape = RoundedCornerShape(6.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = AmberUrgent),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                            modifier = Modifier.height(30.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.Lock,
                                contentDescription = "Lock",
                                modifier = Modifier.size(12.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(stringResource(R.string.provdet_unlock), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    } else {
                        Surface(
                            shape = RoundedCornerShape(4.dp),
                            color = IndustrialEmerald,
                            contentColor = Color.White
                        ) {
                            Text(
                                text = stringResource(R.string.provdet_active),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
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
                    val perf = performance
                    if (perf != null) {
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
                                        text = stringResource(R.string.performance_completed),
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
                                                R.string.performance_rate,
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
                                            text = stringResource(R.string.performance_customer_cancelled),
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
                                            text = stringResource(R.string.performance_worker_cancelled),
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

            // Endorsement Section
            Text(
                text = stringResource(R.string.provdet_community_skill_endorsements_provider_endorsemen),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Slate500,
                letterSpacing = 0.5.sp,
                modifier = Modifier.padding(top = 16.dp)
            )

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                provider.skillsCsv.split(",").map { it.trim() }.forEach { skill ->
                    val isEndorsedByMe = endorsements.any { it.skillName == skill }
                    val skillEndorsements = endorsements.filter { it.skillName == skill }

                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        border = androidx.compose.foundation.BorderStroke(1.dp, Slate200),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(
                                    text = skill,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Slate900
                                )
                                Text(
                                    text = if (skillEndorsements.isNotEmpty())
                                        "Endorsed by verified neighbor"
                                    else "Local verified service skill",
                                    fontSize = 10.sp,
                                    color = Slate500
                                )
                            }

                            Button(
                                onClick = { onEndorseSkill(skill) },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (isEndorsedByMe) IndustrialEmeraldLight else Slate100,
                                    contentColor = if (isEndorsedByMe) IndustrialEmeraldDark else Slate800
                                ),
                                shape = RoundedCornerShape(4.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.ThumbUp,
                                    contentDescription = "Endorse",
                                    modifier = Modifier.size(12.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = if (isEndorsedByMe) "Endorsed" else "+1 Endorse",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }

            // REG-006: written reviews. Placed above the report button because it is content the
            // client came here for; the report affordance is a last resort and belongs at the edge.
            Spacer(modifier = Modifier.height(16.dp))
            Text(
                text = stringResource(R.string.reviews_section_title),
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = Slate500,
                letterSpacing = 0.5.sp
            )
            if (reviews.isEmpty()) {
                Text(
                    text = stringResource(R.string.reviews_none_yet),
                    fontSize = 12.sp,
                    color = Slate500,
                    modifier = Modifier.padding(top = 6.dp)
                )
            } else {
                Text(
                    text = stringResource(
                        if (reviews.size == 1) R.string.reviews_count else R.string.reviews_count_plural,
                        reviews.size
                    ),
                    fontSize = 10.sp,
                    color = Slate500,
                    modifier = Modifier.padding(top = 2.dp)
                )
                Column(
                    modifier = Modifier.padding(top = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    // Newest first: a review from last week describes this worker better than one
                    // from last year, and the list is short enough that ordering is the only thing
                    // a reader needs to trust.
                    reviews.sortedByDescending { it.createdAt }.forEach { review ->
                        ReviewRow(review, onReport = { onReportReview(review.id, REVIEW_REPORT_REASON) })
                    }
                }
            }

            // REVIEW-MOD: the outcome of a review report, in the server's words. Filed and "the
            // review was hidden" are different sentences and are not merged: a report is a request
            // for a person to look, not a deletion.
            if (reviewReportMessage != null) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = stringResource(
                            if (reviewReportIsError) R.string.review_report_failed
                            else R.string.review_report_ok
                        ) + ": " + reviewReportMessage,
                        fontSize = 11.sp,
                        color = if (reviewReportIsError) AmberUrgent else IndustrialEmeraldDark,
                        modifier = Modifier.weight(1f)
                    )
                    TextButton(onClick = onDismissReviewReport) {
                        Text(stringResource(R.string.review_report_dismiss), fontSize = 11.sp)
                    }
                }
            }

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

/**
 * REG-006: one received review.
 *
 * The star count is shown as text as well as stars: a screen reader announces "4 out of 5" from the
 * content description, and a low-vision user can read it without counting glyphs. A rating with an
 * empty review body is a real state (`submitRating` accepts one) and says so rather than rendering a
 * blank line, which would look like a data bug.
 */
@Composable
private fun ReviewRow(review: com.example.data.db.RatingEntity, onReport: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = androidx.compose.foundation.BorderStroke(1.dp, Slate200),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        // A glyph, not copy: the same five star characters are used in every
                        // locale. Written as a constant so it is not mistaken for an untranslated
                        // sentence by the copy guard, which is right to flag literal UI text.
                        text = STAR_GLYPH.repeat(review.rating.coerceIn(0, 5)),
                        fontSize = 13.sp,
                        color = IndustrialEmeraldDark,
                        modifier = Modifier.semantics {
                            contentDescription = "${review.rating} out of 5"
                        }
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(
                        text = stringResource(R.string.provdet_review_rating_5),
                        fontSize = 11.sp,
                        color = Slate500
                    )
                }
                Text(
                    // Whose voice this is. A worker reviewing a client reads very differently from a
                    // client reviewing a worker, and the same list carries both.
                    text = stringResource(
                        if (review.isFromClient) R.string.reviews_from_client
                        else R.string.reviews_from_worker
                    ),
                    fontSize = 10.sp,
                    color = Slate500
                )
            }
            Text(
                text = review.review.ifBlank { stringResource(R.string.reviews_unrated) },
                fontSize = 12.sp,
                color = if (review.review.isBlank()) Slate500 else Slate900,
                modifier = Modifier.padding(top = 4.dp)
            )
            // A written review is user-generated text shown to strangers; the report affordance
            // belongs on the sentence itself, not buried at the bottom of the sheet.
            if (review.review.isNotBlank()) {
                TextButton(
                    onClick = onReport,
                    contentPadding = PaddingValues(horizontal = 0.dp, vertical = 0.dp),
                    modifier = Modifier.padding(top = 2.dp)
                ) {
                    Text(stringResource(R.string.review_report_action), fontSize = 10.sp)
                }
            }
        }
    }
}

/** REG-006: the filled star glyph. Not copy -- identical in every locale, so not a resource. */
private const val STAR_GLYPH = "\u2605"

/**
 * REVIEW-MOD: the reason recorded for a user-initiated review report.
 *
 * A fixed reason rather than a free-text dialog on purpose: the callable requires a reason, the
 * moderator reads it alongside the review, and a one-tap action is what a person will actually use
 * on a bad review. The moderator supplies the rationale when they decide.
 */
private const val REVIEW_REPORT_REASON = "Reported from the provider profile as inappropriate"

package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.R
import com.example.data.db.JobPostEntity
import com.example.data.db.DisputeReason
import com.example.data.remote.DoorstepPinRules
import com.example.data.remote.MoMoPaymentPhase
import com.example.data.remote.MoMoPaymentUiState
import com.example.util.JobMoney
import com.example.util.Money
import com.example.ui.a11y.announcementLiveRegion
import com.example.ui.a11y.describeState
import com.example.ui.a11y.emergencyLiveRegion
import com.example.ui.a11y.minTouchTarget
import com.example.ui.a11y.sectionHeading
import com.example.ui.theme.*
import android.content.Intent
import androidx.compose.ui.platform.LocalContext
import com.example.util.CurrencyRegion
import com.example.util.DialIntent
import com.example.util.ProfileValidators
import com.example.util.SecureScreen
import androidx.compose.material3.MaterialTheme

// Brand colors
val MtnYellow = Color(0xFFFFCC00)
val MtnDark = Color(0xFF1B1B1B)

/**
 * REM-073: the Ugandan emergency number, as a constant rather than a literal buried in a click
 * handler -- `DialIntent` is unit-tested against it, and a number that cannot be dialled must fail the
 * tests rather than the panic button.
 *
 * 999 is the national number; 112 reaches the same service from mobile networks. 999 is chosen because
 * it is what the legal copy already tells users to ring.
 */
internal const val EMERGENCY_NUMBER = "999"

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EscrowAndProofSheet(
    job: JobPostEntity,
    /**
     * AUDIT-R39: whether the VIEWER is the assigned worker, and therefore the only party entitled
     * to claim `WORK_IN_PROGRESS` or `PROOF_SUBMITTED`.
     *
     * This sheet renders from `job.escrowStatus` and knows nothing about who is looking, so the
     * resident used to see the worker's own "Begin Labor" and "Submit Proof" buttons and could
     * press them: the local row recorded work and evidence that nobody produced, and the server
     * (whose rule reserves both states for the assignee) denied the mirror. The repository now
     * refuses the write regardless; this flag means the buttons are not offered in the first
     * place. Defaulted to `false` so a caller that has not been updated shows nothing rather than
     * everything.
     */
    canClaimWorkProgress: Boolean = false,
    onUpdateEscrowStatus: (String) -> Unit,
    onRequestEmergencyAddon: (amount: Double, reason: String) -> Unit,
    onRespondEmergencyAddon: (Boolean) -> Unit,
    onUpdatePaymentChannel: (channel: String, phone: String) -> Unit,
    // PAY-002: the ONLY way money may be claimed as locked. Triggers the trusted
    // `createMoMoCollection` callable server-side; [mobileMoneyPaymentState] then
    // carries the backend's provider-verified result. The device never flips escrow.
    onInitiateMobileMoneyPayment: (phone: String) -> Unit,
    mobileMoneyPaymentState: MoMoPaymentUiState? = null,
    // R02-P2-01/P2-02: release is a server round-trip with its own visible state.
    onReleaseFunds: (() -> Unit)? = null,
    isReleasingFunds: Boolean = false,
    releaseError: String? = null,
    /**
     * Requirement 39: what completion evidence exists, and whether the server will allow a release.
     *
     * Null means "not known yet" -- the call failed or has not returned -- and is NOT the same as "no
     * evidence". The section renders nothing in that case rather than telling a resident their worker
     * filed nothing because the network was down.
     */
    evidence: com.example.data.remote.FirebaseService.JobEvidence? = null,
    /**
     * Requirement 39: why the resident is releasing without complete photos.
     *
     * Shown only when the server has said a release needs an explanation, so the ordinary path never
     * confronts anyone with a box they do not need.
     */
    evidenceOverrideReason: String = "",
    onEvidenceOverrideReasonChange: (String) -> Unit = {},
    releaseMessage: String? = null,
    onDismiss: () -> Unit,
    // R07-P2-01: only the typed PIN is sent; the server compares it with its own hash.
    onVerifyDoorstepPin: ((enteredPin: String, onResult: (Boolean, String?) -> Unit) -> Unit)? = null,
    // R07-P2-01: the PIN belongs to the resident. The worker asks for it instead of reading it here.
    viewerIsResident: Boolean = true,
    onRequestMaterialAdvance: ((amount: Double) -> Unit)? = null,
    onRespondMaterialAdvance: ((approve: Boolean) -> Unit)? = null,
    /**
     * PAY-004: the server's answer to the last advance decision, if it said anything worth reading.
     *
     * The approval spends real money, so its outcome has to be visible here. The previous version
     * could not have an outcome, because it never called the server: it wrote "DISBURSED" locally, with
     * a fabricated receipt id, and told the worker they had been paid.
     *
     * Refusal, ambiguous response, or server-confirmed pending status is shown here. An ambiguous
     * response is not described as proof that nothing moved; the resident is directed to refresh the
     * shared server state before retrying.
     */
    materialAdvanceMessage: String? = null,
    /**
     * MATCH-010: what the backend says about this job's matching, or null when the caller does not
     * supply it. Rendered near the top because "is anyone coming?" is the first question a customer
     * has while a job is open.
     */
    matchingState: com.example.util.CustomerMatchingState? = null,
    /** Owner-only action; the callable remains authoritative and validates job state again. */
    onSetDispatchEnabled: ((Boolean) -> Unit)? = null,
    isDispatchConsentPending: Boolean = false,
    dispatchConsentRecorded: Boolean? = null,
    dispatchConsentUnconfirmed: Boolean = false,
    onTriggerSosAlert: (() -> Unit)? = null,
    onClearSosAlert: (() -> Unit)? = null,
    onSubmitDispute: ((reason: com.example.data.db.DisputeReason, description: String) -> Unit)? = null,
    isSubmittingDispute: Boolean = false,
    disputeSubmissionSuccess: Boolean = false,
    disputeReference: String? = null,
    disputeSubmissionError: String? = null,
    onResetDisputeSubmission: () -> Unit = {},
    onSubmitRating: ((rating: Int, review: String, sharePublicly: Boolean) -> Unit)? = null,
    isSubmittingRating: Boolean = false,
    ratingSubmissionSuccess: Boolean = false,
    ratingSubmissionError: String? = null,
    isClearingSos: Boolean = false,
    sosClearError: String? = null,
    // R10-P2-03: the platform's own account of the alert. Null until the server answers; the banner
    // above never promises more than this says.
    sosDispatchMessage: String? = null,
    sosDispatchAdvisesCall: Boolean = false,
    /**
     * SEC-008 / AUDIT-C-PHOTO: files one ground-proof photo against the job. Called with the slot
     * the worker tapped; null (the default) hides the controls entirely, so a read-only surface can
     * never offer an upload.
     */
    onAttachProofPhoto: ((ProofPhotoSlot) -> Unit)? = null,
    isUploadingProofPhoto: Boolean = false,
    proofUploadError: String? = null
) {
    // R02-P2-06: identity/PIN surface — block screenshots and recents preview.
    SecureScreen()
    var selectedChannel by remember { mutableStateOf(job.paymentChannel) }
    // N7: jobs posted before the fix still carry the old hard-coded placeholder in Room and in
    // Firestore. It belongs to nobody, so pre-filling the PAY-FROM field with it would invite the
    // resident to pay from a stranger's wallet. Treat it exactly like "no number saved".
    var phoneNumber by remember { mutableStateOf(ProfileValidators.effectivePaymentNumber(job.momoPhoneNumber)) }

    var activeRegion by remember { mutableStateOf(CurrencyRegion.currentRegion) }

    var showUssdPushModal by remember { mutableStateOf(false) }

    var doorstepPinInput by remember { mutableStateOf("") }
    var doorstepPinError by remember { mutableStateOf("") }

    var showEmergencyAddonDialog by remember { mutableStateOf(false) }
    var addonAmountText by remember { mutableStateOf("15.00") }
    var addonAmountError by remember { mutableStateOf<String?>(null) }
    var addonReasonText by remember { mutableStateOf("Emergency copper elbow fitting") }

    var showMaterialAdvanceDialog by remember { mutableStateOf(false) }

    var showDisputeDialog by remember { mutableStateOf(false) }
    var disputeReasonText by remember { mutableStateOf("") }
    var selectedDisputeReason by remember { mutableStateOf(DisputeReason.QUALITY_ISSUE) }
    var disputeError by remember { mutableStateOf("") }

    // RATE-002: Rating state (client reviews worker after escrow release)
    var showRatingDialog by remember { mutableStateOf(false) }
    var selectedStars by remember { mutableStateOf(0) }
    var reviewText by remember { mutableStateOf("") }
    var shareReviewPublicly by remember { mutableStateOf(false) }
    var ratingError by remember { mutableStateOf("") }

    // SEC-008: proof is read from the job row only. These two locals no longer exist as
    // "something to upload": an absent photo renders as absent (see ProofPhotoCard), and a filed
    // one is a URL the server can answer for.

    var paymentTrustMode by remember { mutableStateOf("FULL_ESCROW") } // mobile-money or cash agreement

    val isLaborOnly = job.materialsProvidedBy == "RESIDENT" || job.materialsProvidedBy == "NONE_NEEDED"
    val currentGrandTotal: Long? = if (job.emergencyAddonStatus == "APPROVED") {
        val base = job.grandTotalMinor
        val addon = job.emergencyAddonAmountMinor
        if (base != null && addon != null && addon >= 0L) {
            runCatching { Math.addExact(base, addon) }.getOrNull()
                ?.takeIf { Money.toMajorUnitsExact(it) != null }
        } else null
    } else {
        job.grandTotalMinor
    }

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
                .verticalScroll(rememberScrollState())
        ) {
            // Sheet Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = stringResource(R.string.escrow_mobile_money_escrow_proof_of_work),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 1.sp,
                        color = SignalBlue
                    )
                    Text(
                        text = job.title,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                IconButton(onClick = onDismiss) {
                    Icon(imageVector = Icons.Default.Close, contentDescription = "Close", tint = Slate500)
                }
            }

            // Currency Region Selector Pills
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(text = stringResource(R.string.escrow_region_currency), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Slate500)
                CurrencyRegion.values().forEach { reg ->
                    val isSelected = activeRegion == reg
                    Surface(
                        onClick = {
                            activeRegion = reg
                            CurrencyRegion.currentRegion = reg
                        },
                        shape = RoundedCornerShape(12.dp),
                        color = if (isSelected) SignalBlue else Slate100,
                        border = androidx.compose.foundation.BorderStroke(1.dp, if (isSelected) SignalBlueDark else Slate300)
                    ) {
                        Text(
                            text = reg.symbol,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (isSelected) Color.White else Slate800,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }
                }
            }

            // Escrow State Machine Visual Progress Tracker
            EscrowStateMachineBar(currentStatus = job.escrowStatus)

            HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp), color = Slate200)

            // Anti-Disintermediation & Repeat Hire Loyalty Banner
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = SignalBlueLight,
                border = androidx.compose.foundation.BorderStroke(1.dp, SignalBlue),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp)
            ) {
                Row(
                    modifier = Modifier.padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(imageVector = Icons.Default.VerifiedUser, contentDescription = "Security", tint = SignalBlueDark)
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = stringResource(R.string.escrow_payment_information),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = SignalBlueDark
                        )
                        Text(
                            text = stringResource(R.string.escrow_mobile_money_payments_and_payouts_are),
                            fontSize = 10.sp,
                            color = SignalBlueDark.copy(alpha = 0.9f)
                        )
                    }
                }
            }

            // Labor-Only Agreement Badge Header
            if (isLaborOnly) {
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = Color(0xFFEFF6FF),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBFDBFE)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 12.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(text = "🛠️", fontSize = 20.sp)
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.escrow_labor_only_agreement),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF1E40AF)
                            )
                            Text(
                                text = stringResource(R.string.escrow_customer_handles_all_parts_materials_platform),
                                fontSize = 11.sp,
                                color = Color(0xFF1E3A8A)
                            )
                        }
                    }
                }
            }

            // SECTION 1: Itemized Cost Breakdown Ledger
            Text(
                text = stringResource(R.string.escrow_itemized_cost_ledger),
                fontSize = 11.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 0.5.sp,
                color = Slate500
            )

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp)
                    .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(8.dp))
                    .border(1.dp, Slate200, RoundedCornerShape(8.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // Labor Line Item
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text(
                            text = stringResource(R.string.escrow_labor_job_laborhours_hrs_currencyregion_format),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Slate800
                        )
                        Text(text = stringResource(R.string.escrow_verified_specialist_skilled_rate), fontSize = 10.sp, color = Slate500)
                    }
                    Text(
                        text = CurrencyRegion.formatMinor(job.laborTotalMinor, activeRegion),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900
                    )
                }

                // Materials & Receipts Line Item (If Provider Sourced)
                if (!isLaborOnly) {
                    HorizontalDivider(color = Slate200)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = stringResource(R.string.escrow_materials_store_receipts),
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Slate800
                                )
                                Surface(
                                    shape = RoundedCornerShape(4.dp),
                                    color = IndustrialEmeraldLight
                                ) {
                                    Text(
                                        text = stringResource(R.string.escrow_0_markup),
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = IndustrialEmeraldDark,
                                        modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp)
                                    )
                                }
                            }
                            Text(text = stringResource(R.string.escrow_direct_pass_through_store_cost), fontSize = 10.sp, color = Slate500)
                        }
                        Text(
                            text = CurrencyRegion.formatMinor(job.materialsSubtotalMinor, activeRegion),
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate900
                        )
                    }
                }

                // D-2026-11-24-48: this row used to print `job.platformFeeMinor`, which the repository
                // now pins to 0.0 for every new job (the customer pays no fee at all), so it rendered
                // a hard "UGX 0" on a line captioned as the worker's 10% deduction. Both the worker
                // and the customer open this sheet, so that read as "no fee is charged".
                //
                // The deduction is derived from labour instead. That is a DISPLAY figure: the server's
                // `priceJobQuote` is the authority and `workerNetEarningsUgx` in the snapshot wins if
                // the two ever disagree.
                val workerFees = job.laborTotalMinor
                    ?.takeIf { it >= 0L }
                    ?.let(JobMoney::workerFeeBreakdown)
                // Platform commission (5%) & app maintenance fee (5%) -- worker deductions, never a
                // customer charge. Shown only when labour is large enough to price.
                if (workerFees != null) {
                    HorizontalDivider(color = Slate200)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Text(
                                text = stringResource(R.string.escrow_platform_fee_5_commission_5),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Slate800
                            )
                            Text(text = stringResource(R.string.escrow_10_total_deductions_5_platform_fee), fontSize = 10.sp, color = Slate500)
                        }
                        Text(
                            text = CurrencyRegion.formatMinor(workerFees.totalDeductionsMinor, activeRegion),
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate900
                        )
                    }
                }

                // Emergency Add-on if requested or approved
                if (job.emergencyAddonStatus == "APPROVED" || job.emergencyAddonStatus == "PENDING") {
                    HorizontalDivider(color = Slate200)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Text(
                                text = stringResource(R.string.escrow_emergency_material_add_on_job_emergencyaddonstat),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (job.emergencyAddonStatus == "APPROVED") IndustrialEmeraldDark else AmberUrgent
                            )
                            Text(text = job.emergencyAddonReason.ifBlank { "Parts purchase" }, fontSize = 10.sp, color = Slate500)
                        }
                        Text(
                            text = job.emergencyAddonAmountMinor?.let { "+${CurrencyRegion.formatMinor(it, activeRegion)}" }
                                ?: "Amount unavailable",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (job.emergencyAddonStatus == "APPROVED") IndustrialEmeraldDark else AmberUrgent
                        )
                    }
                }

                HorizontalDivider(thickness = 1.5.dp, color = Slate300)

                // Total Escrow Amount
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = stringResource(R.string.escrow_total_escrow_required),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 0.5.sp,
                            color = Slate600
                        )
                        Text(text = stringResource(R.string.escrow_locked_securely_in_mobile_money_escrow), fontSize = 10.sp, color = Slate500)
                    }
                    Text(
                        text = CurrencyRegion.formatMinor(currentGrandTotal, activeRegion),
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Black,
                        color = SignalBlue
                    )
                }
            }

            // Emergency Add-on Banner for Customer Approval
            if (job.emergencyAddonStatus == "PENDING") {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 10.dp),
                    shape = RoundedCornerShape(8.dp),
                    color = Color(0xFFFFFBEB),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFCD34D))
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(imageVector = Icons.Default.Warning, contentDescription = "Alert", tint = Color(0xFFD97706))
                            Text(
                                text = stringResource(R.string.escrow_emergency_material_expense_authorization),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF92400E)
                            )
                        }
                        Text(
                            text = stringResource(R.string.escrow_worker_requested_currencyregion_format_job_emerg),
                            fontSize = 12.sp,
                            color = Color(0xFF78350F),
                            modifier = Modifier.padding(top = 4.dp)
                        )

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 10.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = { onRespondEmergencyAddon(false) },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(6.dp),
                                border = androidx.compose.foundation.BorderStroke(1.dp, Slate300)
                            ) {
                                Text(text = stringResource(R.string.escrow_decline), fontSize = 12.sp, color = Slate700)
                            }
                            Button(
                                onClick = { onRespondEmergencyAddon(true) },
                                modifier = Modifier.weight(1.2f),
                                shape = RoundedCornerShape(6.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = IndustrialEmerald)
                            ) {
                                Text(text = stringResource(R.string.escrow_approve_lock_funds), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            // Worker Action to Trigger Emergency Add-on
            if (job.emergencyAddonStatus == "NONE" && isLaborOnly) {
                OutlinedButton(
                    onClick = {
                        addonAmountError = null
                        showEmergencyAddonDialog = true
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp),
                    shape = RoundedCornerShape(6.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Slate300)
                ) {
                    Icon(
                        imageVector = Icons.Default.AddBusiness,
                        contentDescription = "Emergency Addon",
                        tint = Slate700,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = stringResource(R.string.escrow_request_emergency_material_add_on_worker),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Slate800
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // SECTION 2: Ground Proof Verification ("Before" & "After" photos).
            //
            // Extracted to its own file (SEC-008): this sheet is one of the eleven classes already
            // over the 800-line budget, and the section is where a bundled stock photo stood in for
            // evidence. See `ProofPhotoSection.kt` for the defect and the shape of the fix.
            ProofPhotoSection(
                beforePhotoUrl = job.beforePhotoUrl,
                afterPhotoUrl = job.afterPhotoUrl,
                canAttach = canClaimWorkProgress && onAttachProofPhoto != null,
                isUploading = isUploadingProofPhoto,
                uploadError = proofUploadError,
                onAttach = { slot -> onAttachProofPhoto?.invoke(slot) }
            )

            Spacer(modifier = Modifier.height(16.dp))

            // SECTION 2.5: OPERATIONAL SAFEGUARDS & EMERGENCY TRUST CARDS
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = Color(0xFFF8FAFC),
                border = androidx.compose.foundation.BorderStroke(1.dp, Slate300),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 12.dp)
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(imageVector = Icons.Default.VpnKey, contentDescription = "PIN", tint = SignalBlue)
                            Text(text = stringResource(R.string.escrow_doorstep_arrival_pin_verification), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Slate900)
                        }
                        if (job.isDoorstepVerified) {
                            Surface(shape = RoundedCornerShape(12.dp), color = IndustrialEmeraldLight) {
                                Text(text = stringResource(R.string.escrow_verified), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = IndustrialEmeraldDark, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp))
                            }
                        }
                    }

                    if (job.isDoorstepVerified) {
                        Text(
                            text = stringResource(R.string.escrow_doorstep_pin_verified_by_the_server),
                            fontSize = 11.sp,
                            color = IndustrialEmeraldDark,
                            fontWeight = FontWeight.SemiBold
                        )
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = if (viewerIsResident) {
                                    DoorstepPinRules.residentInstruction(job.doorstepPin)
                                } else {
                                    DoorstepPinRules.workerInstruction()
                                },
                                fontSize = 10.sp,
                                color = Slate600
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                OutlinedTextField(
                                    value = doorstepPinInput,
                                    onValueChange = {
                                        if (it.length <= 4) {
                                            doorstepPinInput = it
                                            doorstepPinError = ""
                                        }
                                    },
                                    placeholder = { Text(stringResource(R.string.escrow_enter_doorstep_pin_not_momo_pin), fontSize = 11.sp) },
                                    modifier = Modifier.weight(1f),
                                    singleLine = true,
                                    shape = RoundedCornerShape(6.dp)
                                )
                                Button(
                                    onClick = {
                                        onVerifyDoorstepPin?.invoke(doorstepPinInput) { success, message ->
                                            if (success) {
                                                doorstepPinError = ""
                                                doorstepPinInput = ""
                                            } else {
                                                // R07-P2-01: show the server's reason (wrong PIN with the
                                                // attempts left, or a lockout), never a generic guess.
                                                doorstepPinError = message ?: "Incorrect PIN code. Try again."
                                            }
                                        }
                                    },
                                    shape = RoundedCornerShape(6.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                                ) {
                                    Text(stringResource(R.string.escrow_verify_pin), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                            if (doorstepPinError.isNotBlank()) {
                                Text(text = doorstepPinError, fontSize = 10.sp, color = AmberUrgent)
                            }
                        }
                    }

                    HorizontalDivider(color = Slate200, modifier = Modifier.padding(vertical = 4.dp))

                    // Early Parts Purchase Advance Section (Up to 50% parts budget)
                    if (job.materialsProvidedBy == "PROVIDER" || (job.materialsSubtotalMinor ?: 0L) > 0L) {
                        val maxAdvanceMinor = job.materialsSubtotalMinor
                            ?.takeIf { it > 0L }
                            ?.let { maxOf(it / 2L, 10L * Money.MINOR_UNITS_PER_UNIT) }
                        val maxAdvanceUgx = maxAdvanceMinor?.let(Money::toMajorUnitsExact)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(text = stringResource(R.string.escrow_early_parts_purchase_advance), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate800)
                                Text(
                                    // PAY-004: the old text ended "Receipt upload verified." No receipt
                                    // was ever uploaded -- the approval wrote a hard-coded placeholder
                                    // id ("img_receipt_hardware_store") into the local row. A disbursed
                                    // advance is now a server-reported fact, and the receipt is
                                    // explicitly pending until the worker actually uploads one.
                                    // 2026-11-24 audit: the "Receipt upload required in 60m" line promised a
                                // capture step that does not exist. The server records the advance
                                // `PENDING` and nothing moves it out -- there is no receipt writer, no
                                // capture UI, and no settlement callable. Telling the worker a deadline
                                // is running on an upload they cannot perform is the same defect class
                                // as the fabricated "✅ Receipt upload verified" this line replaced.
                                text = if (job.materialAdvanceStatus == "DISBURSED") "✅ 50% Advance Disbursed (${CurrencyRegion.formatMinor(job.materialAdvanceAmountMinor, activeRegion)})."
                                    else if (job.materialAdvanceRequested) "⏳ 50% Advance Requested (${CurrencyRegion.formatMinor(job.materialAdvanceAmountMinor, activeRegion)}). Awaiting the payout service."
                                    else "Worker can request up to 50% parts advance (${CurrencyRegion.formatMinor(maxAdvanceMinor, activeRegion)}) from escrow before labor.",
                                    fontSize = 10.sp,
                                    color = Slate600
                                )
                            }
                            if (!materialAdvanceMessage.isNullOrBlank()) {
                                Text(
                                    text = materialAdvanceMessage,
                                    fontSize = 10.sp,
                                    color = Slate600,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(top = 2.dp)
                                )
                            }
                            if (job.materialAdvanceRequested && job.materialAdvanceStatus == "REQUESTED") {
                                Button(
                                    onClick = { onRespondMaterialAdvance?.invoke(true) },
                                    shape = RoundedCornerShape(6.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = IndustrialEmerald)
                                ) {
                                    Text(stringResource(R.string.escrow_approve), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                }
                            } else if (!job.materialAdvanceRequested && job.materialAdvanceStatus != "DISBURSED") {
                                OutlinedButton(
                                    onClick = { maxAdvanceUgx?.let { onRequestMaterialAdvance?.invoke(it) } },
                                    enabled = maxAdvanceUgx != null,
                                    shape = RoundedCornerShape(6.dp),
                                    border = androidx.compose.foundation.BorderStroke(1.dp, SignalBlue)
                                ) {
                                    Text(stringResource(R.string.escrow_request_50), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = SignalBlue)
                                }
                            }
                        }

                        HorizontalDivider(color = Slate200, modifier = Modifier.padding(vertical = 4.dp))
                    }

                    // MATCH-010: the matching state, from the backend, above everything else.
                    if (matchingState != null) {
                        MatchingStateCard(
                            state = matchingState,
                            onSetDispatchEnabled = onSetDispatchEnabled,
                            dispatchConsentPending = isDispatchConsentPending,
                            dispatchConsentRecorded = dispatchConsentRecorded,
                            dispatchConsentUnconfirmed = dispatchConsentUnconfirmed
                        )
                    }

                    // SOS Panic Button & Location Telemetry Bar
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(text = stringResource(R.string.escrow_safety_firewall_emergency_panic), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate800)
                            Text(
                                // R10-P2-03: was "Live GPS broadcasted to emergency contacts & security",
                                // which claimed a delivery nobody had confirmed. The dispatch outcome is
                                // reported by the server and shown below the banner.
                                text = if (job.isSosTriggered) stringResource(R.string.safety_sos_active_note)
                                else "Tap panic button if safety risk occurs during physical site visit.",
                                fontSize = 10.sp,
                                color = if (job.isSosTriggered) Color.Red else Slate500
                            )
                        }
                        Button(
                            // H7: an active SOS flag can be stood down from the same contract.
                            // The flag is one-way only in Room (setSosAlert true) — without this
                            // the banner could never clear, so the Trust sheet would alarm forever.
                            // The secured repository boundary decides owner-only authorization;
                            // the button is disabled while a stand-down is in flight.
                            onClick = { if (job.isSosTriggered) onClearSosAlert?.invoke() else onTriggerSosAlert?.invoke() },
                            enabled = !isClearingSos,
                            // R12-P2-04: the panic control is the one thing on this screen that must be
                            // hittable under stress; it was a 40dp Material button.
                            modifier = Modifier
                                .minTouchTarget()
                                // R12-P2-02: a disabled panic button that says nothing is a dead end.
                                .describeState {
                                    when {
                                        isClearingSos -> if (job.isSosTriggered) "Standing down, waiting for the server." else "Raising the alert, waiting for the server."
                                        job.isSosTriggered -> "Emergency alert is active."
                                        else -> "No emergency alert is active."
                                    }
                                },
                            colors = ButtonDefaults.buttonColors(containerColor = if (job.isSosTriggered) Color.Red else Slate800),
                            shape = RoundedCornerShape(6.dp)
                        ) {
                            // The label already says SOS PANIC / STAND DOWN; a described icon would make
                            // TalkBack read "SOS SOS PANIC".
                            Icon(imageVector = Icons.Default.Warning, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                // R12-P2-01: the two words a user must be able to read under stress.
                                text = if (job.isSosTriggered) stringResource(R.string.safety_sos_stand_down)
                                else stringResource(R.string.safety_sos_panic),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                    // REM-073: the emergency line, as a dialler open rather than a call placed.
                    //
                    // `ACTION_DIAL` needs no permission, which is why `CALL_PHONE` could be removed.
                    // It also shows the number before ringing, which for an emergency line is the
                    // behaviour you want: a user under stress should see they are about to ring 999.
                    //
                    // This exists because the escrow copy already tells users to "call the police or
                    // an ambulance yourself" while giving them no way to do it from the app.
                    val context = LocalContext.current
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        TextButton(
                            onClick = {
                                val uri = DialIntent.dialUri(EMERGENCY_NUMBER)
                                if (uri != null) {
                                    // ACTION_DIAL, never ACTION_CALL: the platform refuses to place a
                                    // call without CALL_PHONE, and it is `requireNotNull` to prove the
                                    // constant above is dialable rather than to handle a failure.
                                    context.startActivity(
                                        Intent(Intent.ACTION_DIAL, android.net.Uri.parse(uri))
                                    )
                                }
                            },
                            modifier = Modifier.minTouchTarget()
                        ) {
                            Text(
                                text = stringResource(R.string.safety_dial_emergency),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    // R10-P2-03: what the platform actually did, in the server's words.
                    if (job.isSosTriggered && sosDispatchMessage != null) {
                        Text(
                            // R12-P2-02: a heading, so the verdict is a section and not one more line.
                            text = stringResource(R.string.safety_dispatch_heading),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Slate700,
                            modifier = Modifier
                                .padding(top = 6.dp)
                                .sectionHeading()
                        )
                        Text(
                            text = sosDispatchMessage,
                            fontSize = 10.sp,
                            fontWeight = if (sosDispatchAdvisesCall) FontWeight.Bold else FontWeight.Normal,
                            color = if (sosDispatchAdvisesCall) Color.Red else Slate600,
                            // R12-P2-02: the platform's verdict on an emergency must be *announced*, not
                            // left for the user to discover by swiping.
                            modifier = Modifier
                                .padding(top = 4.dp)
                                .emergencyLiveRegion()
                        )
                    }
                    // H7/SAFE-003: a rejected stand-down (not owner / not signed in) is surfaced
                    // here so the panic banner is never silently stuck with no explanation.
                    if (sosClearError != null) {
                        Text(
                            text = sosClearError,
                            fontSize = 10.sp,
                            color = Color.Red,
                            modifier = Modifier.padding(top = 4.dp)
                        )
                    }
                }
            }

            // Existing quotes still use the legacy customer-surcharge formula. Do not present a
            // calculated payout, booked fee or tax reserve until the new policy is implemented.
            Text(
                text = stringResource(R.string.escrow_fee_and_payout_breakdown_is_unavailable),
                fontSize = 11.sp,
                color = Slate700,
                modifier = Modifier.padding(bottom = 12.dp)
            )

            // SECTION 3: Neutral Vault & Payment Trust Mode Selector
            Text(
                text = stringResource(R.string.escrow_payment_options),
                fontSize = 11.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 0.5.sp,
                color = Slate500
            )

            // Payment Trust Mode Options Toggle
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(text = stringResource(R.string.escrow_select_payment_option), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Slate700)

                val modes = listOf(
                    Triple("FULL_ESCROW", "Mobile money (unavailable)", "Payment integration is not available yet."),
                    Triple("CASH_SETTLEMENT", "💵 Post-Job Cash Settlement", "Pay cash directly after completion (No automated dispute guarantee).")
                )

                modes.forEach { (modeCode, modeTitle, modeDesc) ->
                    val isSelected = paymentTrustMode == modeCode
                    Surface(
                        onClick = { paymentTrustMode = modeCode },
                        shape = RoundedCornerShape(6.dp),
                        color = if (isSelected) SignalBlueLight else Slate100,
                        border = androidx.compose.foundation.BorderStroke(1.dp, if (isSelected) SignalBlue else Slate300),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            RadioButton(
                                selected = isSelected,
                                onClick = { paymentTrustMode = modeCode },
                                colors = RadioButtonDefaults.colors(selectedColor = SignalBlue)
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(text = modeTitle, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = if (isSelected) SignalBlueDark else Slate900)
                                Text(text = modeDesc, fontSize = 10.sp, color = Slate600)
                            }
                        }
                    }
                }
            }

            // Cash Mode Warning Banner
            if (paymentTrustMode == "CASH_SETTLEMENT") {
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = AmberUrgentLight,
                    border = androidx.compose.foundation.BorderStroke(1.dp, AmberUrgent),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(imageVector = Icons.Default.Warning, contentDescription = "Warning", tint = AmberUrgent)
                        Column {
                            Text(text = stringResource(R.string.escrow_cash_settlement_disclaimer), fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, color = AmberUrgent)
                            Text(
                                text = stringResource(R.string.escrow_cash_is_paid_directly_between_customer),
                                fontSize = 10.sp,
                                color = AmberUrgent
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // R05-REM-033: only channels that actually exist are selectable. Airtel Money and card
            // were offered here with no integration behind them, so choosing one produced a dead
            // end and an escrow record claiming a provider that was never called.
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val channels = listOf(
                    Triple("MTN_MOMO", "MTN MoMo", MtnYellow)
                )

                channels.forEach { (code, name, brandColor) ->
                    val isSelected = selectedChannel == code
                    Surface(
                        onClick = {
                            selectedChannel = code
                            onUpdatePaymentChannel(code, phoneNumber)
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(6.dp),
                        color = if (isSelected) brandColor else Slate100,
                        border = androidx.compose.foundation.BorderStroke(
                            1.dp,
                            if (isSelected) brandColor else Slate300
                        )
                    ) {
                        Text(
                            text = name,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (isSelected) (if (code == "MTN_MOMO") MtnDark else Color.White) else Slate700,
                            modifier = Modifier
                                .padding(vertical = 10.dp)
                                .wrapContentWidth(Alignment.CenterHorizontally)
                        )
                    }
                }
            }

            // N7: one rule for "there is no usable number saved", shared with the pre-fill above.
            // A job written before the fix carries the retired placeholder, which is not anybody's
            // number; a job written after it may genuinely have none. Both mean "ask the resident".
            val payFromNumberNotSaved =
                ProfileValidators.effectivePaymentNumber(job.momoPhoneNumber).isEmpty()

            // Mobile Money Phone Input
            OutlinedTextField(
                value = phoneNumber,
                onValueChange = {
                    phoneNumber = it
                    onUpdatePaymentChannel(selectedChannel, it)
                },
                label = { Text(stringResource(R.string.escrow_mobile_money_phone_number_256), fontSize = 11.sp) },
                // N7: this field is pre-filled from the job, which used to be a hard-coded number
                // belonging to nobody. It is now the resident's own number, and may legitimately be
                // empty when no number is saved -- say so instead of showing a silent blank box.
                placeholder = if (payFromNumberNotSaved) {
                    { Text(stringResource(R.string.escrow_enter_the_number_to_pay_from), fontSize = 11.sp) }
                } else {
                    null
                },
                supportingText = if (payFromNumberNotSaved) {
                    { Text(stringResource(R.string.escrow_no_number_saved_on_your_profile), fontSize = 10.sp) }
                } else {
                    null
                },
                leadingIcon = {
                    Icon(imageVector = Icons.Default.PhoneAndroid, contentDescription = "Phone", tint = Slate500)
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                shape = RoundedCornerShape(6.dp),
                singleLine = true
            )

            Spacer(modifier = Modifier.height(16.dp))

            // Requirement 39: completion evidence, separate from the arrival PIN.
            //
            // WHY IT SITS HERE, ABOVE THE RELEASE BUTTON. The PIN proves somebody turned up; this is what
            // the resident is actually being asked to pay for. Before it existed, the "proof" shown on
            // this screen came from a URL the device had written about itself and the server had never
            // seen, and releasing money required nothing at all.
            val evidenceNow = evidence
            if (evidenceNow != null) {
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = if (evidenceNow.complete) Emerald50 else Amber100,
                    modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp)
                ) {
                    Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = stringResource(R.string.evidence_title),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = Slate900
                        )
                        // The server's sentence, rendered as written: it says which photo is missing, or
                        // that the pair is too far apart to read as one visit.
                        Text(text = evidenceNow.description, fontSize = 11.sp, color = Slate700)
                        // The two ticks, in the order of the visit. A word rather than a colour alone,
                        // because a green box with no label is invisible in sunlight.
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(
                                text = stringResource(
                                    if (evidenceNow.beforePath.isNotBlank()) {
                                        R.string.evidence_before_filed
                                    } else {
                                        R.string.evidence_before_missing
                                    }
                                ),
                                fontSize = 10.5.sp,
                                color = Slate700
                            )
                            Text(
                                text = stringResource(
                                    if (evidenceNow.afterPath.isNotBlank()) {
                                        R.string.evidence_after_filed
                                    } else {
                                        R.string.evidence_after_missing
                                    }
                                ),
                                fontSize = 10.5.sp,
                                color = Slate700
                            )
                        }
                        if (!evidenceNow.canRelease) {
                            // Only when the server has said no. The resident may still release by saying
                            // why -- their camera may have failed, or they may have watched the work
                            // themselves -- and the reason is recorded on the job.
                            Text(
                                text = stringResource(R.string.evidence_override_help),
                                fontSize = 10.5.sp,
                                color = Slate600
                            )
                            OutlinedTextField(
                                value = evidenceOverrideReason,
                                onValueChange = onEvidenceOverrideReasonChange,
                                label = {
                                    Text(stringResource(R.string.evidence_override_label), fontSize = 11.sp)
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }
            }

            // R02-P2-01: server release feedback, shown before the state-specific controls.
            if (releaseError != null) {
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = RedDangerLight,
                    border = androidx.compose.foundation.BorderStroke(1.dp, RedDanger),
                    modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)
                ) {
                    Text(
                        text = stringResource(R.string.escrow_release_failed, releaseError),
                        fontSize = 11.sp,
                        color = RedDanger,
                        // R12-P2-02: a refusal after an action is announced, not just painted.
                        modifier = Modifier
                            .padding(10.dp)
                            .announcementLiveRegion()
                    )
                }
            }
            if (releaseMessage != null) {
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = IndustrialEmeraldLight,
                    border = androidx.compose.foundation.BorderStroke(1.dp, IndustrialEmerald),
                    modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)
                ) {
                    Text(
                        text = releaseMessage,
                        fontSize = 11.sp,
                        color = IndustrialEmeraldDark,
                        modifier = Modifier
                            .padding(10.dp)
                            .announcementLiveRegion()
                    )
                }
            }

            // ESCROW ACTIONS (State Machine Triggers)
            when (job.escrowStatus) {
                "QUOTE_PENDING", "DEPOSIT_PROMPTED" -> {
                    val actionButtonLabel = when (paymentTrustMode) {
                        "CASH_SETTLEMENT" -> "Record cash payment agreement"
                        else -> "Mobile money payment information"
                    }

                    Button(
                        onClick = {
                            if (paymentTrustMode == "CASH_SETTLEMENT") {
                                // R02-P2-01: cash never enters escrow, so it must not be recorded as
                                // locked funds. This records the agreement and says so plainly.
                                onUpdateEscrowStatus("CASH_SETTLEMENT_ACKNOWLEDGED")
                            } else {
                                showUssdPushModal = true
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(6.dp),
                        colors = ButtonDefaults.buttonColors(
                            // REM-033: only MTN MoMo is selectable, so the delete-the-branch case is
                            // the only other one. A leftover Airtel/card arm here would be a colour
                            // for a channel the sheet cannot offer -- the residue that gets
                            // re-enabled rather than rewritten, which is how this story happened.
                            containerColor = if (paymentTrustMode == "CASH_SETTLEMENT") Slate800
                                else if (selectedChannel == "MTN_MOMO") MtnYellow
                                else SignalBlue,
                            contentColor = if (paymentTrustMode == "CASH_SETTLEMENT") Color.White else (if (selectedChannel == "MTN_MOMO") MtnDark else Color.White)
                        )
                    ) {
                        Icon(
                            imageVector = if (paymentTrustMode == "CASH_SETTLEMENT") Icons.Default.Payments else Icons.Default.Lock,
                            contentDescription = "Lock Escrow"
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = actionButtonLabel,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                "CASH_SETTLEMENT_ACKNOWLEDGED" -> {
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = Slate100,
                        border = androidx.compose.foundation.BorderStroke(1.dp, Slate300),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text(
                                text = stringResource(R.string.escrow_cash_settlement_recorded),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = Slate800
                            )
                            Text(
                                text = stringResource(R.string.escrow_cash_payment_agreement_recorded_this_does),
                                fontSize = 11.sp,
                                color = Slate600
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    if (canClaimWorkProgress) {
                        Button(
                            onClick = { onUpdateEscrowStatus("WORK_IN_PROGRESS") },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(6.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                        ) {
                            Text(text = stringResource(R.string.escrow_begin_labor_start_work_in_progress), fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                "FUNDS_LOCKED_IN_ESCROW" -> {
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = IndustrialEmeraldLight,
                        border = androidx.compose.foundation.BorderStroke(1.dp, IndustrialEmerald),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(imageVector = Icons.Default.CheckCircle, contentDescription = "Locked", tint = IndustrialEmeraldDark)
                                Column {
                                    Text(text = stringResource(R.string.escrow_escrow_funds_locked), fontSize = 13.sp, fontWeight = FontWeight.Bold, color = IndustrialEmeraldDark)
                                    Text(text = stringResource(R.string.escrow_a_locked_status_is_recorded_payment), fontSize = 11.sp, color = IndustrialEmeraldDark)
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))

                    if (canClaimWorkProgress) {
                        Button(
                            onClick = { onUpdateEscrowStatus("WORK_IN_PROGRESS") },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(6.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                        ) {
                            Text(text = stringResource(R.string.escrow_begin_labor_start_work_in_progress), fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                "WORK_IN_PROGRESS" -> {
                    // SEC-008: the gate reads the JOB ROW, not a local that could be set by tapping
                    // a picture. Before this fix the local was assigned the literal "img_after_repair"
                    // on tap, so this gate opened on a photo nobody took.
                    val canSubmitProof = !job.afterPhotoUrl.isNullOrBlank()

                    if (canClaimWorkProgress) {
                    Button(
                        onClick = {
                            if (canSubmitProof) {
                                onUpdateEscrowStatus("PROOF_SUBMITTED")
                            }
                        },
                        enabled = canSubmitProof,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(6.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = IndustrialEmerald,
                            disabledContainerColor = Slate200
                        )
                    ) {
                        Icon(imageVector = Icons.Default.CameraAlt, contentDescription = "Camera")
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = if (canSubmitProof) "Submit Proof & Request Escrow Release" else "Capture 'After' Photo First",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }

                    if (!canSubmitProof) {
                        Text(
                            text = stringResource(R.string.escrow_ground_proof_verification_rule_at_least),
                            fontSize = 11.sp,
                            color = AmberUrgent,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(top = 4.dp)
                        )
                    }
                    }
                }

                "PROOF_SUBMITTED" -> {
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = AmberUrgentLight,
                        border = androidx.compose.foundation.BorderStroke(1.dp, AmberUrgent),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 8.dp)
                    ) {
                        Row(
                            modifier = Modifier.padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(imageVector = Icons.Default.RateReview, contentDescription = "Review", tint = AmberUrgent)
                            Text(
                                text = stringResource(R.string.escrow_ground_proof_photos_attached_resident_can),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = AmberUrgent
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = { showDisputeDialog = true },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(6.dp),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color.Red),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.Red)
                        ) {
                            Icon(imageVector = Icons.Default.Gavel, contentDescription = "Dispute", modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(text = stringResource(R.string.escrow_raise_dispute), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }

                        Button(
                            onClick = { onReleaseFunds?.invoke() },
                            enabled = !isReleasingFunds,
                            modifier = Modifier
                                .weight(1.3f)
                                .minTouchTarget()
                                // R12-P2-05: the release already had an in-flight state; it now says
                                // what the state is to a screen reader too.
                                .describeState {
                                    if (isReleasingFunds) "Releasing funds. Waiting for the provider's answer." else null
                                },
                            shape = RoundedCornerShape(6.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = IndustrialEmerald)
                        ) {
                            if (isReleasingFunds) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(16.dp),
                                    strokeWidth = 2.dp,
                                    color = Color.White
                                )
                            } else {
                                Icon(imageVector = Icons.Default.Send, contentDescription = "Release", modifier = Modifier.size(16.dp))
                            }
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = if (isReleasingFunds) {
                                    stringResource(R.string.escrow_releasing)
                                } else {
                                    stringResource(
                                        R.string.escrow_release_action,
CurrencyRegion.formatMinor(currentGrandTotal, activeRegion)
                                    )
                                },
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }

                "DISPUTE_RAISED" -> {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = Color(0xFFFEF2F2),
                        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFCA5A5)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(imageVector = Icons.Default.Gavel, contentDescription = "Dispute Active", tint = Color.Red)
                                Text(
                                    text = stringResource(R.string.escrow_platform_dispute_evidence_arbitration_active),
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = Color(0xFF991B1B)
                                )
                            }
                            Text(
                                text = stringResource(R.string.escrow_ground_photos_before_after_timestamps_itemized),
                                fontSize = 11.sp,
                                color = Color(0xFF7F1D1D)
                            )
                            HorizontalDivider(color = Color(0xFFFCA5A5))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = stringResource(R.string.escrow_status_evidence_under_ai_arbitration),
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF991B1B)
                                )
                                Button(
                                    onClick = { onReleaseFunds?.invoke() },
                                    enabled = !isReleasingFunds,
                                    shape = RoundedCornerShape(4.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = IndustrialEmerald)
                                ) {
                                    Text(
                                        text = if (isReleasingFunds) "Releasing..." else "Resolve & Release Funds",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }
                }

                "RELEASED_TO_WORKER" -> {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = IndustrialEmeraldLight,
                            border = androidx.compose.foundation.BorderStroke(1.dp, IndustrialEmerald),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(imageVector = Icons.Default.Verified, contentDescription = "Released", tint = IndustrialEmeraldDark)
                                Column {
                                    Text(text = stringResource(R.string.escrow_release_recorded_payout_needs_review), fontSize = 13.sp, fontWeight = FontWeight.Bold, color = IndustrialEmeraldDark)
                                    Text(text = stringResource(R.string.escrow_a_release_record_does_not_confirm), fontSize = 11.sp, color = IndustrialEmeraldDark)
                                }
                            }
                        }

                        // RATE-002: Client reviews the worker once payment is released.
                        if (onSubmitRating != null && job.assignedProviderId != null && !ratingSubmissionSuccess) {
                            OutlinedButton(
                                onClick = {
                                    selectedStars = 0
                                    reviewText = ""
                                    shareReviewPublicly = false
                                    ratingError = ""
                                    showRatingDialog = true
                                },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Icon(imageVector = Icons.Default.Star, contentDescription = "Rate", tint = AmberUrgent, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = stringResource(R.string.escrow_rate_worker, job.assignedProviderName ?: stringResource(R.string.escrow_role_worker)),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    // Mobile money is unavailable. The status of an existing attempt may still be displayed;
    // opening this dialog must neither ask for a provider PIN nor initiate a new collection.
    if (showUssdPushModal) {
        AlertDialog(
            onDismissRequest = { showUssdPushModal = false },
            containerColor = Slate900,
            titleContentColor = Color.White,
            textContentColor = Slate300,
            title = { Text(text = stringResource(R.string.escrow_mobile_money_payment), fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = stringResource(R.string.escrow_if_a_payment_request_is_available),
                        fontSize = 12.sp,
                        color = Color.White
                    )

                    // PAY-002: provider-verified state from the trusted backend only.
                    mobileMoneyPaymentState?.let { state ->
                        val stateLabel = when (state.phase) {
                            MoMoPaymentPhase.PENDING ->
                                "⏳ ${state.message}"
                            MoMoPaymentPhase.SUCCESSFUL ->
                                "✅ ${state.message}"
                            MoMoPaymentPhase.FAILED ->
                                "❌ ${state.message}"
                            MoMoPaymentPhase.NEEDS_ATTENTION ->
                                "⚠️ ${state.message}"
                        }
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = when (state.phase) {
                                MoMoPaymentPhase.SUCCESSFUL -> Color(0xFF14532D)
                                MoMoPaymentPhase.FAILED -> Color(0xFF5B1A1A)
                                MoMoPaymentPhase.NEEDS_ATTENTION -> Color(0xFF4A3A12)
                                else -> Slate800
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = stateLabel,
                                fontSize = 11.sp,
                                color = Color.White,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {},
                    enabled = false, // Temporary client-side gate; the backend must also remain disabled.
                    colors = ButtonDefaults.buttonColors(containerColor = MtnYellow, contentColor = MtnDark),
                    shape = RoundedCornerShape(6.dp)
                ) {
                    Text(
                        text = when (mobileMoneyPaymentState?.phase) {
                            MoMoPaymentPhase.PENDING -> "Waiting for confirmation…"
                            MoMoPaymentPhase.SUCCESSFUL -> "Paid — Escrow Locked"
                            MoMoPaymentPhase.FAILED -> "Payment needs review"
                            MoMoPaymentPhase.NEEDS_ATTENTION -> "Status needs review"
                            null -> "Payments unavailable"
                        },
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                }
            },
            dismissButton = {
                TextButton(onClick = { showUssdPushModal = false }) {
                    Text(text = stringResource(R.string.escrow_cancel), color = Slate500)
                }
            }
        )
    }

    // WORKER EMERGENCY ADD-ON DIALOG
    if (showEmergencyAddonDialog) {
        AlertDialog(
            onDismissRequest = { showEmergencyAddonDialog = false },
            title = { Text(stringResource(R.string.escrow_request_material_expense_add_on), fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = stringResource(R.string.escrow_if_unexpected_parts_or_fittings_are),
                        fontSize = 11.sp,
                        color = Slate600
                    )

                    OutlinedTextField(
                        value = addonAmountText,
                        onValueChange = {
                            addonAmountText = it
                            addonAmountError = null
                        },
                        label = { Text(stringResource(R.string.escrow_expense_amount), fontSize = 11.sp) },
                        isError = addonAmountError != null,
                        supportingText = { addonAmountError?.let { Text(it) } },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = addonReasonText,
                        onValueChange = { addonReasonText = it },
                        label = { Text(stringResource(R.string.escrow_reason_parts_description), fontSize = 11.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val amount = addonAmountText.toDoubleOrNull()
                        val amountMinor = amount?.let { Money.toMinorUnitsExact(it) }
                            ?.takeIf { it > 0L }
                        if (amountMinor == null || amount == null || !amount.isFinite()) {
                            addonAmountError = "Enter a positive amount with at most two decimal places."
                        } else {
                            showEmergencyAddonDialog = false
                            addonAmountError = null
                            onRequestEmergencyAddon(amount, addonReasonText)
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue),
                    shape = RoundedCornerShape(6.dp)
                ) {
                    Text(text = stringResource(R.string.escrow_send_request_to_resident), fontSize = 12.sp)
                }
            },
            dismissButton = {
                TextButton(onClick = { showEmergencyAddonDialog = false }) {
                    Text(text = stringResource(R.string.escrow_cancel), color = Slate600)
                }
            }
        )
    }

    // QUALITY DISPUTE DIALOG - DISP-002: Wired to persistence
    if (showDisputeDialog) {
        // H7: surface repository rejections (not authenticated / already filed /
        // no assigned worker) inside the dialog so a failed filing is never
        // mistaken for a recorded dispute — mirrors the H6 rating dialog.
        LaunchedEffect(disputeSubmissionError) {
            if (disputeSubmissionError != null) {
                disputeError = disputeSubmissionError
            }
        }
        // Keep the server-minted reference visible until the person dismisses the confirmation.
        LaunchedEffect(disputeSubmissionSuccess) {
            if (disputeSubmissionSuccess) disputeError = ""
        }
        AlertDialog(
            onDismissRequest = {
                if (!isSubmittingDispute) {
                    showDisputeDialog = false
                    disputeReasonText = ""
                    disputeError = ""
                    onResetDisputeSubmission()
                }
            },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(imageVector = Icons.Default.Gavel, contentDescription = "Dispute", tint = Color.Red)
                    Text(stringResource(R.string.escrow_file_escrow_quality_dispute), fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = stringResource(R.string.escrow_describe_the_defect_or_unfinished_work),
                        fontSize = 11.sp,
                        color = Slate600
                    )

                    // DISP-002: Reason selector
                    Text(stringResource(R.string.escrow_reason), fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        DisputeReason.entries.forEach { reason ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { selectedDisputeReason = reason }
                                    .padding(4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                RadioButton(
                                    selected = selectedDisputeReason == reason,
                                    onClick = { selectedDisputeReason = reason }
                                )
                                Text(
                                    text = reason.value.replace("_", " ").lowercase()
                                        .replaceFirstChar { it.uppercase() },
                                    fontSize = 11.sp
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = disputeReasonText,
                        onValueChange = {
                            disputeReasonText = it
                            disputeError = ""
                        },
                        label = { Text(stringResource(R.string.escrow_description_details), fontSize = 11.sp) },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 3,
                        enabled = !isSubmittingDispute,
                        isError = disputeError.isNotEmpty(),
                        supportingText = if (disputeError.isNotEmpty()) {
                            { Text(disputeError, color = Color.Red, fontSize = 10.sp) }
                        } else null
                    )

                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = Slate100,
                        border = androidx.compose.foundation.BorderStroke(1.dp, Slate300)
                    ) {
                        Row(
                            modifier = Modifier.padding(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(imageVector = Icons.Default.CameraAlt, contentDescription = "Evidence", tint = Slate600, modifier = Modifier.size(18.dp))
                            Text(text = stringResource(R.string.escrow_counter_evidence_photos_from_site_inspection), fontSize = 10.sp, color = Slate700)
                        }
                    }

                    // DISP-002: Success message
                    if (disputeSubmissionSuccess) {
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = Color(0xFF4CAF50).copy(alpha = 0.1f),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFF4CAF50))
                        ) {
                            Row(
                                modifier = Modifier.padding(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(imageVector = Icons.Default.CheckCircle, contentDescription = "Success", tint = Color(0xFF4CAF50), modifier = Modifier.size(18.dp))
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(text = stringResource(R.string.escrow_dispute_submitted_successfully_funds_are_now), fontSize = 10.sp, color = Color(0xFF2E7D32))
                                    disputeReference?.takeIf { it.isNotBlank() }?.let { reference ->
                                        Text(
                                            text = stringResource(R.string.escrow_dispute_reference_value, reference),
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFF1B5E20)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                if (disputeSubmissionSuccess) {
                    TextButton(onClick = {
                        showDisputeDialog = false
                        disputeReasonText = ""
                        disputeError = ""
                        onResetDisputeSubmission()
                    }) {
                        Text(stringResource(R.string.common_close))
                    }
                } else {
                    Button(
                        onClick = {
                            // DISP-002: Validate input
                            if (disputeReasonText.isBlank()) {
                                disputeError = "Please provide a description"
                                return@Button
                            }
                            if (disputeReasonText.length < 10) {
                                disputeError = "Description must be at least 10 characters"
                                return@Button
                            }

                            // DISP-002: Submit via callback
                            onSubmitDispute?.invoke(selectedDisputeReason, disputeReasonText)
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color.Red),
                        shape = RoundedCornerShape(6.dp),
                        enabled = !isSubmittingDispute
                    ) {
                        if (isSubmittingDispute) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                color = Color.White,
                                strokeWidth = 2.dp
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                        }
                        Text(
                            text = if (isSubmittingDispute) "Submitting..." else "Submit Evidence & Freeze Escrow",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            },
            dismissButton = {
                if (!disputeSubmissionSuccess) {
                    TextButton(
                        onClick = {
                            showDisputeDialog = false
                            disputeReasonText = ""
                            disputeError = ""
                            onResetDisputeSubmission()
                        },
                        enabled = !isSubmittingDispute
                    ) {
                        Text(text = stringResource(R.string.escrow_cancel), color = Slate600)
                    }
                }
            }
        )
    }
    // RATE-002: Client rating dialog (1–5 stars + written review) for completed jobs.
    // The "Rate Worker" button above only sets showRatingDialog = true; this block renders it.
    if (showRatingDialog) {
        // Auto-dismiss once the backend confirms a successful submission.
        LaunchedEffect(ratingSubmissionSuccess) {
            if (ratingSubmissionSuccess) {
                showRatingDialog = false
                selectedStars = 0
                reviewText = ""
                shareReviewPublicly = false
                ratingError = ""
            }
        }
        // H6: surface repository rejections (not authenticated / not authorized /
        // already rated / job not found / no assigned worker) inside the dialog so a
        // failed submission is never mistaken for a saved rating.
        LaunchedEffect(ratingSubmissionError) {
            if (ratingSubmissionError != null) {
                ratingError = ratingSubmissionError
            }
        }
        AlertDialog(
            onDismissRequest = {
                if (!isSubmittingRating) {
                    showRatingDialog = false
                    shareReviewPublicly = false
                    ratingError = ""
                }
            },
            title = {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Star,
                        contentDescription = "Rate",
                        tint = AmberUrgent
                    )
                    Text(
                        text = stringResource(R.string.escrow_rate_worker, job.assignedProviderName ?: stringResource(R.string.escrow_role_worker)),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = stringResource(R.string.escrow_how_was_your_experience_your_honest),
                        fontSize = 11.sp,
                        color = Slate600
                    )

                    // Star selector (1–5). At least one star is required.
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        (1..5).forEach { star ->
                            // F-26.1: the star was 36dp -- below the 48dp floor this app states for
                            // itself in `Accessibility.kt` and holds the panic button to -- and it
                            // padded itself INSIDE the clickable, so the hit area was the glyph, not
                            // the box. The clickable now sits on a 48dp box that contains the 36dp
                            // glyph, so the target grows and the row looks the same.
                            Box(
                                modifier = Modifier
                                    .minTouchTarget()
                                    .clickable(enabled = !isSubmittingRating) {
                                        selectedStars = star
                                        ratingError = ""
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Star,
                                    contentDescription = "$star star",
                                    tint = if (star <= selectedStars) AmberUrgent else Slate300,
                                    modifier = Modifier.size(36.dp)
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = reviewText,
                        onValueChange = {
                            reviewText = it
                            ratingError = ""
                        },
                        label = { Text(stringResource(R.string.escrow_write_a_review_optional), fontSize = 11.sp) },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 3,
                        enabled = !isSubmittingRating,
                        isError = ratingError.isNotEmpty(),
                        supportingText = if (ratingError.isNotEmpty()) {
                            { Text(ratingError, color = Color.Red, fontSize = 10.sp) }
                        } else null
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = shareReviewPublicly,
                            onCheckedChange = { shareReviewPublicly = it },
                            enabled = !isSubmittingRating && reviewText.isNotBlank()
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = stringResource(R.string.review_share_publicly),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = stringResource(R.string.review_public_sharing_privacy),
                                fontSize = 10.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        // RATE-002: a star selection is mandatory (review text is optional).
                        if (selectedStars < 1) {
                            ratingError = "Please select a star rating"
                            return@Button
                        }
                        onSubmitRating?.invoke(selectedStars, reviewText, shareReviewPublicly)
                    },
                    shape = RoundedCornerShape(6.dp),
                    enabled = !isSubmittingRating,
                    colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
                ) {
                    if (isSubmittingRating) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            color = Color.White,
                            strokeWidth = 2.dp
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                    }
                    Text(
                        text = if (isSubmittingRating) "Submitting..." else "Submit Rating",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            },
            dismissButton = {
                TextButton(
                    onClick = {
                        if (!isSubmittingRating) {
                            showRatingDialog = false
                            ratingError = ""
                        }
                    },
                    enabled = !isSubmittingRating
                ) {
                    Text(text = stringResource(R.string.escrow_cancel), color = Slate600)
                }
            }
        )
    }
}

@Composable
fun EscrowStateMachineBar(currentStatus: String) {
    val stages = listOf(
        Pair("QUOTE_PENDING", "Quote"),
        Pair("DEPOSIT_PROMPTED", "Prompted"),
        Pair("FUNDS_LOCKED_IN_ESCROW", "Locked"),
        Pair("WORK_IN_PROGRESS", "Labor"),
        Pair("PROOF_SUBMITTED", "Proof"),
        Pair("RELEASED_TO_WORKER", "Released")
    )

    val currentIdx = stages.indexOfFirst { it.first == currentStatus }.coerceAtLeast(0)

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 10.dp)
            .background(Slate100, RoundedCornerShape(6.dp))
            .padding(8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        stages.forEachIndexed { idx, (code, label) ->
            val isActive = idx == currentIdx
            val isPassed = idx < currentIdx

            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Box(
                    modifier = Modifier
                        .size(16.dp)
                        .background(
                            when {
                                isActive -> SignalBlue
                                isPassed -> IndustrialEmerald
                                else -> Slate300
                            },
                            CircleShape
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    if (isPassed) {
                        Icon(imageVector = Icons.Default.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(10.dp))
                    }
                }

                Text(
                    text = label,
                    fontSize = 10.sp,
                    fontWeight = if (isActive) FontWeight.Bold else FontWeight.Medium,
                    color = if (isActive) SignalBlue else (if (isPassed) IndustrialEmeraldDark else Slate500),
                    modifier = Modifier.padding(top = 2.dp)
                )
            }
        }
    }
}

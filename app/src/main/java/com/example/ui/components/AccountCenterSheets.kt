package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.ManageAccounts
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.*
import androidx.compose.runtime.*
import com.example.data.remote.TradeLicensing
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.rememberAsyncImagePainter
import androidx.compose.ui.res.stringResource
import com.example.R
import com.example.data.db.DisputeEntity
import com.example.data.db.JobPostEntity
import com.example.data.db.UserProfileEntity
import com.example.data.db.WorkerKycEntity
import com.example.ui.theme.*
import com.example.ui.viewmodel.SkillsExchangeViewModel
import com.example.util.CurrencyRegion
import androidx.compose.material3.MaterialTheme

/**
 * AUDIT FIXES (H3/H4/H7/M1): Real destinations for the "Account & Services" drawer items.
 *
 * These sheets replace the previous behaviour where the drawer items either displayed a
 * fabricated figure ("Available Escrow: UGX 240") or silently redirected to the Jobs tab.
 * Some views show Room records, which are not authoritative evidence of payment or settlement.
 */

@Composable
private fun SheetHeader(icon: ImageVector, title: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(imageVector = icon, contentDescription = null, tint = SignalBlue)
        Text(
            text = title,
            fontSize = 14.sp,
            fontWeight = FontWeight.ExtraBold,
            letterSpacing = 0.5.sp,
            color = Slate900
        )
    }
}

@Composable
private fun SheetFooterButton(onDismiss: () -> Unit) {
    Button(
        onClick = onDismiss,
        modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
        shape = RoundedCornerShape(8.dp),
        colors = ButtonDefaults.buttonColors(containerColor = Slate900)
    ) {
        Text(stringResource(R.string.common_close), fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun SheetInfoBox(message: String) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, Slate200)
    ) {
        Text(
            text = message,
            fontSize = 11.sp,
            color = Slate600,
            lineHeight = 15.sp,
            modifier = Modifier.fillMaxWidth().padding(12.dp)
        )
    }
}

@Composable
private fun SheetMoneyRow(title: String, subtitle: String, amount: String) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, Slate200)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f)) {
                Text(title, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Slate900)
                Text(subtitle, fontSize = 10.sp, color = Slate500)
            }
            Text(amount, fontSize = 12.5.sp, fontWeight = FontWeight.ExtraBold, color = IndustrialEmerald)
        }
    }
}

/** Local job statuses do not establish provider settlement or a reconciled wallet balance. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EscrowWalletSheet(
    isOpen: Boolean,
    onDismiss: () -> Unit
) {
    // GAP-010: which trade this licence is for, and the reference. Which trade is a CHOICE, not a
    // free-text field: a licence is issued per trade, and a typed trade that matched nothing would
    // submit a reference no gate could ever use.
    var licenceTradeInput by remember { mutableStateOf<String?>(null) }
    var licenceReferenceInput by remember { mutableStateOf("") }
    if (!isOpen) return
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp).padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            SheetHeader(Icons.Outlined.Shield, "MOMO & ESCROW WALLET")
            SheetInfoBox(
                "Wallet and escrow amounts are unavailable pending reconciliation. Job statuses " +
                    "and quote totals do not confirm collection, a held balance, or payout."
            )
            SheetFooterButton(onDismiss)
        }
    }
}

/** AUDIT FIX (M1): Job History & Material Receipts — real completed/released contracts. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JobHistorySheet(
    isOpen: Boolean,
    jobs: List<JobPostEntity>,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    val historyJobs = jobs.filter {
        it.status in setOf("COMPLETED", "RELEASED") || it.escrowStatus == "RELEASED_TO_WORKER"
    }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            SheetHeader(Icons.Outlined.ReceiptLong, "JOB HISTORY & RECEIPTS")

            if (historyJobs.isEmpty()) {
                SheetInfoBox(
                    "No completed jobs in this local history. Job status does not confirm payment."
                )
            } else {
                SheetInfoBox("These are stored job totals, not verified payments or worker earnings.")
                historyJobs.forEach { job ->
                    SheetMoneyRow(
                        title = job.title,
                        subtitle = "${job.status.replace('_', ' ')} • ${job.district}",
                        amount = CurrencyRegion.format(job.grandTotal)
                    )
                    if (job.materialReceiptsCsv.isNotBlank()) {
                        SheetInfoBox(
                            "Material receipts on file: " +
                                job.materialReceiptsCsv.split(',').count { it.isNotBlank() } +
                                " attachment(s) • subtotal " +
                                CurrencyRegion.format(job.materialsSubtotal)
                        )
                    }
                }
            }

            SheetFooterButton(onDismiss)
        }
    }
}

/** AUDIT FIX (H7): Trust, Safety & Emergency SOS — real disputes plus the SOS flag. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrustSafetySheet(
    isOpen: Boolean,
    jobs: List<JobPostEntity>,
    disputes: List<DisputeEntity>,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    val sosJobs = jobs.filter { it.isSosTriggered }
    val openDisputes = disputes.filter { it.status.uppercase() != "RESOLVED" }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            SheetHeader(Icons.Outlined.Shield, "TRUST, SAFETY & EMERGENCY SOS")

            if (sosJobs.isEmpty()) {
                SheetInfoBox(
                    "No emergency flags are active on your contracts. The SOS trigger lives on each " +
                        "active contract's escrow sheet so it can share live job details with support."
                )
            } else {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = RedDangerLight,
                    border = BorderStroke(1.dp, RedDanger)
                ) {
                    Column(
                        Modifier.fillMaxWidth().padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Default.WarningAmber, contentDescription = null, tint = RedDanger)
                            Text(stringResource(R.string.accountcente_emergency_flag_active),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = RedDanger
                            )
                        }
                        sosJobs.forEach { job ->
                            Text(
                                text = stringResource(R.string.accountcente_job_title_open_this_contract_s),
                                fontSize = 11.sp,
                                color = Slate700,
                                lineHeight = 15.sp
                            )
                        }
                    }
                }
            }

            SheetSectionLabel("DISPUTES")

            if (disputes.isEmpty()) {
                SheetInfoBox("You have no disputes on record.")
            } else {
                disputes.forEach { dispute ->
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        border = BorderStroke(1.dp, Slate200)
                    ) {
                        Column(
                            Modifier.fillMaxWidth().padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = dispute.disputeReason.replace('_', ' '),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Slate900
                                )
                                Text(
                                    text = dispute.status.uppercase(),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = if (dispute.status.uppercase() == "RESOLVED") IndustrialEmerald else AmberUrgent
                                )
                            }
                            if (dispute.description.isNotBlank()) {
                                Text(dispute.description, fontSize = 10.5.sp, color = Slate600, lineHeight = 14.sp)
                            }
                            val amountMinor = dispute.resolutionAmountMinor
                            if (dispute.resolutionType.isNotBlank() || com.example.util.DisputeMoney.toFirestoreUgx(amountMinor) == null) {
                                val amountText = when {
                                    com.example.util.DisputeMoney.toFirestoreUgx(amountMinor) == null -> " • Amount needs review"
                                    amountMinor != null && amountMinor > 0 -> " • " + CurrencyRegion.format(com.example.util.Money.toMajorUnits(amountMinor))
                                    else -> ""
                                }
                                val resolutionLabel = if (dispute.resolutionType.isBlank()) "Resolution" else
                                    "Resolution: ${dispute.resolutionType.replace('_', ' ')}"
                                Text(
                                    text = resolutionLabel + amountText,
                                    fontSize = 10.sp,
                                    color = Slate500
                                )
                            }
                        }
                    }
                }
            }

            if (openDisputes.isNotEmpty()) {
                SheetInfoBox(
                    "${openDisputes.size} dispute(s) still under arbitration. Submit or review " +
                        "evidence from the relevant contract's escrow sheet."
                )
            }

            SheetFooterButton(onDismiss)
        }
    }
}

/** AUDIT FIX (H3): National ID & Verification — real KYC state, no unconditional "Verified". */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun IdentityVerificationSheet(
    isOpen: Boolean,
    userProfile: UserProfileEntity?,
    workerKyc: WorkerKycEntity?,
    onManageGuarantors: () -> Unit = {},
    /**
     * REG-002: open the document picker. The picker and the authenticated upload live in the CALLER:
     * this sheet holds no upload path, and a callback that took a list would let a caller submit
     * paths nothing uploaded. One tap -> picker -> upload -> submit is owned by one place.
     */
    onSubmitDocuments: (dateOfBirth: String, adultConfirmed: Boolean) -> Unit = { _, _ -> },
    /** True while the submission is in flight, so the button cannot be double-tapped. */
    isSubmittingDocuments: Boolean = false,
    /** The server's answer, shown verbatim; null while there is nothing to say. */
    submissionMessage: String? = null,
    submissionIsError: Boolean = false,
    onDismissSubmissionMessage: () -> Unit = {},
    /**
     * GAP-010: submit a professional licence reference.
     *
     * Injected the same way as every other action in this sheet, and for the same reason: the sheet
     * holds no callable, so a licence cannot be submitted from a screen that was never wired to one.
     * The reference is RECORDED, not verified -- the platform has no connection to the issuing
     * authority, and the copy beside this field says so.
     */
    onSubmitLicence: (trade: String, reference: String) -> Unit = { _, _ -> },
    isSubmittingLicence: Boolean = false,
    /** The server's answer, verbatim. Separate from [submissionMessage] so an identity failure is
     *  not shown against a licence field, or the reverse. */
    licenceMessage: String? = null,
    licenceIsError: Boolean = false,
    onDismissLicenceMessage: () -> Unit = {},
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    val phoneOnFile = userProfile?.phoneNumber.orEmpty()
    val isPhoneLinked = phoneOnFile.isNotBlank()
    val idStatus = workerKyc?.status ?: "NOT_STARTED"
    // REG-002: admin-owned guarantor step state, read from the worker's own KYC row.
    val guarantorStatus = workerKyc?.guarantorStatus ?: "NOT_STARTED"
    val isWorkerMode = userProfile?.initialRole == "WORKER" ||
        userProfile?.currentActiveMode == "WORKER"

    // GAP-008: the date of birth and the age affirmation are collected HERE, before the document
    // picker opens, because the server refuses to approve a worker whose record carries neither.
    // Capturing them after the picker would mean uploading documents for an application that cannot
    // be approved -- the worker would wait on a review that must fail.
    //
    // The server makes the decision (`decideAgeEligibility`, server clock, leap-year aware); this
    // field only collects the evidence, and the format check is a shape check, not an age check.
    var dateOfBirthInput by remember { mutableStateOf(workerKyc?.dateOfBirth.orEmpty()) }
    var adultConfirmed by remember { mutableStateOf(false) }
    val dateOfBirthLooksValid = Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(dateOfBirthInput.trim())
    val canSubmitDocuments = dateOfBirthLooksValid && adultConfirmed && !isSubmittingDocuments

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            SheetHeader(Icons.Outlined.VerifiedUser, "NATIONAL ID & VERIFICATION")

            VerificationStatusRow(
                label = "Phone number",
                value = if (isPhoneLinked) phoneOnFile else "Not linked",
                isPositive = isPhoneLinked
            )

            VerificationStatusRow(
                label = "Account mode",
                value = (userProfile?.currentActiveMode ?: "CLIENT").let {
                    if (it == "WORKER") "Worker" else "Client"
                },
                isPositive = true
            )

            VerificationStatusRow(
                label = "National ID (KYC)",
                value = idStatus.replace('_', ' '),
                isPositive = idStatus == "APPROVED"
            )

            // REG-002: the two-guarantor step is a separate admin-reviewed requirement.
            VerificationStatusRow(
                label = "Guarantor verification",
                value = guarantorStatus.replace('_', ' '),
                isPositive = guarantorStatus == "APPROVED"
            )

            VerificationStatusRow(
                label = "Worker activation",
                value = if (userProfile?.isWorkerActivated == true) "Activated" else "Inactive",
                isPositive = userProfile?.isWorkerActivated == true
            )

            when {
                !isPhoneLinked -> SheetInfoBox(
                    "Link a phone number to unlock contact details for clients and workers."
                )
                idStatus == "APPROVED" -> SheetInfoBox(
                    "Your National ID verification has been approved by an administrator."
                )
                isWorkerMode -> SheetInfoBox(
                    "National ID verification status: ${idStatus.replace('_', ' ')}. " +
                        // The old copy pointed at a "worker verification screen" that had no such
                        // control -- the app's own words describing a button that did not exist.
                        "Use the button below to send photos of your ID to the review team. " +
                        "Worker tools stay locked until an administrator approves them."
                )
                else -> SheetInfoBox(
                    "National ID verification is only required when you offer skills as a worker. " +
                        "Switch to worker mode to begin verification."
                )
            }

            if (isWorkerMode) {
                // REG-002: this button is the control the sheet's own text has been telling the
                // worker to find on "your worker verification screen" -- which never had one. Until
                // it existed, `worker_kyc` was never written, so the admin queue could not contain
                // the worker and no worker could ever be approved.
                if (submissionMessage != null) {
                    // The message is the SERVER's (or the guard's) answer, shown as received. Amber
                    // for a refusal, emerald for an accepted submission -- colour is the only signal
                    // that a submission did not go through, so it must not be inferred from success.
                    VerificationStatusRow(
                        label = stringResource(
                            if (submissionIsError) R.string.kyc_submission_label_failed
                            else R.string.kyc_submission_label_ok
                        ),
                        value = submissionMessage,
                        isPositive = !submissionIsError
                    )
                    OutlinedButton(
                        onClick = onDismissSubmissionMessage,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(stringResource(R.string.kyc_submission_dismiss)) }
                }
                if (idStatus != "APPROVED") {
                    // The picker lives in the CALLER, because only it holds the authenticated
                    // upload path. This control therefore asks for documents rather than sending an
                    // empty list -- an empty submission is refused by the caller's guard and would
                    // have been a button that always failed.
                    OutlinedTextField(
                        value = dateOfBirthInput,
                        onValueChange = { dateOfBirthInput = it },
                        label = { Text(stringResource(R.string.kyc_date_of_birth_label)) },
                        placeholder = { Text(stringResource(R.string.kyc_date_format_hint)) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Checkbox(
                            checked = adultConfirmed,
                            onCheckedChange = { adultConfirmed = it }
                        )
                        Text(
                            text = stringResource(R.string.kyc_age_affirmation),
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                    OutlinedButton(
                        onClick = { onSubmitDocuments(dateOfBirthInput.trim(), adultConfirmed) },
                        enabled = canSubmitDocuments,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = stringResource(
                                if (isSubmittingDocuments) R.string.kyc_submitting_documents
                                else R.string.kyc_submit_documents
                            )
                        )
                    }
                }
                if (workerKyc?.guarantorReviewFeedback?.isNotBlank() == true) {
                    SheetInfoBox(
                        "Admin feedback on your guarantors: ${workerKyc.guarantorReviewFeedback}"
                    )
                }
                OutlinedButton(
                    onClick = onManageGuarantors,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (guarantorStatus == "NOT_STARTED" || guarantorStatus == "DRAFT") {
                            "Add your two guarantors"
                        } else {
                            "View or update your guarantors"
                        }
                    )
                }

                // GAP-010: a licence for a regulated trade. Beside identity verification because it is
                // the same kind of thing -- a claim about yourself that somebody checks -- and separate
                // from it because a licence is issued PER TRADE, and a plumber's certificate says
                // nothing about mains wiring.
                HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp))
                Text(
                    text = stringResource(R.string.licence_section_title),
                    style = MaterialTheme.typography.titleSmall
                )
                Text(
                    // The claim the platform can actually make. Saying "verified" here would be the
                    // false assurance this whole screen exists to avoid: nothing compares the number
                    // against the issuing authority.
                    text = stringResource(
                        R.string.licence_section_body,
                        TradeLicensing.REGULATED_TRADES.joinToString(", ")
                    ),
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(top = 2.dp, bottom = 6.dp)
                )
                licenceTradeInput?.let { selected ->
                    OutlinedTextField(
                        value = licenceReferenceInput,
                        onValueChange = { licenceReferenceInput = it },
                        label = { Text(stringResource(R.string.licence_reference_label, selected)) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedButton(
                        onClick = {
                            onSubmitLicence(selected, licenceReferenceInput.trim())
                        },
                        // A reference shorter than the server's floor is refused there anyway; the
                        // button is disabled so the person is not sent a rejection for something the
                        // form could see.
                        enabled = !isSubmittingLicence && licenceReferenceInput.trim().length >= 4,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 6.dp)
                    ) {
                        Text(
                            stringResource(
                                if (isSubmittingLicence) R.string.licence_submitting
                                else R.string.licence_submit
                            )
                        )
                    }
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    for (trade in TradeLicensing.REGULATED_TRADES) {
                        FilterChip(
                            selected = licenceTradeInput == trade,
                            onClick = { licenceTradeInput = trade },
                            label = { Text(trade) }
                        )
                    }
                }
                licenceMessage?.let { message ->
                    SheetInfoBox(
                        if (licenceIsError) message else message,
                        // The server's sentence, verbatim -- never recomposed here.
                    )
                    TextButton(onClick = onDismissLicenceMessage) {
                        Text(stringResource(R.string.licence_dismiss))
                    }
                }
            }

            SheetFooterButton(onDismiss)
        }
    }
}

@Composable
private fun VerificationStatusRow(label: String, value: String, isPositive: Boolean) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = if (isPositive) IndustrialEmeraldLight else AmberUrgentLight,
        border = BorderStroke(1.dp, if (isPositive) IndustrialEmerald else AmberUrgent)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(label, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = Slate700)
            Text(
                text = value,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.ExtraBold,
                color = if (isPositive) IndustrialEmeraldDark else AmberUrgent
            )
        }
    }
}

@Composable
private fun SheetSectionLabel(text: String) {
    Text(
        text = text,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        color = Slate500,
        letterSpacing = 0.8.sp
    )
}

/**
 * REG-003 / REG-004: Profile photo + backup contact management.
 *
 * The worker reviews current saved values, corrects them, and submits explicitly.
 * Photo upload goes to Firebase Storage `avatars/{uid}/` (owner-only write) and only
 * the returned URL is stored — no image bytes in Room or Firestore. A missing or
 * failed-to-load image falls back to the initials rendered underneath the photo layer.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileSettingsSheet(
    isOpen: Boolean,
    userProfile: UserProfileEntity?,
    viewModel: SkillsExchangeViewModel,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    val pendingPhotoUri by viewModel.pendingProfilePhotoUri.collectAsStateWithLifecycle()
    val isUploadingPhoto by viewModel.isUploadingProfilePhoto.collectAsStateWithLifecycle()
    val photoError by viewModel.profilePhotoError.collectAsStateWithLifecycle()
    val backupError by viewModel.backupContactError.collectAsStateWithLifecycle()
    val successMessage by viewModel.profileSettingsSuccess.collectAsStateWithLifecycle()

    // Prefilled so the worker can review and correct details before submitting.
    var backupName by remember(userProfile?.id, isOpen) {
        mutableStateOf(userProfile?.backupContactName ?: "")
    }
    var backupPhone by remember(userProfile?.id, isOpen) {
        mutableStateOf(userProfile?.backupContactPhone ?: "")
    }

    LaunchedEffect(isOpen) { if (isOpen) viewModel.clearProfileSettingsMessages() }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        viewModel.selectPendingProfilePhoto(uri)
    }

    ModalBottomSheet(
        onDismissRequest = {
            viewModel.clearProfileSettingsMessages()
            onDismiss()
        },
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.6f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            SheetHeader(Icons.Outlined.ManageAccounts, "PROFILE PHOTO & BACKUP CONTACT")

            // --- REG-004: Profile photo ---
            SheetSectionLabel("PROFILE PHOTO")

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(84.dp)
                        .clip(CircleShape)
                        .background(Slate100),
                    contentAlignment = Alignment.Center
                ) {
                    // Safe fallback for a missing/invalid image: the worker's initials.
                    Text(
                        text = extractInitials(userProfile?.fullName),
                        fontSize = 24.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate600
                    )
                    // Pending selection previews over the saved URL; a failed load renders
                    // nothing so the initials underneath always remain visible.
                    val imageModel: Any? =
                        pendingPhotoUri ?: userProfile?.avatarUrl?.takeIf { it.isNotBlank() }
                    if (imageModel != null) {
                        Image(
                            painter = rememberAsyncImagePainter(model = imageModel),
                            contentDescription = "Profile photo",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .matchParentSize()
                                .clip(CircleShape)
                        )
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(
                        onClick = { photoPicker.launch("image/*") },
                        enabled = !isUploadingPhoto,
                        shape = RoundedCornerShape(8.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.CameraAlt,
                            contentDescription = null,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = if (userProfile?.avatarUrl.isNullOrBlank()) {
                                "Choose photo"
                            } else {
                                "Replace photo"
                            },
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }

                    if (pendingPhotoUri != null) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Button(
                                onClick = { viewModel.uploadPendingProfilePhoto() },
                                enabled = !isUploadingPhoto,
                                shape = RoundedCornerShape(8.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = SignalBlue),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                            ) {
                                Text(stringResource(R.string.accountcente_upload), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                            }
                            OutlinedButton(
                                onClick = { viewModel.clearPendingProfilePhoto() },
                                enabled = !isUploadingPhoto,
                                shape = RoundedCornerShape(8.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                            ) {
                                Text(stringResource(R.string.accountcente_cancel), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    if (isUploadingPhoto) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(14.dp),
                                strokeWidth = 2.dp
                            )
                            Text(stringResource(R.string.accountcente_uploading_photo), fontSize = 11.sp, color = Slate600)
                        }
                    }
                }
            }

            photoError?.let {
                Text(it, fontSize = 11.5.sp, color = RedDanger)
            }

            SheetInfoBox(
                "Clients see this photo when viewing your profile. National ID images, " +
                    "guarantor photos, and other verification documents are never shown here."
            )

            // --- REG-003: Backup contact ---
            SheetSectionLabel("BACKUP CONTACT")
            SheetInfoBox(
                "An alternative contact number in case your primary number is unreachable. " +
                    "Leave both fields empty to keep it unset."
            )

            OutlinedTextField(
                value = backupName,
                onValueChange = {
                    backupName = it
                    viewModel.clearProfileSettingsMessages()
                },
                label = { Text(stringResource(R.string.accountcente_backup_contact_name)) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = backupPhone,
                onValueChange = {
                    if (it.length <= 15) {
                        backupPhone = it
                        viewModel.clearProfileSettingsMessages()
                    }
                },
                label = { Text(stringResource(R.string.accountcente_backup_contact_phone_number)) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                isError = backupError != null,
                supportingText = {
                    backupError?.let { message ->
                        Text(message, fontSize = 11.sp, color = RedDanger)
                    }
                },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Button(
                onClick = { viewModel.saveBackupContact(backupName, backupPhone) },
                enabled = !isUploadingPhoto,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(8.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Slate900)
            ) {
                Text(stringResource(R.string.accountcente_save_backup_contact), fontWeight = FontWeight.Bold)
            }

            // --- H5 (SKILL-003 wiring): Trade skills ---
            // Previously ServiceCatalogPickerModal existed but had zero call sites,
            // so workers could never set the primarySkill/additionalSkillsCsv stored
            // on their own profile row.
            SheetSectionLabel("TRADE SKILLS")
            val skillsError by viewModel.workerSkillsError.collectAsStateWithLifecycle()
            val isSkillPickerOpen by viewModel.isSkillPickerOpen.collectAsStateWithLifecycle()
            SheetInfoBox(
                "Primary: ${userProfile?.primarySkill?.ifBlank { "Not set" } ?: "Not set"}" +
                    (userProfile?.additionalSkillsCsv?.takeIf { it.isNotBlank() }?.let { "\nAdditional: $it" } ?: "")
            )
            OutlinedButton(
                onClick = { viewModel.isSkillPickerOpen.value = true },
                enabled = !isUploadingPhoto,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(8.dp),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
            ) {
                Text(stringResource(R.string.accountcente_choose_trade_skills), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
            }
            skillsError?.let {
                Text(it, fontSize = 11.5.sp, color = RedDanger)
            }
            ServiceCatalogPickerModal(
                isOpen = isSkillPickerOpen,
                onDismiss = { viewModel.isSkillPickerOpen.value = false },
                initialPrimarySkill = userProfile?.primarySkill,
                initialAdditionalSkills = userProfile?.additionalSkillsCsv
                    ?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() } ?: emptyList(),
                onConfirmSkills = { primary, additional ->
                    viewModel.saveWorkerSkills(primary, additional)
                }
            )

            successMessage?.let {
                Text(
                    text = it,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = IndustrialEmeraldDark
                )
            }

            SheetFooterButton(onDismiss = {
                viewModel.clearProfileSettingsMessages()
                onDismiss()
            })
        }
    }
}
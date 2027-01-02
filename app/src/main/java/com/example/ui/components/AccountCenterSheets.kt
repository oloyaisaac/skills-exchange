package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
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
import com.example.data.db.JobPostEntity
import com.example.data.db.UserProfileEntity
import com.example.data.db.WorkerKycEntity
import com.example.data.remote.PaymentReceipt
import com.example.ui.theme.*
import com.example.ui.viewmodel.SkillsExchangeViewModel
import com.example.ui.viewmodel.DisputeAppealUiState
import com.example.ui.viewmodel.DisputeDiscoveryUiState
import com.example.util.CurrencyRegion
import java.text.DateFormat
import java.util.Date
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
    receipts: List<PaymentReceipt> = emptyList(),
    isLoadingReceipts: Boolean = false,
    isLoadingMoreReceipts: Boolean = false,
    hasMoreReceipts: Boolean = false,
    receiptHistoryErrorCode: String? = null,
    receiptDetail: PaymentReceipt? = null,
    receiptDetailId: String? = null,
    isLoadingReceiptDetail: Boolean = false,
    receiptDetailErrorCode: String? = null,
    onRefreshReceipts: () -> Unit = {},
    onLoadMoreReceipts: () -> Unit = {},
    onOpenReceipt: (String) -> Unit = {},
    onCloseReceipt: () -> Unit = {},
    onDismiss: () -> Unit
) {
    if (!isOpen) return
    LaunchedEffect(isOpen) {
        if (isOpen) onRefreshReceipts()
    }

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
            SheetHeader(Icons.Outlined.ReceiptLong, stringResource(R.string.receipt_sheet_title))
            SheetSectionLabel(stringResource(R.string.receipt_history_heading))
            SheetInfoBox(stringResource(R.string.receipt_history_explanation))

            when {
                isLoadingReceipts && receipts.isEmpty() -> Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                    Text(stringResource(R.string.receipt_history_loading), fontSize = 11.sp, color = Slate600)
                }
                receipts.isEmpty() && receiptHistoryErrorCode != null -> Column(
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = stringResource(
                            when (receiptHistoryErrorCode) {
                                "NO_AUTH" -> R.string.receipt_history_sign_in
                                "ACCOUNT_CHANGED" -> R.string.receipt_history_account_changed
                                else -> R.string.receipt_history_unavailable
                            }
                        ),
                        fontSize = 11.sp,
                        color = Slate600
                    )
                    OutlinedButton(onClick = onRefreshReceipts, enabled = !isLoadingReceipts) {
                        Text(stringResource(R.string.receipt_history_retry))
                    }
                }
                receipts.isEmpty() -> SheetInfoBox(stringResource(R.string.receipt_history_empty))
                else -> {
                    if (receiptHistoryErrorCode != null) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                stringResource(R.string.receipt_history_more_unavailable),
                                fontSize = 11.sp,
                                color = RedDanger
                            )
                            OutlinedButton(onClick = onRefreshReceipts, enabled = !isLoadingReceipts) {
                                Text(stringResource(R.string.receipt_history_retry))
                            }
                        }
                    }
                    receipts.forEach { receipt ->
                        ReceiptHistoryRow(receipt = receipt, onClick = { onOpenReceipt(receipt.receiptId) })
                    }
                    if (hasMoreReceipts) {
                        OutlinedButton(
                            onClick = onLoadMoreReceipts,
                            enabled = !isLoadingMoreReceipts,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            if (isLoadingMoreReceipts) {
                                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                                Spacer(Modifier.width(8.dp))
                            }
                            Text(stringResource(
                                if (isLoadingMoreReceipts) R.string.receipt_history_loading_more
                                else R.string.receipt_history_load_more
                            ))
                        }
                    }
                }
            }

            if (isLoadingReceipts && receipts.isNotEmpty()) {
                Text(stringResource(R.string.receipt_history_refreshing), fontSize = 10.sp, color = Slate500)
            }

            if (isLoadingReceiptDetail || receiptDetail != null || receiptDetailErrorCode != null) {
                ReceiptDetailPanel(
                    receipt = receiptDetail,
                    isLoading = isLoadingReceiptDetail,
                    errorCode = receiptDetailErrorCode,
                    canRetry = receiptDetailId != null,
                    onRetry = { receiptDetailId?.let(onOpenReceipt) },
                    onClose = onCloseReceipt
                )
            }

            SheetSectionLabel(stringResource(R.string.job_history_heading))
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
                        amount = CurrencyRegion.formatMinor(job.grandTotalMinor)
                    )
                    if (job.materialReceiptsCsv.isNotBlank()) {
                        SheetInfoBox(
                            "Material receipts on file: " +
                                job.materialReceiptsCsv.split(',').count { it.isNotBlank() } +
                                " attachment(s) • subtotal " +
                                CurrencyRegion.formatMinor(job.materialsSubtotalMinor)
                        )
                    }
                }
            }

            SheetFooterButton(onDismiss)
        }
    }
}

@Composable
private fun ReceiptHistoryRow(receipt: PaymentReceipt, onClick: () -> Unit) {
    val timestamp = remember(receipt.historyAtMillis) {
        DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(receipt.historyAtMillis))
    }
    Surface(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, Slate200)
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    stringResource(
                        if (receipt.receiptType == "REFUND") R.string.receipt_type_refund
                        else R.string.receipt_type_collection
                    ),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Slate900
                )
                Text(
                    receipt.status.replace('_', ' '),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (receipt.status == "SUCCESSFUL" || receipt.status == "PROVIDER_CONFIRMED") IndustrialEmerald else AmberUrgent
                )
            }
            Text(
                CurrencyRegion.format(receipt.amountUgx.toDouble(), CurrencyRegion.UGANDA),
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900
            )
            Text(timestamp, fontSize = 10.sp, color = Slate500)
            Text(
                stringResource(R.string.receipt_history_open_detail),
                fontSize = 10.sp,
                fontWeight = FontWeight.SemiBold,
                color = SignalBlue
            )
        }
    }
}

@Composable
private fun ReceiptDetailPanel(
    receipt: PaymentReceipt?,
    isLoading: Boolean,
    errorCode: String?,
    canRetry: Boolean,
    onRetry: () -> Unit,
    onClose: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, Slate200)
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                stringResource(R.string.receipt_detail_heading),
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900
            )
            when {
                isLoading -> Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    Text(stringResource(R.string.receipt_detail_loading), fontSize = 11.sp, color = Slate600)
                }
                receipt == null -> {
                    Text(
                        stringResource(
                            if (errorCode == "NO_AUTH") R.string.receipt_history_sign_in
                            else if (errorCode == "ACCOUNT_CHANGED") R.string.receipt_history_account_changed
                            else R.string.receipt_detail_unavailable
                        ),
                        fontSize = 11.sp,
                        color = Slate600
                    )
                    OutlinedButton(onClick = onRetry, enabled = canRetry) {
                        Text(stringResource(R.string.receipt_history_retry))
                    }
                }
                else -> {
                    ReceiptDetailLine(
                        R.string.receipt_detail_type,
                        stringResource(if (receipt.receiptType == "REFUND") R.string.receipt_type_refund else R.string.receipt_type_collection)
                    )
                    ReceiptDetailLine(R.string.receipt_detail_status, receipt.status.replace('_', ' '))
                    ReceiptDetailLine(
                        R.string.receipt_detail_amount,
                        CurrencyRegion.format(receipt.amountUgx.toDouble(), CurrencyRegion.UGANDA)
                    )
                    ReceiptDetailLine(
                        R.string.receipt_detail_provider_amount,
                        receipt.providerAmountUgx?.let { CurrencyRegion.format(it.toDouble(), CurrencyRegion.UGANDA) }
                            ?: stringResource(R.string.receipt_detail_value_unavailable)
                    )
                    ReceiptDetailLine(
                        R.string.receipt_detail_platform_fee,
                        receipt.platformFeeUgx?.let { CurrencyRegion.format(it.toDouble(), CurrencyRegion.UGANDA) }
                            ?: stringResource(R.string.receipt_detail_value_unavailable)
                    )
                    ReceiptDetailLine(R.string.receipt_detail_currency, receipt.currency)
                    ReceiptDetailLine(R.string.receipt_detail_provider, receipt.provider.replace('_', ' '))
                    ReceiptDetailLine(R.string.receipt_detail_method, receipt.method.replace('_', ' '))
                    ReceiptDetailLine(R.string.receipt_detail_reference, receipt.reference)
                    ReceiptDetailLine(R.string.receipt_detail_job_id, receipt.jobId)
                    ReceiptDetailLine(R.string.receipt_detail_transaction_id, receipt.collectionTransactionId)
                    ReceiptDetailLine(R.string.receipt_detail_payer, receipt.payerUid)
                    ReceiptDetailLine(
                        R.string.receipt_detail_worker,
                        receipt.workerUid ?: stringResource(R.string.receipt_detail_value_unavailable)
                    )
                    ReceiptDetailLine(
                        R.string.receipt_detail_date,
                        DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(receipt.historyAtMillis))
                    )
                    receipt.pricingStatus?.let { ReceiptDetailLine(R.string.receipt_detail_pricing, it.replace('_', ' ')) }
                    receipt.escrowStatus?.let { ReceiptDetailLine(R.string.receipt_detail_escrow, it.replace('_', ' ')) }
                    receipt.refundId?.let { ReceiptDetailLine(R.string.receipt_detail_refund_id, it) }
                }
            }
            OutlinedButton(onClick = onClose, modifier = Modifier.align(Alignment.End)) {
                Text(stringResource(R.string.receipt_detail_close))
            }
        }
    }
}

@Composable
private fun ReceiptDetailLine(labelResource: Int, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(stringResource(labelResource), fontSize = 10.sp, color = Slate500)
        Text(value, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Slate800)
    }
}

/** AUDIT FIX (H7): Trust, Safety & Emergency SOS — real disputes plus the SOS flag. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrustSafetySheet(
    isOpen: Boolean,
    jobs: List<JobPostEntity>,
    isAuthenticated: Boolean = true,
    accountUid: String? = null,
    discoveryState: DisputeDiscoveryUiState = DisputeDiscoveryUiState(),
    appealStates: Map<String, DisputeAppealUiState> = emptyMap(),
    onRefreshDisputes: () -> Unit = {},
    onLoadMoreDisputes: () -> Unit = {},
    onTriggerAuth: () -> Unit = {},
    onRefreshAppeal: (String) -> Unit = {},
    onSubmitAppeal: (String, String) -> Unit = { _, _ -> },
    onDismiss: () -> Unit
) {
    if (!isOpen) return
    LaunchedEffect(isOpen, isAuthenticated, accountUid) {
        if (isOpen && isAuthenticated && !accountUid.isNullOrBlank()) onRefreshDisputes()
    }

    val sosJobs = jobs.filter { it.isSosTriggered }
    val hasVerifiedPartyListScope = isAuthenticated && !accountUid.isNullOrBlank() &&
        discoveryState.accountUid == accountUid
    val visibleRecords = if (hasVerifiedPartyListScope) discoveryState.records else emptyList()
    val openDisputes = visibleRecords.map { it.dispute }
        .filter { it.status.uppercase() != "RESOLVED" }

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

            if (!isAuthenticated) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    border = BorderStroke(1.dp, Slate200)
                ) {
                    Column(
                        Modifier.fillMaxWidth().padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(stringResource(R.string.trust_safety_sign_in_body), fontSize = 12.sp, color = Slate700)
                        Button(onClick = onTriggerAuth, modifier = Modifier.fillMaxWidth()) {
                            Text(stringResource(R.string.trust_safety_sign_in_action))
                        }
                    }
                }
            } else if (accountUid.isNullOrBlank()) {
                SheetInfoBox(stringResource(R.string.trust_safety_disputes_unavailable))
                OutlinedButton(onClick = onRefreshDisputes, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(R.string.trust_safety_disputes_retry))
                }
            } else if (discoveryState.accountUid != accountUid) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    Text(stringResource(R.string.trust_safety_loading_disputes), fontSize = 11.sp, color = Slate600)
                }
            } else {
                OutlinedButton(
                    onClick = onRefreshDisputes,
                    enabled = !discoveryState.isLoading && !discoveryState.isLoadingMore,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(stringResource(R.string.trust_safety_refresh))
                }
                when {
                    discoveryState.isLoading -> Row(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        Text(stringResource(R.string.trust_safety_loading_disputes), fontSize = 11.sp, color = Slate600)
                    }
                    discoveryState.errorCode != null && visibleRecords.isEmpty() -> Column(
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        SheetInfoBox(stringResource(R.string.trust_safety_disputes_unavailable))
                        OutlinedButton(onClick = onRefreshDisputes, modifier = Modifier.fillMaxWidth()) {
                            Text(stringResource(R.string.trust_safety_disputes_retry))
                        }
                    }
                    visibleRecords.isEmpty() && discoveryState.skippedMalformed > 0 -> SheetInfoBox(
                        stringResource(R.string.trust_safety_malformed_disputes)
                    )
                    visibleRecords.isEmpty() && discoveryState.hasMore -> SheetInfoBox(
                        stringResource(R.string.trust_safety_empty_page)
                    )
                    visibleRecords.isEmpty() -> SheetInfoBox(stringResource(R.string.trust_safety_no_disputes))
                    else -> visibleRecords.forEach { record ->
                        val dispute = record.dispute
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
                                record.reference?.takeIf { it.isNotBlank() }?.let { reference ->
                                    Text(
                                        stringResource(R.string.trust_safety_case_reference, reference),
                                        fontSize = 10.sp,
                                        color = Slate500
                                    )
                                }
                                if (dispute.description.isNotBlank()) {
                                    Text(dispute.description, fontSize = 10.5.sp, color = Slate600, lineHeight = 14.sp)
                                }
                                val amountMinor = dispute.resolutionAmountMinor
                                if (dispute.resolutionType.isNotBlank() || com.example.util.DisputeMoney.toFirestoreUgx(amountMinor) == null) {
                                    val amountText = when {
                                        com.example.util.DisputeMoney.toFirestoreUgx(amountMinor) == null -> " • Amount needs review"
                                        amountMinor != null && amountMinor > 0 -> " • " + CurrencyRegion.formatMinor(amountMinor)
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
                                DisputeAppealCard(
                                    disputeId = dispute.id,
                                    state = appealStates[dispute.id]
                                        ?.takeIf { it.accountUid == accountUid }
                                        ?: DisputeAppealUiState(
                                            accountUid = accountUid,
                                            isLoading = false,
                                            snapshot = record.appeal
                                        ),
                                    onRefresh = { onRefreshAppeal(dispute.id) },
                                    onSubmit = { grounds -> onSubmitAppeal(dispute.id, grounds) }
                                )
                            }
                        }
                    }
                }
                if (discoveryState.errorCode != null && visibleRecords.isNotEmpty()) {
                    SheetInfoBox(stringResource(R.string.trust_safety_disputes_unavailable))
                    OutlinedButton(
                        onClick = { if (discoveryState.hasMore) onLoadMoreDisputes() else onRefreshDisputes() },
                        enabled = !discoveryState.isLoadingMore,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(stringResource(R.string.trust_safety_disputes_retry)) }
                }
                if (discoveryState.skippedMalformed > 0 && visibleRecords.isNotEmpty()) {
                    SheetInfoBox(stringResource(R.string.trust_safety_malformed_disputes))
                }
                if (discoveryState.hasMore) {
                    OutlinedButton(
                        onClick = onLoadMoreDisputes,
                        enabled = !discoveryState.isLoadingMore && !discoveryState.isLoading,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        if (discoveryState.isLoadingMore) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                            Spacer(Modifier.width(8.dp))
                        }
                        Text(stringResource(R.string.trust_safety_load_more))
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

@Composable
private fun DisputeAppealCard(
    disputeId: String,
    state: DisputeAppealUiState,
    onRefresh: () -> Unit,
    onSubmit: (String) -> Unit
) {
    var grounds by remember(disputeId, state.accountUid) { mutableStateOf("") }
    val snapshot = state.snapshot
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, Slate200)
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = stringResource(R.string.dispute_appeal_heading),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Slate900
            )
            when {
                state.isLoading -> Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    Text(stringResource(R.string.dispute_appeal_loading), fontSize = 11.sp, color = Slate600)
                }
                snapshot == null -> {
                    Text(stringResource(R.string.dispute_appeal_unavailable), fontSize = 11.sp, color = Slate600)
                    OutlinedButton(onClick = onRefresh, enabled = !state.isSubmitting) {
                        Text(stringResource(R.string.dispute_appeal_retry))
                    }
                }
                snapshot.appealStatus == "PENDING" -> {
                    Text(
                        stringResource(
                            if (snapshot.submittedByMe) R.string.dispute_appeal_submitted_pending
                            else R.string.dispute_appeal_other_pending
                        ),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = AmberUrgent
                    )
                    snapshot.grounds?.takeIf { it.isNotBlank() }?.let {
                        Text(it, fontSize = 11.sp, color = Slate600, lineHeight = 15.sp)
                    }
                }
                snapshot.appealStatus == "UPHELD" -> Text(
                    stringResource(R.string.dispute_appeal_result_upheld),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = IndustrialEmerald
                )
                snapshot.appealStatus == "OVERTURNED" -> Text(
                    stringResource(R.string.dispute_appeal_result_overturned),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = SignalBlue
                )
                snapshot.eligible -> {
                    Text(stringResource(R.string.dispute_appeal_eligible), fontSize = 11.sp, color = Slate600)
                    snapshot.deadlineAtMillis?.let { millis ->
                        val formatted = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(millis))
                        Text(stringResource(R.string.dispute_appeal_deadline, formatted), fontSize = 10.sp, color = Slate500)
                    }
                    OutlinedTextField(
                        value = grounds,
                        onValueChange = { grounds = it.take(2_000) },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !state.isSubmitting,
                        label = { Text(stringResource(R.string.dispute_appeal_reason)) },
                        placeholder = { Text(stringResource(R.string.dispute_appeal_reason_hint)) },
                        minLines = 3,
                        maxLines = 5,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Text)
                    )
                    Text(
                        stringResource(R.string.dispute_appeal_character_count, grounds.trim().length),
                        modifier = Modifier.align(Alignment.End),
                        fontSize = 10.sp,
                        color = Slate500
                    )
                    Button(
                        onClick = { onSubmit(grounds) },
                        enabled = !state.isSubmitting && grounds.trim().length in 10..2_000,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Slate900)
                    ) {
                        if (state.isSubmitting) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                            Spacer(Modifier.width(8.dp))
                            Text(stringResource(R.string.dispute_appeal_submitting))
                        } else {
                            Text(stringResource(R.string.dispute_appeal_submit))
                        }
                    }
                }
                else -> Text(
                    text = stringResource(
                        when (snapshot.eligibilityReason) {
                            "ALREADY_APPEALED" -> R.string.dispute_appeal_already_appealed
                            "WINDOW_CLOSED" -> R.string.dispute_appeal_window_closed
                            "NOT_CLOSED" -> R.string.dispute_appeal_not_closed
                            else -> R.string.dispute_appeal_unavailable_reason
                        }
                    ),
                    fontSize = 11.sp,
                    color = Slate600
                )
            }

            val errorResource = when (state.errorCode) {
                "NO_AUTH" -> R.string.dispute_appeal_sign_in
                "ACCOUNT_CHANGED" -> R.string.dispute_appeal_account_changed
                "INVALID_GROUNDS" -> R.string.dispute_appeal_invalid_reason
                "SUBMISSION_UNCONFIRMED" -> R.string.dispute_appeal_unconfirmed
                "SUBMISSION_REJECTED" -> R.string.dispute_appeal_submission_error
                "STATUS_UNAVAILABLE" -> R.string.dispute_appeal_unavailable
                else -> null
            }
            errorResource?.let { Text(stringResource(it), fontSize = 11.sp, color = RedDanger) }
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
    val acceptsIdentityDocuments = idStatus in setOf("NOT_STARTED", "NOT_APPLIED", "UNVERIFIED", "CHANGES_REQUIRED")
    val canSubmitDocuments = acceptsIdentityDocuments && dateOfBirthLooksValid && adultConfirmed && !isSubmittingDocuments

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
                if (acceptsIdentityDocuments) {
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

                // GAP-010: the licence form lives in its own file (TradeLicenceForm.kt) so that it
                // compiles under kotlin-check. It was inline here and CI caught it reading a state
                // declared in another composable -- a mistake nothing local could see.
                HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp))
                TradeLicenceForm(
                    onSubmitLicence = onSubmitLicence,
                    isSubmitting = isSubmittingLicence,
                    message = licenceMessage,
                    isError = licenceIsError,
                    onDismissMessage = onDismissLicenceMessage
                )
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

    LaunchedEffect(isOpen) {
        if (isOpen) {
            viewModel.clearProfileSettingsMessages()
            viewModel.resetDataCorrectionState()
        }
    }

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
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            SheetHeader(Icons.Outlined.ManageAccounts, "PROFILE PHOTO & BACKUP CONTACT")
            SmsPreferenceCard(accountUid = userProfile?.id)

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

            // --- INT-012: correct my details (a request, decided by an operator) ---
            SheetSectionLabel(stringResource(R.string.account_correction_heading))
            SheetInfoBox(stringResource(R.string.account_correction_info))
            val correctionState by viewModel.dataCorrectionState.collectAsStateWithLifecycle()
            var correctionField by remember(userProfile?.id, isOpen) { mutableStateOf("fullName") }
            var correctedValue by remember(userProfile?.id, isOpen, correctionField) { mutableStateOf("") }
            var correctionExplanation by remember(userProfile?.id, isOpen) { mutableStateOf("") }
            val correctionFields = listOf(
                "fullName" to stringResource(R.string.account_correction_field_full_name),
                "phoneNumber" to stringResource(R.string.account_correction_field_phone_number),
                "email" to stringResource(R.string.account_correction_field_email),
                "district" to stringResource(R.string.account_correction_field_district),
                "neighborhood" to stringResource(R.string.account_correction_field_neighborhood)
            )
            val correctionCurrentValue = when (correctionField) {
                "fullName" -> userProfile?.fullName.orEmpty()
                "phoneNumber" -> userProfile?.phoneNumber.orEmpty()
                "district" -> userProfile?.district.orEmpty()
                else -> ""
            }
            val isCorrectionSubmitting = correctionState is com.example.ui.viewmodel.DataCorrectionUiState.Submitting
            correctionFields.forEach { (field, label) ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable(enabled = !isCorrectionSubmitting) { correctionField = field },
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    RadioButton(
                        selected = correctionField == field,
                        onClick = { correctionField = field },
                        enabled = !isCorrectionSubmitting
                    )
                    Text(label, fontSize = 12.sp, color = Slate700)
                }
            }
            OutlinedTextField(
                value = correctedValue,
                onValueChange = { if (it.length <= 200) correctedValue = it },
                label = { Text(stringResource(R.string.account_correction_value_label)) },
                supportingText = {
                    Text(
                        text = if (correctionCurrentValue.isNotBlank()) {
                            stringResource(R.string.account_correction_current_value, correctionCurrentValue)
                        } else {
                            stringResource(R.string.account_correction_current_unknown)
                        },
                        fontSize = 11.sp,
                        color = Slate600
                    )
                },
                singleLine = true,
                enabled = !isCorrectionSubmitting,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = correctionExplanation,
                onValueChange = { correctionExplanation = it },
                label = { Text(stringResource(R.string.account_correction_reason_label)) },
                minLines = 2,
                enabled = !isCorrectionSubmitting,
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = {
                    viewModel.requestDataCorrection(
                        correctionField,
                        correctedValue.trim(),
                        correctionExplanation.trim()
                    )
                },
                enabled = !isCorrectionSubmitting && correctedValue.isNotBlank() && correctionExplanation.isNotBlank(),
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(8.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Slate900)
            ) {
                Text(
                    if (isCorrectionSubmitting) {
                        stringResource(R.string.account_correction_sending)
                    } else {
                        stringResource(R.string.account_correction_send)
                    },
                    fontWeight = FontWeight.Bold
                )
            }
            when (val correction = correctionState) {
                is com.example.ui.viewmodel.DataCorrectionUiState.Requested -> {
                    Text(
                        text = stringResource(R.string.account_correction_recorded),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = IndustrialEmeraldDark
                    )
                    OutlinedButton(
                        onClick = { viewModel.withdrawDataCorrection(correction.requestId) },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(stringResource(R.string.account_correction_withdraw), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                    }
                }
                is com.example.ui.viewmodel.DataCorrectionUiState.Withdrawn -> {
                    Text(
                        text = stringResource(R.string.account_correction_withdrawn),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = IndustrialEmeraldDark
                    )
                }
                is com.example.ui.viewmodel.DataCorrectionUiState.Failed -> {
                    Text(correction.message, fontSize = 11.5.sp, color = RedDanger)
                }
                else -> Unit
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
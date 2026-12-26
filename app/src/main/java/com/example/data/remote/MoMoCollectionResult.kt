package com.example.data.remote

/**
 * PAY-001 (AUDIT-PAY Phase 2): result of the trusted `createMoMoCollection` callable.
 *
 * `success=true` means the provider accepted the request (MTN HTTP 202 → PENDING); it does
 * not prove handset delivery or money movement, and it does NOT mean escrow
 * is locked. A failure carries an [errorCode] but does not establish whether collection occurred.
 */
data class MoMoCollectionResult(
    val success: Boolean,
    val status: String?,
    val transactionRef: String?,
    val providerReferenceId: String?,
    val message: String?,
    val errorCode: String?
)

/**
 * A collection status for the UI. The current client does not call the status endpoint: older
 * servers can mutate financial state, so it returns NEEDS_RECONCILIATION locally without checking
 * the provider. This is a safety warning, not evidence that the referenced transaction exists or
 * that funds moved. [escrowLocked] remains false. The backend gate and reconciliation are still needed.
 */
data class MoMoCollectionStatusResult(
    val status: String?,
    val transactionRef: String?,
    val escrowLocked: Boolean,
    val message: String?,
    val errorCode: String?
)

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
 * PAY-002: result of the trusted `getMoMoCollectionStatus` callable.
 *
 * [status] is the backend's provider-verified state (PENDING / SUCCESSFUL / FAILED /
 * UNKNOWN / NEEDS_RECONCILIATION) — never a client guess. [escrowLocked] is true only
 * when this call caused a lock or the backend has a recorded prior lock for the
 * transaction. A prior lock does not imply escrow is still funded (it may have been released). A non-null [errorCode] means the status could NOT be verified and the
 * caller must treat the payment as needing attention — never as received.
 */
data class MoMoCollectionStatusResult(
    val status: String?,
    val transactionRef: String?,
    val escrowLocked: Boolean,
    val message: String?,
    val errorCode: String?
)

package com.example.data.remote

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * REM-061: carry a settlement push from `SkillsExchangeMessagingService` to the ViewModel.
 *
 * A FirebaseMessagingService is constructed by the framework and holds no reference to the app's
 * ViewModel, and a process can receive the push with no Activity alive at all. `PushTokenRegistrar`
 * already bridges that gap with a process-wide object, so this follows it rather than inventing a
 * second mechanism (a bound service, a WorkManager hop) for the same problem.
 *
 * `MutableStateFlow` rather than `SharedFlow`: a push that arrives while the UI is being recreated
 * must still be readable when the UI comes back. A one-shot event would be lost in exactly the
 * rotation case this app already has on its bug list.
 */
object CollectionSettlementBus {

    /** A terminal payment state reported by the server. */
    data class Settlement(val transactionRef: String, val jobId: String, val status: String, val escrowLocked: Boolean = false)

    /**
     * The four states the server may report, mirroring `TERMINAL_COLLECTION_STATES` in
     * `functions/src/collectionStatusPush.ts`.
     *
     * A sender-controlled string is checked against this before it reaches any screen: an
     * unrecognised state is dropped, because a payment screen rendering "whatever the push said" is
     * a screen that can be made to say anything.
     */
    val TERMINAL_STATUSES = setOf("SUCCESSFUL", "FAILED", "CANCELLED", "TIMEOUT")

    private val _settled = MutableStateFlow<Settlement?>(null)
    val settled: StateFlow<Settlement?> = _settled.asStateFlow()

    /**
     * Record a settlement, ignoring anything the server would not have sent.
     *
     * Returns whether it was accepted, so the caller can log a refused payload rather than silently
     * swallowing it -- a dropped push is the failure mode this whole story exists to remove.
     */
    fun record(transactionRef: String?, jobId: String?, status: String?, escrowLocked: String? = null): Boolean {
        if (transactionRef.isNullOrBlank() || jobId.isNullOrBlank() || status.isNullOrBlank()) return false
        if (status !in TERMINAL_STATUSES) return false
        // Old/malformed payloads are not proof of an internal financial effect. A provider
        // SUCCESSFUL state is distinct from applying the payment to the job's escrow.
        val applied = status == "SUCCESSFUL" && escrowLocked == "true"
        _settled.value = Settlement(transactionRef, jobId, status, applied)
        return true
    }

    /** The ViewModel adopts the settlement on the next collection, then clears it. */
    fun clear() {
        _settled.value = null
    }
}
